import { allowed as contactAllowed, jobCommunication, validateContact, contactView } from "./job-contact.js";
import { participation } from "./participation.js";
import { requeueChallengeUpload } from "./challenge-cleanup.js";
import {validateCompetition,instant} from "../../../../shared/competition.mjs";
import {competitions,record,entry,requireManager,hosts} from "./competition.js";
import { intakeOnly, intakeFilter } from "./job-intake.js";
import { hiring } from "./hiring.js";
import { jobCriteria, jobIssue } from "../../../../shared/job-eligibility.mjs";
import { recruitment, vacancyScope } from "./job-recruitment.js";
import { awardChange, offer } from "./scholarship-awards.js";
import { isDeepStrictEqual } from "node:util";
import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { assertNetworkSession, lockNetworkAccounts } from "../network/network-authority.js";
import { assertMfaSession } from "../auth/mfa.service.js";
import { requireOrganizationProfile } from "../organizations/organization-profile.schema.js";
import { ownerProfileSelect, profileView } from "../profile/profile.service.js";
import { notify } from "../notifications/platform-notification.js";
import { verifiedCredentials } from "../notifications/notifications.service.js";
import { processEvidence } from "../credentials/evidence.process.js";
import { fail } from "../network/network.schema.js";
import * as input from "./opportunity.schema.js";
import { processPhoto, processCoverPhoto } from "../photos/photo.image.js";
import { challengePrizeValue } from "../../../../shared/challenges.mjs";
import { opportunityPublicationIssues } from "../../../../shared/opportunity-readiness.mjs";
import { scholarshipOpeningInstant } from "../../../../shared/opportunity-timezone.mjs";
import { scholarshipCriteria, screeningIssues, selectionMethod, reviewerCountValid, assessScholarship, selectionSummary } from "../../../../shared/scholarship-selection.mjs";
import { requiredDocumentLabels } from "../../../../shared/opportunity-documents.mjs";

const MANAGE = "organization.opportunities.manage", REVIEW = "organization.applications.review";
const publicOrganization = { status: "ACTIVE", request: { status: "APPROVED" }, profileReadyAt: { not: null }, profilePhotoId: { not: null }, username: { not: null }, profileSetupStep: 5 };
const organizationSelect = { id: true, name: true, username: true, profilePhotoId: true, verifiedAt: true };
const collaboratorSelect = { organizationId: true, state: true, organization: { select: organizationSelect } };
const opportunitySelect = { competitionRevision:true, registrationClosed:true, id: true, type: true, title: true, description: true, location: true, workMode: true, jobDetails: true, details: true, prize: true, prizes: true, postRequirements: true, sponsorLogoIds: true, backgroundAssetId: true, titleAssetId: true, coverAssetId: true, topics: true, coverImage: true, deadline: true, questions: true, version: true, status: true, publishedAt: true, createdAt: true, organizationId: true, organization: { select: organizationSelect },
  collaborators: { where: { state: "ACCEPTED", organization: publicOrganization }, select: collaboratorSelect } };
const managedOpportunitySelect = { approvalBy:true,authorId:true, ...opportunitySelect, collaborators: { select: collaboratorSelect } };
const fileSelect = { id: true, questionId: true, contentType: true, size: true, createdAt: true };
const applicationSelect = { consentRevision:true,jobEligibility: true, jobTermsVersion: true, jobStage: true, awardStage: true, awardUpdatedAt: true, interview: true, offerLetter: true, id: true, status: true, version: true, answers: true, scholarshipDeclarations: true, scholarshipScreening: true, profileSnapshot: true, opportunitySnapshot: true, feedback: true, submittedAt: true, withdrawnAt: true, publicParticipant: true, createdAt: true, opportunityId: true,
  opportunity: { select: opportunitySelect }, files: { select: fileSelect }, events: { select: { id: true, fromStatus: true, toStatus: true, jobStage: true, awardAction: true, feedback: true, createdAt: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] } };
const conflict = () => fail(409, "This opportunity or application changed. Reload the saved version before continuing.");
const unavailable = () => fail(404, "This opportunity or application is unavailable.");
const id = value => input.parse(input.identifier, value);
const day = now => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

export function createOpportunityService({ postMvpRegression = false, prisma, storage, imageStorage = null, now = () => new Date(), processFile = processEvidence, processImage = processPhoto, processBackground = processCoverPhoto }) {
  // No request, account, deployment setting or production route can enable recruitment.
  const advanced = postMvpRegression === true && Boolean(process.env.NODE_TEST_CONTEXT);
  async function transaction(work) {
    try { return await prisma.$transaction(work, { timeout: 15000 }); }
    catch (error) { if (["P2002", "P2034"].includes(error.code)) throw conflict(); throw error; }
  }
  async function lockOrganization(db, organizationId) {
    await db.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${organizationId} FOR UPDATE`;
  }
  async function lockOpportunity(db, opportunityId) {
    await db.$queryRaw`SELECT "id" FROM "Opportunity" WHERE "id" = ${opportunityId} FOR UPDATE`;
  }
  async function authorize(db, actor, organizationId, permission) {
    await assertNetworkSession(db, actor, now);
    if(typeof permission==="function")permission=await permission(db);
    const org = await db.organization.findFirst({ where: { id: organizationId, ...publicOrganization } });
    if (!org) throw unavailable();
    const member = await db.organizationMembership.findFirst({ where: { organizationId, accountId: actor.accountId, enabled: true }, select: { role: true, permissions: true, account: { select: { emailVerifiedAt: true } } } });
    if (!member || (member.role !== "PRIMARY_ADMIN" && !member.permissions.includes(permission))) throw fail(403, "Your organization role does not include this permission.");
    requireOrganizationProfile(org);
    if (!member.account.emailVerifiedAt) throw fail(403, "Verify your email before using organization tools.");
    await assertMfaSession(db, actor.accountId, actor.sessionId, now());
    return org;
  }
  async function organizationWork(actor, orgId, permission, work) {
    const organizationId = id(orgId);
    return transaction(async db => {
      await lockNetworkAccounts(db, [actor.accountId]);
      await lockOrganization(db, organizationId);
      await authorize(db, actor, organizationId, permission);
      const result = await work(db, organizationId);
      await authorize(db, actor, organizationId, permission);
      return result;
    });
  }
  async function ownerWork(actor, work) {
    return transaction(async db => {
      await lockNetworkAccounts(db, [actor.accountId]);
      await assertNetworkSession(db, actor, now);
      const result = await work(db);
      await assertNetworkSession(db, actor, now);
      return result;
    });
  }
  async function opportunity(db, opportunityId, organizationId) {
    const row = await db.opportunity.findFirst({ where: { id: opportunityId, ...(organizationId ? { organizationId } : { status: { notIn: ["DRAFT", "REMOVED"] }, organization: publicOrganization }) }, select: organizationId ? managedOpportunitySelect : opportunitySelect });
    if (!row) throw unavailable();
    return row;
  }
  async function openOpportunity(db, opportunityId) {
    const row = await opportunity(db, opportunityId);
    if (row.status !== "PUBLISHED" || row.deadline <= now()) throw fail(409, "This opportunity is no longer accepting applications.");
    if (row.type === "SCHOLARSHIP" && row.details?.openingDate &&
        !(scholarshipOpeningInstant(row.details) <= now()))
      throw fail(409, "Scholarship applications have not opened yet.");
    return row;
  }
  async function registrationState(db,actor,row,app){
    if(row.details?.competition?.participation || !row.details?.competition || (app&&app.status!=="DRAFT"))return;
    try{await entry(db,row,actor,app,{action:"SAVE"},now)}
    catch(error){if(![403,409].includes(error.status))throw error;row.registrationIssue=error.message}
    const c=row.details.competition;
    if(c.submitFrom&&+now()<Date.parse(instant(c.submitFrom,c.zone)))row.submissionPending=true;
  }
  async function ownedApplication(db, actor, applicationId) {
    const row = await db.opportunityApplication.findFirst({ where: { id: applicationId, applicantId: actor.accountId }, select: applicationSelect });
    if (!row) throw unavailable();
    if (!advanced && row.opportunity.type === "JOB") row.jobContact = await contactView(db,row);
    await registrationState(db,actor,row.opportunity,row);
    if (row.opportunity.type === "SCHOLARSHIP" && row.interview)
      row.canConfirmInterview = row.status === "SHORTLISTED" && !row.awardStage && !row.interview.confirmedAt &&
        !["CANCELLED", "REMOVED"].includes(row.opportunity.status) && Date.parse(row.interview.startsAt) > +now();
    // System expiry has no account actor. Project only the public outcome.
    if (advanced && row.jobStage === "OFFER_DECLINED") {
      const expiry = await db.hiringRecord.findFirst({ where: { applicationId, action: "EXPIRE" },
        select: { id: true, createdAt: true } });
      if (expiry) row.events.push({ ...expiry, systemAction: "EXPIRE", feedback: "Employment offer expired." });
    }
    return row;
  }
  async function event(db, actor, app, status, feedback = "") {
    await db.opportunityApplicationEvent.create({ data: { applicationId: app.id, actorId: actor.accountId, fromStatus: app.status, toStatus: status, feedback } });
  }
  // Award notices are sent separately. Keep history without duplicating inbox status changes.
  async function awardHistory(db, actor, app, action, feedback, status = app.status) {
    await db.opportunityApplicationEvent.create({ data: {
      applicationId: app.id, actorId: actor.accountId, fromStatus: app.status, toStatus: status,
      awardAction: action, feedback, dismissedAt: now(),
    } });
  }
  async function audit(db, actor, organizationId, action, entityId, data = {}) {
    await db.organizationStaffAudit.create({ data: { organizationId, actorId: actor.accountId, action, entityId, data } });
  }
  async function page(db, model, where, cursor, select) {
    let boundary = {};
    if (cursor) {
      const anchor = await db[model].findFirst({ where: { ...where, id: cursor }, select: { createdAt: true, id: true } });
      if (!anchor) throw fail(400, "This page is no longer available. Reload the list.");
      boundary = { OR: [{ createdAt: { lt: anchor.createdAt } }, { createdAt: anchor.createdAt, id: { lt: anchor.id } }] };
    }
    const rows = await db[model].findMany({ where: { AND: [where, boundary] }, select, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 21 });
    return { items: rows.slice(0, 20), nextCursor: rows.length > 20 ? rows[19].id : null };
  }
  // Return only applicants who opted in to public Challenge participation.
  // Consent to share an application with an organization never grants this access.
  // Blocked, suspended, unverified and withdrawn applicants are never exposed.
  async function challengeParticipantSummaries(db, viewer, opportunities) {
    const challengeIds = [...new Set(opportunities.filter(row => row.type === "CHALLENGE").map(row => row.id))];
    if (!challengeIds.length) return new Map();
    // Apply consent and both directions of blocking before counting or ranking.
    // One snapshot prevents a count and its preview from seeing different grants.
    const previews = await db.$queryRaw`
      WITH eligible AS (
        SELECT a."opportunityId", u.username, u."personId",
          count(*) OVER (PARTITION BY a."opportunityId")::int AS total,
          row_number() OVER (PARTITION BY a."opportunityId" ORDER BY a."submittedAt" DESC, a.id DESC) AS pos
        FROM "OpportunityApplication" a
        JOIN "Account" u ON u.id = a."applicantId" AND u.status = 'ACTIVE'
        JOIN "ManualIdentityRequest" m ON m."accountId" = u.id AND m.state = 'APPROVED'
        WHERE a."opportunityId" IN (${Prisma.join(challengeIds)})
          AND a."publicParticipant" AND a."submittedAt" IS NOT NULL
          AND a.status IN ('SUBMITTED','UNDER_REVIEW','SHORTLISTED','SELECTED')
          AND NOT EXISTS (
            SELECT 1 FROM "NetworkPair" n WHERE (n."leftBlocked" OR n."rightBlocked")
            AND ((n."leftAccountId" = u.id AND n."rightAccountId" = ${viewer.accountId})
              OR (n."rightAccountId" = u.id AND n."leftAccountId" = ${viewer.accountId})))
      )
      SELECT e."opportunityId", e.username, e.total, p."firstName", p."middleName", p."lastName", f."photoId"
      FROM eligible e JOIN "Person" p ON p.id = e."personId"
      LEFT JOIN "Profile" f ON f."personId" = p.id
      WHERE e.pos <= 3 ORDER BY e."opportunityId", e.pos`;
    const summaries = new Map(challengeIds.map(id => [id, { count: 0, members: [] }]));
    for (const row of previews) {
      const summary = summaries.get(row.opportunityId);
      summary.count = row.total;
      summary.members.push({
        username: row.username,
        name: [row.firstName,row.middleName,row.lastName].filter(Boolean).join(" "),
        photoId: row.photoId,
        verified: true,
      });
    }
    return summaries;
  }

  // All Challenges accept applications natively on BrightWay. The stored
  // legacy work-mode/location fields cannot redirect someone to an external site.
  function prepareOpportunity(data) {
    if (!advanced && data.type === "JOB" && data.details) {
      delete data.details.recruitmentStages;
      delete data.details.hiringDate;
    }
    if (data.type !== "CHALLENGE" && data.details?.competition) throw fail(400,"Invalid competition type.");
    if (data.type !== "CHALLENGE") return {
      ...data, jobDetails: data.type === "JOB" ? data.jobDetails : null, details: ["JOB", "SCHOLARSHIP"].includes(data.type) ? data.details : {}, prizes: [], sponsorLogoIds: [], backgroundAssetId: null,
      titleAssetId: null, collaboratorIds: [], postRequirements: [], maxApplicants: null,
    };
    const displayPrize = data.prizes.length
      ? data.prizes.map(challengePrizeValue).join(" · ").slice(0, 120)
      : data.prize;
    const c=data.details?.competition;
    const issue=validateCompetition(c,data.deadline,data.prizes);
    if(issue) throw fail(400,issue);
    return { ...data, jobDetails:null,details:c?{competition:c}:{},competitionCutoff:c?.registerBy?new Date(instant(c.registerBy,c.zone)):null,maxApplicants:null,location:c?.venue||"BrightWay",workMode:c?.format==="Hybrid"?"HYBRID":c?.format==="Physical"?"IN_PERSON":"REMOTE",prize:displayPrize };
  }
  function selectedAssets(data) {
    // A cover photo is supported for every opportunity type. Only Challenges
    // accept the additional sponsor, title and background media.
    const cover = data.coverAssetId ? [{ assetId: data.coverAssetId, kind: "COVER" }] : [];
    if (data.type !== "CHALLENGE") return cover;
    return [
      ...data.sponsorLogoIds.map(assetId => ({ assetId, kind: "SPONSOR_LOGO" })),
      ...(data.backgroundAssetId ? [{ assetId: data.backgroundAssetId, kind: "BACKGROUND" }] : []),
      ...(data.titleAssetId ? [{ assetId: data.titleAssetId, kind: "TITLE_IMAGE" }] : []),
      ...cover,
    ];
  }
  async function bindChallengeAssets(db, actor, orgId, oppId, data) {
    const requests = selectedAssets(data);
    if (!requests.length) return;
    const ids = requests.map(row => row.assetId);
    if (new Set(ids).size !== ids.length) throw fail(400, "An opportunity image cannot fill multiple roles.");
    // A recovered personal draft can outlive the one-day attachment window.
    const recovered = data.type === "CHALLENGE" && await db.competitionBuffer.findUnique({
      where:{ organizationId_authorId:{organizationId:orgId,authorId:actor.accountId} },
      select:{payload:true},
    });
    const buffer = recovered?.payload;
    const retained = [buffer?.coverAssetId,buffer?.backgroundAssetId,buffer?.titleAssetId,
      ...(Array.isArray(buffer?.sponsorLogoIds) ? buffer.sponsorLogoIds : [])].filter(v => ids.includes(v));
    const rows = await db.opportunityAsset.findMany({
      where: { id: { in: ids }, organizationId: orgId,
        OR: [{ opportunityId: oppId }, { opportunityId: null, uploaderId: actor.accountId,
          OR: [{createdAt: { gte: new Date(+now() - 86400000) }}, {id:{in:retained}}] }] },
      select: { id: true, kind: true, opportunityId: true },
    });
    if (rows.length !== ids.length || rows.some(row =>
      requests.find(request => request.assetId === row.id)?.kind !== row.kind)) {
      throw fail(400, "Upload valid opportunity images for this organization before saving.");
    }
    const pending = rows.filter(row => !row.opportunityId).map(row => row.id);
    if (pending.length) {
      const result = await db.opportunityAsset.updateMany({
        where: { id: { in: pending }, organizationId: orgId, uploaderId: actor.accountId,
          opportunityId: null },
        data: { opportunityId: oppId },
      });
      if (result.count !== pending.length) throw conflict();
    }
  }
  async function syncCollaborators(db, ownerOrganizationId, opportunityId, collaboratorIds) {
    if (collaboratorIds.includes(ownerOrganizationId))
      throw fail(400, "The publishing organization is already a host.");
    if (collaboratorIds.length) {
      const matches = await db.organization.findMany({
        where: { id: { in: collaboratorIds }, ...publicOrganization },
        select: { id: true },
      });
      if (matches.length !== collaboratorIds.length)
        throw fail(400, "Choose active, verified BrightWay organizations as collaborators.");
    }
    await db.opportunityCollaborator.deleteMany({
      where: { opportunityId, organizationId: { notIn: collaboratorIds } },
    });
    const existing = await db.opportunityCollaborator.findMany({
      where: { opportunityId }, select: { organizationId: true },
    });
    const present = new Set(existing.map(item => item.organizationId));
    const pending = collaboratorIds.filter(organizationId => !present.has(organizationId));
    for(const org of pending)await hosts(db,org,"invite:"+opportunityId+":"+randomUUID(),"New challenge collaboration invitation");
    if (pending.length) await db.opportunityCollaborator.createMany({
      data: pending.map(organizationId => ({
        id: randomUUID(), opportunityId, organizationId, state: "PENDING", invitedAt: now(),
      })),
    });
  }
  async function authorizedChallengeAsset(actor, assetId) {
    const asset = await prisma.opportunityAsset.findUnique({
      where: { id: id(assetId) },
      include: { opportunity: { select: {
        id: true, type:true, status: true, backgroundAssetId: true, titleAssetId: true, coverAssetId: true,
        sponsorLogoIds: true, organization: { select: {
          status: true, profileReadyAt: true, profilePhotoId: true, username: true,
          profileSetupStep: true, request: { select: { status: true } },
        } },
      } } },
    });
    if (!asset) throw unavailable();
    const row = asset.opportunity;
    const publicImage = row?.status === "PUBLISHED" &&
      (row.coverAssetId === asset.id || row.backgroundAssetId === asset.id || row.titleAssetId === asset.id ||
        row.sponsorLogoIds.includes(asset.id)) &&
      row.organization?.status === "ACTIVE" &&
      row.organization?.request?.status === "APPROVED" &&
      row.organization?.profileReadyAt &&
      row.organization?.profilePhotoId && row.organization?.username &&
      row.organization?.profileSetupStep === 5;
    if (publicImage) await assertNetworkSession(prisma, actor, now);
    else await organizationWork(actor, asset.organizationId, MANAGE, async db => {
      if(row?.type==="CHALLENGE"){
        const member=await db.organizationMembership.findFirst({where:{organizationId:asset.organizationId,accountId:actor.accountId,enabled:true}});
        if(member?.role!=="PRIMARY_ADMIN"&&!await db.competitionMember.findFirst({where:{opportunityId:row.id,accountId:actor.accountId,role:{in:["MANAGER","COORDINATOR"]}}}))throw unavailable()
      }
      const valid = await db.opportunityAsset.findFirst({ where: {
        id: asset.id, organizationId: asset.organizationId,
        ...(asset.opportunityId ? { opportunityId: asset.opportunityId }
          : { uploaderId: actor.accountId, opportunityId: null }),
      }, select: { id: true } });
      if (!valid) throw unavailable();
    });
    return asset;
  }
  // Members submit their existing first-party BrightWay posts. Check ownership
  // and published media inside the same transaction as the application.
  // Duration is an organizer review criterion until reliable video metadata is stored.
  async function validatePublishedChallengePosts(db, actor, requirements, answers) {
    const required = requirements.filter(item => item.type !== "CAPTION");
    if (!required.length) return;
    const ids = [...new Set(required.map(item => answers[item.id]))];
    const posts = await db.memberPost.findMany({
      where: { id: { in: ids }, authorId: actor.accountId, withdrawnAt: null,
        moderationStatus: "PUBLISHED" },
      select: { id: true, media: { where: { discardedAt: null },
        select: { kind: true, pageCount: true } } },
    });
    const byId = new Map(posts.map(post => [post.id, post]));
    for (const requirement of required) {
      const post = byId.get(answers[requirement.id]);
      if (!post) throw fail(400, "Select your own published BrightWay post for the Challenge.");
      const kind = requirement.type === "VIDEO_POST" ? "VIDEO"
        : requirement.type === "PHOTO_POST" ? "IMAGE" : "DOCUMENT";
      const attachments = post.media.filter(file => file.kind === kind);
      if (!attachments.length)
        throw fail(400, `Your ${requirement.type === "VIDEO_POST" ? "video" :
          requirement.type === "PHOTO_POST" ? "photo" : "PDF"} submission needs matching media.`);
      if (requirement.type === "PHOTO_POST" &&
          (attachments.length < requirement.minImages || attachments.length > requirement.maxImages))
        throw fail(400, "The photo count does not meet the Challenge requirements.");
      if (requirement.type === "DOCUMENT_POST" &&
          attachments.some(file => !file.pageCount || file.pageCount > requirement.maxPages))
        throw fail(400, "The PDF has more pages than the Challenge permits.");
    }
  }
  async function profileSnapshot(db, actor) {
    // Lock the profile alongside submission; completion is decided by the backend.
    const account = await db.account.findUniqueOrThrow({ where: { id: actor.accountId }, select: { username: true, personId: true, person: { select: { firstName: true, middleName: true, lastName: true } } } });
    await db.$queryRaw`SELECT "id" FROM "Profile" WHERE "personId" = ${account.personId} FOR UPDATE`;
    const row = await db.profile.findUnique({ where: { personId: account.personId }, select: ownerProfileSelect });
    const profile = row && profileView(row);
    if (!profile?.completion.complete) throw fail(403, "Complete your profile and verify your email before submitting an application.");
    return { name: [account.person.firstName, account.person.middleName, account.person.lastName].filter(Boolean).join(" "), username: account.username,
      headline: profile.headline, location: profile.location, skills: profile.skills, interests: profile.interests,
      credentials: await verifiedCredentials(db, row.id) };
  }
  async function lockApplicationOpportunity(db, actor, applicationId) {
    const app = await ownedApplication(db, actor, applicationId);
    await lockOrganization(db, app.opportunity.organizationId);
    await lockOpportunity(db, app.opportunityId);
    return ownedApplication(db, actor, applicationId);
  }
  const eligibleReviewer = { enabled: true, account: { status: "ACTIVE", emailVerifiedAt: { not: null } },
    OR: [{ role: "PRIMARY_ADMIN" }, { permissions: { has: REVIEW } }] };
  async function reviewerMembership(db, actor, organizationId) {
    const member = await db.organizationMembership.findFirst({ where: { ...eligibleReviewer, organizationId, accountId: actor.accountId },
      select: { id: true, role: true, accountId: true } });
    if (!member) throw fail(403, "Your reviewer access is unavailable.");
    return member;
  }
  function reviewerScope(member) {
    return { OR: [
      { opportunity: vacancyScope(member) },
      { opportunity: {type:"EVENT"} },
      { opportunity: {type:"CHALLENGE",applications:{none:{applicantId:member.accountId}},...(member.role==="PRIMARY_ADMIN"?{}:{competitionMembers:{some:{accountId:member.accountId,role:"REVIEWER"}}})} },
      { opportunity: { type: "SCHOLARSHIP" }, ...(member.role === "PRIMARY_ADMIN" ? {} :
        { scholarshipReviews: { some: { active: true, membershipId: member.id } } }) },
    ] };
  }
  async function reviewedApplication(db, actor, organizationId, applicationId) {
    const member = await reviewerMembership(db, actor, organizationId);
    const app = await db.opportunityApplication.findFirst({ where: { id: applicationId, submittedAt: { not: null }, opportunity: { organizationId }, ...reviewerScope(member) }, select: { ...applicationSelect, applicantId: true, interviewAssessment: true } });
    if (!app) throw unavailable();
    return app;
  }
  const scholarshipTerms = app => app.opportunitySnapshot?.details || app.opportunity.details || {};
  const reviewOpen = app => ["SUBMITTED", "UNDER_REVIEW"].includes(app.status) && !["CANCELLED", "REMOVED"].includes(app.opportunity.status);
  async function currentReviews(db, app) {
    return db.scholarshipReview.findMany({ where: { applicationId: app.id, active: true,
      membership: { ...eligibleReviewer, organizationId: app.opportunity.organizationId, accountId: { not: app.applicantId } } },
      orderBy: { id: "asc" } });
  }
  async function reviewProjection(db, actor, orgId, app) {
    const { applicantId, interviewAssessment, ...result } = app;
    if (app.opportunity.type === "JOB") {
      if (!advanced) return { ...result, canReview: false, jobContact: await contactView(db,app,actor.accountId) };
      const member = await reviewerMembership(db, actor, orgId);
      return { ...result, canReview: false, recruitment: await jobs.project(db, member, app) };
    }
    if(app.opportunity.details?.competition){
      const primary=(await reviewerMembership(db,actor,orgId)).role==="PRIMARY_ADMIN";
      return {...result,canFinalizeChallenge:primary,canReview:applicantId!==actor.accountId && app.consentRevision===app.opportunity.competitionRevision && app.opportunity.status!=="PAUSED"};
    }
    if (app.opportunity.type !== "SCHOLARSHIP") return { ...result, canReview: applicantId !== actor.accountId };
    const member = await reviewerMembership(db, actor, orgId);
    const admin = member.role === "PRIMARY_ADMIN" && applicantId !== actor.accountId;
    if (!admin) {
      delete result.interview;
      delete result.offerLetter;
    }
    const reviews = await currentReviews(db, app);
    const own = reviews.find(r => r.membershipId === member.id);
    const details = scholarshipTerms(app), method = selectionMethod(details);
    const activeCount = await db.scholarshipReview.count({ where: { applicationId: app.id, active: true } });
    const summary = selectionSummary(method, reviews, activeCount);
    const candidates = admin ? await db.organizationMembership.findMany({
      where: { ...eligibleReviewer, organizationId: orgId, accountId: { not: applicantId } },
      select: { id: true, account: { select: { username: true, person: { select: { firstName: true, lastName: true } } } } },
      orderBy: { id: "asc" },
    }) : [];
    return { ...result, ...(admin ? { interviewAssessment } : {}), canReview: admin, scholarshipReview: {
      method, criteria: scholarshipCriteria(details), selectionCriteria: details.selectionCriteria || [], rubric: details.scoringRubric || [],
      canAssign: admin && reviewOpen(app), canAssess: Boolean(own && reviewOpen(app)), ownAssessment: own?.assessment || null,
      candidates: candidates.map(m => ({ id: m.id, name: [m.account.person.firstName, m.account.person.lastName].filter(Boolean).join(" "), username: m.account.username })),
      // Individual reviewers do not see colleagues' assessments or scores.
      ...(admin ? { reviews, summary } : { summary: { assigned: reviews.length, completed: summary.completed } }),
    } };
  }
  function ensureReviewOpen(app) {
    if (app.opportunity.type !== "SCHOLARSHIP" || !reviewOpen(app)) throw fail(409, "This scholarship application is not open for assessment.");
  }
  const jobs = recruitment({ now, organizationWork, reviewerMembership, eligibleReviewer, review: REVIEW,
    lockOpportunity, audit, reviewedApplication, reviewProjection, page });
  const service = {
    async jobInbox(actor, query, organizationId) {
      const { cursor } = input.parse(input.listInput, query);
      async function inbox(db, orgId) {
        const scope = orgId ? reviewerScope(await reviewerMembership(db,actor,orgId)) : { applicantId: actor.accountId };
        const where = { ...scope, submittedAt: { not:null }, status: { not:"WITHDRAWN" },
          opportunity: { type:"JOB", organization:publicOrganization, ...(orgId ? { organizationId:orgId } : {}),
            status:{notIn:["CANCELLED","REMOVED"]} },
          jobContact:{consentAt:{not:null},stoppedAt:null,messages:{some:{}}} };
        const result = await page(db,"opportunityApplication",where,cursor,{
          id:true, applicantId:true, opportunity:{select:{ title:true,organization:{select:{name:true}} }},
          jobContact:{select:{ name:true, messages:{ where:{employer:true},orderBy:[{createdAt:"desc"},{id:"desc"}],take:1,select:{senderId:true} } }}
        });
        const items = [];
        for (const row of result.items) {
          const peer = orgId ? row.applicantId : row.jobContact.messages[0]?.senderId;
          if (peer && await contactAllowed(db,actor.accountId,peer))
            items.push({ id:row.id, title:row.opportunity.title, counterpart:orgId ? row.jobContact.name : row.opportunity.organization.name });
        }
        return {items,nextCursor:result.nextCursor};
      }
      return organizationId ? organizationWork(actor,organizationId,REVIEW,inbox) : ownerWork(actor,inbox);
    },
    communicate: jobCommunication({ organizationWork, ownerWork, reviewedApplication, lockApplicationOpportunity,
      review: REVIEW, audit, now, publicOrganization, reviewerMembership, reviewerScope }),
    ...(advanced ? jobs.methods : {}),
    ...competitions({organizationWork,lockOpportunity,audit,now}),
    ...participation({profileSnapshot,validatePublishedChallengePosts,organizationWork,ownerWork,lockOrganization,lockOpportunity,opportunity,now,storage,processFile,publicOrganization,
      requeueUpload: uploadId => transaction(db => requeueChallengeUpload(db, uploadId, now()))}),
    ...(advanced ? hiring({organizationWork,ownerWork,reviewerMembership,lockOrganization,lockOpportunity,audit,now}) : {}),
    applicationProfile: actor => ownerWork(actor, db => profileSnapshot(db, actor)),
    listSearches: actor => ownerWork(actor, db => db.jobSearch.findMany({
      where: { accountId: actor.accountId }, orderBy: { createdAt: "desc" },
    })),
    saveSearch(actor, body) {
      const data = input.parse(input.searchInput, body);
      return ownerWork(actor, async db => {
        const accountId = actor.accountId;
        const current = await db.jobSearch.findMany({ where: { accountId }, select: { name: true } });
        if (current.length >= 30) throw fail(400, "Remove a saved search first. You can keep up to 30.");
        if (current.some(s => s.name === data.name)) throw fail(409, "Choose another search name.");
        return db.jobSearch.create({ data: { accountId, ...data } });
      });
    },
    changeSearch(actor, searchId, body) {
      const { expectedVersion, alerts } = input.parse(input.alertInput, body);
      return ownerWork(actor, async db => {
        const where = { id: id(searchId), accountId: actor.accountId, version: expectedVersion };
        const result = alerts === null ? await db.jobSearch.deleteMany({ where })
          : await db.jobSearch.updateMany({ where, data: { alerts, version: { increment: 1 } } });
        if (!result.count) throw conflict();
        return { updated: true };
      });
    },
    jobDraft(actor, organizationId, body) {
      return organizationWork(actor, organizationId, MANAGE, async (db, orgId) => {
        const key = { organizationId: orgId, authorId: actor.accountId };
        const where = { organizationId_authorId: key };
        const existing = await db.jobEditorDraft.findUnique({ where });
        if (body === undefined) return existing || { payload: null, version: 0 };
        const { expectedVersion, draft } = input.parse(input.editorInput, body);
        if (expectedVersion !== (existing?.version || 0)) throw conflict();
        const payload = draft ?? Prisma.DbNull;
        return db.jobEditorDraft.upsert({ where, create: { ...key, payload }, update: { payload, version: { increment: 1 } } });
      });
    },
    async searchCollaborators(actor, organizationId, query) {
      const { q } = input.parse(input.collaboratorSearchInput, query);
      return organizationWork(actor, organizationId, MANAGE, async (db, ownId) => {
        const term = q.replace(/^@/u, "").trim();
        if (term.length < 2) throw fail(400, "Enter at least two letters of an organization name or username.");
        const rows = await db.organization.findMany({
          where: { id: { not: ownId }, ...publicOrganization,
            OR: [{ name: { contains: term, mode: "insensitive" } },
              { username: { contains: term, mode: "insensitive" } }] },
          select: organizationSelect, orderBy: [{ name: "asc" }, { id: "asc" }], take: 10,
        });
        return { items: rows };
      });
    },
    async collaborationInvitations(actor, organizationId) {
      return organizationWork(actor, organizationId, MANAGE, async (db, orgId) => ({
        items: await db.opportunityCollaborator.findMany({
          where: { organizationId: orgId, state: { in: ["PENDING", "ACCEPTED"] },
            opportunity: { type: "CHALLENGE", status: { notIn: ["CANCELLED", "REMOVED"] } } },
          orderBy: [{ invitedAt: "desc" }, { id: "desc" }], take: 40,
          select: { opportunityId: true, state: true, invitedAt: true,
            opportunity: { select: { id: true, title: true, status: true,
              organization: { select: organizationSelect } } } },
        }),
      }));
    },
    async respondCollaboration(actor, organizationId, opportunityId, body) {
      const { decision } = input.parse(input.collaboratorResponseInput, body);
      return organizationWork(actor, organizationId, MANAGE, async (db, orgId) => {
        const oppId = id(opportunityId);
        await lockOpportunity(db, oppId);
        const invitation = await db.opportunityCollaborator.findUnique({
          where: { opportunityId_organizationId: { opportunityId: oppId, organizationId: orgId } },
          select: { id: true, state: true, opportunity: { select: { type: true, status: true } } },
        });
        if (!invitation || invitation.opportunity.type !== "CHALLENGE" ||
            ["CANCELLED", "REMOVED"].includes(invitation.opportunity.status)) throw unavailable();
        if (invitation.state !== "PENDING") throw conflict();
        await db.opportunityCollaborator.update({
          where: { id: invitation.id }, data: { state: decision, respondedAt: now() },
        });
        const host=await db.opportunity.findUniqueOrThrow({where:{id:oppId}});
        await hosts(db,host.organizationId,invitation.id+decision,"Challenge collaboration "+decision.toLowerCase()+" · "+host.title);
        await audit(db, actor, orgId, "CHALLENGE_COLLABORATION_" + decision, invitation.id);
        return { opportunityId: oppId, state: decision };
      });
    },
    async uploadChallengeAsset(actor, organizationId, query, bytes, contentType) {
      const { kind } = input.parse(input.challengeAssetUploadInput, query);
      if (!["image/png", "image/jpeg", "image/webp"].includes(contentType))
        throw fail(415, "Choose a JPEG, PNG or WebP image.");
      if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > 5 * 1024 * 1024)
        throw fail(413, "Choose an image up to 5 MiB.");
      if (!imageStorage) throw fail(503, "Challenge image storage is unavailable.");
      const orgId = id(organizationId);
      await organizationWork(actor, orgId, MANAGE, async db => {
        const since = new Date(+now() - 86400000);
        const uploads = await db.opportunityAsset.count({ where: { organizationId: orgId,
          uploaderId: actor.accountId, createdAt: { gte: since } } });
        if (uploads >= 30) throw fail(429, "Your daily Challenge image upload limit has been reached.");
      });
      imageStorage.check();
      const image = ["BACKGROUND", "COVER"].includes(kind)
        ? await processBackground(bytes, contentType)
        : await processImage(bytes, contentType);
      const key = `challenges/${orgId}/${randomUUID()}`;
      try {
        await imageStorage.put(key, image.bytes, "image/webp");
        return await organizationWork(actor, orgId, MANAGE, async db => {
          return db.opportunityAsset.create({
            data: { organizationId: orgId, uploaderId: actor.accountId,
              kind, storageKey: key, size: image.bytes.length, createdAt: now() },
            select: { id: true, kind: true, size: true },
          });
        });
      } catch (error) {
        await imageStorage.delete(key).catch(() => {});
        throw error;
      }
    },
    async readChallengeAsset(actor, assetId) {
      if (!imageStorage) throw fail(503, "Challenge image storage is unavailable.");
      const asset = await authorizedChallengeAsset(actor, assetId);
      const bytes = await imageStorage.get(asset.storageKey, { maxBytes: 3 * 1024 * 1024 });
      const latest = await authorizedChallengeAsset(actor, assetId);
      if (latest.storageKey !== asset.storageKey ||
          latest.opportunityId !== asset.opportunityId) throw conflict();
      return { bytes, contentType: "image/webp" };
    },
    async browse(actor, query) {
      const q = input.parse(input.browseInput, query);
      await assertNetworkSession(prisma, actor, now);
      // Rank exact titles first, then prefixes, then other text matches. Every
      // cursor is looked up inside this same authorized query and filter scope.
      const filters = Object.fromEntries(Object.entries(q).filter(([key,value]) =>
        value !== "" && !["type","cursor","following","saved","sort","hostId"].includes(key)));
      const filteredJobs = q.type === "JOB" && Object.keys(filters).length > 0;
      const term = q.q.replace(/[\\%_]/g, "\\$&"), pattern = `%${term}%`, prefix = `${term}%`;
      const rows = await prisma.$queryRaw(Prisma.sql`
        WITH candidates AS (
          SELECT o."id", o."createdAt", CASE
            WHEN ${q.sort === "deadline"} THEN -extract(epoch FROM o.deadline)
            WHEN ${q.sort === "newest"} THEN extract(epoch FROM o."publishedAt")
            WHEN lower(o."title") = lower(${q.q}) THEN 3
            WHEN o."title" ILIKE ${prefix} THEN 2 ELSE 1 END AS rank
          FROM "Opportunity" o JOIN "Organization" org ON org."id" = o."organizationId"
          JOIN "OrganizationRequest" r ON r."id" = org."requestId"
          ${filteredJobs ? Prisma.sql`CROSS JOIN LATERAL bw_job_filter(o,org."name",${JSON.stringify(filters)}::jsonb,${now()}::timestamp) filter_result` : Prisma.empty}
          WHERE o."status" = 'PUBLISHED' AND o."deadline" > ${now()}
            AND org."status" = 'ACTIVE' AND r."status" = 'APPROVED' AND org."profileReadyAt" IS NOT NULL
            AND org."profilePhotoId" IS NOT NULL AND org."username" IS NOT NULL AND org."profileSetupStep" = 5
            ${q.hostId ? Prisma.sql`AND o."organizationId" = ${q.hostId}` : Prisma.empty}
          ${q.type ? Prisma.sql`AND o."type"::text = ${q.type}` : Prisma.empty}
            ${filteredJobs ? Prisma.sql`AND filter_result.matched`
              : q.q ? Prisma.sql`AND (o."title" ILIKE ${pattern} OR o."description" ILIKE ${pattern} OR o."location" ILIKE ${pattern} OR org."name" ILIKE ${pattern})` : Prisma.empty}
            ${q.following ? Prisma.sql`AND EXISTS (SELECT 1 FROM "NetworkFollow" f WHERE f."followerId" = ${actor.accountId} AND f."targetOrganizationId" = org."id" AND f."active" = true)` : Prisma.empty}
            ${q.saved ? Prisma.sql`AND EXISTS (SELECT 1 FROM "OpportunitySave" s WHERE s."accountId" = ${actor.accountId} AND s."opportunityId" = o."id")` : Prisma.empty}
        ) SELECT c.* FROM candidates c
        ${q.cursor ? Prisma.sql`WHERE EXISTS (SELECT 1 FROM candidates a WHERE a."id" = ${q.cursor}
          AND (c.rank, c."createdAt", c."id") < (a.rank, a."createdAt", a."id"))` : Prisma.empty}
        ORDER BY c.rank DESC, c."createdAt" DESC, c."id" DESC LIMIT 21`);
      const selected = await prisma.opportunity.findMany({ where: { id: { in: rows.slice(0, 20).map(r => r.id) }, status: "PUBLISHED", deadline: { gt: now() }, organization: publicOrganization }, select: opportunitySelect });
      const byId = new Map(selected.map(r => [r.id, r]));
      const saves = selected.length ? await prisma.opportunitySave.findMany({
        where: { accountId: actor.accountId, opportunityId: { in: selected.map(row => row.id) } },
        select: { opportunityId: true },
      }) : [];
      const savedIds = new Set(saves.map(row => row.opportunityId));
      const participantSummaries = await challengeParticipantSummaries(prisma, actor, selected);
      await assertNetworkSession(prisma, actor, now);
      return { items: rows.slice(0, 20).map(r => byId.get(r.id)).filter(Boolean)
        .map(row => ({ ...row, saved: savedIds.has(row.id),
          ...(row.type === "CHALLENGE" ? { participantSummary: participantSummaries.get(row.id) ?? { count: 0, members: [] } } : {}),
        })), nextCursor: rows.length > 20 ? rows[19].id : null };
    },
    async detail(actor, opportunityId) {
      return ownerWork(actor, async db => {
        const row = await opportunity(db, id(opportunityId));
        const application = await db.opportunityApplication.findUnique({ where: { opportunityId_applicantId: { opportunityId: row.id, applicantId: actor.accountId } }, select: { id: true, status: true, version: true } });
        const saved = await db.opportunitySave.findUnique({ where: { accountId_opportunityId: { accountId: actor.accountId, opportunityId: row.id } }, select: { accountId: true } });
        await registrationState(db,actor,row,application);
        const participants = await challengeParticipantSummaries(db, actor, [row]);
        return { opportunity: { ...row, saved: Boolean(saved),
          ...(row.type === "CHALLENGE" ? { participantSummary: participants.get(row.id) ?? { count: 0, members: [] } } : {}),
        }, application };
      });
    },
    async saveOpportunity(actor, opportunityId, body) {
      const { saved } = input.parse(input.saveInput, body), oppId = id(opportunityId);
      return ownerWork(actor, async db => {
        const row = await db.opportunity.findFirst({
          where: { id: oppId, status: "PUBLISHED", deadline: { gt: now() }, organization: publicOrganization },
          select: { id: true },
        });
        if (!row) throw unavailable();
        const key = { accountId: actor.accountId, opportunityId: oppId };
        if (saved) {
          await db.opportunitySave.upsert({
            where: { accountId_opportunityId: key },
            create: key,
            update: {},
          });
        } else {
          await db.opportunitySave.deleteMany({ where: key });
        }
        return { saved };
      });
    },
    async getScholarshipDraft(actor, organizationId) {
      return organizationWork(actor, organizationId, MANAGE, async (db, orgId) => {
        const row = await db.scholarshipEditorDraft.findUnique({
          where: { organizationId_authorId: { organizationId: orgId, authorId: actor.accountId } },
          select: { payload: true, updatedAt: true },
        });
        return { draft: row?.payload ?? null, updatedAt: row?.updatedAt ?? null };
      });
    },
    async saveScholarshipDraft(actor, organizationId, body) {
      const { draft } = input.parse(input.scholarshipEditorDraftInput, body);
      return organizationWork(actor, organizationId, MANAGE, async (db, orgId) => {
        const key = { organizationId: orgId, authorId: actor.accountId };
        const row = await db.scholarshipEditorDraft.upsert({
          where: { organizationId_authorId: key },
          create: { ...key, payload: draft },
          update: { payload: draft },
          select: { updatedAt: true },
        });
        return { updatedAt: row.updatedAt };
      });
    },
    async deleteScholarshipDraft(actor, organizationId) {
      return organizationWork(actor, organizationId, MANAGE, async (db, orgId) => {
        await db.scholarshipEditorDraft.deleteMany({ where: { organizationId: orgId, authorId: actor.accountId } });
        return { deleted: true };
      });
    },
    async list(actor, organizationId, query) {
      const q = input.parse(input.listInput, query);
      return organizationWork(actor,organizationId,MANAGE,async(db,orgId)=>{
        const primary=await db.organizationMembership.findFirst({where:{organizationId:orgId,accountId:actor.accountId,role:"PRIMARY_ADMIN",enabled:true}});
        const where={organizationId:orgId};
        if(!primary)where.OR=[{type:{not:"CHALLENGE"}},{competitionMembers:{some:{accountId:actor.accountId,role:{in:["MANAGER","COORDINATOR"]}}}}];
        const result = await page(db,"opportunity",where,q.cursor,{
          ...managedOpportunitySelect,
          competitionMembers:{where:{accountId:actor.accountId},select:{role:true}},
        });
        result.items = result.items.map(({competitionMembers,...row}) => row.type !== "CHALLENGE" ? row : {
          ...row, competitionRole: primary ? "ADMIN" : competitionMembers[0]?.role,
          canApproveCompetition: Boolean(primary && row.approvalBy && row.approvalBy !== actor.accountId && row.authorId !== actor.accountId),
        });
        return result;
      });
    },
    async create(actor, organizationId, body) {
      const { requestKey, ...parsed } = input.parse(input.createInput, body);
      const data = prepareOpportunity(parsed);
      const hash = createHash("sha256").update(JSON.stringify(data)).digest("hex");
      return organizationWork(actor, organizationId, MANAGE, async (db, orgId) => {
        const prior = await db.opportunity.findUnique({ where: { organizationId_authorId_requestKey: { organizationId: orgId, authorId: actor.accountId, requestKey } } });
        if (prior) {
          if (prior.inputHash !== hash) throw conflict();
          const existing = await opportunity(db, prior.id, orgId);
          if (existing.type === "CHALLENGE") await requireManager(db, actor, existing, "REPLAY");
          return existing;
        }
        if (Date.parse(data.deadline) <= +now()) throw fail(400, "Choose a future application deadline.");
        const { collaboratorIds, ...persisted } = data;
        persisted.jobDetails = data.jobDetails ?? Prisma.DbNull;
        const row = await db.opportunity.create({ data: { ...persisted, deadline: new Date(data.deadline), organizationId: orgId, authorId: actor.accountId, requestKey, inputHash: hash }, select: { id: true } });
        await bindChallengeAssets(db, actor, orgId, row.id, data);
        await syncCollaborators(db, orgId, row.id, collaboratorIds);
        if(data.type==="CHALLENGE")await record(db,actor,row.id,"CREATE",now);
        await audit(db, actor, orgId, "OPPORTUNITY_CREATED", row.id);
        return opportunity(db, row.id, orgId);
      });
    },
    async edit(actor, organizationId, opportunityId, body) {
      const { expectedVersion, ...parsed } = input.parse(input.editInput, body);
      const data = prepareOpportunity(parsed);
      return organizationWork(actor, organizationId, MANAGE, async (db, orgId) => {
        await lockOpportunity(db, id(opportunityId));
        const row = await opportunity(db, opportunityId, orgId);
        if (row.version !== expectedVersion) throw conflict();
        if(row.type==="CHALLENGE"){
          await requireManager(db,actor,row,"EDIT");
          if(data.type!==row.type||row.details?.competition&&!data.details?.competition)throw conflict();
          const c=data.details?.competition;
          if(row.publishedAt && !!row.details?.competition?.participation!==!!c?.participation) throw fail(409,"Published registration workflow is locked.");
          if(c?.participation && c.limit && await db.challengeEntry.count({where:{opportunityId:row.id,state:{in:["DRAFT","PENDING","RETURNED","APPROVED"]}}})>c.limit)throw fail(409,"Existing entries exceed this limit.");
          if(row.publishedAt&&row.details?.competition?.approval&&!c?.approval)throw fail(409,"Keep independent approval enabled.");
          if(row.publishedAt&&row.details?.competition?.access!==c?.access&&row.details?.competition)throw fail(409,"Published access rules are locked.");
          if(c?.limit&&await db.opportunityApplication.count({where:{opportunityId:row.id,status:{not:"WITHDRAWN"}}})>c.limit)throw fail(409,"Existing registrations exceed this limit.");
        }
        if (!["DRAFT", "PAUSED"].includes(row.status)) throw fail(409, "Pause this opportunity before editing it.");
        if (row.publishedAt && (!isDeepStrictEqual(row.questions, data.questions) ||
            !isDeepStrictEqual(row.postRequirements, data.postRequirements) || row.type !== data.type ||
            !isDeepStrictEqual(requiredDocumentLabels(row.type, row.details || {}),
              requiredDocumentLabels(data.type, data.details || {}))))
          throw fail(409, "The type, post requirements, and application questions are locked after first publication.");
        if (row.type === "JOB" && row.details?.eligibilityVersion === 1 && data.type === "JOB" && data.details?.eligibilityVersion !== 1)
          throw fail(409, "Keep the eligibility rules enabled when editing this job.");
        if (row.publishedAt && row.type === "JOB" && (row.details?.vacancies ?? null) !== (data.details?.vacancies ?? null))
          throw fail(409, "Published vacancy counts cannot be changed in the editor.");
        if (row.publishedAt && row.type === "SCHOLARSHIP") {
          const critical = ["category", "academicLevels", "fundingType", "currency", "value", "awardsAvailable",
            "eligibleCountries", "minAge", "maxAge", "education", "academicPerformance",
            "financialNeedRequired", "eligibilityCriteria", "eligibilityPriority", "targetGender", "fieldsOfStudy", "targetDiscipline",
            "workExperienceRequired", "experienceMonths", "languages", "selectionMethod", "scoringRubric", "selectionCriteria", "selectionStages",
            "awardDuration", "renewalConditions", "fundingMonths", "tuitionPercent", "livingAllowance", "livingAllowanceAmount",
            "accommodation", "travelSupport", "healthInsurance", "learningMaterials", "benefits"];
          if (critical.some(key => !isDeepStrictEqual(row.details?.[key] ?? null, data.details?.[key] ?? null)))
            throw fail(409, "Published scholarship awards and eligibility are locked. Create a new scholarship if these terms must change.");
        }
        if (Date.parse(data.deadline) <= +now()) throw fail(400, "Choose a future application deadline.");
        const { collaboratorIds, ...persisted } = data;
        persisted.jobDetails = data.jobDetails ?? Prisma.DbNull;
        await bindChallengeAssets(db, actor, orgId, row.id, data);
        await syncCollaborators(db, orgId, row.id, collaboratorIds);
        await db.opportunity.update({ where: { id: row.id }, data: { ...persisted, ...(row.publishedAt && data.details?.competition ? {competitionRevision:expectedVersion+1}:{}),deadline: new Date(data.deadline), version: { increment: 1 } } });
        if(data.type==="CHALLENGE")await record(db,actor,row.id,"EDIT",now);
        await audit(db, actor, orgId, "OPPORTUNITY_EDITED", row.id);
        return opportunity(db, row.id, orgId);
      });
    },
    async setStatus(actor, organizationId, opportunityId, body) {
      const data = input.parse(input.statusInput, body);
      return organizationWork(actor, organizationId, MANAGE, async (db, orgId) => {
        await lockOpportunity(db, id(opportunityId));
        const row = await opportunity(db, opportunityId, orgId);
        if (row.version !== data.expectedVersion) throw conflict();
        if(row.type==="CHALLENGE")await requireManager(db,actor,row,data.status);
        if (!input.opportunityTransitions[row.status].includes(data.status)) throw fail(409, "This opportunity cannot move to that status.");
        if (data.status === "PUBLISHED" && row.deadline <= now()) throw fail(409, "Set a future deadline before publishing.");
        if (data.status === "PUBLISHED" && row.type === "SCHOLARSHIP" && !row.organization?.verifiedAt)
          throw fail(403, "Your organization must be verified before publishing a scholarship.");
        if (data.status === "PUBLISHED" && (!row.publishedAt || Object.keys(row.details || {}).length > 0)) {
          const issues = opportunityPublicationIssues(row, +now());
          if (issues.length) throw fail(400, issues[0]);
        }
        await db.opportunity.update({ where: { id: row.id }, data: { status: data.status, approvalBy:null, version: { increment: 1 }, ...(data.status === "PUBLISHED" && !row.publishedAt ? { publishedAt: now() } : {}) } });
        if (row.type === "JOB" && data.status === "PUBLISHED") {
          await db.$executeRaw`INSERT INTO "JobPublication" ("opportunityId", version, terms, "publishedAt")
            SELECT id, version, to_jsonb(o)-ARRAY['inputHash','requestKey','authorId'], ${now()}
            FROM "Opportunity" o WHERE id=${row.id}`;
          await db.$executeRaw`INSERT INTO "PlatformNotification" (id, "recipientId", "eventKey", kind, title, href)
            SELECT gen_random_uuid()::text, a.id, 'job-match:' || o.id, 'JOB_MATCH', 'New job match · ' || o.title, '/opportunities/' || o.id
            FROM "Opportunity" o JOIN "Organization" org ON org.id=o."organizationId"
            JOIN "Account" a ON a.status='ACTIVE' AND a.id<>${actor.accountId}
            WHERE o.id=${row.id} AND EXISTS (SELECT FROM "JobSearch" s CROSS JOIN LATERAL bw_job_filter(o,org.name,s.filters,${now()}::timestamp) matched_job
              WHERE s.alerts AND s."accountId"=a.id AND matched_job.matched)
            ON CONFLICT ("recipientId","eventKey") DO NOTHING`;
        }
        if(row.type==="CHALLENGE")await record(db,actor,row.id,data.status,now,{requester:row.approvalBy});
        await audit(db, actor, orgId, "OPPORTUNITY_" + data.status, row.id);
        return opportunity(db, row.id, orgId);
      });
    },
    async saveApplication(actor, opportunityId, body) {
      const data = input.parse(input.applicationInput, body), oppId = id(opportunityId);
      return ownerWork(actor, async db => {
        const target = await db.opportunity.findUnique({ where: { id: oppId }, select: { organizationId: true } });
        if (!target) throw unavailable();
        await lockOrganization(db, target.organizationId);
        await lockOpportunity(db, oppId);
        const row = await openOpportunity(db, oppId);
        if (row.version !== data.expectedOpportunityVersion) throw conflict();
        const previous = await db.opportunityApplication.findUnique({ where: { opportunityId_applicantId: { opportunityId: oppId, applicantId: actor.accountId } }, include: { files: true } });
        if ((previous?.version || 0) !== data.expectedVersion || (previous && previous.status !== "DRAFT")) throw conflict();
        if(row.details?.competition?.participation) throw fail(409,"Use competition registration.");
        if(row.type==="CHALLENGE")await entry(db,row,actor,previous,data,now);
        input.validateAnswers(row.questions, data.answers, previous?.files || [], data.action === "SUBMIT",
          row.type === "CHALLENGE" ? row.postRequirements : []);
        const submit = data.action === "SUBMIT";
        if (submit && ["JOB", "SCHOLARSHIP"].includes(row.type) && row.details?.applicationLimit != null) {
          const activeApplications = await db.opportunityApplication.count({
            where: { opportunityId: oppId, submittedAt: { not: null },
              status: { not: "WITHDRAWN" } },
          });
          if (activeApplications >= row.details.applicationLimit)
            throw fail(409, "This opportunity has reached its application limit.");
        }
        if (submit && !data.shareProfile) throw fail(400, "Confirm sharing your application and professional profile with this organization.");
        if (submit && row.type === "CHALLENGE")
          await validatePublishedChallengePosts(db, actor, row.postRequirements, data.answers);
        let declarations, screening;
        if (row.type === "SCHOLARSHIP") {
          const criteria = scholarshipCriteria(row.details || {});
          declarations = data.scholarshipDeclarations ?? previous?.scholarshipDeclarations ?? {};
          const issues = screeningIssues(criteria, declarations, submit);
          if (issues.length) throw fail(400, issues[0]);
          if (submit) screening = criteria.map(c => ({ ...c, declaration: declarations[c.id] }));
        } else if (data.scholarshipDeclarations !== undefined) throw fail(400, "Eligibility declarations apply only to scholarships.");
        const snapshot = submit ? await profileSnapshot(db, actor) : null;
        let jobEligibility;
        if (row.type === "JOB") {
          const criteria = jobCriteria(row.details || {});
          const answers = data.jobDeclarations ?? (previous?.jobTermsVersion === row.version ? previous.jobEligibility?.declarations : null) ?? {};
          const issue = jobIssue(criteria, answers, submit && row.details?.eligibilityVersion === 1);
          if (issue) throw fail(400, issue);
          jobEligibility = { criteria, declarations: answers };
        } else if (data.jobDeclarations) throw fail(400, "Job declarations require a job.");
        if (row.type !== "JOB" && (data.jobContact !== undefined || data.contactConsent !== undefined))
          throw fail(400, "Contact details require a job application.");
        const contact = row.type === "JOB" && !advanced ? validateContact(data.jobContact,submit,data.contactConsent) : null;
        const saved = { answers: data.answers,
          ...(jobEligibility ? { jobEligibility, jobTermsVersion: row.version } : {}),
          ...(declarations !== undefined ? { scholarshipDeclarations: declarations } : {}),
          ...(screening !== undefined ? { scholarshipScreening: screening } : {}),
          ...(submit && row.details?.competition?{consentRevision:row.competitionRevision}:{}),
          ...(submit ? { publicParticipant: row.type === "CHALLENGE" && data.publicParticipant } : {}),
          ...(submit && row.type === "JOB" ? { jobStage: "RECEIVED" } : {}),
          ...(submit ? { status: "SUBMITTED", submittedAt: now(), profileSnapshot: snapshot,
          opportunitySnapshot: { title: row.title, type: row.type, organization: row.organization.name, questions: row.questions, description: row.description, location: row.location, workMode: row.workMode, jobDetails: row.jobDetails, details: row.details, prize: row.prize, prizes: row.prizes, postRequirements: row.postRequirements, version: row.version, deadline: row.deadline.toISOString() } } : {}) };
        const app = previous ? await db.opportunityApplication.update({ where: { id: previous.id }, data: { ...saved, version: { increment: 1 } } })
          : await db.opportunityApplication.create({ data: { opportunityId: oppId, applicantId: actor.accountId, ...saved } });
        if (contact) {
          const values = { ...contact, consentAt: submit ? now() : null };
          await db.jobContact.upsert({ where: { applicationId: app.id }, create: { applicationId:app.id, ...values }, update: values });
        }
        if (submit && row.type === "JOB") await jobs.submission(db, actor, target.organizationId, app);
        if (submit) await event(db, actor, { ...app, status: previous?.status || "DRAFT" }, "SUBMITTED");
        // Recruitment already issues its own receipt. Keep the inbox entry in the submission transaction.
        if (submit && row.type !== "JOB") await notify(db, {
          recipientId: actor.accountId, eventKey: "opportunity-submitted:" + app.id,
          kind: "APPLICATION_RECEIPT", href: "/applications/" + app.id,
          title: row.type === "EVENT" ? "Your event registration was received." :
            row.type === "CHALLENGE" ? "Your challenge registration was received." : "Your scholarship application was received.",
        });
        return ownedApplication(db, actor, app.id);
      });
    },
    async myApplications(actor, query) {
      const q = input.parse(input.listInput, query);
      return ownerWork(actor, db => page(db, "opportunityApplication", { applicantId: actor.accountId }, q.cursor, applicationSelect));
    },
    async application(actor, applicationId) { return ownerWork(actor, db => ownedApplication(db, actor, id(applicationId))); },
    async consentCompetition(actor, applicationId, body) {
      const {expectedVersion,revision}=input.parse(input.competitionAcceptance,body);
      return ownerWork(actor,async db=>{
        const initial=await ownedApplication(db,actor,id(applicationId));
        await lockOrganization(db,initial.opportunity.organizationId);
        await lockOpportunity(db,initial.opportunityId);
        const app=await ownedApplication(db,actor,initial.id);
        const row=app.opportunity;
        if(!row.details?.competition||!["PUBLISHED","CLOSED"].includes(row.status)||!["SUBMITTED","UNDER_REVIEW","SHORTLISTED"].includes(app.status)||row.competitionRevision!==revision)throw conflict();
        if(app.consentRevision===revision)return app;
        if(app.version!==expectedVersion)throw conflict();
        await db.opportunityApplication.update({where:{id:app.id},data:{version:{increment:1},consentRevision:revision}});
        await audit(db,actor,row.organizationId,"COMPETITION_TERMS_ACCEPTED",app.id,{revision});
        return ownedApplication(db,actor,app.id)
      })
    },
    async manageAward(actor, organizationId, applicationId, body) {
      const command = input.parse(input.awardInput, body);
      return organizationWork(actor, organizationId, REVIEW, async (db, orgId) => {
        if ((await reviewerMembership(db, actor, orgId)).role !== "PRIMARY_ADMIN") throw fail(403, "Only the primary administrator manages awards.");
        const initial = await reviewedApplication(db, actor, orgId, id(applicationId));
        await lockOpportunity(db, initial.opportunityId);
        const app = await reviewedApplication(db, actor, orgId, initial.id);
        if (app.applicantId === actor.accountId || app.opportunity.type !== "SCHOLARSHIP") throw unavailable();
        if (app.version !== command.expectedVersion) throw conflict();
        if (["CANCELLED", "REMOVED"].includes(app.opportunity.status)) throw unavailable();
        const [changes, message] = awardChange(app, command, now());
        if (changes.interview === null) changes.interview = Prisma.DbNull;
        await db.opportunityApplication.update({ where: { id: app.id }, data: { ...changes, version: { increment: 1 } } });
        if (message) await awardHistory(db, actor, app, command.action, message);
        if (message) await notify(db, { recipientId: app.applicantId, eventKey: "award:" + app.id + ":" + app.version,
          kind: "SCHOLARSHIP_UPDATE", title: message, href: "/applications/" + app.id, actorAccountId: actor.accountId });
        await audit(db, actor, orgId, "SCHOLARSHIP_" + command.action, app.id, { version: app.version + 1 });
        return reviewProjection(db, actor, orgId, await reviewedApplication(db, actor, orgId, app.id));
      });
    },
    async confirmScholarshipInterview(actor, applicationId, body) {
      const { expectedVersion } = input.parse(input.versionInput, body);
      return ownerWork(actor, async db => {
        const app = await lockApplicationOpportunity(db, actor, id(applicationId));
        if (app.opportunity.type !== "SCHOLARSHIP" || ["CANCELLED", "REMOVED"].includes(app.opportunity.status))
          throw unavailable();
        if (app.version !== expectedVersion || !app.canConfirmInterview)
          throw conflict();
        const orgId = app.opportunity.organizationId;
        const interview = { ...app.interview, confirmedAt: now().toISOString() };
        await db.opportunityApplication.update({ where: { id: app.id }, data: {
          interview, version: { increment: 1 },
        } });
        await awardHistory(db, actor, app, null, "Scholarship interview confirmed.");
        const admin = await db.organizationMembership.findFirst({
          where: { organizationId: orgId, enabled: true, role: "PRIMARY_ADMIN" },
        });
        if (admin) await notify(db, {
          recipientId: admin.accountId, eventKey: "interview-confirmed:" + app.id + ":" + app.version,
          kind: "SCHOLARSHIP_RESPONSE", title: "Scholarship interview confirmed by applicant.",
          href: "/organization-workspace/" + orgId + "/applications?review=" + app.id, actorAccountId: actor.accountId,
        });
        await audit(db, actor, orgId, "SCHOLARSHIP_INTERVIEW_CONFIRMED", app.id,
          { version: app.version + 1, startsAt: interview.startsAt });
        return ownedApplication(db, actor, app.id);
      });
    },
    async respondToOffer(actor, applicationId, body) {
      const { expectedVersion, response } = input.parse(input.offerResponseInput, body);
      return ownerWork(actor, async db => {
        const app = await lockApplicationOpportunity(db, actor, id(applicationId));
        if (app.opportunity.type !== "SCHOLARSHIP" || ["CANCELLED", "REMOVED"].includes(app.opportunity.status)) throw unavailable();
        if (app.version !== expectedVersion || app.status !== "SELECTED" || app.awardStage !== "OFFERED") throw conflict();
        const orgId = app.opportunity.organizationId;
        const status = response === "DECLINED" ? "NOT_SELECTED" : "SELECTED";
        await db.opportunityApplication.update({ where: { id: app.id }, data: {
          status, awardStage: response, awardUpdatedAt: now(), version: { increment: 1 },
        } });
        await awardHistory(db, actor, app, response, "", status);
        const admin = await db.organizationMembership.findFirst({ where: { organizationId: orgId, enabled: true, role: "PRIMARY_ADMIN" } });
        if (admin) await notify(db, { recipientId: admin.accountId, eventKey: "award:" + app.id + ":" + app.version,
          kind: "SCHOLARSHIP_RESPONSE", title: "Scholarship offer " + response.toLowerCase() + " for " + app.opportunity.title.slice(0, 150),
          href: "/organization-workspace/" + orgId + "/applications?review=" + app.id, actorAccountId: actor.accountId });
        await audit(db, actor, orgId, "SCHOLARSHIP_" + response, app.id);
        return ownedApplication(db, actor, app.id);
      });
    },
    async withdraw(actor, applicationId, body) {
      const data = input.parse(input.withdrawInput, body);
      return ownerWork(actor, async db => {
        const app = await lockApplicationOpportunity(db, actor, id(applicationId));
        if (app.version !== data.expectedVersion) throw conflict();
        if (app.opportunity.type === "JOB" && (!app.submittedAt || ["REJECTED","HIRED","OFFER_DECLINED"].includes(app.jobStage)))
          throw fail(409, "Only active submitted job applications can be withdrawn.");
        if (app.status === "WITHDRAWN") throw fail(409, "This application was already withdrawn.");
        if (app.jobStage) {
          const currentCase=await db.jobCase.findUnique({where:{applicationId:app.id}});
          if(currentCase){
            const data=currentCase.data;
            data.reserve=false;
            if(data.offer)data.offer.status="Withdrawn";
            const round=data.rounds.at(-1);
            if(["Invited","Confirmed","Requested"].includes(round?.status))round.status="Cancelled";
            await db.jobCase.update({where:{applicationId:app.id},data:{data,participants:[],due:null,starts:null,ends:null}});
          }
          await audit(db, actor, app.opportunity.organizationId, "JOB_WITHDRAWN", app.id, { from: app.jobStage });
          await jobs.attention(db, actor, app.opportunity.organizationId, { ...app, version: app.version + 1 }, "Application withdrawn.");
        }
        await db.opportunityApplication.update({ where: { id: app.id }, data: { ...(app.jobStage ? { jobStage: "WITHDRAWN" } : {}), awardStage: null, status: "WITHDRAWN", withdrawnAt: now(), version: { increment: 1 } } });
        await event(db, actor, app, "WITHDRAWN");
        if (app.awardStage || app.interview) {
          await audit(db, actor, app.opportunity.organizationId, "SCHOLARSHIP_WITHDRAWN", app.id,
            { previousStage: app.awardStage, version: app.version + 1 });
        }
        return ownedApplication(db, actor, app.id);
      });
    },
    async reviewList(actor, organizationId, query) {
      const q = input.parse(input.reviewListInput, query);
      if (!advanced && q.jobStage) throw fail(400, "Filter by application status instead.");
      return organizationWork(actor, organizationId, REVIEW, async (db, orgId) => {
        const member = await reviewerMembership(db, actor, orgId);
        return page(db, "opportunityApplication", { submittedAt: { not: null }, opportunity: { organizationId: orgId }, ...reviewerScope(member),
          ...(q.name ? { profileSnapshot: { path: ["name"], string_contains: q.name, mode: "insensitive" } } : {}),
          ...(q.jobStage ? { jobStage: q.jobStage } : {}),
          ...(q.opportunityId ? { opportunityId: q.opportunityId } : {}),
          ...(advanced && q.status !== "CLOSED" ? (q.status ? { status: q.status } : {}) : intakeFilter(q.status, now())) }, q.cursor, { ...applicationSelect, interview: false, offerLetter: false });
      });
    },
    async reviewDetail(actor, organizationId, applicationId) {
      return organizationWork(actor, organizationId, REVIEW, async (db, orgId) =>
        reviewProjection(db, actor, orgId, await reviewedApplication(db, actor, orgId, id(applicationId))));
    },
    async assignScholarshipReviewers(actor, organizationId, applicationId, body) {
      const data = input.parse(input.scholarshipAssignmentInput, body);
      return organizationWork(actor, organizationId, REVIEW, async (db, orgId) => {
        const member = await reviewerMembership(db, actor, orgId);
        if (member.role !== "PRIMARY_ADMIN") throw fail(403, "Only the primary administrator can assign scholarship reviewers.");
        const app = await reviewedApplication(db, actor, orgId, id(applicationId));
        await lockOpportunity(db, app.opportunityId);
        ensureReviewOpen(app);
        if (app.applicantId === actor.accountId) throw fail(403, "You cannot review your own application.");
        if (app.version !== data.expectedVersion) throw conflict();
        const method = selectionMethod(scholarshipTerms(app));
        if (!reviewerCountValid(method, data.membershipIds.length)) throw fail(400, method === "COMMITTEE" ? "Assign two to ten committee members." : "Assign exactly one reviewer.");
        const members = await db.organizationMembership.findMany({ where: { ...eligibleReviewer,
          organizationId: orgId, accountId: { not: app.applicantId }, id: { in: data.membershipIds } }, select: { id: true, accountId: true } });
        if (members.length !== data.membershipIds.length) throw fail(400, "Choose eligible reviewers from this organization, excluding the applicant.");
        const existing = await db.scholarshipReview.findMany({ where: { applicationId: app.id } });
        if (existing.filter(r => r.active).length === members.length &&
            members.every(m => existing.some(r => r.active && r.membershipId === m.id))) {
          return reviewProjection(db, actor, orgId, app);
        }
        const removed = existing.filter(r => r.active && !data.membershipIds.includes(r.membershipId));
        await db.scholarshipReview.updateMany({ where: { applicationId: app.id, active: true, membershipId: { notIn: data.membershipIds } }, data: { active: false } });
        for (const membershipId of data.membershipIds) {
          const prior = existing.find(r => r.membershipId === membershipId);
          if (!prior) await db.scholarshipReview.create({ data: { applicationId: app.id, membershipId } });
          else if (!prior.active) await db.scholarshipReview.update({ where: { id: prior.id }, data: {
            active: true, assessment: Prisma.DbNull, score: null, eligible: null, recommended: null, completedAt: null } });
        }
        await db.opportunityApplication.update({ where: { id: app.id }, data: { status: "UNDER_REVIEW", version: { increment: 1 } } });
        if (app.status === "SUBMITTED") await event(db, actor, app, "UNDER_REVIEW", "Your application has been assigned for review.");
        for (const assigned of members.filter(m => !existing.some(r => r.membershipId === m.id && r.active))) {
          if (assigned.accountId !== actor.accountId) await notify(db, { recipientId: assigned.accountId,
            eventKey: `scholarship-review:${app.id}:${app.version + 1}`, kind: "SCHOLARSHIP_REVIEW_ASSIGNED",
            title: "A scholarship application has been assigned to you for review.",
            href: `/organization-workspace/${orgId}/applications?review=${app.id}`, actorAccountId: actor.accountId });
        }
        await audit(db, actor, orgId, "SCHOLARSHIP_REVIEWERS_ASSIGNED", app.id, { membershipIds: data.membershipIds, removed: removed.map(r => r.membershipId) });
        return reviewProjection(db, actor, orgId, await reviewedApplication(db, actor, orgId, app.id));
      });
    },
    async assessScholarship(actor, organizationId, applicationId, body) {
      const data = input.parse(input.scholarshipAssessmentInput, body);
      return organizationWork(actor, organizationId, REVIEW, async (db, orgId) => {
        const app = await reviewedApplication(db, actor, orgId, id(applicationId));
        await lockOpportunity(db, app.opportunityId);
        ensureReviewOpen(app);
        if (app.version !== data.expectedVersion) throw conflict();
        if (app.applicantId === actor.accountId) throw fail(403, "You cannot review your own application.");
        const member = await reviewerMembership(db, actor, orgId);
        const review = (await currentReviews(db, app)).find(r => r.membershipId === member.id);
        if (!review) throw fail(403, "You must be assigned to assess this application.");
        const { expectedVersion, ...assessment } = data;
        let computed;
        try { computed = assessScholarship(scholarshipTerms(app), assessment); }
        catch (error) { throw fail(400, error.message); }
        await db.scholarshipReview.update({ where: { id: review.id }, data: { assessment, ...computed, completedAt: now() } });
        await db.scholarshipAssessmentRevision.create({ data: { reviewId: review.id, applicationVersion: app.version + 1,
          assessment, ...computed, createdAt: now() } });
        await db.opportunityApplication.update({ where: { id: app.id }, data: { version: { increment: 1 } } });
        await audit(db, actor, orgId, "SCHOLARSHIP_ASSESSMENT_SAVED", app.id, { membershipId: member.id, revised: Boolean(review.completedAt) });
        return reviewProjection(db, actor, orgId, await reviewedApplication(db, actor, orgId, app.id));
      });
    },
    async scholarshipDashboard(actor, organizationId, query) {
      const q = input.parse(input.listInput, query);
      return organizationWork(actor, organizationId, REVIEW, async (db, orgId) => {
        const member = await reviewerMembership(db, actor, orgId);
        if (member.role !== "PRIMARY_ADMIN") throw fail(403, "Only the primary administrator can access the scholarship selection dashboard.");
        const result = await page(db, "opportunity", { organizationId: orgId, type: "SCHOLARSHIP", publishedAt: { not: null } }, q.cursor, opportunitySelect);
        const counts = await db.opportunityApplication.groupBy({ by: ["opportunityId", "status"], where: { opportunityId: { in: result.items.map(r => r.id) }, submittedAt: { not: null } }, _count: { _all: true } });
        const stats = await db.$queryRaw`SELECT "opportunityId",
          COUNT(*) FILTER (WHERE interview IS NOT NULL)::int AS interviewed,
          COUNT(*) FILTER (WHERE "interviewAssessment" IS NOT NULL)::int AS assessed,
          ROUND(AVG(("interviewAssessment"->>'score')::numeric), 1)::float8 AS average,
          COUNT(*) FILTER (WHERE "awardStage" = 'WAITLISTED')::int AS waiting,
          COUNT(*) FILTER (WHERE "awardStage" = 'OFFERED')::int AS pending,
          COUNT(*) FILTER (WHERE "awardStage" = 'ACCEPTED')::int AS accepted,
          COUNT(*) FILTER (WHERE "awardStage" = 'DECLINED' OR
            (status = 'WITHDRAWN' AND EXISTS (
              SELECT 1 FROM "OpportunityApplicationEvent" history
              WHERE history."applicationId" = "OpportunityApplication".id AND history."awardAction" = 'DECLINED'
            )))::int AS declined,
          COUNT(*) FILTER (WHERE "awardStage" = 'CONFIRMED')::int AS confirmed
          FROM "OpportunityApplication" WHERE "opportunityId" = ANY(${result.items.map(r => r.id)}::text[]) GROUP BY "opportunityId"`;
        return { ...result, items: result.items.map(r => ({ analytics: stats.find(t => t.opportunityId === r.id), id: r.id, title: r.title, status: r.status, awardsAvailable: r.details?.awardsAvailable ?? null,
          counts: Object.fromEntries(counts.filter(c => c.opportunityId === r.id).map(c => [c.status, c._count._all])) })) };
      });
    },
    async scholarshipRanking(actor, organizationId, opportunityId, query) {
      const q = input.parse(input.scholarshipRankingInput, query);
      return organizationWork(actor, organizationId, REVIEW, async (db, orgId) => {
        const member = await reviewerMembership(db, actor, orgId);
        if (member.role !== "PRIMARY_ADMIN") throw fail(403, "Only the primary administrator can access scholarship rankings.");
        const opp = await opportunity(db, id(opportunityId), orgId);
        if (opp.type !== "SCHOLARSHIP" || !opp.publishedAt) throw unavailable();
        // Derive current scores from active, authorized assignments. Revoked
        // memberships immediately stop contributing; drafts never enter ranking.
        const rows = await db.$queryRaw`
          WITH summaries AS (
            SELECT a.id, a.status, a."awardStage", a."awardUpdatedAt", a."interviewAssessment"->>'score' AS "interviewScore", a."submittedAt", a."profileSnapshot"->>'name' AS name,
              COUNT(r.id)::int AS assigned, COUNT(r."completedAt")::int AS completed,
              (SELECT COUNT(*)::int FROM "ScholarshipReview" ar WHERE ar."applicationId"=a.id AND ar.active) AS "activeCount",
              AVG(r.score) AS score, COALESCE(BOOL_AND(r.eligible), false) AS eligible,
              COUNT(r.id) FILTER (WHERE r.recommended)::int AS recommendations,
              COALESCE(a."opportunitySnapshot"->'details'->>'selectionMethod', ${selectionMethod(opp.details || {})}) AS method
            FROM "OpportunityApplication" a
            LEFT JOIN "ScholarshipReview" r ON r."applicationId" = a.id AND r.active
              AND EXISTS (SELECT 1 FROM "OrganizationMembership" m JOIN "Account" ac ON ac.id=m."accountId"
                WHERE m.id=r."membershipId" AND m."organizationId"=${orgId} AND m.enabled AND m."accountId"<>a."applicantId"
                  AND ac.status='ACTIVE' AND ac."emailVerifiedAt" IS NOT NULL
                  AND (m.role='PRIMARY_ADMIN' OR ${REVIEW}=ANY(m.permissions)))
            WHERE a."opportunityId"=${opp.id} AND a."submittedAt" IS NOT NULL
            AND (${q.stage ?? null}::text IS NULL OR a."awardStage" = ${q.stage ?? null}::text)
            GROUP BY a.id
          ), qualified AS (
            SELECT *, (assigned="activeCount" AND assigned=completed AND (CASE WHEN method='COMMITTEE' THEN assigned BETWEEN 2 AND 10 ELSE assigned=1 END)) AS complete
            FROM summaries
          ), ranked AS (
            SELECT *, (complete AND eligible AND recommendations*2>assigned AND status IN ('SUBMITTED','UNDER_REVIEW','SHORTLISTED','SELECTED')) AS qualifying
            FROM qualified
          )
          SELECT id, status, name, "awardStage", "awardUpdatedAt", "interviewScore", "submittedAt", assigned, completed,
            CASE WHEN complete THEN ROUND(score::numeric, 2)::float8 ELSE NULL END AS score, qualifying,
            CASE WHEN qualifying THEN (ROW_NUMBER() OVER (ORDER BY qualifying DESC, score DESC NULLS LAST, "submittedAt", id))::int ELSE NULL END AS rank
          FROM ranked
          ORDER BY qualifying DESC, score DESC NULLS LAST, "submittedAt", id
          OFFSET ${q.offset} LIMIT 21`;
        return { items: rows.slice(0, 20), nextOffset: rows.length > 20 ? q.offset + 20 : null };
      });
    },
    async decide(actor, organizationId, applicationId, body) {
      const data = input.parse(input.decisionInput, body);
      return organizationWork(actor, organizationId, REVIEW, async (db, orgId) => {
        const app = await reviewedApplication(db, actor, orgId, id(applicationId));
        await lockOpportunity(db, app.opportunityId);
        const current = await reviewedApplication(db, actor, orgId, app.id);
        if (current.applicantId === actor.accountId) throw fail(403, "You cannot review your own application.");
        if (current.version !== data.expectedVersion) throw conflict();
        if(current.opportunity.details?.competition && (current.consentRevision!==current.opportunity.competitionRevision||current.opportunity.status==="PAUSED"))throw fail(409,"Wait for publication and participant consent to the revised competition terms.");
        if(current.opportunity.details?.competition && ["SELECTED","NOT_SELECTED"].includes(data.status)&&(await reviewerMembership(db,actor,orgId)).role!=="PRIMARY_ADMIN")throw fail(403,"Only the primary administrator may issue a final decision.");
        if (current.opportunity.type === "JOB") throw fail(409, "Employers handle hiring decisions outside BrightWay.");
        if (!input.applicationTransitions[current.status].includes(data.status)) throw fail(409, "This application cannot move to that status.");
        if (["CANCELLED", "REMOVED"].includes(current.opportunity.status)) throw fail(409, "This opportunity is no longer available for review.");
        if (current.opportunity.type === "SCHOLARSHIP") {
          if ((await reviewerMembership(db, actor, orgId)).role !== "PRIMARY_ADMIN") throw fail(403, "Only the primary administrator can make scholarship decisions.");
          const details = scholarshipTerms(current), reviews = await currentReviews(db, current);
          const activeCount = await db.scholarshipReview.count({ where: { applicationId: app.id, active: true } });
          const summary = selectionSummary(selectionMethod(details), reviews, activeCount);
          if (!data.feedback.trim()) throw fail(400, "Provide an applicant-facing explanation for the decision.");
          if (data.status === "UNDER_REVIEW" && current.status === "SUBMITTED") throw fail(409, "Assign scholarship reviewers to begin review.");
          if (data.status !== "UNDER_REVIEW" && !summary.complete) throw fail(409, "Complete the required reviewer assessments before making a decision.");
          if (["SHORTLISTED", "SELECTED"].includes(data.status) && !summary.recommended) throw fail(409, "Required eligibility must be confirmed and a majority of reviewers must recommend the applicant.");
          if (current.interview && !current.interviewAssessment) throw fail(409, "Score or cancel the interview before making a decision.");
          if (data.status === "SELECTED" && details.awardsAvailable != null) {
            const allocated = await db.opportunityApplication.count({ where: { opportunityId: current.opportunityId, status: "SELECTED" } });
            if (allocated >= details.awardsAvailable) throw fail(409, "All available scholarship awards have been allocated.");
          }
        }
        await db.opportunityApplication.update({ where: { id: app.id }, data: {
          ...(current.opportunity.type === "SCHOLARSHIP" ? data.status === "SELECTED" ? offer(current, data.feedback, now()) : { awardStage: null, awardUpdatedAt: null } : {}),
          status: data.status, feedback: data.feedback, version: { increment: 1 } } });
        await event(db, actor, current, data.status, data.feedback);
        await audit(db, actor, orgId, "APPLICATION_STATUS_CHANGED", app.id, { fromStatus: current.status, toStatus: data.status });
        return reviewProjection(db, actor, orgId, await reviewedApplication(db, actor, orgId, app.id));
      });
    },
    async upload(actor, applicationId, query, bytes, contentType) {
      const data = input.parse(input.uploadInput, query), appId = id(applicationId);
      if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > 5 * 1024 * 1024) throw fail(413, "Choose a PDF or image up to 5 MiB.");
      // Persist an attempt budget before processing; failed uploads consume budget.
      await ownerWork(actor, async db => {
        const app = await ownedApplication(db, actor, appId);
        if (app.status !== "DRAFT" || app.version !== data.expectedVersion) throw conflict();
        const today = day(now());
        const budget = await db.opportunityUploadBudget.upsert({ where: { accountId_day: { accountId: actor.accountId, day: today } }, create: { accountId: actor.accountId, day: today, attempts: 1 }, update: { attempts: { increment: 1 } } });
        if (budget.attempts > 30) throw fail(429, "Your daily application upload limit has been reached.");
      });
      storage.check();
      const processed = await processFile(bytes, contentType), key = `applications/${randomUUID()}`;
      let replaced;
      try {
        await storage.put(key, processed.bytes, processed.contentType);
        const result = await ownerWork(actor, async db => {
          const app = await lockApplicationOpportunity(db, actor, appId);
          const opp = await openOpportunity(db, app.opportunityId);
          if (app.status !== "DRAFT" || app.version !== data.expectedVersion) throw conflict();
          if (!opp.questions.some(q => q.id === data.questionId && q.type === "FILE_UPLOAD")) throw fail(400, "Choose a file question from this application.");
          const prior = await db.opportunityApplicationFile.findUnique({ where: { applicationId_questionId: { applicationId: appId, questionId: data.questionId } } });
          replaced = prior?.storageKey;
          await db.opportunityApplicationFile.upsert({ where: { applicationId_questionId: { applicationId: appId, questionId: data.questionId } }, create: { applicationId: appId, questionId: data.questionId, storageKey: key, contentType: processed.contentType, size: processed.bytes.length }, update: { storageKey: key, contentType: processed.contentType, size: processed.bytes.length } });
          await db.opportunityApplication.update({ where: { id: appId }, data: { version: { increment: 1 } } });
          return ownedApplication(db, actor, appId);
        });
        if (replaced) await storage.delete(replaced).catch(() => {});
        return result;
      } catch (error) { await storage.delete(key).catch(() => {}); throw error; }
    },
    async readFile(actor, applicationId, fileId, organizationId) {
      const read = async db => {
        const app = organizationId ? await reviewedApplication(db, actor, organizationId, id(applicationId)) : await ownedApplication(db, actor, id(applicationId));
        const file = await db.opportunityApplicationFile.findFirst({ where: { id: id(fileId), applicationId: app.id } });
        if (!file) throw unavailable();
        return { storageKey: file.storageKey, contentType: file.contentType };
      };
      const authorizeFile = () => organizationId ? organizationWork(actor, organizationId, REVIEW, read) : ownerWork(actor, read);
      const file = await authorizeFile();
      // Do not hold database locks while fetching from object storage. Recheck
      // ownership, current staff access and file identity before releasing bytes.
      const bytes = await storage.get(file.storageKey, { maxBytes: 5 * 1024 * 1024 });
      const current = await authorizeFile();
      if (current.storageKey !== file.storageKey) throw conflict();
      return { bytes, contentType: file.contentType };
    },
  };
  return advanced ? service : intakeOnly(service, now);
}

import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { scholarshipCriteria } from "../../shared/scholarship-selection.mjs";
import { createOpportunityService } from "../src/modules/opportunities/opportunity.service.js";
import { createNotificationsService } from "../src/modules/notifications/notifications.service.js";
import { seedOrganizationProfile, clearOrganizationProfiles } from "../test-support/organization-profile-seed.js";

const skip = !process.env.TEST_DATABASE_URL && "Set TEST_DATABASE_URL to a migrated isolated test database";
test("opportunities isolate tenants and private files, enforce completion, serialize submissions/reviews and preserve history", { skip }, async () => {
  const { PrismaClient } = await import("@prisma/client"), { PrismaPg } = await import("@prisma/adapter-pg");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.TEST_DATABASE_URL }), transactionOptions: { timeout: 15000, maxWait: 10000 } });
  let timestamp = new Date("2030-01-15T12:00:00Z"); const now = () => timestamp;
  const accounts = [], organizations = [], requests = [], photos = [], objects = new Map();
  const storage = { check() {}, async put(k, b) { objects.set(k, b); }, async get(k) { return objects.get(k); }, async delete(k) { objects.delete(k); } };
  const service = createOpportunityService({
    prisma: db, storage, imageStorage: storage, now,
    processFile: async bytes => ({ bytes, contentType: "application/pdf" }),
    processImage: async bytes => ({ bytes }),
    processBackground: async bytes => ({ bytes }),
  });
  const notifications = createNotificationsService({ prisma: db, now });
  async function person(label, complete = false) {
    const marker = randomUUID().slice(0, 8);
    const row = await db.account.create({ data: { username: `opp_${label}_${marker}`, email: `${label}_${marker}@example.invalid`, emailVerifiedAt: now(), passwordHash: "unusable-synthetic", person: { create: { firstName: "Synthetic", lastName: label, phoneNumber: "+231770000000" } } } }); accounts.push(row);
    await db.mfaFactor.create({ data: { accountId: row.id, enabled: true, encryptedSecret: "synthetic", version: 1, windowStart: now() } });
    const session = await db.session.create({ data: { accountId: row.id, tokenHash: randomUUID(), expiresAt: new Date("2031-01-01"), mfaVerifiedAt: now(), mfaVersion: 1 } });
    if (complete) {
      const photo = await db.photoAsset.create({ data: { personId: row.personId, storageKey: "synthetic/" + randomUUID(), state: "CLAIMED", expiresAt: now() } }); photos.push(photo.id);
      await db.profile.create({ data: { personId: row.personId, photoId: photo.id, headline: "Research assistant", countryCode: "LR", region: "Montserrado", locality: "Monrovia", careerFieldMode: "EXPLORING", skills: ["Data analysis"], interests: ["Education"], educationMode: "NONE", experienceMode: "NONE" } });
    }
    return { ...row, actor: { accountId: row.id, sessionId: session.id } };
  }
  async function organization(owner) {
    const r = await db.organizationRequest.create({ data: { applicantId: owner.id, assignedAgentId: accounts[1].id, decidedById: accounts[3].id, decidedAt: now(), version: 4, status: "APPROVED", idempotencyKey: randomUUID(), inputHash: "a".repeat(64), fingerprint: randomUUID(), name: "Synthetic Research " + randomUUID().slice(0, 8), type: "COMPANY", representativeRole: "Director", countryCode: "LR", region: "Montserrado", city: "Monrovia", address: "Synthetic test address", offersTraining: false, targetAt: now() } }); requests.push(r.id);
    const org = await db.organization.create({ data: { requestId: r.id, name: r.name, type: "COMPANY", offersTraining: false, verifiedAt: now(), memberships: { create: { accountId: owner.id, role: "PRIMARY_ADMIN" } } } }); organizations.push(org.id);
    return seedOrganizationProfile(db, org.id, now());
  }
  const listing = (type, questions = []) => ({
    type, title: "Research assistant " + type,
    description: "Help our team improve community education and research outcomes.",
    location: "Monrovia, Liberia", workMode: "IN_PERSON",
    deadline: "2030-02-01T12:00:00Z", questions, requestKey: randomUUID(),
    ...(type === "JOB" ? {
      jobDetails: { type: "FULL_TIME", compensationType: "PAID", salaryMin: null,
        salaryMax: null, salaryCurrency: null, salaryPeriod: null },
      details: { category: "Research", experienceLevel: "ENTRY",
        responsibilities: ["Conduct community research"], requiredQualifications: ["Data collection skills"] },
    } : type === "SCHOLARSHIP" ? {
      details: { category: "RESEARCH", academicLevels: ["MASTERS"], fundingType: "FULLY_FUNDED",
        eligibleCountries: ["Liberia"], selectionCriteria: ["Academic merit"] },
    } : {}),
  });
  const payload = (opp, answers = {}, expectedVersion = 0, action = "SUBMIT") => ({
    action, shareProfile: action === "SUBMIT", expectedOpportunityVersion: opp.version, expectedVersion,
    ...(opp.type === "SCHOLARSHIP" ? { scholarshipDeclarations: Object.fromEntries(scholarshipCriteria(opp.details || {}).map(c => [c.id, "MEETS"])) } : {}),
    answers: { ...Object.fromEntries((opp.postRequirements || [])
      .filter(item => item.type === "CAPTION").map(item => [item.id, "Learning innovation caption"])),
      ...answers },
  });
  const question = (type, required = true) => ({ id: randomUUID(), label: `Your ${type} response`, type, required, options: type === "MULTIPLE_CHOICE" ? ["Coding", "Writing"] : [] });
  try {
    const owner = await person("owner", true), reviewer = await person("reviewer"), applicant = await person("applicant", true), outsider = await person("outsider"), otherOwner = await person("foreign", true);
    const org = await organization(owner), foreign = await organization(otherOwner);
    await db.organizationMembership.create({ data: { organizationId: org.id, accountId: reviewer.id, role: "STAFF", permissions: ["organization.applications.review"] } });
    await db.organizationMembership.create({ data: { organizationId: org.id, accountId: outsider.id, role: "STAFF", permissions: ["organization.opportunities.manage"] } });
    const yes = question("YES_NO"), choice = question("MULTIPLE_CHOICE"), file = question("FILE_UPLOAD"), short = question("SHORT_ANSWER");
    const body = listing("JOB", [yes, choice, file, short]);
    const draft = await service.create(owner.actor, org.id, body);
    assert.equal((await service.create(owner.actor, org.id, body)).id, draft.id);
    await assert.rejects(service.create(owner.actor, org.id, { ...body, title: "Changed retry" }), { status: 409 });
    assert.equal((await service.browse(applicant.actor, {})).items.some(o => o.id === draft.id), false);
    await assert.rejects(service.detail(applicant.actor, draft.id), { status: 404 });
    await assert.rejects(service.create(reviewer.actor, org.id, listing("JOB")), { status: 403 });
    await assert.rejects(service.reviewList(outsider.actor, org.id, {}), { status: 403 });
    await assert.rejects(service.list(otherOwner.actor, org.id, {}), { status: 403 });
    let opp = await service.setStatus(owner.actor, org.id, draft.id, { expectedVersion: draft.version, status: "PUBLISHED" });
    const otherListings = [];
    const captionId = randomUUID();
    const sponsorLogo = await service.uploadChallengeAsset(owner.actor, org.id, { kind: "SPONSOR_LOGO" }, Buffer.from("sponsor"), "image/png");
    const background = await service.uploadChallengeAsset(owner.actor, org.id, { kind: "BACKGROUND" }, Buffer.from("background"), "image/png");
    const titleImage = await service.uploadChallengeAsset(owner.actor, org.id, { kind: "TITLE_IMAGE" }, Buffer.from("title"), "image/png");
    const cover = await service.uploadChallengeAsset(owner.actor, org.id, { kind: "COVER" }, Buffer.from("cover"), "image/png");
    const candidates = await service.searchCollaborators(owner.actor, org.id, { q: "Synthetic Research" });
    assert(candidates.items.some(item => item.id === foreign.id && item.profilePhotoId));
    assert.equal(candidates.items.some(item => item.id === org.id), false, "publishers cannot invite themselves");
    await assert.rejects(service.readChallengeAsset(applicant.actor, sponsorLogo.id), { status: 403 },
      "unpublished Challenge images are accessible only to authorized organization staff");
    await assert.rejects(service.create(otherOwner.actor, foreign.id, {
      ...listing("CHALLENGE"), sponsorLogoIds: [sponsorLogo.id],
    }), { status: 400 }, "one organization cannot attach another organization's image");
    for (const type of ["SCHOLARSHIP", "CHALLENGE", "EVENT"]) {
      const request = { ...listing(type), ...(type === "CHALLENGE" ? {
        prize: "US$500", coverImage: "SCHOOLS", topics: ["Education", "Technology"],
        prizes: [{ type: "CASH", amount: 500, currency: "USD" }, { type: "CERTIFICATE", title: "Award certificate", issuer: "" }],
        sponsorLogoIds: [sponsorLogo.id], backgroundAssetId: background.id, titleAssetId: titleImage.id,
        coverAssetId: cover.id, collaboratorIds: [foreign.id],
        postRequirements: [{ id: captionId, type: "CAPTION", minWords: 2, maxWords: 10 }],
      } : {}) };
      const row = await service.create(owner.actor, org.id, request);
      if (type === "CHALLENGE") {
        assert.equal(row.collaborators.length, 1);
        assert.equal(row.collaborators[0].state, "PENDING");
        const invitations = await service.collaborationInvitations(otherOwner.actor, foreign.id);
        assert(invitations.items.some(invite => invite.opportunityId === row.id && invite.state === "PENDING"));
        const before = await db.opportunity.findUnique({
          where: { id: row.id }, select: { collaborators: { where: { state: "ACCEPTED" }, select: { id: true } } },
        });
        assert.equal(before.collaborators.length, 0, "pending co-hosts cannot appear publicly");
        await assert.rejects(service.respondCollaboration(owner.actor, org.id, row.id, { decision: "ACCEPTED" }),
          { status: 404 }, "host may not accept invitations on another organization’s behalf");
        const accepted = await service.respondCollaboration(otherOwner.actor, foreign.id, row.id, { decision: "ACCEPTED" });
        assert.equal(accepted.state, "ACCEPTED");
        await assert.rejects(service.respondCollaboration(otherOwner.actor, foreign.id, row.id, { decision: "DECLINED" }),
          { status: 409 }, "accepted co-hosting requires a fresh invitation to change status");
      }
      otherListings.push(await service.setStatus(owner.actor, org.id, row.id, { expectedVersion: row.version, status: "PUBLISHED" }));
    }
    assert.deepEqual(new Set((await service.browse(applicant.actor, {})).items.filter(o => o.organizationId === org.id).map(o => o.type)), new Set(["JOB", "SCHOLARSHIP", "CHALLENGE", "EVENT"]));
    assert.equal((await service.browse(applicant.actor, { type: "SCHOLARSHIP" })).items.filter(o => o.organizationId === org.id).length, 1);
    // Every published opportunity category supports private save/unsave, not just Challenges.
    const catalog = [opp, ...otherListings];
    for (const row of catalog) {
      assert.deepEqual(await service.saveOpportunity(applicant.actor, row.id, { saved: true }), { saved: true });
      assert.equal((await service.browse(applicant.actor, { saved: "true" })).items
        .some(item => item.id === row.id && item.saved), true, row.type + " should appear in saved results");
    }
    assert.equal((await service.browse(applicant.actor, { saved: "true" })).items.length, catalog.length);
    assert.deepEqual(await service.saveOpportunity(applicant.actor, opp.id, { saved: false }), { saved: false });
    assert.equal((await service.browse(applicant.actor, { saved: "true" })).items.some(item => item.id === opp.id), false);
    const unpublished = await service.create(owner.actor, org.id, listing("JOB"));
    await assert.rejects(service.saveOpportunity(applicant.actor, unpublished.id, { saved: true }), { status: 404 },
      "private draft jobs must not be bookmarkable by the public");
    const publishedChallenge = (await service.browse(applicant.actor, { type: "CHALLENGE" })).items
      .find(o => o.organizationId === org.id);
    assert.deepEqual(publishedChallenge.topics, ["Education", "Technology"]);
    assert.equal(publishedChallenge.coverImage, "SCHOOLS");
    assert.deepEqual(publishedChallenge.prizes.map(p => p.type), ["CASH", "CERTIFICATE"]);
    assert.equal(publishedChallenge.prize, "USD 500 · Award certificate");
    assert.equal("maxApplicants" in publishedChallenge, false, "applicant limits are not exposed");
    assert.equal(publishedChallenge.postRequirements[0].type, "CAPTION");
    assert.equal(publishedChallenge.location, "BrightWay");
    assert.equal(publishedChallenge.workMode, "REMOTE");
    assert.deepEqual(publishedChallenge.sponsorLogoIds, [sponsorLogo.id]);
    assert.equal(publishedChallenge.backgroundAssetId, background.id);
    assert.equal(publishedChallenge.titleAssetId, titleImage.id);
    assert.equal(publishedChallenge.coverAssetId, cover.id);
    assert.equal(publishedChallenge.collaborators.length, 1);
    assert.equal(publishedChallenge.collaborators[0].organizationId, foreign.id);
    assert.equal(publishedChallenge.collaborators[0].state, "ACCEPTED");
    assert.equal((await service.readChallengeAsset(applicant.actor, cover.id)).bytes.toString(), "cover");
    assert.equal((await service.readChallengeAsset(applicant.actor, sponsorLogo.id)).bytes.toString(), "sponsor");
    assert.equal((await service.browse(applicant.actor, { q: "assistant" })).items.filter(o => o.organizationId === org.id).length, 4);
    assert.equal((await service.browse(applicant.actor, { q: "%_" })).items.length, 0, "search wildcards are treated literally");
    assert.equal((await service.browse(applicant.actor, { following: "true" })).items.length, 0);
    await db.networkFollow.create({ data: { followerId: applicant.id, targetOrganizationId: org.id, active: true, version: 1 } });
    assert.equal((await service.browse(applicant.actor, { following: "true" })).items.length, 4);
    await assert.rejects(service.saveApplication(outsider.actor, otherListings[0].id, payload(otherListings[0])), { status: 403 }, "incomplete profiles cannot submit");
    await assert.rejects(service.saveApplication(applicant.actor, otherListings[0].id, { ...payload(otherListings[0]), shareProfile: false }), { status: 400 });
    let app = await service.saveApplication(applicant.actor, opp.id, payload(opp, {}, 0, "SAVE"));
    await assert.rejects(service.application(outsider.actor, app.id), { status: 404 });
    assert.equal((await service.reviewList(reviewer.actor, org.id, {})).items.length, 0, "organization staff cannot read draft applications");
    await assert.rejects(service.reviewDetail(reviewer.actor, org.id, app.id), { status: 404 });
    await assert.rejects(service.upload(outsider.actor, app.id, { questionId: file.id, expectedVersion: app.version }, Buffer.from("synthetic"), "application/pdf"), { status: 404 });
    app = await service.upload(applicant.actor, app.id, { questionId: file.id, expectedVersion: app.version }, Buffer.from("synthetic PDF"), "application/pdf");
    assert.equal(app.files.length, 1); assert.equal("storageKey" in app.files[0], false);
    await assert.rejects(service.readFile(outsider.actor, app.id, app.files[0].id), { status: 404 });
    await assert.rejects(service.readFile(reviewer.actor, app.id, app.files[0].id, org.id), { status: 404 }, "draft files stay owner-only");
    const answers = { [yes.id]: false, [choice.id]: ["Coding"], [short.id]: "I work with community data." };
    const submissions = await Promise.allSettled([service.saveApplication(applicant.actor, opp.id, payload(opp, answers, app.version)), service.saveApplication(applicant.actor, opp.id, payload(opp, answers, app.version))]);
    assert.equal(submissions.filter(r => r.status === "fulfilled").length, 1); assert.equal(submissions.find(r => r.status === "rejected").reason.status, 409);
    app = submissions.find(r => r.status === "fulfilled").value;
    assert.equal(app.status, "SUBMITTED"); assert.equal(app.events.length, 1); assert.equal((await db.opportunityApplication.count({ where: { opportunityId: opp.id, applicantId: applicant.id } })), 1);
    const serialized = JSON.stringify(app.profileSnapshot); assert.equal(serialized.includes("@example.invalid"), false); assert.equal(serialized.includes("+231"), false);
    await db.profile.update({ where: { personId: applicant.personId }, data: { headline: "Changed later" } });
    assert.equal((await service.application(applicant.actor, app.id)).profileSnapshot.headline, "Research assistant", "submitted profiles are immutable snapshots");
    assert.equal((await service.readFile(reviewer.actor, app.id, app.files[0].id, org.id)).bytes.toString(), "synthetic PDF");
    await assert.rejects(service.readFile(outsider.actor, app.id, app.files[0].id, org.id), { status: 403 });
    await assert.rejects(service.reviewDetail(otherOwner.actor, foreign.id, app.id), { status: 404 });
    const review = await service.reviewDetail(reviewer.actor, org.id, app.id); assert.equal(review.canReview, true); assert.equal("applicantId" in review, false);
    const decisions = await Promise.allSettled([service.decide(reviewer.actor, org.id, app.id, { expectedVersion: app.version, status: "SHORTLISTED", feedback: "Interview invitation coming." }), service.decide(owner.actor, org.id, app.id, { expectedVersion: app.version, status: "SELECTED", feedback: "Welcome." })]);
    assert.equal(decisions.filter(r => r.status === "fulfilled").length, 1); assert.equal(decisions.find(r => r.status === "rejected").reason.status, 409);
    app = await service.application(applicant.actor, app.id); assert.equal(app.events.length, 2);
    const inbox = await notifications.list(applicant.actor); const notice = inbox.items.find(n => n.kind === "APPLICATION_STATUS"); assert.equal(notice.application.id, app.id);
    assert.equal((await notifications.list(outsider.actor)).items.some(n => n.kind === "APPLICATION_STATUS"), false);
    assert.equal((await notifications.markRead(outsider.actor, notice.id)).updated, false);
    assert.equal((await notifications.markRead(applicant.actor, notice.id)).updated, true);
    assert.equal((await notifications.list(applicant.actor, null, "unread")).items.length, 0);
    await notifications.dismiss(applicant.actor, notice.id); assert.equal((await notifications.list(applicant.actor)).items.length, 0);
    await db.organizationMembership.update({ where: { organizationId_accountId: { organizationId: org.id, accountId: reviewer.id } }, data: { enabled: false } });
    await assert.rejects(service.reviewDetail(reviewer.actor, org.id, app.id), { status: 403 });
    await assert.rejects(service.readFile(reviewer.actor, app.id, app.files[0].id, org.id), { status: 403 });
    await db.mfaFactor.update({ where: { accountId: owner.id }, data: { version: 2 } });
    await assert.rejects(service.list(owner.actor, org.id, {}), { status: 401 });
    await db.mfaFactor.update({ where: { accountId: owner.id }, data: { version: 1 } });
    const ownApp = await service.saveApplication(owner.actor, otherListings[0].id, payload(otherListings[0]));
    await assert.rejects(service.decide(owner.actor, org.id, ownApp.id, { expectedVersion: ownApp.version, status: "SELECTED" }), { status: 403 });

    // Participation is not inferred from applications or saved challenges.
    // Applicants need separate opt-in and public identity approval.
    const challenge = otherListings.find(row => row.type === "CHALLENGE");
    const challengeSummary = async () => {
      const result = await service.browse(applicant.actor, { type: "CHALLENGE" });
      return result.items.find(row => row.id === challenge.id).participantSummary;
    };
    assert.deepEqual(await challengeSummary(), { count: 0, members: [] });
    let publicApp = await service.saveApplication(owner.actor, challenge.id, {
      ...payload(challenge), publicParticipant: true,
    });
    assert.equal(publicApp.publicParticipant, true, "separate public opt-in is persisted");
    await assert.rejects(service.saveApplication(applicant.actor, challenge.id, payload(challenge, {
      [captionId]: "One",
    })), { status: 400 }, "caption word minimum is enforced");
    const admitted = await service.saveApplication(applicant.actor, challenge.id, payload(challenge));
    assert.equal(admitted.status, "SUBMITTED",
      "a second participant can submit without an applicant capacity limit");
    assert.equal(admitted.opportunitySnapshot.postRequirements[0].type, "CAPTION");
    assert.deepEqual(await challengeSummary(), { count: 0, members: [] }, "unverified identity is not exposed");
    await db.manualIdentityRequest.create({ data: {
      accountId: owner.id, state: "APPROVED", currentAttemptId: randomUUID(),
      initialSubmittedAt: now(), targetAt: now(), windowStart: now(), calendarVersion: "synthetic",
    } });
    const visible = await challengeSummary();
    assert.equal(visible.count, 1);
    assert.equal(visible.members.length, 1);
    assert.equal(visible.members[0].username, owner.username);
    assert.equal(visible.members[0].verified, true);
    assert.equal("email" in visible.members[0], false, "private application fields never reach the feed");
    publicApp = await service.withdraw(owner.actor, publicApp.id, { expectedVersion: publicApp.version });
    assert.equal(publicApp.status, "WITHDRAWN");
    assert.deepEqual(await challengeSummary(), { count: 0, members: [] }, "withdrawn applicants disappear immediately");
    assert.deepEqual(await challengeSummary(), { count: 0, members: [] }, "participants remain private by default");
    const videoRule = { id: randomUUID(), type: "VIDEO_POST", minDurationSeconds: 15, maxDurationSeconds: 120 };
    const videoDraft = await service.create(owner.actor, org.id, {
      ...listing("CHALLENGE"), postRequirements: [videoRule],
    });
    const videoChallenge = await service.setStatus(owner.actor, org.id, videoDraft.id, {
      expectedVersion: videoDraft.version, status: "PUBLISHED",
    });
    const videoPost = await db.memberPost.create({ data: {
      authorId: applicant.id, requestKey: randomUUID(), type: "ACHIEVEMENT",
      body: "A synthetic Challenge demonstration video", moderationStatus: "PUBLISHED",
    } });
    await db.postMedia.create({ data: {
      ownerId: applicant.id, postId: videoPost.id, kind: "VIDEO",
      name: "original-video.mp4", contentType: "video/mp4",
      size: 128, storageKey: "synthetic-video/" + randomUUID(),
    } });
    await assert.rejects(service.saveApplication(applicant.actor, videoChallenge.id,
      payload(videoChallenge, { [videoRule.id]: randomUUID() })), { status: 400 },
    "only the applicant's existing published video post is permitted");
    const videoApp = await service.saveApplication(applicant.actor, videoChallenge.id,
      payload(videoChallenge, { [videoRule.id]: videoPost.id }));
    assert.equal(videoApp.status, "SUBMITTED");
    assert.equal(videoApp.answers[videoRule.id], videoPost.id);
    assert.deepEqual(videoApp.opportunitySnapshot.postRequirements, [videoRule]);

    // Scholarship end-to-end: applicant screening, files, scoped committee
    // reviews, reauthorization, rankings and concurrent award allocation.
    const scholarshipFile = question("FILE_UPLOAD");
    const scholarshipBody = { ...listing("SCHOLARSHIP", [scholarshipFile]), details: {
      ...listing("SCHOLARSHIP").details, awardsAvailable: 1, selectionMethod: "COMMITTEE",
      fundingType: "FIXED_AMOUNT", currency: "USD", value: 100, selectionStages: ["APPLICATION_REVIEW", "INTERVIEW", "FINAL_SELECTION"],
      eligibilityPriority: { eligibleCountries: "PREFERRED" }, financialNeedRequired: true,
    } };
    const scholarshipDraft = await service.create(owner.actor, org.id, scholarshipBody);
    const scholarship = await service.setStatus(owner.actor, org.id, scholarshipDraft.id, { expectedVersion: scholarshipDraft.version, status: "PUBLISHED" });
    const criteria = scholarshipCriteria(scholarship.details);
    const declarations = Object.fromEntries(criteria.map(c => [c.id, c.id === "eligibleCountries" ? "DOES_NOT_MEET" : "MEETS"]));
    const declarationsBody = (version, action, values = declarations) => ({ ...payload(scholarship, {}, version, action), scholarshipDeclarations: values });
    let sa = await service.saveApplication(applicant.actor, scholarship.id, declarationsBody(0, "SAVE"));
    assert.deepEqual(sa.scholarshipDeclarations, declarations);
    await assert.rejects(service.saveApplication(applicant.actor, scholarship.id, declarationsBody(sa.version, "SUBMIT")), { status: 400 }, "required document missing");
    sa = await service.upload(applicant.actor, sa.id, { expectedVersion: sa.version, questionId: scholarshipFile.id }, Buffer.from("synthetic evidence"), "application/pdf");
    await assert.rejects(service.saveApplication(applicant.actor, scholarship.id, declarationsBody(sa.version, "SUBMIT", { ...declarations, financialNeedRequired: "DOES_NOT_MEET" })), { status: 400 }, "hard failure blocks submission");
    await assert.rejects(service.saveApplication(applicant.actor, scholarship.id, declarationsBody(sa.version, "SUBMIT", { ...declarations, unknown: "MEETS" })), { status: 400 });
    sa = await service.saveApplication(applicant.actor, scholarship.id, declarationsBody(sa.version, "SUBMIT"));
    assert.equal(sa.status, "SUBMITTED");
    assert.equal(sa.scholarshipScreening.find(c => c.id === "eligibleCountries").declaration, "DOES_NOT_MEET");
    const reviewerMembership = await db.organizationMembership.findUnique({ where: { organizationId_accountId: { organizationId: org.id, accountId: reviewer.id } } });
    const ownerMembership = await db.organizationMembership.findUnique({ where: { organizationId_accountId: { organizationId: org.id, accountId: owner.id } } });
    await db.organizationMembership.update({ where: { id: reviewerMembership.id }, data: { enabled: true } });
    const members = [reviewerMembership.id, ownerMembership.id];
    assert(!(await service.reviewList(reviewer.actor, org.id, { opportunityId: scholarship.id })).items.length);
    await assert.rejects(service.reviewDetail(reviewer.actor, org.id, sa.id), { status: 404 });
    await assert.rejects(service.readFile(reviewer.actor, sa.id, sa.files[0].id, org.id), { status: 404 });
    await assert.rejects(service.decide(owner.actor, org.id, sa.id, { expectedVersion: sa.version, status: "SELECTED", feedback: "Selected" }), { status: 409 });
    await assert.rejects(service.assignScholarshipReviewers(owner.actor, org.id, sa.id, { expectedVersion: sa.version, membershipIds: [reviewerMembership.id] }), { status: 400 });
    sa = await service.assignScholarshipReviewers(owner.actor, org.id, sa.id, { expectedVersion: sa.version, membershipIds: members });
    assert.equal(sa.status, "UNDER_REVIEW");
    assert.equal(await db.platformNotification.count({ where: { recipientId: reviewer.id, kind: "SCHOLARSHIP_REVIEW_ASSIGNED" } }), 1);
    assert.equal((await service.reviewList(reviewer.actor, org.id, { opportunityId: scholarship.id })).items.length, 1);
    assert.equal((await service.readFile(reviewer.actor, sa.id, sa.files[0].id, org.id)).bytes.toString(), "synthetic evidence");
    await assert.rejects(service.assignScholarshipReviewers(reviewer.actor, org.id, sa.id, { expectedVersion: sa.version, membershipIds: members }), { status: 403 });
    const assessment = (version, score) => ({ expectedVersion: version, checks: Object.fromEntries(criteria.map(c => [c.id, c.priority === "PREFERRED" ? "NOT_MET" : "CONFIRMED"])), scores: {}, overallScore: score, recommendation: "RECOMMEND", notes: "Internal review evidence" });
    const reviewed = await service.assessScholarship(reviewer.actor, org.id, sa.id, assessment(sa.version, 80));
    assert.equal(reviewed.scholarshipReview.reviews, undefined, "committee colleagues' assessments remain private");
    assert.equal(reviewed.canReview, false);
    await assert.rejects(service.assessScholarship(owner.actor, org.id, sa.id, assessment(sa.version, 90)), { status: 409 });
    sa = await service.assessScholarship(owner.actor, org.id, sa.id, assessment(reviewed.version, 90));
    assert.equal(sa.scholarshipReview.summary.score, 85);
    assert.equal(sa.scholarshipReview.summary.recommended, true);
    assert.equal((await service.application(applicant.actor, sa.id)).scholarshipReview, undefined);
    await assert.rejects(service.decide(reviewer.actor, org.id, sa.id, { expectedVersion: sa.version, status: "SELECTED", feedback: "Selected" }), { status: 403 });
    await db.organizationMembership.update({ where: { id: reviewerMembership.id }, data: { enabled: false } });
    await assert.rejects(service.readFile(reviewer.actor, sa.id, sa.files[0].id, org.id), { status: 403 });
    await assert.rejects(service.decide(owner.actor, org.id, sa.id, { expectedVersion: sa.version, status: "SELECTED", feedback: "Selected" }), { status: 409 });
    await db.organizationMembership.update({ where: { id: reviewerMembership.id }, data: { enabled: true } });
    sa = await service.decide(owner.actor, org.id, sa.id, { expectedVersion: sa.version, status: "SHORTLISTED", feedback: "Shortlisted after evidence review." });
    let sb = await service.saveApplication(otherOwner.actor, scholarship.id, declarationsBody(0, "SAVE"));
    sb = await service.upload(otherOwner.actor, sb.id, { expectedVersion: sb.version, questionId: scholarshipFile.id }, Buffer.from("second evidence"), "application/pdf");
    sb = await service.saveApplication(otherOwner.actor, scholarship.id, declarationsBody(sb.version, "SUBMIT"));
    sb = await service.assignScholarshipReviewers(owner.actor, org.id, sb.id, { expectedVersion: sb.version, membershipIds: members });
    sb = await service.assessScholarship(reviewer.actor, org.id, sb.id, assessment(sb.version, 75));
    sb = await service.assessScholarship(owner.actor, org.id, sb.id, assessment(sb.version, 65));
    // Phase 2: reference invitations are consented, scoped and confidential.
    sa = await service.scholarshipAdminCommand(owner.actor, org.id, sa.id, { expectedVersion: sa.version, action: "REQUEST_REFERENCE_NOMINATION", message: "Please nominate an independent academic referee." });
    await assert.rejects(service.scholarshipAdminCommand(owner.actor, org.id, sa.id, { expectedVersion: sa.version, action: "REQUEST_REFERENCE_NOMINATION", message: "Duplicate reminder" }), { status: 409 });
    const referee = await person("referee1"), otherReferee = await person("referee2");
    await assert.rejects(service.scholarshipOwnerCommand(applicant.actor, sa.id, { expectedVersion: sa.version, action: "REQUEST_REFERENCE", username: owner.username, consent: true }), { status: 400 });
    await assert.rejects(service.scholarshipOwnerCommand(applicant.actor, sa.id, { expectedVersion: sa.version, action: "REQUEST_REFERENCE", username: referee.username, consent: false }), { status: 400 });
    sa = await service.scholarshipOwnerCommand(applicant.actor, sa.id, { expectedVersion: sa.version, action: "REQUEST_REFERENCE", username: referee.username, consent: true });
    const ref = sa.scholarshipLifecycle.references[0];
    assert.equal(ref.status, "PENDING");
    assert.equal((await service.scholarshipReferences(reviewer.actor, {})).items.length, 0);
    const portal = await service.scholarshipReferences(referee.actor, {});
    assert.equal(portal.items.length, 1);
    assert(!("application" in portal.items[0]));
    assert(!("applicantId" in portal.items[0]));
    await assert.rejects(service.scholarshipReferenceResponse(otherReferee.actor, ref.id, { expectedVersion: ref.version, response: "DECLINED" }), { status: 404 });
    const privateStatement = "Confidential synthetic academic reference with substantial details.";
    const response = await service.scholarshipReferenceResponse(referee.actor, ref.id, { expectedVersion: ref.version, response: "SUBMITTED", consent: true, relationship: "Tutor", statement: privateStatement });
    assert.equal(response.status, "SUBMITTED");
    await assert.rejects(service.scholarshipReferenceResponse(referee.actor, ref.id, { expectedVersion: ref.version, response: "DECLINED" }), { status: 409 });
    sa = await service.application(applicant.actor, sa.id);
    assert(!JSON.stringify(sa).includes(privateStatement), "applicants cannot see reference statements");
    assert((await service.reviewDetail(reviewer.actor, org.id, sa.id)).scholarshipLifecycle.references.some(r => r.statement === privateStatement), "assigned reviewer can inspect reference evidence");
    sa = await service.scholarshipOwnerCommand(applicant.actor, sa.id, { expectedVersion: sa.version, action: "REQUEST_REFERENCE", username: otherReferee.username, consent: true });
    const revocable = sa.scholarshipLifecycle.references.find(r => r.referee.username === otherReferee.username);
    const [leftAccountId, rightAccountId] = [applicant.id, otherReferee.id].sort();
    const blockedReference = await db.networkPair.create({ data: { leftAccountId, rightAccountId, leftBlocked: true } });
    assert.equal((await service.scholarshipReferences(otherReferee.actor, {})).items.length, 0);
    await assert.rejects(service.scholarshipReferenceResponse(otherReferee.actor, revocable.id, { expectedVersion: revocable.version, response: "DECLINED" }), { status: 404 });
    await db.networkPair.delete({ where: { id: blockedReference.id } });
    sa = await service.scholarshipOwnerCommand(applicant.actor, sa.id, { expectedVersion: sa.version, action: "REVOKE_REFERENCE", referenceId: revocable.id });
    await assert.rejects(service.scholarshipReferenceResponse(otherReferee.actor, revocable.id, { expectedVersion: revocable.version, response: "DECLINED" }), { status: 404 });
    await assert.rejects(service.scholarshipOwnerCommand(applicant.actor, sa.id, { expectedVersion: sa.version, action: "REQUEST_REFERENCE", username: referee.username, consent: true }), { status: 409 });
    await assert.rejects(service.decide(owner.actor, org.id, sa.id, { expectedVersion: sa.version, status: "SELECTED", feedback: "Too early" }), { status: 409 }, "required interview blocks selection");
    const adminCommand = (a, data) => service.scholarshipAdminCommand(owner.actor, org.id, a.id, { expectedVersion: a.version, ...data });
    const ownerCommand = (a, actor, data) => service.scholarshipOwnerCommand(actor, a.id, { expectedVersion: a.version, ...data });
    const schedule = a => adminCommand(a, { action: "SCHEDULE_INTERVIEW", startsAt: new Date(+now() + 3600000).toISOString(), durationMinutes: 30, mode: "ONLINE", instructions: "Synthetic interview joining instructions" });
    await assert.rejects(service.scholarshipAdminCommand(reviewer.actor, org.id, sa.id, { expectedVersion: sa.version, action: "SCHEDULE_INTERVIEW", startsAt: new Date(+now()+3600000).toISOString(), durationMinutes: 30, mode: "ONLINE", instructions: "Test" }), { status: 403 });
    sa = await schedule(sa);
    let interview = sa.scholarshipLifecycle.interviews[0];
    await assert.rejects(ownerCommand(sa, otherOwner.actor, { action: "RESPOND_INTERVIEW", interviewId: interview.id, response: "CONFIRMED" }), { status: 404 });
    sa = await ownerCommand(sa, applicant.actor, { action: "RESPOND_INTERVIEW", interviewId: interview.id, response: "RESCHEDULE_REQUESTED", message: "Please propose another time." });
    sa = await schedule(sa);
    interview = sa.scholarshipLifecycle.interviews.find(i => i.status === "SCHEDULED");
    assert.equal(sa.scholarshipLifecycle.interviews.filter(i => i.status === "CANCELLED").length, 1);
    sa = await ownerCommand(sa, applicant.actor, { action: "RESPOND_INTERVIEW", interviewId: interview.id, response: "CONFIRMED" });
    await assert.rejects(adminCommand(sa, { action: "RECORD_INTERVIEW", interviewId: interview.id, outcome: "COMPLETED", notes: "Private interview notes", message: "Complete" }), { status: 409 });
    sb = await schedule(sb);
    const interviewB = sb.scholarshipLifecycle.interviews[0];
    sb = await ownerCommand(sb, otherOwner.actor, { action: "RESPOND_INTERVIEW", interviewId: interviewB.id, response: "CONFIRMED" });
    timestamp = new Date(+now() + 2 * 3600000);
    sa = await adminCommand(sa, { action: "RECORD_INTERVIEW", interviewId: interview.id, outcome: "COMPLETED", notes: "Private interview notes", message: "Interview completed" });
    sb = await adminCommand(sb, { action: "RECORD_INTERVIEW", interviewId: interviewB.id, outcome: "COMPLETED", notes: "Private interview notes", message: "Interview completed" });
    assert(sa.scholarshipLifecycle.interviewComplete);
    assert(!JSON.stringify(await service.application(applicant.actor, sa.id)).includes("Private interview notes"));
    const ranks = await service.scholarshipRanking(owner.actor, org.id, scholarship.id, {});
    assert.deepEqual(ranks.items.map(r => [r.id, r.rank, r.score]), [[sa.id, 1, 85], [sb.id, 2, 70]]);
    await assert.rejects(service.scholarshipRanking(reviewer.actor, org.id, scholarship.id, {}), { status: 403 });
    const allocations = await Promise.allSettled([sa, sb].map(a => service.decide(owner.actor, org.id, a.id, { expectedVersion: a.version, status: "SELECTED", feedback: "Award allocated." })));
    assert.equal(allocations.filter(r => r.status === "fulfilled").length, 1);
    assert.equal(allocations.find(r => r.status === "rejected").reason.status, 409);
    const dashboards = await service.scholarshipDashboard(owner.actor, org.id, {});
    assert.equal(dashboards.items.find(s => s.id === scholarship.id).counts.SELECTED, 1);
    assert.equal(await db.scholarshipAssessmentRevision.count({ where: { review: { application: { opportunityId: scholarship.id } } } }), 4);
    assert.equal(await db.organizationStaffAudit.count({ where: { organizationId: org.id, action: "SCHOLARSHIP_ASSESSMENT_SAVED" } }), 4);
    // The applicant sees status and feedback, never internal notes or reviewer identities.
    const awarded = allocations.find(r => r.status === "fulfilled").value;
    const awardedActor = awarded.id === sa.id ? applicant.actor : otherOwner.actor;
    const applicantView = await service.application(awardedActor, awarded.id);
    assert.equal(applicantView.feedback, "Award allocated.");
    assert(!JSON.stringify(applicantView).includes("Internal review evidence"));
    assert.equal(applicantView.events.at(-1).toStatus, "SELECTED");

    // Declining releases a slot; accepted awards permit only external,
    // auditable fulfillment within the fixed published monetary amount.
    assert.equal(applicantView.scholarshipLifecycle.award.amount, "100.00");
    assert.equal(applicantView.scholarshipLifecycle.award.status, "OFFERED");
    const blockedCandidate = awarded.id === sa.id ? sb : sa;
    const blockedActor = awarded.id === sa.id ? otherOwner.actor : applicant.actor;
    await assert.rejects(adminCommand(awarded, { action: "RECORD_FULFILLMENT", kind: "CASH", amount: "50", reference: "TEST-001", description: "Synthetic payment", fulfilledAt: now().toISOString() }), { status: 409 });
    const declined = await ownerCommand(awarded, awardedActor, { action: "RESPOND_AWARD", response: "DECLINED" });
    assert.equal(declined.scholarshipLifecycle.award.status, "DECLINED");
    const replacement = await service.decide(owner.actor, org.id, blockedCandidate.id, { expectedVersion: blockedCandidate.version, status: "SELECTED", feedback: "Released award reallocated." });
    assert.equal(replacement.scholarshipLifecycle.award.status, "OFFERED");
    let accepted = await ownerCommand(replacement, blockedActor, { action: "RESPOND_AWARD", response: "ACCEPTED" });
    assert.equal(accepted.scholarshipLifecycle.award.status, "ACCEPTED");
    await assert.rejects(ownerCommand(replacement, blockedActor, { action: "RESPOND_AWARD", response: "DECLINED" }), { status: 409 });
    const payment = (a, amount, reference) => adminCommand(a, { action: "RECORD_FULFILLMENT", kind: "CASH", amount, reference, description: "Synthetic external fulfillment", fulfilledAt: now().toISOString() });
    await assert.rejects(payment(accepted, "100.01", "OVER-CAP"), { status: 409 });
    await assert.rejects(db.scholarshipDisbursement.create({ data: { awardId: accepted.scholarshipLifecycle.award.id,
      kind: "CASH", amount: "100.01", currency: "USD", reference: "DIRECT-OVER-CAP", description: "Invalid direct record", fulfilledAt: now() } }), "SQL rejects over-cap fulfillment independently of the service");
    const payments = await Promise.allSettled([payment(accepted, "60.00", "REF-A"), payment(accepted, "60.00", "REF-B")]);
    assert.equal(payments.filter(p => p.status === "fulfilled").length, 1);
    accepted = payments.find(p => p.status === "fulfilled").value;
    assert.equal(accepted.scholarshipLifecycle.award.remainingAmount, "40.00");
    await assert.rejects(service.withdraw(blockedActor, accepted.id, { expectedVersion: accepted.version }), { status: 409 });
    await assert.rejects(adminCommand(accepted, { action: "CANCEL_AWARD", message: "Not allowed after fulfillment." }), { status: 409 });
    await assert.rejects(adminCommand(accepted, { action: "COMPLETE_AWARD", message: "Not fully paid yet." }), { status: 409 });
    const record = accepted.scholarshipLifecycle.award.disbursements[0];
    accepted = await adminCommand(accepted, { action: "VOID_FULFILLMENT", disbursementId: record.id, reason: "Synthetic duplicated external record." });
    assert.equal(accepted.scholarshipLifecycle.award.remainingAmount, "100.00");
    await assert.rejects(payment(accepted, "100", record.reference), { status: 409 }, "voided references cannot be reused");
    accepted = await payment(accepted, "100", "REF-FINAL");
    accepted = await adminCommand(accepted, { action: "COMPLETE_AWARD", message: "All published award value fulfilled." });
    assert.equal(accepted.scholarshipLifecycle.award.status, "COMPLETED");
    assert.equal(accepted.scholarshipLifecycle.award.remainingAmount, "0.00");
    assert(!JSON.stringify(await service.application(blockedActor, accepted.id)).includes("REF-FINAL"), "external reference IDs are admin-only");
    const awardDashboard = (await service.scholarshipDashboard(owner.actor, org.id, {})).items.find(s => s.id === scholarship.id);
    assert.equal(awardDashboard.awardCounts.DECLINED, 1);
    assert.equal(awardDashboard.awardCounts.COMPLETED, 1);
    assert.equal((await service.scholarshipRanking(owner.actor, org.id, scholarship.id, {})).items.find(r => r.id === declined.id).rank, null);
    assert.equal((await service.scholarshipRanking(owner.actor, org.id, scholarship.id, {})).items.find(r => r.id === accepted.id).rank, 1);
    const inKindDraft = await service.create(owner.actor, org.id, { ...listing("SCHOLARSHIP"), details: {
      ...listing("SCHOLARSHIP").details, fundingType: "FULLY_FUNDED", awardsAvailable: 1, selectionMethod: "SINGLE_REVIEWER",
    } });
    const inKind = await service.setStatus(owner.actor, org.id, inKindDraft.id, { expectedVersion: inKindDraft.version, status: "PUBLISHED" });
    const assessSingle = async (actor) => {
      let candidate = await service.saveApplication(actor, inKind.id, payload(inKind));
      candidate = await service.assignScholarshipReviewers(owner.actor, org.id, candidate.id, { expectedVersion: candidate.version, membershipIds: [ownerMembership.id] });
      return service.assessScholarship(owner.actor, org.id, candidate.id, { expectedVersion: candidate.version,
        checks: Object.fromEntries(scholarshipCriteria(inKind.details).map(c => [c.id, "CONFIRMED"])),
        scores: {}, overallScore: 95, recommendation: "RECOMMEND", notes: "Synthetic single reviewer assessment" });
    };
    let expired = await assessSingle(applicant.actor);
    let inKindCandidate = await assessSingle(otherOwner.actor);
    inKindCandidate = await ownerCommand(inKindCandidate, otherOwner.actor, { action: "REQUEST_REFERENCE", username: referee.username, consent: true });
    const pendingReference = inKindCandidate.scholarshipLifecycle.references[0];
    expired = await service.decide(owner.actor, org.id, expired.id, { expectedVersion: expired.version, status: "SELECTED", feedback: "First offer." });
    await assert.rejects(adminCommand(expired, { action: "EXPIRE_AWARD", message: "Too early." }), { status: 409 });
    timestamp = new Date(+now() + 14 * 86400000 + 1000);
    assert.equal((await service.scholarshipReferences(referee.actor, {})).items.find(r => r.id === pendingReference.id).status, "EXPIRED");
    await assert.rejects(service.scholarshipReferenceResponse(referee.actor, pendingReference.id, { expectedVersion: pendingReference.version, response: "DECLINED" }), { status: 409 });
    await assert.rejects(ownerCommand(expired, applicant.actor, { action: "RESPOND_AWARD", response: "ACCEPTED" }), { status: 409 });
    expired = await adminCommand(expired, { action: "EXPIRE_AWARD", message: "Response deadline passed." });
    assert.equal(expired.scholarshipLifecycle.award.status, "EXPIRED");
    inKindCandidate = await service.decide(owner.actor, org.id, inKindCandidate.id, { expectedVersion: inKindCandidate.version, status: "SELECTED", feedback: "Unclaimed capacity reallocated." });
    inKindCandidate = await ownerCommand(inKindCandidate, otherOwner.actor, { action: "RESPOND_AWARD", response: "ACCEPTED" });
    await assert.rejects(payment(inKindCandidate, "25", "UNPUBLISHED-CASH"), { status: 409 });
    inKindCandidate = await adminCommand(inKindCandidate, { action: "RECORD_FULFILLMENT", kind: "IN_KIND", reference: "TUITION-FULFILLMENT", description: "Tuition support confirmed externally.", fulfilledAt: now().toISOString() });
    inKindCandidate = await adminCommand(inKindCandidate, { action: "COMPLETE_AWARD", message: "Tuition support fulfilled." });
    assert.equal(inKindCandidate.scholarshipLifecycle.award.status, "COMPLETED");
    assert.equal(inKindCandidate.scholarshipLifecycle.award.amount, null);

    const paused = await service.setStatus(owner.actor, org.id, opp.id, { expectedVersion: opp.version, status: "PAUSED" });
    const { requestKey: ignored, ...editableBody } = body; void ignored;
    const edited = await service.edit(owner.actor, org.id, paused.id, { ...editableBody, expectedVersion: paused.version, description: "Updated description for future applicants at our organization." });
    assert.equal(edited.version, paused.version + 1, "JSONB key ordering cannot prevent legitimate paused edits");
    await assert.rejects(service.edit(owner.actor, org.id, paused.id, { ...editableBody, expectedVersion: edited.version, questions: [] }), { status: 409 });
    opp = await service.setStatus(owner.actor, org.id, edited.id, { expectedVersion: edited.version, status: "CLOSED" });
    await assert.rejects(service.saveApplication(otherOwner.actor, opp.id, payload(opp)), { status: 409 });
    assert.equal((await service.application(applicant.actor, app.id)).opportunitySnapshot.title, body.title);
    app = await service.withdraw(applicant.actor, app.id, { expectedVersion: app.version }); assert.equal(app.status, "WITHDRAWN");
    await assert.rejects(service.decide(owner.actor, org.id, app.id, { expectedVersion: app.version, status: "SELECTED" }), { status: 409 });
    timestamp = new Date("2030-02-01T12:00:00Z");
    assert.equal((await service.browse(applicant.actor, {})).items.filter(o => o.organizationId === org.id).length, 0);
    await assert.rejects(service.saveApplication(otherOwner.actor, otherListings[2].id, payload(otherListings[2])), { status: 409 });
    await db.organization.update({ where: { id: org.id }, data: { status: "SUSPENDED" } });
    await assert.rejects(service.detail(applicant.actor, otherListings[0].id), { status: 404 });
    assert.equal((await service.application(applicant.actor, app.id)).status, "WITHDRAWN", "owner keeps access to application history after organization suspension");
  } finally {
    try {
      const ids = accounts.map(a => a.id), appIds = (await db.opportunityApplication.findMany({ where: { applicantId: { in: ids } }, select: { id: true } })).map(a => a.id);
      await db.networkPair.deleteMany({ where: { leftAccountId: { in: ids }, rightAccountId: { in: ids } } });
      await db.postMedia.deleteMany({ where: { ownerId: { in: ids } } });
      await db.memberPost.deleteMany({ where: { authorId: { in: ids } } });
      await db.scholarshipDisbursement.deleteMany({ where: { award: { applicationId: { in: appIds } } } });
      await db.scholarshipAward.deleteMany({ where: { applicationId: { in: appIds } } });
      await db.scholarshipReference.deleteMany({ where: { applicationId: { in: appIds } } });
      await db.scholarshipInterview.deleteMany({ where: { applicationId: { in: appIds } } });
      await db.scholarshipWorkflowEvent.deleteMany({ where: { applicationId: { in: appIds } } });
      await db.scholarshipAssessmentRevision.deleteMany({ where: { review: { applicationId: { in: appIds } } } });
      await db.platformNotification.deleteMany({ where: { recipientId: { in: ids } } });
      await db.scholarshipReview.deleteMany({ where: { applicationId: { in: appIds } } });
      await db.opportunityApplicationEvent.deleteMany({ where: { applicationId: { in: appIds } } }); await db.opportunityApplicationFile.deleteMany({ where: { applicationId: { in: appIds } } }); await db.opportunityApplication.deleteMany({ where: { id: { in: appIds } } });
      await db.opportunityAsset.deleteMany({ where: { organizationId: { in: organizations } } });
      await db.opportunityCollaborator.deleteMany({ where: { organizationId: { in: organizations } } });
      await db.opportunity.deleteMany({ where: { organizationId: { in: organizations } } }); await db.opportunityUploadBudget.deleteMany({ where: { accountId: { in: ids } } });
      await db.organizationStaffAudit.deleteMany({ where: { organizationId: { in: organizations } } }); await db.networkFollow.deleteMany({ where: { followerId: { in: ids } } });
      await clearOrganizationProfiles(db, organizations); await db.organizationMembership.deleteMany({ where: { organizationId: { in: organizations } } }); await db.organization.deleteMany({ where: { id: { in: organizations } } }); await db.organizationRequest.deleteMany({ where: { id: { in: requests } } });
      await db.profile.deleteMany({ where: { personId: { in: accounts.map(a => a.personId) } } }); await db.photoAsset.deleteMany({ where: { id: { in: photos } } }); await db.session.deleteMany({ where: { accountId: { in: ids } } }); await db.mfaFactor.deleteMany({ where: { accountId: { in: ids } } }); await db.manualIdentityRequest.deleteMany({ where: { accountId: { in: ids } } }); await db.account.deleteMany({ where: { id: { in: ids } } }); await db.person.deleteMany({ where: { id: { in: accounts.map(a => a.personId) } } });
    } finally { await db.$disconnect(); }
  }
});

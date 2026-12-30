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
  const measure = process.env.HIRING_WIDTH === "1280" && process.env.JOBS_LIVE === "1";
  let queries = 0;
  const db = new PrismaClient({ log: measure ? [{ emit: "event", level: "query" }] : [], adapter: new PrismaPg({ connectionString: process.env.TEST_DATABASE_URL }), transactionOptions: { timeout: 15000, maxWait: 10000 } });
  if (measure) db.$on("query", () => queries++);
  let timestamp = new Date("2030-01-15T12:00:00Z"); const now = () => timestamp;
  const accounts = [], organizations = [], requests = [], photos = [], objects = new Map();
  const storage = { check() {}, async put(k, b) { objects.set(k, b); }, async get(k) { return objects.get(k); }, async delete(k) { objects.delete(k); } };
  const stores = process.env.COMPETITION_LOCAL_S3 === "1"
    ? (await import("../test-support/competition-storage.js")).isolatedStorage()
    : { storage, imageStorage: storage };
  const service = createOpportunityService({
    postMvpRegression: true, prisma: db, ...stores, now,
    processFile: async bytes => ({ bytes, contentType: "application/pdf" }),
    processImage: async bytes => ({ bytes }),
    processBackground: async bytes => ({ bytes }),
  });
  const live = process.env.SCHOLARSHIP_LIVE === "1";
  const visit = live && (await import("../test-support/scholarship-live.js")).visit;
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
    {
      const mvp = createOpportunityService({ prisma: db, now, storage });
      const employer = await person("intakeorg", true), host = await organization(employer);
      const first = await person("firstjob", true), second = await person("nextjob", true);
      const input = listing("JOB");
      input.details.recruitmentStages = ["INTERVIEW"];
      const draft = await mvp.create(employer.actor, host.id, input);
      assert.equal(draft.details.recruitmentStages, undefined);
      const job = await mvp.setStatus(employer.actor, host.id, draft.id, { expectedVersion: draft.version, status: "PUBLISHED" });
      const jobContact = { name:"Test Applicant", email:"chosen@example.test", phone:"+231000000000", preferred:"BrightWay" };
      const form = { ...payload(job), jobContact, contactConsent:true };
      const apply = user => mvp.saveApplication(user.actor, job.id, form);
      await assert.rejects(mvp.saveApplication(first.actor,job.id,payload(job)),{status:400});
      await assert.rejects(mvp.saveApplication(first.actor,job.id,{...form,contactConsent:false}),{status:400});
      await assert.rejects(mvp.saveApplication(first.actor,job.id,{...form,jobContact:{...jobContact,email:"invalid"}}),{status:400});
      const privateDraft = await mvp.saveApplication(otherOwner.actor,job.id,{...form,action:"SAVE"});
      assert.equal(privateDraft.jobContact.consentAt,null);
      await assert.rejects(mvp.reviewDetail(employer.actor,host.id,privateDraft.id),{status:404});
      const one = await apply(first), two = await apply(second);
      await assert.rejects(apply(first), { status: 409 });
      assert.equal(one.status, "SUBMITTED");
      assert.equal(one.jobStage, undefined);
      assert((await notifications.list(first.actor)).items.some(n => n.title?.includes("was received")));
      assert.equal((await mvp.reviewList(employer.actor, host.id, {})).items.length, 2);
      const review = await mvp.reviewDetail(employer.actor, host.id, one.id);
      assert.equal(review.canReview, false);
      assert.deepEqual(review.profileSnapshot.credentials, []);
      assert.equal(review.jobContact.email,jobContact.email);
      assert.equal(review.jobContact.phone,jobContact.phone);
      assert(!JSON.stringify(await mvp.reviewList(employer.actor,host.id,{})).includes(jobContact.email));
      const send = {action:"SEND",body:"Please confirm receipt."};
      await assert.rejects(mvp.communicate(first.actor,one.id,send),{status:404});
      await assert.rejects(mvp.communicate(second.actor,one.id,send),{status:404});
      await assert.rejects(mvp.communicate(owner.actor,one.id,send,org.id),{status:404});
      await assert.rejects(mvp.communicate(employer.actor,privateDraft.id,send,host.id),{status:404});
      const sent = await mvp.communicate(employer.actor,one.id,send,host.id);
      assert.equal(sent.messages[0].body,send.body);
      assert.deepEqual((await mvp.jobInbox(first.actor,{})).items,[{id:one.id,title:job.title,counterpart:job.organization.name}]);
      assert.equal((await mvp.jobInbox(employer.actor,{},host.id)).items[0].counterpart,jobContact.name);
      assert.equal((await mvp.jobInbox(owner.actor,{},org.id)).items.length,0);
      assert.equal((await mvp.jobInbox(second.actor,{})).items.length,0);
      assert.equal(sent.messages[0].senderId,undefined);
      assert((await notifications.list(first.actor)).items.some(n=>n.kind==="PLATFORM"&&n.href==="/applications/"+one.id&&n.title==="New message about a job application"));
      const answer = await mvp.communicate(first.actor,one.id,{action:"SEND",body:"Received"});
      assert.equal(answer.messages.length,2);
      assert.equal((await mvp.reviewDetail(employer.actor,host.id,one.id)).jobContact.messages[1].body,"Received");
      const [leftAccountId,rightAccountId]=[employer.id,first.id].sort();
      const pair=await db.networkPair.create({data:{leftAccountId,rightAccountId,leftBlocked:true}});
      assert.equal((await mvp.reviewDetail(employer.actor,host.id,one.id)).jobContact,null);
      await assert.rejects(mvp.communicate(employer.actor,one.id,send,host.id),{status:404});
      await assert.rejects(mvp.communicate(first.actor,one.id,send),{status:404});
      assert.equal((await mvp.jobInbox(employer.actor,{},host.id)).items.length,0);
      assert.equal((await mvp.jobInbox(first.actor,{})).items.length,0);
      await db.networkPair.delete({where:{id:pair.id}});
      await mvp.communicate(first.actor,one.id,{action:"STOP"});
      assert.equal((await mvp.reviewDetail(employer.actor,host.id,one.id)).jobContact,null);
      await assert.rejects(mvp.communicate(employer.actor,one.id,send,host.id),{status:404});
      await db.jobContact.delete({where:{applicationId:two.id}});
      assert.equal((await mvp.reviewDetail(employer.actor,host.id,two.id)).jobContact,null);
      await mvp.communicate(second.actor,two.id,{action:"ENABLE",contact:jobContact,consent:true});
      assert.equal((await mvp.reviewDetail(employer.actor,host.id,two.id)).jobContact.email,jobContact.email);
      await assert.rejects(mvp.reviewDetail(owner.actor, org.id, one.id), { status: 404 });
      await assert.rejects(mvp.application(second.actor, one.id), { status: 404 });
      await assert.rejects(mvp.decide(employer.actor, host.id, one.id, { expectedVersion: one.version, status: "SHORTLISTED" }), { status: 409 });
      assert.equal((await mvp.withdraw(second.actor, two.id, { expectedVersion: two.version })).status, "WITHDRAWN");
      await assert.rejects(mvp.communicate(employer.actor,two.id,send,host.id),{status:404});
      assert.equal((await mvp.reviewDetail(employer.actor,host.id,two.id)).jobContact,null);
      await mvp.setStatus(employer.actor, host.id, job.id, { expectedVersion: job.version, status: "CLOSED" });
      assert.equal((await mvp.myApplications(first.actor, {})).items[0].status, "CLOSED");
      assert.equal((await mvp.application(second.actor, two.id)).status, "WITHDRAWN");
      assert.deepEqual((await mvp.reviewList(employer.actor, host.id, { status: "CLOSED" })).items.map(a => a.id), [one.id]);
      assert.equal((await db.opportunityApplication.findUniqueOrThrow({ where: { id: one.id } })).jobStage, "RECEIVED");
      await assert.rejects(apply(applicant), { status: 409 });
      console.log("MVP job intake, tenant isolation, duplicate denial, withdrawal and closure passed");
    }
    const yes = question("YES_NO"), choice = question("MULTIPLE_CHOICE"), file = question("FILE_UPLOAD"), short = question("SHORT_ANSWER");
    const body = listing("JOB", [yes, choice, file, short]);
    const rejectExternal = async input => {
      for (const field of ["externalApplicationUrl", "applyUrl", "redirectUrl"]) {
        await assert.rejects(service.create(owner.actor, org.id, { ...input, [field]: "https://example.invalid/apply" }), { status: 400 });
      }
      assert.equal(await db.opportunity.count({ where: { organizationId: org.id, requestKey: input.requestKey } }), 0);
    };
    await rejectExternal(body);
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
      await rejectExternal(request);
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
    assert.equal(app.jobStage, "RECEIVED");
    await assert.rejects(service.reviewDetail(reviewer.actor, org.id, app.id), { status: 404 });
    await assert.rejects(service.readFile(reviewer.actor, app.id, app.files[0].id, org.id), { status: 404 });
    const memberId = (await db.organizationMembership.findFirstOrThrow({ where: { organizationId: org.id, accountId: reviewer.id } })).id;
    const team = (version, role) => service.saveJobTeam(owner.actor, org.id, opp.id, { expectedVersion: version,
      ...(version === 0 ? { capacity: 1 } : {}), assignments: role ? [{ membershipId: memberId, role }] : [] });
    const liveJobs = process.env.JOBS_LIVE === "1";
    const visitJob = liveJobs && (await import("../test-support/scholarship-live.js")).visit;
    if (liveJobs) await visitJob({ db, now, service, org, user: owner, role: "PRIMARY_ADMIN", signIn: true, application: app }, async page => {
      page.on("dialog", d => d.accept());
      await page.getByText(/Back to applications/).click();
      await page.getByText("Job recruitment", { exact: true }).click();
      await page.getByRole("button", { name: new RegExp(opp.title) }).first().click();
      await page.getByText("Recruitment team and capacity").click();
      await page.getByLabel(/Number of vacancies/).fill("1");
      await page.getByLabel(new RegExp(reviewer.username)).selectOption("RECRUITER");
      await page.getByText("Save recruitment team").click();
      await page.getByText("Recruitment team saved.").waitFor();
      await page.getByLabel("Applicant name").fill("synthetic");
      await page.getByRole("button", { name: "Search", exact: true }).click();
      await page.getByRole("button", { name: /Application received/ }).first().waitFor();
    });
    await assert.rejects(service.saveJobTeam(reviewer.actor, org.id, opp.id, { expectedVersion: 1, assignments: [] }), { status: 403 });
    await assert.rejects(service.recruitmentBoard(otherOwner.actor, foreign.id, opp.id), { status: 404 });
    const roster = liveJobs ? await service.recruitmentBoard(owner.actor, org.id, opp.id) : await team(0, "RECRUITER");
    assert.equal(roster.capacity, 1);
    await assert.rejects(team(0, "RECRUITER"), { status: 409 });
    assert.equal((await service.vacancies(reviewer.actor, org.id, {})).items.length, 1);
    assert.equal((await service.reviewList(reviewer.actor, org.id, { name: "synthetic", jobStage: "RECEIVED", opportunityId: opp.id })).items.length, 1);
    assert.equal((await service.readFile(reviewer.actor, app.id, app.files[0].id, org.id)).bytes.toString(), "synthetic PDF");
    await assert.rejects(service.readFile(outsider.actor, app.id, app.files[0].id, org.id), { status: 403 });
    await assert.rejects(service.reviewDetail(otherOwner.actor, foreign.id, app.id), { status: 404 });
    await assert.rejects(service.decide(reviewer.actor, org.id, app.id, { expectedVersion: app.version, status: "SELECTED" }), { status: 409 });
    const move = (user, a, stage) => service.jobAction(user.actor, org.id, a.id, { action: "MOVE", stage, expectedVersion: a.version, message: "A recruitment update." });
    const decisions = await Promise.allSettled([move(reviewer, app, "UNDER_REVIEW"), move(owner, app, "UNDER_REVIEW")]);
    assert.equal(decisions.filter(r => r.status === "fulfilled").length, 1);
    assert.equal(decisions.find(r => r.status === "rejected").reason.status, 409);
    app = await service.application(applicant.actor, app.id);
    assert.equal(app.events.length, 2);
    const inbox = await notifications.list(applicant.actor);
    const notice = inbox.items.find(n => n.title?.includes("Under review"));
    assert.equal(notice.href, "/applications/" + app.id);
    const receipt = inbox.items.find(n => n.title?.includes("was received"));
    assert(receipt);
    assert.equal((await notifications.list(outsider.actor)).items.some(n => n.href === notice.href), false);
    assert.equal((await notifications.markRead(outsider.actor, notice.id)).updated, false);
    assert.equal((await notifications.markRead(applicant.actor, notice.id)).updated, true);
    await notifications.markRead(applicant.actor, receipt.id);
    assert.equal((await notifications.list(applicant.actor, null, "unread")).items.length, 0);
    await notifications.dismiss(applicant.actor, notice.id);
    await notifications.dismiss(applicant.actor, receipt.id);
    assert.equal((await notifications.list(applicant.actor)).items.length, 0);
    if (liveJobs) await visitJob({ db, now, service, org, user: reviewer, role: "STAFF", signIn: true, application: app }, async page => {
      await page.getByText(/Private recruitment notes/).click();
      await page.getByLabel("Private note").fill("Confidential job note");
      await page.getByText("Add private note").click();
      await page.getByText("Private recruitment notes (1)").waitFor();
    });
    app = liveJobs ? await service.reviewDetail(reviewer.actor, org.id, app.id) : await service.jobAction(reviewer.actor, org.id, app.id, { action: "NOTE", expectedVersion: app.version, body: "Confidential job note" });
    assert.equal(app.recruitment.notes.length, 1);
    {
      const mvp = createOpportunityService({ prisma: db, now, storage });
      const historical = await mvp.reviewDetail(owner.actor, org.id, app.id);
      assert.equal(historical.status, "SUBMITTED");
      assert.equal(historical.recruitment, undefined);
      assert.equal(historical.events.length, 1);
      assert(!JSON.stringify(historical).includes("Confidential job note"));
      assert.equal((await mvp.application(applicant.actor, app.id)).status, "SUBMITTED");
      assert.equal((await mvp.reviewList(owner.actor, org.id, { status: "UNDER_REVIEW", opportunityId: opp.id })).items.length, 0);
      assert.equal((await mvp.reviewList(owner.actor, org.id, { status: "SUBMITTED", opportunityId: opp.id })).items[0].id, app.id);
      await assert.rejects(mvp.reviewList(owner.actor, org.id, { jobStage: "UNDER_REVIEW" }), { status: 400 });
    }
    await assert.rejects(service.jobAction(reviewer.actor, org.id, app.id, { action: "NOTE", expectedVersion: app.version - 1, body: "Retry" }), { status: 409 });
    assert(!JSON.stringify(await service.application(applicant.actor, app.id)).includes("Confidential job note"));
    await team(1, "SCREENING_REVIEWER");
    assert.equal((await service.reviewDetail(reviewer.actor, org.id, app.id)).recruitment.notes.length, 0);
    if (liveJobs) await visitJob({ db, now, service, org, user: reviewer, role: "STAFF", application: app }, async page => {
      page.on("dialog", d => d.accept());
      assert.equal(await page.getByText(/Private recruitment notes/).count(), 0);
      await page.getByLabel("Next stage").selectOption("SCREENING");
      await page.getByLabel("Message to applicant").fill("Your application entered screening.");
      await page.getByText("Update stage").click();
      await page.locator(".bw-op-history").getByText("Your application entered screening.").waitFor();
    });
    app = liveJobs ? await service.reviewDetail(reviewer.actor, org.id, app.id) : await move(reviewer, app, "SCREENING");
    if (liveJobs) await visitJob({ db, now, service, org, user: applicant, application: app }, async page => {
      await page.locator(".bw-op-history").getByText("Your application entered screening.").waitFor();
      assert.equal(await page.getByText("Confidential job note").count(), 0);
    });
    await assert.rejects(move(reviewer, app, "SHORTLISTED"), { status: 409 });
    await assert.rejects(move(owner, app, "OFFER_ISSUED"), { status: 409 });
    await assert.rejects(service.jobAction(reviewer.actor, org.id, app.id, { action: "NOTE", expectedVersion: app.version, body: "Forbidden" }), { status: 403 });
    await team(2, "INTERVIEWER");
    await assert.rejects(service.readFile(reviewer.actor, app.id, app.files[0].id, org.id), { status: 404 });
    await team(3, "OFFER_APPROVER");
    await assert.rejects(service.reviewDetail(reviewer.actor, org.id, app.id), { status: 404 });
    await team(4, "HIRING_MANAGER");
    app = await move(reviewer, app, "SHORTLISTED");
    let second = await service.saveApplication(otherOwner.actor, opp.id, payload(opp, {}, 0, "SAVE"));
    second = await service.upload(otherOwner.actor, second.id, { expectedVersion: second.version, questionId: file.id }, Buffer.from("second"), "application/pdf");
    second = await service.saveApplication(otherOwner.actor, opp.id, payload(opp, answers, second.version));
    for (const stage of ["UNDER_REVIEW", "ON_HOLD", "UNDER_REVIEW", "SCREENING", "SHORTLISTED"]) second = await move(owner, second, stage);
    const race = await Promise.allSettled([move(reviewer, app, "FINAL_SELECTION"), move(owner, second, "FINAL_SELECTION")]);
    assert.equal(race.filter(r => r.status === "fulfilled").length, 1);
    assert.equal(race.find(r => r.status === "rejected").reason.status, 409);
    assert.equal((await service.recruitmentBoard(owner.actor, org.id, opp.id)).used, 1);
    const loser = race[0].status === "fulfilled" ? second : app;
    await assert.rejects(db.opportunityApplication.update({ where: { id: loser.id }, data: { jobStage: "FINAL_SELECTION", status: "SELECTED" } }));
    const winner = race.find(r => r.status === "fulfilled").value;
    await move(owner, winner, "SHORTLISTED");
    app = await service.application(applicant.actor, app.id);
    await team(5, null);
    await team(6, "RECRUITER");
    await db.organizationMembership.update({ where: { id: memberId }, data: { enabled: false } });
    await db.organizationMembership.update({ where: { id: memberId }, data: { enabled: true } });
    assert.equal(await db.jobAssignment.count({ where: { membershipId: memberId } }), 0);
    await assert.rejects(service.reviewDetail(reviewer.actor, org.id, app.id), { status: 404 });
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
    if (live) {
      await visit({ db, now, service, org, user: owner, role: "PUBLISH", application: { id: "publisher" } }, async page => {
        await page.getByRole("button", { name: "+ Create opportunity" }).click();
        const editor = page.getByRole("dialog");
        await editor.getByRole("radio", { name: /Scholarship/ }).click();
        await editor.getByRole("button", { name: "Continue" }).click();
        const savedTitle = page.waitForResponse(r => r.request().method() === "PUT" &&
          r.url().endsWith("/scholarship-editor-draft") &&
          r.request().postDataJSON().draft.title === "Liberia research scholarship");
        await editor.getByLabel("Scholarship title").fill("Liberia research scholarship");
        assert.ok((await savedTitle).ok());
        assert.equal((await service.getScholarshipDraft(owner.actor, org.id)).draft.title, "Liberia research scholarship");
        assert.equal((await service.getScholarshipDraft(outsider.actor, org.id)).draft, null);
        await page.evaluate(() => sessionStorage.clear());
        await page.reload();
        await page.getByRole("button", { name: "+ Create opportunity" }).click();
        await editor.getByRole("radio", { name: /Scholarship/ }).click();
        await editor.getByRole("button", { name: "Continue" }).click();
        await page.waitForFunction(() => [...document.querySelectorAll("input")].some(input =>
          input.value === "Liberia research scholarship"));
        assert.equal(await editor.getByLabel("Scholarship title").inputValue(), "Liberia research scholarship");
      });
      // Resume the same server draft in a new context with no seeded session cookie.
      await visit({ db, now, service, org, user: owner, role: "PUBLISH", signIn: true,
        application: { id: "publisher" } }, async page => {
        await page.getByRole("button", { name: "+ Create opportunity" }).click();
        const editor = page.getByRole("dialog");
        await editor.getByRole("radio", { name: /Scholarship/ }).click();
        await editor.getByRole("button", { name: "Continue" }).click();
        await page.waitForFunction(() => [...document.querySelectorAll("input")].some(input =>
          input.value === "Liberia research scholarship"));
        assert.equal(await editor.getByLabel("Scholarship title").inputValue(), "Liberia research scholarship");
        console.log("Scholarship draft recovered after publisher MFA in a fresh context");
        await editor.getByLabel("Description", { exact: true }).fill("Support postgraduate students conducting high-impact research in Liberia.");
        await editor.getByLabel("Scholarship category").selectOption("RESEARCH");
        await editor.getByRole("group", { name: "Academic levels" }).getByRole("checkbox", { name: "Masters" }).check();
        await editor.getByRole("button", { name: "Continue" }).click();
        await editor.getByLabel("Funding type").selectOption("FIXED_AMOUNT");
        await editor.getByLabel("Currency").selectOption("USD");
        await editor.getByLabel("Scholarship value").fill("1000");
        await editor.getByRole("button", { name: "Continue" }).click();
        await editor.getByLabel("Study destination").fill("Monrovia, Liberia");
        await editor.getByLabel("Eligible countries").fill("Liberia");
        await editor.getByRole("button", { name: "Continue" }).click();
        await editor.getByRole("button", { name: "Continue" }).click();
        await editor.getByLabel("Application deadline (selected timezone)").fill("2030-01-28T12:00");
        await editor.getByRole("button", { name: "Continue" }).click();
        await editor.getByLabel("Selection criteria").fill("Academic achievement");
        await editor.getByRole("button", { name: "Continue" }).click();
        await editor.getByRole("button", { name: "Publish Scholarship" }).click();
        await editor.waitFor({ state: "detached" });
      });
      const published = await db.opportunity.findFirstOrThrow({
        where: { organizationId: org.id, title: "Liberia research scholarship", status: "PUBLISHED" },
      });
      assert.equal(published.details.value, 1000);
      const found = await service.browse(applicant.actor, { type: "SCHOLARSHIP", q: "Liberia research scholarship" });
      assert.ok(found.items.some(item => item.id === published.id));
      assert.equal(published.questions.filter(q => q.type === "FILE_UPLOAD" && q.required).length, 2);

    }
    const scholarshipFile = question("FILE_UPLOAD");
    const scholarshipBody = { ...listing("SCHOLARSHIP", [scholarshipFile]), title: "Committee research scholarship", details: {
      ...listing("SCHOLARSHIP").details, awardsAvailable: 1, selectionMethod: "COMMITTEE",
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
    const pdf = await (await import("pdf-lib")).PDFDocument.create();
    pdf.addPage().drawText("Synthetic academic evidence");
    const evidence = Buffer.from(await pdf.save());
    const fileQuery = { expectedVersion: sa.version, questionId: scholarshipFile.id };
    const documents = createOpportunityService({ prisma: db, now, storage: stores.storage });
    await assert.rejects(documents.upload(applicant.actor, sa.id, fileQuery, Buffer.from("bad"), "application/pdf"), { status: 415 });
    let lostKey, cleanedKey;
    const interrupted = createOpportunityService({ prisma: db, now, storage: {
      ...stores.storage,
      async put(key, ...args) {
        lostKey = key;
        await stores.storage.put(key, ...args);
        throw Object.assign(Error("Lost upload response"), { status: 503 });
      },
      async delete(key) {
        await stores.storage.delete(key);
        cleanedKey = key;
      },
    } });
    await assert.rejects(interrupted.upload(applicant.actor, sa.id, fileQuery, evidence, "application/pdf"), { status: 503 });
    assert.ok(lostKey && cleanedKey === lostKey);
    assert.equal((await documents.application(applicant.actor, sa.id)).files.length, 0);
    sa = await documents.upload(applicant.actor, sa.id, fileQuery, evidence, "application/pdf");
    await assert.rejects(service.saveApplication(applicant.actor, scholarship.id, declarationsBody(sa.version, "SUBMIT", { ...declarations, financialNeedRequired: "DOES_NOT_MEET" })), { status: 400 }, "hard failure blocks submission");
    await assert.rejects(service.saveApplication(applicant.actor, scholarship.id, declarationsBody(sa.version, "SUBMIT", { ...declarations, unknown: "MEETS" })), { status: 400 });
    if (live) await visit({ db, now, service, org, user: applicant, application: sa }, async page => {
      await page.getByRole("checkbox", { name: /Share my answers/ }).check();
      await page.getByRole("button", { name: "Submit application" }).click();
      await page.getByText(/Your application has been submitted/).waitFor();
    });
    sa = live ? await service.application(applicant.actor, sa.id) :
      await service.saveApplication(applicant.actor, scholarship.id, declarationsBody(sa.version, "SUBMIT"));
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
    const unchanged = await service.assignScholarshipReviewers(owner.actor, org.id, sa.id, {
      expectedVersion: sa.version, membershipIds: [...members].reverse(),
    });
    assert.equal(unchanged.version, sa.version);
    assert.equal(await db.platformNotification.count({ where: { recipientId: reviewer.id, kind: "SCHOLARSHIP_REVIEW_ASSIGNED" } }), 1);
    assert.equal((await service.reviewList(reviewer.actor, org.id, { opportunityId: scholarship.id })).items.length, 1);
    assert.deepEqual((await service.readFile(reviewer.actor, sa.id, sa.files[0].id, org.id)).bytes, evidence);
    await assert.rejects(service.assignScholarshipReviewers(reviewer.actor, org.id, sa.id, { expectedVersion: sa.version, membershipIds: members }), { status: 403 });
    const assessment = (version, score) => ({ expectedVersion: version, checks: Object.fromEntries(criteria.map(c => [c.id, c.priority === "PREFERRED" ? "NOT_MET" : "CONFIRMED"])), scores: {}, overallScore: score, recommendation: "RECOMMEND", notes: "Internal review evidence" });
    const reviewNotice = await db.platformNotification.findFirstOrThrow({
      where: { recipientId: reviewer.id, kind: "SCHOLARSHIP_REVIEW_ASSIGNED" },
    });
    assert.equal(reviewNotice.href, "/organization-workspace/" + org.id + "/applications?review=" + sa.id);
    if (live && process.env.COMPETITION_SHELL === "1") {
      await visit({ db, now, service, org, user: reviewer, role: "SHELL", signIn: true,
        application: sa, destination: reviewNotice.href, width: 360 }, async page => {
        await page.getByLabel(/Overall score/).waitFor();
        const target = new URL(page.url());
        assert.equal(target.pathname + target.search, reviewNotice.href);
        console.log("Expired staff session returned to the assigned review after MFA");
      });
    }
    if (live) await visit({ db, now, service, org, user: reviewer, role: "STAFF", application: sa, destination: reviewNotice.href }, async page => {
      const href = await page.getByText(/Download attachment/).first().getAttribute("href");
      const file = await page.request.get(new URL(href, page.url()).href);
      assert.deepEqual(await file.body(), evidence);
      await page.getByLabel(/Overall score/).fill("80");
      for (const input of await page.locator("select:has(option[value=CONFIRMED])").all()) await input.selectOption("CONFIRMED");
      await page.getByLabel("Recommendation").selectOption("RECOMMEND");
      await page.getByLabel(/Internal evidence/).fill("Internal review evidence");
      await page.getByText("Save assessment").click();
      await page.getByText("Revise your assessment").waitFor();
    });
    const reviewed = live ? await service.reviewDetail(reviewer.actor, org.id, sa.id) :
      await service.assessScholarship(reviewer.actor, org.id, sa.id, assessment(sa.version, 80));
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
    sb = await service.decide(owner.actor, org.id, sb.id, { expectedVersion: sb.version, status: "SHORTLISTED", feedback: "Proceed to interview." });
    const manage = (a, action, fields = {}) => service.manageAward(owner.actor, org.id, a.id, { expectedVersion: a.version, action, ...fields });
    const invitation = { startsAt: new Date(+now() + 60000).toISOString(), location: "Room 204" };
    await assert.rejects(service.manageAward(reviewer.actor, org.id, sa.id, { action: "INVITE", expectedVersion: sa.version, ...invitation }), { status: 403 });
    if (live) await visit({ db, now, service, org, user: owner, role: "PRIMARY_ADMIN", application: sa }, async page => {
      await page.getByLabel(/Interview time/).fill("2030-01-15T12:01");
      await page.getByLabel(/Venue or meeting link/).fill(invitation.location);
      await page.getByText("Send invitation").click();
      await page.getByText("Reschedule interview").waitFor();
    });
    sa = live ? await service.reviewDetail(owner.actor, org.id, sa.id) : await manage(sa, "INVITE", invitation);
    const firstInvite = sa;
    await assert.rejects(service.decide(owner.actor, org.id, sa.id, { expectedVersion: sa.version, status: "SELECTED", feedback: "Early" }), { status: 409 });
    sa = await manage(sa, "INVITE", { ...invitation, location: "Room 301" });
    await assert.rejects(manage(firstInvite, "CANCEL_INTERVIEW"), { status: 409 });
    sa = await manage(sa, "CANCEL_INTERVIEW");
    assert.equal((await service.application(applicant.actor, sa.id)).interview, null);
    sa = await manage(sa, "INVITE", invitation);
    const invitations = (await notifications.list(applicant.actor)).items.filter(n => n.href === "/applications/" + sa.id);
    const submissionTitle = "Your scholarship application was received.";
    assert.equal(invitations.filter(item => item.title === submissionTitle).length, 1);
    assert.equal(invitations.filter(item => item.title !== submissionTitle).length, 4);
    assert.equal(invitations.length, 5);
    const inviteVersion = sa.version;
    const confirmAttendance = user => service.confirmScholarshipInterview(user.actor, sa.id, { expectedVersion: inviteVersion });
    await assert.rejects(confirmAttendance(outsider), { status: 404 });
    if (live && process.env.COMPETITION_SHELL === "1")
      await visit({ db, now, service, org, user: applicant, role: "SHELL", application: sa,
        destination: "/notifications" }, async page => {
        const link = page.locator('.bw-notifications a[href="/applications/' + sa.id + '"]').first();
        await link.click();
        await page.waitForURL("**/applications/" + sa.id);
        await page.getByText("Room 204", { exact: false }).first().waitFor();
        await page.getByRole("button", { name: "Confirm interview attendance" }).click();
        await page.getByText("Interview confirmation sent.").waitFor();
        assert.equal(await page.getByText(/Confidential interview evidence/).count(), 0);
      });
    else {
      const decisions = await Promise.allSettled([confirmAttendance(applicant), confirmAttendance(applicant)]);
      assert.equal(decisions.filter(r => r.status === "fulfilled").length, 1);
      assert.equal(decisions.find(r => r.status === "rejected").reason.status, 409);
    }
    sa = await service.reviewDetail(owner.actor, org.id, sa.id);
    assert.ok(sa.interview.confirmedAt);
    await assert.rejects(confirmAttendance(applicant), { status: 409 });
    assert.equal(await db.platformNotification.count({ where: { recipientId: owner.id,
      eventKey: "interview-confirmed:" + sa.id + ":" + inviteVersion } }), 1);
    assert(!JSON.stringify(await service.reviewDetail(reviewer.actor, org.id, sa.id)).includes("Room 204"));
    const interview = { score: 87, notes: "Confidential interview evidence" };
    await assert.rejects(manage(sa, "SCORE", interview), { status: 409 });
    timestamp = new Date(+now() + 61000);
    if (live) await visit({ db, now, service, org, user: owner, role: "PRIMARY_ADMIN", application: sa }, async page => {
      await page.getByLabel(/Interview score/).fill("87");
      await page.getByLabel("Private assessment").fill(interview.notes);
      await page.getByText("Record final score").click();
      await page.getByText(/Private interview score/).waitFor();
    });
    sa = live ? await service.reviewDetail(owner.actor, org.id, sa.id) : await manage(sa, "SCORE", interview);
    assert.deepEqual(sa.interviewAssessment.score, 87);
    assert(!JSON.stringify(await service.application(applicant.actor, sa.id)).includes(interview.notes));
    sb = await manage(sb, "WAITLIST");
    const ranks = await service.scholarshipRanking(owner.actor, org.id, scholarship.id, {});
    assert.deepEqual(ranks.items.map(r => [r.id, r.rank, r.score]), [[sa.id, 1, 85], [sb.id, 2, 70]]);
    await assert.rejects(service.scholarshipRanking(reviewer.actor, org.id, scholarship.id, {}), { status: 403 });
    const waitlist = await service.scholarshipRanking(owner.actor, org.id, scholarship.id, { stage: "WAITLISTED" });
    assert.deepEqual(waitlist.items.map(item => item.id), [sb.id]);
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
    assert.equal(applicantView.awardStage, "OFFERED");
    assert.match(applicantView.offerLetter, /Award allocated/);
    const respond = (a, user, response) => service.respondToOffer(user, a.id, { expectedVersion: a.version, response });
    const alternate = awarded.id === sa.id ? sb : sa;
    const alternateActor = alternate.id === sa.id ? applicant.actor : otherOwner.actor;
    await assert.rejects(respond(awarded, alternateActor, "ACCEPTED"), { status: 404 });
    await assert.rejects(manage(awarded, "CONFIRM"), { status: 409 });
    if (live) await visit({ db, now, service, org, user: awardedActor === applicant.actor ? applicant : otherOwner, application: awarded }, async page => {
      await page.getByLabel("Your response").selectOption("DECLINED");
      await page.getByText("Confirm response").click();
      await page.getByRole("heading", { name: "Offer declined" }).waitFor();
    });
    const declined = live ? await service.application(awardedActor, awarded.id) : await respond(awarded, awardedActor, "DECLINED");
    assert.equal(declined.status, "NOT_SELECTED");
    await assert.rejects(respond(awarded, awardedActor, "ACCEPTED"), { status: 409 });
    const waiting = alternate.awardStage === "WAITLISTED" ? alternate : await manage(alternate, "WAITLIST");
    if (live) await visit({ db, now, service, org, user: owner, role: "PRIMARY_ADMIN", application: waiting }, async page => {
      await page.getByText(/Back to applications/).click();
      await page.getByRole("button", { name: "Scholarship selection dashboard" }).click();
      await page.getByRole("combobox", { name: "Scholarship", exact: true }).selectOption(scholarship.id);
      await page.getByLabel("Filter by award stage").selectOption("WAITLISTED");
      await page.getByText("Application ranking within this stage").waitFor();
      await (await import("../test-support/award-report-access.js")).checkReport(page,
        page.locator(".bw-op-surface").filter({ hasText: "Application ranking within this stage" }).last());
      const downloaded = page.waitForEvent("download");
      await page.getByRole("button", { name: "Export aggregate CSV" }).click();
      const csv = await (await import("node:fs/promises")).readFile(await (await downloaded).path(), "utf8");
      assert.ok(csv.includes('"Waitlisted",1'));
      assert.ok(csv.includes('"Remaining awards",1'));
      assert.ok(csv.includes('"Mean interview score",87'));
      assert.doesNotMatch(csv, /Synthetic|Internal review|Room 204|@example/);
      await page.getByText("Open application").click();
      await page.getByRole("combobox", { name: "Decision", exact: true }).selectOption("SELECTED");
      await page.getByLabel("Message to applicant").fill("A place opened up.");
      await page.getByText("Promote and issue offer").click();
      await page.getByText("Offer awaiting response").waitFor();
    });
    const promoted = live ? await service.reviewDetail(owner.actor, org.id, waiting.id) :
      await service.decide(owner.actor, org.id, waiting.id, { expectedVersion: waiting.version, status: "SELECTED", feedback: "A place opened up." });
    if (live) {
      const user = alternateActor === applicant.actor ? applicant : otherOwner;
      await visit({ db, now, service, org, user, application: promoted }, async page => {
        await page.getByText(/Dear Synthetic/).waitFor();
        await page.getByLabel("Your response").selectOption("ACCEPTED");
        await page.getByText("Confirm response").click();
        await page.getByText(/Accepted • awaiting confirmation/).waitFor();
      });
      await visit({ db, now, service, org, user: owner, role: "PRIMARY_ADMIN", application: promoted }, async page => {
        await page.getByText("Confirm award", { exact: true }).click();
        await page.getByText("Award confirmed", { exact: true }).waitFor();
      });
    }
    const confirmed = live ? await service.application(alternateActor, promoted.id) :
      await manage(await respond(promoted, alternateActor, "ACCEPTED"), "CONFIRM");
    assert.equal(confirmed.awardStage, "CONFIRMED");
    assert.deepEqual(confirmed.events.slice(-2).map(e => e.awardAction), ["ACCEPTED", "CONFIRM"]);
    assert.equal(declined.events.at(-1).awardAction, "DECLINED");
    await service.withdraw(awardedActor, declined.id, { expectedVersion: declined.version });
    assert.equal(await db.organizationStaffAudit.count({ where: { entityId: declined.id, action: "SCHOLARSHIP_WITHDRAWN" } }), 1);
    assert((await notifications.list(owner.actor)).items.some(n => n.title?.includes("offer accepted")));
    assert((await notifications.list(alternateActor)).items.some(n => n.title?.includes("award is confirmed")));
    await assert.rejects(db.opportunityApplication.update({ where: { id: confirmed.id }, data: { offerLetter: null } }));
    await assert.rejects(db.opportunityApplication.update({ where: { id: confirmed.id }, data: { interviewAssessment: { score: 101 } } }));
    const metrics = (await service.scholarshipDashboard(owner.actor, org.id, {})).items.find(s => s.id === scholarship.id).analytics;
    assert.equal(metrics.confirmed, 1);
    assert.equal(metrics.declined, 1);
    assert.equal(metrics.average, 87);
    await service.setStatus(owner.actor, org.id, scholarship.id, { expectedVersion: scholarship.version, status: "CLOSED" });
    assert.equal((await service.application(alternateActor, promoted.id)).awardStage, "CONFIRMED");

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
    const advanced = listing("JOB", []);
    Object.assign(advanced.details, { specialization: "Biostatistics", eligibilityVersion: 1, vacancies:1, education:"NO_FORMAL_EDUCATION",
      country: "Liberia", city: "Monrovia", moreLocations: [{country:"Liberia",region:"Bong",city:"Gbarnga"}],
      requiredSkills: ["Stata"], preferredSkills: ["R"], applicationLimit: 1 });
    Object.assign(advanced.jobDetails, { salaryMin: 400, salaryMax: 800, salaryPeriod: "MONTH", salaryCurrency: "USD" });
    const buffer = await service.jobDraft(owner.actor, org.id, {draft: advanced, expectedVersion: 0});
    assert.equal((await service.jobDraft(owner.actor, org.id)).payload.title, advanced.title);
    await assert.rejects(service.jobDraft(owner.actor, org.id, {draft:null,expectedVersion:0}), {status:409});
    await assert.rejects(service.jobDraft(otherOwner.actor, org.id), {status:403});
    await service.jobDraft(owner.actor, org.id, {draft:null,expectedVersion:buffer.version});
    const filters = { q:"stata", country:"Liberia", region:"Bong", city:"Gbarnga", minPay:"500", currency:"USD", period:"MONTH", specialization:"bio" };
    const watch = await service.saveSearch(applicant.actor, {name:"Research", filters, alerts:true});
    await service.saveSearch(applicant.actor, {name:"Similar", filters, alerts:true});
    assert.equal((await service.listSearches(otherOwner.actor)).length, 0);
    await assert.rejects(service.changeSearch(otherOwner.actor, watch.id, {expectedVersion:1,alerts:null}), {status:409});
    let vacancy = await service.create(owner.actor, org.id, advanced);
    const moveJob = status => service.setStatus(owner.actor,org.id,vacancy.id,{expectedVersion:vacancy.version,status});
    vacancy = await moveJob("PUBLISHED");
    const findJobs = extra => service.browse(applicant.actor,{type:"JOB",...filters,...extra});
    assert.equal((await findJobs({sort:"deadline"})).items[0].id,vacancy.id);
    assert.equal((await findJobs({city:"Monrovia"})).items.length,0);
    assert.equal((await findJobs({minPay:"801"})).items.length,0);
    const matched = { ...filters, organization:org.name, postedDays:7, deadlineBy:"2030-02-01",
      category:"Research", mode:"IN_PERSON", employment:"FULL_TIME", experience:"ENTRY", education:"NO_FORMAL_EDUCATION", maxPay:800 };
    const includesJob = async query => (await service.browse(applicant.actor,{type:"JOB",...query})).items.some(j=>j.id===vacancy.id);
    assert.ok(await includesJob(matched));
    for (const [key,value] of Object.entries(matched)) {
      const units = ["minPay","maxPay"].includes(key) ? {currency:"USD",period:"MONTH"} : {};
      assert.ok(await includesJob({...units,[key]:value}),key);
    }
    for (const [key,value] of Object.entries({q:"marine biology",organization:"Other employer",category:"Technology",mode:"HYBRID",
      employment:"TEMPORARY",country:"Ghana",region:"Margibi",city:"Kakata",education:"TVET",experience:"SENIOR",period:"WEEK",
      currency:"LRD",specialization:"Literature",deadlineBy:"2030-01-31",maxPay:399})) {
      const units = key === "maxPay" ? {currency:"USD",period:"MONTH"} : {};
      assert.equal(await includesJob({...units,[key]:value}),false,key);
    }
    await service.saveOpportunity(applicant.actor,vacancy.id,{saved:true});
    assert.ok(await includesJob({...matched,saved:"true"}));
    await service.saveOpportunity(applicant.actor,vacancy.id,{saved:false});
    assert.equal(await includesJob({saved:"true"}),false);
    const savedJob = await service.saveApplication(applicant.actor,vacancy.id,{...payload(vacancy,{},0,"SAVE"),jobDeclarations:{skill0:"MEETS",qualification0:"MEETS"}});
    await assert.rejects(service.withdraw(applicant.actor,savedJob.id,{expectedVersion:savedJob.version}),{status:409});
    vacancy = await moveJob("PAUSED");
    assert.equal(await includesJob(matched),false);
    vacancy = await moveJob("PUBLISHED");
    assert.equal(await db.jobPublication.count({where:{opportunityId:vacancy.id}}),2);
    assert.equal(await db.platformNotification.count({where:{recipientId:applicant.actor.accountId,eventKey:"job-match:"+vacancy.id}}),1);
    const submitJob = payload(vacancy,{},savedJob.version);
    await assert.rejects(service.saveApplication(applicant.actor,vacancy.id,submitJob), {status:400});
    if (liveJobs) {
      await visitJob({db,now,service,org,user:owner,role:"PUBLISH",application:savedJob}, async page => {
        await page.setViewportSize({width:1280,height:900});
        async function openJob() {
          await page.getByRole("button", { name: "+ Create opportunity" }).click();
          const editor = page.getByRole("dialog");
          await editor.getByRole("radio", { name: /Job/ }).click();
          await editor.getByRole("button", { name: "Continue" }).click();
          return editor.getByPlaceholder("e.g. Research Assistant");
        }
        await (await openJob()).fill("Field epidemiologist");
        await page.getByLabel("Specialization").fill("Community health");
        await page.waitForResponse(r=>r.url().endsWith("/job-editor-draft") && r.request().method()==="PUT" && r.ok());
        await page.evaluate(()=>sessionStorage.clear());
        await page.reload();
        const title = await openJob();
        await page.waitForFunction(()=>document.querySelector('input[placeholder="e.g. Research Assistant"]')?.value === "Field epidemiologist");
        assert.equal(await title.inputValue(),"Field epidemiologist");
        assert.equal(await page.getByLabel("Specialization").inputValue(),"Community health");
      });
      await visitJob({db,now,service,org,user:applicant,role:"JOB_DETAIL",application:vacancy},async page=>{
        await page.getByRole("button",{name:"Save job",exact:true}).click();
        await page.getByRole("button",{name:"Remove saved job"}).waitFor();
        await page.reload();
        await page.getByRole("button",{name:"Remove saved job"}).click();
        await page.getByRole("button",{name:"Save job",exact:true}).waitFor();
      });
      await visitJob({db,now,service,org,user:applicant,role:"DISCOVER",application:savedJob}, async page => {
        await page.getByRole("button",{name:"Job Vacancies",exact:true}).click();
        await page.getByText("Job filters and sorting").click();
        await page.getByLabel("Specialization").fill("biostatistics");
        await page.getByLabel("County, state or region").fill("Bong");
        await page.getByRole("button",{name:"Apply filters"}).click();
        await page.getByText(vacancy.title,{exact:true}).first().waitFor();
        await page.getByText("Saved searches and job alerts").click();
        await page.getByLabel("Search name").fill("Bong jobs");
        await page.getByLabel("In-app alerts").check();
        await page.getByRole("button",{name:"Save search",exact:true}).click();
        await page.getByLabel("Alerts for Bong jobs").waitFor();
        assert.ok(await page.getByLabel("Alerts for Bong jobs").isChecked());
        await page.getByLabel("Alerts for Research").click();
        await page.getByText("Saved searches updated.").waitFor();
        assert.equal(await page.getByLabel("Alerts for Research").isChecked(),false);
        await page.setViewportSize({width:1280,height:900});
        await page.getByRole("button",{name:"Similar",exact:true}).click();
        await page.getByLabel("City",{exact:true}).waitFor();
      });
      await visitJob({db,now,service,org,user:applicant,application:savedJob}, async page => {
        await page.getByText(/This job was republished/).waitFor();
        await page.getByLabel(/Data collection skills/).selectOption("MEETS");
        await page.getByLabel(/Skill · Stata/).selectOption("UNSURE");
        await page.getByLabel(/Skill · R · Preferred/).selectOption("DOES_NOT_MEET");
        await page.getByText("Preview shared profile").click();
        await page.getByText(/Self-reported skills/).waitFor();
        await page.getByLabel(/Share my answers/).check();
        await page.getByRole("button",{name:"Submit application"}).click();
        await page.getByText(/Your application has been submitted/).waitFor();
      });
    }
    const acceptedJob = liveJobs ? await service.application(applicant.actor,savedJob.id) : await service.saveApplication(applicant.actor,vacancy.id,{...submitJob,jobDeclarations:{skill0:"UNSURE",qualification0:"MEETS",preferredSkill0:"DOES_NOT_MEET"}});
    assert.equal(acceptedJob.jobTermsVersion,vacancy.version);
    assert.equal(acceptedJob.jobEligibility.declarations.skill0,"UNSURE");
    await assert.rejects(service.saveApplication(otherOwner.actor,vacancy.id,payload(vacancy)), {status:409});
    if (liveJobs) {
      const buffer = await service.jobDraft(owner.actor,org.id);
      await service.jobDraft(owner.actor,org.id,{expectedVersion:buffer.version,draft:null});
      await visitJob({db,now,service,org,user:owner,role:"PUBLISH",signIn:true,application:{id:"job"}},async page=>{
        page.on("dialog", d=>d.accept());
        await page.getByRole("button",{name:"+ Create opportunity"}).click();
        const editor=page.getByRole("dialog");
        const step=()=>editor.getByRole("button",{name:"Continue"}).click();
        await editor.getByRole("radio",{name:/Job/}).click();
        await step();
        await editor.getByLabel("Job Title").fill("Survey specialist");
        await editor.getByLabel("Specialization").fill("Population surveys");
        await editor.getByLabel("Description",{exact:true}).fill("Support the community field research team to ensure survey quality.");
        await editor.getByText("Choose job categories").click();
        await editor.getByLabel("Research").check();
        await editor.getByText("Choose job types").click();
        await editor.getByLabel("Internship").check();
        await editor.getByLabel("Country",{exact:true}).first().fill("Liberia");
        await editor.getByLabel("City / Town").fill("Monrovia");
        await editor.getByText(/Advanced options/).click();
        await editor.getByText("Add location",{exact:true}).click();
        await editor.getByLabel("Country",{exact:true}).last().fill("Liberia");
        await editor.getByLabel("City",{exact:true}).fill("Kakata");
        await editor.getByLabel("County, state or region").fill("Margibi");
        await editor.getByLabel("Number of vacancies").fill("2");
        await step();
        await page.setViewportSize({width:768,height:1024});
        await editor.getByLabel("Compensation Type").selectOption("PAID");
        await editor.getByLabel("Entry").check();
        await editor.getByLabel("Minimum Education Qualification").selectOption("HIGH_SCHOOL");
        await editor.getByLabel("Responsibilities").fill("Conduct survey interviews");
        await editor.getByLabel("Required Skills").fill("Fieldwork");
        await editor.getByText(/Advanced options/).click();
        await editor.getByText("Add CEFR language level").click();
        await editor.getByLabel("Language",{exact:true}).fill("English");
        await step();
        await editor.getByLabel("Deadline (your local time)").fill("2030-02-01T12:00");
        await editor.getByLabel("CV / résumé").selectOption("required");
        await editor.getByText(/Advanced options/).click();
        await editor.getByLabel("Mandatory eligibility questions").fill("Available to travel?");
        await step();
        await editor.getByRole("button", { name: "Preview job listing" }).click();
        const preview = page.getByRole("dialog", { name: "Live job listing preview" });
        await preview.getByText("Survey specialist", { exact: true }).waitFor();
        await preview.getByText(/Support the community field research team/).waitFor();
        await preview.getByRole("button", { name: "Close job preview" }).click();
        await editor.getByRole("button",{name:"Publish Job Vacancy"}).click();
        await editor.waitFor({state:"detached"});
      });
      const vacancy=(await service.browse(applicant.actor,{type:"JOB",region:"Margibi",q:"Kakata"})).items[0];
      assert.equal(vacancy.details.vacancies,2);
      assert.equal(vacancy.title, "Survey specialist");
      assert.equal(vacancy.description, "Support the community field research team to ensure survey quality.");
      const { jobCVJourney } = await import("../test-support/job-cv-journey.js");
      await jobCVJourney({ db, now, org, owner, applicant, vacancy, person, storage: stores.storage });
    }
    {
      const other=await person("second",true), applicant=await person("third",true);
      const filters={q:"Survey job",category:"Research",employment:"FULL_TIME",experience:"ENTRY",mode:"IN_PERSON",organization:org.name,deadlineBy:"2030-02-01"};
      await service.saveSearch(applicant.actor,{name:"County jobs",filters,alerts:true});
      const published=[];
      for(let i=0;i<23;i++) {
        const body=listing("JOB",[]);
        body.title="Survey job "+i;
        Object.assign(body.details,{eligibilityVersion:1,education:"NO_FORMAL_EDUCATION",vacancies:1,applicationLimit:1});
        const draft=await service.create(owner.actor,org.id,body);
        published.push(await service.setStatus(owner.actor,org.id,draft.id,{status:"PUBLISHED",expectedVersion:draft.version}));
      }
      const vacancy=published[22];
      assert.equal(await db.platformNotification.count({where:{recipientId:applicant.id,kind:"JOB_MATCH"}}),23);
      assert.ok((await notifications.list(applicant.actor)).items.some(n=>n.href==="/opportunities/"+vacancy.id));
      for(const sort of ["newest","deadline","relevance"]){
        const query={type:"JOB",sort,...filters};
        const start=await service.browse(applicant.actor,query);
        assert.equal(start.items.length,20);
        const end=await service.browse(applicant.actor,{...query,cursor:start.nextCursor});
        assert.equal(end.items.length,3);
        assert.equal(new Set([...start.items,...end.items].map(r=>r.id)).size,23);
      }
      const users=[other,applicant];
      const submit=u=>service.saveApplication(u.actor,vacancy.id,{...payload(vacancy),jobDeclarations:{qualification0:"MEETS"}});
      const results=await Promise.allSettled(users.map(submit));
      assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
      const winner=results.findIndex(r=>r.status==="fulfilled");
      assert.equal(results[1-winner].reason.status,409);
      const submission=results[winner].value;
      await service.withdraw(users[winner].actor,submission.id,{expectedVersion:submission.version});
      const submitted = await submit(users[1-winner]);
      assert.equal(submitted.jobStage,"RECEIVED");
      const rejected = await move(owner,submitted,"REJECTED");
      assert.equal(rejected.jobStage,"REJECTED");
      await assert.rejects(service.withdraw(users[1-winner].actor,submitted.id,{expectedVersion:rejected.version}),{status:409});
      assert.equal((await service.application(users[1-winner].actor,submitted.id)).jobStage,"REJECTED");
    }
    await (await import("../test-support/hiring-journey.js")).journey({db,person,listing,owner,org,foreign,service,payload,move,now,advance:iso=>{timestamp=new Date(iso);},visit:visitJob});
    await (await import("../test-support/competition-journey.js")).competitionJourney({db,org,foreign,owner,otherOwner,outsider,applicant,reviewer,listing,service,payload,now});
    await (await import("../test-support/participation-journey.js")).journey({db,org,owner,otherOwner,person,listing,service,payload,now,visit,documents,notifications,storage:stores.storage,evidence,reviewer,advance:iso=>{timestamp=new Date(iso);}});
    if (measure) await (await import("../test-support/opportunity-metrics.js")).measureReports({
      db, service, org, owner, accounts, job: opp, scholarship, now, queries: () => queries, notifications,
    });
    timestamp = new Date("2030-02-01T12:00:00Z");
    assert.equal((await service.browse(applicant.actor, {})).items.filter(o => o.organizationId === org.id).length, 0);
    await assert.rejects(service.saveApplication(otherOwner.actor, otherListings[2].id, payload(otherListings[2])), { status: 409 });
    await db.organization.update({ where: { id: org.id }, data: { status: "SUSPENDED" } });
    await assert.rejects(service.detail(applicant.actor, otherListings[0].id), { status: 404 });
    assert.equal((await service.application(applicant.actor, app.id)).status, "WITHDRAWN", "owner keeps access to application history after organization suspension");
  } finally {
    try {
      const ids = accounts.map(a => a.id), appIds = (await db.opportunityApplication.findMany({ where: { applicantId: { in: ids } }, select: { id: true } })).map(a => a.id);
      await db.postMedia.deleteMany({ where: { ownerId: { in: ids } } });
      await db.memberPost.deleteMany({ where: { authorId: { in: ids } } });
      await db.scholarshipAssessmentRevision.deleteMany({ where: { review: { applicationId: { in: appIds } } } });
      await db.platformNotification.deleteMany({ where: { recipientId: { in: ids } } });
      await db.scholarshipReview.deleteMany({ where: { applicationId: { in: appIds } } });
      await db.opportunityApplicationEvent.deleteMany({ where: { applicationId: { in: appIds } } }); await db.opportunityApplicationFile.deleteMany({ where: { applicationId: { in: appIds } } }); await db.opportunityApplication.deleteMany({ where: { id: { in: appIds } } });
      await db.opportunityAsset.deleteMany({ where: { organizationId: { in: organizations } } });
      await db.opportunityCollaborator.deleteMany({ where: { organizationId: { in: organizations } } });
      await db.opportunity.deleteMany({ where: { organizationId: { in: organizations } } }); await db.opportunityUploadBudget.deleteMany({ where: { accountId: { in: ids } } });
      await db.organizationStaffAudit.deleteMany({ where: { organizationId: { in: organizations } } }); await db.networkFollow.deleteMany({ where: { followerId: { in: ids } } });
      await clearOrganizationProfiles(db, organizations); await db.organizationMembership.deleteMany({ where: { organizationId: { in: organizations } } }); await db.organization.deleteMany({ where: { id: { in: organizations } } }); await db.organizationRequest.deleteMany({ where: { id: { in: requests } } });
      await db.mfaLoginChallenge.deleteMany({ where: { accountId: { in: ids } } });
      await db.mfaAudit.deleteMany({ where: { accountId: { in: ids } } });
      await db.profile.deleteMany({ where: { personId: { in: accounts.map(a => a.personId) } } }); await db.photoAsset.deleteMany({ where: { id: { in: photos } } }); await db.session.deleteMany({ where: { accountId: { in: ids } } }); await db.mfaFactor.deleteMany({ where: { accountId: { in: ids } } }); await db.manualIdentityRequest.deleteMany({ where: { accountId: { in: ids } } }); await db.account.deleteMany({ where: { id: { in: ids } } }); await db.person.deleteMany({ where: { id: { in: accounts.map(a => a.personId) } } });
    } finally { await db.$disconnect(); }
  }
});

import { discoveryStream } from "./discovery-stream.js";
import { createLearningService } from "../src/modules/learning/learning.service.js";
import { createDirectorySearch } from "../src/modules/search/directory-search.service.js";
import { createOrganizationPosts } from "../src/modules/posts/organization-posts.service.js";
import { measureReads } from "./acceptance-timing.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createOpportunityService } from "../src/modules/opportunities/opportunity.service.js";
import { createMessagingService } from "../src/modules/messaging/messaging.service.js";
import { createNetworkService } from "../src/modules/network/network.service.js";

// Continue the real Ghana admission fixture with the same accounts, organization and sessions.
export async function globalJourney({ cycleId, db, now, storage, notifications, org, owner, applicant, reviewer, outsider, foreign, otherOwner, program }) {
  const options = { prisma: db, now, storage };
  const events = createOpportunityService(options);
  const network = createNetworkService(options);
  const chat = createMessagingService(options);
  const question = { id: randomUUID(), label: "Which workshop interests you?", type: "SHORT_ANSWER", required: true, options: [] };
  const title = "Education forum " + randomUUID().slice(0, 8);
  const body = { type: "EVENT", title, location: "Accra, Ghana", workMode: "IN_PERSON",
    description: "Meet the admissions team and explore the available research workshops.",
    deadline: "2030-02-01T12:00:00Z", questions: [question], requestKey: randomUUID() };
  const action = (source, target, action, expectedVersion) => network.action(source.actor, target.username, {
    action, expectedVersion, requestKey: randomUUID(),
  });
  let conversation;
  try {
    await assert.rejects(events.create(owner.actor, org.id, { ...body, externalApplicationUrl: "https://example.invalid/" }), { status: 400 });
    const draft = await events.create(owner.actor, org.id, body);
    const discover = async () => (await events.browse(applicant.actor, { type: "EVENT", q: title })).items.some(o => o.id === draft.id);
    assert.equal(await discover(), false);
    await assert.rejects(events.detail(applicant.actor, draft.id), { status: 404 });
    const published = await events.setStatus(owner.actor, org.id, draft.id, { expectedVersion: draft.version, status: "PUBLISHED" });
    assert.equal(await discover(), true);
    await assert.rejects(chat.open(applicant.actor, owner.username), { status: 403 });
    await action(applicant, owner, "REQUEST", 0);
    await action(owner, applicant, "ACCEPT", 1);
    conversation = await chat.open(applicant.actor, owner.username);
    for (const [kind, id] of [["PROGRAM", program.id], ["OPPORTUNITY", draft.id]]) {
      const input = { share: { kind, id }, requestKey: randomUUID() };
      const sent = await chat.send(applicant.actor, conversation.id, input);
      assert.equal((await chat.send(applicant.actor, conversation.id, input)).id, sent.id);
      const resumed = await chat.detail(owner.actor, conversation.id);
      assert.equal(resumed.items.filter(m => m.id === sent.id && m.share?.kind === kind).length, 1);
      await chat.receipts(owner.actor, conversation.id, { state: "READ", throughId: sent.id });
    }
    const feed = createOrganizationPosts(options);
    const search = createDirectorySearch(options);
    const learning = createLearningService(options);
    const findOrg = async () => (await search(applicant.actor, { kind: "organizations", q: org.name })).items
      .some(item => item.href === "/organizations/" + org.id && item.verified);
    const findOwner = async () => (await search(applicant.actor, { kind: "people", q: owner.username })).items
      .some(item => item.username === owner.username);
    const findProgram = async () => (await learning.browse(applicant.actor, { q: program.title })).items
      .some(item => item.id === program.id);
    assert.equal(await findOwner(), true);
    assert.equal(await findOrg(), true);
    assert.equal(await findProgram(), true);
    await db.organization.update({ where: { id: org.id }, data: { status: "SUSPENDED" } });
    try {
      assert.equal(await findOrg(), false);
      assert.equal(await discover(), false);
      assert.equal(await findProgram(), false);
      await assert.rejects(events.detail(applicant.actor, draft.id), { status: 404 });
      await assert.rejects(learning.programDetail(applicant.actor, program.id), { status: 404 });
    } finally {
      await db.organization.update({ where: { id: org.id }, data: { status: "ACTIVE" } });
    }
    assert.equal(await findOrg(), true);
    assert.equal(await discover(), true);
    assert.equal(await findProgram(), true);
    await measureReads("Explore", () => feed.feed(applicant.actor, { view: "for-you" }), page => Array.isArray(page.items));
    await measureReads("Directory", () => search(applicant.actor, { q: "Synthetic" }), page => Array.isArray(page.items));
    await measureReads("Direct messages", () => chat.detail(owner.actor, conversation.id), page => page.items.length === 2);
    const form = { action: "SUBMIT", expectedVersion: 0, expectedOpportunityVersion: published.version, shareProfile: true, answers: {} };
    await assert.rejects(events.saveApplication(applicant.actor, draft.id, form), { status: 400 });
    form.answers[question.id] = "Private synthetic answer";
    const saved = await events.saveApplication(applicant.actor, draft.id, { ...form, action: "SAVE", shareProfile: false });
    assert.equal(saved.status, "DRAFT");
    await assert.rejects(events.reviewDetail(owner.actor, org.id, saved.id), { status: 404 });
    await assert.rejects(events.application(outsider.actor, saved.id), { status: 404 });
    form.expectedVersion = saved.version;
    const app = await events.saveApplication(applicant.actor, draft.id, form);
    assert.equal(app.status, "SUBMITTED");
    await assert.rejects(events.saveApplication(applicant.actor, draft.id, form), { status: 409 });
    assert.equal((await notifications.list(applicant.actor)).items.filter(n => n.href === "/applications/" + app.id).length, 1);
    await assert.rejects(events.reviewDetail(reviewer.actor, org.id, app.id), { status: 403 });
    await assert.rejects(events.reviewDetail(otherOwner.actor, foreign.id, app.id), { status: 404 });
    await assert.rejects(events.application(outsider.actor, app.id), { status: 404 });
    const where = { organizationId_accountId: { organizationId: org.id, accountId: reviewer.id } };
    const membership = await db.organizationMembership.findUniqueOrThrow({ where });
    await db.organizationMembership.update({ where, data: { permissions: [...membership.permissions, "organization.applications.review"] } });
    try {
      const delegated = await events.reviewDetail(reviewer.actor, org.id, app.id);
      assert.equal(delegated.answers[question.id], form.answers[question.id]);
    } finally {
      await db.organizationMembership.update({ where, data: { permissions: membership.permissions } });
    }
    await assert.rejects(events.reviewDetail(reviewer.actor, org.id, app.id), { status: 403 });
    const reviewed = await events.reviewDetail(owner.actor, org.id, app.id);
    assert.equal(reviewed.answers[question.id], form.answers[question.id]);
    await events.decide(owner.actor, org.id, app.id, { expectedVersion: reviewed.version, status: "SELECTED" });
    assert.equal((await events.application(applicant.actor, app.id)).status, "SELECTED");
    assert.ok((await notifications.list(applicant.actor)).items.some(n => n.application?.id === app.id && n.application.status === "SELECTED"));
    assert.ok(!(await notifications.list(outsider.actor)).items.some(n => n.application?.id === app.id));
    await assert.rejects(notifications.viewProfile(owner.actor, applicant.username, org.id), { status: 404 });
    const staff = await db.organizationMembership.create({ data: {
      organizationId: org.id, accountId: applicant.id, role: "STAFF", permissions: [],
    } });
    await assert.rejects(notifications.viewProfile(reviewer.actor, applicant.username, org.id), { status: 403 });
    const view = () => notifications.viewProfile(owner.actor, applicant.username, org.id);
    const concurrent = await Promise.all([view(), view()]);
    for (const result of concurrent) assert.equal(result.viewingOrganization.id, org.id);
    const notices = (await notifications.list(applicant.actor)).items.filter(n => n.href === "/organizations/" + org.id);
    assert.equal(notices.length, 1);
    assert.equal(notices[0].title, org.name + " viewed your profile.");
    assert.equal(JSON.stringify(notices).includes(owner.id), false);
    assert.equal(await db.profileViewNotification.count({ where: { viewerId: owner.id, recipientId: applicant.id } }), 0);
    assert.equal(await db.organizationStaffAudit.count({ where: {
      organizationId: org.id, actorId: owner.id, entityId: applicant.id, action: "STAFF_PROFILE_VIEW",
    } }), 2);
    await db.organizationMembership.update({ where: { id: staff.id }, data: { enabled: false } });
    await assert.rejects(view(), { status: 404 });
    await discoveryStream({
      db, now, learning, search, messaging: chat, notifications, opportunities: events,
      applicant, owner, org, program, cycleId, eventId: draft.id, title, conversation,
      block: () => action(owner, applicant, "BLOCK", 2),
    });
    assert.equal(await findOwner(), false);
    await assert.rejects(chat.detail(applicant.actor, conversation.id), { status: 404 });
    await assert.rejects(chat.detail(owner.actor, conversation.id), { status: 404 });
    await assert.rejects(chat.send(applicant.actor, conversation.id, { body: "Disconnected retry", requestKey: randomUUID() }), { status: 404 });
    console.log("Ghana admission, connected sharing, Event registration, scoped review, notification and block passed");
  } finally {
    if (conversation) {
      await db.messagingTyping.deleteMany({ where: { conversationId: conversation.id } });
      await db.directMessage.deleteMany({ where: { conversationId: conversation.id } });
      await db.messagingConversation.delete({ where: { id: conversation.id } });
    }
    const [leftAccountId, rightAccountId] = [applicant.id, owner.id].sort();
    await db.networkEvent.deleteMany({ where: { actorId: { in: [owner.id, applicant.id] } } });
    await db.networkPair.deleteMany({ where: { leftAccountId, rightAccountId } });
    const scope = { organizationId: org.id, requestKey: body.requestKey };
    const rows = await db.opportunity.findMany({ where: scope, select: { id: true } });
    const applications = { opportunityId: { in: rows.map(row => row.id) } };
    const ids = await db.opportunityApplication.findMany({ where: applications, select: { id: true } });
    await db.opportunityApplicationEvent.deleteMany({ where: { applicationId: { in: ids.map(row => row.id) } } });
    await db.opportunityApplication.deleteMany({ where: applications });
    await db.opportunity.deleteMany({ where: scope });
  }
}

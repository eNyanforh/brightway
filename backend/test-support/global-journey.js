import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createOpportunityService } from "../src/modules/opportunities/opportunity.service.js";
import { createMessagingService } from "../src/modules/messaging/messaging.service.js";
import { createNetworkService } from "../src/modules/network/network.service.js";

// Continue the real Ghana admission fixture with the same accounts, organization and sessions.
export async function globalJourney({ db, now, storage, notifications, org, owner, applicant, reviewer, outsider, foreign, otherOwner, program }) {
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
    const form = { action: "SUBMIT", expectedVersion: 0, expectedOpportunityVersion: published.version, shareProfile: true, answers: {} };
    await assert.rejects(events.saveApplication(applicant.actor, draft.id, form), { status: 400 });
    form.answers[question.id] = "Private synthetic answer";
    const app = await events.saveApplication(applicant.actor, draft.id, form);
    assert.equal(app.status, "SUBMITTED");
    await assert.rejects(events.saveApplication(applicant.actor, draft.id, form), { status: 409 });
    assert.equal((await notifications.list(applicant.actor)).items.filter(n => n.href === "/applications/" + app.id).length, 1);
    await assert.rejects(events.reviewDetail(reviewer.actor, org.id, app.id), { status: 403 });
    await assert.rejects(events.reviewDetail(otherOwner.actor, foreign.id, app.id), { status: 404 });
    await assert.rejects(events.application(outsider.actor, app.id), { status: 404 });
    const reviewed = await events.reviewDetail(owner.actor, org.id, app.id);
    assert.equal(reviewed.answers[question.id], form.answers[question.id]);
    await events.decide(owner.actor, org.id, app.id, { expectedVersion: reviewed.version, status: "SELECTED" });
    assert.equal((await events.application(applicant.actor, app.id)).status, "SELECTED");
    assert.ok((await notifications.list(applicant.actor)).items.some(n => n.application?.id === app.id && n.application.status === "SELECTED"));
    assert.ok(!(await notifications.list(outsider.actor)).items.some(n => n.application?.id === app.id));
    await action(owner, applicant, "BLOCK", 2);
    await assert.rejects(chat.send(applicant.actor, conversation.id, { body: "Disconnected retry", requestKey: randomUUID() }), { status: 403 });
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

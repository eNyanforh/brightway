import { fail } from "../network/network.schema.js";
import { notify } from "../notifications/platform-notification.js";
import * as input from "./opportunity.schema.js";

const DAY = 86400000;
const reviewStatuses = ["SUBMITTED", "UNDER_REVIEW", "SHORTLISTED"];
const interviewActive = ["SCHEDULED", "CONFIRMED", "RESCHEDULE_REQUESTED"];
export const allocatedAwardStatuses = ["OFFERED", "ACCEPTED", "COMPLETED"];
const currencies = ["USD", "LRD", "EUR", "GBP"];
const unavailable = () => fail(404, "This scholarship workflow is unavailable.");
const conflict = () => fail(409, "The scholarship record changed. Reload before continuing.");
const check = (condition, message) => { if (!condition) throw fail(409, message); };
const minor = value => Math.round(Number(value) * 100);
const money = value => (value / 100).toFixed(2);
const terms = app => app.opportunitySnapshot?.details || app.opportunity.details || {};
const requiresInterview = app => (terms(app).selectionStages || []).includes("INTERVIEW");
const reviewOpen = app => reviewStatuses.includes(app.status) && !["CANCELLED", "REMOVED"].includes(app.opportunity.status);
const validTime = value => Number.isFinite(+new Date(value));
const referenceStatus = (ref, now) => ref.status === "PENDING" && ref.expiresAt <= now ? "EXPIRED" : ref.status;
const interviewSelect = { id: true, status: true, startsAt: true, durationMinutes: true, mode: true, instructions: true,
  applicantMessage: true, outcomeMessage: true, createdAt: true };
const referenceSelect = { id: true, status: true, version: true, expiresAt: true, respondedAt: true, createdAt: true,
  referee: { select: { username: true } } };
const awardSelect = { id: true, status: true, amount: true, currency: true, offeredAt: true, responseDeadline: true,
  respondedAt: true, closedAt: true, message: true };
const fulfillmentSelect = { id: true, kind: true, amount: true, currency: true, description: true, fulfilledAt: true, voidedAt: true };
const eventSelect = { id: true, kind: true, message: true, createdAt: true };
const publicOrganization = { status: "ACTIVE", request: { status: "APPROVED" }, profileReadyAt: { not: null }, profilePhotoId: { not: null }, username: { not: null }, profileSetupStep: 5 };
const serializeAmounts = row => ({ ...row, amount: row.amount == null ? null : money(minor(row.amount)) });

export function awardTerms(details) {
  if (details.fundingType !== "FIXED_AMOUNT" || !currencies.includes(details.currency) ||
      !Number.isFinite(details.value) || minor(details.value) <= 0 || details.value > 1000000000) return { amount: null, currency: null };
  return { amount: money(minor(details.value)), currency: details.currency };
}
export function fulfillmentSummary(award, entries) {
  const active = entries.filter(entry => !entry.voidedAt);
  const total = active.reduce((sum, row) => sum + (row.kind === "CASH" ? minor(row.amount) : 0), 0);
  const cap = award.amount == null ? null : minor(award.amount);
  return { recordedAmount: cap == null ? null : money(total), remainingAmount: cap == null ? null : money(Math.max(0, cap - total)),
    activeRecords: active.length, complete: cap == null ? active.some(row => row.kind === "IN_KIND") : total === cap };
}

export function createScholarshipLifecycle({ now, organizationWork, ownerWork, reviewedApplication, ownedApplication,
  lockApplicationOpportunity, lockOrganization, lockOpportunity, reviewerMembership, audit, page }) {
  async function assertOrganization(db, app) {
    if (!await db.organization.findFirst({ where: { id: app.opportunity.organizationId, ...publicOrganization }, select: { id: true } }))
      throw fail(409, "The organization is unavailable for scholarship actions.");
  }
  function assertScholarship(app) {
    if (app.opportunity.type !== "SCHOLARSHIP" || !app.submittedAt) throw unavailable();
  }
  function version(app, data) {
    if (app.version !== data.expectedVersion) throw conflict();
  }
  async function log(db, actor, app, kind, message, { admin = false, metadata = {}, applicant = false, staff = false } = {}) {
    await db.scholarshipWorkflowEvent.create({ data: { applicationId: app.id, actorId: actor.accountId, kind, message, createdAt: now() } });
    if (admin) await audit(db, actor, app.opportunity.organizationId, kind, app.id, metadata);
    const eventKey = `${kind}:${app.id}:${app.version + 1}`;
    if (applicant) await notify(db, { recipientId: app.applicantId, eventKey, kind, title: message.slice(0, 200), href: `/applications/${app.id}` });
    if (staff) {
      const primary = await db.organizationMembership.findFirst({ where: { organizationId: app.opportunity.organizationId,
        role: "PRIMARY_ADMIN", enabled: true, account: { status: "ACTIVE", emailVerifiedAt: { not: null } } }, select: { accountId: true } });
      if (primary && primary.accountId !== actor.accountId) await notify(db, { recipientId: primary.accountId, eventKey, kind,
        title: message.slice(0, 200), href: `/organization-workspace/${app.opportunity.organizationId}/applications` });
    }
  }
  async function touch(db, app) {
    await db.opportunityApplication.update({ where: { id: app.id }, data: { version: { increment: 1 } } });
  }
  async function awardData(db, app, admin) {
    const award = await db.scholarshipAward.findUnique({ where: { applicationId: app.id }, select: {
      ...awardSelect, disbursements: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { ...fulfillmentSelect, ...(admin ? { reference: true, voidReason: true } : {}) } },
    } });
    if (!award) return null;
    return { ...serializeAmounts(award), disbursements: award.disbursements.map(serializeAmounts),
      ...fulfillmentSummary(award, award.disbursements), overdue: award.status === "OFFERED" && award.responseDeadline != null && award.responseDeadline <= now() };
  }
  async function projection(db, app, role) {
    if (app.opportunity.type !== "SCHOLARSHIP" || !app.submittedAt) return null;
    const admin = role === "ADMIN", owner = role === "OWNER", at = now();
    const interviews = await db.scholarshipInterview.findMany({ where: { applicationId: app.id },
      select: { ...interviewSelect, ...(admin ? { internalNotes: true } : {}) }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    const references = await db.scholarshipReference.findMany({ where: { applicationId: app.id },
      select: { ...referenceSelect, ...(!owner ? { relationship: true, statement: true } : {}) }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    const events = await db.scholarshipWorkflowEvent.findMany({ where: { applicationId: app.id }, select: eventSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100 });
    const activeInterview = interviews.find(i => interviewActive.includes(i.status));
    const award = owner || admin ? await awardData(db, app, admin) : null;
    return { interviews, references: references.map(ref => ({ ...ref, status: referenceStatus(ref, at) })), events, award,
      interviewRequired: requiresInterview(app), interviewComplete: interviews.some(i => i.status === "COMPLETED") && !activeInterview,
      canManageInterviews: admin && reviewOpen(app),
      canSchedule: admin && reviewOpen(app) && interviews.length < 20 && !interviews.some(i => i.status === "COMPLETED"),
      canRecordInterview: admin && reviewOpen(app) && activeInterview?.status === "CONFIRMED" && +activeInterview.startsAt + activeInterview.durationMinutes * 60000 <= +at,
      canRespondInterview: owner && reviewOpen(app) && Boolean(activeInterview && activeInterview.startsAt > at),
      canRequestNomination: admin && reviewOpen(app) && references.length < 5 && !events.some(e => e.kind === "SCHOLARSHIP_REFERENCE_NOMINATION" && +e.createdAt > +at - DAY) && events.filter(e => e.kind === "SCHOLARSHIP_REFERENCE_NOMINATION").length < 3,
      canRequestReference: owner && reviewOpen(app) && references.length < 5 && references.filter(r => referenceStatus(r, at) === "PENDING").length < 3,
      canManageAward: admin && app.status === "SELECTED", canRespondAward: owner && app.status === "SELECTED" && award?.status === "OFFERED",
      canWithdraw: !award || !["COMPLETED"].includes(award.status) && award.activeRecords === 0,
    };
  }
  async function closeReviewSteps(db, app) {
    await db.scholarshipInterview.updateMany({ where: { applicationId: app.id, status: { in: interviewActive } },
      data: { status: "CANCELLED", outcomeMessage: "Application review has ended." } });
    await db.scholarshipReference.updateMany({ where: { applicationId: app.id, status: "PENDING" },
      data: { status: "REVOKED", version: { increment: 1 } } });
  }
  async function gateSelection(db, app) {
    if (!requiresInterview(app)) return;
    const [completed, active] = await Promise.all([
      db.scholarshipInterview.count({ where: { applicationId: app.id, status: "COMPLETED" } }),
      db.scholarshipInterview.count({ where: { applicationId: app.id, status: { in: interviewActive } } }),
    ]);
    check(completed > 0 && active === 0, "Complete the required scholarship interview before selecting the applicant.");
  }
  async function createAward(db, actor, app) {
    const offeredAt = now();
    const published = terms(app), value = awardTerms(published);
    check(published.fundingType !== "FIXED_AMOUNT" || value.amount != null, "The published fixed award has no valid monetary amount. Contact the organization.");
    const award = await db.scholarshipAward.create({ data: { applicationId: app.id, ...value, offeredAt,
      responseDeadline: new Date(+offeredAt + 14 * DAY) } });
    await log(db, actor, app, "SCHOLARSHIP_AWARD_OFFERED", "A scholarship award has been offered. Respond within 14 days.", { admin: true, metadata: { awardId: award.id }, applicant: true });
    await closeReviewSteps(db, app);
  }
  async function onWithdraw(db, actor, app) {
    if (app.opportunity.type !== "SCHOLARSHIP" || !app.submittedAt) return;
    const award = await awardData(db, app, true);
    if (award) {
      check(award.status !== "COMPLETED" && award.activeRecords === 0, "A fulfilled award cannot be withdrawn. Contact the organization for a correction.");
      if (["OFFERED", "ACCEPTED"].includes(award.status)) {
        await db.scholarshipAward.update({ where: { id: award.id }, data: { status: "DECLINED", closedAt: now(), respondedAt: award.respondedAt || now(), message: "Applicant withdrew the application." } });
        await log(db, actor, { ...app, applicantId: actor.accountId }, "SCHOLARSHIP_AWARD_DECLINED", "The applicant withdrew their scholarship award.", { staff: true });
      }
    }
    await closeReviewSteps(db, app);
  }
  async function blockedPair(db, first, second) {
    const [leftAccountId, rightAccountId] = [first, second].sort();
    return Boolean(await db.networkPair.findFirst({ where: { leftAccountId, rightAccountId, OR: [{ leftBlocked: true }, { rightBlocked: true }] }, select: { id: true } }));
  }
  async function ownerCommand(actor, applicationId, body) {
    const data = input.parse(input.scholarshipOwnerCommand, body);
    return ownerWork(actor, async db => {
      const app = { ...await lockApplicationOpportunity(db, actor, input.parse(input.identifier, applicationId)), applicantId: actor.accountId };
      assertScholarship(app); version(app, data); await assertOrganization(db, app);
      if (data.action === "RESPOND_INTERVIEW") {
        check(reviewOpen(app), "Interview review has ended.");
        const interview = await db.scholarshipInterview.findFirst({ where: { id: data.interviewId, applicationId: app.id } });
        if (!interview) throw unavailable();
        check(interviewActive.includes(interview.status) && interview.startsAt > now(), "This interview can no longer be changed.");
        check(data.response !== "RESCHEDULE_REQUESTED" || data.message, "Explain why a new interview time is needed.");
        check(interview.status !== data.response, "This interview response is already recorded.");
        await db.scholarshipInterview.update({ where: { id: interview.id }, data: { status: data.response, applicantMessage: data.message } });
        await log(db, actor, app, "SCHOLARSHIP_INTERVIEW_RESPONSE", "The applicant updated their interview response.", { staff: true });
      } else if (data.action === "REQUEST_REFERENCE") {
        check(reviewOpen(app), "References can only be requested while an application is under review.");
        const [total, pending, daily] = await Promise.all([
          db.scholarshipReference.count({ where: { applicationId: app.id } }),
          db.scholarshipReference.count({ where: { applicationId: app.id, status: "PENDING", expiresAt: { gt: now() } } }),
          db.scholarshipReference.count({ where: { application: { applicantId: actor.accountId }, createdAt: { gt: new Date(+now() - DAY) } } }),
        ]);
        check(total < 5 && pending < 3 && daily < 15, "You have reached a scholarship reference request limit.");
        const referee = await db.account.findFirst({ where: { username: data.username, status: "ACTIVE", emailVerifiedAt: { not: null }, id: { not: actor.accountId } },
          select: { id: true } });
        if (!referee || await blockedPair(db, actor.accountId, referee.id) ||
            await db.organizationMembership.findFirst({ where: { accountId: referee.id, organizationId: app.opportunity.organizationId }, select: { id: true } }))
          throw fail(400, "That referee is unavailable. Choose an independent, verified BrightWay member.");
        const existing = await db.scholarshipReference.findUnique({ where: { applicationId_refereeId: { applicationId: app.id, refereeId: referee.id } }, select: { id: true } });
        check(!existing, "A reference has already been requested from this member.");
        const ref = await db.scholarshipReference.create({ data: { applicationId: app.id, refereeId: referee.id, createdAt: now(), expiresAt: new Date(+now() + 14 * DAY) } });
        await notify(db, { recipientId: referee.id, eventKey: `scholarship-reference:${ref.id}`, kind: "SCHOLARSHIP_REFERENCE_REQUESTED",
          title: "You have a private scholarship reference request.", href: "/scholarship-references", actorAccountId: actor.accountId });
        await log(db, actor, app, "SCHOLARSHIP_REFERENCE_REQUESTED", "The applicant requested an independent reference.");
      } else if (data.action === "REVOKE_REFERENCE") {
        const ref = await db.scholarshipReference.findFirst({ where: { id: data.referenceId, applicationId: app.id } });
        if (!ref) throw unavailable();
        check(ref.status === "PENDING", "Only an unanswered reference request can be revoked.");
        await db.scholarshipReference.update({ where: { id: ref.id }, data: { status: "REVOKED", version: { increment: 1 } } });
        await log(db, actor, app, "SCHOLARSHIP_REFERENCE_REVOKED", "An unanswered reference request was revoked.");
      } else {
        const award = await awardData(db, app, true);
        check(app.status === "SELECTED" && award?.status === "OFFERED", "There is no open award offer to respond to.");
        check(data.response !== "ACCEPTED" || !award.overdue, "This award offer has expired. Contact the organization.");
        await db.scholarshipAward.update({ where: { id: award.id }, data: { status: data.response, respondedAt: now(), message: data.message,
          ...(data.response === "DECLINED" ? { closedAt: now() } : {}) } });
        await log(db, actor, app, data.response === "ACCEPTED" ? "SCHOLARSHIP_AWARD_ACCEPTED" : "SCHOLARSHIP_AWARD_DECLINED",
          data.response === "ACCEPTED" ? "The applicant accepted the scholarship award." : "The applicant declined the scholarship award.", { staff: true });
      }
      await touch(db, app);
      return ownedApplication(db, actor, app.id);
    });
  }
  async function adminCommand(actor, organizationId, applicationId, body, project) {
    const data = input.parse(input.scholarshipAdminCommand, body);
    return organizationWork(actor, organizationId, "organization.applications.review", async (db, orgId) => {
      if ((await reviewerMembership(db, actor, orgId)).role !== "PRIMARY_ADMIN") throw fail(403, "Only the primary administrator can manage scholarship interviews and awards.");
      const app = await reviewedApplication(db, actor, orgId, input.parse(input.identifier, applicationId));
      await lockOpportunity(db, app.opportunityId);
      assertScholarship(app); version(app, data);
      if (app.applicantId === actor.accountId) throw fail(403, "You cannot manage your own application.");
      const adminNotice = { admin: true, applicant: true };
      if (data.action === "REQUEST_REFERENCE_NOMINATION") {
        check(reviewOpen(app), "This application is no longer open for reference requests.");
        const [total, recent, requests] = await Promise.all([
          db.scholarshipWorkflowEvent.count({ where: { applicationId: app.id, kind: "SCHOLARSHIP_REFERENCE_NOMINATION" } }),
          db.scholarshipWorkflowEvent.count({ where: { applicationId: app.id, kind: "SCHOLARSHIP_REFERENCE_NOMINATION", createdAt: { gt: new Date(+now() - DAY) } } }),
          db.scholarshipReference.count({ where: { applicationId: app.id } }),
        ]);
        check(total < 3 && recent === 0 && requests < 5, "A reference nomination was recently requested or the request limit was reached.");
        await log(db, actor, app, "SCHOLARSHIP_REFERENCE_NOMINATION", "The organization requests an independent reference: " + data.message, adminNotice);
      } else if (data.action === "SCHEDULE_INTERVIEW") {
        check(reviewOpen(app), "This application is no longer open for interview scheduling.");
        check(validTime(data.startsAt) && new Date(data.startsAt) > now() && new Date(data.startsAt) <= new Date(+now() + 365 * DAY), "Choose an interview time within the next year.");
        const interviews = await db.scholarshipInterview.findMany({ where: { applicationId: app.id }, select: { id: true, status: true } });
        check(interviews.length < 20 && !interviews.some(i => i.status === "COMPLETED"), "A completed interview cannot be replaced, or the scheduling limit was reached.");
        await db.scholarshipInterview.updateMany({ where: { applicationId: app.id, status: { in: interviewActive } }, data: { status: "CANCELLED", outcomeMessage: "Replaced by a new interview appointment." } });
        const interview = await db.scholarshipInterview.create({ data: { applicationId: app.id, startsAt: new Date(data.startsAt),
          durationMinutes: data.durationMinutes, mode: data.mode, instructions: data.instructions, createdAt: now() } });
        await log(db, actor, app, "SCHOLARSHIP_INTERVIEW_SCHEDULED", "A scholarship interview has been scheduled. Open your application to respond.", { ...adminNotice, metadata: { interviewId: interview.id } });
      } else if (["CANCEL_INTERVIEW", "RECORD_INTERVIEW"].includes(data.action)) {
        check(reviewOpen(app), "This application is no longer open for interviews.");
        const interview = await db.scholarshipInterview.findFirst({ where: { id: data.interviewId, applicationId: app.id } });
        if (!interview) throw unavailable();
        check(interviewActive.includes(interview.status), "This interview is already closed.");
        if (data.action === "CANCEL_INTERVIEW") {
          await db.scholarshipInterview.update({ where: { id: interview.id }, data: { status: "CANCELLED", outcomeMessage: data.message } });
          await log(db, actor, app, "SCHOLARSHIP_INTERVIEW_CANCELLED", "The scholarship interview was cancelled. Open your application for details.", { ...adminNotice, metadata: { interviewId: interview.id } });
        } else {
          check(interview.status === "CONFIRMED" && +interview.startsAt + interview.durationMinutes * 60000 <= +now(), "Only a confirmed interview whose scheduled time has ended can be recorded.");
          await db.scholarshipInterview.update({ where: { id: interview.id }, data: { status: data.outcome, internalNotes: data.notes, outcomeMessage: data.message } });
          await log(db, actor, app, "SCHOLARSHIP_INTERVIEW_RECORDED", "The scholarship interview outcome has been recorded.", { ...adminNotice, metadata: { interviewId: interview.id, outcome: data.outcome } });
        }
      } else {
        const award = await db.scholarshipAward.findUnique({ where: { applicationId: app.id }, include: { disbursements: true } });
        check(app.status === "SELECTED" && award, "No selected scholarship award is available.");
        const summary = fulfillmentSummary(award, award.disbursements);
        if (data.action === "EXPIRE_AWARD" || data.action === "CANCEL_AWARD") {
          const expire = data.action === "EXPIRE_AWARD";
          check(expire ? award.status === "OFFERED" && award.responseDeadline && award.responseDeadline <= now()
            : ["OFFERED", "ACCEPTED"].includes(award.status) && summary.activeRecords === 0, expire ? "Only an overdue unanswered offer can expire." : "A fulfilled or closed award cannot be cancelled.");
          await db.scholarshipAward.update({ where: { id: award.id }, data: { status: expire ? "EXPIRED" : "CANCELLED", closedAt: now(), message: data.message } });
          await log(db, actor, app, expire ? "SCHOLARSHIP_AWARD_EXPIRED" : "SCHOLARSHIP_AWARD_CANCELLED", expire ? "The scholarship offer expired." : "The scholarship award was cancelled. Open your application for details.", { ...adminNotice, metadata: { awardId: award.id } });
        } else {
          check(award.status === "ACCEPTED", "Record or complete fulfillment only after the applicant accepts the award.");
          if (data.action === "RECORD_FULFILLMENT") {
            check(award.disbursements.length < 100, "The fulfillment record limit has been reached.");
            check(validTime(data.fulfilledAt) && new Date(data.fulfilledAt) <= now() && new Date(data.fulfilledAt) >= award.respondedAt, "Record a fulfillment date between award acceptance and now.");
            check(!award.disbursements.some(row => row.reference.toLowerCase() === data.reference.toLowerCase()), "This external fulfillment reference was already recorded.");
            if (data.kind === "CASH") {
              check(award.amount != null && data.amount != null && minor(data.amount) <= minor(summary.remainingAmount), "The cash amount exceeds the remaining published award or there is no fixed cash award.");
            } else check(award.amount == null && data.amount == null, "Use cash records for a fixed monetary award; in-kind records must not include cash.");
            const entry = await db.scholarshipDisbursement.create({ data: { awardId: award.id, kind: data.kind,
              amount: data.kind === "CASH" ? data.amount : null, currency: data.kind === "CASH" ? award.currency : null,
              reference: data.reference, description: data.description, fulfilledAt: new Date(data.fulfilledAt), createdAt: now() } });
            await log(db, actor, app, "SCHOLARSHIP_FULFILLMENT_RECORDED", "An external scholarship fulfillment record has been added.", { ...adminNotice, metadata: { awardId: award.id, disbursementId: entry.id } });
          } else if (data.action === "VOID_FULFILLMENT") {
            const entry = award.disbursements.find(row => row.id === data.disbursementId);
            if (!entry) throw unavailable();
            check(!entry.voidedAt, "This fulfillment record was already voided.");
            await db.scholarshipDisbursement.update({ where: { id: entry.id }, data: { voidedAt: now(), voidReason: data.reason } });
            await log(db, actor, app, "SCHOLARSHIP_FULFILLMENT_VOIDED", "A scholarship fulfillment record was corrected.", { ...adminNotice, metadata: { awardId: award.id, disbursementId: entry.id } });
          } else {
            check(summary.complete, "Record the entire fixed award amount or at least one in-kind fulfillment before completion.");
            await db.scholarshipAward.update({ where: { id: award.id }, data: { status: "COMPLETED", closedAt: now(), message: data.message } });
            await log(db, actor, app, "SCHOLARSHIP_AWARD_COMPLETED", "The scholarship award fulfillment has been completed.", { ...adminNotice, metadata: { awardId: award.id } });
          }
        }
      }
      await touch(db, app);
      return project(db, actor, orgId, await reviewedApplication(db, actor, orgId, app.id));
    });
  }
  const referenceApplication = actor => ({ status: { notIn: ["DRAFT", "WITHDRAWN"] }, opportunity: { type: "SCHOLARSHIP", organization: publicOrganization, status: { notIn: ["CANCELLED", "REMOVED"] } },
    applicant: { status: "ACTIVE", networkLeft: { none: { rightAccountId: actor.accountId, OR: [{ leftBlocked: true }, { rightBlocked: true }] } },
      networkRight: { none: { leftAccountId: actor.accountId, OR: [{ leftBlocked: true }, { rightBlocked: true }] } } } });
  const refPortalSelect = { id: true, status: true, version: true, expiresAt: true, createdAt: true, respondedAt: true, relationship: true, statement: true,
    application: { select: { id: true, applicantId: true, status: true, profileSnapshot: true, opportunitySnapshot: true,
      opportunity: { select: { id: true, type: true, title: true, status: true, organizationId: true, organization: { select: { name: true } } } } } } };
  function refProjection(ref) {
    const app = ref.application;
    return { id: ref.id, status: referenceStatus(ref, now()), version: ref.version, expiresAt: ref.expiresAt,
      createdAt: ref.createdAt, respondedAt: ref.respondedAt, applicantName: app.profileSnapshot?.name || "Applicant",
      scholarshipTitle: app.opportunitySnapshot?.title || app.opportunity.title, organizationName: app.opportunitySnapshot?.organization || app.opportunity.organization.name,
      canRespond: ref.status === "PENDING" && ref.expiresAt > now() && reviewOpen(app), relationship: ref.relationship, statement: ref.statement };
  }
  async function refereeVerified(db, actor) {
    if (!await db.account.findFirst({ where: { id: actor.accountId, status: "ACTIVE", emailVerifiedAt: { not: null } }, select: { id: true } }))
      throw fail(403, "Verify your email before responding to scholarship references.");
  }
  async function listReferences(actor, query) {
    const q = input.parse(input.listInput, query);
    return ownerWork(actor, async db => {
      await refereeVerified(db, actor);
      const result = await page(db, "scholarshipReference", { refereeId: actor.accountId, status: { not: "REVOKED" },
        application: referenceApplication(actor) }, q.cursor, refPortalSelect);
      return { ...result, items: result.items.map(refProjection) };
    });
  }
  async function respondReference(actor, referenceId, body) {
    const data = input.parse(input.scholarshipReferenceResponse, body);
    const refId = input.parse(input.identifier, referenceId);
    return ownerWork(actor, async db => {
      await refereeVerified(db, actor);
      const where = { id: refId, refereeId: actor.accountId, status: { not: "REVOKED" }, application: referenceApplication(actor) };
      const target = await db.scholarshipReference.findFirst({ where, select: refPortalSelect });
      if (!target) throw unavailable();
      await lockOrganization(db, target.application.opportunity.organizationId);
      await lockOpportunity(db, target.application.opportunity.id);
      const ref = await db.scholarshipReference.findFirst({ where, select: refPortalSelect });
      if (!ref) throw unavailable();
      if (ref.version !== data.expectedVersion) throw conflict();
      check(refProjection(ref).canRespond, "This reference request is no longer open.");
      check(!await db.organizationMembership.findFirst({ where: { accountId: actor.accountId, organizationId: ref.application.opportunity.organizationId }, select: { id: true } }), "A member of the reviewing organization cannot submit an independent reference.");
      await db.scholarshipReference.update({ where: { id: ref.id }, data: { status: data.response, version: { increment: 1 }, respondedAt: now(),
        ...(data.response === "SUBMITTED" ? { relationship: data.relationship, statement: data.statement } : {}) } });
      const app = await db.opportunityApplication.findUnique({ where: { id: ref.application.id }, select: { id: true, applicantId: true, version: true, opportunity: { select: { organizationId: true } } } });
      await log(db, actor, app, "SCHOLARSHIP_REFERENCE_RESPONSE", data.response === "SUBMITTED" ? "An independent scholarship reference was submitted." : "An independent scholarship reference request was declined.", { applicant: true, staff: true });
      await touch(db, app);
      return refProjection(await db.scholarshipReference.findFirst({ where, select: refPortalSelect }));
    });
  }
  return { projection, closeReviewSteps, gateSelection, createAward, onWithdraw, ownerCommand, adminCommand, listReferences, respondReference };
}

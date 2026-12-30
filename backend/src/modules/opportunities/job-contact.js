import { z } from "zod";
import { fail } from "../network/network.schema.js";
import { notify } from "../notifications/platform-notification.js";
import { parse, identifier } from "./opportunity.schema.js";

const draft = z.strictObject({
  name: z.string().trim().max(120), email: z.string().trim().max(254),
  phone: z.string().trim().max(32), preferred: z.enum(["", "BrightWay", "Email", "Phone"])
});
const shared = draft.extend({
  name: z.string().trim().min(1).max(120).regex(/^[^\p{Cc}]+$/u),
  email: z.string().trim().max(254).pipe(z.email()),
  phone: z.string().trim().max(32).refine(p => !p || (/^\+?[0-9 ()-]+$/.test(p) && /^\d{7,15}$/.test(p.replace(/\D/g,""))))
}).refine(c => c.preferred !== "Phone" || !!c.phone);

export function validateContact(value, submit, consent) {
  if (submit && consent !== true) throw fail(400, "Consent to sharing your application contact details is required.");
  if (!submit && !value) return null;
  const result = (submit ? shared : draft).safeParse(value);
  if (!result.success) throw fail(400, "Enter a full name and valid email. Include a valid number if choosing phone.");
  return result.data;
}

const message = z.strictObject({ body: z.string().trim().min(1).max(2000) });
const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("ENABLE"), contact: draft, consent: z.literal(true) }),
  z.strictObject({ action: z.literal("STOP") }),
  message.extend({ action: z.literal("SEND") })
]);
const unavailable = () => fail(404, "Application contact is unavailable.");
const eligible = app => app.opportunity.type === "JOB" && app.submittedAt && app.status !== "WITHDRAWN" &&
  !["CANCELLED","REMOVED"].includes(app.opportunity.status);
export async function allowed(db, applicant, staff) {
  if (applicant === staff) return false;
  const [leftAccountId,rightAccountId] = [applicant,staff].sort();
  const pair = await db.networkPair.findUnique({ where: { leftAccountId_rightAccountId: { leftAccountId,rightAccountId } } });
  return !pair?.leftBlocked && !pair?.rightBlocked &&
    await db.account.count({ where: { id: { in: [applicant,staff] }, status: "ACTIVE" } }) === 2;
}

// Only attach to single private application views. Never expose staff IDs.
export async function contactView(db, app, staff) {
  if (app.opportunity.type !== "JOB" || (!eligible(app) && (staff || app.status !== "DRAFT"))) return null;
  const record = await db.jobContact.findUnique({ where: { applicationId: app.id } });
  if (!record) return !staff && eligible(app) ? { legacy: true } : null;
  const { name,email,phone,preferred,consentAt,stoppedAt } = record;
  if (stoppedAt) return staff ? null : { stopped: true };
  if (staff && (!consentAt || !await allowed(db, app.applicantId, staff))) return null;
  const messages = consentAt ? await db.jobContactMessage.findMany({
    where: { applicationId: app.id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100,
    select: { id:true, employer:true, body:true, createdAt:true }
  }) : [];
  return { name,email,phone,preferred,consentAt,messages: messages.reverse() };
}

export function jobCommunication({ organizationWork, ownerWork, reviewedApplication, lockApplicationOpportunity,
  review, audit, now, publicOrganization, reviewerMembership, reviewerScope }) {
  return async function communicate(actor, applicationId, body, organizationId) {
    const id = parse(identifier, applicationId);
    const data = parse(command, body);
    const employer = organizationId !== undefined;
    async function work(db, orgId) {
      const app = employer ? await reviewedApplication(db, actor, orgId, id) : await lockApplicationOpportunity(db, actor, id);
      if (!eligible(app)) throw unavailable();
      const host = app.opportunity.organizationId;
      const where = { applicationId: id };
      const record = await db.jobContact.findUnique({ where });
      if (!employer && data.action === "STOP" && record?.consentAt && !record.stoppedAt) {
        await db.jobContact.update({ where, data: { stoppedAt: now() } });
        return { stopped: true };
      }
      if (!await db.organization.findFirst({ where: { id: host, ...publicOrganization } })) throw unavailable();
      if (!employer && data.action === "ENABLE" && !record) {
        await db.jobContact.create({ data: { ...where, ...validateContact(data.contact,true,data.consent), consentAt: now() } });
        return contactView(db, app);
      }
      if (data.action !== "SEND" || !record?.consentAt || record.stoppedAt) throw unavailable();
      let recipientId = app.applicantId;
      if (!employer) {
        const latest = await db.jobContactMessage.findFirst({ where: { ...where, employer:true }, orderBy: [{ createdAt:"desc" },{ id:"desc" }] });
        if (!latest) throw unavailable();
        recipientId = latest.senderId;
        const member = await reviewerMembership(db, { accountId:recipientId }, host);
        if (!await db.opportunityApplication.findFirst({ where: { id, ...reviewerScope(member) } })) throw unavailable();
      }
      if (!await allowed(db, actor.accountId, recipientId)) throw unavailable();
      const sent = await db.jobContactMessage.create({ data: { ...where, senderId: actor.accountId, employer, body: data.body } });
      await notify(db, { recipientId, eventKey: "job-contact:" + sent.id, kind: "JOB_CONTACT",
        title: "New message about a job application",
        href: employer ? "/applications/" + id : "/organization-workspace/" + host + "/applications?review=" + id });
      if (employer) await audit(db, actor, host, "JOB_CONTACT_SENT", id, { messageId:sent.id });
      return contactView(db, app, employer ? actor.accountId : undefined);
    }
    return employer ? organizationWork(actor,organizationId,review,work) : ownerWork(actor,work);
  };
}

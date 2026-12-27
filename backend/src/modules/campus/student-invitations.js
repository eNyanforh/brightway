import { z } from "zod";
import { assertMfaSession } from "../auth/mfa.service.js";
import { notify } from "../notifications/platform-notification.js";
import { campusId, campusParse, campusError as fail, assessEligibility, enginesEligible, CAMPUS_ENGINES } from "./campus.schema.js";

const engineInput = z.enum(CAMPUS_ENGINES);
const inviteInput = z.strictObject({ engine: engineInput, username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,30}$/) });
const choice = z.strictObject({ decision: z.enum(["ACCEPT", "DECLINE"]) });
const info = { id: true, engine: true, expiresAt: true, state: true };
const unavailable = () => fail(404, "Student invitation unavailable.");
const closed = () => fail(409, "Invitation has expired or already been handled.");

export function studentInvitations({ transaction, access, now }) {
  const manager = (db, actor, id, engine, write) => access(db, actor, id, {
    requireActive: true, scope: engine, capability: "organization.campus.academics.manage", write, lock: write,
  });

  async function recipient(db, actor, id, write) {
    campusId(id);
    if (!actor?.accountId || !actor.sessionId) throw unavailable();
    const account = await db.account.findFirst({ where: { id: actor.accountId, status: "ACTIVE", emailVerifiedAt: { not: null } } });
    if (!account || !await db.session.findFirst({ where: { id: actor.sessionId, accountId: actor.accountId, expiresAt: { gt: now() } } })) throw unavailable();
    if ((await db.mfaFactor.findUnique({ where: { accountId: actor.accountId } }))?.enabled) await assertMfaSession(db, actor.accountId, actor.sessionId, now());
    if (write) await db.organization.updateMany({ where: { id }, data: { staffVersion: { increment: 0 } } });
    const org = await db.organization.findUnique({ where: { id }, include: { request: { select: { status: true } }, locations: true, campus: true } });
    const product = await db.productAvailability.findUnique({ where: { product_countryCode: { product: "VIRTUAL_CAMPUS", countryCode: "LR" } } });
    if (org?.campus?.status !== "ACTIVE" || org.campus.configurationStatus !== "READY") throw unavailable();
    const eligibility = assessEligibility(org, product);
    if (!eligibility.eligible || !enginesEligible(org.campus, eligibility)) throw unavailable();
    return org.name;
  }

  async function record(db, actor, id, row) {
    await db.virtualCampusAudit.create({ data: { campusId: id, actorId: actor.accountId,
      action: "STUDENT_INVITE_" + row.state, data: { invitationId: row.id, engine: row.engine } } });
    return row;
  }

  return {
    async inviteStudent(actor, id, input) {
      const { engine, username } = campusParse(inviteInput, input);
      return transaction(async db => {
        await manager(db, actor, id, engine, true);
        const target = await db.account.findUnique({ where: { username }, select: { id: true, status: true } });
        if (!target || target.status !== "ACTIVE" || target.id === actor.accountId) throw unavailable();
        const createdAt = now(), expiresAt = new Date(createdAt.getTime() + 7 * 86400000);
        const key = { campusId: id, engine, recipientId: target.id };
        await db.campusStudentInvitation.updateMany({ where: { ...key, state: "PENDING", expiresAt: { lte: createdAt } }, data: { state: "EXPIRED" } });
        const row = await db.campusStudentInvitation.create({ data: { ...key, senderId: actor.accountId, createdAt, expiresAt }, select: info });
        await notify(db, { recipientId: target.id, actorAccountId: actor.accountId, eventKey: "student-invite:" + row.id,
          kind: "CAMPUS_INVITATION", title: "Review your student invitation.", href: "/learning?view=campus&campus=" + id });
        return record(db, actor, id, row);
      });
    },
    async studentInvitations(actor, id, query) {
      const { engine } = campusParse(z.strictObject({ engine: engineInput }), query);
      return transaction(async db => {
        await manager(db, actor, id, engine, false);
        const rows = await db.campusStudentInvitation.findMany({ where: { campusId: id, engine },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100, select: { ...info, recipient: { select: { username: true } } } });
        return rows.map(row => row.state === "PENDING" && row.expiresAt <= now() ? { ...row, state: "EXPIRED" } : row);
      });
    },
    async personalInvitations(actor, id) {
      return transaction(async db => {
        const rows = await db.campusStudentInvitation.findMany({ where: { campusId: campusId(id), recipientId: actor?.accountId || "", state: "PENDING", expiresAt: { gt: now() } }, select: info });
        if (!rows.length) return [];
        const institution = await recipient(db, actor, id, false);
        return rows.map(row => ({ ...row, institution }));
      });
    },
    async decideInvitation(actor, id, invitationId, input, revoke = false) {
      const state = revoke ? "CANCELLED" : campusParse(choice, input).decision === "ACCEPT" ? "ACCEPTED" : "DECLINED";
      return transaction(async db => {
        const where = { id: campusId(invitationId), campusId: campusId(id), ...(revoke ? {} : { recipientId: actor?.accountId || "" }) };
        const row = await db.campusStudentInvitation.findFirst({ where, select: info });
        if (!row) throw unavailable();
        if (revoke) await manager(db, actor, id, row.engine, true);
        else await recipient(db, actor, id, true);
        const result = await db.campusStudentInvitation.updateMany({ where: { ...where, state: "PENDING", expiresAt: { gt: now() } }, data: { state } });
        if (result.count !== 1) throw closed();
        return record(db, actor, id, { ...row, state });
      });
    },
  };
}

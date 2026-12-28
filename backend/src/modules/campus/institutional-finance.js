import { notify } from "../notifications/platform-notification.js";
import { assertMfaSession } from "../auth/mfa.service.js";
import { createHash } from "node:crypto";
import { z } from "zod";
import { CAMPUS_ENGINES, campusError as fail, campusId as identifier, campusParse, configuredEngines, assessEligibility, enginesEligible } from "./campus.schema.js";

const engine = z.enum(CAMPUS_ENGINES);
const label = z.string().trim().min(1).max(120).regex(/^[^\u0000-\u001f\u007f]+$/);
const amount = z.string().regex(/^[1-9]\d{0,13}$/);
const key = { requestKey: z.uuid(), engine };
const target = { ...key, parentId: z.uuid() };
const line = z.strictObject({ kind: z.enum(["TUITION", "REGISTRATION", "OTHER"]), label, cents: amount });
const command = z.discriminatedUnion("action", [
  z.strictObject({ ...key, action: z.literal("SCHEDULE"), year: label.optional(), term: label.optional(), periodId: z.uuid().optional(), programId: z.uuid().optional(),
    effective: z.iso.date(), until: z.iso.date(), currency: z.enum(["USD", "LRD"]), lines: z.array(line).min(1).max(30) }),
  z.strictObject({ ...target, action: z.literal("ISSUE"), username: label, due: z.iso.date() }),
  z.strictObject({ ...target, action: z.literal("PAYMENT"), cents: amount, reference: label.toUpperCase() }),
  z.strictObject({ ...target, action: z.literal("CREDIT"), cents: amount, reason: label }),
  z.strictObject({ ...target, action: z.enum(["REVERSE", "CANCEL"]), reason: label }),
]);
const consent = z.discriminatedUnion("action", [
  z.strictObject({ ...key, action: z.literal("GRANT"), linkId: z.uuid(), expires: z.iso.datetime() }),
  z.strictObject({ ...target, action: z.literal("REVOKE") }),
]);
const personal = z.strictObject({ engine, linkId: z.uuid().optional() });
const denied = () => fail(403, "Financial records unavailable.");
const invalid = message => { throw fail(409, message); };
const active = { status: "ACTIVE" };
const enrolled = { status: { in: ["ACTIVE", "COMPLETED"] } };
const history = { include: { children: { include: { children: true }, orderBy: { createdAt: "asc" } } } };

// Names are copied when issued. Scope every catalog lookup to the campus
// even for administrators with memberships in multiple institutions.
async function feeCatalog(db, campusId, engine) {
  const programs = { GRADE_SCHOOL: db.gradeSchoolClass, TVET: db.tvetProgram, HIGHER_EDUCATION: db.degreeProgram };
  const periods = { GRADE_SCHOOL: db.gradeSchoolPeriod, TVET: db.tvetIntake, HIGHER_EDUCATION: db.degreeTerm };
  const select = engine === "TVET" ? { programId: true, startsOn: true } : { year: { select: { name: true } } };
  const options = await periods[engine].findMany({ where: { campusId }, select: { id: true, name: true, ...select }, orderBy: { name: "asc" } });
  return {
    periods: options.map(p => ({ id: p.id, term: p.name, year: p.year?.name ?? String(p.startsOn.getUTCFullYear()), programId: p.programId })),
    programs: await programs[engine].findMany({ where: { campusId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  };
}

async function learner(db, campusId, engine, account, programId, periodId) {
  const where = { campusId, ...active, account: { ...account, ...active } };
  let row;
  if (engine === "GRADE_SCHOOL") row = await db.gradeSchoolStudent.findFirst({
    where: { ...where, registrations: { some: { ...active, periodId, ...(programId && { section: { classId: programId } }) } } } });
  if (engine === "TVET") row = await db.tvetLearner.findFirst({
    where: { ...where, enrolments: { some: { ...enrolled, intakeId: periodId, programId } } } });
  if (engine === "HIGHER_EDUCATION") row = await db.degreeStudent.findFirst({
    where: { ...where, ...(periodId && { registrations: { some: { termId: periodId } } }), ...(programId && { curriculum: { programId } }) } });
  if (!row) throw denied();
  return row;
}

async function links(db, campusId, engine, { id, studentId, sponsorId }) {
  const where = { campusId, id, status: "CONFIRMED", relationship: { equals: "SPONSOR", mode: "insensitive" } };
  if (engine === "HIGHER_EDUCATION") return [];
  const school = engine === "GRADE_SCHOOL";
  const person = { select: { id: true, username: true } };
  const rows = school ? await db.gradeSchoolGuardian.findMany({
    where: { ...where, studentId, guardianId: sponsorId, guardian: active }, include: { guardian: person, student: true } })
    : await db.tvetSupporter.findMany({
      where: { ...where, learnerId: studentId, supporterId: sponsorId }, include: { learner: true } });
  if (!school) {
    const accounts = await db.account.findMany({ where: { ...active, id: { in: rows.map(r => r.supporterId) } }, ...person });
    for (const row of rows) row.supporter = accounts.find(a => a.id === row.supporterId);
  }
  return rows.filter(r => r.guardian || r.supporter).map(r => ({ id: r.id, version: r.version, learnerId: (r.student ?? r.learner).accountId,
    sponsor: r.guardian ?? r.supporter }));
}

function statement(row, management = false) {
  let balance = row.cents, cancelled = false;
  const entries = row.children.map(e => {
    const reversal = e.children[0];
    if (e.action === "CANCEL") cancelled = true;
    else if (!reversal) balance -= e.cents;
    return { id: e.id, action: e.action, date: e.createdAt, cents: e.cents?.toString(),
      reversedAt: reversal?.createdAt, ...(management && { actorId: e.actorId, reference: e.reference, reason: e.details.reason,
        reversal: reversal && { id: reversal.id, actorId: reversal.actorId, reason: reversal.details.reason } }) };
  });
  return { id: row.id, issued: row.createdAt, ...row.details, currency: row.currency, cents: String(row.cents),
    outstanding: cancelled ? "0" : String(balance), entries,
    status: cancelled ? "CANCELLED" : !balance ? "SETTLED" : balance === row.cents ? "OPEN" : "PARTIAL",
    ...(management && { actorId: row.actorId, username: row.learner.username }) };
}

async function invoices(db, where, management = false) {
  const rows = await db.institutionalEntry.findMany({ where: { ...where, action: "ISSUE" },
    include: { ...history.include, ...(management && { learner: { select: { username: true } } }) }, orderBy: { createdAt: "desc" } });
  return rows.map(row => statement(row, management));
}

async function append(db, actor, campusId, input, now, prepare) {
  const actorId = actor.accountId;
  const { action, engine, requestKey } = input;
  const fingerprint = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const previous = await db.institutionalEntry.findFirst({ where: { campusId, actorId, requestKey } });
  if (previous && previous.fingerprint !== fingerprint) invalid("Request key already used for a different operation.");
  if (previous) return { id: previous.id };
  const data = await prepare();
  const { id } = await db.institutionalEntry.create({ data: { ...data, actorId, engine, action, campusId,
    fingerprint, requestKey, createdAt: now() } });
  await db.virtualCampusAudit.create({ data: { actorId, campusId, action: "FINANCE_" + action, data: { entryId: id } } });
  if (data.learnerId && !data.sponsorId) {
    await notify(db, { recipientId: data.learnerId, eventKey: "institutional:" + id, kind: "CAMPUS",
      title: "Your institutional statement has been updated.", href: "/learning?view=campus" });
  }
  return { id };
}

async function prepareChange(db, campusId, input, now) {
  const { engine, action, parentId, reason } = input;
  const scope = { campusId, engine };
  const today = now().toISOString().slice(0, 10);
  if (action === "SCHEDULE") {
    const { periodId, effective, until, currency, lines } = input;
    if (until < effective) invalid("Check fee dates.");
    const catalog = await feeCatalog(db, campusId, engine);
    const period = catalog.periods.find(p => p.id === periodId);
    if (periodId && !period) throw denied();
    const year = period?.year ?? input.year, term = period?.term ?? input.term;
    if (!year || !term) throw fail(400, "Select an academic period or supply the year and term.");
    const programId = input.programId ?? period?.programId;
    const program = catalog.programs.find(p => p.id === programId);
    if (programId && (!program || (period?.programId && programId !== period.programId))) throw denied();
    return { currency, cents: lines.reduce((sum, l) => sum + BigInt(l.cents), 0n),
      details: { year, term, effective, until, lines, ...(periodId && { periodId }), ...(program && { programId, programName: program.name }) } };
  }
  const get = (id, action) => db.institutionalEntry.findFirst({ where: { ...scope, id, action }, ...history });
  if (action === "ISSUE") {
    const fee = await get(parentId, "SCHEDULE");
    if (!fee) throw denied();
    const { effective, until, programId } = fee.details;
    if (today < effective || today > until || input.due < today) invalid("Check fee validity and due date.");
    const student = await learner(db, campusId, engine, { username: input.username }, programId, fee.details.periodId);
    if (fee.children.some(i => i.learnerId === student.accountId && !i.children.some(e => e.action === "CANCEL")))
      invalid("This schedule has already been invoiced for this learner.");
    return { parentId, learnerId: student.accountId, currency: fee.currency, cents: fee.cents,
      details: { ...fee.details, due: input.due } };
  }
  const payment = action === "REVERSE" && await get(parentId, "PAYMENT");
  if (action === "REVERSE" && !payment) throw denied();
  const invoice = await get(payment ? payment.parentId : parentId, "ISSUE");
  if (!invoice) throw denied();
  const { outstanding, status } = statement(invoice);
  if (status === "CANCELLED") invalid("Invoice cancelled.");
  const base = { parentId, learnerId: invoice.learnerId, details: reason ? { reason } : {} };
  if (action === "CANCEL") {
    if (invoice.children.some(e => e.action === "PAYMENT" && !e.children.length)) invalid("Reverse recorded payments first.");
    return base;
  }
  const currency = invoice.currency;
  if (payment) {
    if (payment.children.length) invalid("Payment already reversed.");
    return { ...base, currency, cents: payment.cents };
  }
  const cents = BigInt(input.cents);
  if (cents > BigInt(outstanding)) invalid("Amount exceeds outstanding balance.");
  return { ...base, currency, cents, reference: input.reference };
}

async function personalAccess(db, actor, campusId, engine, now, write = false) {
  identifier(campusId);
  const { accountId, sessionId } = actor;
  if (!accountId || !sessionId) throw denied();
  if (write) {
    await db.account.updateMany({ where: { id: accountId, ...active }, data: { identityRevision: { increment: 0 } } });
    await db.organization.updateMany({ where: { id: campusId, ...active }, data: { staffVersion: { increment: 0 } } });
  }
  const session = await db.session.findFirst({ where: { id: sessionId, accountId, expiresAt: { gt: now() } } });
  const account = await db.account.findFirst({ where: { id: accountId, ...active, emailVerifiedAt: { not: null } } });
  if (!session || !account) throw denied();
  if ((await db.mfaFactor.findUnique({ where: { accountId } }))?.enabled) await assertMfaSession(db, accountId, sessionId, now());
  const org = await db.organization.findFirst({ where: { id: campusId, ...active, request: { status: "APPROVED" } },
    include: { locations: true, request: true, campus: true } });
  const product = await db.productAvailability.findUnique({ where: { product_countryCode: { product: "VIRTUAL_CAMPUS", countryCode: "LR" } } });
  if (org?.campus?.status !== "ACTIVE" || org.campus.configurationStatus !== "READY" || !configuredEngines(org.campus).includes(engine)) throw denied();
  const eligibility = assessEligibility(org, product);
  if (!eligibility.eligible || !enginesEligible(org.campus, eligibility)) throw denied();
}

async function resolve(db, actor, campusId, { engine, linkId }, now) {
  await personalAccess(db, actor, campusId, engine, now);
  const link = linkId && (await links(db, campusId, engine, { id: linkId, sponsorId: actor.accountId }))[0];
  if (linkId && !link) throw denied();
  const learnerId = link ? link.learnerId : actor.accountId;
  const student = await learner(db, campusId, engine, { id: learnerId });
  const grants = await db.institutionalEntry.findMany({ where: { campusId, engine, learnerId, action: "GRANT",
    sponsorId: link?.sponsor.id, children: { none: {} } } });
  if (link) {
    const grant = grants.find(g => g.details.linkId === linkId && g.details.version === link.version && new Date(g.details.expires) > now());
    if (!grant) throw denied();
    return { learnerId, expires: grant.details.expires, grantId: grant.id };
  }
  const candidates = await links(db, campusId, engine, { studentId: student.id });
  return { learnerId, sponsors: candidates.map(l => {
    const grant = grants.find(g => g.details.linkId === l.id && g.details.version === l.version && new Date(g.details.expires) > now());
    return { linkId: l.id, username: l.sponsor.username, grantId: grant?.id, expires: grant?.details.expires };
  }) };
}

export function institutionalFinance({ transaction, access, now }) {
  async function manage(db, actor, campusId, engine, write = false) {
    const ctx = await access(db, actor, campusId, { capability: "organization.campus.billing.manage", requireActive: true, write, lock: write });
    if (!write) await assertMfaSession(db, actor.accountId, actor.sessionId, now());
    if (!configuredEngines(ctx.organization.campus).includes(engine)) throw denied();
  }
  return {
    async financeOverview(actor, campusId, query) {
      const { engine: selected } = campusParse(z.strictObject({ engine }), query);
      return transaction(async db => {
        await manage(db, actor, campusId, selected);
        const scope = { campusId, engine: selected };
        const fees = await db.institutionalEntry.findMany({ where: { ...scope, action: "SCHEDULE" }, orderBy: { createdAt: "desc" } });
        const rows = await invoices(db, scope, true);
        const catalog = await feeCatalog(db, campusId, selected);
        await manage(db, actor, campusId, selected);
        return { ...catalog, invoices: rows, schedules: fees.map(f => ({ id: f.id, actorId: f.actorId, ...f.details, currency: f.currency, cents: String(f.cents) })) };
      });
    },
    async financeChange(actor, campusId, body) {
      const input = campusParse(command, body);
      return transaction(async db => {
        await manage(db, actor, campusId, input.engine, true);
        return append(db, actor, campusId, input, now, () => prepareChange(db, campusId, input, now));
      });
    },
    async financeAccess(actor, campusId, query) {
      const input = campusParse(personal, query);
      return transaction(async db => {
        const { grantId, expires } = await resolve(db, actor, campusId, input, now);
        return { grantId, expires };
      });
    },
    async personalFinance(actor, campusId, query) {
      const input = campusParse(personal, query);
      return transaction(async db => {
        const before = await resolve(db, actor, campusId, input, now);
        const rows = await invoices(db, { campusId, engine: input.engine, learnerId: before.learnerId });
        const after = await resolve(db, actor, campusId, input, now);
        if (before.grantId !== after.grantId || before.learnerId !== after.learnerId) throw denied();
        return { invoices: rows, sponsors: after.sponsors, expires: after.expires, grantId: after.grantId };
      });
    },
    async financeConsent(actor, campusId, body) {
      const input = campusParse(consent, body);
      const { engine, linkId, expires, parentId } = input;
      const learnerId = actor.accountId;
      return transaction(async db => {
        await personalAccess(db, actor, campusId, engine, now, true);
        return append(db, actor, campusId, input, now, async () => {
          if (parentId) {
            const grant = await db.institutionalEntry.findFirst({ where: { campusId, engine, learnerId, id: parentId, action: "GRANT", children: { none: {} } } });
            if (!grant) throw denied();
            return { parentId, learnerId, sponsorId: grant.sponsorId, details: {} };
          }
          const student = await learner(db, campusId, engine, { id: learnerId });
          const [link] = await links(db, campusId, engine, { id: linkId, studentId: student.id });
          if (!link || link.sponsor.id === learnerId || new Date(expires) <= now()) throw denied();
          const current = await resolve(db, actor, campusId, { engine }, now);
          if (current.sponsors.some(s => s.linkId === linkId && s.grantId)) invalid("Revoke the existing permission first.");
          return { learnerId, sponsorId: link.sponsor.id, details: { linkId, version: link.version, expires } };
        });
      });
    },
  };
}

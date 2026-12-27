import { activeRoles, allocatedStages, jobLabels, jobMoves, jobStatus, noteRoles } from "../../../../shared/job-pipeline.mjs";
import { fail } from "../network/network.schema.js";
import { notify } from "../notifications/platform-notification.js";
import * as input from "./opportunity.schema.js";

const admin = member => member.role === "PRIMARY_ADMIN";
const open = job => !["CANCELLED", "REMOVED"].includes(job.status);
const capacity = job => job.jobCapacity ?? (Number.isInteger(job.details?.vacancies) && job.details.vacancies > 0 ? job.details.vacancies : null);
const conflict = () => fail(409, "This record changed. Refresh before continuing.");
const denied = () => fail(403, "You do not have permission for this recruitment action.");
const unavailable = () => fail(404, "This vacancy is unavailable.");
const orgLink = id => "/organization-workspace/" + id + "/applications";
const person = { select: { username: true, person: { select: { firstName: true, lastName: true } } } };
const display = m => [m.account.person.firstName, m.account.person.lastName].filter(Boolean).join(" ") || m.account.username;
const assigned = member => ({ some: { membershipId: member.id, role: { in: activeRoles } } });
export const vacancyScope = member => ({
  type: "JOB", applications: { none: { applicantId: member.accountId, submittedAt: { not: null } } },
  ...(!admin(member) ? { jobTeam: assigned(member) } : {}),
});

export function recruitment({ now, organizationWork, reviewerMembership, eligibleReviewer, review, lockOpportunity,
  audit, reviewedApplication, reviewProjection, page }) {
  const access = (actor, org, fn) => organizationWork(actor, org, review, async (db, orgId) =>
    fn(db, orgId, await reviewerMembership(db, actor, orgId)));
  async function vacancy(db, orgId, member, id) {
    const job = await db.opportunity.findFirst({ where: { id, organizationId: orgId, publishedAt: { not: null }, ...vacancyScope(member) },
      select: { id: true, status: true, title: true, teamVersion: true, details: true, jobCapacity: true } });
    if (!job) throw unavailable();
    return job;
  }
  async function roleFor(db, member, opportunityId) {
    if (admin(member)) return member.role;
    const assignment = await db.jobAssignment.findUnique({ where: { opportunityId_membershipId: { opportunityId, membershipId: member.id } } });
    if (!activeRoles.includes(assignment?.role)) throw denied();
    return assignment.role;
  }
  async function board(db, orgId, member, job) {
    const grouped = await db.opportunityApplication.groupBy({ by: ["jobStage"], where: { opportunityId: job.id, submittedAt: { not: null } }, _count: { _all: true } });
    const counts = Object.fromEntries(grouped.map(g => [g.jobStage, g._count._all]));
    const used = allocatedStages.reduce((total, stage) => total + (counts[stage] || 0), 0);
    const roster = await db.organizationMembership.findMany({ where: {
      ...eligibleReviewer, organizationId: orgId, role: "STAFF",
      ...(!admin(member) ? { jobAssignments: { some: { opportunityId: job.id } } } : {}),
    }, select: { id: true, account: person, jobAssignments: { where: { opportunityId: job.id }, select: { role: true } } },
    orderBy: { id: "asc" } });
    return { id: job.id, title: job.title, version: job.teamVersion, canManage: admin(member) && open(job),
      capacity: capacity(job), used, counts, team: roster.map(m => ({ id: m.id, name: display(m),
        username: m.account.username, role: m.jobAssignments[0]?.role || "" })) };
  }
  async function project(db, member, app) {
    const role = await roleFor(db, member, app.opportunityId);
    const writable = open(app.opportunity);
    const managed = await db.jobCase.findUnique({where:{applicationId:app.id},select:{applicationId:true}});
    const notes = noteRoles.includes(role) ? await db.jobNote.findMany({ where: { applicationId: app.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true, authorName: true, body: true, createdAt: true } }) : [];
    return { role, notes, canNote: writable && noteRoles.includes(role) && !["WITHDRAWN", "REJECTED"].includes(app.jobStage),
      moves: writable && !managed ? jobMoves(app.jobStage, role) : [] };
  }
  async function submission(db, actor, orgId, app) {
    const removed = await db.jobAssignment.deleteMany({ where: { opportunityId: app.opportunityId, membership: { accountId: actor.accountId } } });
    if (removed.count) {
      await db.opportunity.update({ where: { id: app.opportunityId }, data: { teamVersion: { increment: 1 } } });
      await audit(db, actor, orgId, "JOB_CONFLICT_REVOKED", app.opportunityId);
    }
    await audit(db, actor, orgId, "JOB_RECEIVED", app.id, { opportunityId: app.opportunityId });
    await notify(db, { recipientId: actor.accountId, eventKey: "job-receipt:" + app.id, kind: "JOB_RECEIVED",
      title: "Your job application was received.", href: "/applications/" + app.id });
    await attention(db, actor, orgId, app, "A new job application is ready for review.", activeRoles);
  }
  async function attention(db, actor, orgId, app, title, roles = ["HIRING_MANAGER", "RECRUITER"]) {
    const team = await db.organizationMembership.findMany({ where: { ...eligibleReviewer, organizationId: orgId,
      AND: [{ OR: [{ role: "PRIMARY_ADMIN" }, { jobAssignments: { some: { opportunityId: app.opportunityId,
        role: { in: roles } } } }] }] },
      select: { accountId: true } });
    for (const m of team) if (m.accountId !== actor.accountId) await notify(db, {
      recipientId: m.accountId, eventKey: "job-review:" + app.id + ":" + app.version, kind: "JOB_REVIEW",
      title: title + " " + (app.opportunitySnapshot?.title || app.opportunity?.title || "").slice(0, 110), href: orgLink(orgId) + "?review=" + app.id });
  }
  return { project, submission, attention, methods: {
    vacancies(actor, org, query) {
      const q = input.parse(input.listInput, query);
      return access(actor, org, (db, orgId, member) => page(db, "opportunity",
        { organizationId: orgId, publishedAt: { not: null }, ...vacancyScope(member) }, q.cursor,
        { id: true, title: true, status: true, createdAt: true }));
    },
    recruitmentBoard(actor, org, id) {
      return access(actor, org, async (db, orgId, member) =>
        board(db, orgId, member, await vacancy(db, orgId, member, input.parse(input.identifier, id))));
    },
    saveJobTeam(actor, org, id, body) {
      const data = input.parse(input.teamChange, body);
      return access(actor, org, async (db, orgId, member) => {
        if (!admin(member)) throw denied();
        await lockOpportunity(db, input.parse(input.identifier, id));
        const job = await vacancy(db, orgId, member, id);
        if (!open(job) || data.expectedVersion !== job.teamVersion) throw conflict();
        if (data.capacity !== undefined && capacity(job) !== null) throw fail(409, "Published vacancy capacity is fixed.");
        if (data.capacity !== undefined && data.capacity < await db.opportunityApplication.count({
          where: { opportunityId: id, jobStage: { in: allocatedStages } } })) throw fail(409, "Capacity cannot be below existing selections.");
        const ids = data.assignments.map(a => a.membershipId);
        const employees = await db.organizationMembership.findMany({ where: { ...eligibleReviewer, organizationId: orgId, role: "STAFF",
          id: { in: ids } }, select: { id: true, accountId: true } });
        if (employees.length !== ids.length || await db.opportunityApplication.count({ where: { opportunityId: id,
          applicantId: { in: employees.map(m => m.accountId) }, submittedAt: { not: null } } }))
          throw fail(400, "Choose distinct eligible staff who have not applied for this vacancy.");
        const old = await db.jobAssignment.findMany({ where: { opportunityId: id } });
        const changed = data.assignments.filter(a => !old.some(o => a.membershipId === o.membershipId && a.role === o.role));
        if (!changed.length && old.length === ids.length && data.capacity === undefined) return board(db, orgId, member, job);
        await db.jobAssignment.deleteMany({ where: { opportunityId: id } });
        if (ids.length) await db.jobAssignment.createMany({ data: data.assignments.map(a => ({ ...a, opportunityId: id })) });
        await db.opportunity.update({ where: { id }, data: { teamVersion: { increment: 1 }, ...(data.capacity ? { jobCapacity: data.capacity } : {}) } });
        await audit(db, actor, orgId, "JOB_TEAM_UPDATED", id, { before: old, after: data.assignments, capacity: data.capacity ?? capacity(job) });
        for (const a of changed) await notify(db, { recipientId: employees.find(m => m.id === a.membershipId).accountId,
          eventKey: "job-team:" + id + ":" + job.teamVersion, kind: "JOB_TEAM_ASSIGNED", actorAccountId: actor.accountId,
          title: "Assigned as " + a.role.toLowerCase().replaceAll("_", " ") + " for " + job.title.slice(0, 130),
          href: orgLink(orgId) + (activeRoles.includes(a.role) ? "?vacancy=" + job.id : "?hiringJob=" + job.id) });
        return board(db, orgId, member, await vacancy(db, orgId, member, id));
      });
    },
    jobAction(actor, org, id, body) {
      const data = input.parse(input.jobAction, body);
      return access(actor, org, async (db, orgId, member) => {
        const app = await reviewedApplication(db, actor, orgId, input.parse(input.identifier, id));
        await lockOpportunity(db, app.opportunityId);
        const job = await vacancy(db, orgId, member, app.opportunityId);
        if (app.version !== data.expectedVersion || !open(job)) throw conflict();
        const permissions = await project(db, member, app);
        const update = { version: { increment: 1 } };
        if (data.action === "NOTE") {
          if (!permissions.canNote) throw denied();
          if (!data.body) throw fail(400, "Enter a private note.");
          const author = await db.organizationMembership.findUnique({ where: { id: member.id }, select: { account: person } });
          const note = await db.jobNote.create({ data: { applicationId: id, authorId: actor.accountId, authorName: display(author), body: data.body } });
          await audit(db, actor, orgId, "JOB_NOTE_ADDED", id, { noteId: note.id });
        } else {
          if (!permissions.moves.includes(data.stage)) throw fail(409, "This stage is unavailable for your role or the current application.");
          if (!data.message) throw fail(400, "Enter a message for the applicant.");
          if (data.stage === "FINAL_SELECTION") {
            if (!capacity(job)) throw fail(409, "The primary administrator must set a vacancy count first.");
            const used = await db.opportunityApplication.count({ where: { opportunityId: job.id, jobStage: { in: allocatedStages } } });
            if (used >= capacity(job)) throw fail(409, "All vacancy places are allocated.");
          }
          Object.assign(update, { jobStage: data.stage, status: jobStatus[data.stage], feedback: data.message });
          const decidedAt = now();
          await db.opportunityApplicationEvent.create({ data: { createdAt: decidedAt, applicationId: id, actorId: actor.accountId, fromStatus: app.status,
            toStatus: update.status, jobStage: data.stage, feedback: data.message, dismissedAt: decidedAt } });
          await audit(db, actor, orgId, "JOB_STAGE_CHANGED", id, { from: app.jobStage, to: data.stage, version: app.version + 1 });
          if (["SCREENING", "SHORTLISTED", "ON_HOLD"].includes(data.stage))
            await attention(db, actor, orgId, { ...app, version: app.version + 1 }, "Review needed · " + jobLabels[data.stage] + ".");
          await notify(db, { recipientId: app.applicantId, eventKey: "job-stage:" + id + ":" + app.version,
            title: "Job application update · " + jobLabels[data.stage], kind: "JOB_STAGE", href: "/applications/" + id });
        }
        await db.opportunityApplication.update({ where: { id }, data: update });
        return reviewProjection(db, actor, orgId, await reviewedApplication(db, actor, orgId, id));
      });
    },
  } };
}

import { hiringPage } from "./hiring-query.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { actions, available, terms, average, score } from "../../../../shared/hiring.mjs";
import { allocatedStages, jobStatus, managers } from "../../../../shared/job-pipeline.mjs";
import { scholarshipDeadlineToIso as wallTime } from "../../../../shared/opportunity-timezone.mjs";
import { notify } from "../notifications/platform-notification.js";
import { fail } from "../network/network.schema.js";
import { letter, calendar } from "./hiring-documents.js";
import { parse } from "./opportunity.schema.js";

const text = z.string().trim().min(1).max(600);
const message = z.string().trim().max(800).default("");
const request = z.strictObject({
  expectedVersion: z.number().int().positive(),
  key: z.uuid(),
  action: z.enum(Object.keys(actions).filter((a) => a !== "EXPIRE")),
  message,
  params: z.record(z.string(), z.unknown()).default({}),
});
const interview = z.strictObject({
  local: text,
  zone: text,
  minutes: z.number().int().min(5).max(480),
  mode: z.enum(["Video", "Phone", "In person"]),
  location: text,
  instructions: message,
  panel: z.array(z.uuid()).min(1).max(12),
  rubric: z
    .array(z.strictObject({ label: text, weight: z.number().int().positive().max(100) }))
    .min(1)
    .max(15),
  reminder: z.number().int().min(0).max(10080),
});
const offer = z.strictObject({
  template: z.string().trim().max(80).optional(),
  independent: z.boolean(),
  fields: z.strictObject(
    Object.fromEntries(Object.keys(terms).map((k) => [k, k === "additional" ? message : text])),
  ),
});
const disallow = () => fail(403, "This hiring action is unavailable.");
const stale = () => fail(409, "The application changed. Refresh before continuing.");
const active = ["Invited", "Confirmed", "Requested"];
const panelRoles = ["INTERVIEWER", "HIRING_MANAGER", "RECRUITER"];
const team = {
  include: {
    membership: { include: { account: { select: { username: true, status: true, emailVerifiedAt: true } } } },
  },
};
const select = {
  id: true,
  opportunityId: true,
  applicantId: true,
  jobStage: true,
  status: true,
  submittedAt: true,
  version: true,
  profileSnapshot: true,
  opportunitySnapshot: true,
  events: { select: { createdAt: true, jobStage: true }, orderBy: { createdAt: "asc" } },
  hiringCase: true,
  opportunity: {
    select: {
      id: true,
      title: true,
      details: true,
      status: true,
      jobCapacity: true,
      organizationId: true,
      type: true,
      jobTeam: team,
      organization: { select: { name: true, status: true } },
    },
  },
};
function roster(job) {
  return job.jobTeam
    .filter(
      ({ membership: m }) =>
        m.enabled &&
        m.permissions.includes("organization.applications.review") &&
        m.account.status === "ACTIVE" &&
        m.account.emailVerifiedAt,
    )
    .map(({ role, membership: m }) => ({ role, id: m.accountId, name: m.account.username }));
}
function staffRole(job, m) {
  return m.role === "PRIMARY_ADMIN" ? m.role : roster(job).find((p) => p.id === m.accountId)?.role;
}
const current = (app) => app.hiringCase?.data || { rounds: [] };
function pastDeadline(status, expires, time) {
  return status === "Issued" && Date.parse(expires) <= +time;
}

export function issuedPastDeadline(offer, time) {
  return pastDeadline(offer?.status, offer?.fields?.expires, time);
}

// Only read public outcomes for the authenticated applicant's already scoped page.
// Do not load private case JSON, assessment data or compensation into the response.
export async function applicantOfferOutcomes(db, rows, time) {
  const ids = rows.filter(row => ["OFFER_ISSUED", "OFFER_DECLINED"].includes(row.jobStage)).map(row => row.id);
  if (!ids.length) return;
  const outcomes = await db.$queryRaw`
    SELECT "applicationId", data#>>'{offer,status}' AS status, data#>>'{offer,fields,expires}' AS expires
    FROM "JobCase" WHERE "applicationId" = ANY(${ids}::text[])`;
  const byId = new Map(outcomes.map(o => [o.applicationId, o]));
  for (const row of rows) {
    const o = byId.get(row.id);
    if (!o) continue;
    if (["Expired", "Withdrawn", "Declined"].includes(o.status)) row.offerOutcome = o.status;
    else if (pastDeadline(o.status, o.expires, time)) row.offerOutcome = "Expired";
  }
}

// A read must respect the deadline even between sweeps. Only the worker writes
// expiry history and releases capacity. Commands still check authorization first.
function readCase(app, role, me, time, filled) {
  const view = project(app, role, me, filled);
  if (issuedPastDeadline(view.offer, time)) {
    view.offer.status = "Expired";
    view.choices = [];
  }
  return view;
}

function project(app, role, me, filled = false) {
  const c = current(app),
    job = app.opportunity;
  const manager = managers.includes(role),
    candidate = role === "APPLICANT",
    scheduler = manager || role === "RECRUITER";
  const rounds = c.rounds
    .filter((r) => candidate || scheduler || (role === "INTERVIEWER" && r.panel.includes(me)))
    .map((r) => {
      const { panel, reviews, rubric, ...publicInfo } = r;
      if (
        (["WITHDRAWN", "REJECTED"].includes(app.jobStage) || ["CANCELLED", "REMOVED"].includes(job.status)) &&
        active.includes(r.status)
      )
        publicInfo.status = "Cancelled";
      if (!active.includes(publicInfo.status) && r.mode === "Video") publicInfo.location = "";
      if (candidate) return publicInfo;
      return {
        ...publicInfo,
        panel,
        rubric,
        reviews: Object.fromEntries(
          Object.entries(reviews).filter(([id, a]) => id === me || (manager && a.final)),
        ),
      };
    });
  const o = c.offer,
    canOffer = manager || (role === "OFFER_APPROVER" && ["Pending", "Approved"].includes(o?.status));
  const visible =
    canOffer ||
    (candidate &&
      o?.document &&
      ["Issued", "Accepted", "Declined", "Expired", "Withdrawn"].includes(o?.status));
  return {
    id: app.id,
    version: app.version,
    stage: app.jobStage,
    title: job.title,
    jobId: job.id,
    name: app.profileSnapshot?.name,
    submitted: app.submittedAt,
    role,
    me,
    rounds,
    hire: c.hire,
    reserve: c.reserve,
    letters: manager || candidate ? c.letters : undefined,
    panel: scheduler ? roster(job).filter((p) => panelRoles.includes(p.role)) : undefined,
    average: manager ? average(c.rounds) : undefined,
    offer:
      visible && o
        ? {
            fields: o.fields,
            status: o.status,
            revision: o.revision,
            question: o.question,
            document: o.document,
            independent: canOffer ? o.independent : undefined,
            reason: canOffer ? o.reason : undefined,
          }
        : undefined,
    choices: ["REMOVED", "CANCELLED"].includes(job.status)
      ? []
      : available(app.jobStage, role, c, me, filled && job.status === "PUBLISHED"),
  };
}
async function alert(db, app, ids, title, key) {
  for (const recipientId of new Set(ids))
    await notify(db, {
      recipientId,
      eventKey: "hire:" + key,
      kind: "JOB_HIRING",
      title,
      href:
        recipientId === app.applicantId
          ? "/applications/" + app.id
          : "/organization-workspace/" + app.opportunity.organizationId + "/applications?hiring=" + app.id,
    });
}
async function admins(db, app) {
  const members = await db.organizationMembership.findMany({
    where: { organizationId: app.opportunity.organizationId, enabled: true, role: "PRIMARY_ADMIN" },
  });
  return members.map((m) => m.accountId);
}
function schedule(c) {
  const r = c.rounds.at(-1),
    o = c.offer;
  if (o?.status === "Issued") return new Date(Date.parse(o.fields.expires) - (o.reminded ? 0 : 86400000));
  if (active.includes(r?.status) && r.reminder && !r.reminded)
    return new Date(Date.parse(r.starts) - 60000 * r.reminder);
  if (r?.status === "Completed" && !r.nudged && r.panel.some((id) => !r.reviews[id]?.final))
    return new Date(Date.parse(r.ends) + 86400000);
  return null;
}
async function store(db, app, c, change, now) {
  const { action, actor, key, payload, stage, pdf, publicText } = change;
  const version = app.version + 1,
    r = c.rounds.at(-1);
  const slot = active.includes(r?.status);
  const values = {
    data: c,
    due: ["REJECTED", "OFFER_DECLINED", "HIRED"].includes(stage) ? null : schedule(c),
    starts: slot ? new Date(r.starts) : null,
    ends: slot ? new Date(r.ends) : null,
    participants: slot ? [app.applicantId, ...r.panel] : [],
  };
  await db.jobCase.upsert({
    where: { applicationId: app.id },
    create: { applicationId: app.id, ...values },
    update: values,
  });
  const status = jobStatus[stage];
  await db.opportunityApplication.update({
    where: { id: app.id },
    data: { version, status, jobStage: stage },
  });
  await db.hiringRecord.create({
    data: { id: key, applicationId: app.id, actor, version, action, payload, pdf, createdAt: now },
  });
  if (publicText) {
    if (actor !== "system")
      await db.opportunityApplicationEvent.create({
        data: {
          applicationId: app.id,
          actorId: actor,
          jobStage: stage,
          fromStatus: app.status,
          toStatus: status,
          feedback: publicText,
          createdAt: now,
          dismissedAt: now,
        },
      });
    await alert(db, app, [app.applicantId], publicText.slice(0, 190), key);
  }
  return { version, stage };
}
export function hiring({
  organizationWork,
  ownerWork,
  reviewerMembership,
  lockOrganization,
  lockOpportunity,
  audit,
  now,
}) {
  async function access(actor, org, fn) {
    if (!org) return ownerWork(actor, (db) => fn(db, null));
    return organizationWork(actor, org, "organization.applications.review", async (db) =>
      fn(db, await reviewerMembership(db, actor, org)),
    );
  }
  async function context(db, m, actor, id, org) {
    const found = await db.opportunityApplication.findFirst({
      where: {
        id,
        jobStage: { not: null },
        submittedAt: { not: null },
        ...(org ? { opportunity: { organizationId: org } } : { applicantId: actor.accountId }),
      },
      select: { opportunityId: true, opportunity: { select: { organizationId: true } } },
    });
    if (!found) throw disallow();
    if (!org) await lockOrganization(db, found.opportunity.organizationId);
    await lockOpportunity(db, found.opportunityId);
    const app = await db.opportunityApplication.findUniqueOrThrow({ where: { id }, select });
    const job = app.opportunity;
    if (job.type !== "JOB" || job.organization.status !== "ACTIVE") throw disallow();
    if (
      m &&
      (await db.opportunityApplication.count({
        where: { opportunityId: job.id, applicantId: actor.accountId, submittedAt: { not: null } },
      }))
    )
      throw disallow();
    const role = m ? staffRole(job, m) : "APPLICANT";
    if (!role || role === "SCREENING_REVIEWER") throw disallow();
    return { app, job, c: current(app), role };
  }
  return {
    hiringList(actor, org, id, filters) {
      return access(actor, org, async (db, m) => {
        const me = actor.accountId;
        if (!org) {
          const { app } = await context(db, m, actor, id, org);
          return [readCase(app, "APPLICANT", me, now())];
        }
        const { ids, ...result } = await hiringPage(db, org, m, me, filters ?? {}, team, staffRole);
        const rows = await db.opportunityApplication.findMany({ where: { id: { in: ids } }, select });
        rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
        const templates =
          m.role === "PRIMARY_ADMIN"
            ? await db.jobLetterTemplate.findMany({
                where: { organizationId: org },
                orderBy: { name: "asc" },
              })
            : [];
        const counts = new Map(
          (
            await db.opportunityApplication.groupBy({
              by: ["opportunityId"],
              where: { opportunityId: { in: rows.map((a) => a.opportunityId) }, jobStage: "HIRED" },
              _count: true,
            })
          ).map((a) => [a.opportunityId, a._count]),
        );
        const time = now();
        const items = rows.flatMap((a) => {
          const job = a.opportunity,
            role = staffRole(job, m),
            c = current(a);
          if (
            !role ||
            role === "SCREENING_REVIEWER" ||
            (role === "INTERVIEWER" && !c.rounds.some((r) => r.panel.includes(me))) ||
            (role === "OFFER_APPROVER" && !["Pending", "Approved"].includes(c.offer?.status))
          )
            return [];
          const view = readCase(
            a,
            role,
            me,
            time,
            counts.get(job.id) === (job.jobCapacity ?? job.details.vacancies),
          );
          if (managers.includes(role)) {
            view.shortlisted = a.events.find((e) => e.jobStage === "SHORTLISTED")?.createdAt;
            view.screened = a.events.some((e) => e.jobStage === "SCREENING");
            view.capacity = job.jobCapacity ?? job.details.vacancies;
            view.history = c.timeline || [];
          }
          return [view];
        });
        if (items.length) items[0].templates = templates;
        return filters ? { ...result, items } : items;
      });
    },
    hiringCalendar(actor, org, id, round) {
      return access(actor, org, async (db, m) => {
        const { app, role } = await context(db, m, actor, id, org);
        const entry = project(app, role, actor.accountId).rounds.find(
          (r) => r.id === round && active.includes(r.status),
        );
        if (!entry) throw disallow();
        return calendar(entry, app.opportunity.title);
      });
    },
    hiringFile(actor, org, id, doc) {
      return access(actor, org, async (db, m) => {
        const { app, role, c } = await context(db, m, actor, id, org);
        if (
          !managers.includes(role) &&
          role !== "APPLICANT" &&
          !(role === "OFFER_APPROVER" && c.offer?.document === doc)
        )
          throw disallow();
        const record = await db.hiringRecord.findFirst({
          where: { id: doc, applicationId: app.id, action: "ISSUE" },
          select: { pdf: true },
        });
        if (!record?.pdf) throw disallow();
        return Buffer.from(record.pdf);
      });
    },
    hiringAction(actor, org, id, body) {
      const { action, key, expectedVersion, message: reason, params } = parse(request, body);
      return access(actor, org, async (db, m) => {
        const { app, role, c, job } = await context(db, m, actor, id, org);
        const me = actor.accountId,
          time = now(),
          when = time.toISOString(),
          r = c.rounds.at(-1),
          o = c.offer;
        const prior = await db.hiringRecord.findUnique({ where: { id: key } });
        if (prior) {
          if (prior.actor !== me || prior.applicationId !== id || prior.action !== action) throw stale();
          return { version: prior.version };
        }
        if (app.version !== expectedVersion) throw stale();
        const capacity = job.jobCapacity ?? job.details.vacancies;
        const filled =
          action === "CLOSE" &&
          capacity > 0 &&
          capacity ===
            (await db.opportunityApplication.count({ where: { opportunityId: job.id, jobStage: "HIRED" } }));
        if (!project(app, role, me, filled).choices.includes(action)) throw disallow();
        if (issuedPastDeadline(o, time))
          throw fail(409, "Offer expired.");
        let stage = app.jobStage,
          publicText,
          pdf;
        const recipients = roster(job),
          managersIds = [
            ...(await admins(db, app)),
            ...recipients.filter((p) => p.role === "HIRING_MANAGER").map((p) => p.id),
          ].filter((i) => i !== app.applicantId);
        const panelNotice = async (round, title) =>
          alert(
            db,
            app,
            recipients
              .filter((p) => round.panel.includes(p.id) && panelRoles.includes(p.role))
              .map((p) => p.id),
            title,
            key,
          );
        if (
          [
            "REJECT",
            "RETURN",
            "DENY",
            "REVOKE",
            "REQUEST",
            "ASK",
            "REOPEN",
            "SELECT",
            "PROMOTE",
            "APPROVE",
            "RESERVE",
          ].includes(action) &&
          !reason
        )
          throw fail(400, "Provide a reason.");
        switch (action) {
          case "SCHEDULE": {
            const round = parse(interview, params);
            if (
              new Set(round.panel).size !== round.panel.length ||
              round.panel.some((pid) => !recipients.some((p) => p.id === pid && panelRoles.includes(p.role)))
            )
              throw disallow();
            if (round.rubric.reduce((a, b) => a + b.weight, 0) !== 100)
              throw fail(400, "Weights must total 100.");
            if (round.mode === "Video" && !z.url({ protocol: /^https$/ }).safeParse(round.location).success)
              throw fail(400, "Enter an HTTPS meeting URL.");
            let starts;
            try {
              starts = wallTime(round.local, round.zone);
            } catch {
              throw fail(400, "Check the local date and time zone.");
            }
            const ends = new Date(Date.parse(starts) + round.minutes * 60000);
            if (Date.parse(starts) <= +time) throw fail(400, "Choose a future interview.");
            const participants = [app.applicantId, ...round.panel].sort();
            for (const pid of participants)
              await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${pid},13))`;
            if (
              await db.jobCase.count({
                where: {
                  applicationId: { not: id },
                  participants: { hasSome: participants },
                  starts: { lt: ends },
                  ends: { gt: new Date(starts) },
                },
              })
            )
              throw fail(409, "A participant has an overlapping interview.");
            if (
              r?.status === "Completed" &&
              r.panel.some(
                (pid) =>
                  !r.reviews[pid]?.final &&
                  recipients.some((p) => p.id === pid && panelRoles.includes(p.role)),
              )
            )
              throw fail(409, "Finish outstanding assessments before the next round.");
            if (active.includes(r?.status)) {
              r.status = "Rescheduled";
              await panelNotice(r, "Interview rescheduled. Check your assignments.");
            }
            c.rounds.push({
              ...round,
              id: key,
              created: when,
              starts,
              ends: ends.toISOString(),
              reviews: {},
              status: "Invited",
            });
            c.reserve = false;
            stage = "INTERVIEW_SCHEDULED";
            publicText = "Interview invitation. Review the time and confirm attendance.";
            await panelNotice(round, "Interview assignment. Review your schedule.");
            break;
          }
          case "CONFIRM":
          case "REQUEST":
          case "DECLINE":
          case "CANCEL":
          case "ABSENT":
          case "COMPLETE": {
            if (["ABSENT", "COMPLETE"].includes(action) && Date.parse(r.starts) > +time)
              throw fail(409, "Interview has not started.");
            if (["REQUEST", "CONFIRM", "DECLINE"].includes(action) && Date.parse(r.starts) <= +time)
              throw stale();
            r.status = {
              CONFIRM: "Confirmed",
              REQUEST: "Requested",
              DECLINE: "Declined",
              CANCEL: "Cancelled",
              ABSENT: "No-show",
              COMPLETE: "Completed",
            }[action];
            if (action === "REQUEST") r.request = reason;
            if (["DECLINE", "CANCEL", "ABSENT"].includes(action)) stage = "SHORTLISTED";
            if (action === "COMPLETE") stage = "INTERVIEW_COMPLETED";
            publicText = "Interview · " + r.status;
            await panelNotice(r, action === "COMPLETE" ? "Interview assessment required." : publicText);
            break;
          }
          case "SAVE":
          case "SUBMIT": {
            const a = parse(
              z.strictObject({
                marks: z
                  .array(
                    action === "SAVE" ? z.number().min(0).max(100).nullable() : z.number().min(0).max(100),
                  )
                  .length(r.rubric.length),
                comments: message,
                recommendation: z.enum(["Proceed", "Hold", "Decline"]),
              }),
              params,
            );
            r.reviews[me] = {
              ...a,
              total: a.marks.includes(null) ? null : score(r.rubric, a.marks),
              final: action === "SUBMIT",
            };
            break;
          }
          case "REOPEN": {
            const pid = parse(z.uuid(), params.panelist);
            if (
              !r.reviews[pid]?.final ||
              !recipients.some((p) => p.id === pid && panelRoles.includes(p.role))
            )
              throw stale();
            r.reviews[pid].final = false;
            await panelNotice({ ...r, panel: [pid] }, "Assessment correction requested.");
            break;
          }
          case "RESERVE":
            c.reserve = true;
            publicText = "Placed on the reserve list.";
            break;
          case "SELECT":
          case "PROMOTE":
            if (
              !capacity ||
              (await db.opportunityApplication.count({
                where: { opportunityId: job.id, jobStage: { in: allocatedStages } },
              })) >= capacity
            )
              throw fail(409, "No unallocated vacancies.");
            c.selector = me;
            c.reserve = false;
            stage = "FINAL_SELECTION";
            publicText = action === "PROMOTE" ? "Promoted from reserve." : "Selected for offer preparation.";
            break;
          case "REJECT":
          case "DENY":
            c.reserve = false;
            stage = "REJECTED";
            if (o) o.status = "Rejected";
            publicText = action === "REJECT" ? reason : "Your application was not selected.";
            break;
          case "DRAFT": {
            const input = parse(
                offer.extend({
                  fields: z.strictObject(
                    Object.fromEntries(
                      Object.keys(terms).map((k) => [k, z.string().trim().max(600).optional()]),
                    ),
                  ),
                }),
                params,
              ),
              f = input.fields;
            if (!Object.values(f).some(Boolean)) throw fail(400, "Enter at least one term.");
            if (role !== "PRIMARY_ADMIN" && (!input.independent || input.template)) throw disallow();
            if (input.template) {
              parse(offer, input);
              const fields = { ...f };
              for (const key of ["salary", "expires", "start"]) delete fields[key];
              if ((await db.jobLetterTemplate.count({ where: { organizationId: org } })) >= 30)
                throw fail(400, "Organization template limit reached.");
              await db.jobLetterTemplate.create({
                data: { organizationId: org, name: input.template, fields },
              });
            }
            if (stage === "OFFER_ISSUED") publicText = "Previous offer withdrawn for revision.";
            c.offer = {
              ...input,
              author: me,
              revision: (o?.revision || 0) + 1,
              status: "Draft",
              organization: job.organization.name,
              name: app.profileSnapshot.name,
              title: app.opportunitySnapshot.title,
            };

            stage = "FINAL_SELECTION";
            break;
          }
          case "SEND": {
            const f = parse(offer.shape.fields, o.fields);
            if (
              !/^[A-Z]{3}$/.test(f.currency) ||
              !/^\d{1,12}(\.\d{1,2})?$/.test(f.salary) ||
              !z.iso.date().safeParse(f.start).success ||
              !z.iso.datetime().safeParse(f.expires).success ||
              Date.parse(f.expires) <= +time
            )
              throw fail(400, "Check salary, currency and dates.");
            await letter(o);
            if (
              o.independent &&
              ![
                ...(await admins(db, app)),
                ...recipients.filter((p) => p.role === "OFFER_APPROVER").map((p) => p.id),
              ].some((i) => ![app.applicantId, c.selector, o.author, me].includes(i))
            )
              throw fail(409, "Assign an independent offer approver first.");
            o.status = "Pending";
            o.proposer = me;
            stage = "OFFER_PENDING_APPROVAL";
            await alert(
              db,
              app,
              [...managersIds, ...recipients.filter((p) => p.role === "OFFER_APPROVER").map((p) => p.id)],
              "Employment offer approval required.",
              key,
            );
            break;
          }
          case "RETURN":
            o.status = "Draft";
            o.reason = reason;
            stage = "FINAL_SELECTION";
            break;
          case "APPROVE":
            if (Date.parse(o.fields.expires) <= +time)
              throw fail(409, "Return this expired proposal for revision.");
            o.status = "Approved";
            o.approver = me;
            o.reason = reason;
            break;
          case "ISSUE":
            if (Date.parse(o.fields.expires) <= +time) throw stale();
            if (
              ![
                ...(await admins(db, app)),
                ...recipients.filter((p) => p.role === "OFFER_APPROVER").map((p) => p.id),
              ].includes(o.approver)
            )
              throw fail(
                409,
                "Approval authority has changed. Withdraw the proposal and request a new decision.",
              );
            pdf = await letter(o);
            (c.letters ??= []).push({ revision: o.revision, document: key, issued: when });
            o.status = "Issued";
            o.document = key;
            stage = "OFFER_ISSUED";
            publicText = "Your employment offer is ready.";
            break;
          case "REVOKE":
            if (stage === "OFFER_PENDING_APPROVAL") {
              o.status = "Draft";
              o.reason = reason;
              stage = "FINAL_SELECTION";
              break;
            }
            o.status = "Withdrawn";
            stage = "OFFER_DECLINED";
            publicText = "Employment offer withdrawn.";
            break;
          case "REFUSE":
            o.status = "Declined";
            stage = "OFFER_DECLINED";
            publicText = "Employment offer · " + o.status;
            break;
          case "ASK":
            o.question = reason;
            publicText = "Offer clarification requested.";
            break;
          case "ACCEPT":
            o.status = "Accepted";
            o.acceptedAt = when;
            stage = "OFFER_ACCEPTED";
            publicText = "Employment offer accepted.";
            break;
          case "HIRE":
            c.hire = parse(z.iso.date(), params.start);
            stage = "HIRED";
            publicText = "Hire confirmed. Start date " + c.hire;
            break;
          case "CLOSE":
            await db.opportunity.update({
              where: { id: job.id },
              data: { status: "CLOSED", version: { increment: 1 } },
            });
            break;
          default:
            throw disallow();
        }
        (c.timeline ??= []).push({
          action,
          when,
          stage,
          reason: ["SAVE", "SUBMIT"].includes(action) ? "" : reason,
        });
        await audit(db, actor, job.organizationId, "HIRING_" + action, id, { key, stage });
        if (action !== "SAVE")
          await alert(
            db,
            app,
            managersIds.filter((i) => i !== me),
            "Recruitment update · " + actions[action],
            key,
          );
        return store(
          db,
          app,
          c,
          {
            actor: me,
            key,
            action,
            payload: {
              params,
              reason,
              ...(["ACCEPT", "ISSUE", "HIRE"].includes(action) ? { offer: c.offer } : {}),
            },
            stage,
            pdf,
            publicText,
          },
          time,
        );
      });
    },
  };
}

// The database holds the next deadline. Recheck it under the normal lock order
// so restarts and overlapping workers cannot duplicate a delivery or expiry.
export async function processHiring(prisma, time = new Date()) {
  const queue = await prisma.jobCase.findMany({
    where: { due: { lte: time } },
    orderBy: { due: "asc" },
    take: 100,
    select: {
      applicationId: true,
      application: { select: { opportunityId: true, opportunity: { select: { organizationId: true } } } },
    },
  });
  let failures = 0;
  for (const { applicationId: id, application: a } of queue)
    await prisma
      .$transaction(async (db) => {
        await db.$queryRaw`SELECT id FROM "Organization" WHERE id=${a.opportunity.organizationId} FOR UPDATE`;
        await db.$queryRaw`SELECT id FROM "Opportunity" WHERE id=${a.opportunityId} FOR UPDATE`;
        const app = await db.opportunityApplication.findUnique({ where: { id }, select });
        if (!app?.hiringCase?.due || app.hiringCase.due > time) return;
        const c = current(app),
          o = c.offer,
          r = c.rounds.at(-1),
          job = app.opportunity;
        const update = (data) => db.jobCase.update({ where: { applicationId: id }, data });
        if (job.organization.status !== "ACTIVE") return update({ due: new Date(+time + 3600000) });
        if (["CANCELLED", "REMOVED"].includes(job.status) || ["WITHDRAWN", "REJECTED"].includes(app.jobStage))
          return update({ due: null, participants: [] });
        const people = roster(job),
          key = randomUUID();
        if (o?.status === "Issued") {
          if (issuedPastDeadline(o, time)) {
            o.status = "Expired";
            c.timeline.push({ action: "EXPIRE", when: time.toISOString(), stage: "OFFER_DECLINED" });
            await alert(
              db,
              app,
              [
                ...(await admins(db, app)),
                ...people.filter((p) => p.role === "HIRING_MANAGER").map((p) => p.id),
              ],
              "An offer expired. Review reserve candidates.",
              key,
            );
            return store(
              db,
              app,
              c,
              {
                actor: "system",
                action: "EXPIRE",
                stage: "OFFER_DECLINED",
                payload: {},
                key,
                publicText: "Employment offer expired.",
              },
              time,
            );
          }
          o.reminded = true;
          await alert(db, app, [app.applicantId], "Your employment offer expires within 24 hours.", key);
        } else if (r) {
          const panel = people.filter((p) => panelRoles.includes(p.role) && r.panel.includes(p.id));
          if (active.includes(r.status)) {
            r.reminded = true;
            if (Date.parse(r.starts) > +time)
              await alert(
                db,
                app,
                [app.applicantId, ...panel.map((p) => p.id)],
                "Interview reminder. Check the scheduled time.",
                key,
              );
          } else {
            r.nudged = true;
            await alert(
              db,
              app,
              panel.filter((p) => !r.reviews[p.id]?.final).map((p) => p.id),
              "An assessment is waiting for submission.",
              key,
            );
          }
        }
        await update({ data: c, due: schedule(c) });
      })
      .catch(() => {
        failures++;
      });
  if (failures) throw new Error("Pending hiring work needs retry.");
}

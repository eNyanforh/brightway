import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { randomUUID, createHash } from "node:crypto";
import { fail } from "../network/network.schema.js";
import {
  parse,
  identifier,
  version,
  validateAnswers,
} from "./opportunity.schema.js";
import { access, entry, notify, hosts } from "./competition.js";
import { instant } from "../../../../shared/competition.mjs";

function projectWindow(row, c, time, round = 1) {
  const deadline = c.rounds?.[round - 1]?.deadline;
  if (
    (round > 1 && !deadline) ||
    row.status !== "PUBLISHED" ||
    (round === 1 && time >= +row.deadline) ||
    (deadline && time >= Date.parse(instant(deadline, c.zone)))
  )
    return "CLOSED";
  return c.submitFrom && time < Date.parse(instant(c.submitFrom, c.zone))
    ? "UPCOMING"
    : "OPEN";
}

// Keep the original registration/round-one exit boundary. For an already
// qualified entry, use the current open round rather than round one's cutoff.
function exitWindow(row, c, time, round) {
  return row.status === "PUBLISHED" && (
    time < +row.deadline ||
    (round > 1 && projectWindow(row, c, time, round) === "OPEN")
  );
}

const held = ["DRAFT", "PENDING", "RETURNED", "APPROVED"];
const terminal = ["WITHDRAWN", "REJECTED", "DISQUALIFIED"];
const text = z.string().trim().max(4000);
const link = z
  .string()
  .max(600)
  .refine((value) => {
    if (!value) return true;
    try {
      const u = new URL(value);
      return u.protocol === "https:" && !u.username && !u.password;
    } catch {
      return false;
    }
  }, "Use a valid HTTPS link without credentials.");
const project = z.strictObject({
  posts: z.record(identifier, text).default({}),
  title: text.max(180),
  summary: text,
  description: text,
  problem: text,
  solution: text,
  objectives: text,
  impact: text,
  method: text,
  repository: link,
  demo: link,
  video: link,
  portfolio: link,
  website: link,
  ai: text,
  contributors: text,
});
const declaration = z.strictObject({
  shareProfile: z.boolean().default(false),
  requirements: z
    .partialRecord(
      z.enum([
        "geography",
        "education",
        "experience",
        "skills",
        "status",
        "institution",
        "mandatory",
        "preferred",
      ]),
      z.enum(["MEETS", "UNSURE", "NOT_MET"]),
    )
    .default({}),
  statement: text,
  contribution: text,
  answers: z.record(
    identifier,
    z.union([text, z.boolean(), z.array(text).max(12)]),
  ),
});
const command = z.strictObject({
  action: z.enum([
    "CREATE",
    "INVITE",
    "ACCEPT",
    "DECLINE",
    "CANCEL",
    "REMOVE",
    "TRANSFER",
    "CORRECT_LEADER",
    "REPLACE_MEMBER",
    "LEAVE",
    "DECLARE",
    "REGISTER",
    "RETURN",
    "APPROVE",
    "REJECT",
    "DISQUALIFY",
    "PROMOTE",
    "QUALIFY",
    "WITHDRAW",
    "SAVE",
    "ENDORSE",
    "SUBMIT",
    "REVISE",
    "RETRACT",
    "NOTE",
    "ASSIGN",
    "UPLOAD",
    "DETACH",
  ]),
  expectedVersion: version,
  requestId: z.uuid().optional(),
  revision: version,
  id: identifier.optional(),
  team: text.min(1).max(90).optional(),
  description: text.optional(),
  username: text.min(1).max(100).optional(),
  replacing: text.min(1).max(100).optional(),
  consent: z.boolean().optional(),
  message: text.max(500).optional(),
  declaration: declaration.optional(),
  project: project.optional(),
  acceptedDeclaration: text.max(2000).optional(),
  purpose: z
    .string()
    .regex(/^(project|logo|teamEvidence|evidence|[a-f0-9-]{36})$/i)
    .optional(),
});
const denied = () =>
  fail(403, "This registration is not available to your account.");
function check(
  ok,
  message = "This action is no longer available. Refresh the entry.",
) {
  if (!ok) throw fail(409, message);
}
const active = (e) => e.members.filter((m) => m.state === "ACTIVE");
const include = {
  members: { include: { account: { select: { username: true } } } },
  assets: { orderBy: { createdAt: "desc" } },
};
const projectPurpose = (round) => round === 1 ? "project" : "project:" + round;
function currentFiles(e) {
  const seen = new Set();
  const owners = new Set(
    e.members
      .filter((m) => ["ACTIVE", "ENDED"].includes(m.state))
      .map((m) => m.accountId),
  );
  return e.assets.flatMap((asset) => {
    if (!asset.purpose.startsWith("project")) return [asset];
    return asset.purpose === projectPurpose(e.round)
      ? [{ ...asset, purpose: "project" }]
      : [];
  }).filter((asset) => {
    const key = ["logo", "teamEvidence"].includes(asset.purpose)
      ? asset.purpose
      : asset.owner + ":" + asset.purpose;
    if (seen.has(key) || !owners.has(asset.owner)) return false;
    seen.add(key);
    return Boolean(asset.contentType);
  });
}
function historicProjectFiles(e, h, user, role) {
  if (
    h.action !== "SUBMIT" ||
    role === "REVIEWER" ||
    role === "COORDINATOR" ||
    (!role && !h.snapshot.roster?.includes(user))
  )
    return [];
  const ids = new Set(h.snapshot.attachments);
  return e.assets
    .filter((f) => ids.has(f.id) && f.purpose === projectPurpose(h.snapshot.round))
    .map((f) => f.id);
}
function view(e, user, role, locked, termsRevision) {
  const last = e.history?.find((h) => h.action !== "NOTE");
  const confirmed =
    last?.action === "ENDORSE" && last.snapshot.termsRevision === termsRevision
      ? last.snapshot.endorsements
      : [];
  const seat = e.members.find((m) => m.accountId === user);
  const participant = seat?.state === "ACTIVE";
  const staff = !!role && role !== "COORDINATOR";
  const invited = seat?.state === "INVITED";
  const visible = staff || participant || seat?.state === "ENDED";
  const shared = staff && ["PENDING", "APPROVED"].includes(e.state);
  const evidenceOwners = new Set(active(e).map((member) => member.accountId));
  return {
    id: e.id,
    version: e.version,
    team: e.team,
    description: e.description,
    state: e.state,
    round: e.round,
    submitted: e.submitted,
    ...(participant && e.team
      ? {
          confirmedBy: active(e)
            .filter((m) => confirmed.some((x) => x.actor === m.accountId))
            .map((m) => m.account.username),
        }
      : {}),
    leader: participant && e.leader === user,
    invited,
    replacementInvite: invited && !!seat.declaration.replaceAccountId,
    locked,
    updatedAt: e.updatedAt,
    members: e.members
      .filter(
        (m) =>
          ["ACTIVE", "INVITED"].includes(m.state) &&
          (m.state === "ACTIVE" ||
            staff ||
            e.leader === user ||
            m.accountId === user),
      )
      .map((m) => ({
        username: m.account.username,
        leader: m.accountId === e.leader,
        state: m.state,
        consent: m.consent,
        ...(shared || m.accountId === user
          ? {
              declaration: {
                statement: m.declaration.statement || "",
                contribution: m.declaration.contribution || "",
                answers: m.declaration.answers || {},
                requirements: m.declaration.requirements || {},
                shareProfile: m.declaration.shareProfile || false,
              },
              profile: m.declaration.profile,
            }
          : {}),
      })),
    ...(visible
      ? {
          project:
            participant || (e.submitted && role !== "REVIEWER")
              ? e.project
              : undefined,
          message: e.message,
          files: currentFiles(e)
            .filter(
              (a) =>
                a.purpose === "logo" ||
                (a.purpose === "teamEvidence" && participant) ||
                (a.purpose === "project" && (participant || e.submitted)) ||
                a.owner === user ||
                (shared &&
                  a.purpose !== "project" &&
                  evidenceOwners.has(a.owner)),
            )
            .map(({ id, purpose, owner, contentType }) => ({
              id,
              purpose,
              contentType,
              owner: e.members.find((m) => m.accountId === owner)?.account
                .username,
            })),
          history: e.history
            ?.filter((h) => staff || h.action !== "NOTE")
            .map((h) => ({
              version: h.version,
              action: h.action,
              round: h.snapshot.round,
              ...(h.action === "QUALIFY" ? { reason: h.snapshot.reason } : {}),
              createdAt: h.createdAt,
              ...(staff && h.action === "NOTE"
                ? { note: h.snapshot.note }
                : {}),
              ...(["SUBMIT", "REGISTER"].includes(h.action)
                ? {
                    acceptedDeclaration: h.snapshot.acceptedDeclaration,
                    instructions: h.snapshot.terms?.rounds?.[h.snapshot.round - 1]?.instructions,
                    postRequirements: h.snapshot.postRequirements,
                    rules: h.snapshot.terms?.rules,
                    rights: h.snapshot.terms?.rights,
                    revision: h.snapshot.revision,
                  }
                : {}),
              ...(h.action === "SUBMIT" && (role ? role !== "REVIEWER" : h.snapshot.roster?.includes(user))
                ? {
                    project: h.snapshot.project,
                    files: historicProjectFiles(e, h, user, role),
                  }
                : {}),
            })),
        }
      : {}),
  };
}
export function participation({
  profileSnapshot,
  validatePublishedChallengePosts,
  organizationWork,
  ownerWork,
  lockOrganization,
  lockOpportunity,
  opportunity,
  now,
  storage,
  processFile,
  publicOrganization,
  requeueUpload,
}) {
  async function scope(actor, key, org, work) {
    const id = parse(identifier, key);
    async function run(db) {
      const target = await db.opportunity.findUnique({
        where: { id },
        select: { organizationId: true },
      });
      if (!target || (org && org !== target.organizationId)) throw denied();
      if (!org) await lockOrganization(db, target.organizationId);
      await lockOpportunity(db, id);
      const row = await opportunity(db, id);
      const c = row.details?.competition;
      if (row.type !== "CHALLENGE" || !c?.participation) throw denied();
      const role = org ? await access(db, actor, row) : null;
      if (
        org &&
        !["ADMIN", "MANAGER", "COORDINATOR", "REVIEWER"].includes(role)
      )
        throw denied();
      const time = +now();
      const locked =
        row.registrationClosed ||
        !!(c.registerBy && time >= Date.parse(instant(c.registerBy, c.zone))) ||
        time >= +row.deadline;
      return work(db, row, c, role, locked);
    }
    return org
      ? organizationWork(
          actor,
          org,
          async (db) => {
            const assigned = await db.competitionMember.findFirst({
              where: {
                opportunityId: id,
                accountId: actor.accountId,
                role: "REVIEWER",
              },
            });
            return assigned
              ? "organization.applications.review"
              : "organization.opportunities.manage";
          },
          run,
        )
      : ownerWork(actor, run);
  }
  const whereFor = (id, user, role) => ({
    opportunityId: id,
    ...(role
      ? role === "REVIEWER"
        ? { reviewer: user, state: { in: ["PENDING", "RETURNED"] } }
        : {}
      : {
          members: {
            some: {
              accountId: user,
              state: { in: ["ACTIVE", "INVITED", "ENDED"] },
            },
          },
        }),
  });
  async function read(actor, key, org, q = {}) {
    const { page, state, name, start, end, historyFor, before } = parse(
      z.strictObject({
        historyFor: identifier.optional(),
        before: z.coerce.number().int().positive().max(2147483647).optional(),
        start: z.iso.date().optional(),
        end: z.iso.date().optional(),
        page: z.coerce.number().int().min(1).max(100000).default(1),
        state: text.max(20).optional(),
        name: text.max(90).optional(),
      }),
      q,
    );
    return scope(actor, key, org, async (db, row, c, role, locked) => {
      const user = actor.accountId;
      const aggregateOnly = role === "COORDINATOR";
      // Coordinators manage registration availability, not private applicant
      // dossiers. Filtering an aggregate by a username would expose a roster.
      if (aggregateOnly && (historyFor || before || name || state)) throw denied();
      const history = {
        where: {
          ...(!role ? { action: { not: "NOTE" } } : {}),
          ...(before ? { version: { lt: before } } : {}),
        },
        orderBy: { version: "desc" },
        take: 31,
      };
      if (historyFor || before) {
        if (!historyFor || !before) throw fail(400, "Choose an entry and history version.");
        const entry = await db.challengeEntry.findFirst({
          where: { ...whereFor(row.id, user, role), id: historyFor },
          include: { ...include, history },
        });
        if (!entry) throw denied();
        const events = view(entry, user, role, locked, row.competitionRevision).history;
        if (!events) throw denied();
        return { events: events.slice(0, 30), more: events.length > 30 };
      }
      if (start && end && start > end)
        throw fail(400, "Choose an end date on or after the start date.");
      const base = {
        ...whereFor(row.id, user, role),
        createdAt: {
          gte: start ? new Date(start) : undefined,
          lt: end ? new Date(+new Date(end) + 86400000) : undefined,
        },
      };
      const where = {
        ...base,
        AND: [
          ...(state ? [{ state }] : []),
          ...(name
            ? [
                {
                  OR: [
                    { team: { contains: name, mode: "insensitive" } },
                    {
                      members: {
                        some: {
                          account: {
                            username: { contains: name, mode: "insensitive" },
                          },
                        },
                      },
                    },
                  ],
                },
              ]
            : []),
        ],
      };
      const entries = aggregateOnly ? [] : await db.challengeEntry.findMany({
        where,
        include: {
          ...include,
          history,
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: 11,
        skip: (page - 1) * 10,
      });
      const counts = role
        ? await db.challengeEntry.groupBy({
            by: ["state", "submitted", "round"],
            where: base,
            _count: true,
          })
        : [];
      const totals = { entries: 0, submitted: 0, held: 0 };
      for (const x of counts) {
        totals.entries += x._count;
        totals[x.state] = (totals[x.state] || 0) + x._count;
        if (x.submitted) totals.submitted += x._count;
        if (held.includes(x.state)) totals.held += x._count;
      }
      if (role) {
        totals.teams = await db.challengeEntry.count({
          where: { ...base, team: { not: null } },
        });
        totals.individuals = totals.entries - totals.teams;
        totals["Withdrawal rate"] = totals.entries
          ? Math.round((100 * (totals.WITHDRAWN || 0)) / totals.entries) + "%"
          : "—";
        totals["Awaiting project"] = await db.challengeEntry.count({
          where: { AND: [base, { state: "APPROVED", submitted: false }] },
        });
        totals["Pending reviews"] = totals.PENDING || 0;
        totals.members = await db.challengeSeat.count({
          where: { entry: base, state: "ACTIVE" },
        });
        totals["Registered"] =
          totals.entries -
          (totals.DRAFT || 0) -
          (totals.WAITLIST || 0) -
          (totals.WITHDRAWN || 0);
        totals["Registration completion"] = totals.entries
          ? Math.round((100 * totals.Registered) / totals.entries) + "%"
          : "—";
        const approved = counts.filter((x) => x.state === "APPROVED");
        for (let round = 1; round <= Math.max(1, c.rounds?.length || 0); round++) {
          const reached = approved.filter((x) => x.round >= round);
          const qualified = reached.reduce((sum, x) => sum + x._count, 0);
          // An entry can only advance with an immutable final for the preceding round.
          const submitted = reached.reduce((sum, x) =>
            sum + (x.round > round || x.submitted ? x._count : 0), 0);
          if (round > 1) totals["Round " + round + " qualified"] = qualified;
          totals["Round " + round + " final projects"] = submitted;
          totals["Round " + round + " awaiting final"] = qualified - submitted;
        }
        totals["Submission completion"] = totals.APPROVED
          ? Math.round(
              (100 * totals["Round 1 final projects"]) / totals.APPROVED,
            ) + "%"
          : "—";
        totals["Round 1 drafts"] = await db.challengeEntry.count({
          where: {
            AND: [
              base,
              {
                state: "APPROVED",
                submitted: false,
                round: 1,
                history: { some: { action: "SAVE" } },
              },
            ],
          },
        });
      }
      return {
        challenge: role
          ? {
              id: row.id,
              title: row.title,
              version: row.version,
              competitionRevision: row.competitionRevision,
              status: row.status,
              questions: row.questions,
              postRequirements: row.postRequirements,
              details: { competition: c },
            }
          : undefined,
        items: entries
          .slice(0, 10)
          .map((e) => ({
            ...view({ ...e, history: e.history.slice(0, 30) }, user, role, locked, row.competitionRevision),
            moreHistory: e.history.length > 30 && (role ? role !== "COORDINATOR" : e.members.some((m) => m.accountId === user && ["ACTIVE", "ENDED"].includes(m.state))),
            projectWindow: projectWindow(row, c, +now(), e.round),
            exitOpen: exitWindow(row, c, +now(), e.round),
            canQualify: ["ADMIN", "MANAGER"].includes(role) &&
              e.state === "APPROVED" && e.submitted &&
              projectWindow(row, c, +now(), e.round) === "CLOSED" &&
              projectWindow(row, c, +now(), e.round + 1) === "OPEN",
          })),
        more: entries.length > 10,
        role,
        locked,
        projectWindow: projectWindow(row, c, +now()),
        registrationUpcoming:
          !!c.opens && +now() < Date.parse(instant(c.opens, c.zone)),
        revision: row.version,
        totals: role ? totals : undefined,
      };
    });
  }
  async function change(actor, key, org, body, file) {
    const d = parse(command, body),
      user = actor.accountId,
      a = d.action;
    return scope(actor, key, org, async (db, row, c, role, locked) => {
      const opportunityId = row.id;
      const staff = !!role;
      const admin = ["ADMIN", "MANAGER"].includes(role);
      const time = +now();
      const exitAction = ["WITHDRAW", "DISQUALIFY"].includes(a);
      check(
        row.version === d.revision,
        "Competition terms changed. Reload and review the new version.",
      );
      check(
        row.status === "PUBLISHED" &&
          (time < +row.deadline || a === "QUALIFY" || exitAction ||
            ["SAVE", "ENDORSE", "SUBMIT", "REVISE", "RETRACT"].includes(a) ||
            (["UPLOAD", "DETACH"].includes(a) && d.purpose === "project")),
        "The competition is closed or paused.",
      );
      const replayable = ["SAVE", "ENDORSE", "SUBMIT", "REVISE", "RETRACT"].includes(a);
      if (d.requestId && (!replayable || staff || !d.id)) throw denied();
      const digest = d.requestId
        ? createHash("sha256").update(JSON.stringify(d)).digest("hex")
        : null;
      const capacity = async () =>
        !c.limit ||
        (await db.challengeEntry.count({
          where: { opportunityId, state: { in: held } },
        })) < c.limit;
      const eligible = async () =>
        entry(db, row, actor, true, { action: "SAVE" }, now);
      const seatKey = (id) => ({
        entryId_accountId: { entryId: id, accountId: user },
      });
      let e, recipient, endorsements, replaced;
      if (a === "CREATE") {
        if (staff) throw denied();
        await eligible();
        check(!locked && d.expectedVersion === 0 && !d.id);
        check(
          d.team ? c.mode !== "Individual" : c.mode !== "Team",
          "Choose an allowed participation mode.",
        );
        e = await db.challengeEntry.create({
          data: {
            opportunityId,
            leader: user,
            team: d.team,
            description: d.description,
            state:
              (await capacity()) &&
              !(await db.challengeEntry.findFirst({
                where: { opportunityId, state: "WAITLIST" },
                select: { id: true },
              }))
                ? "DRAFT"
                : "WAITLIST",
            createdAt: now(),
            members: { create: { accountId: user, state: "ACTIVE" } },
          },
          include,
        });
      } else {
        check(d.id);
        e = await db.challengeEntry.findFirst({
          where: { ...whereFor(opportunityId, user, role), id: d.id },
          include,
        });
        if (!e) throw denied();
        if (exitAction)
          check(exitWindow(row, c, time, e.round), "The competition is closed or paused.");
        const mine = e.members.find((m) => m.accountId === user);
        if (d.requestId) {
          if (mine?.state !== "ACTIVE" || e.state !== "APPROVED") throw denied();
          await eligible();
          // The opportunity lock covers both receipt lookup and event insertion.
          const receipt = await db.challengeChange.findFirst({
            where: {
              entryId: e.id,
              actor: user,
              snapshot: { path: ["requestId"], equals: d.requestId },
            },
            select: { version: true, snapshot: true },
          });
          if (receipt) {
            check(receipt.snapshot.commandDigest === digest,
              "This retry does not match the original project action.");
            return { id: e.id, version: receipt.version, state: receipt.snapshot.state };
          }
        }
        check(!terminal.includes(e.state) && d.expectedVersion === e.version);
        const leader = e.leader === user && !staff;
        const team = active(e);
        const editable = ["DRAFT", "RETURNED", "WAITLIST"].includes(e.state);
        const ready = team.every((m) => m.consent === row.competitionRevision);
        const validTeam =
          !e.team || (team.length >= c.minTeam && team.length <= c.maxTeam);
        const patch = { version: { increment: 1 } };
        const setSeat = (accountId, data) =>
          db.challengeSeat.update({
            where: { entryId_accountId: { entryId: e.id, accountId } },
            data,
          });
        const managerActions = [
          "RETURN",
          "APPROVE",
          "REJECT",
          "DISQUALIFY",
          "PROMOTE",
          "QUALIFY",
          "CORRECT_LEADER",
          "REPLACE_MEMBER",
          "NOTE",
          "ASSIGN",
        ];
        if (role === "COORDINATOR" || staff !== managerActions.includes(a))
          throw denied();
        if (!staff) {
          if (["ACCEPT", "DECLINE"].includes(a)) {
            if (mine?.state !== "INVITED") throw denied();
          } else if (mine?.state !== "ACTIVE") throw denied();
          if (!d.requestId && !["WITHDRAW", "LEAVE", "DECLINE"].includes(a)) await eligible();
        }
        const projectOpen = () =>
          check(
            e.state === "APPROVED" &&
              ready &&
              validTeam &&
              projectWindow(row, c, time, e.round) === "OPEN",
            "Check approval, member consent and the round submission window.",
          );
        switch (a) {
          case "REPLACE_MEMBER":
          case "INVITE": {
            if (a === "REPLACE_MEMBER") {
              const outgoing = team.find((m) => m.account.username === d.replacing);
              check(
                admin && locked && e.team && e.state === "RETURNED" &&
                  d.username && d.message && outgoing && outgoing.accountId !== e.leader &&
                  !e.members.some((m) => m.state === "INVITED"),
                "Choose a non-leader on a returned team and record the correction reason.",
              );
              replaced = outgoing.accountId;
            } else check(leader && e.team && editable && !locked && d.username);
            const account = await db.account.findFirst({
              where: {
                username: d.username.toLowerCase(),
                emailVerifiedAt: { not: null },
              },
              select: { id: true },
            });
            if (!account || account.id === user) throw denied();
            if (
              await db.challengeSeat.findFirst({
                where: {
                  accountId: account.id,
                  opportunityId,
                  state: "ACTIVE",
                },
              })
            )
              throw denied();
            await entry(
              db,
              row,
              { accountId: account.id },
              true,
              { action: "SAVE" },
              now,
            );
            recipient = account.id;
            const old = e.members.find((m) => m.accountId === recipient);
            check(
              !old || !["ACTIVE", "INVITED"].includes(old.state),
              "Already invited or on this team.",
            );
            const invitation = replaced ? { replaceAccountId: replaced } : {};
            if (old)
              await setSeat(recipient, {
                state: "INVITED",
                consent: null,
                declaration: invitation,
              });
            else
              await db.challengeSeat.create({
                data: {
                  accountId: recipient,
                  entryId: e.id,
                  opportunityId,
                  state: "INVITED",
                  declaration: invitation,
                },
              });
            break;
          }
          case "ACCEPT":
          case "DECLINE": {
            const outgoing = mine.declaration.replaceAccountId;
            if (outgoing) {
              check(e.state === "RETURNED" && e.team);
              if (a === "ACCEPT") {
                check(
                  d.consent && validTeam && outgoing !== e.leader &&
                    team.some((m) => m.accountId === outgoing),
                  "The member to replace must still be on this team.",
                );
                recipient = replaced = outgoing;
                await setSeat(outgoing, { state: "REMOVED", consent: null });
                await db.challengeSeat.updateMany({
                  where: { entryId: e.id, state: "ACTIVE" },
                  data: { consent: null },
                });
              }
            } else {
              check(!locked && editable);
              if (a === "ACCEPT")
                check(
                  d.consent && team.length < c.maxTeam,
                  "Accept the rules and check team capacity.",
                );
            }
            await db.challengeSeat.update({
              where: seatKey(e.id),
              data: { state: a === "ACCEPT" ? "ACTIVE" : "DECLINED", declaration: {} },
            });
            break;
          }
          case "REMOVE":
          case "TRANSFER":
          case "CANCEL":
          case "LEAVE": {
            check(e.team && !locked && editable);
            const member =
              a === "LEAVE"
                ? mine
                : e.members.find((m) => m.account.username === d.username);
            check(
              (a === "LEAVE" || leader) &&
                member &&
                member.accountId !== e.leader &&
                member.state === (a === "CANCEL" ? "INVITED" : "ACTIVE"),
            );
            recipient = member.accountId;
            if (a === "TRANSFER") patch.leader = recipient;
            else
              await setSeat(recipient, {
                state:
                  a === "LEAVE"
                    ? "LEFT"
                    : a === "REMOVE"
                      ? "REMOVED"
                      : "CANCELLED",
              });
            break;
          }
          case "DECLARE":
            if (d.consent && c.declarations)
              check(
                d.acceptedDeclaration === c.declarations,
                "Review and accept the current participant declaration.",
              );
            check(
              d.declaration &&
                (editable || mine.consent !== row.competitionRevision),
            );
            if (!editable)
              check(
                d.consent &&
                  d.declaration.shareProfile ===
                    mine.declaration.shareProfile &&
                  isDeepStrictEqual(
                    d.declaration.answers,
                    mine.declaration.answers,
                  ) &&
                  isDeepStrictEqual(
                    d.declaration.requirements,
                    mine.declaration.requirements,
                  ) &&
                  d.declaration.statement === mine.declaration.statement &&
                  d.declaration.contribution === mine.declaration.contribution,
                "Only renewed consent is allowed on a reviewed entry.",
              );
            if (d.consent)
              for (const key of [
                "geography",
                "education",
                "experience",
                "skills",
                "status",
                "institution",
                "mandatory",
                "preferred",
              ]) {
                if (c[key])
                  check(
                    d.declaration.requirements[key],
                    "Answer all eligibility declarations. Choose unsure if verification is needed.",
                  );
              }
            validateAnswers(
              row.questions,
              d.declaration.answers,
              currentFiles(e)
                .filter((f) => f.owner === user)
                .map((f) => ({ questionId: f.purpose })),
              !!d.consent,
            );
            if (d.consent)
              check(
                d.declaration.statement,
                "Complete your eligibility declaration.",
              );
            let profile;
            if (d.declaration.shareProfile && d.consent) {
              const current = await profileSnapshot(db, actor);
              profile = {
                name: current.name,
                skills: current.skills,
                credentials: current.credentials.map(
                  ({ title, organization, verifiedBy }) => ({
                    title,
                    organization,
                    verifiedBy,
                  }),
                ),
              };
            }
            await setSeat(user, {
              consent: d.consent ? row.competitionRevision : null,
              declaration: { ...d.declaration, profile },
            });
            break;
          case "REGISTER":
            check(
              leader &&
                ["DRAFT", "RETURNED"].includes(e.state) &&
                validTeam &&
                ready &&
                d.consent,
              "Check team size, all declarations, consent and capacity.",
            );
            patch.state = "PENDING";
            await db.challengeSeat.updateMany({
              where: { entryId: e.id, state: "INVITED" },
              data: { state: "CANCELLED" },
            });
            await hosts(
              db,
              row.organizationId,
              "registration:" + e.id + ":" + e.version,
              "Registration ready for review",
            );
            break;
          case "ASSIGN": {
            check(admin && d.username && e.state === "PENDING");
            const reviewer = await db.account.findFirst({
              where: {
                username: d.username.toLowerCase(),
                status: "ACTIVE",
                emailVerifiedAt: { not: null },
              },
              select: { id: true },
            });
            const currentMembership = reviewer && await db.organizationMembership.findFirst({
              where: {
                organizationId: row.organizationId,
                accountId: reviewer.id,
                enabled: true,
                permissions: { has: "organization.applications.review" },
              },
              select: { accountId: true },
            });
            check(
              currentMembership &&
                (await access(db, { accountId: reviewer.id }, row)) ===
                  "REVIEWER",
              "Assign an active competition eligibility reviewer with current review permission.",
            );
            patch.reviewer = recipient = reviewer.id;
            break;
          }
          case "CORRECT_LEADER": {
            const replacement = team.find(
              (member) => member.account.username === d.username,
            );
            check(
              admin &&
                locked &&
                e.team &&
                d.message &&
                replacement &&
                replacement.accountId !== e.leader &&
                replacement.consent === row.competitionRevision,
              "Record a reason and choose a consenting active team member.",
            );
            recipient = patch.leader = replacement.accountId;
            break;
          }
          case "QUALIFY": {
            check(
              admin && e.state === "APPROVED" && e.submitted && d.message &&
                projectWindow(row, c, time, e.round) === "CLOSED" &&
                projectWindow(row, c, time, e.round + 1) === "OPEN",
              "Record a reason after the submitted round closes and before the next deadline.",
            );
            const prior = await db.challengeChange.findFirst({
              where: { entryId: e.id, action: "SUBMIT" },
              orderBy: { version: "desc" },
            });
            check(prior?.snapshot.round === e.round);
            patch.round = e.round + 1;
            patch.project = {};
            patch.submitted = false;
            break;
          }
          case "PROMOTE":
            check(
              !locked,
              "Registration has closed. Reopen registration before promoting an entry.",
            );
            check(
              admin && e.state === "WAITLIST" && (await capacity()),
              "No available place.",
            );
            check(
              (await db.challengeEntry.findFirst({
                where: { opportunityId, state: "WAITLIST" },
                orderBy: [{ createdAt: "asc" }, { id: "asc" }],
                select: { id: true },
              }))?.id === e.id,
              "Promote the earliest waiting registration first.",
            );
            patch.state = "DRAFT";
            break;
          case "NOTE":
            check(d.message);
            break;
          case "RETURN":
          case "REJECT":
          case "APPROVE":
          case "DISQUALIFY":
            check(
              (admin || role === "REVIEWER") && d.message,
              "Provide a decision reason.",
            );
            check(
              a === "DISQUALIFY"
                ? admin && e.state === "APPROVED"
                : e.state === "PENDING",
            );
            if (a === "APPROVE") {
              check(validTeam && ready);
              for (const m of team)
                await entry(
                  db,
                  row,
                  { accountId: m.accountId },
                  true,
                  { action: "SAVE" },
                  now,
                );
            }
            patch.state = {
              RETURN: "RETURNED",
              REJECT: "REJECTED",
              APPROVE: "APPROVED",
              DISQUALIFY: "DISQUALIFIED",
            }[a];
            patch.message = d.message;
            break;
          case "WITHDRAW":
            check(leader);
            patch.state = "WITHDRAWN";
            break;
          case "UPLOAD":
          case "DETACH": {
            check(d.purpose && (!["UPLOAD"].includes(a) || file));
            if (d.purpose === "project") {
              projectOpen();
              check(!e.submitted);
            } else if (d.purpose === "teamEvidence") {
              check(e.team && leader && editable);
              await db.challengeSeat.updateMany({
                where: { entryId: e.id, state: "ACTIVE" },
                data: { consent: null },
              });
            } else if (d.purpose === "logo")
              check(
                leader &&
                  e.team &&
                  editable &&
                  !locked &&
                  (!file || file.contentType.startsWith("image/")),
              );
            else {
              check(
                editable &&
                  (d.purpose === "evidence" ||
                    row.questions.some(
                      (q) => q.type === "FILE_UPLOAD" && q.id === d.purpose,
                    )),
              );
              await setSeat(user, { consent: null });
            }
            if (file) {
              const intent = await db.challengeUploadCleanup.deleteMany({
                where: { id: file.id, attempts: 0 },
              });
              check(intent.count === 1, "Upload expired. Choose the file again.");
            }
            await db.challengeAsset.create({
              data: {
                entryId: e.id,
                owner: user,
                purpose: d.purpose === "project" ? projectPurpose(e.round) : d.purpose,
                id: file?.id || randomUUID(),
                digest: file?.digest || "",
                contentType: file?.contentType || "",
              },
            });
            break;
          }
          case "ENDORSE":
          case "SAVE":
          case "SUBMIT":
            projectOpen();
            check(!e.submitted && d.project);
            if (a !== "SAVE") {
              const round = c.rounds?.[e.round - 1];
              for (const key of round?.requiredFields || [])
                check(d.project[key]?.trim(), "Complete the required field: " + key);
              check(
                !round?.declaration ||
                  (d.consent && d.acceptedDeclaration === round.declaration),
                "Confirm the current round declaration.",
              );
            }
            if (a === "ENDORSE" || (a === "SUBMIT" && e.team)) {
              check(
                e.team && d.consent && isDeepStrictEqual(e.project, d.project),
                "Save your project and have every contributor review the saved version.",
              );
              // Every intervening participant mutation, including attachment changes,
              // invalidates earlier confirmations. Private staff notes do not.
              const last = await db.challengeChange.findFirst({
                where: { entryId: e.id, action: { not: "NOTE" } },
                orderBy: { version: "desc" },
                select: { snapshot: true, action: true },
              });
              endorsements =
                last?.action === "ENDORSE" &&
                last.snapshot.termsRevision === row.competitionRevision
                  ? last.snapshot.endorsements
                  : [];
              if (a === "ENDORSE") {
                check(
                  !leader &&
                    d.project.title &&
                    d.project.ai &&
                    d.project.contributors &&
                    !endorsements.some((x) => x.actor === user),
                  "Check the saved title and disclosures or refresh your confirmation status.",
                );
                endorsements.push({ actor: user, version: e.version + 1 });
                break;
              }
              check(
                team.every(
                  (m) =>
                    m.accountId === user ||
                    endorsements.some((x) => x.actor === m.accountId),
                ),
                "Every other member must confirm this saved project and attachments before submission.",
              );
            }
            if (a === "SUBMIT") {
              validateAnswers(
                [],
                d.project.posts,
                [],
                true,
                row.postRequirements || [],
              );
              await validatePublishedChallengePosts(
                db,
                actor,
                row.postRequirements || [],
                d.project.posts,
              );
              if (!c.revisions)
                check(
                  !(await db.challengeChange.findFirst({
                    where: {
                      entryId: e.id,
                      action: "SUBMIT",
                      snapshot: { path: ["round"], equals: e.round },
                    },
                  })),
                  "This round does not allow another submission.",
                );
              check(
                leader &&
                  d.consent &&
                  d.project.title &&
                  d.project.summary &&
                  d.project.description &&
                  d.project.ai &&
                  d.project.contributors,
                "Complete the project, disclosures and consent.",
              );
              patch.submitted = true;
            }
            patch.project = d.project;
            break;
          case "RETRACT":
          case "REVISE":
            projectOpen();
            check(leader && e.submitted && (a === "RETRACT" || c.revisions));
            patch.submitted = false;
            break;
          default:
            throw denied();
        }
        if (terminal.includes(patch.state)) {
          await db.challengeSeat.updateMany({
            where: { entryId: e.id, state: "ACTIVE" },
            data: { state: "ENDED" },
          });
          await db.challengeSeat.updateMany({
            where: { entryId: e.id, state: "INVITED" },
            data: { state: "CANCELLED" },
          });
        }
        e = await db.challengeEntry.update({
          where: { id: e.id },
          data: patch,
          include,
        });
      }
      const snapshot = {
        termsRevision: row.competitionRevision,
        reason: d.message,
        state: e.state,
        revision: row.version,
        leader: e.leader,
        roster: active(e).map((m) => m.accountId),
        recipient,
        round: e.round,
      };
      if (d.requestId) {
        snapshot.requestId = d.requestId;
        snapshot.commandDigest = digest;
      }
      if (replaced) snapshot.replacedAccountId = replaced;
      if (d.consent)
        Object.assign(snapshot, {
          accepted: true,
          terms: c,
          questions: row.questions,
          postRequirements: row.postRequirements,
        });
      if (["ENDORSE", "SUBMIT"].includes(a) && c.rounds?.[e.round - 1]?.declaration)
        snapshot.acceptedDeclaration = c.rounds[e.round - 1].declaration;
      if (a === "QUALIFY") {
        snapshot.fromRound = e.round - 1;
        snapshot.requirements = c.rounds[e.round - 1];
      }
      if (endorsements) snapshot.endorsements = endorsements;
      if (a === "ENDORSE") {
        snapshot.project = e.project;
        snapshot.attachments = currentFiles(e)
          .filter((f) => f.purpose === "project")
          .map((f) => f.id);
      }
      if (a === "DECLARE") {
        snapshot.declaration = d.declaration;
        if (d.consent && c.declarations)
          snapshot.acceptedDeclaration = c.declarations;
      }
      if (a === "NOTE") snapshot.note = d.message;
      if (a === "SAVE") snapshot.project = e.project;
      if (a === "SUBMIT" || a === "REGISTER")
        Object.assign(snapshot, {
          team: e.team,
          project: e.project,
          attachments: currentFiles(e).map((f) => f.id),
          members: active(e).map((m) => ({
            id: m.accountId,
            consent: m.consent,
            declaration: m.declaration,
          })),
        });
      await db.challengeChange.create({
        data: {
          entryId: e.id,
          actor: user,
          action: a,
          version: e.version,
          snapshot,
          createdAt: now(),
        },
      });
      if (a === "DECLARE" && d.consent && user !== e.leader)
        await notify(
          db,
          e.leader,
          "declaration:" + e.id + ":" + e.version,
          "Team member completed a declaration · " + row.title,
          "/opportunities/" + row.id,
        );
      if (!["SAVE", "UPLOAD", "DETACH", "NOTE", "DECLARE"].includes(a)) {
        const ids = new Set(
          e.members
            .filter(
              (m) =>
                m.state === "ACTIVE" ||
                (terminal.includes(e.state) && m.state === "ENDED"),
            )
            .map((m) => m.accountId),
        );
        if (recipient) ids.add(recipient);
        for (const id of ids)
          await notify(
            db,
            id,
            "entry:" + e.id + ":" + e.version,
            "Challenge · " +
              (a === "CREATE" ? e.state : a).toLowerCase() +
              " · " +
              row.title,
            a === "ASSIGN" && id === recipient
              ? "/organization-workspace/" +
                  row.organizationId +
                  "/applications?challenge=" +
                  row.id
              : "/opportunities/" + row.id,
          );
      }
      return { id: e.id, version: e.version, state: e.state };
    });
  }
  return {
    participation: read,
    changeEntry: change,
    myEntries: (actor) =>
      ownerWork(actor, (db) =>
        db.challengeSeat.findMany({
          where: {
            accountId: actor.accountId,
            state: { in: ["INVITED", "ACTIVE", "ENDED"] },
            entry: {
              opportunity: {
                organization: publicOrganization,
                status: { notIn: ["DRAFT", "REMOVED"] },
              },
            },
          },
          select: {
            state: true,
            entry: {
              select: {
                team: true,
                state: true,
                submitted: true,
                opportunity: { select: { title: true, id: true } },
              },
            },
          },
          orderBy: { entry: { updatedAt: "desc" } },
          take: 100,
        }),
      ),
    async uploadEntry(actor, key, query, bytes, mime) {
      const body = parse(command, {
        ...query,
        expectedVersion: Number(query.expectedVersion),
        revision: Number(query.revision),
        action: "UPLOAD",
      });
      await scope(actor, key, null, async (db, row) => {
        if (
          !body.id ||
          !(await db.challengeSeat.findFirst({
            where: {
              entryId: body.id,
              opportunityId: row.id,
              accountId: actor.accountId,
              state: "ACTIVE",
            },
          }))
        )
          throw denied();
      });
      if (
        !Buffer.isBuffer(bytes) ||
        !bytes.length ||
        bytes.length > 5 * 1024 * 1024
      )
        throw fail(400, "Choose a supported file up to 5 MiB.");
      storage.check?.();
      const processed = await processFile(bytes, mime),
        id = randomUUID(),
        path = "applications/" + id;
      // Persist before the PUT so a crash or a lost response leaves a retry.
      await ownerWork(actor, (db) => db.challengeUploadCleanup.create({
        data: { id, retryAt: new Date(+now() + 3600000) },
      }));
      try {
        await storage.put(path, processed.bytes, processed.contentType);
        return await change(actor, key, null, body, {
          id,
          contentType: processed.contentType,
          digest: createHash("sha256").update(processed.bytes).digest("hex"),
        });
      } catch (error) {
        // Only the server-generated ID is passed to internal compensation.
        // The upload transaction still requires the original active session.
        // A committed upload consumed its intent; compensation preserves it.
        await requeueUpload(id).catch(() => {});
        throw error;
      }
    },
    async readEntryFile(actor, key, org, fileId) {
      const verify = () =>
        scope(actor, key, org, async (db, row, c, role) => {
          if (role === "COORDINATOR") throw denied();
          const asset = await db.challengeAsset.findUnique({
            where: { id: parse(identifier, fileId) },
          });
          if (!asset || !asset.contentType) throw denied();
          const e = await db.challengeEntry.findFirst({
            where: {
              ...whereFor(row.id, actor.accountId, role),
              id: asset.entryId,
            },
            include,
          });
          if (!e) throw denied();
          if (
            !view(e, actor.accountId, role, false).files?.some(
              (f) => f.id === asset.id,
            )
          ) {
            if (!asset.purpose.startsWith("project")) throw denied();
            const finals = await db.challengeChange.findMany({
              where: {
                entryId: e.id,
                action: "SUBMIT",
                snapshot: { path: ["attachments"], array_contains: [asset.id] },
              },
            });
            if (
              !finals.some((h) =>
                historicProjectFiles(e, h, actor.accountId, role).includes(
                  asset.id,
                ),
              )
            )
              throw denied();
          }
          return asset;
        });
      const asset = await verify(),
        bytes = await storage.get("applications/" + asset.id, {
          maxBytes: 5 * 1024 * 1024,
        });
      await verify();
      check(
        createHash("sha256").update(bytes).digest("hex") === asset.digest,
        "Attachment integrity check failed.",
      );
      return { bytes, contentType: asset.contentType };
    },
  };
}

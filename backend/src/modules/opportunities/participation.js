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
    "LEAVE",
    "DECLARE",
    "REGISTER",
    "RETURN",
    "APPROVE",
    "REJECT",
    "DISQUALIFY",
    "PROMOTE",
    "WITHDRAW",
    "SAVE",
    "SUBMIT",
    "REVISE",
    "RETRACT",
    "NOTE",
    "ASSIGN",
    "UPLOAD",
    "DETACH",
  ]),
  expectedVersion: version,
  revision: version,
  id: identifier.optional(),
  team: text.min(1).max(90).optional(),
  description: text.optional(),
  username: text.min(1).max(100).optional(),
  consent: z.boolean().optional(),
  message: text.max(500).optional(),
  declaration: declaration.optional(),
  project: project.optional(),
  purpose: z
    .string()
    .regex(/^(project|logo|evidence|[a-f0-9-]{36})$/i)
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
const currentFiles = (e) =>
  e.assets.filter(
    (a, i, l) =>
      l.findIndex((b) => b.owner === a.owner && b.purpose === a.purpose) ===
        i && a.contentType,
  );
function view(e, user, role, locked) {
  const seat = e.members.find((m) => m.accountId === user);
  const participant = seat?.state === "ACTIVE";
  const staff = !!role;
  const invited = seat?.state === "INVITED";
  const visible = staff || participant || seat?.state === "ENDED";
  return {
    id: e.id,
    version: e.version,
    team: e.team,
    description: e.description,
    state: e.state,
    round: e.round,
    submitted: e.submitted,
    leader: participant && e.leader === user,
    invited,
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
        ...((staff && !["DRAFT", "WAITLIST"].includes(e.state)) ||
        m.accountId === user
          ? { declaration: m.declaration }
          : {}),
      })),
    ...(visible
      ? {
          project: participant || e.submitted ? e.project : undefined,
          message: e.message,
          files: currentFiles(e)
            .filter(
              (a) =>
                a.purpose === "logo" ||
                (a.purpose === "project" && (participant || e.submitted)) ||
                a.owner === user ||
                (staff && !["DRAFT", "WAITLIST"].includes(e.state)),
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
              createdAt: h.createdAt,
              ...(staff && h.action === "NOTE"
                ? { note: h.snapshot.note }
                : {}),
              ...(h.action === "SUBMIT"
                ? { project: h.snapshot.project, revision: h.snapshot.revision }
                : {}),
            })),
        }
      : {}),
  };
}
export function participation({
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
    const { page, state, name, start, end } = parse(
      z.strictObject({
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
      const entries = await db.challengeEntry.findMany({
        where,
        include: {
          ...include,
          history: { orderBy: { version: "desc" }, take: 30 },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: 11,
        skip: (page - 1) * 10,
      });
      const counts = role
        ? await db.challengeEntry.groupBy({
            by: ["state", "submitted"],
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
      }
      return {
        challenge: role
          ? {
              id: row.id,
              title: row.title,
              version: row.version,
              status: row.status,
              questions: row.questions,
              postRequirements: row.postRequirements,
              details: { competition: c },
            }
          : undefined,
        items: entries.slice(0, 10).map((e) => view(e, user, role, locked)),
        more: entries.length > 10,
        role,
        locked,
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
      check(
        row.version === d.revision,
        "Competition terms changed. Reload and review the new version.",
      );
      check(
        row.status === "PUBLISHED" && time < +row.deadline,
        "The competition is closed or paused.",
      );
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
      let e, recipient;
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
            state: (await capacity()) ? "DRAFT" : "WAITLIST",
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
        check(!terminal.includes(e.state) && d.expectedVersion === e.version);
        const mine = e.members.find((m) => m.accountId === user);
        const leader = e.leader === user && !staff;
        const team = active(e);
        const editable = ["DRAFT", "RETURNED", "WAITLIST"].includes(e.state);
        const ready = team.every((m) => m.consent === row.version);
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
          "NOTE",
          "ASSIGN",
        ];
        if (role === "COORDINATOR" || staff !== managerActions.includes(a))
          throw denied();
        if (!staff) {
          if (["ACCEPT", "DECLINE"].includes(a)) {
            if (mine?.state !== "INVITED") throw denied();
          } else if (mine?.state !== "ACTIVE") throw denied();
          if (!["WITHDRAW", "LEAVE", "DECLINE"].includes(a)) await eligible();
        }
        const deadline = c.rounds?.[e.round - 1]?.deadline;
        const projectOpen = () =>
          check(
            e.round === 1 &&
              e.state === "APPROVED" &&
              ready &&
              validTeam &&
              (!c.submitFrom ||
                time >= Date.parse(instant(c.submitFrom, c.zone))) &&
              (!deadline || time < Date.parse(instant(deadline, c.zone))),
            "Check approval, member consent and the round submission window.",
          );
        switch (a) {
          case "INVITE": {
            check(leader && e.team && editable && !locked && d.username);
            const account = await db.account.findFirst({
              where: {
                username: d.username.toLowerCase(),
                emailVerifiedAt: { not: null },
              },
              select: { id: true },
            });
            if (!account || account.id === user) throw denied();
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
            if (old)
              await setSeat(recipient, {
                state: "INVITED",
                consent: null,
                declaration: {},
              });
            else
              await db.challengeSeat.create({
                data: {
                  accountId: recipient,
                  entryId: e.id,
                  opportunityId,
                  state: "INVITED",
                },
              });
            break;
          }
          case "ACCEPT":
          case "DECLINE":
            check(!locked && editable);
            if (a === "ACCEPT")
              check(
                d.consent && team.length < c.maxTeam,
                "Accept the rules and check team capacity.",
              );
            await db.challengeSeat.update({
              where: seatKey(e.id),
              data: { state: a === "ACCEPT" ? "ACTIVE" : "DECLINED" },
            });
            break;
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
            check(d.declaration && (editable || mine.consent !== row.version));
            if (!editable)
              check(
                d.consent &&
                  JSON.stringify(d.declaration.answers) ===
                    JSON.stringify(mine.declaration.answers) &&
                  d.declaration.statement === mine.declaration.statement &&
                  d.declaration.contribution === mine.declaration.contribution,
                "Only renewed consent is allowed on a reviewed entry.",
              );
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
            await setSeat(user, {
              consent: d.consent ? row.version : null,
              declaration: d.declaration,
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
              where: { username: d.username.toLowerCase() },
              select: { id: true },
            });
            check(
              reviewer &&
                (await access(db, { accountId: reviewer.id }, row)) ===
                  "REVIEWER",
              "Assign an existing competition eligibility reviewer.",
            );
            patch.reviewer = recipient = reviewer.id;
            break;
          }
          case "PROMOTE":
            check(
              admin && e.state === "WAITLIST" && (await capacity()),
              "No available place.",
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
            if (a === "APPROVE") check(validTeam && ready);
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
            await db.challengeAsset.create({
              data: {
                entryId: e.id,
                owner: user,
                purpose: d.purpose,
                id: file?.id || randomUUID(),
                digest: file?.digest || "",
                contentType: file?.contentType || "",
              },
            });
            break;
          }
          case "SAVE":
          case "SUBMIT":
            projectOpen();
            check(!e.submitted && d.project);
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
                    where: { entryId: e.id, action: "SUBMIT" },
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
        reason: d.message,
        state: e.state,
        revision: row.version,
        leader: e.leader,
        roster: active(e).map((m) => m.accountId),
        recipient,
        round: e.round,
      };
      if (d.consent)
        Object.assign(snapshot, {
          accepted: true,
          terms: c,
          questions: row.questions,
          postRequirements: row.postRequirements,
        });
      if (a === "DECLARE") snapshot.declaration = d.declaration;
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
      const processed = await processFile(bytes, mime),
        id = randomUUID(),
        path = "applications/" + id;
      try {
        await storage.put(path, processed.bytes, processed.contentType);
        return await change(actor, key, null, body, {
          id,
          contentType: processed.contentType,
          digest: createHash("sha256").update(processed.bytes).digest("hex"),
        });
      } catch (error) {
        if (!(await storageReference(id)))
          await storage.delete(path).catch(() => {});
        throw error;
      }
      async function storageReference(id) {
        return ownerWork(actor, (db) =>
          db.challengeAsset.findUnique({ where: { id } }),
        );
      }
    },
    async readEntryFile(actor, key, org, fileId) {
      const verify = () =>
        scope(actor, key, org, async (db, row, c, role) => {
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
          if (
            !e ||
            !view(e, actor.accountId, role, false).files?.some(
              (f) => f.id === asset.id,
            )
          )
            throw denied();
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

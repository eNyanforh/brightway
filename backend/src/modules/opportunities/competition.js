import { z } from "zod";
import { Prisma } from "@prisma/client";
import { fail } from "../network/network.schema.js";
import { parse, identifier, version } from "./opportunity.schema.js";
import {
  roles,
  instant,
  phase,
  validateCompetition,
} from "../../../../shared/competition.mjs";
const manage = "organization.opportunities.manage";
const orgPath = (id) => "/organization-workspace/" + id + "/opportunities";
const denied = () =>
  fail(403, "This competition action is unavailable to your role.");
const conflict = () =>
  fail(409, "The challenge changed. Refresh before continuing.");
const buffer = z.strictObject({
  expectedVersion: version,
  draft: z.record(z.string(), z.unknown()).nullable(),
});
const command = z.strictObject({
  expectedVersion: version,
  action: z.enum([
    "ASSIGN",
    "REVOKE",
    "REQUEST",
    "RETURN",
    "CLOSE_REGISTRATION",
    "OPEN_REGISTRATION",
    "EXTEND",
    "ANNOUNCE",
  ]),
  announcement: z.string().trim().min(1).max(150).regex(/^[^\u0000-\u001f\u007f]*$/).optional(),
  role: z.enum(Object.keys(roles)).optional(),
  username: z.string().trim().min(1).max(100).optional(),
  deadline: z.iso.datetime().optional(),
});
export async function notify(db, recipientId, eventKey, title, href) {
  // Match reminder eligibility in the insert itself, including host notices.
  await db.$executeRaw`INSERT INTO "PlatformNotification"
    (id,"recipientId","eventKey",kind,title,href)
    SELECT gen_random_uuid()::text,recipient.id,${"challenge:" + eventKey},
      'CHALLENGE',${title.slice(0, 200)},${href}
    FROM "Account" recipient
    WHERE recipient.id=${recipientId} AND recipient.status='ACTIVE'
    ON CONFLICT ("recipientId","eventKey") DO NOTHING`;
}
export async function hosts(db, org, key, title) {
  const recipients = await db.organizationMembership.findMany({
    where: { organizationId: org, enabled: true, role: "PRIMARY_ADMIN" },
  });
  for (const r of recipients)
    await notify(db, r.accountId, key, title, orgPath(org));
}
export async function access(db, actor, row) {
  const accountId = actor.accountId;
  const admin = await db.organizationMembership.findFirst({
    where: {
      organizationId: row.organizationId,
      accountId,
      role: "PRIMARY_ADMIN",
      enabled: true,
    },
  });
  const assignment = await db.competitionMember.findUnique({
    where: { opportunityId_accountId: { opportunityId: row.id, accountId } },
  });
  if (
    await db.opportunityApplication.findFirst({
      where: { opportunityId: row.id, applicantId: accountId },
    })
  )
    throw denied();
  if (row.details?.competition?.participation && await db.challengeSeat.findFirst({where:{opportunityId:row.id, accountId, state:"ACTIVE"}})) throw denied();
  if (admin) return "ADMIN";
  if (assignment) return assignment.role;
  return null;
}
export async function requireManager(db, actor, row, action) {
  const role = await access(db, actor, row);
  if (
    !["ADMIN", "MANAGER"].includes(role) &&
    !(
      role === "COORDINATOR" &&
      ["PAUSED", "CLOSE_REGISTRATION", "OPEN_REGISTRATION"].includes(action)
    )
  )
    throw denied();
  if (
    row.approvalBy &&
    !["PUBLISHED", "RETURN", "REVOKE", "REPLAY"].includes(action)
  )
    throw fail(
      409,
      "Return the pending request before changing the challenge.",
    );
  if (action === "PUBLISHED" && row.details?.competition?.approval) {
    if (row.approvalBy) {
      const requester = await db.organizationMembership.findFirst({
        where: {
          organizationId: row.organizationId,
          accountId: row.approvalBy,
          enabled: true,
          account: { status: "ACTIVE", emailVerifiedAt: { not: null } },
        },
      });
      if (
        !requester ||
        (requester.role !== "PRIMARY_ADMIN" &&
          (!requester.permissions.includes(manage) ||
            !(await db.competitionMember.findFirst({
              where: {
                opportunityId: row.id,
                accountId: row.approvalBy,
                role: "MANAGER",
              },
            }))))
      )
        throw fail(
          409,
          "The requester no longer has publication access. Return the request for revision.",
        );
    }
    if (
      !row.approvalBy ||
      role !== "ADMIN" ||
      row.approvalBy === actor.accountId ||
      row.authorId === actor.accountId
    )
      throw fail(
        403,
        "Publication requires an independent primary administrator and a submitted request.",
      );
  }
  if (
    action === "REMOVED" &&
    !["CANCELLED", "CLOSED", "DRAFT"].includes(row.status)
  )
    throw fail(409, "Close or cancel before archiving.");
}
export async function record(db, actor, id, action, now, extra = {}) {
  const row = await db.opportunity.findUniqueOrThrow({ where: { id } });
  if (row.type !== "CHALLENGE") return;
  const { inputHash, requestKey, ...snapshot } = row;
  if (action === "CREATE") {
    const member = await db.organizationMembership.findFirst({
      where: {
        organizationId: row.organizationId,
        accountId: actor.accountId,
        enabled: true,
      },
    });
    if (member?.role === "STAFF")
      await db.competitionMember.create({
        data: {
          opportunityId: id,
          accountId: actor.accountId,
          role: "MANAGER",
        },
      });
  }
  snapshot.collaborators = await db.opportunityCollaborator.findMany({
    where: { opportunityId: id },
    select: { organizationId: true, state: true },
    orderBy: { organizationId: "asc" },
  });
  await db.competitionEvent.create({
    data: {
      opportunityId: id,
      actorId: actor.accountId,
      version: row.version,
      action,
      createdAt: now(),
      snapshot: JSON.parse(JSON.stringify({ ...snapshot, ...extra })),
    },
  });
  const key = id + ":" + row.version;
  if (
    ["PUBLISHED", "RETURN"].includes(action) &&
    extra.requester &&
    extra.requester !== actor.accountId
  )
    await notify(
      db,
      extra.requester,
      key,
      action === "RETURN"
        ? "Challenge returned for revision"
        : "Challenge publication approved",
      orgPath(row.organizationId),
    );
  if (["REQUEST", "PUBLISHED", "RETURN"].includes(action))
    await hosts(
      db,
      row.organizationId,
      key,
      "Challenge " + action.toLowerCase() + " · " + row.title,
    );
  if (
    [
      "PUBLISHED",
      "PAUSED",
      "CANCELLED",
      "CLOSED",
      "EXTEND",
      "EDIT",
      "CLOSE_REGISTRATION",
      "OPEN_REGISTRATION",
    ].includes(action)
  ) {
    const title = {
      PUBLISHED: "Challenge published",
      PAUSED: "Challenge paused",
      CANCELLED: "Challenge cancelled",
      CLOSED: "Submissions closed",
      EXTEND: "Deadline extended",
      EDIT: "Challenge terms changed. Review the latest rules",
      CLOSE_REGISTRATION: "Registration closed",
      OPEN_REGISTRATION: "Registration reopened",
    }[action];
    if(row.details?.competition?.participation) await db.$executeRaw`INSERT INTO "PlatformNotification"(id,"recipientId","eventKey",kind,title,href)
 SELECT gen_random_uuid()::text,s."accountId",${"challenge:"+key},'CHALLENGE',${(title+" · "+row.title).slice(0,200)},'/opportunities/'||s."opportunityId"
 FROM "ChallengeSeat" s JOIN "Account" recipient ON recipient.id=s."accountId" AND recipient.status='ACTIVE'
 WHERE s."opportunityId"=${id} AND s.state='ACTIVE'
 ON CONFLICT ("recipientId","eventKey") DO NOTHING`;
    await db.$executeRaw`INSERT INTO "PlatformNotification"(id,"recipientId","eventKey",kind,title,href)
 SELECT gen_random_uuid()::text,a."applicantId",${"challenge:" + key},'CHALLENGE',${(title + " · " + row.title).slice(0, 200)},'/applications/'||a.id
 FROM "OpportunityApplication" a JOIN "Account" recipient ON recipient.id=a."applicantId" AND recipient.status='ACTIVE'
 WHERE a."opportunityId"=${id} AND a.status!='WITHDRAWN'
 ON CONFLICT ("recipientId","eventKey") DO NOTHING`;
  }
}
export async function entry(db, row, actor, previous, data, now) {
  const c = row.details?.competition;
  if (!c) return;
  const accountId = actor.accountId;
  const assigned = await db.competitionMember.findFirst({
    where: { opportunityId: row.id, accountId },
  });
  if (
    (assigned && assigned.role !== "INVITEE") ||
    (await db.organizationMembership.findFirst({
      where: { organizationId: row.organizationId, accountId, enabled: true },
    }))
  )
    throw denied();
  if (c.access === "Invitation only" && assigned?.role !== "INVITEE")
    throw fail(403, "An invitation is required.");
  const time = +now();
  if (c.opens && time < Date.parse(instant(c.opens, c.zone)))
    throw fail(409, "Registration has not opened.");
  if (
    !previous &&
    (row.registrationClosed ||
      (c.registerBy && time >= Date.parse(instant(c.registerBy, c.zone))))
  )
    throw fail(409, "Registration has closed.");
  if (data.action === "SUBMIT") {
    if (c.submitFrom && time < Date.parse(instant(c.submitFrom, c.zone)))
      throw fail(409, "Submissions have not opened.");
    if (data.competitionConsent !== row.version)
      throw fail(409, "Read and accept the current competition terms.");
  }
  if (
    !previous &&
    c.limit &&
    (await db.opportunityApplication.count({
      where: { opportunityId: row.id, status: { not: "WITHDRAWN" } },
    })) >= c.limit
  )
    throw fail(409, "Registration capacity reached.");
}
export function competitions({
  organizationWork,
  lockOpportunity,
  audit,
  now,
}) {
  return {
    competitionBuffer(actor, org, body) {
      return organizationWork(actor, org, manage, async (db) => {
        const key = { organizationId: org, authorId: actor.accountId },
          where = { organizationId_authorId: key };
        const prior = await db.competitionBuffer.findUnique({ where });
        if (body === undefined)
          return prior
            ? { version: prior.version, payload: prior.payload }
            : { version: 0, payload: null };
        const { draft, expectedVersion } = parse(buffer, body);
        if ((prior?.version || 0) !== expectedVersion) throw conflict();
        if (
          draft &&
          (draft.type !== "CHALLENGE" || JSON.stringify(draft).length > 80000)
        )
          throw fail(400, "Invalid or oversized challenge draft.");
        const payload = draft ?? Prisma.DbNull;
        return db.competitionBuffer.upsert({
          where,
          create: { ...key, payload },
          update: { payload, version: { increment: 1 } },
          select: { version: true },
        });
      });
    },
    competition(actor, org, id, body, before) {
      return organizationWork(actor, org, manage, async (db) => {
        parse(identifier, id);
        await lockOpportunity(db, id);
        const row = await db.opportunity.findFirst({
          where: { id, organizationId: org, type: "CHALLENGE" },
        });
        if (!row) throw denied();
        const role = await access(db, actor, row);
        if (!["ADMIN", "MANAGER", "COORDINATOR"].includes(role)) throw denied();
        const where = { opportunityId: id };
        const registered = row.details?.competition?.participation ? await db.challengeEntry.count({where:{...where,state:{in:["DRAFT","PENDING","RETURNED","APPROVED"]}}}) : await db.opportunityApplication.count({
          where: { ...where, status: { not: "WITHDRAWN" } },
        });
        if (body === undefined) {
          const cursor =
            before === undefined
              ? undefined
              : parse(
                  z
                    .string()
                    .regex(/^[1-9]\d{0,9}$/)
                    .transform(Number)
                    .pipe(version),
                  before,
                );
          const history = await db.competitionEvent.findMany({
            where: cursor ? { ...where, version: { lt: cursor } } : where,
            orderBy: { version: "desc" },
            take: 11,
          });
          const members = await db.competitionMember.findMany({ where });
          const names = await db.account.findMany({
            where: { id: { in: members.map((m) => m.accountId) } },
            select: { id: true, username: true },
          });
          return {
            role,
            registered,
            phase: phase(row, +now()),
            members: members.map((m) => ({
              role: m.role,
              username: names.find((n) => n.id === m.accountId)?.username,
            })),
            history: history.slice(0, 10),
            nextBefore: history.length > 10 ? history[9].version : null,
          };
        }
        const {
          expectedVersion,
          action,
          username,
          role: next,
          announcement,
          deadline,
        } = parse(command, body);
        if (
          row.version !== expectedVersion ||
          row.status === "REMOVED" ||
          (row.status === "CANCELLED" && action !== "REVOKE")
        )
          throw conflict();
        await requireManager(db, actor, row, action);
        const data = { version: { increment: 1 } };
        let delivered;
        if (action === "ANNOUNCE") {
          if (!row.details?.competition?.participation || row.status !== "PUBLISHED")
            throw conflict();
          if (!announcement) throw fail(400, "Write an announcement first.");
          const key = "challenge:announcement:" + id + ":" + (expectedVersion + 1);
          delivered = await db.$executeRaw`INSERT INTO "PlatformNotification"
            (id,"recipientId","eventKey",kind,title,href)
            SELECT gen_random_uuid()::text,seat."accountId",${key},'CHALLENGE',
              ${announcement} || ' · ' || left(o.title, 44),'/opportunities/'||o.id
            FROM "ChallengeEntry" e
            JOIN "ChallengeSeat" seat ON seat."entryId"=e.id AND seat.state='ACTIVE'
            JOIN "Opportunity" o ON o.id=e."opportunityId"
            JOIN "Account" a ON a.id=seat."accountId" AND a.status='ACTIVE'
            WHERE o.id=${id} AND e.state='APPROVED'
            AND (o.details->'competition'->>'access'='Public' OR EXISTS(
              SELECT FROM "CompetitionMember" m WHERE m."opportunityId"=o.id
              AND m."accountId"=seat."accountId" AND m.role='INVITEE'))
            ON CONFLICT ("recipientId","eventKey") DO NOTHING`;
          if (!delivered) throw fail(409, "No approved participants can receive this update.");
        } else if (["ASSIGN", "REVOKE"].includes(action)) {
          if (role !== "ADMIN" || !username) throw denied();
          const user = await db.account.findFirst({
            where: { username: { equals: username, mode: "insensitive" } },
          });
          if (
            !user ||
            user.id === actor.accountId ||
            (user.id === row.authorId &&
              action === "ASSIGN" &&
              next !== "MANAGER")
          )
            throw denied();
          const accountId = user.id,
            key = { opportunityId_accountId: { ...where, accountId } };
          if (action === "REVOKE") {
            if (row.approvalBy === accountId) data.approvalBy = null;
            if (
              !(
                await db.competitionMember.deleteMany({
                  where: { ...where, accountId },
                })
              ).count
            )
              throw conflict();
          } else {
            if (!next || user.status !== "ACTIVE") throw denied();
            if(next!=="INVITEE" && row.details?.competition?.participation && await db.challengeSeat.findFirst({where:{...where,accountId,state:"ACTIVE"}}))throw denied();
            const member = await db.organizationMembership.findFirst({
              where: { organizationId: org, accountId, enabled: true },
            });
            if (
              next === "INVITEE"
                ? member
                : !member ||
                  member.role === "PRIMARY_ADMIN" ||
                  (await db.opportunityApplication.findFirst({
                    where: { ...where, applicantId: accountId },
                  }))
            )
              throw denied();
            if (
              (["MANAGER", "COORDINATOR"].includes(next) &&
                !member.permissions.includes(manage)) ||
              (next === "REVIEWER" &&
                !member.permissions.includes(
                  "organization.applications.review",
                ))
            )
              throw denied();
            await db.competitionMember.upsert({
              where: key,
              create: { ...where, accountId, role: next },
              update: { role: next },
            });
          }
          await notify(
            db,
            accountId,
            id + ":" + row.version + ":role",
            action === "REVOKE"
              ? "Challenge access removed"
              : "Challenge assignment · " + roles[next],
            action === "REVOKE"
              ? "/opportunities"
              : next === "INVITEE" && row.status === "PUBLISHED"
                ? "/opportunities/" + id
                : next === "REVIEWER"
                  ? "/organization-workspace/" + org + "/applications"
                  : ["MANAGER", "COORDINATOR"].includes(next)
                    ? orgPath(org)
                    : "/opportunities",
          );
        } else if (action === "REQUEST" || action === "RETURN") {
          if (
            !row.details?.competition?.approval ||
            !["DRAFT", "PAUSED"].includes(row.status) ||
            Boolean(row.approvalBy) !== (action === "RETURN")
          )
            throw conflict();
          if (
            action === "REQUEST" &&
            !(await db.organizationMembership.findFirst({
              where: {
                organizationId: org,
                role: "PRIMARY_ADMIN",
                enabled: true,
                accountId: { notIn: [row.authorId, actor.accountId] },
              },
            }))
          )
            throw fail(
              409,
              "An independent primary administrator is required. Return to the editor or ask a staff publisher to submit.",
            );
          data.approvalBy = action === "REQUEST" ? actor.accountId : null;
        } else {
          if (row.status !== "PUBLISHED" || row.deadline <= now())
            throw conflict();
          if (action === "EXTEND") {
            if (!deadline || Date.parse(deadline) <= +row.deadline)
              throw fail(400, "Choose a later deadline.");
            const issue = validateCompetition(
              row.details?.competition,
              deadline,
              row.prizes,
            );
            if (issue) throw fail(400, issue);
            data.deadline = new Date(deadline);
          } else {
            if (
              !row.details?.competition ||
              row.registrationClosed === (action === "CLOSE_REGISTRATION")
            )
              throw conflict();
            if (
              row.details.competition.registerBy &&
              Date.parse(
                instant(
                  row.details.competition.registerBy,
                  row.details.competition.zone,
                ),
              ) <= +now()
            )
              throw fail(409, "Edit the scheduled registration cutoff first.");
            data.registrationClosed = action === "CLOSE_REGISTRATION";
          }
        }
        await db.opportunity.update({ where: { id }, data });
        await record(db, actor, id, action, now, {
          username,
          assignedRole: next,
          ...(action === "ANNOUNCE" ? { announcement, delivered } : {}),
          requester: action === "RETURN" ? row.approvalBy : undefined,
        });
        await audit(db, actor, org, "CHALLENGE_" + action, id, {
          version: expectedVersion + 1,
          ...(action === "ANNOUNCE" ? { delivered } : {}),
        });
        return { version: expectedVersion + 1 };
      });
    },
  };
}

export async function processCompetitions(db, time = new Date()) {
  const horizon = new Date(+time + 86400000);
  await db.$executeRaw`INSERT INTO "PlatformNotification"(id,"recipientId","eventKey",kind,title,href)
 SELECT gen_random_uuid()::text,t.recipient,'competition:'||t.kind||':'||o.id||':'||t.due::text,'CHALLENGE',t.kind||' closes within 24 hours · '||left(o.title,140),t.href
 FROM "Opportunity" o JOIN "Organization" org ON org.id=o."organizationId"
 CROSS JOIN LATERAL (
 SELECT a."applicantId" recipient,'Submission' kind,o.deadline due,'/applications/'||a.id href
 FROM "OpportunityApplication" a WHERE a."opportunityId"=o.id AND a.status='DRAFT' AND (coalesce(o.details->'competition'->>'access','Public')='Public' OR EXISTS(SELECT FROM "CompetitionMember" m WHERE m."opportunityId"=o.id AND m."accountId"=a."applicantId" AND m.role='INVITEE')) AND o.deadline<=${horizon}
 UNION ALL
 SELECT seat."accountId",CASE WHEN e.state='APPROVED' THEN 'Submission' ELSE 'Registration' END,
 CASE WHEN e.state='APPROVED' THEN o.deadline ELSE o."competitionCutoff" END,'/opportunities/'||o.id
 FROM "ChallengeSeat" seat JOIN "ChallengeEntry" e ON e.id=seat."entryId"
 WHERE seat."opportunityId"=o.id AND seat.state='ACTIVE'
 AND ((e.state='APPROVED' AND e.round=1 AND NOT e.submitted AND o.deadline<=${horizon})
 OR (e.state IN ('DRAFT','RETURNED') AND NOT o."registrationClosed" AND o."competitionCutoff">${time} AND o."competitionCutoff"<=${horizon}))
 AND (o.details->'competition'->>'access'='Public' OR EXISTS(SELECT FROM "CompetitionMember" m WHERE m."opportunityId"=o.id AND m."accountId"=seat."accountId" AND m.role='INVITEE'))
 UNION ALL
 SELECT s."accountId",'Registration',o."competitionCutoff",'/opportunities/'||o.id
 FROM "OpportunitySave" s WHERE s."opportunityId"=o.id AND NOT o."registrationClosed" AND o."competitionCutoff">${time} AND o."competitionCutoff"<=${horizon}
 AND NOT EXISTS(SELECT FROM "OpportunityApplication" a WHERE a."opportunityId"=o.id AND a."applicantId"=s."accountId")
 AND NOT EXISTS(SELECT FROM "ChallengeSeat" cs WHERE cs."opportunityId"=o.id AND cs."accountId"=s."accountId" AND cs.state='ACTIVE')
 AND (o.details->'competition'->>'access'='Public' OR EXISTS(SELECT FROM "CompetitionMember" m WHERE m."opportunityId"=o.id AND m."accountId"=s."accountId" AND m.role='INVITEE'))
 ) t JOIN "Account" recipient ON recipient.id=t.recipient AND recipient.status='ACTIVE'
 WHERE o.type='CHALLENGE' AND o.status='PUBLISHED' AND o.deadline>${time} AND org.status='ACTIVE' AND org."profileReadyAt" IS NOT NULL AND org."profileSetupStep"=5 AND org."profilePhotoId" IS NOT NULL AND org.username IS NOT NULL
 AND EXISTS(SELECT FROM "OrganizationRequest" rq WHERE rq.id=org."requestId" AND rq.status='APPROVED')
 AND (o.deadline<=${horizon} OR o."competitionCutoff" BETWEEN ${time} AND ${horizon})
 ON CONFLICT ("recipientId","eventKey") DO NOTHING`;
  // Later rounds have their own local cutoffs, after the initial listing closes.
  await db.$executeRaw`INSERT INTO "PlatformNotification"(id,"recipientId","eventKey",kind,title,href)
 SELECT gen_random_uuid()::text,seat."accountId",
   'competition:Round:'||o.id||':'||e.round||':'||r.due::text,
   'CHALLENGE','Round '||e.round||' closes within 24 hours · '||left(o.title,140),
   '/opportunities/'||o.id
 FROM "ChallengeEntry" e
 JOIN "ChallengeSeat" seat ON seat."entryId"=e.id AND seat.state='ACTIVE'
 JOIN "Account" recipient ON recipient.id=seat."accountId" AND recipient.status='ACTIVE'
 JOIN "Opportunity" o ON o.id=e."opportunityId"
 JOIN "Organization" org ON org.id=o."organizationId"
 CROSS JOIN LATERAL (SELECT o.details->'competition' AS config) c
 CROSS JOIN LATERAL (SELECT
   ((c.config->'rounds'->(e.round-1)->>'deadline')::timestamp
    AT TIME ZONE (c.config->>'zone')) AT TIME ZONE 'UTC' AS due) r
 WHERE e.round>1 AND e.state='APPROVED' AND NOT e.submitted
 AND o.type='CHALLENGE' AND o.status='PUBLISHED' AND c.config->>'participation'='true'
 AND r.due>${time} AND r.due<=${horizon}
 AND org.status='ACTIVE' AND org."profileReadyAt" IS NOT NULL AND org."profileSetupStep"=5
 AND org."profilePhotoId" IS NOT NULL AND org.username IS NOT NULL
 AND EXISTS(SELECT FROM "OrganizationRequest" rq WHERE rq.id=org."requestId" AND rq.status='APPROVED')
 AND (c.config->>'access'='Public' OR EXISTS(
   SELECT FROM "CompetitionMember" m WHERE m."opportunityId"=o.id
   AND m."accountId"=seat."accountId" AND m.role='INVITEE'))
 ON CONFLICT ("recipientId","eventKey") DO NOTHING`;
}

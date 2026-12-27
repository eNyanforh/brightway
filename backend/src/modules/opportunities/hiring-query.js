import { z } from "zod";
import { parse } from "./opportunity.schema.js";
import { fail } from "../network/network.schema.js";
import { jobLabels, allocatedStages, managers } from "../../../../shared/job-pipeline.mjs";

const filters = z.strictObject({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  start: z.iso.date().optional(),
  end: z.iso.date().optional(),
  application: z.uuid().optional(),
  job: z.string().min(1).max(100).optional(),
  tab: z
    .enum(["All", "Reserve", "Interviews", "Assessments", "Approvals", "Offers", "Hires", "Comparison"])
    .default("All"),
});
const percent = (n, d) => (d ? Math.round((n / d) * 10000) / 100 + "%" : "—");
const limit = 25;

export async function hiringPage(db, org, member, me, input, team, staffRole) {
  const { page, job, tab, start, end, application } = parse(filters, input);
  if (start && end && start > end) throw fail(400, "Check the submission date range.");
  const jobs = await db.opportunity.findMany({
    where: {
      organizationId: org,
      type: "JOB",
      applications: { none: { applicantId: me, submittedAt: { not: null } } },
      ...(member.role === "PRIMARY_ADMIN" ? {} : { jobTeam: { some: { membershipId: member.id } } }),
    },
    select: { id: true, title: true, jobTeam: team },
    orderBy: [{ title: "asc" }, { id: "asc" }],
  });
  const visible = jobs
    .map((j) => ({ id: j.id, title: j.title, role: staffRole(j, member) }))
    .filter((j) => j.role && j.role !== "SCREENING_REVIEWER");
  const scope = visible.filter((j) => !job || j.id === job);
  const from = start ? new Date(start) : null,
    until = end ? new Date(+new Date(end) + 86400000) : null;
  const ids = scope.map((j) => j.id),
    roles = scope.map((j) => j.role);
  const rows = ids.length
    ? await db.$queryRaw`
    WITH scoped AS (
      SELECT a.id,a."submittedAt",a."jobStage" stage,t.role,c.data,c.starts,
        c.data->'rounds'->-1 AS last,c.data->'offer' AS offer
      FROM unnest(${ids}::text[],${roles}::text[]) t(id,role)
      JOIN "OpportunityApplication" a ON a."opportunityId"=t.id
      LEFT JOIN "JobCase" c ON c."applicationId"=a.id
      WHERE a."submittedAt" IS NOT NULL AND a."jobStage" IS NOT NULL
      AND (${application}::text IS NULL OR a.id=${application})
      AND (${from}::timestamp IS NULL OR a."submittedAt">=${from})
      AND (${until}::timestamp IS NULL OR a."submittedAt"<${until})
    ), filtered AS (
      SELECT *,CASE WHEN ${tab}='Comparison' THEN
       (SELECT avg((v->>'total')::numeric) FROM jsonb_array_elements(data->'rounds') r,
        jsonb_each(r->'reviews') e(k,v) WHERE v->>'final'='true') END score
      FROM scoped WHERE
      (role!='INTERVIEWER' OR EXISTS (SELECT FROM jsonb_array_elements(data->'rounds') r WHERE r->'panel' ? ${me}))
      AND (role!='OFFER_APPROVER' OR offer->>'status' IN ('Pending','Approved'))
      AND CASE ${tab}
        WHEN 'Reserve' THEN data->>'reserve'='true'
        WHEN 'Interviews' THEN stage='INTERVIEW_SCHEDULED' AND (role!='INTERVIEWER' OR last->'panel' ? ${me})
        WHEN 'Assessments' THEN stage='INTERVIEW_COMPLETED' AND last->'panel' ? ${me}
          AND (last->'reviews'->${me}::text->>'final') IS DISTINCT FROM 'true'
        WHEN 'Approvals' THEN role IN ('PRIMARY_ADMIN','OFFER_APPROVER') AND offer->>'status'='Pending'
          AND (offer->>'independent'='false' OR (${me} IS DISTINCT FROM offer->>'author'
           AND ${me} IS DISTINCT FROM offer->>'proposer' AND ${me} IS DISTINCT FROM data->>'selector'))
        WHEN 'Offers' THEN role IN ('PRIMARY_ADMIN','HIRING_MANAGER','OFFER_APPROVER') AND offer IS NOT NULL
        WHEN 'Hires' THEN stage='HIRED'
        WHEN 'Comparison' THEN role IN ('PRIMARY_ADMIN','HIRING_MANAGER')
        ELSE true END
    )
    SELECT id FROM filtered WHERE ${tab}!='Comparison' OR score IS NOT NULL
    ORDER BY score DESC NULLS LAST, CASE WHEN ${tab}='Interviews' THEN starts END,
      "submittedAt" DESC,id LIMIT 26 OFFSET ${(page - 1) * limit}`
    : [];
  const managed = scope.filter((j) => managers.includes(j.role)).map((j) => j.id);
  return {
    ids: rows.slice(0, limit).map((r) => r.id),
    jobs: visible,
    more: rows.length > limit,
    page,
    summary: !application && managed.length ? await metrics(db, managed, from, until) : null,
  };
}

async function metrics(db, ids, from, until) {
  const [s] = await db.$queryRaw`
    WITH all_rows AS MATERIALIZED (
      SELECT id,"opportunityId" job,"submittedAt" submitted,"jobStage" stage
      FROM "OpportunityApplication" WHERE "opportunityId"=ANY(${ids}::text[])
      AND "submittedAt" IS NOT NULL AND "jobStage" IS NOT NULL
    ), cohort AS MATERIALIZED (
      SELECT * FROM all_rows WHERE (${from}::timestamp IS NULL OR submitted>=${from})
        AND (${until}::timestamp IS NULL OR submitted<${until})
    ), represented AS (SELECT DISTINCT job FROM cohort),
    stages AS (SELECT stage,count(*) n FROM cohort GROUP BY stage),
    screening AS (
      SELECT a.id,a.submitted,min(e."createdAt") FILTER(WHERE e."jobStage"='SHORTLISTED') shortlisted,
       bool_or(e."jobStage"='SCREENING') screened,
       bool_or(e."jobStage"='REJECTED') rejected
      FROM cohort a JOIN "OpportunityApplicationEvent" e ON a.id=e."applicationId" GROUP BY a.id,a.submitted
    ), rounds AS (
      SELECT a.id,r FROM cohort a JOIN "JobCase" c ON a.id=c."applicationId",
      jsonb_array_elements(c.data->'rounds') r
    ), attended AS (SELECT * FROM rounds WHERE r->>'status'='Completed'),
    events AS (
      SELECT a.id,e.action,e."createdAt"-a.submitted elapsed FROM cohort a JOIN "HiringRecord" e ON a.id=e."applicationId"
    )
    SELECT (SELECT jsonb_object_agg(stage,n) FROM stages) stages,
      (SELECT sum(coalesce(o."jobCapacity",(o.details->>'vacancies')::int))::int FROM represented JOIN "Opportunity" o ON job=o.id) capacity,
      (SELECT count(*)::int FROM all_rows JOIN represented USING(job) WHERE stage::text=ANY(${allocatedStages}::text[])) used,
      (SELECT count(*)::int FROM all_rows JOIN represented USING(job) WHERE stage='HIRED') filled,
      (SELECT count(*)::int FROM screening WHERE screened AND (shortlisted IS NOT NULL OR rejected)) screened,
      (SELECT count(shortlisted)::int FROM screening) shortlisted,
      (SELECT round(avg(extract(epoch FROM shortlisted-submitted))/86400,2)::float FROM screening WHERE shortlisted>=submitted) shortlist_days,
      (SELECT count(*)::int FROM rounds) appointments,
      (SELECT count(*)::int FROM rounds WHERE r->>'status'='No-show') absent,
      (SELECT count(*)::int FROM attended) attended,
      (SELECT count(DISTINCT id)::int FROM attended) interviewed,
      (SELECT count(DISTINCT id)::int FROM attended JOIN events USING(id) WHERE action='ISSUE') converted,
      (SELECT sum(jsonb_array_length(r->'panel'))::int FROM attended) expected,
      (SELECT count(*)::int FROM attended,jsonb_each(r->'reviews') AS e(k,v) WHERE v->>'final'='true') submitted,
      count(*) FILTER(WHERE action='ISSUE')::int issued,count(*) FILTER(WHERE action='ACCEPT')::int accepted,
      count(*) FILTER(WHERE action='REFUSE')::int declined,count(*) FILTER(WHERE action='EXPIRE')::int expired,
      count(*) FILTER(WHERE action='HIRE')::int hired,
      round(avg(extract(epoch FROM elapsed)) FILTER(WHERE action='HIRE')/86400,2)::float hire_days FROM events`;
  const n = Object.values(s.stages || {}).reduce((a, b) => a + b, 0);
  return {
    Applications: n,
    ...Object.fromEntries(Object.entries(jobLabels).map(([k, v]) => ["Stage · " + v, s.stages?.[k] || 0])),
    "Screening completed": s.screened,
    "Shortlist rate": percent(s.shortlisted, n),
    "Interview appointments": s.appointments,
    Attended: s.attended,
    "No-shows": s.absent,
    "Attendance rate": percent(s.attended, s.attended + s.absent),
    "Assessment completion": percent(s.submitted, s.expected),
    "Interview to offer": percent(s.converted, s.interviewed),
    "Offers issued": s.issued,
    Accepted: s.accepted,
    Declined: s.declined,
    Expired: s.expired,
    "Acceptance rate": percent(s.accepted, s.issued),
    "Decline rate": percent(s.declined, s.issued),
    "Confirmed hires": s.hired,
    "Unallocated places": s.capacity == null ? "—" : s.capacity - s.used,
    "Average days to shortlist": s.shortlist_days ?? "—",
    "Average days to hire": s.hire_days ?? "—",
    "Recruitment completion": percent(s.filled, s.capacity),
  };
}

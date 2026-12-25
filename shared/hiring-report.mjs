import { jobLabels, allocatedStages } from "./job-pipeline.mjs";
const percent = (n, d) => (d ? Math.round((n / d) * 10000) / 100 + "%" : "—");
function days(rows, key) {
  const values = rows.map((r) => [Date.parse(key(r)), Date.parse(r.submitted)]).filter(([a, b]) => a >= b);
  return values.length
    ? Math.round(values.reduce((sum, [a, b]) => sum + a - b, 0) / values.length / 864000) / 100
    : "—";
}
export function report(rows, roster = rows) {
  // Capacity is a current vacancy property, independent of application dates.
  const represented = new Set(rows.map((r) => r.jobId));
  const current = roster.filter((r) => represented.has(r.jobId));
  const rounds = rows.flatMap((row) => row.rounds),
    events = rows.flatMap((row) => row.history);
  const interviews = rounds.filter((r) => r.status === "Completed"),
    absent = rounds.filter((r) => r.status === "No-show");
  const positions = [...new Map(rows.map((row) => [row.jobId, row.capacity])).values()];
  const count = (action) => events.filter((e) => e.action === action).length;
  const issued = count("ISSUE"),
    hires = count("HIRE");
  const interviewed = rows.filter((x) => x.rounds.some((r) => r.status === "Completed"));
  const capacity = positions.every(Number.isInteger) ? positions.reduce((a, b) => a + b, 0) : null;
  return {
    Applications: rows.length,
    ...Object.fromEntries(
      Object.entries(jobLabels).map(([key, label]) => [
        "Stage · " + label,
        rows.filter((r) => r.stage === key).length,
      ]),
    ),
    "Screening completed": rows.filter((r) => r.screened && r.shortlisted).length,
    "Shortlist rate": percent(rows.filter((r) => r.shortlisted).length, rows.length),
    "Interview appointments": rounds.length,
    Attended: interviews.length,
    "No-shows": absent.length,
    "Attendance rate": percent(interviews.length, interviews.length + absent.length),
    "Assessment completion": percent(
      interviews.flatMap((r) => Object.values(r.reviews).filter((a) => a.final)).length,
      interviews.flatMap((r) => r.panel).length,
    ),
    "Interview to offer": percent(
      interviewed.filter((x) => x.history.some((e) => e.action === "ISSUE")).length,
      interviewed.length,
    ),
    "Offers issued": issued,
    Accepted: count("ACCEPT"),
    Declined: count("REFUSE"),
    "Acceptance rate": percent(count("ACCEPT"), issued),
    "Decline rate": percent(count("REFUSE"), issued),
    "Confirmed hires": hires,
    "Unallocated places":
      capacity == null ? "—" : capacity - current.filter((r) => allocatedStages.includes(r.stage)).length,
    "Average days to shortlist": days(rows, (r) => r.shortlisted),
    "Average days to hire": days(rows, (r) => r.history.find((e) => e.action === "HIRE")?.when),
    "Recruitment completion": percent(current.filter((r) => r.stage === "HIRED").length, capacity),
  };
}

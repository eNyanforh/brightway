import {
  scholarshipDeadlineToIso,
  formatDeadlineInZone,
} from "./opportunity-timezone.mjs";
export const roles = {
  MANAGER: "Challenge manager",
  COORDINATOR: "Competition coordinator",
  SPONSOR: "Sponsor representative",
  REVIEWER: "Eligibility reviewer",
  JUDGE: "Judge",
  LEAD_JUDGE: "Lead judge",
  APPROVER: "Results approver",
  FULFILLMENT: "Reward fulfillment officer",
  INVITEE: "Invited participant",
};
export const groups = {
  Overview: {
    summary: "Short summary",
    objectives: "Objectives",
    category: "Category",
    specialization: "Specialization",
    tags: "Tags",
    kind: "Competition type",
    outcome: "Expected outcomes",
    website: "Official website",
    resources: "Resources",
    venue: "Venue or online location",
    alt: "Alternative text for cover image",
  },
  "Registration and submissions": {
    registration: "Registration requirements",
    submission: "Submission guidelines",
    qualify: "Qualification for later rounds",
    evaluation: "Evaluation method",
  },
  Eligibility: {
    geography: "Geographic eligibility",
    education: "Education",
    experience: "Experience",
    skills: "Skills",
    status: "Student or professional status",
    institution: "Institutional affiliation",
    mandatory: "Mandatory requirements",
    preferred: "Preferred requirements",
    evidence: "Supporting evidence",
    declarations: "Participant declarations",
  },
  "Rules and consent": {
    rules: "Competition rules",
    originality: "Originality requirements",
    rights: "Intellectual property terms",
    ai: "AI tools policy",
    conduct: "Prohibited conduct",
    conflicts: "Conflicts of interest",
    disqualification: "Disqualification conditions",
    appeals: "Appeals and disputes",
    consent: "Participant consent requirements",
    visibility: "Content visibility and confidentiality",
  },
};
export const options = {
  mode: ["Individual", "Team", "Both"],
  access: ["Public", "Invitation only"],
  format: ["Online", "Physical", "Hybrid"],
  scope: ["Local", "National", "International"],
  difficulty: ["Open", "Beginner", "Intermediate", "Advanced"],
};
export const dates = {
  opens: "Registration opens",
  registerBy: "Registration closes",
  submitFrom: "Submissions open",
  evaluate: "Evaluation begins",
  evaluated: "Evaluation ends",
  finalistsAt: "Finalists announced",
  results: "Winners announced",
  awards: "Awards distributed",
};
export const counts = {
  limit: "Maximum entries",
  minTeam: "Minimum team size",
  maxTeam: "Maximum team size",
  finalists: "Finalists",
  winners: "Winners",
};
export function instant(local, zone) {
  const iso = scholarshipDeadlineToIso(local, zone);
  for (const offset of [-60, 60, 30, -30, 120, -120]) {
    if (formatDeadlineInZone(+new Date(iso) + offset * 60000, zone) === local)
      throw new RangeError("Choose a time outside the repeated hour.");
  }
  return iso;
}
export function validateCompetition(c, deadline, prizes) {
  if (!c) return;
  const end = +new Date(deadline);
  let times, rounds;
  try {
    const date = (value) => +new Date(instant(value, c.zone));
    date("2030-01-15T12:00");
    times = Object.fromEntries(
      Object.keys(dates)
        .filter((k) => c[k])
        .map((k) => [k, date(c[k])]),
    );
    rounds = (c.rounds || []).map((r) => date(r.deadline));
  } catch {
    return "Check the timezone and avoid skipped or repeated local times.";
  }
  const {
    opens,
    registerBy,
    submitFrom,
    evaluate,
    evaluated,
    finalistsAt,
    results,
    awards,
  } = times;
  const ordered = [
    ...rounds,
    evaluate,
    evaluated,
    finalistsAt,
    results,
    awards,
  ].filter(Number.isFinite);
  if (
    !Number.isFinite(end) ||
    [opens, registerBy, submitFrom].some((t) => t >= end) ||
    opens >= registerBy ||
    opens > submitFrom ||
    ordered.some((t, i) => t < (i ? ordered[i - 1] : end)) ||
    rounds.some((t, i) => t < end || (i && t <= rounds[i - 1]))
  )
    return "Registration and submission must precede the entry deadline. Check round and evaluation order.";
  if (
    c.mode &&
    c.mode !== "Individual" &&
    (!c.minTeam || !c.maxTeam || c.minTeam < 2 || c.minTeam > c.maxTeam)
  )
    return "Enter team sizes from two upwards, with minimum no greater than maximum.";
  if (c.winners > c.finalists || c.finalists > c.limit || c.winners > c.limit)
    return "Winners and finalists must fit the entry limit.";
  if (c.format && c.format !== "Online" && !c.venue)
    return "Enter a location for this competition.";
  if (c.mode === "Individual" && (c.minTeam || c.maxTeam))
    return "Remove team sizes for individual registration.";
  if (evaluate !== undefined && evaluate === evaluated)
    return "Evaluation must end after it begins.";
  const ranks = new Set();
  const rewards = new Set();
  for (const p of prizes) {
    if (p.place === "Category" && !p.category?.trim())
      return "Name the award category.";
    const signature = JSON.stringify(
      Object.entries(p)
        .filter(([, value]) => value !== undefined && value !== "")
        .map(([key, value]) => [
          key,
          typeof value === "string" ? value.trim().toLowerCase() : value,
        ])
        .sort(([a], [b]) => a.localeCompare(b)),
    );
    if (rewards.has(signature))
      return "Duplicate prize. Use the recipient count for identical rewards.";
    rewards.add(signature);
    const rank = ["First", "Second", "Third"].indexOf(p.place) + 1;
    if (rank && (ranks.has(rank) || rank > c.winners || p.rewards > 1))
      return "Check duplicate places, winner count and ranked reward quantities.";
    if (rank) ranks.add(rank);
    if (p.rewards > c.winners)
      return "Reward recipients cannot exceed the number of winners.";
  }
}
export function phase(o, time = Date.now()) {
  if (o.status === "REMOVED") return "Archived";
  if (o.approvalBy) return "Pending approval";
  if (o.status === "CLOSED") return "Submission closed";
  if (o.status !== "PUBLISHED")
    return o.status[0] + o.status.slice(1).toLowerCase();
  const c = o.details?.competition;
  if (+new Date(o.deadline) <= time) return "Submission closed";
  if (c?.opens && time < Date.parse(instant(c.opens, c.zone)))
    return "Published";
  if (c?.submitFrom && time >= Date.parse(instant(c.submitFrom, c.zone)))
    return "Submission open";
  if (
    o.registrationClosed ||
    (c?.registerBy && time >= Date.parse(instant(c.registerBy, c.zone)))
  )
    return "Registration closed";
  return "Registration open";
}

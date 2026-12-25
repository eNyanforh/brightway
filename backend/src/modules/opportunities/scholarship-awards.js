import { fail } from "../network/network.schema.js";

export function offer(app, message, date) {
  const snapshot = app.opportunitySnapshot || app.opportunity;
  const terms = snapshot.details || {};
  const funding = [terms.fundingType?.replaceAll("_", " "), terms.value != null && [terms.currency, terms.value].filter(Boolean).join(" "),
    terms.tuitionPercent != null && terms.tuitionPercent + "% tuition", terms.fundingMonths && terms.fundingMonths + " months"].filter(Boolean);
  return {
    awardStage: "OFFERED", awardUpdatedAt: date,
    offerLetter: [
      snapshot.organization?.name || snapshot.organization || app.opportunity.organization.name,
      "Scholarship offer • " + date.toISOString().slice(0, 10),
      "Reference " + app.id,
      "Dear " + (app.profileSnapshot?.name || "applicant") + ",",
      "We are pleased to offer you the " + snapshot.title + " scholarship.",
      funding.join(" · "), message,
      "The published scholarship terms apply. Please accept or decline in BrightWay. Acceptance is subject to final award confirmation.",
    ].filter(Boolean).join("\n\n"),
  };
}

export function awardChange(app, command, date) {
  const { action, startsAt, location, score, notes } = command;
  const invalid = () => { throw fail(409, "This action is unavailable at the current scholarship stage."); };
  if (app.status === "SELECTED") {
    if (action === "CONFIRM" && app.awardStage === "ACCEPTED")
      return [{ awardStage: "CONFIRMED", awardUpdatedAt: date }, "Your scholarship award is confirmed."];
    if (action === "ISSUE" && !app.awardStage)
      return [offer(app, app.feedback, date), "Your scholarship offer is ready for your response."];
    invalid();
  }
  if (app.status !== "SHORTLISTED" || app.awardStage) invalid();
  if (action === "WAITLIST" && (!app.interview || app.interviewAssessment))
    return [{ awardStage: "WAITLISTED", awardUpdatedAt: date }, "You are on the scholarship waitlist."];
  if (app.interviewAssessment) invalid();
  if (action === "INVITE") {
    const instant = new Date(startsAt);
    if (!Number.isFinite(instant.getTime()) || instant <= date) throw fail(400, "Choose a future interview time.");
    if (app.interview && Date.parse(app.interview.startsAt) === instant.getTime() && app.interview.location === location) invalid();
    return [{ interview: { startsAt: instant.toISOString(), location } }, "Scholarship interview " + (app.interview ? "rescheduled" : "invitation") + " for " + new Date(startsAt).toUTCString() + ". Open your application for details."];
  }
  if (action === "CANCEL_INTERVIEW" && app.interview) return [{ interview: null }, "Your scholarship interview was cancelled."];
  if (action === "SCORE" && app.interview && new Date(app.interview.startsAt) <= date)
    return [{ interviewAssessment: { score, notes, assessedAt: date.toISOString() } }, null];
  invalid();
}

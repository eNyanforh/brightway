export const jobRoles = {
  HIRING_MANAGER: "Hiring manager", RECRUITER: "Recruiter", SCREENING_REVIEWER: "Screening reviewer",
  INTERVIEWER: "Interviewer", OFFER_APPROVER: "Offer approver",
};
export const jobLabels = {
  INTERVIEW_SCHEDULED:"Interview scheduled", INTERVIEW_COMPLETED:"Interview completed", OFFER_PENDING_APPROVAL:"Offer awaiting approval",
  OFFER_ISSUED:"Offer issued", OFFER_ACCEPTED:"Offer accepted", OFFER_DECLINED:"Offer closed", HIRED:"Hired",
  RECEIVED: "Application received", UNDER_REVIEW: "Under review", SCREENING: "Screening",
  SHORTLISTED: "Shortlisted", FINAL_SELECTION: "Final selection", ON_HOLD: "On hold",
  REJECTED: "Rejected", WITHDRAWN: "Withdrawn",
};
// The legacy stage groups candidate refusal, employer withdrawal and system expiry.
// Only name an outcome when the caller has an authorized offer projection.
export function jobStageLabel(stage, outcome) {
  if (stage === "OFFER_DECLINED" || stage === "OFFER_ISSUED") {
    if (outcome === "Expired") return "Offer expired";
    if (outcome === "Withdrawn") return "Offer withdrawn";
    if (outcome === "Declined") return "Offer declined";
  }
  return jobLabels[stage];
}
export const activeRoles = ["HIRING_MANAGER", "RECRUITER", "SCREENING_REVIEWER"];
export const managers = ["PRIMARY_ADMIN", "HIRING_MANAGER"];
export const noteRoles = [...managers, "RECRUITER"];
export const allocatedStages = ["FINAL_SELECTION", "OFFER_PENDING_APPROVAL", "OFFER_ISSUED", "OFFER_ACCEPTED", "HIRED"];
export const jobStatus = {
  INTERVIEW_SCHEDULED:"SHORTLISTED", INTERVIEW_COMPLETED:"SHORTLISTED", OFFER_PENDING_APPROVAL:"SELECTED",
  OFFER_ISSUED:"SELECTED", OFFER_ACCEPTED:"SELECTED", OFFER_DECLINED:"NOT_SELECTED", HIRED:"SELECTED",
  RECEIVED: "SUBMITTED", UNDER_REVIEW: "UNDER_REVIEW", SCREENING: "UNDER_REVIEW",
  SHORTLISTED: "SHORTLISTED", ON_HOLD: "UNDER_REVIEW", FINAL_SELECTION: "SELECTED",
  REJECTED: "NOT_SELECTED", WITHDRAWN: "WITHDRAWN",
};
const moves = {
  RECEIVED: ["UNDER_REVIEW", "ON_HOLD", "REJECTED"],
  UNDER_REVIEW: ["SCREENING", "ON_HOLD", "REJECTED"],
  SCREENING: ["SHORTLISTED", "ON_HOLD", "REJECTED"],
  SHORTLISTED: ["SCREENING", "FINAL_SELECTION", "ON_HOLD", "REJECTED"],
  ON_HOLD: ["UNDER_REVIEW", "REJECTED"],
  FINAL_SELECTION: ["SHORTLISTED"],
};
export function jobMoves(stage, role) {
  const choices = moves[stage] || [];
  if (managers.includes(role)) return choices;
  if (role === "RECRUITER" && stage !== "FINAL_SELECTION")
    return choices.filter(s => !["FINAL_SELECTION", "REJECTED"].includes(s));
  if (role === "SCREENING_REVIEWER") return choices.filter(s =>
    (stage === "RECEIVED" && s === "UNDER_REVIEW") || (stage === "UNDER_REVIEW" && s === "SCREENING"));
  return [];
}

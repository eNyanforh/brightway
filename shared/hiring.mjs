export const actions = {
  SCHEDULE: "Schedule interview",
  CANCEL: "Cancel interview",
  CONFIRM: "Confirm interview",
  DECLINE: "Decline interview",
  REQUEST: "Request another time",
  COMPLETE: "Complete interview",
  ABSENT: "Record no-show",
  SAVE: "Save assessment",
  SUBMIT: "Submit assessment",
  REOPEN: "Return assessment for correction",
  RESERVE: "Place on reserve list",
  SELECT: "Select for offer",
  PROMOTE: "Promote reserve candidate",
  REJECT: "Reject candidate",
  DRAFT: "Save offer draft",
  SEND: "Request approval",
  APPROVE: "Approve offer",
  RETURN: "Return for revision",
  DENY: "Reject offer proposal",
  ISSUE: "Issue offer",
  REVOKE: "Withdraw offer",
  EXPIRE: "Offer expired",
  ASK: "Request clarification or negotiate",
  ACCEPT: "Accept offer",
  REFUSE: "Decline offer",
  HIRE: "Confirm hire",
  CLOSE: "Close filled vacancy",
};
export const terms = {
  letterhead: "Organization letterhead",
  department: "Department",
  employment: "Employment type",
  location: "Work location and arrangement",
  reportsTo: "Reporting to",
  start: "Proposed start date",
  salary: "Salary amount",
  currency: "Currency",
  period: "Payment period",
  benefits: "Benefits and allowances",
  duration: "Contract duration",
  probation: "Probation period",
  conditions: "Employment conditions",
  additional: "Additional terms",
  signatory: "Authorized signatory and title",
  expires: "Expires at (UTC)",
};
export function available(stage, role, c, me, full = false) {
  const manager = ["PRIMARY_ADMIN", "HIRING_MANAGER"].includes(role);
  const scheduler = manager || role === "RECRUITER";
  const candidate = role === "APPLICANT",
    r = c.rounds?.at(-1),
    o = c.offer;
  const result = [];
  if (stage === "HIRED") return manager && full ? ["CLOSE"] : [];
  if (["REJECTED", "WITHDRAWN", "OFFER_DECLINED"].includes(stage)) return [];
  if (stage === "INTERVIEW_SCHEDULED") {
    if (candidate)
      return [
        ...(r.status === "Invited" ? ["CONFIRM"] : []),
        ...(r.status !== "Requested" ? ["REQUEST"] : []),
        "DECLINE",
      ];
    if (scheduler) return ["SCHEDULE", "CANCEL", "ABSENT", ...(r.status === "Confirmed" ? ["COMPLETE"] : [])];
  }
  if (stage === "INTERVIEW_COMPLETED" && r?.status === "Completed") {
    if (
      ["INTERVIEWER", "RECRUITER", "HIRING_MANAGER"].includes(role) &&
      r.panel.includes(me) &&
      !r.reviews[me]?.final
    )
      result.push("SAVE", "SUBMIT");
    if (manager && r.panel.some((id) => r.reviews[id]?.final)) result.push("REOPEN");
  }
  if (["SHORTLISTED", "INTERVIEW_COMPLETED"].includes(stage)) {
    if (scheduler) result.push("SCHEDULE");
    if (manager) {
      if (!c.reserve) result.push("RESERVE");
      if (!r || r.status !== "Completed" || r.panel.every((id) => r.reviews[id]?.final))
        result.push(c.reserve ? "PROMOTE" : "SELECT");
      result.push("REJECT");
    }
  }
  if (stage === "FINAL_SELECTION" && manager)
    result.push("DRAFT", ...(o?.status === "Draft" ? ["SEND"] : []), "REJECT");
  if (stage === "OFFER_PENDING_APPROVAL") {
    if (
      o.status === "Pending" &&
      (role === "OFFER_APPROVER" || role === "PRIMARY_ADMIN") &&
      (!o.independent || ![o.author, o.proposer, c.selector].includes(me))
    )
      result.push("APPROVE", "RETURN", "DENY");
    if (manager) result.push(...(o.status === "Approved" ? ["ISSUE"] : []), "REVOKE");
  }
  if (stage === "OFFER_ISSUED") {
    if (candidate) result.push("ACCEPT", "REFUSE", ...(!o.question ? ["ASK"] : []));
    if (manager) result.push("DRAFT", "REVOKE");
  }
  if (stage === "OFFER_ACCEPTED" && manager) result.push("HIRE");
  return result;
}
export const score = (rubric, marks) =>
  Math.round(rubric.reduce((sum, item, i) => sum + item.weight * marks[i], 0)) / 100;
export function average(rounds) {
  const totals = rounds.flatMap((r) =>
    Object.values(r.reviews)
      .filter((a) => a.final)
      .map((a) => a.total),
  );
  return totals.length ? Math.round((totals.reduce((s, t) => s + t, 0) * 100) / totals.length) / 100 : null;
}

// Rules are derived from the published terms, never from an applicant's
// private demographics or inferred citizenship. Declarations are not verification.
export function scholarshipCriteria(d = {}) {
  const criteria = [];
  const add = (id, label, description, priorityKey = id) => {
    if (description) criteria.push({ id, label, description, priority: d.eligibilityPriority?.[priorityKey] === "PREFERRED" ? "PREFERRED" : "REQUIRED" });
  };
  const list = values => (values || []).filter(Boolean).join(", ");
  add("academicLevels", "Academic level", list(d.academicLevels));
  add("fieldsOfStudy", "Field of study", list(d.fieldsOfStudy));
  add("targetDiscipline", "Target discipline", d.targetDiscipline);
  if (!(d.eligibleCountries || []).some(c => c.trim().toLowerCase() === "worldwide"))
    add("eligibleCountries", "Eligible country", list(d.eligibleCountries));
  if (d.minAge != null || d.maxAge != null)
    add("age", "Age", [d.minAge != null && `At least ${d.minAge}`, d.maxAge != null && `At most ${d.maxAge}`].filter(Boolean).join("; "));
  if (d.education && !["NOT_SPECIFIED", "NO_FORMAL_EDUCATION", "NONE"].includes(d.education))
    add("education", "Minimum education", d.education.replaceAll("_", " ").toLowerCase());
  add("academicPerformance", "Academic performance", d.academicPerformance);
  if (d.targetGender && d.targetGender !== "ALL") add("targetGender", "Target applicant group", d.targetGender.toLowerCase());
  if (d.financialNeedRequired) add("financialNeedRequired", "Financial need", "Evidence of financial need");
  if (d.workExperienceRequired) add("workExperienceRequired", "Work experience", d.experienceMonths ? `At least ${d.experienceMonths} months` : "Work experience required");
  add("languages", "Languages", list(d.languages));
  (d.eligibilityCriteria || []).forEach((description, i) => add(`additional-${i}`, "Additional eligibility", description, "eligibilityCriteria"));
  return criteria;
}
export function screeningIssues(criteria, declarations, complete = true) {
  if (Object.keys(declarations).some(key => !criteria.some(c => c.id === key))) return ["Eligibility criteria changed. Reload before continuing."];
  if (!complete) return [];
  return criteria.flatMap(c => !declarations[c.id] ? [`Answer the eligibility question: ${c.label}.`] :
    c.priority === "REQUIRED" && declarations[c.id] === "DOES_NOT_MEET" ? [`You indicated that you do not meet a required criterion: ${c.label}.`] : []);
}
export function selectionMethod(details = {}) { return details.selectionMethod || "SINGLE_REVIEWER"; }
export function reviewerCountValid(method, count) { return method === "COMMITTEE" ? count >= 2 && count <= 10 : count === 1; }
export function assessScholarship(details, assessment) {
  const criteria = scholarshipCriteria(details);
  const method = selectionMethod(details);
  const exact = (keys, values) => Object.keys(values).length === keys.length && keys.every(key => Object.hasOwn(values, key));
  if (!exact(criteria.map(c => c.id), assessment.checks)) throw new Error("Record an evidence-based finding for each eligibility criterion.");
  let score;
  if (method === "SCORING_RUBRIC") {
    const rubric = details.scoringRubric || [];
    if (!rubric.length || new Set(rubric.map(r => r.id)).size !== rubric.length || rubric.reduce((n, r) => n + r.weight, 0) !== 100 ||
        !exact(rubric.map(r => r.id), assessment.scores) || assessment.overallScore != null)
      throw new Error("Score each published rubric criterion; the rubric must total 100%.");
    score = rubric.reduce((n, r) => n + assessment.scores[r.id] * r.weight, 0) / 100;
  } else {
    if (assessment.overallScore == null || Object.keys(assessment.scores).length) throw new Error("Enter an overall score between 0 and 100.");
    score = assessment.overallScore;
  }
  return { score, eligible: criteria.filter(c => c.priority === "REQUIRED").every(c => assessment.checks[c.id] === "CONFIRMED"),
    recommended: assessment.recommendation === "RECOMMEND" };
}
export function selectionSummary(method, reviews, activeCount = reviews.length) {
  const complete = activeCount === reviews.length && reviewerCountValid(method, reviews.length) && reviews.every(r => r.completedAt);
  const eligible = complete && reviews.every(r => r.eligible);
  const recommended = eligible && reviews.filter(r => r.recommended).length > reviews.length / 2;
  return { assigned: reviews.length, unavailable: activeCount - reviews.length, completed: reviews.filter(r => r.completedAt).length, complete, eligible, recommended,
    score: complete ? Math.round(reviews.reduce((n, r) => n + r.score, 0) / reviews.length * 100) / 100 : null };
}

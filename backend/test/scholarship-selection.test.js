import test from "node:test";
import assert from "node:assert/strict";
import { scholarshipCriteria, screeningIssues, assessScholarship, selectionSummary, reviewerCountValid } from "../../shared/scholarship-selection.mjs";

test("scholarship declarations distinguish required, preferred, worldwide and unknown evidence", () => {
  const criteria = scholarshipCriteria({ academicLevels: ["UNDERGRADUATE"], eligibleCountries: ["Worldwide"], academicPerformance: "3.0 GPA", eligibilityPriority: { academicPerformance: "PREFERRED" } });
  assert.deepEqual(criteria.map(c => [c.id, c.priority]), [["academicLevels", "REQUIRED"], ["academicPerformance", "PREFERRED"]]);
  assert.deepEqual(screeningIssues(criteria, { academicLevels: "UNSURE", academicPerformance: "DOES_NOT_MEET" }), []);
  assert.equal(screeningIssues(criteria, { academicLevels: "DOES_NOT_MEET", academicPerformance: "MEETS" }).length, 1);
  assert.equal(screeningIssues(criteria, { academicLevels: "MEETS" }).length, 1);
  assert.deepEqual(screeningIssues(criteria, {}, false), []);
  assert.equal(screeningIssues(criteria, { unknown: "MEETS" }, false).length, 1);
});

test("rubric is weighted and cannot be skipped or manipulated", () => {
  const details = { selectionMethod: "SCORING_RUBRIC", academicLevels: ["MASTERS"], scoringRubric: [{ id: "merit", weight: 70 }, { id: "need", weight: 30 }] };
  const assessment = { checks: { academicLevels: "CONFIRMED" }, scores: { merit: 100, need: 50 }, recommendation: "RECOMMEND" };
  assert.deepEqual(assessScholarship(details, assessment), { score: 85, eligible: true, recommended: true });
  assert.equal(assessScholarship(details, { ...assessment, checks: { academicLevels: "UNVERIFIED" } }).eligible, false);
  assert.throws(() => assessScholarship(details, { ...assessment, scores: { merit: 100 } }));
  assert.throws(() => assessScholarship(details, { ...assessment, overallScore: 100 }));
  assert.throws(() => assessScholarship({ ...details, scoringRubric: [{ id: "merit", weight: 100 }, { id: "merit", weight: 0 }] }, assessment));
});
test("committee requires complete, eligible assessments and a strict majority", () => {
  assert.equal(reviewerCountValid("COMMITTEE", 1), false);
  const yes = { completedAt: "now", eligible: true, recommended: true, score: 85 };
  const no = { ...yes, recommended: false, score: 50 };
  assert.equal(selectionSummary("COMMITTEE", [yes, no]).recommended, false);
  assert.equal(selectionSummary("COMMITTEE", [yes, yes, no]).recommended, true);
  assert.equal(selectionSummary("COMMITTEE", [yes, { ...yes, eligible: false }]).recommended, false);
  assert.equal(selectionSummary("COMMITTEE", [yes, { ...yes, completedAt: null }]).score, null);
  assert.equal(selectionSummary("SINGLE_REVIEWER", [yes]).score, 85);
});

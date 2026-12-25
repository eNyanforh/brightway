import test from "node:test";
import assert from "node:assert/strict";
import { jobMoves, jobLabels, jobStatus, jobRoles } from "../../shared/job-pipeline.mjs";
import { teamChange } from "../src/modules/opportunities/opportunity.schema.js";

test("only managers select, reject and reopen a selection", () => {
  for (const role of ["PRIMARY_ADMIN", "HIRING_MANAGER"]) {
    assert(jobMoves("SHORTLISTED", role).includes("FINAL_SELECTION"));
    assert.deepEqual(jobMoves("FINAL_SELECTION", role), ["SHORTLISTED"]);
    assert(jobMoves("ON_HOLD", role).includes("REJECTED"));
  }
  for (const role of ["RECRUITER", "SCREENING_REVIEWER", "INTERVIEWER", "OFFER_APPROVER", "UNKNOWN"]) {
    for (const stage of Object.keys(jobLabels)) assert(!jobMoves(stage, role).some(next => ["FINAL_SELECTION","REJECTED"].includes(next)));
  }
});
test("terminal and reserved states have no active moves", () => {
  for (const role of [...Object.keys(jobRoles), "PRIMARY_ADMIN"]) {
    for (const stage of ["REJECTED","WITHDRAWN","HIRED","INTERVIEW_SCHEDULED","OFFER_ISSUED"]) assert.deepEqual(jobMoves(stage, role), []);
    for (const stage of Object.keys(jobLabels)) for (const target of jobMoves(stage, role)) assert(jobStatus[target]);
  }
});
test("invalid team sizes and client-controlled authority are rejected", () => {
  for (const capacity of [0, 1.5, -1]) assert(!teamChange.safeParse({ expectedVersion: 0, assignments: [], capacity }).success);
  assert(!teamChange.safeParse({ expectedVersion: 0, assignments: [], role: "PRIMARY_ADMIN" }).success);
});

import test from "node:test";
import assert from "node:assert/strict";
import { available, score, average } from "../../shared/hiring.mjs";
import { jobStageLabel } from "../../shared/job-pipeline.mjs";
import { report } from "../../shared/hiring-report.mjs";
import { calendar } from "../src/modules/opportunities/hiring-documents.js";
import { scholarshipDeadlineToIso as instant } from "../../shared/opportunity-timezone.mjs";

test("closed offers do not imply a candidate refusal", () => {
  assert.equal(jobStageLabel("OFFER_DECLINED"), "Offer closed");
  assert.equal(jobStageLabel("OFFER_DECLINED", "Declined"), "Offer declined");
  assert.equal(jobStageLabel("OFFER_DECLINED", "Withdrawn"), "Offer withdrawn");
  assert.equal(jobStageLabel("OFFER_DECLINED", "Expired"), "Offer expired");
  assert.equal(jobStageLabel("OFFER_ISSUED", "Expired"), "Offer expired");
  assert.equal(jobStageLabel("OFFER_ACCEPTED", "Expired"), "Offer accepted");
});

test("independent approval excludes selector, author and submitter", () => {
  const state = {
    selector: "s",
    offer: { independent: true, status: "Pending", proposer: "p", author: "a" },
  };
  for (const id of ["s", "p", "a"])
    assert.ok(!available("OFFER_PENDING_APPROVAL", "PRIMARY_ADMIN", state, id).includes("APPROVE"));
  assert.ok(available("OFFER_PENDING_APPROVAL", "OFFER_APPROVER", state, "other").includes("APPROVE"));
  for (const role of ["INTERVIEWER", "RECRUITER", "SCREENING_REVIEWER", "APPLICANT"])
    assert.ok(!available("OFFER_PENDING_APPROVAL", role, state, "other").includes("APPROVE"));
});
test("submitted weighted scores drive summary, drafts excluded", () => {
  const total = score([{ weight: 25 }, { weight: 75 }], [20, 80]);
  assert.equal(total, 65);
  assert.equal(average([{ reviews: { a: { final: true, total }, b: { final: false, total: 0 } } }]), 65);
  assert.equal(report([])["Acceptance rate"], "—");
});
test("calendar preserves timezone conversion, escapes input and folds long lines", () => {
  assert.throws(() => instant("2030-03-10T02:30", "America/New_York"));
  const starts = instant("2030-07-10T10:00", "America/New_York");
  const output = calendar(
    {
      id: "abc",
      created: starts,
      starts,
      ends: new Date(Date.parse(starts) + 3600000),
      instructions: "Bring ID\nNOTE:test",
      location: "a,b",
    },
    "Role".repeat(40),
  );
  assert.ok(output.includes("DTSTART:20300710T140000Z"));
  assert.ok(!output.includes("\nNOTE:"));
  assert.ok(output.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));
});
test("submission filters retain current vacancy utilization and exclude unrelated jobs", () => {
  const row = { jobId: "a", capacity: 3, rounds: [], history: [], stage: "RECEIVED" };
  const result = report(
    [row],
    [
      row,
      { ...row, stage: "HIRED" },
      { ...row, stage: "OFFER_ISSUED" },
      { ...row, jobId: "b", stage: "HIRED" },
    ],
  );
  assert.equal(result.Applications, 1);
  assert.equal(result["Confirmed hires"], 0);
  assert.equal(result["Unallocated places"], 1);
  assert.equal(result["Recruitment completion"], "33.33%");
});
test("international offer pages embed matching fonts and fail closed for missing glyphs", async () => {
  const { letter } = await import("../src/modules/opportunities/hiring-documents.js");
  const { PDFDocument } = await import("pdf-lib");
  const offer = {
    organization: "Liberia Ελλάδα",
    revision: 2,
    fields: { letterhead: "北京 — Русский", salary: "€ 1500", conditions: "Terms\n".repeat(90) },
    name: "Núñez Nguyễn",
    title: "Counsellor",
  };
  const pdf = await PDFDocument.load(await letter(offer));
  assert.ok(pdf.getPageCount() > 1);
  await assert.rejects(letter({ ...offer, name: "Applicant 🧭" }), { status: 400 });
});

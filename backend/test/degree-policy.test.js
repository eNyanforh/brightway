import test from "node:test";
import assert from "node:assert/strict";
import { createsCycle, canTransition, studentNumber, overlaps } from "../src/modules/campus/degree-policy.js";

test("institutional numbering uses local year without truncating the sequence", () => {
  const settings = { prefix: "BWU", timezone: "Africa/Monrovia", width: 6, includeYear: true, sequence: 1 };
  const date = new Date("2027-01-01T00:01:00Z");
  assert.equal(studentNumber(settings, date), "BWU-2027-000001");
  assert.equal(studentNumber({ ...settings, timezone: "America/New_York" }, date), "BWU-2026-000001");
  assert.equal(studentNumber({ ...settings, includeYear: false, sequence: 1234567 }, date), "BWU-1234567");
});
test("adjacent lessons are permitted, overlapping lessons are not", () => {
  const a = { weekday: 1, startMinute: 480, endMinute: 540 };
  assert.equal(overlaps(a, { ...a, startMinute: 540, endMinute: 600 }), false);
  assert.equal(overlaps(a, { ...a, startMinute: 539 }), true);
  assert.equal(overlaps(a, { ...a, weekday: 2 }), false);
});
test("terminal and unknown transitions fail closed", () => {
  assert.equal(canTransition("GRADUATED", "ACTIVE"), false);
  assert.equal(canTransition("REGISTERED", "ACTIVE"), true);
  assert.equal(canTransition("constructor", "ACTIVE"), false);
});
test("prerequisite and corequisite graph rejects self and indirect cycles", () => {
  const edges = [{courseId:"B",requiredId:"A"},{courseId:"C",requiredId:"B"}];
  assert.equal(createsCycle(edges,"A","A"),true);
  assert.equal(createsCycle(edges,"A","C"),true);
  assert.equal(createsCycle(edges,"D","C"),false);
});

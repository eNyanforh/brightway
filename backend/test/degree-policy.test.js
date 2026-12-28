import test from "node:test";
import assert from "node:assert/strict";
import { classAgenda, movedClassConflict, academicClock, validBands, approvedReference, createsCycle, canTransition, studentNumber, overlaps } from "../src/modules/campus/degree-policy.js";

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
test("external lesson resources accept only approved provider content pages", () => {
  for (const url of ["https://www.youtube.com/watch?v=abcdefghijk","https://vimeo.com/12345678",
    "https://openstax.org/details/books/calculus-volume-1","https://www.khanacademy.org/math/algebra"])
    assert.equal(approvedReference(url),true);
  for (const url of ["http://vimeo.com/12345678","https://vimeo.com@bad.invalid/12345678",
    "https://vimeo.com/12345678?tracking=1","https://www.youtube.com/redirect",
    "https://www.youtube.com/watch?v=abcdefghijk&list=sample","https://www.khanacademy.org/math/../redirect",
    "https://vimeo.com:8080/12345678","javascript:void(0)",null])
    assert.equal(approvedReference(url),false);
});
test("grading bands cover zero to one hundred with unique ordered labels", () => {
  assert.equal(validBands("A 85 4\nB 70 3.5\nF 0 0"),true);
  for (const invalid of ["A 110 4\nF 0 0","A 90 4\nF 1 0","A 85 3\nA 0 0","A 50 1\nF 0 4"])
    assert.equal(validBands(invalid),false);
});
test("class dates follow the institution across midnight and seasonal offsets",()=>{
  assert.deepEqual(academicClock(new Date("2027-01-04T00:00:00Z"),"Africa/Monrovia"),{date:"2027-01-04",weekday:1,minute:0});
  assert.deepEqual(academicClock(new Date("2027-01-04T00:00:00Z"),"America/New_York"),{date:"2027-01-03",weekday:7,minute:1140});
  assert.equal(academicClock(new Date("2027-07-04T00:00:00Z"),"America/New_York").minute,1200);
});

test("late registrations respect moves on either section and exact-date cancellations", () => {
  const a = {id:"a",weekday:3,startMinute:480,endMinute:540};
  const b = {id:"b",weekday:5,startMinute:720,endMinute:780};
  const move = {offeringId:"a",originalDate:"2030-02-13",start:new Date("2030-02-15T12:00Z"),end:new Date("2030-02-15T13:00Z")};
  const cancel = {offeringId:"b",originalDate:"2030-02-15"};
  assert.ok(movedClassConflict(a,[b],[move],[],"UTC"));
  assert.ok(movedClassConflict(b,[a],[move],[],"UTC"));
  assert.ok(!movedClassConflict(a,[b],[move,cancel],[],"UTC"));
  assert.ok(movedClassConflict(a,[b],[move,cancel],[{...move,offeringId:"b"}],"UTC"));
  assert.ok(!movedClassConflict(a,[b],[move,cancel],[{offeringId:"b",start:move.end,end:new Date("2030-02-15T14:00Z")}],"UTC"));
});

test("weekly reminders omit holidays, cancelled days and unassigned sections", () => {
  const now = new Date("2030-02-01T12:00Z");
  const row = {id:"a",term:{start:new Date("2030-01-01"),end:new Date("2030-07-01")},
    weekday:5,startMinute:700,endMinute:780,room:"101"};
  const change = {offeringId:"a",originalDate:"2030-02-01",start:new Date("2030-02-04T11:00Z"),end:new Date("2030-02-04T12:00Z"),room:"Lab"};
  assert.ok(classAgenda([row],[],[],now,"UTC")[0].ongoing);
  assert.deepEqual(classAgenda([row],[change],[],now,"UTC").map(r=>r.date),["2030-02-04"]);
  assert.deepEqual(classAgenda([row],[change],[change],now,"UTC"),[]);
  assert.deepEqual(classAgenda([], [change],[],now,"UTC"),[]);
  assert.deepEqual(classAgenda([row],[{...change,start:null,end:null}],[],now,"UTC"),[]);
});

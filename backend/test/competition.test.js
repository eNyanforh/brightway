import test from "node:test";
import assert from "node:assert/strict";
import {
  instant,
  validateCompetition,
  phase,
} from "../../shared/competition.mjs";
const c = {
  zone: "America/New_York",
  mode: "Both",
  minTeam: 2,
  maxTeam: 5,
  limit: 12,
  winners: 2,
  finalists: 5,
  opens: "2030-01-01T09:00",
  registerBy: "2030-01-12T09:00",
  submitFrom: "2030-01-15T09:00",
};
const deadline = "2030-02-01T12:00:00Z";
test("Competition clock rejects missing and ambiguous DST times", () => {
  assert.throws(() => instant("2026-03-08T02:30", c.zone));
  assert.throws(() => instant("2026-11-01T01:30", c.zone));
  assert.equal(instant("2026-07-15T10:00", c.zone), "2026-07-15T14:00:00.000Z");
});
test("Competition phase boundaries are inclusive on opening and exclusive on close", () => {
  const at = (value) =>
    phase(
      { details: { competition: c }, deadline, status: "PUBLISHED" },
      Date.parse(value),
    );
  assert.equal(at("2030-01-01T13:59Z"), "Published");
  assert.equal(at("2030-01-01T14:00Z"), "Registration open");
  assert.equal(at("2030-01-12T14:00Z"), "Registration closed");
  assert.equal(at("2030-01-15T14:00Z"), "Submission open");
  assert.equal(at(deadline), "Submission closed");
});
test("Invalid sequence, capacity, team and award conflicts are rejected", () => {
  assert.equal(validateCompetition(c, deadline, []), undefined);
  for (const extra of [
    { maxTeam: 1 },
    { finalists: 1 },
    { winners: 15 },
    { opens: c.registerBy },
    { rounds: [{ deadline: c.opens }] },
    { awards: c.opens },
  ])
    assert.ok(validateCompetition({ ...c, ...extra }, deadline, []));
  for (const prizes of [
    [{ place: "First" }, { place: "First" }],
    [{ place: "Third" }],
    [{ rewards: 3 }],
  ])
    assert.ok(validateCompetition(c, deadline, prizes));
});

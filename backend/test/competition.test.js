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

test("Monrovia midnight, Kathmandu offset and Lord Howe half-hour DST boundaries", () => {
  assert.equal(
    instant("2030-01-01T00:00", "Africa/Monrovia"),
    "2030-01-01T00:00:00.000Z",
  );
  assert.equal(
    instant("2030-01-01T00:00", "Asia/Kathmandu"),
    "2029-12-31T18:15:00.000Z",
  );
  assert.throws(() => instant("2026-04-05T01:45", "Australia/Lord_Howe"));
  assert.throws(() => instant("2026-10-04T02:15", "Australia/Lord_Howe"));
});

test("Competition rejects missing categories, duplicate awards and contradictory settings", () => {
  const reward = { type: "TRAINING", title: "Workshop" };
  assert.ok(
    validateCompetition(c, deadline, [{ ...reward, place: "Category" }]),
  );
  assert.ok(
    validateCompetition(c, deadline, [
      reward,
      { title: " workshop ", type: "TRAINING" },
    ]),
  );
  assert.equal(
    validateCompetition(c, deadline, [{ ...reward, rewards: 2 }]),
    undefined,
  );
  assert.ok(validateCompetition({ ...c, mode: "Individual" }, deadline, []));
  assert.ok(
    validateCompetition(
      { ...c, evaluate: "2030-03-01T12:00", evaluated: "2030-03-01T12:00" },
      deadline,
      [],
    ),
  );
});

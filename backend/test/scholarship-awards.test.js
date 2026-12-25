import test from "node:test";
import assert from "node:assert/strict";
import { awardChange, offer } from "../src/modules/opportunities/scholarship-awards.js";

const date = new Date("2030-01-01T12:00:00Z");
test("waitlist cannot bypass an outstanding interview or a final decision", () => {
  const app = { status: "SHORTLISTED", interview: { startsAt: date.toISOString() } };
  assert.throws(() => awardChange(app, { action: "WAITLIST" }, date), { status: 409 });
  assert.equal(awardChange(app, { action: "CANCEL_INTERVIEW" }, date)[0].interview, null);
  assert.throws(() => awardChange({ status: "WITHDRAWN" }, { action: "WAITLIST" }, date), { status: 409 });
});
test("letter freezes the submitted terms without private interview notes", () => {
  const app = { id: "ref", opportunitySnapshot: { organization: "University", title: "Arts", details: { currency: "USD", value: 200 } }, interviewAssessment: { notes: "secret" } };
  const { offerLetter } = offer(app, "Congratulations", date);
  assert.match(offerLetter, /USD 200/);
  assert.doesNotMatch(offerLetter, /secret/);
});

test("an equivalent timestamp cannot send a duplicate invitation", () => {
  const app = { status: "SHORTLISTED", interview: { startsAt: "2030-01-02T12:00:00.000Z", location: "Hall" } };
  assert.throws(() => awardChange(app, { action: "INVITE", startsAt: "2030-01-02T12:00:00Z", location: "Hall" }, date), { status: 409 });
});

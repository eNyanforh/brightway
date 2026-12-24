import test from "node:test";
import assert from "node:assert/strict";
import { awardTerms, fulfillmentSummary } from "../src/modules/opportunities/scholarship-lifecycle.js";
import { scholarshipAdminCommand, scholarshipOwnerCommand, scholarshipReferenceResponse } from "../src/modules/opportunities/opportunity.schema.js";

test("published cash awards retain currency and exact two-decimal limits; in-kind awards are not cash", () => {
  assert.deepEqual(awardTerms({ fundingType: "FIXED_AMOUNT", currency: "USD", value: 123.45 }), { amount: "123.45", currency: "USD" });
  assert.deepEqual(awardTerms({ fundingType: "FULLY_FUNDED", currency: "USD", value: 2000 }), { amount: null, currency: null });
  assert.deepEqual(awardTerms({ fundingType: "FIXED_AMOUNT", currency: "OTHER", value: 12 }), { amount: null, currency: null });
  assert.deepEqual(fulfillmentSummary({ amount: "1.00" }, [{ kind: "CASH", amount: "0.10" }, { kind: "CASH", amount: "0.90" }, { kind: "CASH", amount: "5.00", voidedAt: "now" }]), { recordedAmount: "1.00", remainingAmount: "0.00", activeRecords: 2, complete: true });
  assert.equal(fulfillmentSummary({ amount: null }, [{ kind: "IN_KIND", amount: null }]).complete, true);
  assert.equal(fulfillmentSummary({ amount: null }, [{ kind: "IN_KIND", amount: null, voidedAt: "now" }]).complete, false);
});
test("scholarship workflow inputs reject privilege injection and malformed monetary and reference data", () => {
  const cash = { expectedVersion: 1, action: "RECORD_FULFILLMENT", kind: "CASH", amount: "12.34", reference: "external-1", description: "Tuition paid externally", fulfilledAt: "2030-01-15T12:00:00Z" };
  assert(scholarshipAdminCommand.safeParse(cash).success);
  for (const amount of ["1.000", "-1", "1e4", "0", "1000000000.01"]) assert(!scholarshipAdminCommand.safeParse({ ...cash, amount }).success);
  assert(!scholarshipAdminCommand.safeParse({ ...cash, currency: "LRD" }).success);
  assert(!scholarshipOwnerCommand.safeParse({ expectedVersion: 1, action: "REQUEST_REFERENCE", username: "person", consent: false }).success);
  assert(!scholarshipOwnerCommand.safeParse({ expectedVersion: 1, action: "RESPOND_AWARD", response: "ACCEPTED", applicantId: "forged" }).success);
  assert(!scholarshipReferenceResponse.safeParse({ expectedVersion: 1, response: "SUBMITTED", consent: true, relationship: "Tutor", statement: "Too short" }).success);
});

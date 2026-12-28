import assert from "node:assert/strict";
import { createProfileService } from "../src/modules/profile/profile.service.js";
import { profilePatchSchema } from "../src/modules/profile/profile.schema.js";
import { historySchema } from "../src/modules/profile/profile-history.schema.js";
import { createCredentialService } from "../src/modules/credentials/credential.service.js";

// Continue signup without pre-approving either credential. Only file processing and storage are synthetic.
export async function completeProfile(db, owner, reviewer, session, now) {
  const profiles = createProfileService({ prisma: db });
  const evidence = new Map();
  const credentials = createCredentialService({ prisma: db, now,
    storage: { check() {}, async put(key, bytes) { evidence.set(key, bytes); },
      async get(key) { return evidence.get(key); }, async delete(key) { evidence.delete(key); } },
    process: async bytes => ({ bytes, contentType: "application/pdf" }),
  });
  const person = owner.personId;
  let saved = await profiles.patch(person, profilePatchSchema.parse({ expectedVersion: 0, changes: {
    contact: { phoneNumber: "+231770000000" }, location: { locality: "City" }, headline: "Developer",
    careerField: { mode: "EXPLORING" }, skills: ["Communication"], interests: ["Career Development"],
  } }));
  assert.equal(saved.version, 1);
  assert.equal(saved.completion.complete, false);
  for (const [kind, record] of [
    ["education", { institution: "Fixture school", qualification: "Diploma", startMonth: "2018-09", endMonth: "2020-06" }],
    ["experience", { organization: "Fixture employer", role: "Developer", type: "EMPLOYMENT", startMonth: "2020-07", endMonth: "2023-06" }],
  ]) {
    saved = await profiles.saveHistory(person, kind, historySchema(kind).parse({
      expectedVersion: saved.version, mode: "RECORDS", records: [{ ...record, current: false, description: "" }],
    }));
    const { id: recordId, revision } = saved[kind].records[0];
    assert.equal(saved.completion.eligibleToRequestVerification, false);
    const asset = await credentials.upload(person, kind, recordId, revision, Buffer.from("Synthetic " + kind), "application/pdf");
    await credentials.submit(person, owner.id, kind, recordId, {
      expectedVersion: saved.version, revision, evidenceIds: [asset.id],
    });
    const review = await db.credentialReview.findUniqueOrThrow({ where: { kind_recordId: { kind, recordId } } });
    await credentials.transition(reviewer.id, review.id, { expectedVersion: review.version }, true, session.id);
    assert.equal((await profiles.completion(person)).eligibleToRequestVerification, false);
    await credentials.transition(reviewer.id, review.id, {
      expectedVersion: review.version + 1, revision, status: "VERIFIED", note: "Synthetic issuer confirmed the supporting document.",
    }, false, session.id);
    saved = await profiles.read(person);
    assert.equal(saved[kind].records[0].status, "VERIFIED");
  }
  assert.equal(saved.completion.complete, true);
  assert.equal(saved.completion.eligibleToRequestVerification, true);
  return saved;
}

export async function clearCredentials(db, people) {
  const personId = { in: people };
  const reviews = await db.credentialReview.findMany({ where: { profile: { personId } }, select: { id: true } });
  const reviewId = { in: reviews.map(row => row.id) };
  await db.credentialEvidence.deleteMany({ where: { personId } });
  await db.credentialAuditEvent.deleteMany({ where: { reviewId } });
  await db.credentialAttempt.deleteMany({ where: { reviewId } });
  await db.credentialReview.deleteMany({ where: { id: reviewId } });
  await db.credentialUploadBudget.deleteMany({ where: { personId } });
}

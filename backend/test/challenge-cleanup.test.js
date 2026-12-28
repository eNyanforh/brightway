import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { reconcileChallengeUploads } from "../src/modules/opportunities/challenge-cleanup.js";

function fixture(reference) {
  const id = randomUUID();
  let row = { id, attempts: 0, retryAt: new Date(0) };
  const db = {
    challengeUploadCleanup: {
      async findMany({ where, take }) {
        assert.equal(take, 25);
        return row && row.retryAt <= where.retryAt.lte ? [row] : [];
      },
      async updateMany({ where, data }) {
        if (!row || row.attempts !== where.attempts || row.retryAt > where.retryAt.lte)
          return { count: 0 };
        row = { id, attempts: row.attempts + data.attempts.increment, retryAt: data.retryAt };
        return { count: 1 };
      },
      async deleteMany({ where }) {
        assert.equal(where.attempts, row.attempts);
        row = null;
      },
    },
    challengeAsset: { async findUnique() { return reference === "historic"; } },
    opportunityApplicationFile: { async findUnique() { return reference === "application"; } },
  };
  return { db, id, pending: () => row };
}

test("failed object removal survives a restart and competing sweeps", async () => {
  const { db, id, pending } = fixture();
  const calls = [];
  const run = ms => reconcileChallengeUploads(db, {
    async delete(key) {
      calls.push(key);
      if (calls.length === 1) throw Error("unavailable");
    },
  }, new Date(ms));
  assert.equal((await run(0)).failed, 1);
  await run(59999);
  assert.equal(calls.length, 1);
  assert.equal(pending().attempts, 1);
  await Promise.all([run(60000), run(60000)]);
  assert.deepEqual(calls, Array(2).fill("applications/" + id));
  assert.equal(pending(), null);
});
for (const reference of ["historic", "application"]) {
  test("preserves a referenced " + reference + " file", async () => {
    const { db, pending } = fixture(reference);
    const result = await reconcileChallengeUploads(db, {
      async delete() { assert.fail("referenced object"); },
    });
    assert.equal(result.failed, 0);
    assert.equal(pending(), null);
  });
}

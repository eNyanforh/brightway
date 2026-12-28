import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { createOpportunityService } from "../src/modules/opportunities/opportunity.service.js";

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

// Only the isolated browser job calls this helper. Copy actual fixture bytes to
// disk before the database dump and reopen them against the restored database.
export async function verifyObjectRestore({
  db, storage, dump, now, member, third, id, savedFile, evidence,
}) {
  assert.equal(process.env.GITHUB_ACTIONS, "true");
  const url = new URL(process.env.TEST_DATABASE_URL);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/brightway_jobs_test");
  url.pathname = "/brightway_phase2_restore";
  const restored = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
  const directory = await mkdtemp(join(tmpdir(), "challenge-fixture-"));
  const assets = { where: { contentType: { not: "" } }, orderBy: { id: "asc" } };
  try {
    const originals = await db.challengeAsset.findMany(assets);
    assert(originals.some((a) => a.id === savedFile));
    for (const asset of originals) {
      assert.match(asset.id, /^[a-f0-9-]{36}$/);
      const bytes = await storage.get("applications/" + asset.id, { maxBytes: 5 * 1024 * 1024 });
      assert.equal(digest(bytes), asset.digest);
      await writeFile(join(directory, asset.id), bytes, { flag: "wx", mode: 0o600 });
    }
    dump();
    const rows = await restored.challengeAsset.findMany(assets);
    assert.deepEqual(rows, originals);
    const recovered = new Map();
    for (const asset of rows) {
      const bytes = await readFile(join(directory, asset.id));
      assert.equal(digest(bytes), asset.digest);
      recovered.set("applications/" + asset.id, bytes);
    }
    const reader = createOpportunityService({
      prisma: restored, now, storage: { async get(key) {
        if (!recovered.has(key)) throw Object.assign(new Error("Object unavailable"), { status: 503 });
        return recovered.get(key);
      } },
    });
    const read = (who) => reader.readEntryFile(who.actor, id, null, savedFile);
    assert.deepEqual((await read(member)).bytes, evidence);
    await assert.rejects(read(third), { status: 403 });
    const key = "applications/" + savedFile;
    const original = recovered.get(key);
    recovered.delete(key);
    await assert.rejects(read(member), { status: 503 });
    await assert.rejects(read(third), { status: 403 });
    recovered.set(key, original);
    assert.deepEqual((await read(member)).bytes, evidence);
    recovered.set(key, Buffer.from("corrupted fixture"));
    await assert.rejects(read(member), { status: 409 });
    console.log("Recovered and hashed", rows.length, "synthetic objects. History, missing object, retry, denial and corruption checks passed");
  } finally {
    await restored.$disconnect();
    await rm(directory, { recursive: true, force: true });
  }
}

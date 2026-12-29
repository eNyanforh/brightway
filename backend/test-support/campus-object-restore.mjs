// Runs after the table comparison. Successful private reads append audit events on the clone.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { createCampusService } from "../src/modules/campus/campus.service.js";

assert.equal(process.env.GITHUB_ACTIONS, "true");
const target = new URL(process.env.TEST_DATABASE_URL);
assert.equal(target.hostname, "127.0.0.1");
assert.equal(target.pathname, "/brightway_campus_browser_test");
target.pathname = "/brightway_campus_snapshot_test";
target.search = "";
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: target.href }) });
const directory = process.env.CAMPUS_FIXTURE_BACKUP;
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
async function actor(accountId) {
  const session = await db.session.findFirstOrThrow({ where: { accountId } });
  return { accountId, sessionId: session.id };
}
try {
  const rows = await db.degreeResource.findMany({ where: { archived: false } });
  assert.ok(rows.length);
  assert.deepEqual((await readdir(directory)).sort(), rows.flatMap(row => [row.id + ".bin", row.id + ".json"]).sort());
  for (const row of rows) {
    assert.match(row.id, /^[0-9a-f-]{36}$/);
    const manifest = JSON.parse(await readFile(join(directory, row.id + ".json"), "utf8"));
    const bytes = await readFile(join(directory, row.id + ".bin"));
    assert.equal(manifest.key, row.objectKey);
    assert.equal(manifest.campus, row.campusId);
    assert.equal(manifest.lesson, row.lessonId);
    assert.equal(manifest.type, row.contentType);
    assert.equal(manifest.size, row.size);
    assert.equal(bytes.length, row.size);
    assert.equal(digest(bytes), manifest.digest);
    const recovered = new Map([[manifest.key, bytes]]);
    let reads = 0;
    const materialStorage = { async get(key, { maxBytes }) {
      reads++;
      assert.equal(maxBytes, row.size);
      return recovered.get(key);
    } };
    const service = createCampusService({ prisma: db, materialStorage, now: () => new Date() });
    const route = { organizationId: row.campusId, lesson: row.lessonId, section: manifest.section, resource: row.id };
    const peer = await actor(manifest.peer);
    await assert.rejects(service.readMaterial(peer, route), error => [403, 404].includes(error.status));
    assert.equal(reads, 0);
    const learner = await actor(manifest.learner);
    const download = await service.readMaterial(learner, route);
    assert.equal(download.type, manifest.type);
    assert.equal(digest(download.bytes), manifest.digest);
    recovered.set(manifest.key, bytes.subarray(1));
    await assert.rejects(service.readMaterial(learner, route), { status: 503 });
  }
  console.log("Classroom objects restored with metadata, hash, authorized access, denial and truncation checks", rows.length);
} finally {
  await db.$disconnect();
}

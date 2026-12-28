// S14.07: manual synthetic service timings. Use a fresh, disposable local database.
// Supply only TEST_DATABASE_URL, after migrating brightway_pilot_test. Never clean or reuse it here.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { createCampusService } from "../src/modules/campus/campus.service.js";
import { createGradeSchoolService } from "../src/modules/grade-school/grade-school.service.js";
import { createMessagingService } from "../src/modules/messaging/messaging.service.js";
import { createOrganizationPosts } from "../src/modules/posts/organization-posts.service.js";
import { createDirectorySearch } from "../src/modules/search/directory-search.service.js";
import { seedOrganizationProfile } from "./organization-profile-seed.js";

const url = new URL(process.env.TEST_DATABASE_URL);
assert.ok(["postgres:", "postgresql:"].includes(url.protocol) && url.hostname === "127.0.0.1" &&
  url.pathname === "/brightway_pilot_test" && !url.search && !url.hash &&
  !process.env.DATABASE_URL && !process.env.DIRECT_URL, "Only a dedicated loopback test database is allowed");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href, max: 12 }) });
const config = { prisma: db };
const campus = createCampusService(config), school = createGradeSchoolService(config);
const chat = createMessagingService(config), feed = createOrganizationPosts(config), search = createDirectorySearch(config);
const rows = (length, fn) => Array.from({ length }, (_, i) => fn(i));
const now = new Date(), historical = i => new Date(+now - 3600000 - i * 1000);

async function institution(owner, index, learners) {
  const name = "Synthetic school " + index;
  const request = await db.organizationRequest.create({ data: {
    applicantId: owner.accountId, assignedAgentId: learners[0].accountId, decidedById: learners[1].accountId,
    decidedAt: now, version: 4, idempotencyKey: randomUUID(), inputHash: "a".repeat(64), fingerprint: randomUUID(),
    name, type: "SCHOOL", offersTraining: false, representativeRole: "Administrator", countryCode: "LR",
    region: "Montserrado", city: "Monrovia", address: "Synthetic school", status: "APPROVED", targetAt: now,
  } });
  const { id } = await db.organization.create({ data: { requestId: request.id, name, type: "SCHOOL",
    offersTraining: false, verifiedAt: now, memberships: { create: { accountId: owner.accountId, role: "PRIMARY_ADMIN" } },
    locations: { create: { countryCode: "LR", region: "Montserrado", city: "Monrovia", address: "Synthetic school", verifiedAt: now } },
  } });
  await seedOrganizationProfile(db, id, now);
  await campus.setup(owner, id, { engine: "GRADE_SCHOOL", displayName: name, contactEmail: null, expectedVersion: 0 });
  await campus.activate(owner, id, { expectedVersion: 1 });
  const configure = (kind, data) => school.configure(owner, id, kind, data);
  const year = await configure("years", { name: "2030", startsOn: "2030-01-01", endsOn: "2030-12-31" });
  const period = await configure("periods", { yearId: year.id, name: "First semester", kind: "SEMESTER",
    startsOn: "2030-01-01", endsOn: "2030-05-31" });
  const grade = await configure("classes", { name: "Grade 10" });
  const students = learners.map(({ accountId }) => ({ id: randomUUID(), campusId: id, accountId }));
  await db.gradeSchoolStudent.createMany({ data: students });
  for (let start = 0; start < students.length; start += 40) {
    const section = await configure("sections", { classId: grade.id, name: "Group " + start, capacity: 40 });
    await db.gradeSchoolRegistration.createMany({ data: students.slice(start, start + 40).map(student => ({
      campusId: id, studentId: student.id, periodId: period.id, sectionId: section.id, source: "DIRECT",
    })) });
  }
  return id;
}

async function measure(label, operation, target) {
  const samples = [];
  for (let round = 0; round <= 10; round++) {
    const batch = await Promise.allSettled(rows(10, async i => {
      const start = performance.now();
      await operation(i, round);
      return performance.now() - start;
    }));
    for (const result of batch) {
      if (result.status === "rejected") throw result.reason;
      if (round) samples.push(result.value);
    }
  }
  samples.sort((a, b) => a - b);
  console.log(label, { n: samples.length, concurrency: 10, medianMs: Math.round((samples[49] + samples[50]) / 2),
    p95Ms: Math.ceil(samples[94]), maxMs: Math.ceil(samples.at(-1)), provisionalTargetMs: target, withinTarget: samples[94] <= target });
}

try {
  assert.equal(await db.account.count(), 0, "Use an empty test database");
  const people = rows(1000, i => ({ id: randomUUID(), firstName: "Synthetic", lastName: "Reader" + i }));
  await db.person.createMany({ data: people });
  const users = people.map(({ id }, i) => ({ id: randomUUID(), personId: id, username: "reader_" + i,
    email: i + "@example.invalid", emailVerifiedAt: now, passwordHash: "unusable-synthetic" }));
  await db.account.createMany({ data: users });
  const actors = users.map(user => ({ accountId: user.id, sessionId: randomUUID() }));
  await db.mfaFactor.createMany({ data: actors.slice(0, 20).map(({ accountId }) => ({
    accountId, enabled: true, encryptedSecret: "unusable-test", windowStart: now, version: 1,
  })) });
  await db.session.createMany({ data: actors.slice(0, 20).map(({ accountId, sessionId }) => ({
    id: sessionId, accountId, tokenHash: randomUUID(), expiresAt: new Date(+now + 3600000), mfaVerifiedAt: now, mfaVersion: 1,
  })) });
  await db.productAvailability.upsert({ where: { product_countryCode: { product: "VIRTUAL_CAMPUS", countryCode: "LR" } },
    create: { product: "VIRTUAL_CAMPUS", countryCode: "LR", enabled: true }, update: { enabled: true } });
  const ids = [], threads = [];
  for (let i = 0; i < 3; i++) ids.push(await institution(actors[i], i, actors.slice(20, 520).filter((_, j) => j % 3 === i)));
  for (let i = 0; i < 10; i++) {
    const [leftAccountId, rightAccountId] = [users[i].id, users[i + 10].id].sort();
    await db.networkPair.create({ data: { leftAccountId, rightAccountId, status: "CONNECTED", version: 2 } });
    const { id } = await chat.open(actors[i], users[i + 10].username);
    threads.push(id);
    await db.directMessage.createMany({ data: rows(2000, j => ({ conversationId: id, senderAccountId: users[i + 10].id,
      requestKey: randomUUID(), requestHash: "b".repeat(64), body: "Synthetic thread " + i + " message " + j, createdAt: historical(2000 - j) })) });
    await db.organizationPost.createMany({ data: rows(1000, j => ({ organizationId: ids[i % 3],
      authorId: users[i % 3].id, requestKey: randomUUID(), body: "Synthetic announcement " + j, createdAt: historical(i * 1000 + j) })) });
  }
  await assert.rejects(school.registrations(actors[0], ids[1]), { status: 403 });
  await measure("Explore", async i => {
    const page = await feed.feed(actors[i], { view: "for-you" });
    assert.equal(page.items.length, 20);
    assert.ok(page.nextCursor);
  }, 750);
  await measure("People search", async i => {
    const page = await search(actors[i], { kind: "people", q: "reader_5" });
    assert.ok(page.items.length && page.items.every(item => item.username.startsWith("reader_5")));
  }, 750);
  await measure("Thread", async i => {
    const page = await chat.detail(actors[i], threads[i]);
    assert.equal(page.items.length, 40);
    assert.ok(page.items.every(row => row.body.startsWith("Synthetic thread " + i + " ")));
  }, 750);
  await measure("School roster", async i => {
    const id = ids[i % 3];
    const page = await school.registrations(actors[i % 3], id);
    assert.equal(page.items.length, 50);
    assert.ok(page.items.every(row => row.campusId === id));
  }, 750);
  await measure("Message send", async (i, round) => {
    const body = "Synthetic reply " + round;
    const message = await chat.send(actors[i], threads[i], { body, requestKey: randomUUID() });
    assert.equal(message.body, body);
  }, 1500);
  assert.equal(await db.directMessage.count(), 20110);
} finally { await db.$disconnect(); }

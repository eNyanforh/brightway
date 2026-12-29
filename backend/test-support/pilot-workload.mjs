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

// Reserve four of each school's existing learners for transactional probes.
const placements = [];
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
  const reserved = students.splice(-4);
  for (let start = 0; start < students.length; start += 40) {
    const section = await configure("sections", { classId: grade.id, name: "Group " + start, capacity: 40 });
    if (start + 40 >= students.length) placements.push({ owner, campusId: id, reserved,
      periodId: period.id, sectionId: section.id });
    await db.gradeSchoolRegistration.createMany({ data: students.slice(start, start + 40).map(student => ({
      campusId: id, studentId: student.id, periodId: period.id, sectionId: section.id, source: "DIRECT",
    })) });
  }
  return id;
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function registerPair({ owner, campusId, reserved, periodId, sectionId }, users) {
  const student = reserved.pop();
  const username = users.find(user => user.id === student.accountId).username;
  const input = { username, periodId, sectionId, source: "DIRECT", electiveIds: [] };
  const times = [];
  const [first, replay] = await Promise.all(rows(2, async () => {
    const start = performance.now();
    const record = await school.register(owner, campusId, input);
    times.push(performance.now() - start);
    return record;
  }));
  assert.equal(first.id, replay.id);
  assert.equal(first.studentId, student.id);
  assert.equal(await db.gradeSchoolRegistration.count({ where: { campusId, studentId: student.id, periodId } }), 1);
  const charges = await db.billingCharge.findMany({ where: { campusId, learnerAccountId: student.accountId } });
  assert.equal(charges.length, 1);
  assert.equal(charges[0].schoolRegistrationId, first.id);
  const chargeId = charges[0].id;
  const entries = await db.billingLedgerEntry.findMany({ where: { campusId, chargeId } });
  assert.deepEqual(entries.map(x => [x.kind, x.amountCents]), [["CHARGE", 100]]);
  assert.equal(await db.billingAudit.count({ where: { campusId, action: "CHARGE_CREATED",
    data: { path: ["chargeId"], equals: chargeId } } }), 1);
  assert.equal(await db.virtualCampusAudit.count({ where: { campusId, action: "SCHOOL_REGISTERED",
    data: { path: ["registrationId"], equals: first.id } } }), 1);
  return times;
}

async function stage(concurrency, operations, users) {
  const samples = operations.map(() => []);
  const accepted = new Set();
  let throttled = 0, failures = 0;
  const before = await db.directMessage.count();
  const workers = rows(concurrency, async i => {
    await sleep(i * 800 / concurrency);
    for (let step = 0; step < 40; step++) {
      const index = (step + i) % operations.length;
      const { run } = operations[index];
      const start = performance.now();
      try {
        const id = await run(i, step);
        if (id) {
          assert.ok(!accepted.has(id), "Duplicate write result");
          accepted.add(id);
        }
        samples[index].push(performance.now() - start);
      } catch (error) {
        if (error.status === 429) throttled++;
        else {
          failures++;
          if (failures === 1) console.error(error);
        }
      }
      await sleep(800 + (i * 31 + step * 17) % 400);
    }
  });
  // Concurrent retry pairs use the existing three administrative sessions.
  await sleep(10000);
  const probes = await Promise.allSettled(placements.map(p => registerPair(p, users)));
  await Promise.all(workers);
  const timings = probes.flatMap(probe => {
    if (probe.status === "rejected") throw probe.reason;
    return probe.value;
  });
  assert.equal(timings.length, 6);
  console.log("TRANSACTIONS", JSON.stringify({ concurrency, registrationAttempts: 6, registrations: 3,
    charges: 3, ledgerEntries: 3, p95: Math.ceil(Math.max(...timings)), target: 1500 }));
  const attempts = concurrency * 40;
  console.log("PILOT", JSON.stringify({ concurrency, attempts, throttled, failures, errorRate: failures / attempts }));
  for (const [i, times] of samples.entries()) {
    times.sort((a, b) => a - b);
    const { label, target } = operations[i];
    const p95 = Math.ceil(times[Math.ceil(times.length * 0.95) - 1]);
    console.log("PILOT", JSON.stringify({ concurrency, label, successes: times.length, p95, target, withinTarget: p95 <= target }));
    assert.ok(times.length > 0);
  }
  assert.equal(failures, 0);
  assert.equal(await db.directMessage.count(), before + accepted.size);
  assert.equal(await db.directMessage.count({ where: { id: { in: [...accepted] } } }), accepted.size);
}

try {
  assert.equal(await db.account.count(), 0, "Use an empty test database");
  const people = rows(1000, i => ({ id: randomUUID(), firstName: "Synthetic", lastName: "Reader" + i }));
  await db.person.createMany({ data: people });
  const users = people.map(({ id }, i) => ({ id: randomUUID(), personId: id, username: "reader_" + i,
    email: i + "@example.invalid", emailVerifiedAt: now, passwordHash: "unusable-synthetic" }));
  await db.account.createMany({ data: users });
  const actors = users.map(user => ({ accountId: user.id, sessionId: randomUUID() }));
  await db.mfaFactor.createMany({ data: actors.slice(0, 100).map(({ accountId }) => ({
    accountId, enabled: true, encryptedSecret: "unusable-test", windowStart: now, version: 1,
  })) });
  await db.session.createMany({ data: actors.slice(0, 100).map(({ accountId, sessionId }) => ({
    id: sessionId, accountId, tokenHash: randomUUID(), expiresAt: new Date(+now + 3600000), mfaVerifiedAt: now, mfaVersion: 1,
  })) });
  await db.productAvailability.upsert({ where: { product_countryCode: { product: "VIRTUAL_CAMPUS", countryCode: "LR" } },
    create: { product: "VIRTUAL_CAMPUS", countryCode: "LR", enabled: true }, update: { enabled: true } });
  const ids = [], threads = [];
  for (let i = 0; i < 3; i++) ids.push(await institution(actors[i], i, actors.slice(200, 700).filter((_, j) => j % 3 === i)));
  for (let i = 0; i < 100; i++) {
    const [leftAccountId, rightAccountId] = [users[i].id, users[i + 100].id].sort();
    await db.networkPair.create({ data: { leftAccountId, rightAccountId, status: "CONNECTED", version: 2 } });
    const { id } = await chat.open(actors[i], users[i + 100].username);
    threads.push(id);
    await db.directMessage.createMany({ data: rows(200, j => ({ conversationId: id, senderAccountId: users[i + 100].id,
      requestKey: randomUUID(), requestHash: "b".repeat(64), body: "Synthetic thread " + i + " message " + j, createdAt: historical(200 - j) })) });
    await db.organizationPost.createMany({ data: rows(100, j => ({ organizationId: ids[i % 3],
      authorId: users[i % 3].id, requestKey: randomUUID(), body: "Synthetic announcement " + j, createdAt: historical(i * 100 + j) })) });
  }
  await assert.rejects(school.registrations(actors[0], ids[1]), { status: 403 });
  assert.deepEqual(await Promise.all([db.account.count(), db.organizationPost.count(), db.directMessage.count(),
    db.gradeSchoolStudent.count(), db.organization.count()]), [1000, 10000, 20000, 500, 3]);
  // Ensure fresh seed statistics before measuring. Do not depend on when
  // the disposable cluster's autovacuum first observes the bulk inserts.
  await db.$executeRaw`ANALYZE "OrganizationPost", "Person", "Account", "DirectMessage", "GradeSchoolRegistration"`;
  const operations = [
    { label: "Explore", target: 750, async run(i) {
      const page = await feed.feed(actors[i], { view: "for-you" });
      assert.equal(page.items.length, 20);
      assert.ok(page.nextCursor);
    } },
    { label: "People search", target: 750, async run(i) {
      const page = await search(actors[i], { kind: "people", q: "reader_5" });
      assert.ok(page.items.length && page.items.every(item => item.username.startsWith("reader_5")));
    } },
    { label: "Thread", target: 750, async run(i) {
      const page = await chat.detail(actors[i], threads[i]);
      assert.equal(page.items.length, 40);
      assert.ok(page.items.every(row => row.body.startsWith("Synthetic thread " + i + " ")));
    } },
    { label: "School roster", target: 750, async run(i) {
      // Three administrators serve the three schools. Check the requesting user's denial too.
      const id = ids[i % 3];
      await assert.rejects(school.registrations(actors[i], ids[(i + 1) % 3]), { status: 403 });
      const page = await school.registrations(actors[i % 3], id);
      assert.equal(page.items.length, 50);
      assert.ok(page.items.every(row => row.campusId === id));
    } },
    { label: "Message send", target: 1500, async run(i, step) {
      const body = "Synthetic thread " + i + " reply " + step;
      const message = await chat.send(actors[i], threads[i], { body, requestKey: randomUUID() });
      assert.equal(message.body, body);
      assert.ok(message.id);
      return message.id;
    } },
  ];
  for (const concurrency of [10, 25, 50, 100]) {
    await assert.rejects(chat.detail(actors[0], threads[1]), { status: 404 });
    await stage(concurrency, operations, users);
  }
} finally { await db.$disconnect(); }

import { measureReads } from "../test-support/acceptance-timing.js";
import { clearCampusFoundation } from "../test-support/campus-cleanup.js";
import { createOrganizationStaffService } from "../src/modules/organizations/organization-staff.service.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import express from "express";
import { createSessionService, tokenHash } from "../src/modules/auth/session.service.js";
import { createCampusRoutes } from "../src/modules/campus/campus.routes.js";
import { createCampusRollout } from "../src/modules/campus/campus-rollout.js";
import { createCampusService } from "../src/modules/campus/campus.service.js";
import { seedOrganizationProfile, clearOrganizationProfiles } from "../test-support/organization-profile-seed.js";

test("Campus domain foundation: concurrency, permissions, configuration, integrity and isolation", {
  skip: !process.env.TEST_DATABASE_URL && "Requires a migrated isolated TEST_DATABASE_URL"
}, async t => {
  const { PrismaClient } = await import("@prisma/client");
  const { PrismaPg } = await import("@prisma/adapter-pg");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.TEST_DATABASE_URL }),
    transactionOptions: { timeout: 15000, maxWait: 10000 } });
  const now = () => new Date("2030-02-01T12:00:00Z");
  const campus = createCampusService({ prisma: db, now });
  const accounts = [], people = [], requests = [], organizations = [];
  const ACADEMICS = "organization.campus.academics.manage", TEACH = "organization.campus.teach";
  const ANNOUNCE = "organization.campus.announcements.manage";
  const productWhere = { product_countryCode: { product: "VIRTUAL_CAMPUS", countryCode: "LR" } };
  const oldProduct = await db.productAvailability.findUnique({ where: productWhere });
  async function account(label) {
    const marker = randomUUID().slice(0, 8);
    const a = await db.account.create({ data: { username: "camp_" + label + "_" + marker,
      email: label + "_" + marker + "@example.invalid", emailVerifiedAt: now(), passwordHash: "synthetic",
      person: { create: { firstName: "Test", lastName: label } } } });
    accounts.push(a.id); people.push(a.personId);
    await db.mfaFactor.create({ data: { accountId: a.id, enabled: true, encryptedSecret: "test-only",
      windowStart: now(), version: 1 } });
    const token = randomBytes(32).toString("hex");
    const session = await db.session.create({ data: { accountId: a.id, tokenHash: tokenHash(token),
      expiresAt: new Date("2031-01-01"), mfaVersion: 1, mfaVerifiedAt: now() } });
    return { token, id: a.id, sessionId: session.id, actor: { accountId: a.id, sessionId: session.id } };
  }
  async function org(owner, country, secondary = false, type = "SCHOOL") {
    const name = "Synthetic Campus " + randomUUID().slice(0, 8);
    const assignedAgentId = accounts.find(id => id !== owner.id);
    const decidedById = accounts.find(id => id !== owner.id && id !== assignedAgentId);
    const req = await db.organizationRequest.create({ data: { applicantId: owner.id,
      assignedAgentId, decidedById, decidedAt: now(), version: 4, idempotencyKey: randomUUID(),
      inputHash: "a".repeat(64), fingerprint: randomUUID(), name, type, offersTraining: true,
      representativeRole: "Administrator", countryCode: country, region: "Testing", city: "Test City",
      address: "Synthetic test address", status: "APPROVED", targetAt: now(), decidedAt: now() } });
    requests.push(req.id);
    const row = await db.organization.create({ data: { requestId: req.id, name, type,
      offersTraining: true, verifiedAt: now(), memberships: { create: { accountId: owner.id, role: "PRIMARY_ADMIN" } },
      locations: { create: [{ countryCode: country, region: "Testing", city: "Test City", address: "Synthetic site", verifiedAt: now() },
        ...(secondary ? [{ countryCode: "LR", region: "Montserrado", city: "Monrovia", address: "Verified Liberia operation",
          verifiedAt: now(), primary: false }] : [])] } } });
    organizations.push(row.id);
    return seedOrganizationProfile(db, row.id, now());
  }
  try {
    await db.productAvailability.upsert({ where: productWhere,
      create: { product: "VIRTUAL_CAMPUS", countryCode: "LR", enabled: true }, update: { enabled: true } });
    const owner = await account("owner"), worker = await account("worker"), other = await account("other");
    const school = await org(owner, "LR", false, "COMPANY"), outside = await org(other, "LR"), foreign = await org(other, "GH");
    const member = await db.organizationMembership.create({ data: { organizationId: school.id, accountId: worker.id, role: "STAFF", permissions: [ACADEMICS, TEACH] } });
    const outsiderMember = await db.organizationMembership.findFirst({ where: { organizationId: outside.id } });
    let version = 0;
    const current = () => db.virtualCampus.findUnique({ where: { organizationId: school.id } });
    const grant = async (scope, permission, enabled = true, expectedGrantVersion = 0) => {
      const result = await campus.setPermission(owner.actor, school.id, member.id, { scope, permission, enabled, expectedVersion: version, expectedGrantVersion });
      version = result.version; return result;
    };
    await t.test("HTTP onboarding uses real sessions and persistence through resume, retries and engine enablement", async () => {
      const institution = await org(owner, "LR", false, "NGO");
      const rollout = createCampusRollout({ NODE_ENV: "test", VIRTUAL_CAMPUS_PREVIEW_ENABLED: "true", VIRTUAL_CAMPUS_PREVIEW_ORGANIZATION_IDS: institution.id });
      const app = express(); app.use(express.json());
      app.use("/api/v1", createCampusRoutes({ campus, sessions: createSessionService({ prisma: db, now }),
        clientUrl: "http://localhost:5173", nodeEnv: "test", isEnabledFor: rollout.allows, lifecycleOnly: true }));
      app.use((error, req, res, next) => res.status(error.status || 500).json({ success: false, message: error.message }));
      const server = app.listen(0, "127.0.0.1");
      await new Promise(resolve => server.once("listening", resolve));
      const base = `http://127.0.0.1:${server.address().port}/api/v1/organization-workspace/`;
      const request = async (suffix = "/onboarding", { method = "GET", body, token = owner.token, origin = "http://localhost:5173", id = institution.id } = {}) => {
        const response = await fetch(`${base}${id}/campus${suffix}`, { method,
          headers: { ...(token ? { cookie: `brightway_session=${token}` } : {}), ...(origin ? { Origin: origin } : {}), "Content-Type": "application/json" },
          body: body ? JSON.stringify(body) : undefined });
        assert.equal(response.headers.get("cache-control"), "no-store");
        return { status: response.status, ...(await response.json()) };
      };
      try {
        assert.equal((await request("/onboarding", { token: null })).status, 401);
        assert.equal((await request("/onboarding", { token: worker.token })).status, 403);
        assert.equal((await request("/onboarding", { id: outside.id })).status, 404);
        const initial = await request(); assert.equal(initial.status, 200);
        const identity = { requestKey: randomUUID(), expectedVersion: 0, step: 2, displayName: "HTTP Training Campus", enabledEngines: [] };
        for (const origin of [null, "https://untrusted.invalid"]) {
          assert.equal((await request("/onboarding", { method: "PUT", origin, body: identity })).status, 403);
        }
        assert.equal(await db.campusOnboarding.count({ where: { organizationId: institution.id } }), 0);
        const save = body => request("/onboarding", { method: "PUT", body });
        const saved = await save(identity); assert.equal(saved.status, 200);
        assert.deepEqual(await save(identity), saved);
        assert.equal((await save({ ...identity, displayName: "Conflicting retry" })).status, 409);
        const resumed = await request(); assert.equal(resumed.data.draft.step, 2);
        assert.equal(resumed.data.draft.displayName, identity.displayName);
        const engines = await save({ ...identity, requestKey: randomUUID(), expectedVersion: saved.data.version, step: 3 });
        assert.equal(engines.status, 200);
        const admin = await save({ ...identity, requestKey: randomUUID(), expectedVersion: engines.data.version, step: 4, enabledEngines: ["TVET"] });
        assert.equal(admin.status, 200);
        const body = { expectedVersion: admin.data.version, administratorMembershipId: initial.data.administrator.membershipId, confirmed: true };
        const complete = () => request("/onboarding/complete", { method: "POST", body });
        const results = await Promise.all([complete(), complete()]);
        assert.equal(results[0].status, 200); assert.deepEqual(results[0], results[1]);
        assert.equal(results[0].data.workspacePath, `/campus/${institution.id}`);
        const active = await request(); assert.equal(active.data.campus.status, "ACTIVE");
        const enable = await request("/engines", { method: "POST", body: { engine: "GRADE_SCHOOL", expectedVersion: active.data.campus.version } });
        assert.equal(enable.status, 200);
        assert.equal((await request()).data.campus.enabledEngines.length, 2);
        assert.equal(await db.virtualCampus.count({ where: { organizationId: institution.id } }), 1);
        assert.equal(await db.virtualCampusAudit.count({ where: { campusId: institution.id, action: "ACTIVATE" } }), 1);
        assert.equal(await db.virtualCampusAudit.count({ where: { campusId: institution.id, action: "ENGINE_ENABLED" } }), 1);
        // Revocation must be evaluated from the persisted session on the next request.
        await db.session.update({ where: { id: owner.sessionId }, data: { expiresAt: new Date("2029-01-01") } });
        assert.equal((await request()).status, 401);
      } finally {
        await db.session.update({ where: { id: owner.sessionId }, data: { expiresAt: new Date("2031-01-01") } });
        server.closeAllConnections();
        await new Promise(resolve => server.close(resolve));
      }
    });
    await t.test("four-step onboarding resumes, rejects stale writes and activates atomically without academic prerequisites", async () => {
      const institution = await org(owner, "LR", false, "NGO");
      const start = await campus.onboarding(owner.actor, institution.id);
      assert.equal(start.draft.displayName, institution.name);
      assert.equal(start.draft.version, 0);
      await assert.rejects(campus.onboarding(worker.actor, institution.id), { status: 403 });
      const identity = { requestKey: randomUUID(), expectedVersion: 0, step: 2, displayName: institution.name, enabledEngines: [] };
      const saved = await campus.saveOnboarding(owner.actor, institution.id, identity);
      assert.deepEqual(await campus.saveOnboarding(owner.actor, institution.id, identity), saved);
      assert.equal((await campus.onboarding(owner.actor, institution.id)).draft.step, 2);
      assert.equal(await db.virtualCampus.count({ where: { organizationId: institution.id } }), 0);
      await assert.rejects(campus.saveOnboarding(owner.actor, institution.id, { ...identity, displayName: "Changed" }), { status: 409 });
      const step3 = await campus.saveOnboarding(owner.actor, institution.id, { ...identity, requestKey: randomUUID(), expectedVersion: saved.version, step: 3 });
      await assert.rejects(campus.saveOnboarding(owner.actor, institution.id, { ...identity, requestKey: randomUUID(), expectedVersion: step3.version, step: 4 }), { status: 400 });
      const step4 = await campus.saveOnboarding(owner.actor, institution.id, { ...identity, requestKey: randomUUID(), expectedVersion: step3.version, step: 4, enabledEngines: ["GRADE_SCHOOL", "TVET"] });
      const body = { expectedVersion: step4.version, confirmed: true, administratorMembershipId: start.administrator.membershipId };
      await assert.rejects(campus.completeOnboarding(owner.actor, institution.id, { ...body, administratorMembershipId: member.id }), { status: 403 });
      await db.organizationOperatingLocation.updateMany({ where: { organizationId: institution.id }, data: { countryCode: "GH" } });
      await assert.rejects(campus.completeOnboarding(owner.actor, institution.id, body), { status: 403 });
      await db.organizationOperatingLocation.updateMany({ where: { organizationId: institution.id }, data: { countryCode: "LR" } });
      const failing = createCampusService({ now, prisma: { $transaction: fn => db.$transaction(tx => fn(new Proxy(tx, { get(target, key) { return key === "virtualCampusAudit" ? { create() { throw Error("Activation audit unavailable"); } } : Reflect.get(target, key); } }))) } });
      await assert.rejects(failing.completeOnboarding(owner.actor, institution.id, body), /Activation audit unavailable/);
      assert.equal(await db.virtualCampus.count({ where: { organizationId: institution.id } }), 0);
      assert.equal(await db.campusEngineConfiguration.count({ where: { campusId: institution.id } }), 0);
      assert.equal((await db.campusOnboarding.findUnique({ where: { organizationId: institution.id } })).completedAt, null);
      const result = await Promise.all([campus.completeOnboarding(owner.actor, institution.id, body), campus.completeOnboarding(owner.actor, institution.id, body)]);
      assert.deepEqual(result[0], result[1]);
      assert.equal(result[0].workspacePath, `/campus/${institution.id}`);
      assert.equal(await db.virtualCampus.count({ where: { organizationId: institution.id } }), 1);
      assert.equal(await db.virtualCampusAudit.count({ where: { campusId: institution.id, action: "ACTIVATE" } }), 1);
      for (const model of ["gradeSchoolSubject", "gradeSchoolStudent", "tvetIntake", "billingCharge"]) assert.equal(await db[model].count({ where: { campusId: institution.id } }), 0);
      assert.equal((await campus.onboarding(owner.actor, institution.id)).campus.status, "ACTIVE");
    });
    await t.test("concurrent setup and activation produce one identity and one event per transition", async () => {
      const setup = { engine: "GRADE_SCHOOL", displayName: "Dual education provider", contactEmail: null, expectedVersion: 0 };
      const results = await Promise.allSettled([campus.setup(owner.actor, school.id, setup), campus.setup(owner.actor, school.id, setup)]);
      assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
      assert.equal(results.find(r => r.status === "rejected").reason.status, 409);
      const activation = await Promise.allSettled([campus.activate(owner.actor, school.id, { expectedVersion: 1 }), campus.activate(owner.actor, school.id, { expectedVersion: 1 })]);
      assert.equal(activation.filter(r => r.status === "fulfilled").length, 1);
      assert.equal(activation.find(r => r.status === "rejected").reason.status, 409);
      version = 2;
      assert.equal(await db.virtualCampus.count({ where: { organizationId: school.id } }), 1);
      assert.equal(await db.virtualCampusAudit.count({ where: { campusId: school.id, action: "ACTIVATE" } }), 1);
      await assert.rejects(db.virtualCampus.create({ data: { organizationId: school.id, engine: "GRADE_SCHOOL", enabledEngines: ["GRADE_SCHOOL"], displayName: "Duplicate" } }), { code: "P2002" });
      await assert.rejects(campus.setup(other.actor, foreign.id, setup), { status: 403 });
      await assert.rejects(db.virtualCampus.create({ data: { organizationId: foreign.id, engine: "TVET", enabledEngines: ["TVET"], displayName: "Ineligible" } }));
    });
    await t.test("engine addition is atomic, preserves identity, and does not create financial or learner records", async () => {
      const before = await current();
      await assert.rejects(campus.enableEngine(worker.actor, school.id, { engine: "TVET", expectedVersion: version }), { status: 403 });
      await assert.rejects(db.tvetLearner.create({ data: { campusId: school.id, accountId: worker.id } }));
      const attempts = await Promise.allSettled([campus.enableEngine(owner.actor, school.id, { engine: "TVET", expectedVersion: version }), campus.enableEngine(owner.actor, school.id, { engine: "TVET", expectedVersion: version })]);
      assert.equal(attempts.filter(r => r.status === "fulfilled").length, 1);
      assert.equal(attempts.find(r => r.status === "rejected").reason.status, 409);
      version++;
      const after = await current();
      assert.deepEqual(after.enabledEngines, ["GRADE_SCHOOL", "TVET"]);
      for (const key of ["organizationId", "engine", "status", "createdAt", "activatedAt"]) assert.deepEqual(after[key], before[key]);
      assert.equal((await campus.enableEngine(owner.actor, school.id, { engine: "TVET", expectedVersion: version })).version, version);
      const configs = await db.campusEngineConfiguration.findMany({ where: { campusId: school.id } });
      assert.equal(configs.length, 2); assert.ok(configs.every(c => c.status === "NOT_CONFIGURED"));
      assert.equal(await db.virtualCampusAudit.count({ where: { campusId: school.id, action: "ENGINE_ENABLED" } }), 1);
      for (const model of ["billingCharge", "gradeSchoolRegistration", "tvetEnrolment"]) assert.equal(await db[model].count({ where: { campusId: school.id } }), 0);
      await assert.rejects(db.virtualCampus.update({ where: { organizationId: school.id }, data: { enabledEngines: ["GRADE_SCHOOL"] } }));
      await assert.rejects(db.campusEngineConfiguration.delete({ where: { campusId_engine: { campusId: school.id, engine: "TVET" } } }));
    });
    await t.test("engine configuration and grants require current versions, scope, membership and MFA", async () => {
      const configure = (actor, engine, status, expectedEngineVersion = 1) => campus.configureEngine(actor, school.id, engine, { status, expectedVersion: version, expectedEngineVersion });
      await assert.rejects(configure(worker.actor, "TVET", "CONFIGURING"), { status: 403 });
      await assert.rejects(configure(owner.actor, "TVET", "READY"), { status: 409 });
      assert.equal((await current()).version, version);
      const schoolConfig = await configure(worker.actor, "GRADE_SCHOOL", "CONFIGURING"); version = schoolConfig.version;
      await assert.rejects(configure(worker.actor, "GRADE_SCHOOL", "CONFIGURING"), { status: 409 });
      await assert.rejects(campus.setPermission(owner.actor, school.id, outsiderMember.id, { scope: "TVET", permission: ACADEMICS, enabled: true, expectedVersion: version, expectedGrantVersion: 0 }), { status: 404 });
      await assert.rejects(campus.setPermission(worker.actor, school.id, member.id, { scope: "TVET", permission: ACADEMICS, enabled: true, expectedVersion: version, expectedGrantVersion: 0 }), { status: 403 });
      await grant("TVET", ACADEMICS);
      const configured = await configure(worker.actor, "TVET", "CONFIGURING"); version = configured.version;
      await grant("TVET", ACADEMICS, false, 1);
      await assert.rejects(configure(worker.actor, "TVET", "CONFIGURING", 2), { status: 403 });
      await grant("GRADE_SCHOOL", ACADEMICS, false);
      await assert.rejects(configure(worker.actor, "GRADE_SCHOOL", "CONFIGURING", 2), { status: 403 });
      await db.mfaFactor.update({ where: { accountId: owner.id }, data: { enabled: false } });
      await assert.rejects(grant("CAMPUS", ANNOUNCE), { status: 403 });
      await db.mfaFactor.update({ where: { accountId: owner.id }, data: { enabled: true } });
      await grant("CAMPUS", ANNOUNCE);
      await db.organizationMembership.update({ where: { id: member.id }, data: { enabled: false } });
      await assert.rejects(campus.publish(worker.actor, school.id, { requestKey: randomUUID(), title: "Not permitted", body: "Disabled member" }), { status: 403 });
      await db.organizationMembership.update({ where: { id: member.id }, data: { enabled: true } });
      const announcement = await campus.publish(worker.actor, school.id, { requestKey: randomUUID(), title: "Shared Campus", body: "Both engines share this announcement" });
      assert.equal((await campus.announcements(owner.actor, school.id)).items[0].id, announcement.id);
      assert.equal((await campus.permissionGrants(owner.actor, school.id)).items.length, 3);
      await assert.rejects(campus.history(other.actor, school.id), { status: 403 });
      await assert.rejects(campus.permissionGrants(worker.actor, school.id), { status: 403 });
    });
    await t.test("workspace areas use current engine grants and deny copied financial and foreign links", async () => {
      const admin = await campus.workspace(owner.actor, school.id);
      assert.equal(admin.areas.length, 8);
      assert.equal(admin.campus.enabledEngines.length, 2);
      await assert.rejects(campus.workspace(other.actor, school.id), { status: 403 });
      await assert.rejects(campus.workspace(worker.actor, school.id, "billing"), { status: 403 });
      const own = await campus.workspace(worker.actor, school.id);
      assert.equal(own.areas.some(a => a.key === "billing"), false);
      assert.equal(own.areas.some(a => a.key === "tvet"), false);
      assert.deepEqual(own.counts, {});
      await assert.rejects(campus.permissionMembers(worker.actor, school.id), { status: 403 });
    });
    await t.test("pause hides both engines and shared grants until an authorized resume", async () => {
      const before = await campus.availability(worker.actor, school.id);
      assert.ok(before.permissions.includes(ANNOUNCE));
      assert.deepEqual(Object.keys(before.enginePermissions).sort(), ["GRADE_SCHOOL", "TVET"]);
      const settings = { displayName: "Dual education provider", contactEmail: null, expectedVersion: version };
      version = (await campus.settings(owner.actor, school.id, settings)).version;
      await assert.rejects(campus.settings(owner.actor, school.id, settings), { status: 409 });
      version = (await campus.pause(owner.actor, school.id, { expectedVersion: version })).version;
      const paused = await campus.availability(worker.actor, school.id);
      assert.equal(paused.campus.status, "PAUSED");
      assert.deepEqual(paused.permissions, []);
      assert.deepEqual(paused.enginePermissions, {});
      await assert.rejects(campus.workspace(worker.actor, school.id), { status: 409 });
      await assert.rejects(campus.announcements(worker.actor, school.id), { status: 409 });
      await assert.rejects(campus.resume(worker.actor, school.id, { expectedVersion: version }), { status: 403 });
      version = (await campus.resume(owner.actor, school.id, { expectedVersion: version })).version;
      const after = await campus.availability(worker.actor, school.id);
      assert.deepEqual(after.permissions, before.permissions);
      assert.deepEqual(after.enginePermissions, before.enginePermissions);
      await db.productAvailability.update({ where: productWhere, data: { enabled: false } });
      try {
        const disabled = await campus.availability(worker.actor, school.id);
        assert.equal(disabled.campus.status, "BLOCKED");
        assert.deepEqual(disabled.permissions, []);
        assert.deepEqual(disabled.enginePermissions, {});
        await assert.rejects(campus.workspace(worker.actor, school.id), { status: 409 });
      } finally {
        await db.productAvailability.update({ where: productWhere, data: { enabled: true } });
      }
      assert.equal((await campus.announcements(worker.actor, school.id)).items[0].title, "Shared Campus");
    });
    await t.test("database guards reject cross-tenant grants, record moves, unsafe deletion and audit mutation", async () => {
      await campus.setup(other.actor, outside.id, { engine: "TVET", displayName: "Other Campus", contactEmail: null, expectedVersion: 0 });
      await assert.rejects(db.campusPermissionGrant.create({ data: { campusId: school.id, membershipId: outsiderMember.id, scope: "TVET", permission: TEACH } }), { code: "P2003" });
      await assert.rejects(db.campusPermissionGrant.create({ data: { campusId: outside.id, membershipId: outsiderMember.id, scope: "GRADE_SCHOOL", permission: TEACH } }));
      const subject = await db.gradeSchoolSubject.create({ data: { campusId: school.id, name: "Mathematics", passingMark: 50 } });
      await assert.rejects(db.gradeSchoolSubject.update({ where: { id: subject.id }, data: { campusId: outside.id } }));
      await assert.rejects(db.gradeSchoolSubject.update({ where: { id: subject.id }, data: { engine: "TVET" } }));
      await assert.rejects(db.virtualCampus.delete({ where: { organizationId: school.id } }), { code: "P2003" });
      await assert.rejects(db.organization.delete({ where: { id: school.id } }), { code: "P2003" });
      const audit = await db.virtualCampusAudit.findFirst({ where: { campusId: school.id } });
      await assert.rejects(db.virtualCampusAudit.update({ where: { id: audit.id }, data: { action: "ALTERED" } }));
      await assert.rejects(db.virtualCampusAudit.delete({ where: { id: audit.id } }));
      const history = await campus.history(owner.actor, school.id);
      assert.equal(history.items.length, version);
      assert.equal(new Set(history.items.map(event => event.campusVersion)).size, version);
      assert.deepEqual(history.firstActivatedAt, (await current()).activatedAt);
      await assert.rejects(campus.history(other.actor, outside.id, { cursor: audit.id }), { status: 404 });
    });
    await t.test("failed audit rolls configuration changes back in the same transaction", async () => {
      const before = await current();
      const failing = createCampusService({ now, prisma: { $transaction: fn => db.$transaction(tx => fn(new Proxy(tx, { get(target, key) { return key === "virtualCampusAudit" ? { create() { throw Error("synthetic audit failure"); } } : Reflect.get(target, key); } }))) } });
      await assert.rejects(failing.settings(owner.actor, school.id, { displayName: "Must roll back", contactEmail: null, expectedVersion: version }), /synthetic audit failure/);
      assert.deepEqual(await current(), before);
    });
    await t.test("student invitations are private, revocable, expiring and never confer school access", async () => {
      const learner = await account("invitee");
      const { username } = await db.account.findUnique({ where: { id: learner.id } });
      const input = { engine: "GRADE_SCHOOL", username };
      const invite = () => campus.inviteStudent(owner.actor, school.id, input);
      const accept = (row, actor = learner.actor, id = school.id) =>
        campus.decideInvitation(actor, id, row.id, { decision: "ACCEPT" });
      await assert.rejects(campus.inviteStudent(worker.actor, school.id, input), { status: 403 });
      const first = await invite();
      await assert.rejects(invite(), { status: 409 });
      await assert.rejects(accept(first, other.actor), { status: 404 });
      await assert.rejects(accept(first, learner.actor, outside.id), { status: 404 });
      await campus.decideInvitation(owner.actor, school.id, first.id, {}, true);
      await assert.rejects(accept(first), { status: 409 });
      const expired = await invite();
      await db.campusStudentInvitation.update({ where: { id: expired.id }, data: {
        createdAt: new Date(now().getTime() - 2000), expiresAt: new Date(now().getTime() - 1000),
      } });
      await assert.rejects(accept(expired), { status: 409 });
      const currentInvite = await invite();
      assert.equal((await campus.personalInvitations(learner.actor, school.id))[0].id, currentInvite.id);
      const race = await Promise.allSettled([accept(currentInvite), accept(currentInvite)]);
      assert.equal(race.filter(result => result.status === "fulfilled").length, 1);
      assert.equal((await campus.studentInvitations(owner.actor, school.id, { engine: input.engine })).find(row => row.id === currentInvite.id).state, "ACCEPTED");
      assert.equal(await db.gradeSchoolStudent.count({ where: { accountId: learner.id } }), 0);
      await assert.rejects(campus.workspace(learner.actor, school.id), { status: 403 });
    });
    await t.test("degree and TVET coexist with private rosters, numbering, lessons and suspension", async (degreeTest) => {
      const school = await org(owner, "LR");
      const start = await campus.setup(owner.actor, school.id, { enabledEngines: ["HIGHER_EDUCATION", "TVET"], displayName: "College", expectedVersion: 0, contactEmail: null });
      await campus.activate(owner.actor, school.id, { expectedVersion: start.version });
      const issue = async (kind, body, actor = owner.actor) => campus.degreeChange(actor, school.id, kind, body);
      const one = await account("degree1"), two = await account("degree2");
      const username = async a => (await db.account.findUniqueOrThrow({ where: { id: a.id } })).username;
      await issue("settings", { prefix: "BWU", includeYear: true, width: 6, maxCredits: 18, subtype: "UNIVERSITY", timezone: "Africa/Monrovia" });
      const faculty = await issue("faculty", { code: "ENG", name: "Engineering" });
      const department = await issue("department", { code: "CSE", name: "Computer Science", facultyId: faculty.id });
      const dean = await account("academic");
      const staffRow = await db.organizationMembership.create({data:{organizationId:school.id,accountId:dean.id,role:"STAFF"}});
      await db.degreeFaculty.createMany({data:Array.from({length:50},(_,i)=>({campusId:school.id,name:"Test "+i,code:"F"+i,archived:false}))});
      const first = await campus.degreeDashboard(owner.actor,school.id);
      const last = await campus.degreeDashboard(owner.actor,school.id,{faculty:"2"});
      assert.equal(first.faculty.length,50);
      assert.equal(last.faculty.length,1);
      assert.equal(first.faculty.some(r=>r.id===last.faculty[0].id),false);
      await assert.rejects(campus.degreeDashboard(owner.actor,school.id,{faculty:"-1"}),{status:400});
      const candidate = await account("degree3");
      const source = await db.program.create({ data: { organizationId: school.id, authorId: owner.id, requestKey: randomUUID(), inputHash: "c".repeat(64), title: "Synthetic admission", description: "Synthetic", type: "SECONDARY", duration: "One year", field: "Education", studyMode: "ON_CAMPUS", countryCode: "LR", location: "Monrovia", requirements: "Synthetic", status: "PUBLISHED" } });
      const cycle = await db.admissionCycle.create({ data: { organizationId: school.id, programId: source.id, authorId: owner.id, requestKey: randomUUID(), inputHash: "d".repeat(64), title: "Synthetic cycle", opensAt: new Date("2029-11-01"), deadline: new Date("2030-04-01"), questions: [], status: "OPEN" } });
      const admission = await db.admissionApplication.create({ data: { cycleId: cycle.id, applicantId: candidate.id, status: "ACCEPTED", answers: {secret:"hidden-text"}, submittedAt: now() } });
      const program = await issue("program", { sourceId:source.id, name: "Software", code: "BSE", departmentId: department.id, qualification: "Bachelor", description: "Degree", duration: "4 years", credits: 120, requirements: "Diploma", graduation: "Pass" });
      const appointment = {role:"DEAN",username:await username(dean),facultyId:faculty.id};
      const leader = await issue("appoint",appointment);
      const delegatedAreas = async () => (await campus.workspace(dean.actor, school.id)).areas.map(area => area.key);
      assert.deepEqual(await delegatedAreas(), ["overview","degree"]);
      await assert.rejects(campus.workspace(dean.actor,school.id,"billing"),{status:403});
      const deanView = await campus.degreeDashboard(dean.actor,school.id);
      assert.deepEqual(deanView.portfolio.map(p => p.id),[program.id]);
      assert.equal(deanView.student,undefined);
      assert.equal(deanView.admission,undefined);
      await assert.rejects(issue("appoint",appointment,dean.actor),{status:403});
      await db.organizationMembership.update({where:{id:staffRow.id},data:{enabled:false,version:{increment:1}}});
      await assert.rejects(campus.degreeDashboard(dean.actor,school.id),{status:403});
      await db.organizationMembership.update({where:{id:staffRow.id},data:{enabled:true,version:{increment:1}}});
      await assert.rejects(campus.degreeDashboard(dean.actor,school.id),{status:403});
      await assert.rejects(delegatedAreas(),{status:403});
      await issue("revokeAppointment",{id:leader.id});
      const { id: curriculumId } = await issue("curriculum", { programId: program.id, revision: 1, level: "Foundation" });
      const year = await issue("year", { name: "2030", start: "2030-01-01T00:00:00Z", end: "2030-12-31T00:00:00Z" });
      const term = { yearId: year.id, name: "First", kind: "SEMESTER", start: "2030-01-01T00:00:00Z", end: "2030-06-01T00:00:00Z", opens: "2030-01-01T00:00:00Z", closes: "2030-03-01T00:00:00Z" };
      const { id: termId } = await issue("term", term);
      await assert.rejects(issue("term", { ...term, name: "Overlap" }), { status: 409 });
      const { id: courseId } = await issue("course", { curriculumId, name: "Programming", code: "CS1", credits: 3, hours: 45, elective: false, published: true, description: "Systems", objectives: "Build" });
      const intro = await issue("course", { curriculumId, name:"Intro", code:"CS0", credits:2, hours:20, elective:false, published:false, description:"Primer", objectives:"Read" });
      await issue("releaseCourse",{courseId:intro.id});
      await issue("requirement",{courseId,requiredId:intro.id,concurrent:false});
      await assert.rejects(issue("requirement",{courseId:intro.id,requiredId:courseId,concurrent:true}),{status:409});
      const copy = await issue("duplicateCourse",{courseId,code:"CS2"});
      const edit = {courseId:copy.id,name:"Systems",description:"Systems",objectives:"Develop",credits:4,hours:40,elective:true,revision:1};
      await issue("editCourse",edit);
      await assert.rejects(issue("editCourse",edit),{status:409});
      await assert.rejects(issue("editCourse",{...edit,courseId}),{status:409});
      assert.equal(await db.degreeRevision.count({where:{courseId:copy.id}}),1);
      assert.equal(await db.degreeRequirement.count({where:{courseId:copy.id}}),1);
      const offer = { termId, courseId, section: "A", capacity: 1, username: await username(owner), room: "101", weekday: 2, mode: "PHYSICAL", startMinute: 480, endMinute: 540 };
      const { id: offeringId } = await issue("offering", offer);
      await assert.rejects(issue("offering", { ...offer, section: "B" }), { status: 409 });
      await assert.rejects(issue("student",{curriculumId,username:await username(owner)}),{status:403});
      const students = await Promise.all([one,two].map(async a => issue("student", { curriculumId, username: await username(a) })));
      assert.deepEqual(students.map(r => r.number).sort(), ["BWU-2030-000001","BWU-2030-000002"]);
      for (const row of students) await issue("status", { studentId: row.id, expected: "REGISTERED", status: "ACTIVE" });
      const placement = { curriculumId, admissionId:admission.id };
      const inbox = (await campus.degreeDashboard(owner.actor,school.id)).admission;
      assert.equal(inbox[0].id, admission.id);
      assert.equal(JSON.stringify(inbox).includes("hidden-text"),false);
      await assert.rejects(issue("place", placement, candidate.actor),{status:403});
      await issue("place", placement);
      await assert.rejects(issue("place", placement),{status:404});
      await assert.rejects(campus.degreeDashboard(candidate.actor,school.id),{status:403});
      assert.equal((await db.degreeStudent.findUniqueOrThrow({where:{admissionId:admission.id}})).status,"REGISTERED");
      const studentId = students[0].id;
      const gradingBands = "A 85 4\nB 70 3\nF 0 0";
      await issue("grading",{termId,gradingBands});
      await assert.rejects(issue("registerTerm",{termId,studentId,curriculumId},one.actor),{status:403});
      for (const student of students) await issue("registerTerm",{termId,studentId:student.id,curriculumId});
      await assert.rejects(issue("registerTerm",{termId,studentId,curriculumId}),{status:409});
      await assert.rejects(issue("grading",{termId,gradingBands}),{status:409});
      const next = await issue("term",{...term,name:"Second",start:term.end,end:"2030-11-01T00:00:00Z"});
      const advanced = await issue("curriculum",{programId:program.id,revision:2,level:"Advanced"});
      await issue("registerTerm",{termId:next.id,studentId,curriculumId:advanced.id});
      const returning = await campus.degreeDashboard(one.actor,school.id);
      assert.equal(returning.history.length,2);
      assert.equal(returning.history[0].curriculum.level,"Advanced");
      assert.equal(returning.history[1].term.gradingBands,gradingBands);
      assert.equal(returning.me.number,students[0].number);
      const award = {studentId,courseId:intro.id,evidence:"Record-A"};
      await assert.rejects(issue("request",{offeringId},one.actor),{status:409});
      await assert.rejects(issue("priorCredit",award,one.actor),{status:403});
      await issue("priorCredit",award);
      await issue("priorCredit",{...award,studentId:students[1].id,evidence:"Record-B"});
      const history = (await campus.degreeDashboard(one.actor,school.id)).credits;
      assert.equal(history[0].credits,2);
      assert.equal("evidence" in history[0],false);
      const dual = await db.organizationMembership.create({data:{organizationId:school.id,accountId:one.id,role:"STAFF"}});
      const priorDuty = await issue("duty",{offeringId,username:await username(one),duty:"ASSISTANT"});
      await assert.rejects(issue("request",{offeringId},one.actor),{status:403});
      await db.organizationMembership.update({where:{id:dual.id},data:{version:{increment:1}}});
      assert.deepEqual((await campus.degreeDashboard(one.actor,school.id)).duties,[]);
      await assert.rejects(campus.workspace(one.actor,school.id,"degree"),{status:403});
      await issue("request", { offeringId }, one.actor);
      await issue("revokeDuty",{id:priorDuty.id});
      const queue = async () => (await campus.degreeDashboard(owner.actor, school.id)).requests;
      const [{ requestId }] = await queue();
      await assert.rejects(campus.degreeRoom(one.actor, school.id, offeringId));
      await assert.rejects(issue("request", { offeringId }, one.actor), { status: 409 });
      await assert.rejects(issue("retract", { requestId }, two.actor), { status: 409 });
      await assert.rejects(issue("decide", { requestId, approve:true }, one.actor), { status: 403 });
      await issue("retract", { requestId }, one.actor);
      await issue("request", { offeringId }, one.actor);
      await assert.rejects(issue("decide", { requestId, approve:true }), { status: 409 });
      const grantRow = await db.campusPermissionGrant.create({data:{campusId:school.id,membershipId:dual.id,
        scope:"HIGHER_EDUCATION",permission:"organization.campus.register",enabled:true}});
      const decisionInput = {requestId:(await queue())[0].requestId,approve:true};
      await assert.rejects(issue("decide",decisionInput,one.actor),{status:403});
      await assert.rejects(issue("status",{studentId,expected:"ACTIVE",status:"DEFERRED"},one.actor),{status:403});
      await assert.rejects(issue("duty",{offeringId,username:await username(one),duty:"EXAM_OFFICER"}),{status:409});
      await db.campusPermissionGrant.updateMany({where:{campusId:school.id,membershipId:dual.id,permission:grantRow.permission},data:{enabled:false,version:{increment:1}}});
      await degreeTest.test("D14 registration revocation leaves academic management without learner records or decisions", async () => {
        const admin = await account("catalog");
        const membership = await db.organizationMembership.create({ data: {
          organizationId: school.id, accountId: admin.id, role: "STAFF",
        } });
        const set = async (permission, enabled, expectedGrantVersion = 0) => {
          const current = await db.virtualCampus.findUniqueOrThrow({ where: { organizationId: school.id } });
          await campus.setPermission(owner.actor, school.id, membership.id, {
            scope: "HIGHER_EDUCATION", permission, enabled, expectedGrantVersion, expectedVersion: current.version,
          });
        };
        const read = () => campus.degreeDashboard(admin.actor, school.id);
        await set(ACADEMICS, true);
        await set(grantRow.permission, true);
        assert.equal((await read()).requests[0].requestId, decisionInput.requestId);
        await set(grantRow.permission, false, 1);
        const limited = await read();
        assert.equal(limited.manager, true);
        assert.equal(limited.registrar, false);
        assert.ok(limited.course.length);
        const readers = [owner, admin, one, two];
        let index = 0;
        await measureReads("Degree mixed roles", async () => {
          const reader = readers[index++ % readers.length];
          return { reader, view: await campus.degreeDashboard(reader.actor, school.id) };
        }, ({ reader, view }) => {
          if (reader === owner) return view.requests[0]?.requestId === decisionInput.requestId;
          if (view.requests || view.student || view.admission || view.progression) return false;
          if (reader === admin) return view.manager && !view.registrar;
          return view.me?.id === students[reader === one ? 0 : 1].id;
        });
        for (const key of ["requests", "student", "admission", "progression"]) assert.equal(limited[key], undefined);
        await assert.rejects(issue("decide", decisionInput, admin.actor), { status: 403 });
        assert.equal((await queue())[0].requestId, decisionInput.requestId);
        await set(ACADEMICS, false, 1);
        await assert.rejects(read(), { status: 403 });
      });
      await issue("decide",decisionInput);
      assert.equal((await queue()).length,0);
      await assert.rejects(issue("enroll", { studentId: students[1].id, offeringId }), { status: 409 });
      const room = actor => campus.degreeRoom(actor, school.id, offeringId);
      await degreeTest.test("Degree assessments serialize attempts, isolate drafts and preserve corrected results", async () => {
        const deadline = new Date(now().getTime()+1000);
        const closed = createCampusService({prisma:db, now:()=>deadline});
        const atDeadline = (kind, body, actor=owner.actor) => closed.degreeChange(actor, school.id, kind, body);
        const task = {offeringId, title:"Analysis", instructions:"Explain.", maximum:100, kind:"EXAM",deadline:deadline.toISOString()};
        await assert.rejects(issue("publishTask",task,one.actor),{status:403});
        const {id:taskId} = await issue("publishTask",task);
        const answer = {offeringId,taskId,answer:"A private answer"};
        await assert.rejects(issue("submitTask",answer,two.actor));
        await assert.rejects(issue("submitTask",{...answer,taskId:randomUUID()},one.actor),{status:404});
        await Promise.all([1,2].map(()=>issue("submitTask",answer,one.actor)));
        const [published] = (await room(one.actor)).tasks;
        assert.equal(published.closed,false);
        assert.deepEqual(published.attempts.map(a=>a.revision),[2,1]);
        await assert.rejects(atDeadline("submitTask",answer,one.actor),{status:409});
        const read = () => closed.degreeRoom(one.actor,school.id,offeringId);
        assert.equal((await read()).tasks[0].closed,true);
        const target = {offeringId,taskId,studentId};
        const draft = {...target,expected:0,attempt:2,points:80,feedback:"First draft"};
        await assert.rejects(atDeadline("draftMark",draft,one.actor),{status:403});
        await assert.rejects(atDeadline("draftMark",{...draft,points:101}),{status:409});
        await atDeadline("draftMark",draft);
        assert.deepEqual((await read()).tasks[0].marks,[]);
        const release = await atDeadline("releaseMark",{...target,expected:1});
        assert.equal((await read()).tasks[0].marks[0].feedback,draft.feedback);
        const result = {offeringId,studentId,expected:0,markIds:[release.id],reason:""};
        const original = await atDeadline("publishResult",result);
        await assert.rejects(atDeadline("publishResult",result),{status:409});
        await atDeadline("draftMark",{...draft,expected:2,points:85,feedback:"Revised"});
        assert.equal((await read()).tasks[0].marks[0].points,80);
        const corrected = await atDeadline("releaseMark",{...target,expected:3});
        const revision = {...result,expected:1,markIds:[corrected.id]};
        await assert.rejects(atDeadline("publishResult",revision),{status:409});
        await atDeadline("publishResult",{...revision,reason:"Rechecked answer"});
        assert.deepEqual((await read()).results.map(r=>[r.revision,r.grade]),[[2,"A"],[1,"B"]]);
        const transcript = (await campus.degreeDashboard(one.actor,school.id)).transcript;
        const totals = (await campus.degreeDashboard(one.actor, school.id)).termTotals;
        assert.equal(totals.length, 1);
        assert.deepEqual([totals[0].id, totals[0].courses, totals[0].listedCredits, totals[0].earned, totals[0].maximum], [termId, 1, 3, 85, 100]);
        assert.deepEqual((await campus.degreeDashboard(two.actor, school.id)).termTotals, []);
        assert.equal((await campus.degreeDashboard(owner.actor, school.id)).termTotals, undefined);
        assert.equal(transcript.length,1);
        assert.deepEqual(transcript[0].results.map(row=>row.grade),["A","B"]);
        assert.equal("reason" in transcript[0].results[0],false);
        assert.deepEqual((await campus.degreeDashboard(two.actor,school.id)).transcript,[]);
        assert.equal((await campus.degreeDashboard(owner.actor,school.id)).transcript,undefined);
        const engine = "HIGHER_EDUCATION";
        const change = fields => campus.financeChange(owner.actor, school.id, { engine, requestKey: randomUUID(), ...fields });
        const fee = await change({ action: "SCHEDULE", periodId: termId, programId: program.id,
          effective: "2030-01-01", until: "2030-03-31", currency: "USD", lines: [{ kind: "REGISTRATION", label: "Lab", cents: "1000" }] });
        const invoice = await change({ action: "ISSUE", parentId: fee.id, username: await username(one), due: "2030-03-31" });
        const mine = () => campus.personalFinance(one.actor, school.id, { engine });
        assert.equal((await mine()).invoices[0].id, invoice.id);
        assert.deepEqual((await campus.personalFinance(two.actor, school.id, { engine })).invoices, []);
        const cancellation = await change({ action: "CANCEL", parentId: invoice.id,
          reason: "Reissue with corrected charges", evidence: "Reissue memo 1" });
        assert.equal((await mine()).invoices[0].outstanding, "1000");
        const review = { engine, action: "REVIEW", parentId: cancellation.id, requestKey: randomUUID(),
          decision: "APPROVE", reason: "Checked reissue memo" };
        await assert.rejects(change(review), { status: 403 });
        const finance = await account("finance");
        await db.organizationMembership.create({ data: { organizationId: school.id, accountId: finance.id,
          role: "STAFF", permissions: ["organization.campus.billing.manage"] } });
        const approve = () => campus.financeChange(finance.actor, school.id, review);
        const decision = await approve();
        assert.deepEqual(await approve(), decision);
        await assert.rejects(campus.personalFinance(one.actor, school.id, { engine, linkId: randomUUID() }), { status: 403 });
        await db.organizationMembership.updateMany({ where: { organizationId: school.id, accountId: finance.id },
          data: { permissions: [] } });
        await assert.rejects(approve(), { status: 403 });
        await assert.rejects(campus.financeOverview(finance.actor, school.id, { engine }), { status: 403 });
        assert.equal(await db.virtualCampusAudit.count({ where: { campusId: school.id, actorId: finance.id,
          action: "FINANCE_DECISION", data: { path: ["proposalId"], equals: cancellation.id } } }), 1);
        assert.equal((await mine()).invoices[0].outstanding, "0");
        assert.equal((await mine()).invoices[0].status, "CANCELLED");
        await assert.rejects(db.degreeAttempt.delete({where:{id:published.attempts[0].id}}),/append-only/);
        await assert.rejects(db.degreeResult.update({where:{id:original.id},data:{grade:"F"}}),/append-only/);
      });
      await assert.rejects(room(two.actor));
      await assert.rejects(campus.degreeDashboard(one.actor, outside.id), { status: 403 });
      const { id: moduleId } = await issue("module", { offeringId, title: "Unit", published: true, position: 1 });
      const { id: lessonId } = await issue("lesson", { offeringId, moduleId, title: "Intro", body: "Private", position: 1, published: false, minutes: 10 });
      assert.equal((await room(one.actor)).modules[0].degreeLessonRows.length, 0);
      await assert.rejects(issue("complete", { offeringId, lessonId }, one.actor));
      await issue("publish", { offeringId, id: lessonId, type: "lesson", published: true });
      const ref = {offeringId,id:lessonId,resourceTitle:"Reading",resourceUrl:"https://openstax.org/details/books/calculus-volume-1"};
      await assert.rejects(issue("reference",ref,one.actor),{status:403});
      await assert.rejects(issue("reference",{...ref,resourceUrl:"https://example.invalid"}),{status:400});
      await issue("reference",ref);
      assert.equal((await room(one.actor)).modules[0].degreeLessonRows[0].resourceUrl,ref.resourceUrl);
      const release = { offeringId, id:moduleId, title:"Unit", position:1, sequential:true, archived:false, releaseAt:null };
      await assert.rejects(issue("editModule",release,one.actor),{status:403});
      await issue("editModule",release);
      const later = await issue("lesson",{offeringId,moduleId,title:"Second",position:2,published:true,body:"Locked",minutes:5});
      assert.equal((await room(one.actor)).modules[0].degreeLessonRows.length,1);
      await assert.rejects(issue("complete",{offeringId,lessonId:later.id},one.actor),{status:403});
      await issue("complete", { offeringId, lessonId }, one.actor);
      assert.equal((await room(one.actor)).modules[0].degreeLessonRows.length,2);
      const topic = await issue("post", { offeringId, kind: "DISCUSSION", body: "Question" }, one.actor);
      const reply = { offeringId, parentId:topic.id, body:"Response" };
      const answer = await issue("reply",reply);
      await assert.rejects(issue("reply",reply,two.actor));
      const lock = { offeringId, id:topic.id, locked:true };
      await assert.rejects(issue("lock",lock,one.actor),{status:403});
      await issue("lock",lock);
      await assert.rejects(issue("reply",reply,one.actor),{status:404});
      const report = await issue("report",{offeringId,postId:answer.id,category:"SPAM"},one.actor);
      assert.equal((await room(one.actor)).reports.length,0);
      const alerts = (await room(owner.actor)).reports;
      assert.equal(alerts.length,1);
      assert.equal("reporterId" in alerts[0],false);
      await issue("review",{offeringId,id:report.id});
      await issue("hide",{offeringId,id:topic.id});
      assert.equal((await room(one.actor)).posts.length,0);
      const attendance = { offeringId, studentId, mark: "PRESENT", heldOn: "2030-01-29" };
      await assert.rejects(issue("attendance", attendance, one.actor), { status: 403 });
      const mark = await issue("attendance", attendance);
      assert.equal((await room(one.actor)).attendance.length, 0);
      const decision = { offeringId, id: mark.id, revision: 1 };
      await assert.rejects(issue("finalize", decision, one.actor), { status: 403 });
      await issue("finalize", decision);
      const correction = { ...decision, mark: "LATE", reason: "Roll call confirmed" };
      await assert.rejects(issue("correct", correction), { status: 409 });
      await issue("correct", { ...correction, revision: 2 });
      assert.equal((await room(owner.actor)).history[0].data.before, "PRESENT");
      assert.equal((await room(one.actor)).history.length, 0);
      assert.equal((await room(one.actor)).attendance[0].mark, "LATE");
      const learnerView = await campus.degreeDashboard(one.actor,school.id);
      assert.equal(learnerView.current.name,"First");
      assert.equal(learnerView.activity,undefined);
      assert.equal(learnerView.teaching,undefined);
      assert.deepEqual(learnerView.offerings[0].progress,{total:2,completed:1,present:1,marked:1});
      assert.equal((await campus.degreeDashboard(owner.actor,school.id)).teaching.students,1);
      const announcement = await issue("post",{offeringId,kind:"ANNOUNCEMENT",body:"Private course message"});
      const notices = await db.platformNotification.findMany({where:{eventKey:"degree:post:" + announcement.id + ":0"}});
      assert.deepEqual(notices.map(n => n.recipientId),[one.id]);
      assert.equal(notices[0].actorAccountId,null);
      assert.equal(notices[0].href,"/learning?view=campus");
      assert.equal(notices[0].title.includes("Private course message"),false);
      assert.equal(await db.platformNotification.count({where:{recipientId:one.id,eventKey:{startsWith:"degree:reply:"}}}),1);
      const result = await room(one.actor);
      assert.equal(result.roster.length, 0);
      assert.equal(result.attendance.length, 1);
      const roll = {offeringId,heldOn:"2030-01-30",finalize:true,marks:[{studentId,mark:"PRESENT"}]};
      await assert.rejects(issue("rollCall",roll,one.actor),{status:403});
      await assert.rejects(issue("rollCall",{...roll,marks:[...roll.marks,...roll.marks]}),{status:400});
      await assert.rejects(issue("rollCall",{...roll,marks:[...roll.marks,{studentId:students[1].id,mark:"LATE"}]}),{status:409});
      const batch = await issue("rollCall",roll);
      await assert.rejects(issue("rollCall",roll),{status:409});
      assert.equal((await room(one.actor)).attendance.length,2);
      assert.equal(await db.platformNotification.count({where:{eventKey:"degree:roll-call:"+batch.id}}),1);
      assert.equal(result.modules[0].degreeLessonRows[0]._count.degreeProgressRows, 1);
      const link = { offeringId, url: "https://meet.google.com/abc-defg-hij", startsAt: "2030-02-01T11:55:00Z", endsAt: "2030-02-01T12:40:00Z" };
      await assert.rejects(issue("meeting", { ...link, url: "https://example.invalid" }), { status: 400 });
      const shift = {offeringId,username:offer.username,weekday:3,startMinute:480,endMinute:540,revision:1,room:"Room 2"};
      await assert.rejects(issue("reschedule",shift,one.actor),{status:403});
      await issue("reschedule",shift);
      await assert.rejects(issue("reschedule",shift),{status:409});
      assert.equal((await room(one.actor)).offering.weekday,3);
      const occurrence = {offeringId,originalDate:"2030-02-06"};
      await assert.rejects(issue("cancelClass",occurrence,one.actor),{status:403});
      await issue("cancelClass",occurrence);
      await assert.rejects(issue("cancelClass",occurrence),{status:409});
      const replacement = {offeringId,originalDate:"2030-02-13",startsAt:"2030-02-15T12:00:00Z",endsAt:"2030-02-15T13:00:00Z",room:"Lab"};
      await issue("moveClass",replacement);
      await assert.rejects(issue("moveClass",{...replacement,originalDate:"2030-02-20"}),{status:409});
      assert.equal((await campus.degreeDashboard(one.actor,school.id)).exceptions.length,2);
      assert.deepEqual((await campus.degreeDashboard(one.actor,school.id)).agenda,[]);
      await assert.rejects(issue("window",{termId,name:"Holiday",category:"HOLIDAY",start:replacement.startsAt,end:replacement.endsAt}),{status:409});
      await assert.rejects(issue("offering",{...offer,section:"B",weekday:5,startMinute:720,endMinute:780}),
        {status:409,message:"Conflicting rescheduled class."});
      await assert.rejects(issue("meeting",{...link,startsAt:replacement.startsAt,endsAt:replacement.endsAt}),
        {status:409,message:"Conflicting rescheduled class."});
      const delegation = {offeringId,username:await username(dean),duty:"ASSISTANT"};
      await assert.rejects(issue("duty",delegation,one.actor),{status:403});
      const assistant = await issue("duty",delegation);
      assert.deepEqual(await delegatedAreas(), ["overview","degree"]);
      await issue("propose",{offeringId,title:"Unpublished",position:7},dean.actor);
      await assert.rejects(room(dean.actor));
      assert.equal((await room(one.actor)).modules.length,1);
      const exam = {offeringId,name:"Exam",room:"Lab",startsAt:"2030-04-01T10:00:00Z",endsAt:"2030-04-01T11:00:00Z"};
      await assert.rejects(issue("sitting",exam,dean.actor),{status:403});
      await issue("revokeDuty",{id:assistant.id});
      await assert.rejects(delegatedAreas(),{status:403});
      await assert.rejects(campus.degreeDashboard(dean.actor,school.id),{status:403});
      await issue("duty",{...delegation,duty:"EXAM_OFFICER"});
      await assert.rejects(issue("sitting",exam,dean.actor),{status:409});
      await issue("window",{termId,name:"Exams",category:"EXAM",start:"2030-04-01T00:00:00Z",end:"2030-04-02T00:00:00Z"});
      const sitting = await issue("sitting",exam,dean.actor);
      await assert.rejects(issue("sitting",exam,dean.actor),{status:409});
      assert.equal((await campus.degreeDashboard(one.actor,school.id)).sittings.length,1);
      const offPage = await campus.degreeDashboard(owner.actor,school.id,{offerings:"2"});
      assert.equal(offPage.offerings.length,0);
      assert.deepEqual(offPage.sittings.map(row => row.id),[sitting.id]);
      assert.deepEqual((await campus.degreeDashboard(two.actor,school.id)).sittings,[]);
      await issue("cancelSitting",{id:sitting.id,offeringId},dean.actor);
      for (const [action,title] of [["sitting","An examination has been scheduled."],["cancelSitting","An examination has been cancelled."]]) {
        const recipients = await db.platformNotification.findMany({
          where:{eventKey:"degree:"+action+":"+sitting.id+":0"},
          select:{recipientId:true,title:true,href:true},
        });
        assert.deepEqual(recipients,[{recipientId:one.id,title,href:"/learning?view=campus"}]);
      }
      const holiday = {termId,name:"Break",category:"HOLIDAY",start:"2030-02-01T00:00:00Z",end:"2030-02-02T00:00:00Z"};
      await assert.rejects(issue("window",holiday,one.actor),{status:403});
      const event = await issue("window",holiday);
      await assert.rejects(issue("window",{...holiday,category:"EXAM"}),{status:409});
      await assert.rejects(issue("meeting",link),{status:409});
      await issue("cancelWindow",{id:event.id});
      const meeting = await issue("meeting", link);
      await assert.rejects(issue("window",holiday),{status:409});
      assert.equal((await room(one.actor)).meetings[0].url, link.url);
      await issue("cancel", { offeringId, id: meeting.id });
      assert.equal((await room(one.actor)).meetings[0].url, undefined);
      const objects = new Map();
      const storage = { quota: 1048576, put: async (key, bytes) => objects.set(key, bytes), get: async key => objects.get(key), delete: async key => objects.delete(key) };
      const files = createCampusService({ prisma: db, now, materialStorage: storage });
      const path = { organizationId: school.id, section: offeringId, lesson: lessonId };
      const sharp = (await import("sharp")).default;
      const bytes = await sharp({ create: { width:256, height:256, channels:3, background:"blue" } }).png().toBuffer();
      await assert.rejects(files.uploadMaterial(one.actor, path, bytes, "image/png"), { status: 403 });
      await assert.rejects(files.uploadMaterial(owner.actor, path, bytes, "application/pdf"), { status: 415 });
      const resource = await files.uploadMaterial(owner.actor, path, bytes, "image/png");
      path.resource = resource.id;
      assert.equal((await files.readMaterial(one.actor, path)).type, "image/webp");
      assert.equal(JSON.stringify(await room(one.actor)).includes("objectKey"), false);
      await issue("editModule",{...release,releaseAt:"2030-02-02T00:00:00Z"});
      assert.equal((await room(one.actor)).modules.length,0);
      await assert.rejects(files.readMaterial(one.actor,path));
      await issue("editModule",{...release,archived:true});
      await assert.rejects(files.readMaterial(one.actor,path));
      await issue("editModule",release);
      await assert.rejects(files.readMaterial(two.actor, path));
      await assert.rejects(files.readMaterial(one.actor, { ...path, organizationId: outside.id }));
      await issue("publish", { offeringId, id: lessonId, type: "lesson", published: false });
      await assert.rejects(files.readMaterial(one.actor, path));
      await issue("publish", { offeringId, id: lessonId, type: "lesson", published: true });
      await issue("status", { studentId, expected: "ACTIVE", status: "SUSPENDED" });
      await assert.rejects(room(one.actor), { status: 403 });
      const afterSuspension = await issue("post",{offeringId,kind:"ANNOUNCEMENT",body:"Later message"});
      assert.equal(await db.platformNotification.count({where:{eventKey:"degree:post:"+afterSuspension.id+":0"}}),0);
      await assert.rejects(files.readMaterial(one.actor, path), { status: 403 });
      await files.removeMaterial(owner.actor, path);
      await issue("status", { studentId, expected: "SUSPENDED", status: "ACTIVE" });
      await issue("status", { studentId, expected: "ACTIVE", status: "GRADUATED" });
      await assert.rejects(issue("status", { studentId, expected: "GRADUATED", status: "ACTIVE" }), { status: 409 });
      await issue("status", { studentId, expected: "GRADUATED", status: "ARCHIVED" });
      const { progression } = await campus.degreeDashboard(owner.actor, school.id);
      assert.deepEqual(progression.slice(0, 2).map(e => [e.previous, e.status]), [
        ["GRADUATED", "ARCHIVED"], ["ACTIVE", "GRADUATED"],
      ]);
      assert.equal(progression[0].number, students[0].number);
      assert.equal((await campus.degreeDashboard(two.actor, school.id)).progression, undefined);
      await assert.rejects(room(one.actor), { status: 403 });
      assert.equal(await db.degreeResult.count({ where: { campusId: school.id, studentId, offeringId } }), 2);
      assert.equal(objects.size, 0);
    });
    await t.test("fresh staff invitations cannot resurrect previous academic grants", async () => {
      const staff = createOrganizationStaffService({ prisma: db, now });
      await db.organizationMembership.update({ where: { id: member.id }, data: { enabled: false } });
      const invite = async (expiresAt, state = "PENDING") => db.organizationInvitation.create({ data: {
        organizationId: school.id, senderId: owner.id, recipientId: worker.id,
        permissions: ["organization.posts.publish"], idempotencyKey: randomUUID(),
        inputHash: "a".repeat(64), expiresAt, state,
      } });
      const respond = row => staff.respond(worker.id, worker.sessionId, row.id, { decision: "ACCEPT", expectedVersion: row.version });
      const future = new Date(now().getTime() + 60000);
      await assert.rejects(respond(await invite(now())), { status: 409 });
      await db.organizationInvitation.deleteMany({ where: { organizationId: school.id, recipientId: worker.id } });
      await assert.rejects(respond(await invite(future, "CANCELLED")), { status: 409 });
      const fresh = await invite(future);
      await assert.rejects(staff.respond(other.id, other.sessionId, fresh.id, { decision: "ACCEPT", expectedVersion: fresh.version }), { status: 404 });
      assert.equal((await respond(fresh)).state, "ACCEPTED");
      await assert.rejects(respond(fresh), { status: 409 });
      assert.equal(await db.campusPermissionGrant.count({ where: { campusId: school.id, membershipId: member.id, enabled: true } }), 0);
      await assert.rejects(campus.publish(worker.actor, school.id, { requestKey: randomUUID(), title: "Denied", body: "Previous appointment" }), { status: 403 });
      assert.equal(await db.organizationStaffAudit.count({ where: { organizationId: school.id, entityId: member.id, action: "CAMPUS_GRANTS_REVOKED" } }), 1);
    });
  } finally {
    await db.organizationInvitation.deleteMany({ where: { organizationId: { in: organizations } } });
    await db.organizationStaffAudit.deleteMany({ where: { organizationId: { in: organizations } } });
    await db.campusStudentInvitation.deleteMany({ where: { campusId: { in: organizations } } });
    await db.$transaction(async tx=>{
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
      for (const model of ["degreeResult","degreeMark","degreeAttempt","degreeTask"])
        await tx[model].deleteMany({where:{campusId:{in:organizations}}});
    });
    await db.degreeReport.deleteMany({where:{campusId:{in:organizations}}});
    await db.degreePost.deleteMany({where:{campusId:{in:organizations},parentId:{not:null}}});
    for (const entity of ["Exception","Revision","Duty","Sitting","Registration","Appointment","Window","Requirement","PriorCredit","Resource","Meeting","Attendance","Post","Progress","Lesson","Module","Enrollment","Offering","Student","Course","Term","Year","Curriculum","Program","Department","Faculty","Settings"]) {
      await db["degree" + entity].deleteMany({ where: { campusId: { in: organizations } } });
    }
    await db.admissionApplication.deleteMany({where:{cycle:{organizationId:{in:organizations}}}});
    await db.admissionCycle.deleteMany({where:{organizationId:{in:organizations}}});
    await db.program.deleteMany({where:{organizationId:{in:organizations}}});
    await clearCampusFoundation(db, organizations);
    await db.gradeSchoolSubject.deleteMany({ where: { campusId: { in: organizations } } });
    if (oldProduct) await db.productAvailability.update({ where: productWhere, data: { enabled: oldProduct.enabled } });
    else await db.productAvailability.deleteMany({ where: { product: "VIRTUAL_CAMPUS", countryCode: "LR" } });
    await db.platformNotification.deleteMany({ where: { recipientId: { in: accounts } } });
    await db.campusAnnouncement.deleteMany({ where: { campusId: { in: organizations } } });
    await db.virtualCampusAudit.deleteMany({ where: { campusId: { in: organizations } } });
    await db.virtualCampus.deleteMany({ where: { organizationId: { in: organizations } } });
    await clearOrganizationProfiles(db, organizations);
    await db.organizationOperatingLocation.deleteMany({ where: { organizationId: { in: organizations } } });
    await db.organizationMembership.deleteMany({ where: { organizationId: { in: organizations } } });
    await db.organization.deleteMany({ where: { id: { in: organizations } } });
    await db.organizationRequest.deleteMany({ where: { id: { in: requests } } });
    await db.session.deleteMany({ where: { accountId: { in: accounts } } });
    await db.mfaAudit.deleteMany({ where: { accountId: { in: accounts } } });
    await db.mfaFactor.deleteMany({ where: { accountId: { in: accounts } } });
    await db.account.deleteMany({ where: { id: { in: accounts } } });
    await db.person.deleteMany({ where: { id: { in: people } } });
    await db.$disconnect();
  }
});

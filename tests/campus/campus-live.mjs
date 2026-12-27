import { test, expect } from "@playwright/test";
import { randomUUID, randomBytes } from "node:crypto";
import express from "express";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { createSessionService, tokenHash } from "../../backend/src/modules/auth/session.service.js";
import { createCampusPreviewRoutes } from "../../backend/src/modules/campus/campus-preview.routes.js";
import { seedOrganizationProfile } from "../../backend/test-support/organization-profile-seed.js";

test("activate campus, invite a learner and accept without acquiring staff access", async ({ page, context }) => {
  const connectionString = process.env.TEST_DATABASE_URL;
  const target = new URL(connectionString);
  if (process.env.GITHUB_ACTIONS !== "true" || target.hostname !== "127.0.0.1" || target.pathname !== "/brightway_campus_browser_test") throw Error("Isolated Actions database required");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  const now = () => new Date();
  const accounts = [], people = [], requests = [], organizations = [];
  const productWhere = { product_countryCode: { product: "VIRTUAL_CAMPUS", countryCode: "LR" } };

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
      expiresAt: new Date(Date.now() + 3600000), mfaVersion: 1, mfaVerifiedAt: now() } });
    return { username: a.username, token, id: a.id, sessionId: session.id, actor: { accountId: a.id, sessionId: session.id } };
  }
  async function org(owner, country, secondary = false, type = "SCHOOL") {
    const name = "Synthetic Campus " + randomUUID().slice(0, 8);
    const assignedAgentId = accounts.find(id => id !== owner.id);
    const decidedById = accounts.find(id => id !== owner.id && id !== assignedAgentId);
    const req = await db.organizationRequest.create({ data: { applicantId: owner.id,
      assignedAgentId, decidedById, decidedAt: now(), version: 4, idempotencyKey: randomUUID(),
      inputHash: "a".repeat(64), fingerprint: randomUUID(), name, type, offersTraining: true,
      representativeRole: "Administrator", countryCode: country, region: "Testing", city: "Test City",
      address: "Synthetic test address", status: "APPROVED", targetAt: now() } });
    requests.push(req.id);
    const row = await db.organization.create({ data: { requestId: req.id, name, type,
      offersTraining: true, verifiedAt: now(), memberships: { create: { accountId: owner.id, role: "PRIMARY_ADMIN" } },
      locations: { create: [{ countryCode: country, region: "Testing", city: "Test City", address: "Synthetic site", verifiedAt: now() },
        ...(secondary ? [{ countryCode: "LR", region: "Montserrado", city: "Monrovia", address: "Verified Liberia operation",
          verifiedAt: now(), primary: false }] : [])] } } });
    organizations.push(row.id);
    return seedOrganizationProfile(db, row.id, now());
  }  let server;
  try {
    await db.productAvailability.upsert({ where: productWhere, create: { product: "VIRTUAL_CAMPUS", countryCode: "LR", enabled: true }, update: { enabled: true } });
    const owner = await account("owner"), learner = await account("learner");
    await account("reviewer");
    const { id } = await org(owner, "LR");
    const app = express(), origin = "http://127.0.0.1:4187";
    const sessions = createSessionService({ prisma: db, now });
    app.use(express.json());
    app.use("/api/v1", createCampusPreviewRoutes({ prisma: db, sessions, clientUrl: origin, nodeEnv: "test",
      config: { VIRTUAL_CAMPUS_PREVIEW_ENABLED: "true", VIRTUAL_CAMPUS_PREVIEW_ORGANIZATION_IDS: id } }));
    app.use((e, req, res, next) => res.status(e.status || 500).json({ success: false, message: e.message }));
    server = app.listen(0, "127.0.0.1");
    await new Promise(resolve => server.once("listening", resolve));
    let current = owner;
    const signIn = async actor => {
      current = actor;
      await context.addCookies([{ url: origin, name: "brightway_session", value: actor.token, httpOnly: true }]);
    };
    await signIn(owner);
    await page.route("**/api/**", async route => {
      const { pathname, search } = new URL(route.request().url());
      if (!pathname.startsWith("/api/")) return route.continue();
      // Only Campus traffic uses the real backend. Stub unrelated shell requests.
      if (pathname.endsWith("/auth/me")) return route.fulfill({ json: { success: true, data: { account: { id: current.id, username: current.username, person: { firstName: "Test", lastName: "User" } } } } });
      if (pathname.includes("/organization-workspace/") && pathname.includes("/campus") || pathname.includes("/my-campus")) {
        const response = await route.fetch({ url: "http://127.0.0.1:" + server.address().port + pathname + search });
        return route.fulfill({ response });
      }
      return route.fulfill({ json: { success: true, data: { items: [] } } });
    });
    await page.goto(`/campus/${id}/setup`);
    const step = page.getByRole("button", { name: "Continue" });
    await step.click();
    await page.getByLabel("Campus display name").fill("Test institution");
    await step.click();
    await page.getByRole("checkbox", { name: /Grade School/ }).check();
    await step.click();
    await page.getByRole("checkbox", { name: /confirm my responsibility/ }).check();
    await page.getByRole("button", { name: "Activate and open Campus" }).click();
    await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
    await page.goto(`/campus/${id}/enrollment`);
    await page.getByLabel("BrightWay username").fill(learner.username);
    await page.getByRole("button", { name: "Send invitation" }).click();
    await expect(page.getByText("@" + learner.username, { exact: true })).toBeVisible();
    await signIn(learner);
    await page.goto(`/learning?view=campus&campus=${id}`);
    await page.getByRole("button", { name: "Accept", exact: true }).click();
    await expect(page.getByText("Invitation accepted.")).toBeVisible();
    expect(await db.campusStudentInvitation.count({ where: { campusId: id, recipientId: learner.id, state: "ACCEPTED" } })).toBe(1);
    expect(await db.gradeSchoolStudent.count({ where: { campusId: id, accountId: learner.id } })).toBe(0);
    await page.goto(`/campus/${id}`);
    await expect(page.getByRole("alert")).toContainText("membership");
  } finally {
    if (server) server.close();
    await db.$disconnect();
  }
});

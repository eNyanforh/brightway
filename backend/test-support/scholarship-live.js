import assert from "node:assert/strict";
import { createNotificationsRoutes } from "../src/modules/notifications/notifications.routes.js";
import { createNotificationsService } from "../src/modules/notifications/notifications.service.js";
import { createSessionRoutes } from "../src/modules/auth/session.routes.js";
import { createMfaService } from "../src/modules/auth/mfa.service.js";
import { createMfaRoutes } from "../src/modules/auth/mfa.routes.js";
import { base32, secretBox, totp } from "../src/modules/auth/mfa.crypto.js";
import { hashPassword } from "../src/modules/auth/password.js";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { createOrganizationProfileRoutes } from "../src/modules/organizations/organization-profile.routes.js";
import { createOrganizationProfileService } from "../src/modules/organizations/organization-profile.service.js";
import express from "express";
import { createServer } from "vite";
import { chromium } from "@playwright/test";
import { createSessionService, tokenHash } from "../src/modules/auth/session.service.js";
import { createOpportunityRoutes } from "../src/modules/opportunities/opportunity.routes.js";

// Concurrent desktop and mobile processes must not invalidate each other's
// optimized bundles. Reuse one private cache across visits within this run.
const cacheDir = mkdtempSync(fileURLToPath(new URL("../../node_modules/.vite-journey-", import.meta.url)));
process.once("exit", () => rmSync(cacheDir, { recursive: true, force: true }));

// The application router captures CLIENT_URL on first import. Reuse this
// process's loopback origin across sequential shell visits, including heartbeat.
let shellPort = 0;
// Reuse the integration suite's isolated identities and document store. No intercepted HTTP responses.
export async function visit({ db, now, service, user, org, role, application, destination, width, signIn = false }, work) {
  if (role === "SHELL") {
    assert.equal(process.env.NODE_ENV, "test");
    assert.ok(process.env.TEST_DATABASE_URL);
    assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
  }
  const previousClient = process.env.CLIENT_URL;
  const app = express();
  const server = app.listen(role === "SHELL" ? shellPort : 0, "127.0.0.1");
  await once(server, "listening");
  if (role === "SHELL") shellPort = server.address().port;
  const clientUrl = "http://127.0.0.1:" + server.address().port;
  let vite, browser;
  try {
    const token = randomBytes(32).toString("hex");
    if (!signIn) await db.session.update({ where: { id: user.actor.sessionId }, data: { tokenHash: tokenHash(token) } });
    const key = randomBytes(32).toString("hex");
    const mfa = createMfaService({ prisma: db, now, key });
    const sessions = createSessionService({ prisma: db, now, mfa });
    const password = randomBytes(24).toString("hex");
    const secret = base32(randomBytes(20));
    if (signIn) {
      await db.account.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password) } });
      await db.mfaFactor.update({ where: { accountId: user.id }, data: {
        encryptedSecret: secretBox(key).seal(user.id, secret), lastCounter: -1n,
      } });
      const config = { sessions, clientUrl, nodeEnv: "test" };
      app.use("/api/v1/auth", express.json(), createSessionRoutes(config), createMfaRoutes({ ...config, mfa }));
    }
    if(role === "SHELL") process.env.CLIENT_URL = clientUrl;
    if(role === "SHELL" && !signIn) {
      app.use("/api/v1/auth",express.json(),createSessionRoutes({sessions, clientUrl,nodeEnv:"test"}));
    }
    app.use("/api/v1", express.json(), createOpportunityRoutes({ sessions, opportunities: service, clientUrl, nodeEnv: "test" }));
    const notifications = createNotificationsService({ prisma: db, now });
    app.use("/api/v1", createNotificationsRoutes({ notifications, sessions, clientUrl, nodeEnv: "test" }));
    const avatar = await sharp({ create: { width: 32, height: 32, channels: 3, background: "#305470" } }).webp().toBuffer();
    const profiles = createOrganizationProfileService({ prisma: db, now, storage: { get: async () => avatar } });
    app.use("/api/v1", createOrganizationProfileRoutes({ sessions, profiles, clientUrl, nodeEnv: "test" }));
    if (role === "SHELL") {
      // The synthetic profile photo uses the same in-memory storage as organization avatars.
      const { createPhotoService } = await import("../src/modules/photos/photo.service.js");
      const { createPhotoRoutes } = await import("../src/modules/photos/photo.routes.js");
      const photos = createPhotoService({ prisma: db, now, storage: { check() {}, get: async () => avatar } });
      app.use("/api/v1", createPhotoRoutes({ photos, sessions, clientUrl, nodeEnv: "test" }));
      app.use("/api/v1", express.json(), (await import("../src/routes/index.js")).default);
    }
    app.use((error, req, res, next) => {
      res.status(error.status || 500).json({ success: false, message: error.message });
    });
    vite = await createServer({ cacheDir,
      mode: service.hiringAction ? "post-mvp-regression" : "development", root: fileURLToPath(new URL("../../frontend", import.meta.url)),
      appType: "custom", server: { middlewareMode: true, hmr: false, ws: { server } } });
    const fixture = { destination, signIn, account: { id: user.id }, org: { id: org.id, name: "Test institute", verifiedAt: now(), type: org.type }, role, application: application.id };
    app.get("/", async (req, res) => res.send(await vite.transformIndexHtml("/", `<!doctype html>
      <meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div>
      <script>window.fixture=${JSON.stringify(fixture)}</script><script type="module" src="/test-support/scholarship-live.jsx"></script>`)));
    if(role==="SHELL") app.get(["/explore", "/notifications", "/applications/:id", "/organization-workspace/:id/applications"], async (req,res)=>res.send(await vite.transformIndexHtml("/explore", '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div><script type="module" src="/src/main.jsx"></script>')));
    app.use(vite.middlewares);
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    const context = await browser.newContext({ viewport: { width: width ?? (role === "PRIMARY_ADMIN" ? 1280 : 390), height: 850 } });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    if (signIn && role === "SHELL") {
      await db.session.create({ data: { accountId: user.id, tokenHash: tokenHash(token),
        expiresAt: new Date(+now() - 1000), mfaVerifiedAt: now(), mfaVersion: 1 } });
    }
    if (!signIn || role === "SHELL") await page.context().addCookies([{ url: clientUrl, name: "brightway_session", value: token, httpOnly: true }]);
    page.on("response", res => { if (res.status() >= 400 && !(signIn && res.status() === 401 && res.url() === clientUrl + "/api/v1/auth/me")) errors.push([res.status(), res.url()]); });
    await page.clock.setFixedTime(now());
    await page.goto(role==="SHELL"?clientUrl+(destination || "/explore"):clientUrl);
    try {
      if (signIn) {
        await page.locator("#login-identifier").fill(user.email);
        await page.locator("#login-password").fill(password);
        await page.getByRole("button", { name: "Log in", exact: true }).click();
        await page.locator("#login-mfa-code").waitFor();
        const pending = await page.context().cookies();
        assert.ok(pending.some(c => c.name === "brightway_mfa" && c.httpOnly));
        assert.ok(!pending.some(c => c.name === "brightway_session"));
        await page.locator("#login-mfa-code").fill(totp(secret, Math.floor(+now() / 30000)));
        await page.getByRole("button", { name: "Verify and log in" }).click();
        if (role === "SHELL") await page.waitForURL(clientUrl + destination);
        else if (role === "HIRING") await page.locator(".bw-hiring").first().waitFor();
        else if (role) await page.locator(role==="PUBLISH"?".bw-op-managed-card":".bw-op-application-row").first().waitFor();
        else await page.getByText("Job eligibility").waitFor();
        const cookies = await page.context().cookies();
        assert.ok(!cookies.some(c => c.name === "brightway_mfa"));
        const authenticated = cookies.find(c => c.name === "brightway_session" && c.httpOnly);
        assert.ok(authenticated);
        const session = await db.session.findUniqueOrThrow({where:{tokenHash: tokenHash(authenticated.value)}});
        assert.equal(session.accountId, user.id);
        assert.ok(session.mfaVerifiedAt);
        console.log("Verified sign-in with MFA", role || "applicant");
      }
      if (!destination && role && !["SHELL","COMPACT","PUBLISH","DISCOVER","HIRING","JOB_DETAIL","INBOX"].includes(role)) await page.locator(".bw-op-application-row").filter({ hasText: application.profileSnapshot.name })
        .filter({ hasText: application.opportunitySnapshot.title }).first().click();
      await work(page);
      assert.deepEqual(errors, []);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Page overflow");
    } catch (error) {
      console.error(errors, (await page.locator("body").innerText()).slice(-1250));
      throw error;
    }
  } finally {
    await browser?.close();
    if (role === "SHELL") {
      await (await import("../src/config/database.js")).prisma.$disconnect();
      if (previousClient === undefined) delete process.env.CLIENT_URL;
      else process.env.CLIENT_URL = previousClient;
    }
    await vite?.close();
    const closed = once(server, "close");
    server.close();
    server.closeAllConnections();
    await closed;
  }
}

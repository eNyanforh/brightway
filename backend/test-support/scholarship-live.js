import assert from "node:assert/strict";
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

// Reuse the integration suite's isolated identities and document store. No intercepted HTTP responses.
export async function visit({ db, now, service, user, org, role, application }, work) {
  const app = express();
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const clientUrl = "http://127.0.0.1:" + server.address().port;
  let vite, browser;
  try {
    const token = randomBytes(32).toString("hex");
    await db.session.update({ where: { id: user.actor.sessionId }, data: { tokenHash: tokenHash(token) } });
    const sessions = createSessionService({ prisma: db, now });
    app.use("/api/v1", express.json(), createOpportunityRoutes({ sessions, opportunities: service, clientUrl, nodeEnv: "test" }));
    const avatar = await sharp({ create: { width: 32, height: 32, channels: 3, background: "#305470" } }).webp().toBuffer();
    const profiles = createOrganizationProfileService({ prisma: db, now, storage: { get: async () => avatar } });
    app.use("/api/v1", createOrganizationProfileRoutes({ sessions, profiles, clientUrl, nodeEnv: "test" }));
    app.use((error, req, res, next) => {
      res.status(error.status || 500).json({ success: false, message: error.message });
    });
    vite = await createServer({ cacheDir, root: fileURLToPath(new URL("../../frontend", import.meta.url)),
      appType: "custom", server: { middlewareMode: true, hmr: false, ws: { server } } });
    const fixture = { account: { id: user.id }, org: { id: org.id, name: "Test institute", verifiedAt: now(), type: org.type }, role, application: application.id };
    app.get("/", async (req, res) => res.send(await vite.transformIndexHtml("/", `<!doctype html>
      <meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div>
      <script>window.fixture=${JSON.stringify(fixture)}</script><script type="module" src="/test-support/scholarship-live.jsx"></script>`)));
    app.use(vite.middlewares);
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    const page = await browser.newPage({ viewport: { width: role === "PRIMARY_ADMIN" ? 1280 : 390, height: 850 } });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.context().addCookies([{ url: clientUrl, name: "brightway_session", value: token, httpOnly: true }]);
    page.on("response", res => { if (res.status() >= 400) errors.push([res.status(), res.url()]); });
    await page.clock.setFixedTime(now());
    await page.goto(clientUrl);
    try {
      if (role && !["PUBLISH","DISCOVER","HIRING","JOB_DETAIL"].includes(role)) await page.locator(".bw-op-application-row").filter({ hasText: application.profileSnapshot.name })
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
    await vite?.close();
    server.close();
    server.closeAllConnections();
  }
}

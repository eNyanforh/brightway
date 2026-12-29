import { mountOrganizationJourney, organizationJourney } from "./organization-journey.mjs";
import express from "express";
import { once } from "node:events";
import { createAuthRoutes } from "../../backend/src/modules/auth/auth.routes.js";
import { createSignupEmailRoutes } from "../../backend/src/modules/auth/signup-email.routes.js";
import { createSessionRoutes } from "../../backend/src/modules/auth/session.routes.js";
import { createPhotoRoutes } from "../../backend/src/modules/photos/photo.routes.js";
import { createProfileRoutes } from "../../backend/src/modules/profile/profile.routes.js";
import { createProfileService } from "../../backend/src/modules/profile/profile.service.js";
import { createOrganizationPostRoutes } from "../../backend/src/modules/posts/organization-posts.routes.js";
import { createSessionService } from "../../backend/src/modules/auth/session.service.js";
import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { backgroundMessaging } from "../../frontend/e2e/support/background-messaging.mjs";
import { completeProfile } from "../../backend/test-support/profile-journey.js";
import { managementStaffFixture, managementSessionFixture } from "../../backend/test-support/management-database-fixture.js";
import { createRegistrationService } from "../../backend/src/modules/auth/registration.service.js";
import { createSignupEmailService } from "../../backend/src/modules/auth/signup-email.service.js";
import { createPhotoService } from "../../backend/src/modules/photos/photo.service.js";
import { createManualIdentityEvidenceService, MANUAL_IDENTITY_CONSENT } from "../../backend/src/modules/manual-identity/manual-identity-evidence.service.js";
import { createManualIdentityReviewService } from "../../backend/src/modules/manual-identity/manual-identity-review.service.js";
import { reviewPolicy, MANUAL_REVIEW_CONSENT, submitIdentitySchema } from "../../backend/src/modules/manual-identity/manual-identity.policy.js";
import { createOrganizationPosts } from "../../backend/src/modules/posts/organization-posts.service.js";

// Browser on both ends, service-level profile and reviewer actions in the middle.
// Use the combined job's disposable database only. No live provider or delivery.
test("signup to verified publication on one PostgreSQL account", async ({ page, isMobile, baseURL }) => {
  test.setTimeout(90000);
  const connectionString = process.env.TEST_DATABASE_URL;
  const target = new URL(connectionString);
  if (process.env.GITHUB_ACTIONS !== "true" || target.hostname !== "127.0.0.1" ||
      target.pathname !== "/brightway_campus_browser_test") throw Error("Isolated Actions database required");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  const key = randomUUID().slice(0, 8);
  const email = "journey_" + key + "@example.invalid";
  const objects = new Map();
  const storage = { check() {}, async put(k, v) { objects.set(k, v); },
    async get(k) { return objects.get(k); }, async delete(k) { objects.delete(k); } };
  const now = () => new Date();
  const config = { prisma, now, storage, policy: reviewPolicy({ MANUAL_IDENTITY_RETENTION_DAYS: "30" }) };
  const processImage = async bytes => ({ bytes, width: 640, height: 640 });
  const photos = createPhotoService({ ...config, process: processImage });
  let mail;
  const verification = createSignupEmailService({ prisma, now, secret: randomUUID(),
    sender: { check() {}, async send(message) { mail = message; } } });
  const register = createRegistrationService({ prisma, photos, verification });
  const posts = createOrganizationPosts(config);
  const reviews = createManualIdentityReviewService(config);
  const uploads = createManualIdentityEvidenceService({ ...config, processImage });
  const staff = async capability => {
    const username = capability.split("-")[0] + "_" + key;
    const reviewer = await managementStaffFixture(prisma, { username, email: username + "@example.invalid" }, [capability]);
    return [reviewer, await managementSessionFixture(prisma, reviewer)];
  };
  const sessions = createSessionService({ prisma, now });
  const profiles = createProfileService({ prisma });
  const clientUrl = new URL(baseURL).origin;
  const options = { sessions, clientUrl, nodeEnv: "test" };
  const app = express();
  app.use(express.json());
  mountOrganizationJourney(app, options, config);
  app.use("/api/v1", createPhotoRoutes({ ...options, photos }));
  app.use("/api/v1/auth", createSignupEmailRoutes({ ...options, verification }),
    createAuthRoutes({ ...options, register }), createSessionRoutes(options));
  app.use("/api/v1/profile", createProfileRoutes({ ...options, profiles }));
  app.use("/api/v1", createOrganizationPostRoutes({ ...options, posts, photos }));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    res.status(error.status || 500).json({ success: false, message: "Synthetic request denied" });
  });
  const server = app.listen(5000, "127.0.0.1");
  await once(server, "listening");
  const api = "http://127.0.0.1:" + server.address().port + "/api/v1";
  try {
    page.setDefaultTimeout(12000);
    await page.route(url => url.pathname.startsWith("/api/v1/"), async route => {
      const background = backgroundMessaging(route);
      if (background) return background;
      const request = route.request();
      const { pathname } = new URL(request.url());
      const path = pathname.slice("/api/v1".length);
      if (/^\/(auth|learning|admission-cycles|admission-applications|opportunities|applications)(\/|$)/.test(path) ||
          path === "/profile/me" || path === "/work/access" || path.startsWith("/explore/posts") || path === "/posts/me") {
        // Vite proxies /api to localhost:5000. Keep cancellation and cookies
        // in the browser instead of fulfilling a detached fetch after navigation.
        return route.continue();
      }
      return route.fulfill({ status: 404, json: { success: false, message: "No synthetic resource" } });
    });
    await page.goto("/register");
    const next = () => page.locator('form button[type="submit"]').click();
    await page.locator("#register-email").fill(email);
    await next();
    await expect(page.locator("#signup-email-code")).toBeEnabled();
    expect(mail.email).toBe(email);
    await page.locator("#signup-email-code").fill(mail.code);
    await next();
    await page.locator("#register-firstName").fill("Synthetic");
    await page.locator("#register-lastName").fill("Graduate");
    await page.locator("#register-username").fill("journey_" + key);
    await page.locator("#register-gender").selectOption("FEMALE");
    await page.locator("#register-birthDate").fill("2000-01-01");
    await next();
    await page.locator("#register-country").selectOption("US");
    await next();
    for (const id of ["password", "confirmPassword"]) await page.locator("#register-" + id).fill("Synthetic signup passphrase only");
    await next();
    await page.locator("#register-photo").setInputFiles({ name: "portrait.png", mimeType: "image/png", buffer: Buffer.from("synthetic portrait") });
    const registered = page.waitForResponse(response =>
      new URL(response.url()).pathname === "/api/v1/auth/register" && response.request().method() === "POST");
    await next();
    const registration = await registered;
    expect(registration.ok()).toBe(true);
    const { account } = (await registration.json()).data;
    await expect(page).toHaveURL(/\/login$/);
    const owner = await prisma.account.findUniqueOrThrow({ where: { email } });
    expect(owner.id).toBe(account.id);
    expect(owner.emailVerifiedAt).toBeTruthy();
    await page.locator("#login-identifier").fill(email);
    await page.locator("#login-password").fill("Synthetic signup passphrase only");
    const signedIn = page.waitForResponse(response => new URL(response.url()).pathname === "/api/v1/auth/login");
    await page.locator('form button[type="submit"]').click();
    expect((await signedIn).status()).toBe(200);
    await expect(page).not.toHaveURL(/\/login$/);
    const cookie = (await page.context().cookies(clientUrl)).find(item => item.name === "brightway_session");
    expect(cookie?.httpOnly).toBe(true);
    const session = await sessions.authenticate(cookie.value);
    expect(session.account.id).toBe(owner.id);
    const actor = { accountId: session.account.id, sessionId: session.sessionId };
    const [checker, checking] = await staff("credential-reviewer");
    const profile = await completeProfile(prisma, owner, checker, checking, now);
    const body = "I finished the synthetic learning journey " + key;
    await expect(posts.memberPublish(actor, { type: "ACHIEVEMENT", body, requestKey: randomUUID(), tags: ["Learning"] })).rejects.toMatchObject({ status: 403 });
    const denied = await page.request.post(api + "/posts/me", {
      headers: { Origin: clientUrl }, data: { type: "ACHIEVEMENT", body, requestKey: randomUUID(), tags: ["Learning"] },
    });
    expect(denied.status()).toBe(403);
    expect(await prisma.memberPost.count({ where: { authorId: owner.id } })).toBe(0);
    const evidence = kind => uploads.upload(owner.id, kind, Buffer.from("synthetic " + kind), "image/png", MANUAL_IDENTITY_CONSENT);
    const submission = await reviews.submit(owner.id, submitIdentitySchema.parse({
      expectedVersion: 0, expectedProfileVersion: profile.version, governmentId: (await evidence("GOVERNMENT_ID")).id,
      selfie: (await evidence("SELFIE")).id, idempotencyKey: randomUUID(), consentVersion: MANUAL_REVIEW_CONSENT,
    }));
    const [reviewer, reviewing] = await staff("identity-reviewer");
    const id = submission.requestId;
    const version = async () => (await prisma.manualIdentityRequest.findUniqueOrThrow({ where: { id } })).version;
    await reviews.transition(reviewer.id, reviewing.id, id, { expectedVersion: await version() }, true);
    await reviews.transition(reviewer.id, reviewing.id, id, { expectedVersion: await version(), status: "APPROVED",
      attemptId: submission.attemptId, note: "Synthetic identity and selfie reviewed independently." });
    expect((await reviews.status(owner.id)).identityVerified).toBe(true);
    await page.goto("/explore");
    if (isMobile) {
      await page.getByRole("link", { name: "Create Post" }).click();
      await page.getByRole("dialog", { name: "Create a post", exact: true }).getByRole("button", { name: /Share an Achievement/ }).click();
    } else await page.getByRole("group", { name: "Choose how to contribute" }).getByRole("button", { name: "Share an Achievement" }).click();
    const editor = page.getByRole("dialog", { name: "Share an Achievement" });
    await editor.getByRole("textbox", { name: "Write an achievement" }).fill(body);
    const topics = editor.getByRole("textbox", { name: "Topics" });
    await topics.fill("Learning");
    await topics.press("Enter");
    const published = page.waitForResponse(response =>
      new URL(response.url()).pathname === "/api/v1/posts/me" && response.request().method() === "POST");
    await editor.getByRole("button", { name: "Publish achievement" }).click();
    const result = await published;
    expect(result.status()).toBe(201);
    const publication = (await result.json()).data;
    await expect(editor).toHaveCount(0);
    expect(publication.post.member.verified).toBe(true);
    expect(publication.post.member.username).toBe(owner.username);
    expect(await prisma.memberPost.count({ where: { authorId: owner.id, body, moderationStatus: "PUBLISHED" } })).toBe(1);
    await page.reload();
    await expect(page.getByText(body, { exact: true }).first()).toBeVisible();
    const current = await prisma.profile.findUniqueOrThrow({ where: { personId: owner.personId } });
    const rename = await page.request.patch(api + "/profile/me", {
      headers: { Origin: clientUrl }, data: { expectedVersion: current.version, changes: { firstName: "Changed" } },
    });
    expect(rename.status()).toBe(400);
    const pending = await photos.uploadOwner(owner.personId, current.version, Buffer.from("synthetic replacement"), "image/png");
    expect(pending.reviewRequired).toBe(true);
    expect(pending.uploadedPhotoAssetId).not.toBe(current.photoId);
    const publicPost = (await posts.feed(actor, { view: "for-you" })).items.find(item => item.id === publication.post.id);
    expect(publicPost.member).toMatchObject({ name: "Synthetic Graduate", photoId: current.photoId, verified: true });
    // Exercise the real session endpoint through Vite. Keep the main journey's
    // background traffic separate from the CDP link interruption.
    const probe = await page.context().newPage();
    try {
      const endpoint = clientUrl + "/api/v1/auth/me";
      expect((await probe.goto(endpoint)).status()).toBe(200);
      const cdp = await probe.context().newCDPSession(probe);
      await cdp.send("Network.enable");
      const read = () => probe.evaluate(async url => {
        try { return (await fetch(url, { cache: "no-store" })).status; }
        catch { return "offline"; }
      }, endpoint);
      const original = page.viewportSize();
      for (const width of isMobile ? [360, 390] : [1280, 768]) {
        const slow = width === 360 || width === 768;
        const link = { latency: slow ? 400 : 50, downloadThroughput: slow ? 50000 : 1250000,
          uploadThroughput: slow ? 50000 : 375000, connectionType: slow ? "cellular3g" : "cellular4g" };
        await cdp.send("Network.emulateNetworkConditions", { ...link, offline: false });
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: width === 360 ? 4 : 1 });
        await page.setViewportSize({ width, height: original.height });
        await probe.setViewportSize({ width, height: original.height });
        const publishedBody = page.getByText(body, { exact: true }).first();
        await publishedBody.scrollIntoViewIfNeeded();
        await expect(publishedBody).toBeInViewport();
        const start = Date.now();
        expect(await read()).toBe(200);
        console.log("SESSION", width, link.connectionType, Date.now() - start);
        await cdp.send("Network.emulateNetworkConditions", { ...link, offline: true });
        expect(await read()).toBe("offline");
        await cdp.send("Network.emulateNetworkConditions", { ...link, offline: false });
        expect(await read()).toBe(200);
      }
      await page.setViewportSize(original);
    } finally {
      await probe.close();
    }
    await organizationJourney({ page, prisma, api, clientUrl });
    await prisma.session.update({ where: { id: actor.sessionId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await expect(sessions.authenticate(cookie.value)).rejects.toMatchObject({ status: 401 });
    const expired = await page.request.get(api + "/auth/me");
    expect(expired.status()).toBe(401);
    expect(expired.headers()["cache-control"]).toContain("no-store");
  } finally {
    if (!page.isClosed()) await page.unrouteAll({ behavior: "wait" });
    const closed = once(server, "close");
    server.close();
    server.closeAllConnections();
    await closed;
    await prisma.$disconnect();
  }
});

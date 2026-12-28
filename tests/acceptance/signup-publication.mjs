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
test("signup to verified publication on one PostgreSQL account", async ({ page, isMobile }) => {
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
  let token, mail, account, actor, profile, publication;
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
  try {
    page.setDefaultTimeout(12000);
    await page.route(url => url.pathname.startsWith("/api/v1/"), async route => {
      const background = backgroundMessaging(route);
      if (background) return background;
      const request = route.request();
      const path = new URL(request.url()).pathname.slice("/api/v1".length);
      const reply = data => route.fulfill({ json: { success: true, data } });
      switch (path) {
        case "/auth/me": return actor ? reply({ account }) :
          route.fulfill({ status: 401, json: { success: false, message: "Sign in" } });
        case "/auth/signup-drafts": {
          const draft = await photos.begin();
          token = draft.token;
          return reply({ expiresAt: draft.expiresAt });
        }
        case "/auth/signup-email/request": return reply(await verification.request(token, request.postDataJSON().email));
        case "/auth/signup-email/verify": {
          const { email, code } = request.postDataJSON();
          await verification.verify(token, email, code);
          return reply({});
        }
        case "/auth/signup-drafts/photo": return reply(await photos.uploadDraft(token, request.postDataBuffer(), "image/png"));
        case "/auth/register":
          account = await register(request.postDataJSON(), token);
          return reply({ account });
        case "/profile/me": return reply({ profile });
        case "/work/access": return reply({ hasWork: false });
        case "/explore/posts": return reply(await posts.feed(actor, { view: "for-you" }));
        case "/posts/me":
          publication = await posts.memberPublish(actor, request.postDataJSON());
          return reply(publication);
        case "/learning/discover":
        case "/opportunities": return reply({ items: [], nextCursor: null });
        default: return route.fulfill({ status: 404, json: { success: false, message: "No synthetic resource" } });
      }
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
    await next();
    await expect(page).toHaveURL(/\/login$/);
    const owner = await prisma.account.findUniqueOrThrow({ where: { email } });
    expect(owner.id).toBe(account.id);
    expect(owner.emailVerifiedAt).toBeTruthy();
    const sessions = createSessionService({ prisma, now });
    const login = await sessions.login({ identifier: email, password: "Synthetic signup passphrase only" });
    const session = await sessions.authenticate(login.token);
    expect(session.account.id).toBe(owner.id);
    actor = { accountId: session.account.id, sessionId: session.sessionId };
    const [checker, checking] = await staff("credential-reviewer");
    profile = await completeProfile(prisma, owner, checker, checking, now);
    const body = "I finished the synthetic learning journey " + key;
    await expect(posts.memberPublish(actor, { type: "ACHIEVEMENT", body, requestKey: randomUUID(), tags: ["Learning"] })).rejects.toMatchObject({ status: 403 });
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
    await editor.getByRole("button", { name: "Publish achievement" }).click();
    await expect(editor).toHaveCount(0);
    expect(publication.post.member.verified).toBe(true);
    expect(publication.post.member.username).toBe(owner.username);
    expect(await prisma.memberPost.count({ where: { authorId: owner.id, body, moderationStatus: "PUBLISHED" } })).toBe(1);
    await page.reload();
    await expect(page.getByText(body, { exact: true }).first()).toBeVisible();
    await prisma.session.update({ where: { id: actor.sessionId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await expect(sessions.authenticate(login.token)).rejects.toMatchObject({ status: 401 });
  } finally {
    if (!page.isClosed()) await page.unrouteAll({ behavior: "wait" });
    await prisma.$disconnect();
  }
});

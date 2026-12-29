import "../../tests/acceptance/signup-publication.mjs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { createCampusService } from "../../backend/src/modules/campus/campus.service.js";
import { createRequire } from "node:module";
import { test, expect } from "@playwright/test";
import { randomUUID, randomBytes } from "node:crypto";
import { createOrganizationStaffService } from "../../backend/src/modules/organizations/organization-staff.service.js";
import express from "express";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { createSessionService, tokenHash } from "../../backend/src/modules/auth/session.service.js";
import { createCampusPreviewRoutes } from "../../backend/src/modules/campus/campus-preview.routes.js";
import { seedOrganizationProfile } from "../../backend/test-support/organization-profile-seed.js";

test("activate campus, invite a learner and accept without acquiring staff access", async ({ page, context }) => runCampus(page, context, false));
test("TVET private submissions, reassessment and certificate", async ({ page, context }) => runCampus(page, context, true));

async function runCampus(page, context, training) {
  test.setTimeout(210000);
  const connectionString = process.env.TEST_DATABASE_URL;
  const target = new URL(connectionString);
  if (process.env.GITHUB_ACTIONS !== "true" || target.hostname !== "127.0.0.1" || target.pathname !== "/brightway_campus_browser_test") throw Error("Isolated Actions database required");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  let offset = 0;
  const now = () => new Date(Date.now()+offset);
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
  }
  let server;
  try {
    await db.productAvailability.upsert({ where: productWhere, create: { product: "VIRTUAL_CAMPUS", countryCode: "LR", enabled: true }, update: { enabled: true } });
    const owner = await account("owner"), learner = await account("learner");
    await account("reviewer");
    const teacher = await account("teacher");
    const { id } = await org(owner, "LR");
    const app = express(), origin = "http://127.0.0.1:4187";
    const sessions = createSessionService({ prisma: db, now });
    const objects = new Map();
    const materialStorage = { quota: 5242880, put: async (key, bytes) => objects.set(key, bytes),
      get: async key => objects.get(key), delete: async key => objects.delete(key) };
    app.use(express.json());
    app.use("/api/v1", createCampusPreviewRoutes({ prisma: db, now, sessions, materialStorage, clientUrl: origin, nodeEnv: "test",
      config: { VIRTUAL_CAMPUS_PREVIEW_ENABLED: "true", VIRTUAL_CAMPUS_PREVIEW_ORGANIZATION_IDS: id } }));
    app.use((e, req, res, next) => res.status(e.status || 500).json({ success: false, message: e.message }));
    server = app.listen(5000, "127.0.0.1");
    await new Promise(resolve => server.once("listening", resolve));
    let current = owner;
    const signIn = async actor => {
      current = actor;
      await context.addCookies([{ url: origin, name: "brightway_session", value: actor.token, httpOnly: true }]);
    };
    await signIn(owner);
    await page.route("**/api/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (!pathname.startsWith("/api/")) return route.continue();
      // Only Campus traffic uses the real backend. Stub unrelated shell requests.
      if (pathname.endsWith("/auth/me")) return route.fulfill({ json: { success: true, data: { account: { id: current.id, username: current.username, person: { firstName: "Test", lastName: "User" } } } } });
      if (pathname.includes("/organization-workspace/") && pathname.includes("/campus") || pathname.includes("/my-campus")) {
        // Use Vite's same-origin proxy like signup-publication. The browser
        // owns cancellation and cookies even across rapid workspace switches.
        return route.continue();
      }
      return route.fulfill({ json: { success: true, data: { items: [] } } });
    });
    if (training) {
      const campus = createCampusService({ prisma: db, now });
      await campus.setup(owner.actor, id, { engine: "TVET", displayName: "Training centre", expectedVersion: 0, contactEmail: null });
      await campus.activate(owner.actor, id, { expectedVersion: 1 });
      await db.organizationMembership.create({ data: { accountId: teacher.id, organizationId: id, role: "STAFF", permissions: ["organization.campus.teach"] } });
      const peer = await account("peer"), sponsor = await account("sponsor");
      const root = "http://127.0.0.1:" + server.address().port + "/api/v1";
      const call = async (path, data, method = "POST", forbidden = false) => {
        const url = root + (path.startsWith("/my-campus") ? path : "/organization-workspace/" + id + "/campus/tvet/" + path);
        const response = await page.request.fetch(url, { method, data, headers: { Origin: origin } });
        const result = await response.json();
        if (forbidden) {
          expect(response.status(), path).toBe(403);
          expect(JSON.stringify(result)).not.toContain("Private diagram notes");
          return;
        }
        expect(response.ok(), path + ": " + result.message).toBe(true);
        return result.data;
      };
      const day = now().toISOString().slice(0, 10);
      const program = await call("programs", { name: "Technical drawing", feeMinor: 0, currency: "LRD" });
      const intake = await call("intakes", { programId: program.id, name: "Workshop", startsOn: day, endsOn: new Date(+now()+604800000).toISOString().slice(0,10) });
      const section = await call("sections", { intakeId: intake.id, name: "Studio", capacity: 2 });
      const assignment = await call("assignments", { intakeId: intake.id, username: teacher.username });
      const practical = await call("assessments", { assignmentId: assignment.id, title: "Scale drawing", kind: "COMPETENCY", heldOn: day });
      const students = [];
      for (const person of [learner, peer]) students.push(await call("enrolments", {
        username: person.username, intakeId: intake.id, sectionId: section.id, source: "DIRECT",
      }));
      const latest = await db.tvetIntake.findUniqueOrThrow({ where: { id: intake.id } });
      await call("intakes/" + intake.id + "/start", { expectedVersion: latest.version });
      for (const row of students) await call("enrolments/" + row.id + "/status", { status: "ACTIVE", expectedVersion: 1 }, "PUT");
      const [student, other] = students;
      const link = await call("supporters", { learnerId: student.learnerId, username: sponsor.username, relationship: "SPONSOR" });
      await signIn(sponsor);
      await call("/my-campus/tvet/supporters/" + link.id, { expectedVersion: 1, decision: "CONFIRM" }, "PUT");
      await signIn(teacher);
      const work = await call("assessments", { assignmentId: assignment.id, title: "Drawing notes", kind: "PRACTICAL",
        required: false, heldOn: day, instructions: "Describe the diagram", deadline: new Date(+now()+300000).toISOString() });
      const openReport = async () => {
        await signIn(learner);
        await page.goto("/learning?view=campus");
        await page.getByRole("button", { name: "Open my Campus" }).click();
        await page.getByRole("button", { name: "Competencies", exact: true }).click();
      };
      await openReport();
      await expect(page.getByText("Describe the diagram")).toBeVisible();
      const answer = "Private diagram notes";
      await page.getByLabel("Your answer").fill(answer);
      await page.getByRole("button", { name: "Submit answer" }).click();
      await expect(page.getByText("Latest submission · Attempt 1")).toBeVisible();
      for (const actor of [peer, sponsor]) {
        await signIn(actor);
        const path = "/my-campus/tvet/enrolments/" + student.id;
        await call(path, undefined, "GET", true);
        await call(path + "/submissions", { assessmentId: work.id, answer: "Not my assignment" }, "POST", true);
        if (actor === sponsor) {
          await call("/my-campus/tvet/supporters/enrolments/" + student.id, undefined, "GET", true);
          continue;
        }
        const report = await call("/my-campus/tvet/enrolments/" + other.id, undefined, "GET");
        expect(JSON.stringify(report)).not.toContain(answer);
      }
      await signIn(teacher);
      const roster = await call("assignments/" + assignment.id, undefined, "GET");
      expect(roster.assessments.find(a => a.id === work.id).submissions[0].answer).toBe(answer);
      offset = 360000;
      const grade = (task, attempt, outcome, feedback) => call("assessments/" + task.id + "/results/" + student.id,
        { attempt, expectedVersion: 0, heldOn: day, finalize: true, outcome, feedback }, "PUT");
      await grade(work, 1, "COMPETENT", "Precise diagram notes");
      await grade(practical, 1, "NOT_YET_COMPETENT", "Check the scale");
      await grade(practical, 2, "COMPETENT", "Corrected scale");
      await openReport();
      for (const comment of ["Check the scale", "Corrected scale", "Precise diagram notes"]) await expect(page.getByText(comment)).toBeVisible();
      await signIn(owner);
      const completed = await call("enrolments/" + student.id + "/complete", { expectedVersion: 2 });
      const certificate = await call("enrolments/" + student.id + "/certificate", { expectedVersion: completed.version, title: "Drawing certificate" });
      await openReport();
      await page.getByRole("button", { name: "Certificate", exact: true }).click();
      await expect(page.getByText(certificate.number)).toBeVisible();
      const financeInput = { engine: "TVET", periodId: intake.id, currency: "LRD", effective: day,
        until: new Date(+now() + 604800000).toISOString().slice(0, 10) };
      const schedule = await campus.financeChange(owner.actor, id, { ...financeInput, action: "SCHEDULE", requestKey: randomUUID(),
        lines: [{ kind: "OTHER", label: "Workshop materials", cents: "27005" }] });
      await campus.financeChange(owner.actor, id, { engine: "TVET", requestKey: randomUUID(), action: "ISSUE",
        parentId: schedule.id, username: learner.username, due: financeInput.until });
      const openFinance = async (person, view) => {
        await signIn(person);
        await page.goto("/learning?view=" + view);
        await page.getByRole("button", { name: "Institutional fees and receipts" }).click();
      };
      await openFinance(sponsor, "guardians");
      await expect(page.getByText("Financial records unavailable.")).toBeVisible();
      await expect(page.getByText("Outstanding · LRD 270.05")).toHaveCount(0);
      await openFinance(learner, "campus");
      await page.getByLabel("Access ends (local time)").fill(new Date(+now()+86400000).toISOString().slice(0,16));
      page.once("dialog", dialog => dialog.accept());
      await page.getByRole("button", { name: "Share financial history" }).click();
      await expect(page.getByRole("button", { name: "Revoke financial access" })).toBeVisible();
      await openFinance(sponsor, "guardians");
      await expect(page.getByText("Outstanding · LRD 270.05")).toBeVisible();
      await expect(page.getByRole("button", { name: /View .*learner record/ })).toHaveCount(0);
      await call("/my-campus/tvet/supporters/enrolments/" + student.id, undefined, "GET", true);
      await expect(page.getByText("Record manual payment")).toHaveCount(0);
      await context.setOffline(true);
      await expect(page.getByText("Outstanding · LRD 270.05")).toHaveCount(0);
      await context.setOffline(false);
      const retry = page.getByRole("button", { name: "Refresh financial access" });
      await retry.focus();
      await expect(retry).toBeFocused();
      // Hold the response until we observe the pending state, even on a fast runner.
      let release;
      const pending = new Promise(resolve => { release = resolve; });
      await page.route("**/institutional-finance/statement**", async route => {
        await pending;
        await route.fallback();
      }, { times: 1 });
      await retry.press("Enter");
      try {
        await expect(page.getByText("Loading institutional finance…")).toBeVisible();
        await expect(page.getByText("Outstanding · LRD 270.05")).toHaveCount(0);
      } finally { release(); }
      await expect(page.getByText("Outstanding · LRD 270.05")).toBeVisible();
      const consent = await db.institutionalEntry.findFirstOrThrow({ where: { campusId: id, sponsorId: sponsor.id, action: "GRANT" } });
      await campus.financeConsent(learner.actor, id, { engine: "TVET", action: "REVOKE", requestKey: randomUUID(), parentId: consent.id });
      await expect(page.getByText("Outstanding · LRD 270.05")).toHaveCount(0, { timeout: 18000 });
      await expect(page.getByText("Reopen to check current access.")).toBeVisible();
      await openFinance(sponsor, "guardians");
      await expect(page.getByText("Financial records unavailable.")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      return;
    }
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

    // Continue through the API with the same browser cookie jar. No synthetic
    // campus responses are used for the grade book or the roster.
    const root = `http://127.0.0.1:${server.address().port}/api/v1/organization-workspace/${id}/campus`;
    // The owner also exercised finance and setup. Reserve capacity for the
    // real dashboard read, approval and refresh in the same account window.
    const paceApproval = async response => {
      const quota = response.headers().ratelimit;
      const remaining = Number(quota?.match(/\br=(\d+)/)?.[1]);
      const reset = Number(quota?.match(/\bt=(\d+)/)?.[1]);
      console.info("Degree registrar remaining requests", remaining, "reset seconds", reset);
      expect(remaining).toBeGreaterThanOrEqual(0);
      if (remaining < 5) {
        expect(reset).toBeGreaterThanOrEqual(0);
        expect(reset).toBeLessThanOrEqual(60);
        await new Promise(resolve => setTimeout(resolve, reset * 1000));
      }
    };
    const api = async (path, data, method = "POST", denied = false) => {
      const send = () => page.request.fetch(root + path, { method, headers: { Origin: origin }, data });
      let response = await send();
      if (response.status() === 429) {
        const seconds = Number(response.headers()["retry-after"]);
        expect(seconds).toBeGreaterThan(0);
        expect(seconds).toBeLessThanOrEqual(60);
        await new Promise(resolve => setTimeout(resolve, seconds * 1000));
        response = await send();
      }
      const result = await response.json();
      if (denied) {
        expect(response.status(), path).toBe(403);
        return;
      }
      expect(response.ok(), path + ": " + result.message).toBe(true);
      if (path === "/degree/registerTerm") await paceApproval(response);
      return result.data;
    };
    await signIn(owner);
    const staff = createOrganizationStaffService({ prisma: db, now });
    const { staffVersion } = await db.organization.findUnique({ where: { id } });
    const invitation = await staff.invite(owner.id, owner.sessionId, id, {
      username: teacher.username, expectedStaffVersion: staffVersion, permissions: [], idempotencyKey: randomUUID(),
    });
    await staff.respond(teacher.id, teacher.sessionId, invitation.id, { expectedVersion: invitation.version, decision: "ACCEPT" });
    const member = await db.organizationMembership.findFirstOrThrow({ where: { accountId: teacher.id, organizationId: id } });
    const campus = await db.virtualCampus.findUniqueOrThrow({ where: { organizationId: id } });
    await api("/permissions/" + member.id, { expectedVersion: campus.version, expectedGrantVersion: 0,
      scope: "GRADE_SCHOOL", permission: "organization.campus.teach", enabled: true }, "PUT");
    const school = (path, ...rest) => api("/grade-school/" + path, ...rest);
    const year = await school("years", { name: "2029–2030", startsOn: "2029-08-01", endsOn: "2030-07-31" });
    const semester = await school("periods", { yearId: year.id, kind: "SEMESTER", name: "First semester", startsOn: "2030-01-01", endsOn: "2030-03-31" });
    const grade = await school("classes", { name: "Grade 10" });
    const section = await school("sections", { classId: grade.id, name: "A", capacity: 2 });
    const subject = await school("subjects", { name: "Mathematics", passingMark: 50 });
    const placement = { periodId: semester.id, sectionId: section.id };
    const offering = await school("offerings", { ...placement, subjectId: subject.id, mode: "COMPULSORY" });
    const roster = "offerings/" + offering.id;
    await signIn(teacher);
    await school(roster, undefined, "GET", true);
    await signIn(owner);
    await school(roster + "/teacher", { username: teacher.username, expectedVersion: 1 }, "PUT");
    const input = { ...placement, username: learner.username, source: "DIRECT", electiveIds: [] };
    const registration = await school("registrations", input);
    expect((await school("registrations", input)).id).toBe(registration.id);
    await school("registrations/" + registration.id + "/status", { status: "ACTIVE", expectedVersion: 1 }, "PUT");
    const officer = await account("finance");
    const financeInvitation = await staff.invite(owner.id, owner.sessionId, id, {
      username: officer.username, permissions: [], idempotencyKey: randomUUID(),
      expectedStaffVersion: (await db.organization.findUniqueOrThrow({ where: { id } })).staffVersion,
    });
    await staff.respond(officer.id, officer.sessionId, financeInvitation.id, { expectedVersion: 1, decision: "ACCEPT" });
    const financeMember = await db.organizationMembership.findFirstOrThrow({ where: { accountId: officer.id, organizationId: id } });
    await createCampusService({ prisma: db, now }).setPermission(owner.actor, id, financeMember.id, {
      expectedVersion: (await db.virtualCampus.findUniqueOrThrow({ where: { organizationId: id } })).version,
      expectedGrantVersion: 0, scope: "CAMPUS", permission: "organization.campus.billing.manage", enabled: true,
    });
    await signIn(officer);
    await page.goto(`/campus/${id}/billing`);
    await page.getByRole("button", { name: "Institutional fees and receipts" }).click();
    const finance = page.locator(".bw-institutional");
    await finance.getByText("New fee schedule").click();
    await finance.getByLabel("Academic period").selectOption(semester.id);
    await finance.getByLabel("Program or class").selectOption(grade.id);
    await finance.getByLabel("Valid from").fill("2026-01-01");
    await finance.getByLabel("Valid through").fill("2030-03-31");
    await finance.getByLabel("Description").fill("School tuition");
    await finance.getByLabel("Amount").fill("1200.05");
    await finance.getByRole("button", { name: "Save fee schedule" }).click();
    await finance.locator("summary").filter({ hasText: "Issue invoice" }).click();
    await finance.getByLabel("Learner username").fill(learner.username);
    await finance.getByLabel("Due date").fill("2030-02-28");
    page.once("dialog", dialog => dialog.accept());
    await finance.getByRole("button", { name: "Issue invoice" }).click();
    await finance.locator("summary").filter({ hasText: "Record manual payment" }).click();
    const paymentForm = finance.locator("form").filter({ hasText: "Payment reference" });
    await paymentForm.getByLabel("Amount").fill("200.04");
    await paymentForm.getByLabel("Payment reference").fill("SYNTHETIC-" + id);
    page.once("dialog", dialog => dialog.accept());
    await paymentForm.getByRole("button", { name: "Record manual payment" }).click();
    await expect(finance.getByText("Outstanding · LRD 1000.01")).toBeVisible();
    await finance.locator("summary").filter({ hasText: "Request payment reversal" }).click();
    const reversal = finance.locator("form").filter({ hasText: "Request payment reversal" });
    await reversal.getByLabel("Reason", { exact: true }).fill("Synthetic recovery correction");
    await reversal.getByLabel("Evidence reference").fill("Synthetic deposit slip");
    page.once("dialog", dialog => dialog.accept());
    await reversal.getByRole("button", { name: "Request payment reversal" }).click();
    await expect(finance.getByText(/Pending independent review/)).toBeVisible();
    await expect(finance.getByRole("button", { name: "Approve correction" })).toHaveCount(0);
    await expect(finance.getByText("Outstanding · LRD 1000.01")).toBeVisible();
    await signIn(teacher);
    expect((await school(roster, undefined, "GET")).students).toHaveLength(1);
    const schoolTask = await school("assessments",{offeringId:offering.id,title:"Number patterns",maxScore:10,weight:10,
      heldOn:"2030-02-01",instructions:"Explain the next term",deadline:"2030-02-01T12:00:00Z"});
    await signIn(learner);
    await page.goto("/learning?view=campus");
    await page.getByRole("button", { name: "Institutional fees and receipts" }).click();
    await expect(finance.getByText("Outstanding · LRD 1000.01")).toBeVisible();
    await expect(finance.getByText(/^Receipt /)).toBeVisible();
    await expect(finance.getByText("Record manual payment")).toHaveCount(0);
    const paid = await db.institutionalEntry.findFirstOrThrow({ where: { campusId: id, action: "PAYMENT", reference: "SYNTHETIC-" + id.toUpperCase() } });
    const ledger = createCampusService({ prisma: db, now });
    await expect(finance.getByText(/Synthetic deposit slip|Pending independent review/)).toHaveCount(0);
    const proposal = await db.virtualCampusAudit.findFirstOrThrow({ where: { campusId: id, actorId: officer.id, action: "FINANCE_REQUEST" } });
    const undo = { action: "REVERSE", engine: "GRADE_SCHOOL", requestKey: proposal.data.requestKey, parentId: paid.id,
      reason: "Synthetic recovery correction", evidence: "Synthetic deposit slip" };
    expect(await ledger.financeChange(officer.actor, id, undo)).toEqual({ id: proposal.id });
    const approval = { action: "REVIEW", engine: undo.engine, parentId: proposal.id, requestKey: randomUUID(), decision: "APPROVE", reason: "Matched synthetic slip" };
    await expect(ledger.financeChange(officer.actor, id, approval)).rejects.toMatchObject({ status: 403 });
    await signIn(owner);
    await page.goto(`/campus/${id}/billing`);
    await page.getByRole("button", { name: "Institutional fees and receipts" }).click();
    await expect(finance.getByText(/Synthetic deposit slip/)).toBeVisible();
    await finance.getByLabel("Review reason").fill(approval.reason);
    page.once("dialog", dialog => dialog.accept());
    await finance.getByRole("button", { name: "Approve correction" }).click();
    await expect(finance.getByText("Outstanding · LRD 1200.05")).toBeVisible();
    const decision = await db.virtualCampusAudit.findFirstOrThrow({ where: { campusId: id, actorId: owner.id, action: "FINANCE_DECISION" } });
    expect(decision.data.proposalId).toBe(proposal.id);
    expect(await ledger.financeChange(owner.actor, id, { ...approval, requestKey: decision.data.requestKey })).toEqual({ id: decision.data.entryId });
    await signIn(learner);
    await page.goto("/learning?view=campus");
    await page.getByRole("button", { name: "Institutional fees and receipts" }).click();
    await expect(finance.getByText("Outstanding · LRD 1200.05")).toBeVisible();
    await expect(finance.getByText(/Synthetic deposit slip|Matched synthetic slip/)).toHaveCount(0);
    const corrected = await ledger.personalFinance(learner.actor, id, { engine: "GRADE_SCHOOL" });
    expect(corrected.invoices.find(row => row.id === paid.parentId).outstanding).toBe("120005");
    expect(await db.institutionalEntry.count({ where: { parentId: paid.id, action: "REVERSE" } })).toBe(1);
    await page.getByRole("button",{name:"Open my Campus"}).click();
    await page.getByRole("button",{name:"Assessments",exact:true}).click();
    await expect(page.getByText("Explain the next term")).toBeVisible();
    await page.getByLabel("Your answer").fill("Each term increases by two.");
    await page.getByRole("button",{name:"Submit answer"}).click();
    await expect(page.getByText("Latest submission · Attempt 1")).toBeVisible();
    await signIn(teacher);
    const taskRows = (await school(roster,undefined,"GET")).assessments;
    expect(taskRows.find(a=>a.id===schoolTask.id).attempts[0].answer).toBe("Each term increases by two.");
    await db.organizationMembership.update({ where: { id: member.id }, data: { enabled: false } });
    await school(roster, undefined, "GET", true);
    await signIn(owner);
    const degree = (kind, data) => api("/degree/" + kind, data);
    const currentCampus = await db.virtualCampus.findUniqueOrThrow({ where: { organizationId: id } });
    await api("/engines", { engine: "HIGHER_EDUCATION", expectedVersion: currentCampus.version });
    await page.goto(`/campus/${id}/degree`);
    await page.getByText("Institution settings", { exact: true }).first().click();
    await page.getByLabel("Prefix", { exact: true }).fill("BWU");
    await page.getByRole("button", { name: "Institution settings" }).click();
    await expect(page.getByText("Create faculty", { exact: true }).first()).toBeVisible();
    const faculty = await degree("faculty", { code: "SCI", name: "Science" });
    const department = await degree("department", { code: "CS", name: "Computing", facultyId: faculty.id });
    const program = await degree("program", { departmentId: department.id, name:"Computing", code:"BSC", qualification:"Bachelor", credits:120,
      duration:"4 years", requirements:"High school", graduation:"Complete credits", description:"Computer science" });
    const curriculum = await degree("curriculum", { programId: program.id, revision:1, level:"First" });
    const iso = days => new Date(Date.now() + days * 86400000).toISOString();
    const cycle = await degree("year", { name:"First year", start:iso(-30), end:iso(300) });
    const term = await degree("term", { name:"First semester", yearId:cycle.id, kind:"SEMESTER", start:iso(-10), end:iso(125), opens:iso(-15), closes:iso(30) });
    const course = await degree("course", { curriculumId:curriculum.id, code:"CS101", name:"Data structures", credits:3, hours:45,
      description:"Introduction", objectives:"Understand lists", elective:false, published:true });
    const lecturer = await account("lecturer");
    const invite = await staff.invite(owner.id, owner.sessionId, id, {
      username: lecturer.username, expectedStaffVersion:(await db.organization.findUnique({ where: { id } })).staffVersion,
      permissions: [], idempotencyKey:randomUUID(),
    });
    await staff.respond(lecturer.id, lecturer.sessionId, invite.id, { expectedVersion:invite.version, decision:"ACCEPT" });
    const appointment = await db.organizationMembership.findFirstOrThrow({ where: { accountId: lecturer.id, organizationId:id } });
    await api("/permissions/" + appointment.id, { expectedVersion: (await db.virtualCampus.findUnique({where:{organizationId:id}})).version,
      expectedGrantVersion:0, scope:"HIGHER_EDUCATION", permission:"organization.campus.teach", enabled:true }, "PUT");
    const room = await degree("offering", { courseId:course.id, termId:term.id, section:"A", username:lecturer.username, mode:"ONLINE",
      capacity:20, room:"Online", weekday:1, startMinute:480, endMinute:540 });
    // A section duty alone must provide an institutional path without granting teaching access.
    const delegate = await account("delegate");
    const offer = await staff.invite(owner.id, owner.sessionId, id, {
      username: delegate.username, expectedStaffVersion: (await db.organization.findUniqueOrThrow({ where: { id } })).staffVersion,
      permissions: [], idempotencyKey: randomUUID(),
    });
    await staff.respond(delegate.id, delegate.sessionId, offer.id, { expectedVersion: offer.version, decision: "ACCEPT" });
    const assignment = await degree("duty", { offeringId: room.id, username: delegate.username, duty: "ASSISTANT" });
    await signIn(delegate);
    const discovery = async () => {
      const response = await page.request.get(root.split("/organization-workspace/")[0] + "/my-campus/degrees");
      expect(response.status()).toBe(200);
      expect(response.headers()["cache-control"]).toContain("no-store");
      return (await response.json()).data;
    };
    expect(await discovery()).toEqual([]);
    const scoped = await api("/workspace/overview", undefined, "GET");
    expect(scoped.areas.map(area => area.key)).toEqual(["overview", "degree"]);
    expect(scoped.enginePermissions.HIGHER_EDUCATION).toEqual([]);
    await page.goto(`/campus/${id}`);
    await page.getByRole("link", { name: "Open Higher education" }).click();
    await expect(page.locator("summary").filter({ hasText: "Propose draft module" })).toBeVisible();
    await expect(page.getByText("Teaching tools")).toHaveCount(0);
    await signIn(owner);
    await degree("revokeDuty", { id: assignment.id });
    await signIn(delegate);
    await api("/workspace/overview", undefined, "GET", true);
    await page.reload();
    await expect(page.locator(".bw-degree [role=alert]")).toContainText("Degree workspace access denied");
    await expect(page.getByText("Propose draft module")).toHaveCount(0);
    await signIn(owner);
    const student = await degree("student", { username:learner.username, curriculumId:curriculum.id });
    expect(student.number).toMatch(/^BWU-[0-9]{4}-000001$/);
    await degree("status",{ studentId:student.id, expected:"REGISTERED", status:"ACTIVE" });
    await signIn(learner);
    expect(await discovery()).toEqual([{ campusId: id }]);
    await page.goto("/learning?view=campus");
    await expect(page.getByRole("navigation", { name: "Degree studies" }).getByRole("link")).toHaveAttribute("href", `/campus/${id}/degree`);
    await signIn(owner);
    const dualStudent = await degree("student", { username: delegate.username, curriculumId: curriculum.id });
    await degree("status", { studentId: dualStudent.id, expected: "REGISTERED", status: "ACTIVE" });
    await degree("appoint", { username: delegate.username, role: "DEAN", facultyId: faculty.id });
    await signIn(delegate);
    expect(await discovery()).toEqual([{ campusId: id }]);
    await signIn(owner);
    await degree("status", { studentId: dualStudent.id, expected: "ACTIVE", status: "SUSPENDED" });
    await signIn(delegate);
    expect(await discovery()).toEqual([]);
    expect((await api("/workspace/overview", undefined, "GET")).areas.map(area => area.key)).toEqual(["overview","degree"]);
    await signIn(owner);
    await degree("grading",{termId:term.id,gradingBands:"A 80 4\nF 0 0"});
    await degree("registerTerm",{studentId:student.id,termId:term.id,curriculumId:curriculum.id});
    await signIn(learner);
    await page.goto(`/campus/${id}/degree`);
    await page.getByRole("button",{name:"Request registration"}).click();
    await expect(page.getByText("Awaiting approval",{exact:true})).toBeVisible();
    await expect(page.getByText("Open classroom",{exact:true})).toHaveCount(0);
    await signIn(owner);
    await page.goto(`/campus/${id}/degree`);
    await expect(page.getByRole("heading", { name: "Registration requests" })).toBeVisible();
    page.once("dialog", dialog => dialog.accept());
    await page.getByRole("button",{name:"Approve request"}).click();
    await expect(page.getByText("No requests awaiting review.")).toBeVisible();
    await signIn(lecturer);
    await page.goto(`/campus/${id}`);
    await page.getByRole("link",{name:"Open Higher education"}).click();
    await page.getByText("Open classroom", {exact:true}).click();
    await expect(page.getByText("Teaching tools")).toBeVisible();
    const mod = await degree("module",{ offeringId:room.id, title:"Sequences", position:1, published:true });
    await degree("lesson",{ offeringId:room.id, moduleId:mod.id, title:"Lists", body:"A list stores a sequence.", position:1, minutes:15, published:true });
    await page.reload();
    const file = page.getByLabel(/Add PDF or image/);
    await expect(file).toBeVisible();
    await file.setInputFiles({name:"lesson.png", mimeType:"image/png", buffer:await page.screenshot()});
    const download = page.getByRole("link", { name:/Download Lists/ });
    await expect(download).toBeVisible();
    await degree("post",{ offeringId:room.id, kind:"ANNOUNCEMENT", body:"Welcome to the class" });
    await degree("attendance",{ offeringId:room.id, studentId:student.id, heldOn:iso(-1).slice(0,10), mark:"PRESENT" });
    await page.reload();
    page.once("dialog", dialog => dialog.accept());
    await page.getByRole("button",{name:"Finalize mark"}).click();
    await expect(page.getByText("Finalized", {exact:true}).first()).toBeVisible();
    await expect(page.getByRole("button",{name:"Correct mark"})).toHaveCount(0);
    await page.getByText("Take roll call",{exact:true}).click();
    await page.getByLabel("Class date",{exact:true}).fill(iso(-2).slice(0,10));
    await page.locator('select[name="' + student.id + '"]').selectOption("PRESENT");
    await page.getByLabel("Finalize and notify the full roster").check();
    page.once("dialog",dialog=>dialog.accept());
    await page.getByRole("button",{name:"Save roll call"}).click();
    await expect(page.getByText("Finalized",{exact:true})).toHaveCount(2);
    await signIn(learner);
    await page.goto(`/campus/${id}/degree`);
    const started = performance.now();
    await expect(page.getByText(student.number, { exact:false })).toBeVisible();
    await page.getByText("Open classroom", {exact:true}).click();
    await expect(page.getByText("Welcome to the class")).toBeVisible();
    await expect(page.getByText("Teaching tools")).toHaveCount(0);
    console.log("Degree dashboard through classroom announcement (ms)", Math.round(performance.now()-started));
    const [transfer] = await Promise.all([page.waitForEvent("download"), download.click()]);
    expect(transfer.suggestedFilename()).toBe("lesson.webp");
    expect(await transfer.failure()).toBeNull();
    // Capture actual processed fixture bytes outside both the database and the checkout.
    const directory = process.env.CAMPUS_FIXTURE_BACKUP;
    const rows = await db.degreeResource.findMany({ where: { campusId: id, archived: false } });
    expect(rows.length).toBeGreaterThan(0);
    expect(objects.size).toBe(rows.length);
    for (const row of rows) {
      expect(row.id).toMatch(/^[0-9a-f-]{36}$/);
      const bytes = objects.get(row.objectKey);
      expect(bytes.length).toBe(row.size);
      const manifest = { key: row.objectKey, type: row.contentType, size: row.size, campus: id,
        learner: learner.id, peer: officer.id, section: room.id, lesson: row.lessonId,
        digest: createHash("sha256").update(bytes).digest("hex") };
      const options = { flag: "wx", mode: 0o600 };
      await writeFile(join(directory, row.id + ".bin"), bytes, options);
      await writeFile(join(directory, row.id + ".json"), JSON.stringify(manifest), options);
    }
    await page.getByRole("button",{name:"Mark complete"}).click();
    await expect(page.getByText("Completed",{exact:true})).toBeVisible();
    const summary = await api("/degree",undefined,"GET");
    expect(summary.offerings[0].progress.completed).toBe(1);
    expect(summary.announcements[0].body).toBe("Welcome to the class");
    expect(summary.activity).toBeUndefined();
    await expect(page.getByText(/100% attended/)).toBeVisible();
    await page.getByText("Start a discussion",{exact:true}).first().click();
    await page.getByLabel("Text",{exact:true}).fill("How do lists grow?");
    await page.getByRole("button",{name:"Start a discussion"}).click();
    await expect(page.getByText("How do lists grow?")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByText("Reply",{exact:true}).click();
    await page.getByLabel("Your reply").fill("Can we see a worked example?");
    await page.getByRole("button",{name:"Post reply"}).click();
    await expect(page.getByText("Can we see a worked example?")).toBeVisible();
    const roomUrl = page.url();
    await signIn(lecturer);
    await page.goto(roomUrl);
    await page.getByText("New assessment",{exact:true}).click();
    await page.getByLabel("Assessment title").fill("Sequence analysis");
    await page.getByLabel("Instructions",{exact:true}).fill("Explain access time");
    await page.getByLabel("Maximum points").fill("20");
    const due = await page.evaluate(() => {
      const time = new Date(Date.now()+600000);
      return new Date(time.getTime()-time.getTimezoneOffset()*60000).toISOString().slice(0,16);
    });
    await page.getByLabel("Deadline (your local time)").fill(due);
    await page.getByRole("button",{name:"Publish assessment"}).click();
    await expect(page.getByText("Sequence analysis")).toBeVisible();
    await signIn(learner);
    await page.goto(roomUrl);
    await page.getByLabel("Your answer").fill("Constant for arrays");
    await page.getByRole("button",{name:"Submit attempt"}).click();
    await expect(page.getByText(/Attempt 1 ·/)).toBeVisible();
    offset = 660000;
    await signIn(lecturer);
    await page.goto(roomUrl);
    await page.getByText(student.number+" · Submitted").click();
    await page.getByLabel(/Points for attempt/).fill("16");
    await page.getByLabel("Feedback",{exact:true}).fill("Good explanation");
    await page.getByRole("button",{name:"Save private draft"}).click();
    await expect(page.getByText(student.number+" · Private draft")).toBeVisible();
    await signIn(learner);
    await page.goto(roomUrl);
    await expect(page.getByText("Sequence analysis")).toBeVisible();
    await expect(page.getByText(/Good explanation/)).toHaveCount(0);
    await expect(page.getByLabel("Your answer")).toHaveCount(0);
    await signIn(lecturer);
    await page.goto(roomUrl);
    await page.getByText(student.number+" · Private draft").click();
    await page.getByRole("button",{name:"Release saved score and feedback"}).click();
    await expect(page.getByText(student.number+" · Released", { exact: true })).toBeVisible();
    await page.getByText(student.number+" · Unpublished").click();
    await page.getByRole("button",{name:"Publish official result"}).click();
    await expect(page.getByText(student.number+" · A",{exact:true})).toBeVisible();
    await signIn(learner);
    await page.goto(roomUrl);
    await expect(page.getByText(/Good explanation/)).toBeVisible();
    await expect(page.getByText(/Current · Revision 1 · A/)).toBeVisible();
    await page.getByRole("link",{name:"My timetable"}).click();
    await expect(page.getByText(/Official grade A · 16\/20/)).toBeVisible();
    await expect(page.getByText(/1 course result · 3 listed credits · 16\/20 assessment points/)).toBeVisible();
    await page.goto(roomUrl);
    await expect(page.getByText(/Good explanation/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const resolve = createRequire(new URL("../../backend/package.json", import.meta.url)).resolve;
    await page.addScriptTag({ path: resolve("axe-core/axe.min.js") });
    const findings = await page.evaluate(async () => (await window.axe.run(".bw-degree", {
      runOnly: { type:"tag", values:["wcag2a","wcag2aa","wcag21a","wcag21aa"] }
    })).violations.map(v => [v.id,v.nodes.map(n => n.target)]));
    expect(findings).toEqual([]);
  } finally {
    if (!page.isClosed()) await page.unrouteAll({ behavior: "wait" });
    if (server) {
      await new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
        server.closeAllConnections();
      });
    }
    await db.$disconnect();
  }
}

import { randomBytes, randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { tokenHash } from "../../backend/src/modules/auth/session.service.js";
import { createManagementAuth, managementTokenHash } from "../../backend/src/modules/management/management-auth.service.js";
import { createOrganizationService } from "../../backend/src/modules/organizations/organization.service.js";
import { createOrganizationRoutes } from "../../backend/src/modules/organizations/organization.routes.js";
import { createLearningService } from "../../backend/src/modules/learning/learning.service.js";
import { createLearningRoutes } from "../../backend/src/modules/learning/learning.routes.js";
import { createOpportunityService } from "../../backend/src/modules/opportunities/opportunity.service.js";
import { createOpportunityRoutes } from "../../backend/src/modules/opportunities/opportunity.routes.js";
import { managementStaffFixture, managementSessionFixture } from "../../backend/test-support/management-database-fixture.js";
import { seedOrganizationProfile } from "../../backend/test-support/organization-profile-seed.js";

export function mountOrganizationJourney(app, options, config) {
  app.use("/api/v1", createOrganizationRoutes({ ...options, organizations: createOrganizationService(config),
    authentication: createManagementAuth(config) }));
  app.use("/api/v1", createLearningRoutes({ ...options, learning: createLearningService(config) }));
  app.use("/api/v1", createOpportunityRoutes({ ...options, opportunities: createOpportunityService(config) }));
}

// The applicant stays signed in through signup, verification, publishing and both applications.
// Separate synthetic sessions stand in for management MFA and the organization's representative.
export async function organizationJourney({ page, prisma, api, clientUrl }) {
  const key = randomUUID().slice(0, 8);
  const representative = await prisma.account.create({ data: { username: "publisher_" + key,
    email: key + "@example.invalid", emailVerifiedAt: new Date(), passwordHash: "unusable-synthetic",
    person: { create: { firstName: "Synthetic", lastName: "Publisher" } } } });
  const token = randomBytes(32).toString("hex");
  const publisher = "brightway_session=" + token;
  await prisma.mfaFactor.create({ data: { accountId: representative.id, enabled: true,
    encryptedSecret: "unusable-synthetic", version: 1, windowStart: new Date() } });
  await prisma.session.create({ data: { accountId: representative.id, tokenHash: tokenHash(token),
    expiresAt: new Date(Date.now() + 3600000), mfaVerifiedAt: new Date(), mfaVersion: 1 } });
  async function staff(role) {
    const username = role + "_" + key;
    const person = await managementStaffFixture(prisma, { username, email: username + "@example.invalid" }, ["organization-" + role]);
    const session = await managementSessionFixture(prisma, person);
    const secret = randomBytes(32).toString("hex");
    await prisma.managementSession.update({ where: { id: session.id }, data: { tokenHash: managementTokenHash(secret) } });
    return { username, cookie: "brightway-management=" + secret };
  }
  const agent = await staff("agent"), approver = await staff("approver");
  async function request(cookie, path, method, data, status = 200) {
    const response = await fetch(api + path, { method, redirect: "error",
      headers: { Origin: clientUrl, Cookie: cookie, "Content-Type": "application/json" }, body: JSON.stringify(data) });
    expect(response.status, method + " " + path).toBe(status);
    if (response.ok) return (await response.json()).data;
  }
  const submitted = await request(publisher, "/organization-requests", "POST", {
    name: "Synthetic institute " + key, type: "COMPANY", offersTraining: true, representativeRole: "Director",
    countryCode: "GH", region: "Greater Accra", city: "Accra", address: "Synthetic research campus", idempotencyKey: randomUUID(),
  });
  const review = "/admin/organizations/" + submitted.id;
  await request(publisher, "/organizations/" + submitted.id, "GET", undefined, 404);
  const assigned = await request(approver.cookie, review + "/assign", "POST",
    { expectedVersion: submitted.version, agentUsername: agent.username });
  const finding = await request(agent.cookie, review + "/findings", "POST", {
    expectedVersion: assigned.version, existenceConfirmed: true, locationConfirmed: true, authorityConfirmed: true,
    typeConfirmed: true, operationalConfirmed: true, recommendation: "APPROVE", notes: "Synthetic institutional verification complete.", setupAssistance: "",
  });
  const decision = { expectedVersion: finding.version, decision: "APPROVE", reason: "Independent synthetic organization approval." };
  await request(agent.cookie, review + "/decision", "POST", decision, 403);
  const { organizationId } = await request(approver.cookie, review + "/decision", "POST", decision);
  expect((await request(publisher, "/organizations/" + organizationId, "GET")).verified).toBe(true);
  await seedOrganizationProfile(prisma, organizationId);
  const workspace = "/organization-workspace/" + organizationId;
  const post = (path, data) => request(publisher, workspace + path, "POST", data, 201);
  const change = (path, row, status) => request(publisher, workspace + path + "/" + row.id + "/status", "PUT",
    { expectedVersion: row.version, status });
  const program = await post("/programs", { title: "Data science " + key, type: "CERTIFICATE",
    description: "Learn to improve education and community research using data.", duration: "6 months", field: "Data science",
    studyMode: "ONLINE", countryCode: "GH", location: "Accra", requirements: "Basic computer literacy", requestKey: randomUUID() });
  await change("/programs", program, "PUBLISHED");
  for (const admission of [true, false]) {
    const path = admission ? "/admission-cycles" : "/opportunities";
    const applications = admission ? "/admission-applications" : "/applications";
    const question = { id: randomUUID(), type: "YES_NO", label: "Can you attend orientation?", required: true, options: [] };
    const listing = await post(path, { title: (admission ? "Research intake " : "Education forum ") + key,
      requestKey: randomUUID(), deadline: new Date(Date.now() + 14 * 86400000).toISOString(), questions: [question],
      ...(admission ? { programId: program.id, opensAt: new Date(Date.now() - 3600000).toISOString() }
        : { type: "EVENT", location: "Accra, Ghana", workMode: "IN_PERSON",
          description: "Meet our research team and explore education workshops." }) });
    const endpoint = api + path + "/" + listing.id;
    expect((await page.request.get(endpoint)).status()).toBe(404);
    await change(path, listing, admission ? "OPEN" : "PUBLISHED");
    await page.goto((admission ? "/learning/cycles/" : "/opportunities/") + listing.id);
    await page.getByLabel(question.label).selectOption("false");
    const saved = () => page.waitForResponse(r => r.url().endsWith(path + "/" + listing.id + "/application") && r.request().method() === "PUT");
    const draftResponse = saved();
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    const draft = (await (await draftResponse).json()).data;
    expect(draft.status).toBe("DRAFT");
    await request(publisher, workspace + applications + "/" + draft.id, "GET", undefined, 404);
    await page.getByRole("checkbox").check();
    const submittedResponse = saved();
    await page.getByRole("button", { name: "Submit application", exact: true }).click();
    const submittedApp = (await (await submittedResponse).json()).data;
    expect(submittedApp).toMatchObject({ id: draft.id, status: "SUBMITTED" });
    await expect(page.getByRole("heading", { name: "Application timeline" })).toBeVisible();
    const detail = await request(publisher, workspace + applications + "/" + draft.id, "GET");
    expect(detail.answers[question.id]).toBe(false);
    await change(applications, detail, admission ? "ACCEPTED" : "SELECTED");
    await page.reload();
    await expect(page.getByText(admission ? "Accepted" : "Selected", { exact: true }).first()).toBeVisible();
  }
}

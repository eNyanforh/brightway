import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { createOpportunityService } from "../src/modules/opportunities/opportunity.service.js";
import { visit } from "./scholarship-live.js";

async function resume(revision) {
  const pdf = await PDFDocument.create();
  pdf.addPage().drawText("Synthetic survey specialist CV, revision " + revision);
  return Buffer.from(await pdf.save());
}

async function verifyDownload(page, expected) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: /Download attachment/ }).click(),
  ]);
  assert.equal(await file.failure(), null);
  assert.equal(file.suggestedFilename(), "application-document.pdf");
  assert.deepEqual(await readFile(await file.path()), expected);
}

// Exercise the normal PDF worker, application routes and authenticated reads.
// Only the object store is interchangeable. The local S3 mode uses loopback.
export async function jobCVJourney({ db, now, org, owner, applicant, vacancy, person, storage }) {
  const service = createOpportunityService({ prisma: db, now, storage });
  const options = { db, now, org, service, user: applicant };
  const cv = await resume(2);
  await visit({ ...options, role: "JOB_DETAIL", application: vacancy }, async page => {
    await page.getByText("Job eligibility").waitFor();
    const selects = page.locator(".bw-job-review select");
    assert.equal(await selects.count(), 4);
    for (const item of await selects.all()) await item.selectOption("MEETS");
    for (const buffer of [await resume(1), cv]) {
      const uploaded = page.waitForResponse(r => r.request().method() === "POST" &&
        new URL(r.url()).pathname.endsWith("/files"));
      await page.locator('input[type="file"]').setInputFiles({ name: "cv.pdf", mimeType: "application/pdf", buffer });
      assert.ok((await uploaded).ok());
      await page.getByText("Draft saved.", { exact: true }).waitFor();
      await verifyDownload(page, buffer);
    }
  });

  const draft = (await service.detail(applicant.actor, vacancy.id)).application;
  assert.equal(draft.status, "DRAFT");
  const width = Number(process.env.HIRING_WIDTH || 1280);
  await visit({ ...options, application: draft, signIn: true, width }, async page => {
    await page.getByText("Job eligibility").waitFor();
    assert.deepEqual(await page.locator(".bw-job-review select").evaluateAll(
      fields => fields.map(field => field.value)), Array(4).fill("MEETS"));
    await verifyDownload(page, cv);
    const consent = page.getByLabel(/Share my answers/);
    assert.equal(await consent.isChecked(), false);
    await page.getByLabel(/Contact full name/).fill("Test Candidate");
    await page.getByLabel(/Contact email/).fill("chosen@example.test");
    await page.getByLabel(/Preferred contact method/).selectOption("BrightWay");
    await consent.check();
    await page.getByRole("button", { name: "Submit application" }).click();
    await page.getByText(/Your application has been submitted/).waitFor();
  });

  const submitted = await service.application(applicant.actor, draft.id);
  assert.equal(submitted.status, "SUBMITTED");
  assert.equal(submitted.jobStage, undefined);
  assert.equal(service.hiringAction, undefined);
  assert.equal(submitted.files.length, 1);
  const user = await person("cvreview", true);
  const membership = await db.organizationMembership.create({ data: {
    organizationId: org.id, accountId: user.id, role: "STAFF", permissions: ["organization.applications.review"],
  } });
  const fixture = createOpportunityService({ prisma: db, now, storage, postMvpRegression: true });
  const board = await fixture.recruitmentBoard(owner.actor, org.id, vacancy.id);
  await fixture.saveJobTeam(owner.actor, org.id, vacancy.id, {
    expectedVersion: board.version, assignments: [{ membershipId: membership.id, role: "SCREENING_REVIEWER" }],
  });

  // Commit revocation between the two authorization checks without timing sleeps.
  let revoke = false, reads = 0;
  const reviewing = createOpportunityService({ prisma: db, now, storage: {
    ...storage,
    async get(...args) {
      const bytes = await storage.get(...args);
      reads++;
      if (revoke) await db.organizationMembership.update({ where: { id: membership.id }, data: { enabled: false } });
      return bytes;
    },
  } });
  await visit({ db, now, org, service: reviewing, user, role: "STAFF", application: submitted, signIn: true, width }, async page => {
    await page.getByText("Hiring decisions are handled outside BrightWay.").waitFor();
    assert.equal(await page.locator(".bw-hiring").count(), 0);
    assert.equal(await page.getByText("Job recruitment", { exact: true }).count(), 0);
    await page.getByText(/Test Candidate · chosen@example.test/).waitFor();
    await page.getByRole("button",{name:"Message applicant"}).click();
    await page.getByLabel("Application message").fill("Can you confirm receipt?");
    await page.getByRole("button",{name:"Send message"}).click();
    await page.getByText("Can you confirm receipt?",{exact:true}).waitFor();
    const href = await page.getByRole("link", { name: /Download attachment/ }).getAttribute("href");
    const url = new URL(href, page.url()).href;
    const response = await page.request.get(url);
    assert.equal(response.status(), 200);
    assert.equal(response.headers()["cache-control"], "no-store");
    assert.deepEqual(await response.body(), cv);
    revoke = true;
    for (let attempt = 0; attempt < 2; attempt++) {
      const denied = await page.request.get(url);
      assert.equal(denied.status(), 403);
      assert.equal((await denied.body()).includes(cv), false);
    }
    await assert.rejects(reviewing.communicate(user.actor,submitted.id,{action:"SEND",body:"Denied"},org.id),{status:403});
    assert.equal(reads, 2, "the next request must be denied before storage access");
  });
  await assert.rejects(service.communicate(applicant.actor,submitted.id,{action:"SEND",body:"Revoked reviewer"}),{status:403});
  await service.communicate(owner.actor,submitted.id,{action:"SEND",body:"Please reply here."},org.id);
  await visit({ ...options, application: submitted, width }, async page => {
    await page.getByText("Please reply here.",{exact:true}).waitFor();
    await page.getByRole("button",{name:"Reply to employer"}).click();
    await page.getByLabel("Application message").fill("Received with thanks.");
    await page.getByRole("button",{name:"Send message"}).click();
    await page.getByText("Received with thanks.",{exact:true}).waitFor();
  });
  const afterReply = await service.reviewDetail(owner.actor,org.id,submitted.id);
  assert.equal(afterReply.jobContact.messages.at(-1).body,"Received with thanks.");
  assert.deepEqual((await service.readFile(applicant.actor, draft.id, submitted.files[0].id)).bytes, cv);
  console.log("Verified CV replacement, fresh applicant and reviewer MFA, recovery and in-flight revocation", width);
}

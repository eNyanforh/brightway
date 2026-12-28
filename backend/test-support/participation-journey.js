import { reconcileChallengeUploads } from "../src/modules/opportunities/challenge-cleanup.js";
import { createOpportunityService } from "../src/modules/opportunities/opportunity.service.js";
import { randomUUID } from "node:crypto";
import { notify, processCompetitions, record } from "../src/modules/opportunities/competition.js";
import assert from "node:assert/strict";
async function auditControls(page, region) {
  const { default: axe } = await import("axe-core");
  await page.addScriptTag({ content: axe.source });
  const violations = await region.evaluate(async (element) =>
    (await window.axe.run(element, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
    })).violations.map((v) => [v.id, v.nodes.map((node) => node.target)]));
  assert.deepEqual(violations, []);
}

export async function journey({
  db,
  org,
  owner,
  otherOwner,
  person,
  listing,
  service,
  payload,
  visit,
  documents,
  notifications,
  storage,
  evidence,
  reviewer,
  now,
  advance,
}) {
  const competition = {
    participation: true,
    revisions: true,
    mode: "Both",
    zone: "Africa/Monrovia",
    rules: "Use original work",
    education: "Confirm student status",
    preferred: "Presentation experience",
    declarations: "I am authorized to register.",
    limit: 2,
    minTeam: 2,
    maxTeam: 3,
    registerBy: "2030-01-31T12:00",
    submitFrom: "2030-01-20T00:00",
    rounds: ["Prototype", "Final"].map((name, i) => ({
      name,
      description: name,
      ...(i ? { requiredFields: ["method"], declaration: "We documented our research." } : {}),
      instructions: "Submit your prototype",
      deadline: "2030-0" + (i + 2) + "-01T12:00",
    })),
  };
  const draft = await service.create(owner.actor, org.id, {
    ...listing("CHALLENGE"),
    title: "Coastal challenge",
    details: { competition },
    prizes: [
      {
        type: "CASH",
        currency: "LRD",
        amount: 500,
        place: "First",
        rewards: 1,
      },
    ],
  });
  await db.organizationMembership.updateMany({
    where: { organizationId: org.id, accountId: reviewer.id },
    data: { enabled: true, permissions: ["organization.applications.review"] },
  });
  await service.competition(owner.actor, org.id, draft.id, {
    expectedVersion: 1,
    action: "ASSIGN",
    role: "REVIEWER",
    username: reviewer.username,
  });
  const coordinator = await person("coord");
  await db.organizationMembership.create({
    data: { organizationId: org.id, accountId: coordinator.id, role: "STAFF",
      permissions: ["organization.opportunities.manage"] },
  });
  await service.competition(owner.actor, org.id, draft.id, {
    expectedVersion: 2, action: "ASSIGN", role: "COORDINATOR", username: coordinator.username,
  });
  const row = await service.setStatus(owner.actor, org.id, draft.id, {
    expectedVersion: 3,
    status: "PUBLISHED",
  });
  const id = row.id;
  let [lead, member, third, solo, other] = await Promise.all(
    ["lead", "member", "third", "solo", "fourth"].map((x) => person(x, true)),
  );
  const run = (who, e, action, fields = {}, host = false) =>
    service.changeEntry(who.actor, id, host ? org.id : null, {
      revision: row.version,
      id: e?.id,
      expectedVersion: e?.version || 0,
      action,
      ...fields,
    });
  const read = (who) => service.participation(who.actor, id);
  const staff = (e, action, fields = {}) => run(owner, e, action, fields, true);
  const declare = {
    acceptedDeclaration: competition.declarations,
    consent: true,
    declaration: {
      shareProfile: true,
      statement: "Eligible",
      requirements: { education: "UNSURE", preferred: "NOT_MET" },
      answers: {},
      contribution: "Research",
    },
  };
  await assert.rejects(service.saveApplication(lead.actor, id, payload(row)), {
    status: 409,
  });
  let e = await run(lead, null, "CREATE", { team: "Coastal innovators" });
  const coordinatorReport = await service.participation(coordinator.actor, id, org.id);
  assert.equal(coordinatorReport.role, "COORDINATOR");
  assert.equal(coordinatorReport.totals.entries, 1);
  assert.deepEqual(coordinatorReport.items, []);
  assert.equal(coordinatorReport.more, false);
  for (const q of [{ name: lead.username }, { state: "DRAFT" }, { historyFor: e.id, before: 2 }])
    await assert.rejects(service.participation(coordinator.actor, id, org.id, q), { status: 403 });
  await assert.rejects(run(coordinator, e, "NOTE", { message: "Private note" }, true), { status: 403 });
  assert.equal((await service.competition(coordinator.actor, org.id, id)).role, "COORDINATOR");
  console.log("Coordinator sees aggregate reports and configuration but cannot query private applicant entries");
  await assert.rejects(run(lead, null, "CREATE"), { status: 409 });
  e = await run(lead, e, "INVITE", { username: member.username });
  assert.equal((await read(member)).items[0].invited, true);
  e = await run(member, e, "ACCEPT", { consent: true });
  await assert.rejects(run(member, null, "CREATE"), { status: 409 });
  e = await run(lead, e, "INVITE", { username: third.username });
  e = await run(third, e, "DECLINE");
  e = await run(lead, e, "INVITE", { username: third.username });
  e = await run(third, e, "ACCEPT", { consent: true });
  await assert.rejects(run(member, e, "REMOVE", { username: third.username }), {
    status: 409,
  });
  e = await run(lead, e, "REMOVE", { username: third.username });
  e = await run(lead, e, "TRANSFER", { username: member.username });
  e = await run(member, e, "TRANSFER", { username: lead.username });
  const sharp = (await import("sharp")).default;
  const photo = await sharp({
    create: { width: 480, height: 480, channels: 3, background: "#365677" },
  })
    .png()
    .toBuffer();
  // An object can be stored even when the client never receives the PUT response.
  const orphaned = new Map();
  let unavailable = true;
  const interruptedStorage = {
    async put(key, bytes) {
      orphaned.set(key, bytes);
      throw Error("lost PUT response");
    },
    async delete(key) {
      assert(orphaned.has(key));
      if (unavailable) throw Error("delete interrupted");
      orphaned.delete(key);
    },
  };
  const interrupted = createOpportunityService({ prisma: db, now, storage: interruptedStorage });
  await assert.rejects(interrupted.uploadEntry(lead.actor, id, {
    id: e.id, revision: String(row.version), expectedVersion: String(e.version), purpose: "logo",
  }, photo, "image/png"), /lost PUT response/);
  assert.equal(orphaned.size, 1);
  const failedId = [...orphaned.keys()][0].slice("applications/".length);
  const intent = () => db.challengeUploadCleanup.findUnique({ where: { id: failedId } });
  assert.equal((await intent()).attempts, 0);
  await reconcileChallengeUploads(db, interruptedStorage, now());
  assert.equal((await intent()).attempts, 1);
  unavailable = false;
  const retry = () => reconcileChallengeUploads(db, interruptedStorage, new Date(+now() + 60000));
  await Promise.all([retry(), retry()]);
  assert.equal(await intent(), null);
  assert.equal(orphaned.size, 0);
  assert.equal((await read(lead)).items[0].version, e.version);
  const lateStorage = {
    async put(key, bytes) {
      await reconcileChallengeUploads(db, lateStorage, new Date(+now() + 3600001));
      orphaned.set(key, bytes);
    },
    async delete(key) { orphaned.delete(key); },
  };
  const late = createOpportunityService({ prisma: db, now, storage: lateStorage });
  await assert.rejects(late.uploadEntry(lead.actor, id, {
    id: e.id, revision: String(row.version), expectedVersion: String(e.version), purpose: "logo",
  }, photo, "image/png"), { status: 409 });
  assert.equal(orphaned.size, 1);
  await reconcileChallengeUploads(db, lateStorage, now());
  assert.equal(orphaned.size, 0);
  assert.equal((await read(lead)).items[0].version, e.version);
  // The cleanup worker can finish before a delayed PUT returns. Expiring the
  // uploader's session must deny the asset commit, not disable compensation.
  const session = await db.session.findUniqueOrThrow({ where: { id: lead.actor.sessionId } });
  const expiredStorage = {
    async put(key, bytes) {
      await reconcileChallengeUploads(db, expiredStorage, new Date(+now() + 3600001));
      orphaned.set(key, bytes);
      await db.session.update({
        where: { id: session.id }, data: { expiresAt: new Date(+now() - 1) },
      });
    },
    async delete(key) { orphaned.delete(key); },
  };
  const expired = createOpportunityService({ prisma: db, now, storage: expiredStorage });
  try {
    await assert.rejects(expired.uploadEntry(lead.actor, id, {
      id: e.id, revision: String(row.version), expectedVersion: String(e.version), purpose: "logo",
    }, photo, "image/png"), { status: 401 });
    assert.equal(orphaned.size, 1);
    const expiredUploadId = [...orphaned.keys()][0].slice("applications/".length);
    assert.equal(await db.challengeAsset.findUnique({ where: { id: expiredUploadId } }), null);
    assert.ok(await db.challengeUploadCleanup.findUnique({ where: { id: expiredUploadId } }),
      "late object must be requeued even after uploader session expiry");
    await reconcileChallengeUploads(db, expiredStorage, now());
    assert.equal(orphaned.size, 0);
  } finally {
    await db.session.update({ where: { id: session.id }, data: { expiresAt: session.expiresAt } });
  }
  assert.equal((await read(lead)).items[0].version, e.version);
  console.log("Lost PUT response, late completion, expired uploader session and concurrent durable delete retries passed");
  e = await documents.uploadEntry(
    lead.actor,
    id,
    {
      id: e.id,
      revision: String(row.version),
      expectedVersion: String(e.version),
      purpose: "logo",
    },
    photo,
    "image/png",
  );
  const logo = (await read(member)).items[0].files.find(
    (f) => f.purpose === "logo",
  );
  assert.equal(logo.contentType, "image/webp");
  await assert.rejects(documents.readEntryFile(coordinator.actor, id, org.id, logo.id), { status: 403 });
  assert.equal(await db.challengeUploadCleanup.findUnique({ where: { id: logo.id } }), null);
  assert.equal(
    (
      await sharp(
        (await documents.readEntryFile(member.actor, id, null, logo.id)).bytes,
      ).metadata()
    ).format,
    "webp",
  );
  e = await documents.uploadEntry(
    lead.actor,
    id,
    {
      id: e.id,
      revision: String(row.version),
      expectedVersion: String(e.version),
      purpose: "teamEvidence",
    },
    evidence,
    "application/pdf",
  );
  const shared = (await read(member)).items[0].files.find(
    (f) => f.purpose === "teamEvidence",
  );
  assert.deepEqual(
    (await documents.readEntryFile(member.actor, id, null, shared.id)).bytes,
    evidence,
  );
  await assert.rejects(
    documents.readEntryFile(third.actor, id, null, shared.id),
    { status: 403 },
  );
  const upload = () =>
    documents.uploadEntry(
      lead.actor,
      id,
      {
        id: e.id,
        revision: String(row.version),
        expectedVersion: String(e.version),
        purpose: "evidence",
      },
      evidence,
      "application/pdf",
    );
  e = await upload();
  await assert.rejects(
    run(lead, e, "DECLARE", {
      ...declare,
      declaration: { ...declare.declaration, requirements: {} },
    }),
    { status: 409 },
  );
  const asset = (await read(lead)).items[0].files.find(
    (f) => f.purpose === "evidence",
  );
  assert.deepEqual(
    (await documents.readEntryFile(lead.actor, id, null, asset.id)).bytes,
    evidence,
  );
  await assert.rejects(
    documents.readEntryFile(member.actor, id, null, asset.id),
    { status: 403 },
  );
  await assert.rejects(
    documents.readEntryFile(third.actor, id, null, asset.id),
    { status: 403 },
  );
  await assert.rejects(
    run(lead, e, "DECLARE", { ...declare, acceptedDeclaration: "Obsolete" }),
    { status: 409 },
  );
  const profile = await db.profile.update({
    where: { personId: lead.personId },
    data: { educationMode: "RECORDS" },
  });
  const school = await db.educationRecord.create({
    data: {
      profileId: profile.id, institution: "Test Institute", qualification: "Water studies",
      startMonth: "2028-01", current: true, description: "Private record", status: "VERIFIED",
    },
  });
  try {
    await db.credentialReview.create({
      data: {
        kind: "education", recordId: school.id, profileId: profile.id, status: "VERIFIED",
        revision: school.revision, issuerOrganizationId: org.id, issuerName: "Synthetic issuer", note: "Private review",
      },
    });
    e = await run(lead, e, "DECLARE", declare);
    await db.educationRecord.update({
      where: { id: school.id }, data: { revision: { increment: 1 } },
    });
    assert.deepEqual((await service.applicationProfile(lead.actor)).credentials, []);
  } finally {
    await db.credentialReview.deleteMany({ where: { profileId: profile.id, recordId: school.id } });
    await db.educationRecord.delete({ where: { id: school.id } });
    await db.profile.update({ where: { id: profile.id }, data: { educationMode: "NONE" } });
  }
  assert.equal(
    (await read(member)).items[0].members.find((m) => m.leader).declaration,
    undefined,
  );
  await assert.rejects(run(lead, e, "REGISTER", { consent: true }), {
    status: 409,
  });
  e = await run(member, e, "DECLARE", declare);
  e = await run(lead, e, "REGISTER", { consent: true });
  await assert.rejects(
    run(otherOwner, e, "APPROVE", { message: "Denied" }, true),
    { status: 403 },
  );
  const staffView = (await service.participation(owner.actor, id, org.id))
    .items[0];
  assert.deepEqual(staffView.members.find((m) => m.leader).profile.credentials, [
    { title: "Water studies", organization: "Test Institute", verifiedBy: "Synthetic issuer" },
  ]);
  assert(
    staffView.members.every(
      (m) => m.profile.name.startsWith("Synthetic") && !m.profile.email,
    ),
  );
  assert(
    (await read(member)).items[0].members.find((m) => m.leader).profile ===
      undefined,
  );
  // A retained competition assignment is not sufficient if organization
  // membership, review permission or account status has subsequently changed.
  const reviewerMembership = { organizationId: org.id, accountId: reviewer.id };
  const noticeKey = "challenge:entry:" + e.id + ":" + (e.version + 1);
  for (const revoked of [{ enabled: false }, { permissions: [] }]) {
    await db.organizationMembership.updateMany({ where: reviewerMembership, data: revoked });
    try {
      await assert.rejects(staff(e, "ASSIGN", { username: reviewer.username }), { status: 409 });
      assert.equal(await db.platformNotification.count({ where: { eventKey: noticeKey } }), 0);
      assert.equal((await db.challengeEntry.findUniqueOrThrow({ where: { id: e.id } })).reviewer, null);
    } finally {
      await db.organizationMembership.updateMany({ where: reviewerMembership,
        data: { enabled: true, permissions: ["organization.applications.review"] } });
    }
  }
  await db.account.update({ where: { id: reviewer.id }, data: { status: "SUSPENDED" } });
  try {
    await assert.rejects(staff(e, "ASSIGN", { username: reviewer.username }), { status: 409 });
    assert.equal(await db.platformNotification.count({ where: { eventKey: noticeKey } }), 0);
  } finally {
    await db.account.update({ where: { id: reviewer.id }, data: { status: "ACTIVE" } });
  }
  e = await staff(e, "ASSIGN", { username: reviewer.username });
  console.log("Reviewer assignment rejected stale membership, permission and account status");
  assert.equal(
    (await service.participation(reviewer.actor, id, org.id)).items.length,
    1,
  );
  assert.deepEqual(
    (await documents.readEntryFile(reviewer.actor, id, org.id, asset.id)).bytes,
    evidence,
  );
  if (visit && process.env.COMPETITION_SHELL === "1") {
    const assignment = await db.platformNotification.findFirstOrThrow({
      where: { recipientId: reviewer.id, eventKey: "challenge:entry:" + e.id + ":" + e.version },
    });
    assert.equal(assignment.href, "/organization-workspace/" + org.id + "/applications?challenge=" + id);
    await visit({
      db, now, service, org, user: reviewer, role: "SHELL", signIn: true,
      application: row, destination: assignment.href, width: 390,
    }, async (page) => {
      await page.getByRole("heading", { name: "Coastal innovators", exact: true }).waitFor();
      const file = page.locator('a[download][href$="/files/' + asset.id + '"]').first();
      const url = new URL(await file.getAttribute("href"), page.url());
      assert.deepEqual(await (await page.request.get(url.href)).body(), evidence);
      assert.equal(await page.getByRole("button", { name: "Assign eligibility reviewer" }).count(), 0);
      await page.getByLabel("Decision reason or private note").fill("Check your declaration");
      assert(await page.getByRole("button", { name: "Request corrections" }).isEnabled());
      console.log("Reviewer restored assigned challenge after expired session and MFA");
    });
  }
  e = await run(
    reviewer,
    e,
    "RETURN",
    { message: "Check your declaration" },
    true,
  );
  await db.organizationMembership.updateMany({
    where: { organizationId: org.id, accountId: reviewer.id },
    data: { enabled: false },
  });
  await assert.rejects(
    documents.readEntryFile(reviewer.actor, id, org.id, asset.id),
    { status: 403 },
  );
  e = await upload();
  const corrected = (await read(lead)).items[0].files.find(
    (f) => f.purpose === "evidence",
  );
  assert.notEqual(corrected.id, asset.id);
  await assert.rejects(
    documents.readEntryFile(lead.actor, id, null, asset.id),
    { status: 403 },
  );
  e = await run(lead, e, "DECLARE", declare);
  e = await run(member, e, "DECLARE", declare);
  e = await run(lead, e, "REGISTER", { consent: true });
  e = await staff(e, "APPROVE", { message: "Requirements met" });
  const project = Object.fromEntries(
    "title summary description problem solution objectives impact method repository demo video portfolio website ai contributors"
      .split(" ")
      .map((k) => [
        k,
        ["title", "summary", "description", "ai", "contributors"].includes(k)
          ? "Original research"
          : "",
      ]),
  );
  await assert.rejects(
    run(lead, e, "SAVE", {
      project: { ...project, repository: "file:///tmp/unsafe" },
    }),
    { status: 400 },
  );
  await assert.rejects(run(lead, e, "SAVE", { project, round: 2 }), {
    status: 400,
  });
  project.demo = "https://example.invalid/demo";
  project.repository = "https://github.com/example/coastal";
  const original = now();

  advance("2030-01-19T23:59:59Z");
  await assert.rejects(run(lead, e, "SAVE", { project }), { status: 409 });
  advance("2030-01-20T00:00:00Z");
  const writes = await Promise.allSettled(
    [lead, member].map((u) => run(u, e, "SAVE", { project })),
  );
  assert.equal(writes.filter((r) => r.status === "fulfilled").length, 1);
  e = writes.find((r) => r.status === "fulfilled").value;
  await assert.rejects(run(member, e, "SUBMIT", { project, consent: true }), {
    status: 409,
  });
  const confirmProject = async () => {
    const saved = (await read(member)).items[0];
    return run(member, saved, "ENDORSE", {
      project: saved.project,
      consent: true,
    });
  };
  await assert.rejects(run(lead, e, "SUBMIT", { project, consent: true }), {
    status: 409,
  });
  e = await confirmProject();
  await assert.rejects(
    run(lead, e, "SUBMIT", {
      project: { ...project, title: "Unreviewed change" },
      consent: true,
    }),
    { status: 409 },
  );
  if (visit) {
    await visit(
      {
        db,
        org,
        service,
        user: lead,
        application: row,
        role: "JOB_DETAIL",
        now,
        width: Number(process.env.HIRING_WIDTH) || 390,
      },
      async (page) => {
        page.on("dialog", (dialog) => dialog.accept());
        const title = page.getByLabel("Project title (required)", {
          exact: true,
        });
        await title.waitFor();
        if (process.env.HIRING_WIDTH === "1280") {
          const region = title.locator("xpath=ancestor::fieldset[1]");
          for (const width of [320, 360, 390, 430, 768, 1024, 1280, 1440]) {
            await page.setViewportSize({ width, height: 850 });
            await title.focus();
            assert(await title.evaluate((el) => document.activeElement === el));
            assert(
              await region.evaluate(
                (el) => el.scrollWidth <= el.clientWidth + 1,
              ),
              "Project controls overflow at " + width,
            );
          }
          await auditControls(page, region);
          console.log(
            "Project editor width and focus at eight widths and desktop scoped axe passed",
          );
        }
        assert.equal(await title.inputValue(), project.title);

        const draftResponse = page.waitForResponse(
          (r) =>
            r.url().endsWith("/entries") &&
            r.request().method() === "POST" &&
            r.request().postDataJSON()?.action === "SAVE",
        );
        const problem = page.getByLabel("Problem", { exact: true });
        if (process.env.HIRING_WIDTH === "390") {
          const before = (await read(lead)).items[0].version;
          await page.context().setOffline(true);
          try {
            await page.waitForFunction(() => !navigator.onLine);
            await problem.fill("Coastal erosion");
            await page.getByText(/Offline\. Keep this page open/).waitFor();
            assert.equal((await read(lead)).items[0].version, before);
            assert.equal(await problem.inputValue(), "Coastal erosion");
          } finally {
            await page.context().setOffline(false);
          }
        } else {
          await problem.fill("Coastal erosion");
        }
        assert.equal((await draftResponse).status(), 200);
        await page.getByText("Draft saved.", { exact: true }).waitFor();
        await page.reload();
        await title.waitFor();
        assert.equal(
          await page.getByLabel("Problem", { exact: true }).inputValue(),
          "Coastal erosion",
        );
        if (process.env.HIRING_WIDTH === "390") console.log("Offline draft saved after reconnect and reload");
        await confirmProject();
        await page.reload();
        const delayedUpload = process.env.HIRING_WIDTH === "768";
        if (delayedUpload) {
          // Hold the upload until autosave is due, then let the real request commit.
          await page.route(/\/entries\/files\?/, async route => {
            try {
              await page.getByText("Draft waiting for the current change to finish.", { exact: true }).waitFor();
              await route.continue();
            } catch {
              await route.abort();
            }
          }, { times: 1 });
          await problem.fill("Coastal erosion during high tides");
        }
        await page.getByLabel(/I confirm originality/).check();
        await page.getByLabel(/Project attachment/).setInputFiles({
          name: "project.pdf",
          mimeType: "application/pdf",
          buffer: evidence,
        });
        const attachment = page.getByRole("link", { name: /Download project/ });
        await attachment.waitFor();
        if (delayedUpload) {
          await page.getByText("Draft saved.", { exact: true }).waitFor();
          assert.equal((await read(lead)).items[0].project.problem, "Coastal erosion during high tides");
          console.log("Draft autosave resumed after attachment upload");
        }
        const result = await page.request.get(
          new URL(await attachment.getAttribute("href"), page.url()).href,
        );
        assert.deepEqual(await result.body(), evidence);
        assert.equal(
          await page.getByLabel(/I confirm originality/).isChecked(),
          false,
        );
        const updated = (await read(lead)).items[0];
        assert.deepEqual(updated.confirmedBy, []);
        await assert.rejects(
          run(lead, updated, "SUBMIT", {
            project: updated.project,
            consent: true,
          }),
          { status: 409 },
        );
        await confirmProject();
        await page.reload();
        await page.getByLabel(/I confirm originality/).check();
        // Drop only the response, after the real API has committed the final.
        await page.evaluate(() => {
          const original = window.fetch.bind(window);
          window.finalAttempts = [];
          window.fetch = async (url, options) => {
            const response = await original(url, options);
            if (String(url).endsWith("/entries") && options?.method === "POST" &&
                JSON.parse(options.body).action === "SUBMIT" && response.ok) {
              window.finalAttempts.push(options.body);
              if (window.finalAttempts.length === 1) throw new TypeError("Lost response");
            }
            return response;
          };
        });
        await page
          .getByRole("button", { name: "Submit final project" })
          .click();
        await page
          .getByText("Project submitted", { exact: true })
          .first()
          .waitFor();
        const attempts = await page.evaluate(() => window.finalAttempts);
        assert.equal(attempts.length, 2);
        assert.equal(attempts[0], attempts[1]);
        assert.ok(JSON.parse(attempts[0]).requestId);
        assert.equal(await db.challengeChange.count({
          where: { entryId: e.id, action: "SUBMIT" },
        }), 1);
        console.log("Project autosave, reload and interrupted final replay passed");
      },
    );
    e = (await read(lead)).items[0];
    assert.equal(e.submitted, true);
  } else e = await run(lead, e, "SUBMIT", { project, consent: true });
  const firstFinalVersion = e.version;
  const savedFile = (await read(lead)).items[0].history.find(
    (h) => h.action === "SUBMIT",
  ).files[0];
  e = await run(lead, e, "REVISE");
  if (savedFile) {
    e = await run(lead, e, "DETACH", { purpose: "project" });
    assert.deepEqual(
      (await documents.readEntryFile(member.actor, id, null, savedFile)).bytes,
      evidence,
    );
    await assert.rejects(
      documents.readEntryFile(third.actor, id, null, savedFile),
      { status: 403 },
    );
  }
  e = await run(lead, e, "SAVE", {
    project: { ...project, title: "Revision" },
  });
  await assert.rejects(
    run(lead, e, "SUBMIT", {
      project: { ...project, title: "Revision" },
      consent: true,
    }),
    { status: 409 },
  );
  e = await confirmProject();
  e = await run(lead, e, "SUBMIT", {
    project: { ...project, title: "Revision" },
    consent: true,
  });
  assert.deepEqual(
    (await read(member)).items[0].history
      .filter((h) => h.action === "SUBMIT")
      .map((h) => h.project.title),
    ["Revision", "Original research"],
  );
  const claims = await Promise.all(
    [solo, other].map((u) => run(u, null, "CREATE")),
  );
  assert.deepEqual(claims.map((x) => x.state).sort(), ["DRAFT", "WAITLIST"]);
  const winner = claims.findIndex((x) => x.state === "DRAFT");
  await assert.rejects(staff(claims[1 - winner], "PROMOTE"), { status: 409 });
  const individual = [solo, other][winner];
  let single = await run(individual, claims[winner], "DECLARE", declare);
  single = await run(individual, single, "REGISTER", { consent: true });
  single = await staff(single, "APPROVE", { message: "Reviewed the evidence" });
  single = await run(individual, single, "SAVE", { project });
  assert.equal((await read(individual)).items[0].project.demo, project.demo);
  const finalDraft = single;
  const sendFinal = { project, consent: true, requestId: randomUUID() };
  const receipts = await Promise.all([
    run(individual, finalDraft, "SUBMIT", sendFinal),
    run(individual, finalDraft, "SUBMIT", sendFinal),
  ]);
  assert.deepEqual(receipts[0], receipts[1]);
  single = receipts[0];
  assert.equal(single.version, finalDraft.version + 1);
  assert.equal(await db.challengeChange.count({
    where: { entryId: single.id, action: "SUBMIT" },
  }), 1);
  assert.equal(await db.platformNotification.count({
    where: { recipientId: individual.id, eventKey: "challenge:entry:" + single.id + ":" + single.version },
  }), 1);
  await assert.rejects(run(individual, finalDraft, "SUBMIT", {
    ...sendFinal, project: { ...project, title: "Changed retry" },
  }), { status: 409 });
  await assert.rejects(run(third, finalDraft, "SUBMIT", sendFinal), { status: 403 });
  assert.equal(single.state, "APPROVED");
  await run(individual, single, "WITHDRAW");
  await assert.rejects(run(individual, finalDraft, "SUBMIT", sendFinal), { status: 403 });
  advance("2030-01-20T00:00:01Z");
  const later = await person("later", true);
  const queued = await run(later, null, "CREATE");
  assert.equal(queued.state, "WAITLIST");
  await assert.rejects(staff(queued, "PROMOTE"), { status: 409 });
  await run(later, queued, "WITHDRAW");
  advance("2030-01-31T12:00:00Z");
  await assert.rejects(staff(claims[1 - winner], "PROMOTE"), { status: 409 });
  advance("2030-01-20T00:00:00Z");
  const promoted = await staff(claims[1 - winner], "PROMOTE");
  assert.equal(promoted.state, "DRAFT");
  assert.equal(
    (await service.participation(owner.actor, id, org.id)).totals.held,
    2,
  );
  const reserve = [solo, other][1 - winner];
  const start = await run(reserve, promoted, "DECLARE", declare);
  const pending = await run(reserve, start, "REGISTER", { consent: true });
  const rejected = await staff(pending, "REJECT", {
    message: "Required verification missing",
  });
  assert.equal(rejected.state, "REJECTED");
  const replacement = await person("replacement", true);
  let waiting = await run(replacement, null, "CREATE", { team: "Community" });
  await assert.rejects(
    documents.readEntryFile(replacement.actor, id, null, logo.id),
    { status: 403 },
  );
  await assert.rejects(run(replacement, e, "REVISE"), { status: 403 });
  const report = await service.participation(owner.actor, id, org.id);
  const [{ n }] =
    await db.$queryRaw`SELECT COUNT(*)::int n FROM "ChallengeEntry" WHERE "opportunityId"=${id} AND state IN ('DRAFT','APPROVED','PENDING','RETURNED')`;
  assert.equal(report.totals.held, n);
  assert.equal(report.totals.REJECTED, 1);
  assert.equal(report.totals.WITHDRAWN, 2);
  assert.equal(
    (
      await service.participation(owner.actor, id, org.id, {
        start: "2031-01-01",
      })
    ).totals.entries,
    0,
  );
  assert.equal((await read(third)).items.length, 0);
  assert.equal(
    await db.challengeChange.count({ where: { entryId: e.id } }),
    e.version,
  );
  console.log(
    "Phase 2 team consent, capacity race, decisions and project revisions passed",
  );
  if (visit)
    await visit(
      {
        db,
        org,
        service,
        user: third,
        application: row,
        role: "JOB_DETAIL",
        now,
        width: Number(process.env.HIRING_WIDTH) || 390,
      },
      async (page) => {
        await page
          .getByRole("button", { name: "Register individually" })
          .click();
        await page.getByText("Waitlisted", { exact: true }).first().waitFor();
        await page.getByLabel(/Education · Confirm student status/).selectOption("UNSURE");
        await page.getByText(/Explain what needs verification/).waitFor();
        await page.getByLabel(/Preferred requirements · Presentation experience/).selectOption("NOT_MET");
        await page.getByText("This preference is optional.").waitFor();
        await page.getByLabel(/I accept the current competition rules/).check();
        const confirm = page.getByRole("button", { name: "Confirm declaration" });
        assert(await confirm.isDisabled());
        await page.getByLabel(/I accept the participant declaration/).check();
        assert(await confirm.isEnabled());
        await page.getByLabel(/How I meet/).fill("Synthetic local participant");
        await page
          .getByRole("button", { name: "Save registration draft" })
          .click();
        await page.waitForFunction(
          () =>
            !Array.from(document.querySelectorAll("button")).find(
              (el) => el.textContent === "Save registration draft",
            )?.disabled,
        );
        await page.reload();
        await page.getByLabel(/How I meet/).waitFor();
        assert.equal(
          await page.getByLabel(/How I meet/).inputValue(),
          "Synthetic local participant",
        );
        console.log("Registration recovered after reload");
      },
    );

  if (visit) {
    await visit(
      {
        db,
        org,
        service,
        user: owner,
        application: row,
        role: "PRIMARY_ADMIN",
        now,
        width: Number(process.env.HIRING_WIDTH) || 390,
        destination:
          "/organization-workspace/" + org.id + "/applications?challenge=" + id,
      },
      async (page) => {
        await page.getByText("Registration report", { exact: true }).click();
        const download = page.waitForEvent("download");
        await page
          .getByRole("button", { name: "Export aggregate CSV" })
          .click();
        const result = await (
          await import("node:fs/promises")
        ).readFile(await (await download).path(), "utf8");
        const [{ count, teams, submitted }] =
          await db.$queryRaw`SELECT COUNT(*)::int AS count,count(team)::int AS teams,count(*) FILTER (WHERE submitted AND state='APPROVED')::int AS submitted FROM "ChallengeEntry" WHERE "opportunityId"=${id}`;
        for (const [label, value] of Object.entries({
          entries: count,
          teams,
          "Round 1 final projects": submitted,
          "Round 2 qualified": 0,
          "Round 2 final projects": 0,
          "Round 2 awaiting final": 0,
        }))
          assert(
            result.split(/\r?\n/).includes(JSON.stringify(label) + "," + value),
            label,
          );
        assert.doesNotMatch(
          result,
          /Coastal innovators|opp_|@|Original research/i,
        );
        await page.getByLabel("Created from").fill("2031-01-01");
        await page.getByRole("button", { name: "Filter registrations" }).click();
        await page.getByText("No matching entries.").waitFor();
        await page.getByText("Registration report", { exact: true }).click();
        const emptyDownload = page.waitForEvent("download");
        await page.getByRole("button", { name: "Export aggregate CSV" }).click();
        const empty = await (await import("node:fs/promises")).readFile(
          await (await emptyDownload).path(), "utf8",
        );
        assert(empty.split(/\r?\n/).includes('"entries",0'));
        console.log("Challenge CSV reconciled against independent SQL and empty date filter");
      },
    );
  }
  if (visit && process.env.COMPETITION_SHELL === "1") {
    await visit({
      db, org, service, user: coordinator, role: "STAFF", application: row, now, width: 390,
      destination: "/organization-workspace/" + org.id + "/applications?challenge=" + id,
    }, async (page) => {
      await page.getByText(/Coordinator access includes aggregate reports/).waitFor();
      assert.equal(await page.getByText("Coastal innovators", { exact: true }).count(), 0);
      assert.equal(await page.getByLabel("Team or username").count(), 0);
      assert.equal(await page.getByLabel("Registration status").count(), 0);
      await page.getByText("Registration report", { exact: true }).click();
      await page.getByRole("button", { name: "Export aggregate CSV" }).waitFor();
      await auditControls(page, page.getByText("Registration report", { exact: true }).locator("xpath=ancestor::details[1]"));
      console.log("Coordinator report-only mobile view passed scoped axe and roster isolation");
    });
    await visit({
      db, org, service, user: owner, role: "PUBLISH", signIn: true,
      application: row, now, width: 1280,
    }, async (page) => {
      const card = page.getByRole("article", { name: "Coastal challenge", exact: true });
      await card.getByRole("button", { name: "Participant management" }).click();
      await card.getByText("Registration report", { exact: true }).waitFor();
      await card.getByText("Coastal innovators", { exact: true }).first().waitFor();
      const summary = card.getByText("Registration report", { exact: true });
      await summary.focus();
      await page.keyboard.press("Enter");
      const report = summary.locator("xpath=ancestor::details[1]");
      assert(await report.evaluate((el) => el.open));
      await auditControls(page, report);
      console.log("Administrator MFA, report keyboard access and scoped axe passed");
      await page.getByRole("button", { name: "+ Create opportunity" }).click();
      const editor = page.getByRole("dialog");
      await editor.getByRole("radio", { name: /Challenge/ }).click();
      await editor.getByRole("button", { name: "Continue" }).click();
      await editor.getByLabel(/Separate registration, team setup/).check();
      await editor.getByText("Timeline and rounds").click();
      await editor.getByText("Add round", { exact: true }).click();
      const round = editor.getByRole("group", { name: "Additional requirements for round 1", exact: true });
      await round.getByLabel("Require Methodology").check();
      await round.getByLabel(/Declaration each contributor/).fill("Independent research");
      await editor.getByText("Add round", { exact: true }).click();
      const second = editor.getByRole("group", { name: "Additional requirements for round 2", exact: true });
      assert.equal(await second.getByLabel("Require Methodology").isChecked(), false);
      assert.equal(await second.getByLabel(/Declaration each contributor/).inputValue(), "");
      assert.equal(await round.getByLabel("Require Methodology").isChecked(), true);
      console.log("Separate round settings verified in the organizer composer");
    });
    await visit({
      db, org, service, user: member, application: row, role: "SHELL", now, width: 1280,
    }, async (page) => {
      const rail = page.locator(".bw-explore-open-opportunities");
      await rail.getByText(/Browse all opportunities/).click({ timeout: 25000 });
      await page.waitForURL("**/opportunities");
      const search = page.getByRole("searchbox", { name: "Search opportunities" });
      await search.fill("Coastal challenge");
      await search.press("Enter");
      await page.getByText("Coastal challenge", { exact: true }).first().click();
      await page.waitForURL("**/opportunities/" + id);
      await page.getByRole("heading", { name: "Registration and submissions" }).waitFor();
      await page.getByText("Project submitted", { exact: true }).first().waitFor();
      console.log("Explore search reached the participant's submitted project");
    });
  }
  const outgoing = await person("outgoing", true);
  const incoming = await person("incoming", true);
  waiting = await run(replacement, waiting, "INVITE", { username: outgoing.username });
  waiting = await run(outgoing, waiting, "ACCEPT", { consent: true });
  waiting = await run(outgoing, waiting, "DECLARE", declare);
  waiting = await run(replacement, waiting, "DECLARE", declare);
  waiting = await run(replacement, waiting, "REGISTER", { consent: true });
  waiting = await staff(waiting, "RETURN", { message: "Check team composition" });
  const correction = {
    username: incoming.username,
    replacing: outgoing.username,
    message: "Approved substitution after departure",
  };
  await assert.rejects(staff(waiting, "REPLACE_MEMBER", correction), { status: 409 });
  try {
    advance("2030-01-31T12:00:00Z");
    assert.equal((await read(replacement)).locked, true);
    await assert.rejects(
      run(replacement, waiting, "INVITE", { username: third.username }),
      { status: 409 },
    );
    await assert.rejects(run(replacement, waiting, "REPLACE_MEMBER", correction), { status: 403 });
    await assert.rejects(staff(waiting, "REPLACE_MEMBER", {
      ...correction, replacing: replacement.username,
    }), { status: 409 });
    waiting = await staff(waiting, "REPLACE_MEMBER", correction);
    assert.equal((await read(incoming)).items[0].replacementInvite, true);
    assert.equal((await read(incoming)).items[0].files, undefined);
    waiting = await run(incoming, waiting, "DECLINE");
    assert.equal((await read(outgoing)).items[0].state, "RETURNED");
    waiting = await staff(waiting, "REPLACE_MEMBER", correction);
    await assert.rejects(run(incoming, waiting, "ACCEPT"), { status: 409 });
    if (visit) {
      await visit({
        db, org, service, user: incoming, application: row, role: "JOB_DETAIL", now,
        width: Number(process.env.HIRING_WIDTH) || 390,
      }, async (page) => {
        page.on("dialog", (dialog) => dialog.accept());
        await page.getByText(/This is a roster correction/).waitFor();
        const acceptInvite = page.getByRole("button", { name: "Accept invitation" });
        assert(await acceptInvite.isDisabled());
        await auditControls(page, acceptInvite.locator("xpath=ancestor::article[1]"));
        await page.getByLabel(/I accept the current competition rules/).check();
        await acceptInvite.click();
        await page.getByText("My eligibility declaration", { exact: true }).waitFor();
        console.log("Replacement invitation required explicit consent");
      });
      waiting = (await read(incoming)).items[0];
    } else waiting = await run(incoming, waiting, "ACCEPT", { consent: true });
    assert.equal((await read(outgoing)).items.length, 0);
    assert.equal((await read(replacement)).items[0].members.filter((m) => m.state === "ACTIVE").length, 2);
    waiting = await run(incoming, waiting, "DECLARE", declare);
    await assert.rejects(run(replacement, waiting, "REGISTER", { consent: true }), { status: 409 });
    waiting = await run(replacement, waiting, "DECLARE", declare);
    waiting = await run(replacement, waiting, "REGISTER", { consent: true });
    assert.equal(waiting.state, "PENDING");
    e = await run(lead, e, "REVISE");
    e = await run(lead, e, "SAVE", { project });
    e = await confirmProject();
    e = await run(lead, e, "SUBMIT", { project, consent: true });
    await assert.rejects(
      staff(e, "CORRECT_LEADER", { username: member.username, message: "" }),
      { status: 409 },
    );
    e = await staff(e, "CORRECT_LEADER", {
      username: member.username,
      message: "Authorized representative changed",
    });
    assert.equal((await read(member)).items[0].leader, true);
    await assert.rejects(run(lead, e, "REVISE"), { status: 409 });
    const authorization = { message: "Organizer confirmed eligibility for the final" };
    await assert.rejects(staff(e, "QUALIFY", authorization), { status: 409 });
    advance("2030-02-01T12:00:00Z");
    assert.equal((await read(member)).projectWindow, "CLOSED");
    await assert.rejects(run(member, e, "REVISE"), { status: 409 });
    await assert.rejects(run(member, e, "QUALIFY", authorization), { status: 403 });
    await assert.rejects(staff(e, "QUALIFY"), { status: 409 });
    e = await staff(e, "QUALIFY", authorization);
    const final = (await read(member)).items[0];
    assert.equal(final.round, 2);
    assert.equal(final.projectWindow, "OPEN");
    assert.deepEqual(final.project, {});
    assert.equal(final.files.some((f) => f.purpose === "project"), false);
    assert.equal(final.history[0].reason, authorization.message);
    assert.equal(final.history.find((h) => h.action === "SUBMIT").project.title, project.title);
    await assert.rejects(staff(e, "QUALIFY", authorization), { status: 409 });
    assert.equal((await service.detail(member.actor, id)).opportunity.id, id);
    const reminders = () => db.platformNotification.findMany({
      where: { eventKey: { startsWith: "competition:Round:" + id + ":2:" } },
      select: { recipientId: true, href: true },
    });
    await processCompetitions(db, new Date("2030-02-28T11:59:59Z"));
    assert.equal((await reminders()).length, 0);
    const dueSoon = new Date("2030-02-28T12:00:00Z");
    // Exercise expiry before any reminder exists so deduplication cannot mask a late send.
    await processCompetitions(db, new Date("2030-03-01T12:00:00Z"));
    assert.equal((await reminders()).length, 0);
    await db.account.update({ where: { id: member.id }, data: { status: "SUSPENDED" } });
    try {
      // Exercise actual inserts before rolling back a failed delivery transaction.
      const directKey = "test:" + randomUUID();
      const audience = async (client, key) => (await client.platformNotification.findMany({
        where: { eventKey: "challenge:" + key }, select: { recipientId: true },
      })).map((n) => n.recipientId);
      let lifecycleKey;
      const rollback = new Error("Simulated rollback after notification writes");
      await assert.rejects(db.$transaction(async (tx) => {
        const changed = await tx.opportunity.update({
          where: { id }, data: { version: { increment: 1 } },
        });
        lifecycleKey = id + ":" + changed.version;
        await record(tx, owner.actor, id, "EDIT", now);
        for (const user of [member, lead, lead])
          await notify(tx, user.id, directKey, "Draft updated", "/opportunities/" + id);
        assert.deepEqual(await audience(tx, directKey), [lead.id]);
        const recipients = await audience(tx, lifecycleKey);
        assert(recipients.includes(lead.id));
        assert(!recipients.includes(member.id));
        await processCompetitions(tx, dueSoon);
        assert.equal(await tx.platformNotification.count({
          where: { eventKey: { startsWith: "competition:Round:" + id + ":2:" } },
        }), 1);
        throw rollback;
      }), (error) => error === rollback);
      assert.deepEqual(await audience(db, directKey), []);
      assert.deepEqual(await audience(db, lifecycleKey), []);
      assert.equal((await reminders()).length, 0);
      console.log("Active notification audiences and atomic rollback verified");
      await processCompetitions(db, dueSoon);
      assert.deepEqual((await reminders()).map((n) => n.recipientId), [lead.id]);
    } finally {
      await db.account.update({ where: { id: member.id }, data: { status: "ACTIVE" } });
    }
    await Promise.all([processCompetitions(db, dueSoon), processCompetitions(db, dueSoon)]);
    const delivered = await reminders();
    assert.deepEqual(delivered.map((n) => n.recipientId).sort(), [lead.id, member.id].sort());
    assert.ok(delivered.every((n) => n.href === "/opportunities/" + id));
    if (visit && process.env.COMPETITION_SHELL === "1") {
      await visit({
        db, now, service, org, user: member, role: "SHELL",
        application: row, destination: "/notifications", width: 390,
      }, async (page) => {
        const link = page.locator('.bw-notifications a[href="/opportunities/' + id + '"]')
          .filter({ hasText: "Round 2 closes within 24 hours" }).first();
        const item = link.locator("xpath=ancestor::li[1]");
        await item.getByRole("button", { name: "Mark read", exact: true }).click();
        await link.locator("xpath=ancestor::li[contains(@class,'is-read')]").waitFor();
        await page.reload();
        await link.waitFor();
        assert.equal(await item.getByRole("button", { name: "Mark read", exact: true }).count(), 0);
        await link.focus();
        await page.keyboard.press("Enter");
        await page.waitForURL("**/opportunities/" + id);
        await page.getByText(/Qualified for round 2/).waitFor();
        console.log("Participant reminder persisted as read and opened round two by keyboard");
      });
    }
    const draftReport = (await service.participation(owner.actor, id, org.id)).totals;
    assert.equal(draftReport["Round 1 final projects"], 1);
    assert.equal(draftReport["Round 2 qualified"], 1);
    assert.equal(draftReport["Round 2 awaiting final"], 1);
    assert.equal(draftReport["Round 2 final projects"], 0);
    const acceptedDeclaration = competition.rounds[1].declaration;
    const incomplete = { ...project, title: "Final research" };
    e = await run(member, e, "SAVE", { project: incomplete });
    await assert.rejects(
      run(lead, e, "ENDORSE", { project: incomplete, consent: true, acceptedDeclaration }),
      { status: 409 },
    );
    const next = { ...incomplete, method: "Field observations" };
    e = await run(member, e, "SAVE", { project: next });
    const confirmation = { project: next, consent: true, acceptedDeclaration };
    await assert.rejects(run(member, e, "SUBMIT", confirmation), { status: 409 });
    await assert.rejects(
      run(lead, e, "ENDORSE", { ...confirmation, acceptedDeclaration: "Old terms" }),
      { status: 409 },
    );
    e = await run(lead, e, "ENDORSE", confirmation);
    await assert.rejects(
      run(member, e, "SUBMIT", { project: next, consent: true }),
      { status: 409 },
    );
    if (visit) {
      await visit({
        db, org, service, user: member, application: row, role: "JOB_DETAIL", now,
        width: Number(process.env.HIRING_WIDTH) || 390,
      }, async (page) => {
        page.on("dialog", (dialog) => dialog.accept());
        await page.getByText(/Qualified for round 2/).waitFor();
        const method = page.getByLabel("Methodology (required)", { exact: true });
        assert.equal(await method.inputValue(), next.method);
        await auditControls(page, method.locator("xpath=ancestor::fieldset[1]"));
        const button = page.getByRole("button", { name: "Submit final project" });
        await page.getByLabel(/I confirm originality/).check();
        assert(await button.isDisabled());
        const acceptance = page.getByLabel(/I accept this declaration/);
        await acceptance.focus();
        await page.keyboard.press("Space");
        assert(await button.isEnabled());
        await button.click();
        await page.getByText("Project submitted", { exact: true }).first().waitFor();
        await page.getByText("Entry history", { exact: true }).click();
        await page.getByText("Submission version " + (e.version + 1), { exact: true }).waitFor();
        const older = page.getByRole("button", { name: "Load older events" });
        await older.click();
        await page.getByText(/^CREATE · round /).waitFor();
        const original = page.getByText("Submission version " + firstFinalVersion, { exact: true });
        assert.equal(await original.count(), 1);
        await original.click();
        const historical = page.getByRole("link", { name: "Version " + firstFinalVersion + " attachment 1" });
        const address = new URL(await historical.getAttribute("href"), page.url());
        assert(address.pathname.endsWith("/files/" + savedFile));
        assert.deepEqual(await (await page.request.get(address.href)).body(), evidence);
        console.log("Round two, older history pagination and prior final attachment passed");
      });
      e = (await read(member)).items[0];
      assert.equal(e.submitted, true);
    } else e = await run(member, e, "SUBMIT", confirmation);
    const history = (await read(lead)).items[0].history.filter((h) => h.action === "SUBMIT");
    assert.equal(history[0].acceptedDeclaration, acceptedDeclaration);
    assert.deepEqual(history.slice(0, 2).map((h) => h.round), [2, 1]);
    const cursor = { historyFor: e.id, before: history[0].version };
    const earlier = await service.participation(lead.actor, id, null, cursor);
    assert.equal(earlier.events.some((h) => h.version >= cursor.before || h.action === "NOTE"), false);
    assert.equal(earlier.events.find((h) => h.action === "SUBMIT").round, 1);
    await assert.rejects(service.participation(third.actor, id, null, cursor), { status: 403 });
    await assert.rejects(service.participation(lead.actor, id, null, { before: 2 }), { status: 400 });
    // Verify the lifecycle actions against the active later-round window.
    // Roll back each independent terminal outcome, so the original two-round
    // fixture remains populated for the subsequent reporting/restore checks.
    advance("2030-03-01T11:59:59Z");
    assert.equal((await read(member)).items[0].exitOpen, true);
    await assert.rejects(run(lead, e, "WITHDRAW"), { status: 409 });
    await assert.rejects(run(member, e, "DISQUALIFY", { message: "Not staff" }), { status: 403 });
    const terminalAction = async (who, action, expected, host) => {
      const rollback = new Error("rollback isolated terminal-action verification");
      const transaction = {
        $transaction: (work, options) => db.$transaction(async tx => {
          const result = await work(tx);
          assert.equal(result.state, expected);
          assert.equal(await tx.challengeSeat.count({ where: { entryId: e.id, state: "ACTIVE" } }), 0);
          assert.equal(await tx.challengeSeat.count({ where: { entryId: e.id, state: "ENDED" } }), 2);
          const outcome = await tx.challengeChange.findUniqueOrThrow({
            where: { entryId_version: { entryId: e.id, version: e.version + 1 } },
          });
          assert.equal(outcome.action, action);
          assert.equal(outcome.actor, who.id);
          assert.equal(outcome.snapshot.round, 2);
          throw rollback;
        }, options),
      };
      const temporary = createOpportunityService({ prisma: transaction, now, storage });
      await assert.rejects(temporary.changeEntry(who.actor, id, host ? org.id : null, {
        action, id: e.id, expectedVersion: e.version, revision: row.version,
        ...(host ? { message: "Authorized round-two exclusion" } : {}),
      }), err => err === rollback);
      assert.equal((await read(member)).items[0].version, e.version);
    };
    await terminalAction(member, "WITHDRAW", "WITHDRAWN", false);
    await terminalAction(owner, "DISQUALIFY", "DISQUALIFIED", true);
    advance("2030-03-01T12:00:00Z");
    assert.equal((await read(member)).items[0].exitOpen, false);
    await assert.rejects(run(member, e, "WITHDRAW"), { status: 409 });
    await assert.rejects(staff(e, "DISQUALIFY", { message: "Too late" }), { status: 409 });
    console.log("Later-round withdrawal and disqualification verified with cutoff, scope and rollback");
    await assert.rejects(run(member, e, "REVISE"), { status: 409 });
    await assert.rejects(staff(e, "QUALIFY", authorization), { status: 409 });
    const finalReport = (await service.participation(owner.actor, id, org.id)).totals;
    assert.equal(finalReport["Round 1 final projects"], 1);
    assert.equal(finalReport["Round 2 final projects"], 1);
    assert.equal(finalReport["Round 2 awaiting final"], 0);
    const update = {
      action: "ANNOUNCE", expectedVersion: row.version,
      announcement: "Thank you for submitting your projects.",
    };
    const send = (who) => service.competition(who.actor, org.id, id, update);
    await assert.rejects(send(member), { status: 403 });
    await assert.rejects(send(otherOwner), { status: 403 });
    const notices = await Promise.allSettled([send(owner), send(owner)]);
    assert.equal(notices.filter((n) => n.status === "fulfilled").length, 1);
    assert.equal(notices.find((n) => n.status === "rejected").reason.status, 409);
    const messages = await db.platformNotification.findMany({
      where: { eventKey: "challenge:announcement:" + id + ":" + (row.version + 1) },
    });
    assert.deepEqual(messages.map((n) => n.recipientId).sort(), [lead.id, member.id].sort());
    assert(messages.every((n) => n.href === "/opportunities/" + id && n.title.startsWith(update.announcement)));
    const notice = messages.find((m) => m.recipientId === member.id);
    const expired = await db.session.create({ data: {
      accountId: member.id, tokenHash: randomUUID(), expiresAt: now(),
      mfaVerifiedAt: now(), mfaVersion: 1,
    } });
    const stale = { accountId: member.id, sessionId: expired.id };
    await assert.rejects(notifications.markRead(stale, notice.id), { status: 401 });
    await assert.rejects(service.participation(stale, id), { status: 401 });
    assert.equal((await notifications.markRead(third.actor, notice.id)).updated, false);
    const mark = () => notifications.markRead(member.actor, notice.id);
    assert.equal((await Promise.all([mark(), mark()])).filter((r) => r.updated).length, 1);
    assert.equal((await notifications.list(member.actor, null, "unread")).items
      .some((n) => n.id === notice.id), false);
    assert.equal((await notifications.list(member.actor)).items
      .find((n) => n.id === notice.id)?.href, "/opportunities/" + id);
    console.log("Reminder expiry, expired session, isolated inbox and concurrent read passed");
    const audit = await db.competitionEvent.findFirstOrThrow({
      where: { opportunityId: id, action: "ANNOUNCE" },
    });
    assert.equal(audit.actorId, owner.id);
    assert.equal(audit.snapshot.delivered, 2);
    assert.equal(audit.snapshot.announcement, update.announcement);
    console.log("Round totals, announcement audience, duplicate prevention and audit passed");
    // Compare a real logical restore before the surrounding test cleans up.
    const container = process.env.CHALLENGE_TEST_CONTAINER;
    if (container && process.env.GITHUB_ACTIONS === "true") {
      assert.match(container, /^[a-f0-9]{12,64}$/);
      assert.equal(process.env.HIRING_WIDTH, "1280");
      const { execFileSync } = await import("node:child_process");
      const { readFileSync } = await import("node:fs");
      const { verifyObjectRestore } = await import("./challenge-object-restore.js");
      const dump = () => execFileSync("docker", ["exec", "-i", container, "bash", "-se"], {
        input: readFileSync(new URL("./participation-restore.sh", import.meta.url)),
        stdio: ["pipe", "inherit", "inherit"],
        timeout: 90000,
      });
      await verifyObjectRestore({ db, storage, dump, now, member, third, id, savedFile, evidence });
    }
  } finally {
    advance(original);
  }
}

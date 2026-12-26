import assert from "node:assert/strict";
import { processCompetitions } from "../src/modules/opportunities/competition.js";
async function checkAccessibility(page, locator) {
  const { default: axe } = await import("axe-core");
  if (!(await page.evaluate(() => Boolean(window.axe))))
    await page.addScriptTag({ content: axe.source });
  const violations = await locator.evaluate(async (el) => {
    const report = await window.axe.run(el, {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
      },
    });
    return report.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]);
  });
  assert.deepEqual(violations, []);
}

export async function competitionJourney({
  db,
  org,
  foreign,
  owner,
  otherOwner,
  outsider,
  applicant,
  reviewer,
  listing,
  service,
  payload,
  now,
}) {
  const id = org.id,
    a = owner.actor;
  const key = { organizationId: id, authorId: owner.id };
  const title = "Monrovia innovation competition";
  const rounds = ["Prototype", "Final"].map((name, i) => ({
    name,
    description: "Community research",
    instructions: "Present a working prototype",
    deadline: "2030-02-0" + (2 + i) + "T12:00",
  }));
  const competition = {
    mode: "Both",
    limit: 2,
    minTeam: 2,
    maxTeam: 4,
    winners: 2,
    finalists: 2,
    zone: "Africa/Monrovia",
    rules: "Use original work",
    education: "All levels",
    rounds,
    registerBy: "2030-01-20T01:00",
  };
  const input = {
    ...listing("CHALLENGE"),
    title,
    details: { competition },
    prizes: [
      {
        type: "CASH",
        currency: "LRD",
        amount: 250,
        place: "First",
        rewards: 1,
      },
      {
        type: "TRAINING",
        title: "Course",
        details: "Field research",
        place: "Second",
      },
    ],
    collaboratorIds: [foreign.id],
  };
  const buffer = (body) => service.competitionBuffer(a, id, body);
  await buffer({ draft: input, expectedVersion: 0 });
  assert.deepEqual((await buffer()).payload, input);
  await assert.rejects(buffer({ draft: null, expectedVersion: 0 }), {
    status: 409,
  });
  await buffer({ draft: null, expectedVersion: 1 });
  await db.competitionBuffer.deleteMany({ where: key });
  const draft = await service.create(a, id, input);
  assert.equal(draft.details.competition.mode, "Both");
  assert.equal((await service.create(a, id, input)).id, draft.id);
  const cmd = (user, body) =>
    service.competition(user.actor, id, draft.id, body);
  const status = (expectedVersion, status) =>
    service.setStatus(a, id, draft.id, { expectedVersion, status });
  await assert.rejects(cmd(otherOwner), { status: 403 });
  await assert.rejects(cmd(outsider), { status: 403 });
  await cmd(owner, {
    expectedVersion: 1,
    action: "ASSIGN",
    username: outsider.username,
    role: "MANAGER",
  });
  assert.equal((await cmd(outsider)).role, "MANAGER");
  await cmd(owner, {
    expectedVersion: 2,
    action: "REVOKE",
    username: outsider.username,
  });
  await assert.rejects(cmd(outsider), { status: 403 });
  const results = await Promise.allSettled([
    status(3, "PUBLISHED"),
    status(3, "PUBLISHED"),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(results.find((r) => r.status === "rejected").reason.status, 409);
  const live = results.find((r) => r.status === "fulfilled").value;
  assert.equal(
    (await service.browse(applicant.actor, { type: "CHALLENGE", q: title }))
      .items[0].id,
    draft.id,
  );
  await service.saveOpportunity(applicant.actor, draft.id, { saved: true });
  await processCompetitions(db, new Date(competition.registerBy + ":00Z"));
  assert.equal(
    await db.platformNotification.count({
      where: {
        recipientId: applicant.id,
        eventKey: { startsWith: "competition:Registration:" + draft.id },
      },
    }),
    0,
    "A worker restarting exactly at cutoff must not invite late registrations",
  );
  await Promise.all([
    processCompetitions(db, now()),
    processCompetitions(db, now()),
  ]);
  assert.equal(
    await db.platformNotification.count({
      where: {
        recipientId: applicant.id,
        eventKey: { startsWith: "competition:Registration:" + draft.id },
      },
    }),
    1,
  );
  await assert.rejects(
    service.saveApplication(applicant.actor, draft.id, payload(live)),
    { status: 409 },
  );
  const saved = await service.saveApplication(
    applicant.actor,
    draft.id,
    payload(live, {}, 0, "SAVE"),
  );
  await cmd(owner, { expectedVersion: 4, action: "CLOSE_REGISTRATION" });
  await assert.rejects(
    service.saveApplication(otherOwner.actor, draft.id, {
      ...payload(live, {}, 0, "SAVE"),
      expectedOpportunityVersion: 5,
    }),
    { status: 409 },
  );
  await cmd(owner, { expectedVersion: 5, action: "OPEN_REGISTRATION" });
  await cmd(owner, {
    expectedVersion: 6,
    action: "EXTEND",
    deadline: "2030-02-01T18:00:00.000Z",
  });
  const submitted = await service.saveApplication(applicant.actor, draft.id, {
    ...payload(live, {}, saved.version),
    expectedOpportunityVersion: 7,
    competitionConsent: 7,
  });
  await assert.rejects(service.reviewDetail(reviewer.actor, id, submitted.id), {
    status: 404,
  });
  await cmd(owner, {
    action: "ASSIGN",
    role: "REVIEWER",
    username: reviewer.username,
    expectedVersion: 7,
  });
  assert.equal(
    (await service.reviewDetail(reviewer.actor, id, submitted.id)).id,
    submitted.id,
  );
  await cmd(owner, {
    action: "REVOKE",
    username: reviewer.username,
    expectedVersion: 8,
  });
  await assert.rejects(service.reviewDetail(reviewer.actor, id, submitted.id), {
    status: 404,
  });
  await status(9, "PAUSED");
  const { requestKey, ...edit } = input;
  await service.edit(a, id, draft.id, {
    ...edit,
    deadline: "2030-02-01T18:00:00Z",
    details: { competition: { ...competition, rules: "Updated conditions" } },
    expectedVersion: 10,
  });
  await status(11, "PUBLISHED");
  const decision = {
    expectedVersion: submitted.version,
    status: "UNDER_REVIEW",
  };
  await assert.rejects(service.decide(a, id, submitted.id, decision), {
    status: 409,
  });
  const accepted = await service.consentCompetition(
    applicant.actor,
    submitted.id,
    { expectedVersion: submitted.version, revision: 11 },
  );
  assert.equal(accepted.consentRevision, 11);
  assert.equal(
    (
      await service.consentCompetition(applicant.actor, submitted.id, {
        expectedVersion: submitted.version,
        revision: 11,
      })
    ).version,
    accepted.version,
  );
  assert.equal(
    (await service.application(applicant.actor, submitted.id))
      .opportunitySnapshot.details.competition.rules,
    competition.rules,
  );
  assert.equal(
    await db.platformNotification.count({
      where: {
        recipientId: applicant.id,
        eventKey: "challenge:" + draft.id + ":7",
      },
    }),
    1,
  );
  if (process.env.COMPETITION_LIVE === "1") {
    const { visit } = await import("./scholarship-live.js");
    await visit(
      {
        db,
        now,
        service,
        user: applicant,
        org,
        role: "INBOX",
        application: submitted,
      },
      async (page) => {
        await page.setViewportSize({
          width: Number(process.env.HIRING_WIDTH || 1280),
          height: 900,
        });
        const link = page.getByRole("link", {
          name: /Challenge terms changed.*Monrovia innovation/,
        });
        assert.equal(
          await link.getAttribute("href"),
          "/applications/" + submitted.id,
        );
        await link.click();
        await page.getByText("Revised competition terms").waitFor();
      },
    );
    await visit(
      {
        db,
        now,
        service,
        user: owner,
        org,
        role: "PUBLISH",
        application: draft,
        signIn: true,
      },
      async (page) => {
        await page.setViewportSize({
          width: Number(process.env.HIRING_WIDTH || 1280),
          height: 900,
        });
        const card = page.getByRole("article", { name: title });
        await card.getByText("Manage competition").click();
        await card.getByText("Configuration and history").click();
        await card.getByText("Updated conditions", { exact: true }).waitFor();
        await checkAccessibility(page, card.locator(".competition").first());
        await card
          .getByRole("button", { name: "Load older revisions" })
          .click();
        await card
          .getByRole("combobox", { name: "Revision" })
          .selectOption("11");
        await card
          .getByText(competition.rules, { exact: true })
          .first()
          .waitFor();
        await page
          .getByRole("button", { name: "+ Create opportunity" })
          .click();
        const editor = page.getByRole("dialog");
        await editor.getByRole("radio", { name: /Challenge/ }).click();
        await editor.getByRole("button", { name: "Continue" }).click();
        await editor
          .getByLabel("Challenge Title", { exact: true })
          .fill("Competition recovery");
        await editor.getByText("Format, access and capacity").click();
        await editor
          .getByRole("combobox", { name: "Participation" })
          .selectOption("Both");
        await editor.getByLabel("Minimum team size").fill("2");
        await editor.getByLabel("Maximum team size").fill("5");
        await editor.getByText("Timeline and rounds").click();
        await editor.getByText("Add round").click();
        await editor.getByLabel("Round name").fill("Prototype");
        await editor.getByLabel("Round deadline").fill("2030-02-02T12:00");
        await checkAccessibility(
          page,
          editor.locator("section.competition").first(),
        );
        await editor.getByText("Add round").click();
        await editor.getByLabel("Round name").last().fill("Final");
        await editor
          .getByLabel("Round deadline")
          .last()
          .fill("2030-02-03T12:00");
        await editor.getByText("Eligibility", { exact: true }).click();
        await editor
          .getByRole("textbox", { name: "Education", exact: true })
          .fill("Open to all disciplines");
        await editor
          .getByLabel("Description", { exact: true })
          .first()
          .fill(
            "Design a community education resource using original research and submit a caption.",
          );
        await editor
          .getByLabel("Deadline (your local time)")
          .fill("2030-02-01T12:00");
        await editor
          .getByRole("button", { name: "+ Add Prize", exact: true })
          .click();
        await editor.getByLabel("Prize 1 amount").fill("200");
        await editor
          .getByRole("button", { name: "+ Add another prize" })
          .click();
        await editor.getByLabel("Prize 2 amount").fill("100");
        await editor.getByRole("button", { name: "+ Add post type" }).click();
        await editor
          .getByRole("combobox", { name: "Post type 1" })
          .selectOption("CAPTION");
        const image = await (
          await import("sharp")
        )
          .default({
            create: {
              width: 1280,
              height: 720,
              channels: 3,
              background: "white",
            },
          })
          .png()
          .toBuffer();
        const upload = async (label) => {
          const res = page.waitForResponse(
            (r) =>
              r.request().method() === "POST" &&
              r.url().includes("/challenge-assets"),
          );
          await editor.getByLabel(label, { exact: true }).setInputFiles({
            name: "cover.png",
            mimeType: "image/png",
            buffer: image,
          });
          assert.ok((await res).ok());
        };
        await editor.getByText("Branding and sponsors").click();
        await upload("Sponsor logo");
        await upload("Challenge cover photo");
        await editor
          .getByLabel("Search organization collaborators")
          .fill("Synthetic Research");
        await editor
          .getByRole("button", { name: "Invite " + foreign.name, exact: true })
          .click();
        await page.waitForFunction(() =>
          document.body.innerText.includes(
            "Challenge draft autosaved to BrightWay",
          ),
        );
        for (
          let i = 0;
          i < 30 && !(await buffer()).payload?.collaboratorIds?.length;
          i++
        )
          await new Promise((resolve) => setTimeout(resolve, 100));
        assert.equal((await buffer()).payload.collaboratorIds[0], foreign.id);
        assert.equal(
          (await buffer()).payload.details.competition.rounds[0].name,
          "Prototype",
        );
      },
    );
    await visit(
      {
        db,
        now,
        service,
        user: owner,
        org,
        role: "PUBLISH",
        application: draft,
      },
      async (page) => {
        page.on("dialog", (dialog) => dialog.accept());
        await page.setViewportSize({
          width: Number(process.env.HIRING_WIDTH || 1280),
          height: 900,
        });
        await page
          .getByRole("button", { name: "+ Create opportunity" })
          .click();
        const editor = page.getByRole("dialog");
        await editor.getByRole("radio", { name: /Challenge/ }).click();
        await editor.getByRole("button", { name: "Continue" }).click();
        await editor.getByText("Challenge draft recovered").waitFor();
        assert.equal(
          await editor
            .getByLabel("Challenge Title", { exact: true })
            .inputValue(),
          "Competition recovery",
        );
        await editor.getByRole("button", { name: "Save draft" }).click();
        const listing = page.getByRole("article", {
          name: "Competition recovery",
          exact: true,
        });
        await listing
          .getByRole("button", { name: "Publish", exact: true })
          .click();
        await listing
          .getByRole("button", { name: "Pause", exact: true })
          .click();
        await listing
          .getByRole("button", { name: "Resume", exact: true })
          .click();
        await listing
          .getByRole("button", { name: "Pause", exact: true })
          .waitFor();
        const click = (name) =>
          listing.getByRole("button", { name, exact: true }).click();
        const manage = () => click("Manage competition");
        await manage();
        await listing
          .getByRole("textbox", { name: "BrightWay username" })
          .fill(outsider.username);
        await click("Assign or replace role");
        await manage();
        await listing
          .getByText(outsider.username, { exact: false })
          .first()
          .waitFor();
        await click("Revoke");
        await manage();
        await click("Close registration");
        await manage();
        await click("Reopen registration");
        await manage();
        await listing.getByText("Configuration and history").click();
        const revisions = listing.getByRole("combobox", { name: "Revision" });
        assert.match(await revisions.innerText(), /REVOKE/);
        assert.match(await revisions.innerText(), /OPEN_REGISTRATION/);
        await revisions.focus();
        assert.ok(
          await revisions.evaluate((el) => el === document.activeElement),
        );
        assert.ok(
          await listing.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
          "Competition must fit the card",
        );
      },
    );
    const published = await db.opportunity.findFirstOrThrow({
      where: {
        title: "Competition recovery",
        organizationId: id,
        status: "PUBLISHED",
      },
    });
    assert.equal(published.prizes.length, 2);
    assert.equal(published.sponsorLogoIds.length, 1);
    assert.equal(published.details.competition.rounds.length, 2);
    assert.equal(published.postRequirements[0].type, "CAPTION");
    assert.equal(
      await db.opportunityCollaborator.count({
        where: { opportunityId: published.id, organizationId: foreign.id },
      }),
      1,
    );
    if (process.env.COMPETITION_SHELL === "1")
      await visit(
        {
          db,
          now,
          service,
          user: applicant,
          org,
          role: "SHELL",
          application: published,
        },
        async (page) => {
          await page.setViewportSize({ width: 1280, height: 900 });
          const rail = page.locator(".bw-explore-open-opportunities");
          await rail
            .getByText("Competition recovery", { exact: true })
            .first()
            .waitFor({ timeout: 25000 });
          await rail.getByText(/Browse all opportunities/).click();
          await page.waitForURL("**/opportunities");
          await page
            .getByText("Competition recovery", { exact: true })
            .first()
            .click();
          await page.waitForURL("**/opportunities/" + published.id);
          await page.getByText("Open to all disciplines").waitFor();
          console.log("REAL SHELL NAVIGATION OK");
        },
      );
    for (const role of ["COMPACT", "DISCOVER", "JOB_DETAIL"])
      await visit(
        {
          db,
          now,
          service,
          user: applicant,
          org,
          role,
          application: published,
        },
        async (page) => {
          await page.setViewportSize({
            width: Number(process.env.HIRING_WIDTH || 1280),
            height: 900,
          });
          await page
            .getByText("Competition recovery", { exact: true })
            .first()
            .waitFor();
          if (role === "JOB_DETAIL") {
            await page.getByText("Open to all disciplines").waitFor();
            await checkAccessibility(
              page,
              page
                .getByRole("heading", { name: "Competition guide" })
                .first()
                .locator(".."),
            );
          }
        },
      );
    await visit(
      {
        db,
        now,
        service,
        user: owner,
        org,
        role: "PUBLISH",
        application: published,
      },
      async (page) => {
        page.on("dialog", (dialog) => dialog.accept());
        await page.setViewportSize({
          width: Number(process.env.HIRING_WIDTH || 1280),
          height: 900,
        });
        const card = page.getByRole("article", {
          name: published.title,
          exact: true,
        });
        for (const name of ["Close submissions", "Archive"]) {
          await card.getByLabel("More actions for " + published.title).click();
          await card.getByRole("button", { name, exact: true }).click();
          await card
            .getByText(name === "Archive" ? "Archived" : "Submission closed", {
              exact: false,
            })
            .first()
            .waitFor();
        }
      },
    );
    await db.competitionBuffer.deleteMany({ where: key });
  }
  await status(12, "CLOSED");
  await status(13, "REMOVED");
  const report = await cmd(owner);
  assert.equal(report.phase, "Archived");
  const older = (actor, cursor) =>
    service.competition(actor, id, draft.id, undefined, cursor);
  assert.equal(report.history.length, 10);
  await assert.rejects(older(outsider.actor, "5"), { status: 403 });
  await assert.rejects(older(a, "-1"), { status: 400 });
  const prior = await older(a, String(report.nextBefore));
  assert.equal(prior.nextBefore, null);
  assert.deepEqual(
    [...report.history, ...prior.history].map((h) => h.version),
    Array.from({ length: 14 }, (_, i) => 14 - i),
  );
  assert.equal(
    prior.history.at(-1).snapshot.details.competition.rules,
    competition.rules,
  );
  await assert.rejects(
    db.competitionEvent.updateMany({
      where: { opportunityId: draft.id },
      data: { action: "ALTER" },
    }),
  );
  const secured = await service.create(outsider.actor, id, {
    ...listing("CHALLENGE"),
    details: {
      competition: {
        ...competition,
        limit: 1,
        finalists: 1,
        winners: 1,
        approval: true,
        access: "Invitation only",
      },
    },
  });
  const publish = (actor, expectedVersion) =>
    service.setStatus(actor, id, secured.id, {
      expectedVersion,
      status: "PUBLISHED",
    });
  await assert.rejects(publish(a, 1), { status: 403 });
  await service.competition(outsider.actor, id, secured.id, {
    action: "REQUEST",
    expectedVersion: 1,
  });
  await assert.rejects(publish(outsider.actor, 2), { status: 403 });
  for (const [actor, allowed] of [
    [a, true],
    [outsider.actor, false],
  ]) {
    const item = (await service.list(actor, id, {})).items.find(
      (item) => item.id === secured.id,
    );
    assert.equal(item.canApproveCompetition, allowed);
  }
  const approved = await publish(a, 2);
  await assert.rejects(
    service.saveApplication(
      applicant.actor,
      approved.id,
      payload(approved, {}, 0, "SAVE"),
    ),
    { status: 403 },
  );
  for (const [i, user] of [applicant, otherOwner].entries())
    await service.competition(a, id, secured.id, {
      expectedVersion: 3 + i,
      action: "ASSIGN",
      role: "INVITEE",
      username: user.username,
    });
  const attempts = await Promise.allSettled(
    [applicant, otherOwner].map((user) =>
      service.saveApplication(
        user.actor,
        approved.id,
        payload({ ...approved, version: 5 }, {}, 0, "SAVE"),
      ),
    ),
  );
  assert.equal(attempts.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(
    attempts.find((x) => x.status === "rejected").reason.status,
    409,
  );
  await service.setStatus(a, id, secured.id, {
    expectedVersion: 5,
    status: "CANCELLED",
  });
  await service.competition(a, id, secured.id, {
    expectedVersion: 6,
    action: "REVOKE",
    username: outsider.username,
  });
  await assert.rejects(service.competition(outsider.actor, id, secured.id), {
    status: 403,
  });
  assert.ok(
    !(await service.list(outsider.actor, id, {})).items.some(
      (row) => row.id === secured.id,
    ),
  );
  const timings = [];
  for (let i = 0; i < 10; i++) {
    const start = performance.now();
    await cmd(owner);
    timings.push(performance.now() - start);
  }
  console.log(
    "Competition workspace 14 revisions median ms",
    timings.sort((a, b) => a - b)[5],
  );
  console.log(
    "Competition history, recovery, authorization, scheduling, reminders and concurrent decisions verified",
  );
}

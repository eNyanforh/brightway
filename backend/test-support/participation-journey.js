import assert from "node:assert/strict";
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
  evidence,
  reviewer,
  now,
}) {
  const competition = {
    participation: true,
    revisions: true,
    mode: "Both",
    zone: "Africa/Monrovia",
    rules: "Use original work",
    limit: 2,
    minTeam: 2,
    maxTeam: 3,
    registerBy: "2030-01-31T12:00",
    rounds: ["Prototype", "Final"].map((name, i) => ({
      name,
      description: name,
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
  const row = await service.setStatus(owner.actor, org.id, draft.id, {
    expectedVersion: 2,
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
    consent: true,
    declaration: {
      statement: "Eligible",
      answers: {},
      contribution: "Research",
    },
  };
  await assert.rejects(service.saveApplication(lead.actor, id, payload(row)), {
    status: 409,
  });
  let e = await run(lead, null, "CREATE", { team: "Coastal innovators" });
  await assert.rejects(run(lead, null, "CREATE"), { status: 409 });
  e = await run(lead, e, "INVITE", { username: member.username });
  assert.equal((await read(member)).items[0].invited, true);
  e = await run(member, e, "ACCEPT", { consent: true });
  await assert.rejects(run(member, null, "CREATE"), { status: 409 });
  e = await run(lead, e, "INVITE", { username: third.username });
  e = await run(third, e, "DECLINE");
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
  const asset = (await read(lead)).items[0].files[0];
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
  e = await run(lead, e, "DECLARE", declare);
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
  e = await staff(e, "ASSIGN", { username: reviewer.username });
  assert.equal(
    (await service.participation(reviewer.actor, id, org.id)).items.length,
    1,
  );
  assert.deepEqual(
    (await documents.readEntryFile(reviewer.actor, id, org.id, asset.id)).bytes,
    evidence,
  );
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
  const writes = await Promise.allSettled(
    [lead, member].map((u) => run(u, e, "SAVE", { project })),
  );
  assert.equal(writes.filter((r) => r.status === "fulfilled").length, 1);
  e = writes.find((r) => r.status === "fulfilled").value;
  await assert.rejects(run(member, e, "SUBMIT", { project, consent: true }), {
    status: 409,
  });
  e = await run(lead, e, "SUBMIT", { project, consent: true });
  e = await run(lead, e, "REVISE");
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
  await run([solo, other][winner], claims[winner], "WITHDRAW");
  const promoted = await staff(claims[1 - winner], "PROMOTE");
  assert.equal(promoted.state, "DRAFT");
  assert.equal(
    (await service.participation(owner.actor, id, org.id)).totals.held,
    2,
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
}

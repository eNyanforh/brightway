import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { processHiring } from "../src/modules/opportunities/hiring.js";
import { terms } from "../../shared/hiring.mjs";

export async function journey({ db, person, listing, owner, org, service, payload, move, advance, now, visit }) {
  const staff = [];
  for (const role of ["INTERVIEWER", "OFFER_APPROVER"]) {
    const user = await person("staff", true);
    const membership = await db.organizationMembership.create({
      data: {
        organizationId: org.id,
        accountId: user.id,
        role: "STAFF",
        permissions: ["organization.applications.review"],
      },
    });
    staff.push({ ...user, assignment: { membershipId: membership.id, role } });
  }
  const [panel, approver] = staff;
  const body = listing("JOB", []);
  body.details.vacancies = 2;
  body.title = "Field supervision specialist";
  const draft = await service.create(owner.actor, org.id, body);
  const job = await service.setStatus(owner.actor, org.id, draft.id, {
    expectedVersion: draft.version,
    status: "PUBLISHED",
  });
  await service.saveJobTeam(owner.actor, org.id, job.id, {
    expectedVersion: 0,
    assignments: staff.map((s) => s.assignment),
  });
  const apps = [];
  async function workspace(user, app, work) {
    await visit({ db, now, service, org, user, application: app, role: "HIRING" }, async (page) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.getByRole("button", { name: "Interviews and employment offers" }).click();
      const view = page.locator(".bw-hiring").filter({ hasText: "Refresh hiring workspace" }).first();
      await view
        .getByRole("button", { name: /talent0.*Field supervision/i })
        .first()
        .click();
      await work(view, page);
    });
  }
  for (let i = 0; i < 4; i++) {
    const user = await person("talent" + i, true);
    assert.ok(
      (await service.browse(user.actor, { q: "Field supervision", type: "JOB" })).items.some(
        (j) => j.id === job.id,
      ),
    );
    let app = await service.saveApplication(user.actor, job.id, payload(job));
    for (const stage of ["UNDER_REVIEW", "SCREENING", "SHORTLISTED"]) app = await move(owner, app, stage);
    apps.push({ user, id: app.id, version: app.version });
  }
  const [a, b, c, d] = apps;
  const invoke = (item, action, params = {}, actor = owner, key = randomUUID()) =>
    service.hiringAction(actor.actor, actor === item.user ? null : org.id, item.id, {
      expectedVersion: item.version,
      action,
      params,
      key,
      message: "Documented decision",
    });
  async function act(item, ...args) {
    const result = await invoke(item, ...args);
    item.version = result.version;
    return result;
  }
  async function race(item, action, params, actor) {
    const result = await Promise.allSettled([
      invoke(item, action, params, actor),
      invoke(item, action, params, actor),
    ]);
    assert.equal(result.filter((r) => r.status === "fulfilled").length, 1, JSON.stringify(result));
    item.version = result.find((r) => r.status === "fulfilled").value.version;
    assert.equal(result.find((r) => r.status === "rejected").reason.status, 409);
  }
  const round = {
    local: "2030-01-18T10:00",
    zone: "Africa/Monrovia",
    minutes: 30,
    mode: "Phone",
    location: "Office",
    instructions: "Bring CV",
    reminder: 30,
    panel: [panel.id],
    rubric: [
      { label: "Technical", weight: 60 },
      { label: "Communication", weight: 40 },
    ],
  };
  await race(a, "SCHEDULE", round);
  await assert.rejects(invoke(b, "SCHEDULE", round), { status: 409 });
  if (visit)
    await visit({ db, now, service, org, user: a.user, application: a }, async (page) => {
      await page.getByText("Interviews and employment offers", { exact: true }).click();
      await page.getByText("Bring CV", { exact: true }).waitFor();
      await page.getByRole("button", { name: "Confirm interview", exact: true }).click();
      await page.getByRole("button", { name: "Confirm action" }).click();
      await page.getByText("Confirmed", { exact: true }).waitFor();
    });
  if (visit) a.version = (await service.application(a.user.actor, a.id)).version;
  else await act(a, "CONFIRM", {}, a.user);
  await act(a, "REQUEST", {}, a.user);
  await act(a, "SCHEDULE", { ...round, local: "2030-01-18T11:00" });
  await act(a, "CONFIRM", {}, a.user);
  advance("2030-01-18T10:40:00Z");
  await processHiring(db, now());
  await processHiring(db, now());
  advance("2030-01-18T12:00:00Z");
  await act(a, "COMPLETE");
  const evaluation = { marks: [90, 80], recommendation: "Proceed", comments: "Private assessment" };
  if (visit) {
    await workspace(panel, a, async (view) => {
      await view.getByText("Save assessment", { exact: true }).click();
      await view.getByLabel(/Technical/).fill("90");
      await view.getByLabel(/Communication/).fill("80");
      await view.getByLabel("Private panel comments").fill("Private assessment");
      await view.getByRole("button", { name: "Confirm action" }).click();
      await view.getByText(/86.*Private assessment/).waitFor();
    });
    a.version = (await service.application(a.user.actor, a.id)).version;
  } else await act(a, "SAVE", evaluation, panel);
  await assert.rejects(invoke(a, "SELECT"), { status: 403 });
  await race(a, "SUBMIT", evaluation, panel);
  assert.equal((await service.hiringList(owner.actor, org.id)).find((row) => row.id === a.id).average, 86);
  assert.ok(!JSON.stringify(await service.hiringList(a.user.actor, null, a.id)).includes("Private assessment"));
  await act(a, "REOPEN", { panelist: panel.id });
  await act(a, "SUBMIT", evaluation, panel);
  await act(c, "RESERVE");
  const fields = {
    ...Object.fromEntries(Object.keys(terms).map((k) => [k, "Standard provision"])),
    start: "2030-02-15",
    salary: "500",
    currency: "USD",
    expires: "2030-01-24T12:00:00.000Z",
  };
  async function issue(item, selection = "SELECT", expires = fields.expires) {
    await act(item, selection);
    if (item === a) {
      await act(item, "DRAFT", { fields: { department: "Research" }, independent: true });
      await assert.rejects(invoke(item, "SEND"), { status: 400 });
    }
    await act(item, "DRAFT", {
      template: item === a ? "Team terms" : "",
      independent: true,
      fields: { ...fields, expires },
    });
    await act(item, "SEND");
    await assert.rejects(invoke(item, "APPROVE"), { status: 403 });
    await race(item, "APPROVE", {}, approver);
    const key = randomUUID();
    await act(item, "ISSUE", {}, owner, key);
    assert.equal(
      (await service.hiringFile(item.user.actor, null, item.id, key)).subarray(0, 4).toString(),
      "%PDF",
    );
    await assert.rejects(service.hiringFile(panel.actor, org.id, item.id, key), { status: 403 });
    assert.equal((await invoke(item, "ISSUE", {}, owner, key)).version, item.version);
  }
  await issue(a);
  assert.equal((await service.hiringList(owner.actor, org.id))[0].templates[0].fields.salary, undefined);
  await issue(b);
  await assert.rejects(invoke(c, "PROMOTE"), { status: 409 });
  if (visit)
    await visit({ db, now, service, org, user: a.user, application: a }, async (page) => {
      await page.getByText("Interviews and employment offers", { exact: true }).click();
      const download = page.waitForEvent("download");
      await page.getByText("Download PDF offer").click();
      assert.equal(await (await download).failure(), null);
      assert.equal(await page.getByText("Private assessment").count(), 0);
    });
  await race(a, "ACCEPT", {}, a.user);
  const accepted = await db.hiringRecord.findFirstOrThrow({ where: { applicationId: a.id, action: "ACCEPT" } });
  assert.equal(accepted.payload.offer.fields.salary, "500");
  await assert.rejects(db.hiringRecord.update({ where: { id: accepted.id }, data: { payload: {} } }));
  await act(b, "REFUSE", {}, b.user);
  await issue(d, "SELECT", "2030-01-19T01:00:00.000Z");
  advance("2030-01-19T02:00:00Z");
  await assert.rejects(invoke(d, "ACCEPT", {}, d.user), { status: 409 });
  await processHiring(db, now());
  await issue(c, "PROMOTE");
  await act(c, "ACCEPT", {}, c.user);
  for (const item of [a, c]) await race(item, "HIRE", { start: fields.start }, owner);
  if (visit)
    await workspace(owner, a, async (view, page) => {
      await view.getByText(/Recruitment report/).click();
      await view.getByText("Confirmed hires").waitFor();
      const download = page.waitForEvent("download");
      await view.getByText("Export aggregate CSV").click();
      assert.equal(await (await download).failure(), null);
    });
  await act(a, "CLOSE");
  assert.equal((await service.recruitmentBoard(owner.actor, org.id, job.id)).used, 2);
  assert.equal((await db.opportunity.findUnique({ where: { id: job.id } })).status, "CLOSED");
  assert.equal(
    await db.hiringRecord.count({ where: { action: "HIRE", applicationId: { in: apps.map((a) => a.id) } } }),
    2,
  );
}

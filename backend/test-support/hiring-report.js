import assert from "node:assert/strict";

// A separate submission day isolates this cohort from the earlier hiring journey.
// Expected figures come from the decisions below, independently of the report SQL.
export async function verifyHiringReport({ service, owner, org, manager, panel, listing, person,
  payload, move, advance, round, invoke, workspace, application }) {
  advance("2030-01-20T00:00:00Z");
  async function publish(title, vacancies, assignments) {
    const body = listing("JOB");
    body.title = title;
    body.details.vacancies = vacancies;
    const draft = await service.create(owner.actor, org.id, body);
    const job = await service.setStatus(owner.actor, org.id, draft.id, {
      expectedVersion: draft.version, status: "PUBLISHED",
    });
    await service.saveJobTeam(owner.actor, org.id, job.id, { expectedVersion: 0, assignments });
    return job;
  }
  const first = await publish("County research coordinator", 2, [manager.assignment, panel.assignment]);
  const second = await publish("Community survey assistant", 3, [panel.assignment]);
  async function apply(job, name) {
    const user = await person(name, true);
    const app = await service.saveApplication(user.actor, job.id, payload(job));
    return { ...app, user };
  }
  const present = await apply(first, "present");
  const absent = await apply(second, "absent");
  await move(owner, await apply(second, "early"), "REJECTED");
  async function schedule(item, local) {
    let app = item;
    for (const stage of ["UNDER_REVIEW", "SCREENING", "SHORTLISTED"])
      app = await move(owner, app, stage);
    item.version = (await invoke(app, "SCHEDULE", { ...round, local })).version;
    item.version = (await invoke(item, "CONFIRM", {}, item.user)).version;
  }
  advance("2030-01-20T12:00:00Z");
  await schedule(present, "2030-01-22T10:00");
  advance("2030-01-21T12:00:00Z");
  await schedule(absent, "2030-01-22T11:00");
  advance("2030-01-22T12:00:00Z");
  await invoke(present, "COMPLETE");
  await invoke(absent, "ABSENT");

  const date = "2030-01-20";
  const report = async (user, filters = {}) => (await service.hiringList(user.actor, org.id, null,
    { start: date, end: date, ...filters })).summary;
  const combined = await report(owner);
  const expected = {
    Applications: 3, "Screening completed": 2, "Shortlist rate": "66.67%",
    "Stage · Shortlisted": 1, "Stage · Rejected": 1, "Stage · Interview completed": 1,
    "Average days to shortlist": 1, "Interview appointments": 2, Attended: 1,
    "No-shows": 1, "Attendance rate": "50%", "Assessment completion": "0%",
    "Interview to offer": "0%", "Offers issued": 0, "Acceptance rate": "—",
    "Decline rate": "—", "Confirmed hires": 0, "Average days to hire": "—",
    "Unallocated places": 5, "Recruitment completion": "0%",
  };
  for (const [key, value] of Object.entries(expected)) assert.equal(combined[key], value, key);
  if (workspace) await workspace(owner, application, async (view, page) => {
    // Applying a new cohort must not collapse a report already being read.
    await view.getByText(/Recruitment report/).click();
    await view.getByLabel("Submitted from").fill(date);
    await view.getByLabel("Through", { exact: true }).fill(date);
    await view.getByRole("button", { name: "Apply dates" }).click();
    await view.locator("dl > div").filter({ has: page.getByText("Applications", { exact: true }) })
      .getByText("3", { exact: true }).waitFor();
    const download = page.waitForEvent("download");
    await view.getByRole("button", { name: "Export aggregate CSV" }).click();
    const csv = await (await import("node:fs/promises")).readFile(await (await download).path(), "utf8");
    const lines = csv.trimEnd().split(/\r?\n/);
    for (const [label, value] of Object.entries(expected))
      assert.ok(lines.includes(JSON.stringify(label) + "," + value), label);
    assert.equal(lines.length, Object.keys(combined).length);
    assert.doesNotMatch(csv, /Synthetic|Private assessment|@example/);
  });
  assert.deepEqual(await report(owner, { tab: "Hires", page: 2 }), combined);
  const scoped = await report(owner, { job: first.id });
  assert.equal(scoped.Applications, 1);
  assert.equal(scoped["Average days to shortlist"], 0.5);
  assert.equal(scoped["Attendance rate"], "100%");
  assert.equal(scoped["Unallocated places"], 2);
  assert.deepEqual(await report(manager), scoped);
  assert.equal(await report(manager, { job: second.id }), null);
  assert.equal(await report(panel), null);
  const empty = await report(owner, { start: "2030-01-22", end: "2030-01-22" });
  assert.equal(empty.Applications, 0);
  for (const key of ["Attendance rate", "Average days to shortlist", "Recruitment completion"])
    assert.equal(empty[key], "—", key);
  console.log("Verified multi-vacancy hiring reports, zero denominators and role filters");
}

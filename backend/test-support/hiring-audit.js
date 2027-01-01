import assert from "node:assert/strict";
import { actions } from "../../shared/hiring.mjs";

// Only hiring commands change the applications between the captured screening
// versions and this checkpoint. Timestamps may tie, so order by committed version.
export async function verifyHiringAudit({ db, org, job, apps, service, owner, manager, recruiter, panel, now, visit }) {
  const rows = await db.opportunityApplication.findMany({
    where: { opportunityId: job.id },
    select: {
      id: true, jobStage: true, version: true,
      hiringRecords: {
        orderBy: { version: "asc" },
        select: { id: true, actor: true, action: true, version: true, createdAt: true, payload: true },
      },
    },
  });
  assert.deepEqual(rows.map(row => row.id).sort(), apps.map(app => app.id).sort());
  const logs = await db.organizationStaffAudit.findMany({
    where: { entityId: { in: apps.map(app => app.id) }, action: { startsWith: "HIRING_" } },
    select: { entityId: true, organizationId: true, actorId: true, action: true, data: true },
  });
  const byKey = new Map(logs.map(log => [log.data.key, log]));
  assert.equal(byKey.size, logs.length, "duplicate hiring audit key");
  const histories = async user => (await service.hiringList(user.actor, org.id, null, { job: job.id })).items;
  const admin = await histories(owner);
  const managed = await histories(manager);
  const expirations = [];
  for (const { id, version, jobStage, hiringRecords } of rows) {
    const app = apps.find(item => item.id === id);
    const history = admin.find(item => item.id === id).history;
    assert.deepEqual(managed.find(item => item.id === id).history, history);
    assert.equal(history.length, hiringRecords.length);
    assert.equal(version, app.screenedVersion + hiringRecords.length);
    if (history.length) assert.equal(history.at(-1).stage, jobStage);
    for (const [index, record] of hiringRecords.entries()) {
      const event = history[index];
      assert.equal(record.version, app.screenedVersion + index + 1);
      assert.equal(event.action, record.action);
      assert.equal(event.when, record.createdAt.toISOString());
      if (record.action === "EXPIRE") {
        assert.equal(record.actor, "system");
        assert.equal(event.stage, "OFFER_DECLINED");
        assert.ok(!byKey.has(record.id));
        expirations.push(id);
        continue;
      }
      assert.equal(event.reason, ["SAVE", "SUBMIT"].includes(record.action) ? "" : record.payload.reason);
      assert.deepEqual(byKey.get(record.id), {
        entityId: id, organizationId: org.id, actorId: record.actor,
        action: "HIRING_" + record.action, data: { key: record.id, stage: event.stage },
      });
      byKey.delete(record.id);
    }
    const [candidate] = await service.hiringList(app.user.actor, null, id);
    assert.ok(!("history" in candidate));
  }
  assert.equal(byKey.size, 0, "unmatched hiring audit entries");
  assert.deepEqual(expirations, [apps[3].id]);
  for (const user of [recruiter, panel]) {
    const visible = await histories(user);
    assert.ok(visible.length);
    for (const item of visible) assert.ok(!("history" in item));
  }

  // Exercise the manager-only decision history in the signed-in application shell.
  if (visit) {
    for (const app of [apps[0], apps[3]]) {
      const destination = "/organization-workspace/" + org.id + "/applications?hiring=" + app.id;
      const history = admin.find(item => item.id === app.id).history;
      await visit({ db, now, service, org, user: owner, application: app, role: "SHELL",
        destination, width: Number(process.env.HIRING_WIDTH || 390) }, async page => {
        const disclosure = page.locator(".bw-hiring details").filter({
          has: page.getByText("Decision history", { exact: true }),
        });
        await disclosure.locator("summary").click();
        const entries = disclosure.locator("p");
        await entries.first().waitFor();
        const actual = await entries.allTextContents();
        const dates = await page.evaluate(times => times.map(t => new Date(t).toLocaleString()),
          history.map(event => event.when));
        assert.deepEqual(actual.map(text => text.trim()), history.map((event, i) =>
          [dates[i], actions[event.action], event.reason || ""].join(" · ").trim()));
      });
    }
  }
  console.log("Jobs audit reconciled", logs.length, "human commands, one system expiry, shell", Boolean(visit));
}

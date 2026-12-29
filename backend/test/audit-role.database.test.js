import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

test("isolated runtime audit preflight requires note cleanup and rejects destructive grants", {
  skip: !process.env.TEST_DATABASE_URL && "Requires a migrated isolated TEST_DATABASE_URL"
}, async t => {
  const { Client } = await import("pg");
  const url = new URL(process.env.TEST_DATABASE_URL);
  const sql = await readFile(new URL("../../deploy/staging/check-audit-role.sql", import.meta.url), "utf8");
  const db = new Client({ connectionString: url.href });
  await db.connect();
  try {
    const guards = await db.query("SELECT count(*)::int AS n FROM pg_trigger WHERE tgname = 'audit_update_guard' AND tgenabled = 'O'");
    assert.equal(guards.rows[0].n, 13);
    if (process.env.GITHUB_ACTIONS !== "true" || url.hostname !== "127.0.0.1" ||
        !["/brightway_ci_test", "/brightway_recovery_test"].includes(url.pathname))
      return t.skip("Role exercise is limited to disposable CI containers");
    const role = "audit_fixture_" + randomUUID().replaceAll("-", "");
    await db.query("BEGIN");
    await db.query("CREATE ROLE " + role + " NOLOGIN");
    await db.query("GRANT USAGE ON SCHEMA public TO " + role);
    await db.query("GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA public TO " + role);
    async function blocked(pattern) {
      await db.query("SAVEPOINT check_rights");
      await db.query("SET LOCAL ROLE " + role);
      await assert.rejects(db.query(sql), pattern);
      await db.query("ROLLBACK TO SAVEPOINT check_rights");
    }
    await blocked(/cleanup permission missing/);
    await db.query('GRANT UPDATE (note) ON "ManualIdentityAudit" TO ' + role);
    await blocked(/Notification state permission missing/);
    await db.query('GRANT UPDATE ("readAt", "dismissedAt") ON "OpportunityApplicationEvent", "AdmissionApplicationEvent" TO ' + role);
    await db.query("SET LOCAL ROLE " + role);
    await db.query(sql);
    await db.query("RESET ROLE");
    for (const [table, privilege] of [
      ["BillingLedgerEntry", "DELETE"], ["BillingAdjustment", "UPDATE"],
      ["CampusPaymentAllocation", "TRUNCATE"], ["BillingSemester", "TRIGGER"],
      ["NetworkEvent", "DELETE"], ["NetworkFollowEvent", "UPDATE (action)"],
      ["CompetitionEvent", "UPDATE (snapshot)"], ["ChallengeChange", "DELETE"],
      ["OpportunityApplicationEvent", "UPDATE (feedback)"], ["AdmissionApplicationEvent", 'UPDATE ("actorId")'],
    ]) {
      await db.query(`GRANT ${privilege} ON "${table}" TO ${role}`);
      await blocked(new RegExp("Unexpected runtime privileges for " + table));
      await db.query(`REVOKE ${privilege} ON "${table}" FROM ${role}`);
    }
    // Transaction-local fault in the disposable database. Rollback restores the guard.
    await db.query("SAVEPOINT missing_guard");
    await db.query('ALTER TABLE "ManagementAction" DISABLE TRIGGER audit_update_guard');
    await blocked(/Missing immutable history trigger for ManagementAction/);
    await db.query("ROLLBACK TO SAVEPOINT missing_guard");
    for (const privilege of ["DELETE", "TRUNCATE", "UPDATE (reason)"]) {
      await db.query('GRANT ' + privilege + ' ON "ManagementAction" TO ' + role);
      await blocked(/Unexpected runtime privileges for ManagementAction/);
      await db.query('REVOKE ' + privilege + ' ON "ManagementAction" FROM ' + role);
    }
  } finally {
    try { await db.query("ROLLBACK"); } finally { await db.end(); }
  }
});

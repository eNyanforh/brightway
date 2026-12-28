import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { createCampusService } from "../../previous/backend/src/modules/campus/campus.service.js";

assert.equal(process.env.GITHUB_ACTIONS, "true");
const target = new URL(process.env.TEST_DATABASE_URL);
assert.equal(target.hostname, "127.0.0.1");
assert.equal(target.pathname, "/brightway_campus_browser_test");
target.pathname = "/brightway_campus_snapshot_test";
target.search = "";
const db = new PrismaClient({ adapter: new PrismaPg({
  connectionString: target.href, options: "-c default_transaction_read_only=on",
}) });
async function actor(accountId) {
  const session = await db.session.findFirstOrThrow({ where: { accountId } });
  return { accountId, sessionId: session.id };
}
try {
  const service = createCampusService({ prisma: db, now: () => new Date() });
  const payments = await db.institutionalEntry.findMany({ where: { action: "PAYMENT" } });
  assert.ok(payments.length);
  for (const payment of payments) {
    const statement = await service.personalFinance(await actor(payment.learnerId), payment.campusId, { engine: payment.engine });
    const invoice = statement.invoices.find(i => i.id === payment.parentId);
    assert.equal(invoice.outstanding, "120005");
    const receipt = invoice.entries.find(e => e.id === payment.id);
    assert.equal(receipt.cents, "20004");
    assert.ok(receipt.reversedAt);
  }
  const grants = await db.institutionalEntry.findMany({ where: { action: "GRANT", children: { some: { action: "REVOKE" } } } });
  assert.ok(grants.length);
  for (const grant of grants) {
    const sponsor = await actor(grant.sponsorId);
    await assert.rejects(service.personalFinance(sponsor, grant.campusId, {
      engine: grant.engine, linkId: grant.details.linkId,
    }), { status: 403 });
  }
  console.log("Previous service read reversed receipts and denied withdrawn grants", payments.length, grants.length);
} finally {
  await db.$disconnect();
}

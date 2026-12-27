import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cpus, totalmem } from "node:os";

// Opt-in probe at the end of the disposable test. No wall-time pass threshold.
export async function measureReports({ db, service, org, owner, accounts, job, scholarship, now, queries, notifications }) {
  const users = Array.from({ length: 1000 }, () => {
    const id = randomUUID();
    return { id, personId: randomUUID(), email: id + "@example.invalid",
      username: "bench_" + id.replaceAll("-", "").slice(0, 20), passwordHash: "synthetic" };
  });
  const jobs = () => service.hiringList(owner.actor, org.id, null, { job: job.id });
  const awards = async () => (await service.scholarshipDashboard(owner.actor, org.id, {}))
    .items.find(s => s.id === scholarship.id);
  const baseline = (await jobs()).summary.Applications;
  const prior = (await awards()).counts.SUBMITTED || 0;
  accounts.push(...users);
  await db.$transaction(async tx => {
    await tx.person.createMany({ data: users.map(u => ({ id: u.personId, firstName: "Test", lastName: "Applicant" })) });
    await tx.account.createMany({ data: users });
    for (const opportunity of [job, scholarship]) {
      await tx.opportunityApplication.createMany({ data: users.map(u => ({
        opportunityId: opportunity.id, applicantId: u.id, status: "SUBMITTED", submittedAt: now(),
        jobStage: opportunity.id === job.id ? "RECEIVED" : null, answers: {},
        profileSnapshot: { name: "Synthetic applicant" }, opportunitySnapshot: { title: opportunity.title, type: opportunity.type },
      })) });
    }
    await tx.platformNotification.createMany({ data: users.map(u => ({
      recipientId: owner.id, eventKey: "bench:" + u.id, kind: "JOB_REVIEW",
      title: "Synthetic review", href: "/organization-workspace/" + org.id + "/applications",
    })) });
  }, { timeout: 30000 });
  assert.equal((await jobs()).summary.Applications, baseline + users.length);
  assert.equal((await awards()).counts.SUBMITTED, prior + users.length);
  console.log("REPORT HOST", process.version, cpus().length, totalmem(), baseline, prior);
  for (const [name, read] of [["jobs", jobs], ["scholarship", awards], ["inbox", () => notifications.list(owner.actor)]]) {
    for (const concurrency of [1, 4]) {
      const samples = [], before = queries();
      async function reader() {
        for (let i = 0; i < 100 / concurrency; i++) {
          const start = performance.now();
          await read();
          samples.push(performance.now() - start);
        }
      }
      await Promise.all(Array.from({ length: concurrency }, reader));
      samples.sort((a,b) => a-b);
      console.log("REPORT STATS", name, concurrency, samples.length, queries() - before,
        ...[49,94,98].map(i => samples[i].toFixed(2)));
    }
  }
}

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { processHiring } from "../src/modules/opportunities/hiring.js";
import { terms, actions } from "../../shared/hiring.mjs";

export async function journey({
  db,
  person,
  listing,
  owner,
  org,
  foreign,
  service,
  payload,
  move,
  advance,
  now,
  visit,
}) {
  const staff = [];
  for (const role of [
    "INTERVIEWER",
    "OFFER_APPROVER",
    "INTERVIEWER",
    "SCREENING_REVIEWER",
    "SCREENING_REVIEWER",
    "RECRUITER",
    "HIRING_MANAGER",
    "INTERVIEWER",
  ]) {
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
  const [panel, approver, second, screening, otherScreening, recruiter, manager, outgoing] = staff;
  const body = listing("JOB", []);
  body.details.vacancies = 2;
  body.title = "Field supervision specialist";
  const draft = await service.create(owner.actor, org.id, body);
  const job = await service.setStatus(owner.actor, org.id, draft.id, {
    expectedVersion: draft.version,
    status: "PUBLISHED",
  });
  if (visit && process.env.HIRING_LIVE === "1") {
    await visit({ db, now, service, org, user: owner, role: "HIRING", application: job }, async page => {
      page.on("dialog", dialog => dialog.accept());
      await page.getByRole("button", { name: "Job recruitment", exact: true }).click();
      await page.getByRole("button", { name: /Field supervision specialist/ }).click();
      await page.getByText("Recruitment team and capacity").click();
      for (const member of staff)
        await page.locator('select[name="' + member.assignment.membershipId + '"]').selectOption(member.assignment.role);
      await page.getByRole("button", { name: "Save recruitment team" }).click();
      await page.getByText("Recruitment team saved.").waitFor();
    });
    const board = await service.recruitmentBoard(owner.actor, org.id, job.id);
    for (const { assignment } of staff)
      assert.equal(board.team.find(m => m.id === assignment.membershipId)?.role, assignment.role);
  } else await service.saveJobTeam(owner.actor, org.id, job.id, {
    expectedVersion: 0,
    assignments: staff.map((s) => s.assignment),
  });
  const apps = [];
  const signedIn = new Set();
  function firstStaffLogin(user) {
    if (!user.assignment || signedIn.has(user.id)) return false;
    signedIn.add(user.id);
    console.log("Testing password and MFA", user.assignment.role);
    return true;
  }
  async function workspace(user, app, work) {
    await visit({ db, now, service, org, user, application: app, role: "HIRING", signIn: firstStaffLogin(user) }, async (page) => {
      await page.setViewportSize({ width: Number(process.env.HIRING_WIDTH || 1280), height: 900 });
      await page.getByRole("button", { name: "Interviews and employment offers" }).click();
      const view = page.locator(".bw-hiring").filter({ hasText: "Refresh hiring workspace" }).first();
      await view
        .getByRole("button", { name: /talent0.*Field supervision/i })
        .first()
        .click();
      await work(view, page);
    });
  }
  const browser = visit && process.env.HIRING_LIVE === "1";
  for (let i = 0; i < (browser ? 5 : 4); i++) {
    const user = await person("talent" + i, true);
    assert.ok(
      (await service.browse(user.actor, { q: "Field supervision", type: "JOB" })).items.some(
        (j) => j.id === job.id,
      ),
    );
    let app;
    if (browser) {
      await visit({ db, now, service, org, user, role: "JOB_DETAIL", application: job }, async (page) => {
        const saved = page.waitForResponse(
          (r) => r.request().method() === "PUT" && r.url().endsWith("/application"),
        );
        await page.getByRole("button", { name: "Save draft" }).click();
        assert.ok((await saved).ok());
        await page.getByText("Draft saved.", { exact: true }).waitFor();
        app = (await service.detail(user.actor, job.id)).application;
        assert.equal(app.status, "DRAFT");
        await page.reload();
        await page.getByLabel(/Share my answers/).check();
        await page.getByRole("button", { name: "Submit application" }).click();
        await page.getByText(/Your application has been submitted/).waitFor();
      });
      app = await service.reviewDetail(owner.actor, org.id, app.id);
      assert.equal(app.jobStage, "RECEIVED");
      await visit(
        { db, now, service, org, user: owner, role: "PRIMARY_ADMIN", application: app },
        async (page) => {
          page.on("dialog", (d) => d.accept());
          for (const stage of ["UNDER_REVIEW", "SCREENING", i === 4 ? "REJECTED" : "SHORTLISTED"]) {
            await page.getByLabel("Next stage").selectOption(stage);
            const feedback = "Decision " + stage;
            await page.getByLabel("Message to applicant").fill(feedback);
            await page.getByText("Update stage").click();
            await page.locator(".bw-op-history").getByText(feedback, { exact: true }).waitFor();
          }
        },
      );
      app = await service.application(user.actor, app.id);
      assert.equal(app.jobStage, i === 4 ? "REJECTED" : "SHORTLISTED");
      console.log("Browser submission and screening", i, app.jobStage);
    } else {
      app = await service.saveApplication(user.actor, job.id, payload(job));
      for (const stage of ["UNDER_REVIEW", "SCREENING", "SHORTLISTED"]) app = await move(owner, app, stage);
    }
    apps.push({ user, id: app.id, version: app.version, screenedVersion: app.version });
  }
  const [a, b, c, d] = apps;
  async function checkVacancies(checkpoint, held, hired) {
    // Reconcile the committed stages independently of the board's allocation helper.
    const [totals] = await db.$queryRaw`
      SELECT COALESCE(o."jobCapacity", (o.details->>'vacancies')::int) AS capacity,
        count(a.id)::int AS applications,
        count(a.id) FILTER (WHERE a."jobStage" IN
          ('FINAL_SELECTION', 'OFFER_PENDING_APPROVAL', 'OFFER_ISSUED', 'OFFER_ACCEPTED'))::int AS held,
        count(a.id) FILTER (WHERE a."jobStage" = 'HIRED')::int AS hired
      FROM "Opportunity" o LEFT JOIN "OpportunityApplication" a
        ON a."opportunityId" = o.id AND a."submittedAt" IS NOT NULL
      WHERE o.id = ${job.id} GROUP BY o.id`;
    assert.deepEqual(totals, { capacity: 2, applications: apps.length, held, hired }, checkpoint);
    const board = await service.recruitmentBoard(owner.actor, org.id, job.id);
    assert.equal(board.capacity, totals.capacity, checkpoint);
    assert.equal(board.used, totals.held + totals.hired, checkpoint);
    assert.equal(board.counts.HIRED || 0, totals.hired, checkpoint);
    if (!browser) return;
    const destination = "/organization-workspace/" + org.id + "/applications?vacancy=" + job.id;
    await visit({ db, now, service, org, user: owner, role: "SHELL", application: job,
      destination, width: Number(process.env.HIRING_WIDTH || 390) }, async page => {
      const summary = page.getByRole("group", { name: "Vacancy utilization" });
      await summary.waitFor();
      const remaining = totals.capacity - totals.held - totals.hired;
      for (const label of [totals.capacity + " places", totals.held + " held for candidates",
        totals.hired + " hired", remaining + " remaining", totals.applications + " applications"])
        assert.ok(await summary.getByText(label, { exact: true }).isVisible(), checkpoint + " " + label);
      assert.equal(await summary.getByText("All positions filled").isVisible(), totals.hired === totals.capacity, checkpoint);
      console.log("Jobs vacancy board", checkpoint, { held, hired, remaining });
    });
  }
  for (const user of [screening, otherScreening, recruiter, manager]) {
    const result = await service.hiringList(user.actor, org.id, null, { job: job.id });
    assert.equal(result.items.length, [screening, otherScreening].includes(user) ? 0 : apps.length);
    assert.equal(Boolean(result.summary), user === manager);
  }
  const invoke = (item, action, params = {}, actor = owner, key = randomUUID()) =>
    service.hiringAction(actor.actor, actor === item.user ? null : org.id, item.id, {
      expectedVersion: item.version,
      action,
      params,
      key,
      message: "Documented decision",
    });

  async function interact(item, action, params = {}, user = owner) {
    const candidate = user === item.user;
    await visit(
      { db, now, service, org, user, application: item, signIn: firstStaffLogin(user), role: candidate ? undefined : "HIRING" },
      async (page) => {
        await page.setViewportSize({
          width: Number(process.env.HIRING_WIDTH || (candidate ? 390 : 1280)),
          height: 900,
        });
        await page.getByRole("button", { name: "Interviews and employment offers" }).first().click();
        const view = page.locator(".bw-hiring").filter({ hasText: "Refresh hiring workspace" }).first();
        if (!candidate)
          await view
            .getByRole("button", {
              name: new RegExp("talent" + apps.indexOf(item) + ".*Field supervision", "i"),
            })
            .first()
            .click();
        await view.getByRole("button", { name: actions[action], exact: true }).click();
        const form = view.locator("form"),
          field = (name) => form.locator('[name="' + name + '"]');
        if (await field("reason").count()) await field("reason").fill("Documented decision");
        if (action === "SCHEDULE") {
          for (const name of ["local", "zone", "minutes", "location", "instructions", "reminder"])
            await field(name).fill(String(params[name]));
          await field("mode").selectOption(params.mode);
          for (const id of params.panel) await form.locator('input[value="' + id + '"]').check();
          while ((await field("label").count()) > params.rubric.length)
            await form.getByText("Remove last").click();
          for (const [i, r] of params.rubric.entries()) {
            await field("label").nth(i).fill(r.label);
            await field("weight").nth(i).fill(String(r.weight));
          }
        }
        if (action === "SUBMIT") {
          for (const [i, v] of params.marks.entries()) await field("mark").nth(i).fill(String(v));
          await field("comments").fill(params.comments);
        }
        if (action === "DRAFT") {
          if (params.template) await field("template").fill(params.template);
          for (const [k, v] of Object.entries(params.fields))
            await form.getByLabel(terms[k], { exact: true }).fill(k === "expires" ? v.slice(0, 16) : v);
        }
        if (item === a && action === "ACCEPT") {
          // Commit the real request, then drop its response before Chromium receives it.
          await page.route("**/hiring", async route => {
            const committed = await route.fetch();
            assert.ok(committed.ok());
            await route.abort("connectionreset");
          }, { times: 1 });
          await form.getByText("Confirm action").click();
          await view.getByRole("alert").filter({ hasText: "Unable to reach" }).waitFor();
          assert.equal(await db.hiringRecord.count({where:{applicationId:a.id,action:"ACCEPT"}}),1);
        }
        const response = page.waitForResponse(
          (r) => r.request().method() === "POST" && r.url().endsWith("/hiring"),
        );
        if (process.env.HIRING_CAPTURES && item === a && ["ACCEPT", "SUBMIT", "SCHEDULE"].includes(action)) {
          await form.scrollIntoViewIfNeeded();
          await page.screenshot({ path: process.env.HIRING_CAPTURES + "/" + action + ".png" });
        }
        await form.getByText("Confirm action").click();
        const res = await response;
        assert.ok(res.ok(), await res.text());
        await view.getByText("Action recorded.").waitFor();
        await view.getByText("Updating…").waitFor({ state: "hidden" });
        if (["SCHEDULE", "ACCEPT", "APPROVE", "HIRE", "SUBMIT"].includes(action)) {
          for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920]) {
            await page.setViewportSize({ width, height: 900 });
            assert.ok(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
              action + " overflow " + width,
            );
          }
        }
      },
    );
    const record = await db.hiringRecord.findFirstOrThrow({
      where: { applicationId: item.id },
      orderBy: { version: "desc" },
    });
    assert.equal(record.action, action);
    assert.equal(record.actor, user.id);
    assert.equal(record.version, item.version + 1);
    item.version = record.version;
    console.log("Browser verified", action, apps.indexOf(item));
    return record.id;
  }
  async function act(item, ...args) {
    if (browser) return interact(item, ...args);
    const result = await invoke(item, ...args);
    item.version = result.version;
    return result;
  }
  async function race(item, action, params, actor) {
    if (browser) return interact(item, action, params, actor);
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
  const initial = { ...round, panel: [outgoing.id] };
  await race(a, "SCHEDULE", initial);
  const assignment = await db.platformNotification.findFirstOrThrow({
    where: { recipientId: outgoing.id, kind: "JOB_HIRING", href: { endsWith: "?hiring=" + a.id } },
  });
  const targeted = () => service.hiringList(outgoing.actor, org.id, null, { application: a.id });
  assert.deepEqual((await targeted()).items.map(item => item.id), [a.id]);
  if (visit) {
    await visit({ db, now, service, org, user: a.user, application: a, role: process.env.COMPETITION_SHELL === "1" ? "SHELL" : "INBOX",
      destination: process.env.COMPETITION_SHELL === "1" ? "/notifications" : undefined }, async page => {
      const link = page.getByRole("link", {name: /Interview invitation/});
      assert.equal(await link.getAttribute("href"), "/applications/" + a.id);
      const unread = page.locator("li").filter({has:link}).getByText("Mark read");
      await unread.click();
      await unread.waitFor({state:"detached"});
      await link.click();
      if (process.env.COMPETITION_SHELL === "1") {
        await page.waitForURL("**/applications/" + a.id);
        await page.reload();
      }
      await page.getByText("Interviews and employment offers", {exact:true}).click();
      await page.getByText("Bring CV", {exact:true}).waitFor();
    });
    assert.ok((await db.platformNotification.findFirstOrThrow({
      where: {recipientId:a.user.id,kind:"JOB_HIRING",title:{startsWith:"Interview invitation"}}
    })).readAt);
  }
  await assert.rejects(invoke(b, "SCHEDULE", initial), { status: 409 });
  const invitation = (await service.hiringList(outgoing.actor, org.id)).find(row => row.id === a.id).rounds[0];
  assert.ok(await service.hiringCalendar(outgoing.actor, org.id, a.id, invitation.id));
  const revokePanelAccess = () => service.saveJobTeam(owner.actor, org.id, job.id, {
    expectedVersion: 1,
    assignments: staff.filter(user => user !== outgoing).map(user => user.assignment),
  });
  if (browser) {
    // Exercise the original notification with a real expired session, then
    // revoke the vacancy role while the same signed-in tab holds the case.
    await visit({ db, now, service, org, user: outgoing, application: a,
      role: "SHELL", destination: assignment.href, signIn: true,
      width: Number(process.env.HIRING_WIDTH || 390) }, async page => {
      const instructions = page.getByText("Bring CV", { exact: true });
      await instructions.waitFor();
      const target = new URL(page.url());
      assert.equal(target.pathname + target.search, assignment.href);
      const link = page.getByRole("link", { name: "Download calendar invitation" });
      const url = new URL(await link.getAttribute("href"), target).href;
      const calendar = await page.request.get(url);
      assert.equal(calendar.status(), 200);
      assert.equal(calendar.headers()["cache-control"], "no-store");
      assert.match(calendar.headers()["content-type"], /^text\/calendar/);
      assert.ok((await calendar.text()).includes("UID:" + invitation.id + "@brightway"));

      const expectPrivate = async path => {
        const denied = await page.request.get(path);
        assert.equal(denied.status(), 403);
        assert.equal(denied.headers()["cache-control"], "no-store");
        assert.doesNotMatch(await denied.text(), /VCALENDAR|Bring CV/);
      };
      const otherOrganization = url.replace("/" + org.id + "/", "/" + foreign.id + "/");
      assert.notEqual(otherOrganization, url);
      await expectPrivate(otherOrganization);
      await revokePanelAccess();
      await expectPrivate(url);
      await page.getByRole("button", { name: "Refresh hiring workspace" }).click();
      await page.getByText("This assignment is no longer available.").waitFor();
      assert.equal(await instructions.count(), 0);
      assert.equal(await link.count(), 0);

      // Reading a historical notification must never re-grant the old assignment.
      await page.goto(new URL("/notifications", target).href);
      const notice = page.getByRole("link", { name: "Interview assignment. Review your schedule.", exact: true });
      assert.equal(await notice.getAttribute("href"), assignment.href);
      const item = page.locator("li").filter({ has: notice });
      await item.getByRole("button", { name: "Mark read" }).click();
      await page.locator("li.is-read").filter({ has: notice }).waitFor();
      assert.ok((await db.platformNotification.findUniqueOrThrow({ where: { id: assignment.id } })).readAt);
      await notice.click();
      await page.waitForURL(target.href);
      await page.getByText("This assignment is no longer available.").waitFor();
      assert.equal(await instructions.count(), 0);
      assert.equal(await link.count(), 0);
      console.log("Panel MFA recovery, tenant isolation, live revocation and historical notice verified");
    });
  } else await revokePanelAccess();
  assert.deepEqual((await targeted()).items, []);
  if (browser) await visit({ db, now, service, org, user: outgoing, application: a,
    role: "HIRING", destination: assignment.href }, async page => {
    await page.getByText("This assignment is no longer available.").waitFor();
    assert.equal(await page.getByText("Bring CV", { exact: true }).count(), 0);
  });
  assert.equal((await service.hiringList(outgoing.actor, org.id)).length, 0);
  await assert.rejects(service.hiringCalendar(outgoing.actor, org.id, a.id, invitation.id), { status: 403 });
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
  await act(a, "SCHEDULE", { ...round, panel: [panel.id, second.id], local: "2030-01-18T11:00" });
  await act(a, "CONFIRM", {}, a.user);
  advance("2030-01-18T10:40:00Z");
  await Promise.all([processHiring(db, now()), processHiring(db, now())]);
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
  assert.ok(
    !JSON.stringify(await service.hiringList(a.user.actor, null, a.id)).includes("Private assessment"),
  );
  await act(a, "REOPEN", { panelist: panel.id });
  await act(a, "SUBMIT", evaluation, panel);
  assert.ok(!JSON.stringify(await service.hiringList(second.actor, org.id)).includes("Private assessment"));
  await act(a, "SUBMIT", { ...evaluation, marks: [80, 80], comments: "Independent evaluation" }, second);
  // The second candidate scores higher but the hiring decision remains human.
  await act(b, "SCHEDULE", { ...round, local: "2030-01-18T13:00" });
  await act(b, "CONFIRM", {}, b.user);
  advance("2030-01-18T14:00:00Z");
  await act(b, "COMPLETE");
  await act(b, "SUBMIT", { ...evaluation, marks: [95, 90] }, panel);
  const comparison = await service.hiringList(manager.actor, org.id, null, {
    job: job.id,
    tab: "Comparison",
  });
  assert.deepEqual(comparison.items.map((row) => [row.id, row.average]), [
    [b.id, 93],
    [a.id, 83],
  ]);
  await db.organizationMembership.update({
    where: { id: second.assignment.membershipId },
    data: { enabled: false },
  });
  await assert.rejects(service.hiringList(second.actor, org.id, null, {}));
  if (browser)
    await workspace(manager, a, async (view) => {
      await view.getByText("Compare assessed candidates").click();
      const ranked = view.locator(".bw-op-application-row");
      await ranked.filter({ hasText: "93/100" }).waitFor();
      assert.equal(await ranked.count(), 2);
      assert.match(await ranked.nth(0).innerText(), /talent1.*93\/100/is);
      assert.match(await ranked.nth(1).innerText(), /talent0.*83\/100/is);
    });
  await act(c, "RESERVE");
  const fields = {
    ...Object.fromEntries(Object.keys(terms).map((k) => [k, "Standard provision"])),
    start: "2030-02-15",
    salary: "500",
    currency: "USD",
    expires: "2030-01-24T12:00:00.000Z",
  };
  async function verifyApprovalNotice() {
    const title = "Employment offer approval required.";
    const notice = await db.platformNotification.findFirstOrThrow({
      where: { recipientId: approver.id, kind: "JOB_HIRING", title, href: { endsWith: "?hiring=" + a.id } },
    });
    const assign = async person => service.saveJobTeam(owner.actor, org.id, job.id, {
      expectedVersion: (await service.recruitmentBoard(owner.actor, org.id, job.id)).version,
      assignments: [
        ...staff.filter(user => ![outgoing, second, approver].includes(user)).map(user => user.assignment),
        { membershipId: person.assignment.membershipId, role: "OFFER_APPROVER" },
      ],
    });
    const cases = async user => (await service.hiringList(user.actor, org.id, null, { application: a.id }))
      .items.map(row => row.id);
    assert.deepEqual(await cases(approver), [a.id]);
    const reassign = async () => {
      await assign(outgoing);
      assert.deepEqual(await cases(approver), []);
      assert.deepEqual(await cases(outgoing), [a.id]);
    };
    if (browser && process.env.COMPETITION_SHELL === "1") {
      await visit({ db, now, service, org, user: approver, application: a, role: "SHELL",
        destination: notice.href, signIn: true, width: 1280 }, async page => {
        const approve = page.getByRole("button", { name: actions.APPROVE, exact: true });
        await approve.waitFor();
        assert.equal(await page.getByText("Decision history", { exact: true }).count(), 0);
        const target = new URL(page.url());
        assert.equal(target.pathname + target.search, notice.href);
        await reassign();
        await page.goto(new URL("/notifications", target).href);
        const link = page.getByRole("link", { name: title, exact: true });
        assert.equal(await link.getAttribute("href"), notice.href);
        await link.click();
        await page.waitForURL(target.href);
        await page.getByText("This assignment is no longer available.").waitFor();
        assert.equal(await approve.count(), 0);
        console.log("Offer approval notice through MFA and reassignment verified");
      });
    } else await reassign();
    await assign(approver);
    assert.deepEqual(await cases(approver), [a.id]);
  }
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
    if (item === a) {
      await verifyApprovalNotice();
      await act(item, "RETURN", {}, approver);
      await act(item, "DRAFT", { fields, independent: true });
      await act(item, "SEND");
    }
    await race(item, "APPROVE", {}, approver);
    const key = browser ? await interact(item, "ISSUE") : randomUUID();
    if (!browser) {
      // Two simultaneous deliveries of one command must commit exactly once.
      const issueOnce = () => invoke(item, "ISSUE", {}, owner, key);
      const versions = await Promise.all([issueOnce(), issueOnce()]);
      assert.deepEqual(versions.map(result => result.version), [item.version + 1, item.version + 1]);
      item.version = versions[0].version;
    }
    await assert.rejects(invoke(item, "REVOKE", {}, owner, key), { status: 409 });
    await assert.rejects(invoke(item, "ISSUE", {}, manager, key), { status: 409 });
    await assert.rejects(invoke(item === a ? b : a, "ISSUE", {}, owner, key), { status: 409 });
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
  if (!browser) {
    // Closing intake must not cancel outstanding offers or interview decisions.
    await act(d, "SCHEDULE", { ...round, local: "2030-01-18T16:00" });
    await service.setStatus(owner.actor, org.id, job.id, { expectedVersion: job.version, status: "CLOSED" });
    assert.ok(!(await service.browse(a.user.actor, { type: "JOB" })).items.some(row => row.id === job.id));
    await act(d, "CANCEL");
  }
  await assert.rejects(invoke(c, "PROMOTE"), { status: 409 });
  if (visit)
    await visit({ db, now, service, org, user: a.user, application: a }, async (page) => {
      await page.getByText("Interviews and employment offers", { exact: true }).click();
      const download = page.waitForEvent("download");
      await page.getByText("Download PDF offer").click();
      assert.equal(await (await download).failure(), null);
      assert.equal(await page.getByText("Private assessment").count(), 0);
    });
  await act(a, "ASK", {}, a.user);
  await race(a, "ACCEPT", {}, a.user);
  const accepted = await db.hiringRecord.findFirstOrThrow({
    where: { applicationId: a.id, action: "ACCEPT" },
  });
  assert.equal(accepted.payload.offer.fields.salary, "500");
  await assert.rejects(db.hiringRecord.update({ where: { id: accepted.id }, data: { payload: {} } }));
  await act(b, "REFUSE", {}, b.user);
  await checkVacancies("decline", 1, 0);
  await issue(d, "SELECT", "2030-01-19T01:00:00.000Z");
  const applicantCase = async () => (await service.hiringList(d.user.actor, null, d.id))[0];
  const applicantRow = async item => (await service.myApplications(item.user.actor, {})).items.find(row => row.id === item.id);
  advance("2030-01-19T00:59:59.999Z");
  assert.ok((await applicantCase()).choices.includes("ACCEPT"));
  assert.equal((await applicantRow(d)).offerOutcome, undefined);
  advance("2030-01-19T01:00:00Z");
  // Before the worker runs, reads must be truthful and writes must not erase expiry.
  const expired = await applicantCase();
  assert.equal(expired.offer.status, "Expired");
  assert.deepEqual(expired.choices, []);
  const staffCase = (await service.hiringList(owner.actor, org.id, null, { application: d.id })).items[0];
  assert.equal(staffCase.offer.status, "Expired");
  assert.deepEqual(staffCase.choices, []);
  assert.equal((await applicantRow(d)).offerOutcome, "Expired");
  assert.equal((await applicantRow(b)).offerOutcome, "Declined");
  const pendingExpiry = await service.application(d.user.actor, d.id);
  assert.equal(pendingExpiry.offerOutcome, "Expired");
  assert.equal(pendingExpiry.version, d.version);
  assert.ok(!pendingExpiry.events.some(e => e.systemAction === "EXPIRE"));
  await assert.rejects(service.withdraw(d.user.actor, d.id, { expectedVersion: d.version }), { status: 409 });
  for (const action of ["ACCEPT", "REFUSE", "ASK"])
    await assert.rejects(invoke(d, action, {}, d.user), { status: 409 });
  await checkVacancies("expiry awaiting worker", 2, 0);
  async function sweepExpired() {
    advance("2030-01-19T02:00:00Z");
    await assert.rejects(invoke(d, "ACCEPT", {}, d.user), { status: 409 });
    await processHiring(db, now());
    await processHiring(db, now());
    const history = (await service.application(d.user.actor, d.id)).events;
    assert.equal(history.at(-1).systemAction, "EXPIRE");
    assert.equal(history.filter(e => e.systemAction === "EXPIRE").length, 1);
    assert.equal(await db.hiringRecord.count({ where: { applicationId: d.id, action: "EXPIRE" } }), 1);
  }
  if (browser) {
    const destination = "/applications/" + d.id;
    await visit({ db, now, service, org, user: d.user, application: d, role: "SHELL",
      destination, signIn: true, width: Number(process.env.HIRING_WIDTH || 390) }, async page => {
      const verifyExpired = async () => {
        await page.locator(".bw-op-status").filter({ hasText: /^Offer expired$/ }).waitFor();
        await page.getByText("Interviews and employment offers", { exact: true }).click();
        await page.getByRole("heading", { name: /Offer v\d+ · Expired/ }).waitFor();
        assert.equal(await page.getByText("Offer declined", { exact: true }).count(), 0);
        for (const action of ["ACCEPT", "REFUSE", "ASK"])
          assert.equal(await page.getByRole("button", { name: actions[action], exact: true }).count(), 0);
        assert.equal(await page.getByRole("button", { name: /Withdraw application/i }).count(), 0);
      };
      await verifyExpired();
      await sweepExpired();
      await page.goto(new URL("/notifications", page.url()).href);
      const notice = page.getByRole("link", { name: "Employment offer expired.", exact: true });
      assert.equal(await notice.getAttribute("href"), destination);
      await notice.click();
      await page.waitForURL("**" + destination);
      await page.locator(".bw-op-history").getByText("Offer expired", { exact: true }).waitFor();
      await verifyExpired();
      console.log("Jobs expiry before sweep, notification, history and closed controls verified after MFA");
    });
  } else await sweepExpired();
  await checkVacancies("expiry processed", 1, 0);
  await issue(c, "PROMOTE");
  await checkVacancies("reserve promoted and offer issued", 2, 0);
  await act(c, "ACCEPT", {}, c.user);
  await race(a, "HIRE", { start: fields.start }, owner);
  await checkVacancies("first hire", 1, 1);
  await race(c, "HIRE", { start: fields.start }, owner);
  await checkVacancies("second hire", 0, 2);
  const report = await service.hiringList(owner.actor, org.id, null, { job: job.id });
  if (visit)
    await workspace(owner, a, async (view, page) => {
      const vacancy = view.getByRole("combobox", { name: /Vacancy/i });
      await vacancy.selectOption({ value: job.id });
      await view.getByText(/Recruitment report/).click();
      await view.locator("dl > div").filter({ has: page.getByText("Applications", { exact: true }) })
        .getByText(String(apps.length), { exact: true }).waitFor();
      assert.equal(await vacancy.inputValue(), job.id);
      await view.getByText("Confirmed hires").waitFor();
      await (await import("./award-report-access.js")).checkReport(page,
        view.locator("details").filter({ hasText: "Recruitment report" }));
      const download = page.waitForEvent("download");
      await view.getByText("Export aggregate CSV").click();
      const file = await download;
      assert.equal(await file.failure(), null);
      const csv = await readFile(await file.path(), "utf8");
      const lines = csv.trimEnd().split(/\r?\n/);
      assert.equal(lines.length, Object.keys(report.summary).length);
      for (const [label, value] of Object.entries(report.summary)) {
        assert.ok(lines.includes(JSON.stringify(label) + "," + value), label);
      }
    });
  assert.equal(report.summary.Applications, apps.length);
  assert.equal(report.summary["Screening completed"], apps.length);
  assert.equal(report.summary["Shortlist rate"], browser ? "80%" : "100%");
  assert.equal(report.summary["Average days to shortlist"], 0);
  const submitted = await db.opportunityApplication.findUniqueOrThrow({
    where: { id: a.id }, select: { submittedAt: true },
  });
  const day = (offset) => new Date(+submitted.submittedAt + offset * 86400000).toISOString().slice(0, 10);
  const read = (dates) => service.hiringList(owner.actor, org.id, null, { job: job.id, ...dates });
  assert.deepEqual((await read({ start: day(0), end: day(0) })).summary, report.summary);
  for (const dates of [{ end: day(-1) }, { start: day(1) }])
    assert.equal((await read(dates)).summary.Applications, 0);
  await assert.rejects(read({ start: day(1), end: day(-1) }), { status: 400 });
  assert.equal(report.summary["Confirmed hires"], 2);
  assert.equal(report.summary.Expired, 1);
  assert.equal(report.summary["Stage · Offer closed"], 2);
  assert.equal(report.summary.Attended, 2);
  assert.equal(report.summary["Attendance rate"], "100%");
  assert.equal(report.summary["No-shows"], 0);
  assert.equal(report.summary["Recruitment completion"], "100%");
  // Two hires on Jan 19 at 02:00 UTC, submitted Jan 15 just after noon.
  assert.equal(report.summary["Average days to hire"], 3.58);
  assert.equal(report.summary["Interview to offer"], "100%");
  assert.equal(report.summary["Offers issued"], 4);
  assert.equal(report.summary.Accepted, 2);
  assert.equal(report.summary.Declined, 1);
  assert.equal(report.summary["Acceptance rate"], "50%");
  assert.equal(report.summary["Decline rate"], "25%");
  assert.equal(report.summary["Unallocated places"], 0);
  assert.equal(report.summary["Assessment completion"], "100%");
  assert.equal((await service.hiringList(panel.actor, org.id, null, {})).summary, null);
  const notices = await db.platformNotification.findMany({ where: { kind: "JOB_HIRING" } });
  const reminders = notices.filter((n) => n.title.startsWith("Interview reminder."));
  assert.deepEqual(reminders.map((n) => n.recipientId).sort(), [a.user.id, panel.id, second.id].sort());
  assert.equal(
    notices.filter((n) => n.title === "Employment offer expired." && n.recipientId === d.user.id).length,
    1,
  );
  assert.ok(!JSON.stringify(notices).includes("Private assessment"));
  if (browser)
    await visit({ db, now, service, org, user: a.user, application: a }, async (page) => {
      await page
        .locator(".bw-op-history")
        .getByText(/Hire confirmed/)
        .waitFor();
      assert.equal(await page.getByText("Private assessment").count(), 0);
      await page.getByText("Interviews and employment offers", { exact: true }).click();
      await page.locator(".bw-hiring").getByText("Hired · Starts " + fields.start, { exact: true }).waitFor();
      assert.equal(await page.getByText("Private assessment").count(), 0);
      assert.equal(await page.getByText("Decision history", { exact: true }).count(), 0);
    });
  if (browser) await act(a, "CLOSE");
  else await assert.rejects(invoke(a, "CLOSE"), { status: 403 });
  const { verifyHiringAudit } = await import("./hiring-audit.js");
  await verifyHiringAudit({ db, org, job, apps, service, owner, manager, recruiter, panel, now,
    visit: browser ? visit : null });
  assert.equal((await db.opportunity.findUnique({ where: { id: job.id } })).status, "CLOSED");
  await checkVacancies("closed", 0, 2);
  assert.equal(
    await db.hiringRecord.count({ where: { action: "HIRE", applicationId: { in: apps.map((a) => a.id) } } }),
    2,
  );
  const checkpoint = now();
  try {
    const { verifyHiringReport } = await import("./hiring-report.js");
    await verifyHiringReport({ service, owner, org, manager, panel, listing, person,
      payload, move, advance, round, invoke, workspace: browser ? workspace : null, application: a });
  } finally {
    advance(checkpoint);
  }
}

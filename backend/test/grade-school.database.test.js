import { checkRegistrar } from "../test-support/registrar-boundary.js";
import express from "express";
import { createSessionService, tokenHash } from "../src/modules/auth/session.service.js";
import { createCampusRoutes } from "../src/modules/campus/campus.routes.js";
import { clearCampusFoundation } from "../test-support/campus-cleanup.js";
import { clearBilling } from "../test-support/billing-cleanup.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createGradeSchoolService } from "../src/modules/grade-school/grade-school.service.js";
import { createOrganizationService } from "../src/modules/organizations/organization.service.js";
import { createCampusService } from "../src/modules/campus/campus.service.js";
import { seedOrganizationProfile, clearOrganizationProfiles } from "../test-support/organization-profile-seed.js";

test("Sprint 10 SQL: academic isolation, registrations, assigned teachers, guardians, final attendance, grades and history", {
  skip: !process.env.TEST_DATABASE_URL && "Requires a migrated isolated TEST_DATABASE_URL"
}, async t => {
  const { PrismaClient } = await import("@prisma/client");
  const { PrismaPg } = await import("@prisma/adapter-pg");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.TEST_DATABASE_URL }), transactionOptions: { timeout: 15000, maxWait: 10000 } });
  const now = () => new Date("2030-02-01T12:00:00Z"), school = createGradeSchoolService({ prisma: db, now }), campus = createCampusService({ prisma: db, now });
  const accounts = [], people = [], organizations = [], requests = [];
  const productWhere = { product_countryCode: { product: "VIRTUAL_CAMPUS", countryCode: "LR" } }, oldProduct = await db.productAvailability.findUnique({ where: productWhere });
  async function account(label) {
    const username = "sch_" + label + "_" + randomUUID().slice(0, 8);
    const a = await db.account.create({ data: { username, email: username + "@example.invalid", emailVerifiedAt: now(), passwordHash: "synthetic", person: { create: { firstName: "Synthetic", lastName: label } } } });
    accounts.push(a.id); people.push(a.personId);
    await db.mfaFactor.create({ data: { accountId: a.id, enabled: true, encryptedSecret: "test-only", windowStart: now(), version: 1 } });
    const token = randomUUID().replaceAll("-", "") + randomUUID().replaceAll("-", "");
    const session = await db.session.create({ data: { accountId: a.id, tokenHash: tokenHash(token), expiresAt: new Date("2031-01-01"), mfaVersion: 1, mfaVerifiedAt: now() } });
    return { ...a, token, actor: { accountId: a.id, sessionId: session.id } };
  }
  async function organization(owner) {
    const name = "Synthetic School " + randomUUID().slice(0, 8), assignedAgentId = accounts.find(id => id !== owner.id), decidedById = accounts.find(id => id !== owner.id && id !== assignedAgentId);
    const request = await db.organizationRequest.create({ data: { applicantId: owner.id, assignedAgentId, decidedById, decidedAt: now(), version: 4, idempotencyKey: randomUUID(), inputHash: "b".repeat(64), fingerprint: randomUUID(), name, type: "SCHOOL", offersTraining: false, representativeRole: "Administrator", countryCode: "LR", region: "Montserrado", city: "Monrovia", address: "Synthetic test address", status: "APPROVED", targetAt: now() } }); requests.push(request.id);
    const row = await db.organization.create({ data: { requestId: request.id, name, type: "SCHOOL", offersTraining: false, verifiedAt: now(), memberships: { create: { accountId: owner.id, role: "PRIMARY_ADMIN" } }, locations: { create: { countryCode: "LR", region: "Montserrado", city: "Monrovia", address: "Synthetic school operation", verifiedAt: now() } } } }); organizations.push(row.id);
    await seedOrganizationProfile(db, row.id, now());
    await campus.setup(owner.actor, row.id, { engine: "GRADE_SCHOOL", displayName: name, contactEmail: null, expectedVersion: 0 });
    await campus.activate(owner.actor, row.id, { expectedVersion: 1 });
    return row;
  }
  let owner, teacher, other, student, second, guardian, outsider, org, abroad, subject, elective, section, period, later, offering, optional, r1, r2, link;
  try {
    await db.productAvailability.upsert({ where: productWhere, create: { product: "VIRTUAL_CAMPUS", countryCode: "LR", enabled: true }, update: { enabled: true } });
    owner = await account("owner"); teacher = await account("teacher"); other = await account("otherteacher"); student = await account("student"); second = await account("second"); guardian = await account("guardian"); outsider = await account("outsider");
    org = await organization(owner); abroad = await organization(owner);
    for (const a of [teacher, other]) await db.organizationMembership.create({ data: { organizationId: org.id, accountId: a.id, role: "STAFF", permissions: ["organization.campus.teach"] } });
    const cfg = (kind, data, target = org.id) => school.configure(owner.actor, target, kind, data);
    await t.test("setup is manager-only, calendar-aware and isolated even when the actor belongs to both schools", async () => {
      await assert.rejects(school.configure(teacher.actor, org.id, "classes", { name: "Forbidden" }), { status: 403 });
      await assert.rejects(school.setup(outsider.actor, org.id), { status: 403 });
      subject = await cfg("subjects", { name: "Mathematics", passingMark: 50 });
      elective = await cfg("subjects", { name: "Art", passingMark: 40 });
      const cl = await cfg("classes", { name: "Grade 10" });
      section = await cfg("sections", { classId: cl.id, name: "A", capacity: 2 });
      await assert.rejects(cfg("sections", { classId: cl.id, name: "Cross tenant", capacity: 2 }, abroad.id), { status: 404 });
      const year = await cfg("years", { name: "2029–2030", startsOn: "2029-08-01", endsOn: "2030-07-31" });
      await assert.rejects(cfg("periods", { yearId: year.id, name: "Outside year", kind: "TERM", startsOn: "2031-01-01", endsOn: "2031-03-01" }), { status: 400 });
      period = await cfg("periods", { yearId: year.id, name: "First semester", kind: "SEMESTER", startsOn: "2030-01-01", endsOn: "2030-03-31" });
      later = await cfg("periods", { yearId: year.id, name: "Second semester", kind: "SEMESTER", startsOn: "2030-04-01", endsOn: "2030-07-31" });
      await assert.rejects(cfg("periods", { yearId: year.id, name: "Overlap", kind: "TERM", startsOn: "2030-02-01", endsOn: "2030-04-01" }), { status: 409 });
      offering = await cfg("offerings", { periodId: period.id, sectionId: section.id, subjectId: subject.id, mode: "COMPULSORY" });
      optional = await cfg("offerings", { periodId: period.id, sectionId: section.id, subjectId: elective.id, mode: "ELECTIVE" });
      await assert.rejects(cfg("offerings", { periodId: period.id, sectionId: section.id, subjectId: subject.id, mode: "ELECTIVE" }), { status: 409 });
      await assert.rejects(db.gradeSchoolOffering.create({ data: { campusId: abroad.id, periodId: period.id, sectionId: section.id, subjectId: subject.id } }), { code: "P2003" });
      const nextYear = { name: "2030–2031", startsOn: "2030-08-01", endsOn: "2031-07-31" };
      const attempts = await Promise.allSettled([cfg("years", nextYear), cfg("years", nextYear)]);
      assert.equal(attempts.filter(result => result.status === "fulfilled").length, 1);
      assert.equal(attempts.find(result => result.status === "rejected").reason.status, 409);
      assert.equal((await school.setup(owner.actor, org.id, { periodId: period.id })).years.length, 2);
    });
    await t.test("one teacher per offering, current staff grants, stale versions and timetable conflicts", async () => {
      await assert.rejects(school.assign(owner.actor, org.id, offering.id, { expectedVersion: 1, username: outsider.username }), { status: 400 });
      await school.assign(owner.actor, org.id, offering.id, { expectedVersion: 1, username: teacher.username });
      await assert.rejects(school.assign(owner.actor, org.id, offering.id, { expectedVersion: 1, username: other.username }), { status: 409 });
      await school.assign(owner.actor, org.id, optional.id, { expectedVersion: 1, username: other.username });
      await assert.rejects(school.subject(other.actor, org.id, offering.id), { status: 403 });
      assert.equal((await school.setup(teacher.actor, org.id, { periodId: period.id })).offerings.length, 1);
      await school.createSchedule(owner.actor, org.id, { offeringId: offering.id, weekday: 1, startsAt: 480, endsAt: 540, room: "A" });
      await assert.rejects(school.createSchedule(owner.actor, org.id, { offeringId: optional.id, weekday: 1, startsAt: 500, endsAt: 560, room: "B" }), { status: 409 });
      await school.createSchedule(owner.actor, org.id, { offeringId: optional.id, weekday: 1, startsAt: 540, endsAt: 600, room: "A" });
      await db.mfaFactor.update({ where: { accountId: teacher.id }, data: { version: 2 } });
      await assert.rejects(school.createSession(teacher.actor, org.id, "attendance", { offeringId: offering.id, heldOn: "2030-02-01" }), { status: 403 });
      await db.mfaFactor.update({ where: { accountId: teacher.id }, data: { version: 1 } });
    });
    await t.test("pre-registration, acceptance and returning routes, capacity, optional electives and learner access", async () => {
      const input = { username: student.username, periodId: period.id, sectionId: section.id, source: "DIRECT", electiveIds: [optional.id] };
      r1 = await school.register(owner.actor, org.id, input);
      await checkRegistrar({ db, campus, owner, org, scope: "GRADE_SCHOOL", account, service: school, input, expectedId: r1.id });
      assert.equal(r1.status, "PRE_REGISTERED");
      assert.equal((await createOrganizationService({ prisma: db, now }).workAccess(student.id, student.actor.sessionId)).hasWork, true);
      assert.equal((await school.register(owner.actor, org.id, input)).id, r1.id);
      assert.match((await school.myCampus(student.actor)).items[0].message, /Welcome, Synthetic!/);
      const waiting = (await school.myCampus(student.actor)).items[0];
      assert.equal(waiting.message, "Welcome, Synthetic! Your registration has been confirmed by the school. Your Campus access is currently being finalized. Please be patient while the administration completes the process. You will receive full access once your registration is fully activated. — " + org.name + " Administration.");
      await assert.rejects(school.learnerReport(student.actor, r1.id), { status: 403 });
      await assert.rejects(school.register(owner.actor, org.id, { ...input, username: second.username, source: "ADMISSION", admissionId: randomUUID() }), { status: 400 });
      const program = await db.program.create({ data: { organizationId: org.id, authorId: owner.id, requestKey: randomUUID(), inputHash: "c".repeat(64), title: "Synthetic admission", description: "Synthetic", type: "SECONDARY", duration: "One year", field: "Education", studyMode: "ON_CAMPUS", countryCode: "LR", location: "Monrovia", requirements: "Synthetic", status: "PUBLISHED" } });
      const cycle = await db.admissionCycle.create({ data: { organizationId: org.id, programId: program.id, authorId: owner.id, requestKey: randomUUID(), inputHash: "d".repeat(64), title: "Synthetic cycle", opensAt: new Date("2029-11-01"), deadline: new Date("2030-04-01"), questions: [], status: "OPEN" } });
      const admission = await db.admissionApplication.create({ data: { cycleId: cycle.id, applicantId: second.id, status: "ACCEPTED", answers: [], submittedAt: now() } });
      assert.equal(await db.gradeSchoolRegistration.count({ where: { admissionId: admission.id } }), 0);
      const accepted = await school.acceptedAdmissions(owner.actor, org.id, { q: second.username });
      assert.equal(accepted.items[0].id, admission.id);
      assert.equal(Object.hasOwn(accepted.items[0], "answers"), false);
      r2 = await school.register(owner.actor, org.id, { username: second.username, periodId: period.id, sectionId: section.id, source: "ADMISSION", admissionId: admission.id });
      assert.equal((await school.acceptedAdmissions(owner.actor, org.id)).items.length, 0);
      await assert.rejects(school.register(owner.actor, org.id, { ...input, username: outsider.username, electiveIds: [] }), { status: 409 });
      await assert.rejects(school.changeStatus(teacher.actor, org.id, "registration", r1.id, { expectedVersion: 1, status: "ACTIVE" }), { status: 403 });
      for (const r of [r1, r2]) await school.changeStatus(owner.actor, org.id, "registration", r.id, { expectedVersion: 1, status: "ACTIVE" });
      await assert.rejects(school.changeStatus(owner.actor, org.id, "registration", r1.id, {
        expectedVersion: 1, status: "ACTIVE",
      }), { status: 409 });
      const transitions = await db.virtualCampusAudit.findMany({ where: {
        campusId: org.id, action: "SCHOOL_STATUS_CHANGED",
        data: { path: ["recordId"], equals: r1.studentId },
      } });
      assert.deepEqual(transitions.map(({ actorId, data }) => ({ actorId, data })), [{
        actorId: owner.id, data: { kind: "student", recordId: r1.studentId, from: "PRE_REGISTERED",
          to: "ACTIVE", version: 2, registrationId: r1.id },
      }]);
      assert.equal((await school.subject(other.actor, org.id, optional.id)).students.length, 1);
      await assert.rejects(school.learnerReport(second.actor, r1.id), { status: 403 });
      assert.equal((await school.myCampus(teacher.actor)).items.length, 0);
      const next = {...input,source:"RETURNING",periodId:later.id,electiveIds:[]};
      await assert.rejects(school.register(owner.actor,org.id,{...next,progression:"PROMOTE"}),{status:400});
      const higherClass = await cfg("classes",{name:"Grade 11"});
      const target = await cfg("sections",{classId:higherClass.id,name:"A",capacity:2});
      const promote = {...next,username:second.username,sectionId:target.id,progression:"PROMOTE"};
      await assert.rejects(school.register(teacher.actor,org.id,promote),{status:403});
      const promoted = await school.register(owner.actor,org.id,promote);
      assert.equal(promoted.previousPeriodId,period.id);
      assert.equal(promoted.progression,"PROMOTE");
      assert.equal(promoted.status,"PRE_REGISTERED");
      assert.equal((await school.register(owner.actor,org.id,promote)).id,promoted.id);
      await assert.rejects(db.gradeSchoolRegistration.update({where:{id:promoted.id},data:{progression:"REPEAT"}}),/immutable/);
      await assert.rejects(school.register(owner.actor, org.id, { ...next, electiveIds: [optional.id] }), { status: 400 });
      const laterArt = await cfg("offerings", { periodId: later.id, sectionId: section.id, subjectId: elective.id, mode: "ELECTIVE" });
      const returning = await school.register(owner.actor, org.id, { ...input, source: "RETURNING", periodId: later.id, electiveIds: [laterArt.id] });
      assert.deepEqual(await db.gradeSchoolElective.findMany({ where: { registrationId: returning.id }, select: { offeringId: true } }), [{ offeringId: laterArt.id }]);
      assert.equal(returning.progression,"CONTINUE");
      assert.equal(returning.status, "PRE_REGISTERED");
      assert.equal((await school.myCampus(student.actor)).items.length, 2);
      await assert.rejects(school.learnerReport(student.actor, returning.id), { status: 403 });
      const staffNotice = await campus.publish(owner.actor, org.id, { title: "Synthetic private staff matter", body: "Staff-only content must never appear in a learner report.", requestKey: randomUUID() });
      const campusNotice = await campus.publish(owner.actor, org.id, { title: "Synthetic semester welcome", body: "Welcome to the semester.", audience: "CAMPUS", requestKey: randomUUID() });
      const personal = await school.learnerReport(student.actor, r1.id);
      assert.equal(personal.registration.periodId, period.id);
      assert.deepEqual(personal.announcements.map(a => a.id), [campusNotice.id]);
      assert.equal(await db.platformNotification.count({ where: { recipientId: student.id, eventKey: "campus:" + org.id + ":announcement:" + staffNotice.id } }), 0);
      assert.equal(await db.platformNotification.count({ where: { recipientId: student.id, eventKey: "campus:" + org.id + ":announcement:" + campusNotice.id } }), 1);
    });
    await t.test("guardian confirmation gates private records; drafts never alert; concurrent final attendance alerts once", async () => {
      link = await school.linkGuardian(owner.actor, org.id, { studentId: r1.studentId, username: guardian.username, relationship: "Parent" });
      await assert.rejects(school.learnerReport(guardian.actor, r1.id, true), { status: 403 });
      await assert.rejects(school.guardianDecision(outsider.actor, link.id, { expectedVersion: 1, decision: "CONFIRM" }), { status: 404 });

      const relationships = async () => (await school.guardianRequests(guardian.actor)).items;
      assert.deepEqual((await relationships())[0].registrations, []);
      const setLearner = status => db.account.update({ where: { id: student.id }, data: { status } });
      await setLearner("SUSPENDED");
      try {
        assert.deepEqual(await relationships(), []);
        await assert.rejects(school.guardianDecision(guardian.actor, link.id, { expectedVersion: 1, decision: "CONFIRM" }), { status: 403 });
      } finally { await setLearner("ACTIVE"); }
      await school.guardianDecision(guardian.actor, link.id, { expectedVersion: 1, decision: "CONFIRM" });
      assert.deepEqual((await relationships())[0].registrations.map(item => item.id), [r1.id]);
      await setLearner("SUSPENDED");
      try {
        assert.deepEqual(await relationships(), []);
        await assert.rejects(school.learnerReport(guardian.actor, r1.id, true), { status: 403 });
      } finally { await setLearner("ACTIVE"); }

      assert.equal((await school.learnerReport(guardian.actor, r1.id, true)).registration.id, r1.id);
      await assert.rejects(school.createSession(teacher.actor, org.id, "attendance", { offeringId: offering.id, heldOn: "2030-04-01" }), { status: 400 });
      await assert.rejects(school.createSession(teacher.actor, org.id, "attendance", { offeringId: offering.id, heldOn: "2030-02-02" }), { status: 400 });
      const attendance = await school.createSession(teacher.actor, org.id, "attendance", { offeringId: offering.id, heldOn: "2030-02-01" });
      const afternoon = await school.createSession(teacher.actor, org.id, "attendance", { offeringId: offering.id, heldOn: "2030-02-01", startsAt: 780 });
      assert.notEqual(afternoon.id, attendance.id);
      assert.equal((await school.createSession(teacher.actor, org.id, "attendance", { offeringId: offering.id, heldOn: "2030-02-01", startsAt: 780 })).id, afternoon.id);
      const records = [{ registrationId: r1.id, status: "ABSENT" }, { registrationId: r2.id, status: "PRESENT" }];
      await school.submit(teacher.actor, org.id, "attendance", attendance.id, { expectedVersion: 1, finalize: false, records });
      assert.equal(await db.platformNotification.count({ where: { recipientId: guardian.id, kind: "CAMPUS_ABSENCE" } }), 0);
      assert.equal((await school.learnerReport(student.actor, r1.id)).subjects[0].attendance.length, 0);
      await assert.rejects(school.submit(teacher.actor, org.id, "attendance", attendance.id, { expectedVersion: 2, finalize: true, records: records.slice(0, 1) }), { status: 400 });
      const results = await Promise.allSettled([1, 2].map(() => school.submit(teacher.actor, org.id, "attendance", attendance.id, { expectedVersion: 2, finalize: true, records })));
      assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
      assert.equal(results.filter(r => r.status === "rejected" && r.reason.status === 409).length, 1);
      assert.equal(await db.platformNotification.count({ where: { recipientId: guardian.id, kind: "CAMPUS_ABSENCE" } }), 1);
      assert.equal((await school.learnerReport(student.actor, r1.id)).subjects.find(r => r.offering.id === offering.id).attendance[0].status, "ABSENT");
      await school.guardianDecision(owner.actor, link.id, { expectedVersion: 2, decision: "REVOKE" }, org.id);
      await assert.rejects(school.learnerReport(guardian.actor, r1.id, true), { status: 403 });
      const next = await school.createSession(teacher.actor, org.id, "attendance", { offeringId: offering.id, heldOn: "2030-01-31" });
      await school.submit(teacher.actor, org.id, "attendance", next.id, { expectedVersion: 1, finalize: true, records });
      assert.equal(await db.platformNotification.count({ where: { recipientId: guardian.id, kind: "CAMPUS_ABSENCE" } }), 1);
      const rollback = await school.createSession(teacher.actor, org.id, "attendance", { offeringId: offering.id, heldOn: "2030-01-30" });
      await db.$executeRawUnsafe(`CREATE FUNCTION school_test_audit_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action = 'SCHOOL_DRAFT_SAVED' THEN RAISE EXCEPTION 'Synthetic audit failure'; END IF; RETURN NEW; END $$`);
      await db.$executeRawUnsafe(`CREATE TRIGGER school_test_audit_failure BEFORE INSERT ON "VirtualCampusAudit" FOR EACH ROW EXECUTE FUNCTION school_test_audit_failure()`);
      try {
        await assert.rejects(school.submit(teacher.actor, org.id, "attendance", rollback.id, { expectedVersion: 1, finalize: false, records }));
        assert.equal((await db.gradeSchoolAttendance.findUnique({ where: { id: rollback.id } })).version, 1);
        assert.equal(await db.gradeSchoolAttendanceRecord.count({ where: { attendanceId: rollback.id } }), 0);
      } finally {
        await db.$executeRawUnsafe('DROP TRIGGER school_test_audit_failure ON "VirtualCampusAudit"');
        await db.$executeRawUnsafe('DROP FUNCTION school_test_audit_failure()');
      }
    });
    await t.test("draft scores stay private, score limits and subject scope hold, finalized weighted reports retain history", async () => {
      for (const [title, maxScore, weight, marks] of [["Test", 50, 20, [40, 25]], ["Exam", 100, 80, [90, 60]]]) {
        const assessment = await school.createSession(teacher.actor, org.id, "assessments", { offeringId: offering.id, title, heldOn: "2030-02-01", maxScore, weight });
        await assert.rejects(school.submit(other.actor, org.id, "assessments", assessment.id, { expectedVersion: 1, finalize: false, records: [] }), { status: 403 });
        await assert.rejects(school.submit(teacher.actor, org.id, "assessments", assessment.id, { expectedVersion: 1, finalize: false, records: [{ registrationId: r1.id, score: maxScore + 1 }] }), { status: 400 });
        const records = [{ registrationId: r1.id, score: marks[0] }, { registrationId: r2.id, score: marks[1] }];
        await school.submit(teacher.actor, org.id, "assessments", assessment.id, { expectedVersion: 1, finalize: false, records });
        assert.equal((await school.learnerReport(student.actor, r1.id)).subjects.find(r => r.offering.id === offering.id).assessments.some(r => r.title === title), false);
        await school.submit(teacher.actor, org.id, "assessments", assessment.id, { expectedVersion: 2, finalize: true, records });
        await assert.rejects(school.submit(teacher.actor, org.id, "assessments", assessment.id, { expectedVersion: 3, finalize: false, records }), { status: 409 });
      }
      const report = await school.learnerReport(student.actor, r1.id);
      assert.equal(report.subjects.find(r => r.offering.id === offering.id).grade.percent, 88);
      assert.equal(report.subjects.find(r => r.offering.id === optional.id).grade.percent, null);
      assert.equal(JSON.stringify(report).includes(second.username), false);
      assert.equal(await db.platformNotification.count({ where: { recipientId: student.id, kind: "CAMPUS_GRADES" } }), 2);
      assert.ok(await db.virtualCampusAudit.count({ where: { campusId: org.id, actorId: teacher.id, action: "SCHOOL_FINAL_SUBMITTED" } }) >= 3);
    });
    await t.test("published assignments protect submissions and only release finalized feedback",async()=>{
      const deadline = new Date(+now()+60000);
      const closed = createGradeSchoolService({prisma:db,now:()=>deadline});
      const data = {offeringId:offering.id,title:"Written task",heldOn:"2030-02-01",maxScore:10,weight:5,
        instructions:"Explain the solution",deadline:deadline.toISOString()};
      await assert.rejects(school.createSession(other.actor,org.id,"assessments",data),{status:403});
      const {id} = await school.createSession(teacher.actor,org.id,"assessments",data);
      const input = {assessmentId:id,answer:"Private solution"};
      await assert.rejects(school.answer(second.actor,r1.id,input),{status:403});
      await assert.rejects(school.answer(guardian.actor,r1.id,input),{status:403});
      await Promise.all([1,2].map(()=>school.answer(student.actor,r1.id,input)));
      const [task] = (await school.learnerReport(student.actor,r1.id)).assignments;
      assert.equal(task.closed,false);
      assert.deepEqual(task.attempts.map(a=>a.revision),[2,1]);
      assert.deepEqual((await school.learnerReport(second.actor,r2.id)).assignments[0].attempts,[]);
      assert.equal((await school.subject(teacher.actor,org.id,offering.id)).assessments.find(a=>a.id===id).attempts.length,2);
      await assert.rejects(db.gradeSchoolAttempt.delete({where:{id:task.attempts[0].id}}),/immutable/);
      await assert.rejects(closed.answer(student.actor,r1.id,input),{status:409});
      const draft = {expectedVersion:1,finalize:false,records:[{registrationId:r1.id,score:8,feedback:"Well reasoned"},{registrationId:r2.id,score:0}]};
      await assert.rejects(school.submit(teacher.actor,org.id,"assessments",id,draft),{status:409});
      await closed.submit(teacher.actor,org.id,"assessments",id,draft);
      assert.equal(JSON.stringify(await closed.learnerReport(student.actor,r1.id)).includes("Well reasoned"),false);
      await closed.submit(teacher.actor,org.id,"assessments",id,{...draft,expectedVersion:2,finalize:true});
      assert.equal(JSON.stringify(await closed.learnerReport(student.actor,r1.id)).includes("Well reasoned"),true);
      assert.equal(JSON.stringify(await closed.learnerReport(second.actor,r2.id)).includes("Well reasoned"),false);
    });
    await t.test("institutional statements, payment races, receipts, consent and HTTP isolation", async () => {
      const engine = "GRADE_SCHOOL", scope = { engine };
      const change = (body, actor = owner.actor, id = org.id) => campus.financeChange(actor, id, { engine, requestKey: randomUUID(), ...body });
      const platform = () => db.billingLedgerEntry.count();
      const count = await platform();
      const fee = await change({ action: "SCHEDULE", periodId: period.id, effective: "2030-01-01", until: "2030-05-01",
        currency: "LRD", lines: [{ kind: "TUITION", label: "Tuition", cents: "10001" }, { kind: "OTHER", label: "Lab", cents: "2" }] });
      const issue = { action: "ISSUE", requestKey: randomUUID(), username: student.username, due: "2030-02-28", parentId: fee.id };
      const invoice = await change(issue);
      assert.deepEqual(await change(issue), invoice);
      const notices = await db.platformNotification.findMany({ where: { eventKey: "institutional:" + invoice.id } });
      assert.deepEqual(notices.map(n => [n.recipientId, n.title, n.href]), [[student.id, "Your institutional statement has been updated.", "/learning?view=campus"]]);
      await assert.rejects(change(issue, owner.actor, abroad.id), { status: 403 });
      await assert.rejects(change({ ...issue, due: "2030-03-01" }), { status: 409 });
      const personal = async (who = student, query = scope) => (await campus.personalFinance(who.actor, org.id, query)).invoices;
      assert.deepEqual(await personal(second), []);
      const future = { action: "SCHEDULE", periodId: later.id, effective: "2030-01-01", until: "2030-05-01",
        currency: "LRD", lines: [{ kind: "TUITION", label: "Updated tuition", cents: "29999" }] };
      await assert.rejects(change(future, owner.actor, abroad.id), { status: 403 });
      const futureFee = await change(future);
      await assert.rejects(change({ ...issue, requestKey: randomUUID(), parentId: futureFee.id }), { status: 403 });
      const otherClass = await cfg("classes", { name: "Other class" });
      const wrongProgram = await change({ ...future, periodId: period.id, programId: otherClass.id });
      await assert.rejects(change({ ...issue, requestKey: randomUUID(), parentId: wrongProgram.id }), { status: 403 });
      const revised = { ...future, periodId: period.id, lines: [{ kind: "TUITION", label: " TUITION ", cents: "12000" }] };
      await assert.rejects(change({ ...revised, lines: [...revised.lines, ...revised.lines] }), { status: 409 });
      const replacement = await change(revised);
      await assert.rejects(change({ ...issue, requestKey: randomUUID(), parentId: replacement.id }), { status: 409 });
      assert.equal((await personal())[0].outstanding, "10003");
      const pay = { action: "PAYMENT", parentId: invoice.id, reference: "test01", cents: "6002", requestKey: randomUUID() };
      await assert.rejects(change(pay, teacher.actor), { status: 403 });
      for (const cents of ["0", "-1", "0.1", 0.1]) await assert.rejects(change({ ...pay, cents }), { status: 400 });
      const race = [pay, { ...pay, reference: "test02", requestKey: randomUUID() }];
      const results = await Promise.allSettled(race.map(p => change(p)));
      assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
      const winner = results.findIndex(r => r.status === "fulfilled");
      const receipt = results[winner].value;
      assert.deepEqual(await change(race[winner]), receipt);
      await assert.rejects(change({ ...race[winner], requestKey: randomUUID(), cents: "1" }), { status: 409 });
      const [partial] = await personal();
      assert.equal(partial.outstanding, "4001");
      assert.equal(partial.periodId, period.id);
      assert.equal(partial.term, "First semester");
      assert.equal(partial.entries[0].id, receipt.id);
      assert.equal(partial.entries[0].reference, undefined);
      await assert.rejects(db.institutionalEntry.update({ where: receipt, data: { cents: 1n } }), /immutable/);
      async function financeOfficer(name) {
        const officer = await account(name);
        await db.organizationMembership.create({ data: { organizationId: org.id, accountId: officer.id, role: "STAFF",
          permissions: ["organization.campus.billing.manage"] } });
        return officer.actor;
      }
      const reviewer = await financeOfficer("reviewer"), supervisor = await financeOfficer("supervisor");
      const reverse = { action: "REVERSE", requestKey: randomUUID(), parentId: receipt.id, reason: "Duplicate deposit" };
      await assert.rejects(change(reverse), { status: 400 });
      reverse.evidence = "Deposit log 4";
      const request = await change(reverse);
      assert.deepEqual(await change(reverse), request);
      await assert.rejects(change({ ...reverse, evidence: "Different" }), { status: 409 });
      await assert.rejects(db.virtualCampusAudit.delete({ where: request }), /immutable/);
      assert.equal((await personal())[0].outstanding, "4001");
      const approve = { action: "REVIEW", decision: "APPROVE", parentId: request.id, reason: "Matched deposit log", requestKey: randomUUID() };
      await assert.rejects(change(approve), { status: 403 });
      await assert.rejects(change(approve, teacher.actor), { status: 403 });
      const [first, retry] = await Promise.all([change(approve, reviewer), change(approve, reviewer)]);
      assert.deepEqual(first, retry);
      await assert.rejects(change({ ...approve, requestKey: randomUUID() }, supervisor), { status: 409 });
      assert.equal((await personal())[0].outstanding, "10003");
      const credit = { action: "CREDIT", parentId: invoice.id, cents: "3", reason: "Correction", evidence: "Memo 1" };
      const declined = await change(credit, reviewer);
      const reject = { ...approve, requestKey: randomUUID(), parentId: declined.id, decision: "REJECT", reason: "Wrong memo" };
      await assert.rejects(change(reject), { status: 403 });
      await change(reject, supervisor);
      assert.equal((await personal())[0].outstanding, "10003");
      const adjustment = await change({ ...credit, evidence: "Memo 2" });
      await change({ ...approve, requestKey: randomUUID(), parentId: adjustment.id }, reviewer);
      await change({ action: "PAYMENT", parentId: invoice.id, cents: "10000", reference: "final" });
      assert.equal((await personal())[0].status, "SETTLED");
      await assert.rejects(change({ action: "CANCEL", parentId: invoice.id, reason: "Invalid", evidence: "Memo 3" }), { status: 409 });
      const extraFee = await change({ ...revised, lines: [{ kind: "OTHER", label: "Materials", cents: "500" }] });
      const addOn = { ...issue, requestKey: randomUUID(), parentId: extraFee.id };
      const extra = await change(addOn);
      const cancellation = await change({ action: "CANCEL", parentId: extra.id, reason: "Materials returned", evidence: "Return 4" });
      await assert.rejects(change({ ...addOn, requestKey: randomUUID() }), { status: 409 });
      await change({ ...approve, requestKey: randomUUID(), parentId: cancellation.id }, reviewer);
      assert.equal((await personal()).find(i => i.id === extra.id).status, "CANCELLED");
      const reissue = await change({ ...addOn, requestKey: randomUUID() });
      assert.notEqual(reissue.id, extra.id);
      const tomorrow = new Date("2030-02-02T00:00:00Z");
      const nextDay = createCampusService({ prisma: db, now: () => tomorrow });
      for (const actor of [supervisor, reviewer]) await db.session.update({ where: { id: actor.sessionId }, data: { mfaVerifiedAt: tomorrow } });
      const [daily] = (await nextDay.financeOverview(supervisor, org.id, scope)).collections;
      assert.equal(daily.cancellations, 1);
      assert.deepEqual(daily.totals.LRD, { PAYMENT: "16002", REVERSE: "6002", CREDIT: "3" });
      const close = { engine, requestKey: randomUUID(), action: "CLOSE", day: daily.day, snapshot: daily.snapshot, reason: "Balanced", evidence: "Batch 4" };
      await assert.rejects(nextDay.financeChange(reviewer, org.id, close), { status: 403 });
      await assert.rejects(nextDay.financeChange(supervisor, org.id, { ...close, snapshot: "0".repeat(64) }), { status: 409 });
      const closed = await nextDay.financeChange(supervisor, org.id, close);
      assert.deepEqual(await nextDay.financeChange(supervisor, org.id, close), closed);
      assert.equal((await nextDay.financeOverview(supervisor, org.id, scope)).collections[0].closedBy, supervisor.accountId);
      assert.equal(await platform(), count);
      const sponsor = await account("sponsor");
      const relationship = await school.linkGuardian(owner.actor, org.id, { studentId: r1.studentId, username: sponsor.username, relationship: "Sponsor" });
      await school.guardianDecision(sponsor.actor, relationship.id, { expectedVersion: 1, decision: "CONFIRM" });
      const sponsorLink = (await school.guardianRequests(sponsor.actor)).items.find(item => item.id === relationship.id);
      assert.deepEqual(sponsorLink.registrations, []);
      await assert.rejects(school.learnerReport(sponsor.actor, r1.id, true), { status: 403 });
      const query = { engine, linkId: relationship.id };
      const grant = { ...query, action: "GRANT", requestKey: randomUUID(), expires: "2030-02-01T12:01:00Z" };
      await assert.rejects(personal(sponsor, query), { status: 403 });
      await assert.rejects(campus.financeConsent(second.actor, org.id, grant), { status: 403 });
      const permission = await campus.financeConsent(student.actor, org.id, grant);
      const shared = await personal(sponsor, query);
      assert.deepEqual(shared.map(i => i.id).sort(), [invoice.id, extra.id, reissue.id].sort());
      assert.doesNotMatch(JSON.stringify(shared), /Deposit log|Batch 4|Memo 2|Matched deposit|Return 4/);
      await assert.rejects(school.learnerReport(sponsor.actor, r1.id, true), { status: 403 });
      await assert.rejects(personal(guardian, query), { status: 403 });
      const laterService = createCampusService({ prisma: db, now: () => new Date(grant.expires) });
      await assert.rejects(laterService.personalFinance(sponsor.actor, org.id, query), { status: 403 });
      await campus.financeConsent(student.actor, org.id, { engine, requestKey: randomUUID(), action: "REVOKE", parentId: permission.id });
      await assert.rejects(personal(sponsor, query), { status: 403 });
      await campus.financeConsent(student.actor, org.id, { ...grant, requestKey: randomUUID() });
      await school.guardianDecision(sponsor.actor, relationship.id, { expectedVersion: 2, decision: "REVOKE" });
      await assert.rejects(personal(sponsor, query), { status: 403 });
      const app = express();
      app.use(express.json(), createCampusRoutes({ campus, sessions: createSessionService({ prisma: db, now }),
        clientUrl: "http://localhost:5173", nodeEnv: "test", isEnabledFor: id => id === org.id }));
      app.use((error, req, res, next) => res.status(error.status || 500).end());
      const server = app.listen(0, "127.0.0.1");
      try {
        await new Promise(resolve => server.once("listening", resolve));
        const base = "http://127.0.0.1:" + server.address().port + "/organization-workspace/" + org.id + "/campus/institutional-finance";
        const get = (user, suffix = "") => fetch(base + suffix + "?engine=" + engine, { headers: { cookie: "brightway_session=" + user.token } });
        assert.equal((await get(student)).status, 403);
        const response = await get(owner);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("cache-control"), "no-store");
        const overview = (await response.json()).data;
        assert.deepEqual(overview.invoices.map(i => i.id).sort(), [invoice.id, extra.id, reissue.id].sort());
        assert.equal(overview.requests.filter(r => r.decision === "APPROVE").length, 3);
        assert.equal(overview.requests.filter(r => r.decision === "REJECT").length, 1);
        assert.equal((await get(student, "/statement")).status, 200);
      } finally { server.close(); }
    });
    await t.test("registrar repeats and transfers use the last activated placement without auto-activation", async () => {
      const cl = await cfg("classes", { name: "Grade 9" });
      const source = await cfg("sections", { classId: cl.id, name: "North", capacity: 2 });
      const destination = await cfg("sections", { classId: cl.id, name: "South", capacity: 1 });
      const local = (person, sectionId, periodId) => ({ username: person.username, sectionId, periodId, electiveIds: [] });
      const transfer = { ...local(outsider, destination.id, later.id), source: "RETURNING", progression: "TRANSFER" };
      const repeat = { ...local(guardian, source.id, later.id), source: "RETURNING", progression: "REPEAT" };
      for (const person of [outsider, guardian]) {
        const prior = await school.register(owner.actor, org.id, { ...local(person, source.id, period.id), source: "DIRECT" });
        if (person === outsider) await assert.rejects(school.register(owner.actor, org.id, transfer), { status: 400 });
        await school.changeStatus(owner.actor, org.id, "registration", prior.id, { expectedVersion: 1, status: "ACTIVE" });
      }
      await assert.rejects(school.register(owner.actor, org.id, { ...transfer, sectionId: source.id }), { status: 400 });
      await assert.rejects(school.register(owner.actor, org.id, { ...repeat, sectionId: section.id }), { status: 400 });
      const moved = await school.register(owner.actor, org.id, transfer);
      assert.equal((await school.register(owner.actor, org.id, transfer)).id, moved.id);
      await assert.rejects(school.register(owner.actor, org.id, { ...transfer, username: guardian.username }), { status: 409 });
      const retained = await school.register(owner.actor, org.id, repeat);
      for (const row of [moved, retained]) {
        assert.equal(row.previousPeriodId, period.id);
        assert.equal(row.status, "PRE_REGISTERED");
        await assert.rejects(db.gradeSchoolRegistration.update({ where: { id: row.id }, data: { previousPeriodId: null } }), /immutable/);
      }
      assert.equal(moved.progression, "TRANSFER");
      assert.equal(retained.progression, "REPEAT");
      await assert.rejects(school.learnerReport(outsider.actor, moved.id), { status: 403 });
      await school.changeStatus(owner.actor, org.id, "registration", moved.id, { expectedVersion: 1, status: "ACTIVE" });
      assert.equal((await school.learnerReport(outsider.actor, moved.id)).registration.id, moved.id);
    });
    await t.test("suspension revokes student access",async()=>{
      const member = await db.gradeSchoolStudent.findUnique({ where: { id: r1.studentId } });
      await school.changeStatus(owner.actor, org.id, "student", member.id, { expectedVersion: member.version, status: "SUSPENDED" });
      await assert.rejects(school.learnerReport(student.actor, r1.id), { status: 403 });
      assert.equal((await school.staffReport(owner.actor, org.id, r1.id)).subjects.find(r => r.offering.id === offering.id).grade.percent, 87.62);
      await school.changeStatus(owner.actor, org.id, "student", member.id, { expectedVersion: member.version + 1, status: "ACTIVE" });
      const former = await school.changeStatus(owner.actor, org.id, "student", member.id, { expectedVersion: member.version + 2, status: "FORMER" });
      await assert.rejects(school.learnerReport(student.actor, r1.id), { status: 403 });
      await assert.rejects(school.changeStatus(teacher.actor, org.id, "student", member.id, { expectedVersion: former.version, status: "ACTIVE" }), { status: 403 });
      await school.changeStatus(owner.actor, org.id, "student", member.id, { expectedVersion: former.version, status: "ACTIVE" });
      assert.equal((await school.learnerReport(student.actor, r1.id)).registration.id, r1.id);
    });
    await t.test("current staff revocation, Campus pausing and verified-operation loss immediately close access", async () => {
      await db.organizationMembership.updateMany({ where: { organizationId: org.id, accountId: teacher.id }, data: { enabled: false } });
      await assert.rejects(school.subject(teacher.actor, org.id, offering.id), { status: 403 });
      await db.organizationMembership.updateMany({ where: { organizationId: org.id, accountId: teacher.id }, data: { enabled: true } });
      await campus.pause(owner.actor, org.id, { expectedVersion: 4 });
      await assert.rejects(school.subject(teacher.actor, org.id, offering.id), { status: 409 });
      await assert.rejects(school.learnerReport(student.actor, r1.id), { status: 403 });
      await campus.resume(owner.actor, org.id, { expectedVersion: 5 });
      await db.organizationOperatingLocation.updateMany({ where: { organizationId: org.id }, data: { countryCode: "GH" } });
      await assert.rejects(school.setup(owner.actor, org.id), { status: 409 });
      await assert.rejects(school.learnerReport(student.actor, r1.id), { status: 403 });
    });
  } finally {
    await clearCampusFoundation(db, organizations);
    await clearBilling(db, organizations);
    await db.$transaction(async tx=>{
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
      await tx.gradeSchoolAttempt.deleteMany({where:{campusId:{in:organizations}}});
    });
    for (const model of ["gradeSchoolScore", "gradeSchoolAttendanceRecord", "gradeSchoolAssessment", "gradeSchoolAttendance", "gradeSchoolSchedule", "gradeSchoolElective", "gradeSchoolGuardian", "gradeSchoolRegistration", "gradeSchoolOffering", "gradeSchoolStudent", "gradeSchoolPeriod", "gradeSchoolSection", "gradeSchoolSubject", "gradeSchoolClass", "gradeSchoolYear", "virtualCampusAudit", "campusAnnouncement"]) await db[model].deleteMany({ where: { campusId: { in: organizations } } });
    await db.virtualCampus.deleteMany({ where: { organizationId: { in: organizations } } });
    await db.admissionApplication.deleteMany({ where: { applicantId: { in: accounts } } });
    await db.admissionCycle.deleteMany({ where: { organizationId: { in: organizations } } });
    await db.program.deleteMany({ where: { organizationId: { in: organizations } } });
    await db.platformNotification.deleteMany({ where: { recipientId: { in: accounts } } });
    await db.organizationMembership.deleteMany({ where: { organizationId: { in: organizations } } });
    await db.organizationOperatingLocation.deleteMany({ where: { organizationId: { in: organizations } } });
    await clearOrganizationProfiles(db, organizations);
    await db.organization.deleteMany({ where: { id: { in: organizations } } });
    await db.organizationRequest.deleteMany({ where: { id: { in: requests } } });
    await db.session.deleteMany({ where: { accountId: { in: accounts } } });
    await db.mfaFactor.deleteMany({ where: { accountId: { in: accounts } } });
    await db.account.deleteMany({ where: { id: { in: accounts } } });
    await db.person.deleteMany({ where: { id: { in: people } } });
    if (oldProduct) await db.productAvailability.update({ where: productWhere, data: { enabled: oldProduct.enabled } });
    else await db.productAvailability.deleteMany({ where: { product: "VIRTUAL_CAMPUS", countryCode: "LR" } });
    await db.$disconnect();
  }
});

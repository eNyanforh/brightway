import { checkRegistrar } from "../test-support/registrar-boundary.js";
import { clearCampusFoundation } from "../test-support/campus-cleanup.js";
import { clearBilling } from "../test-support/billing-cleanup.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createTvetService } from "../src/modules/tvet/tvet.service.js";
import { createOrganizationService } from "../src/modules/organizations/organization.service.js";
import { createCampusService } from "../src/modules/campus/campus.service.js";
import { seedOrganizationProfile, clearOrganizationProfiles } from "../test-support/organization-profile-seed.js";

test("Sprint 11 SQL: TVET enrolment, competencies, completion and certificates", {
  skip: !process.env.TEST_DATABASE_URL && "Requires a migrated isolated TEST_DATABASE_URL"
}, async t => {
  const { PrismaClient } = await import("@prisma/client");
  const { PrismaPg } = await import("@prisma/adapter-pg");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.TEST_DATABASE_URL }), transactionOptions: { timeout: 15000, maxWait: 10000 } });
  const now = () => new Date("2030-02-01T12:00:00Z"), school = createTvetService({ prisma: db, now }), campus = createCampusService({ prisma: db, now });
  const accounts = [], people = [], organizations = [], requests = [];
  const productWhere = { product_countryCode: { product: "VIRTUAL_CAMPUS", countryCode: "LR" } }, oldProduct = await db.productAvailability.findUnique({ where: productWhere });
  async function account(label) {
    const username = "sch_" + label + "_" + randomUUID().slice(0, 8);
    const a = await db.account.create({ data: { username, email: username + "@example.invalid", emailVerifiedAt: now(), passwordHash: "synthetic", person: { create: { firstName: "Synthetic", lastName: label } } } });
    accounts.push(a.id); people.push(a.personId);
    await db.mfaFactor.create({ data: { accountId: a.id, enabled: true, encryptedSecret: "test-only", windowStart: now(), version: 1 } });
    const session = await db.session.create({ data: { accountId: a.id, tokenHash: randomUUID(), expiresAt: new Date("2031-01-01"), mfaVersion: 1, mfaVerifiedAt: now() } });
    return { ...a, actor: { accountId: a.id, sessionId: session.id } };
  }
  async function organization(owner) {
    const name = "Synthetic School " + randomUUID().slice(0, 8), assignedAgentId = accounts.find(id => id !== owner.id), decidedById = accounts.find(id => id !== owner.id && id !== assignedAgentId);
    const request = await db.organizationRequest.create({ data: { applicantId: owner.id, assignedAgentId, decidedById, decidedAt: now(), version: 4, idempotencyKey: randomUUID(), inputHash: "b".repeat(64), fingerprint: randomUUID(), name, type: "SCHOOL", offersTraining: true, representativeRole: "Administrator", countryCode: "LR", region: "Montserrado", city: "Monrovia", address: "Synthetic test address", status: "APPROVED", targetAt: now() } }); requests.push(request.id);
    const row = await db.organization.create({ data: { requestId: request.id, name, type: "SCHOOL", offersTraining: true, verifiedAt: now(), memberships: { create: { accountId: owner.id, role: "PRIMARY_ADMIN" } }, locations: { create: { countryCode: "LR", region: "Montserrado", city: "Monrovia", address: "Synthetic school operation", verifiedAt: now() } } } }); organizations.push(row.id);
    await seedOrganizationProfile(db, row.id, now());
    await campus.setup(owner.actor, row.id, { engine: "TVET", displayName: name, contactEmail: null, expectedVersion: 0 });
    await campus.activate(owner.actor, row.id, { expectedVersion: 1 });
    return row;
  }
  const tvet=school;
  let parent;
  let owner,teacher,other,student,second,guardian,outsider,org,abroad,p,i,sec,m1,m2,a1,a2,score,practical,e1,e2,link,att,cert,admission;
  try {
    await db.productAvailability.upsert({where:productWhere,create:{product:"VIRTUAL_CAMPUS",countryCode:"LR",enabled:true},update:{enabled:true}});
    owner=await account("owner");teacher=await account("teacher");other=await account("other");student=await account("student");second=await account("second");guardian=await account("sponsor");outsider=await account("outsider");org=await organization(owner);abroad=await organization(owner);
    for(const a of [teacher,other])await db.organizationMembership.create({data:{organizationId:org.id,accountId:a.id,role:"STAFF",permissions:["organization.campus.teach"]}});
    const cfg=(kind,data,target=org.id)=>tvet.configure(owner.actor,target,kind,data),start=async intake=>tvet.start(owner.actor,org.id,intake.id,{expectedVersion:(await db.tvetIntake.findUnique({where:{id:intake.id}})).version});
    await t.test("tenant and instructor isolation, institution fees and private admission selection",async()=>{
      await assert.rejects(tvet.configure(teacher.actor,org.id,"programs",{name:"Denied",feeMinor:0,currency:"USD"}),{status:403});await assert.rejects(tvet.setup(outsider.actor,org.id),{status:403});
      const discover=await db.program.create({data:{organizationId:org.id,authorId:owner.id,requestKey:randomUUID(),inputHash:"b".repeat(64),title:"Mechanics",description:"Synthetic program",type:"TVET",duration:"3 months",field:"Mechanics",studyMode:"IN_PERSON",countryCode:"LR",location:"Monrovia",requirements:"Synthetic",status:"PUBLISHED"}});
      const cycle=await db.admissionCycle.create({data:{organizationId:org.id,programId:discover.id,authorId:owner.id,requestKey:randomUUID(),inputHash:"b".repeat(64),title:"January admissions",opensAt:new Date("2029-10-01"),deadline:new Date("2029-12-31"),questions:[],status:"CLOSED"}});admission=await db.admissionApplication.create({data:{applicantId:second.id,cycleId:cycle.id,status:"ACCEPTED",answers:{private:"Never expose application answers"}}});
      p=await cfg("programs",{name:"Mechanics",feeMinor:45050,currency:"USD",discoverProgramId:discover.id});i=await cfg("intakes",{programId:p.id,name:"January 2030",startsOn:"2030-01-01",endsOn:"2030-03-31",minimumAttendance:50});sec=await cfg("sections",{intakeId:i.id,name:"A",capacity:2});m1=await cfg("modules",{programId:p.id,name:"Safety",required:true});m2=await cfg("modules",{programId:p.id,name:"Engine repair",required:true});
      await assert.rejects(cfg("intakes",{programId:p.id,name:"Foreign",startsOn:"2030-01-01",endsOn:"2030-03-31"},abroad.id),{status:404});await assert.rejects(db.tvetIntake.create({data:{campusId:abroad.id,programId:p.id,name:"Foreign SQL",startsOn:new Date("2030-01-01"),endsOn:new Date("2030-03-31")}}),{code:"P2003"});assert.equal(p.feeMinor,45050);
      const accepted=await tvet.admissions(owner.actor,org.id,{intakeId:i.id});assert.equal(accepted.items[0].id,admission.id);assert.doesNotMatch(JSON.stringify(accepted),/Never expose|answers|profileSnapshot/);
    });
    await t.test("scoped assignments, conflicting schedules, required assessments and stale intake starts",async()=>{
      a1=await tvet.assign(owner.actor,org.id,{intakeId:i.id,sectionId:sec.id,moduleId:m1.id,username:teacher.username});a2=await tvet.assign(owner.actor,org.id,{intakeId:i.id,sectionId:sec.id,moduleId:m2.id,username:other.username});await assert.rejects(tvet.training(other.actor,org.id,a1.id),{status:403});assert.equal((await tvet.setup(teacher.actor,org.id)).assignments.length,1);
      await tvet.schedule(owner.actor,org.id,{assignmentId:a1.id,weekday:1,startsAt:480,endsAt:540,room:"Workshop"});await assert.rejects(tvet.schedule(owner.actor,org.id,{assignmentId:a2.id,weekday:1,startsAt:500,endsAt:560,room:"Other"}),{status:409});await assert.rejects(start(i),{status:409});
      await assert.rejects(tvet.createAssessment(teacher.actor,org.id,{assignmentId:a1.id,title:"Denied",kind:"COMPETENCY",heldOn:"2030-02-01"}),{status:403});score=await tvet.createAssessment(owner.actor,org.id,{assignmentId:a1.id,title:"Safety theory",kind:"SCORE",maxScore:50,passingMark:60,heldOn:"2030-02-01"});practical=await tvet.createAssessment(owner.actor,org.id,{assignmentId:a2.id,title:"Engine practical",kind:"PRACTICAL",heldOn:"2030-02-01"});await assert.rejects(tvet.start(owner.actor,org.id,i.id,{expectedVersion:1}),{status:409});
    });
    await t.test("direct and accepted enrolment races preserve capacity and separate activation",async()=>{
      const input={username:student.username,intakeId:i.id,sectionId:sec.id,source:"DIRECT"};await assert.rejects(tvet.enrol(owner.actor,org.id,{...input,source:"RETURNING"}),{status:400});const pair=await Promise.all([tvet.enrol(owner.actor,org.id,input),tvet.enrol(owner.actor,org.id,input)]);e1=pair[0];assert.equal(e1.id,pair[1].id);
      await checkRegistrar({ db, campus, owner, org, scope: "TVET", account, service: tvet, input, expectedId: e1.id });
      e2=await tvet.enrol(owner.actor,org.id,{username:second.username,intakeId:i.id,sectionId:sec.id,source:"ADMISSION",admissionId:admission.id});await assert.rejects(tvet.enrol(owner.actor,org.id,{...input,username:outsider.username}),{status:409});assert.equal((await tvet.myCampus(student.actor)).items[0].status,"PRE_REGISTERED");await assert.rejects(tvet.learnerReport(student.actor,e1.id),{status:403});await assert.rejects(tvet.status(owner.actor,org.id,"enrolments",e1.id,{expectedVersion:1,status:"ACTIVE"}),{status:409});
      assert.equal((await createOrganizationService({prisma:db,now}).workAccess(student.id,student.actor.sessionId)).hasWork,true);i=await start(i);await cfg("modules",{programId:p.id,name:"Future curriculum",required:true});await assert.rejects(tvet.createAssessment(owner.actor,org.id,{assignmentId:a1.id,title:"Late requirement",kind:"COMPETENCY",heldOn:"2030-02-01"}),{status:409});for(const e of [e1,e2])await tvet.status(owner.actor,org.id,"enrolments",e.id,{expectedVersion:1,status:"ACTIVE"});e1.version=2;e2.version=2;
      await assert.rejects(tvet.status(owner.actor, org.id, "enrolments", e1.id, {
        expectedVersion: 1, status: "ACTIVE",
      }), { status: 409 });
      const transitions = await db.virtualCampusAudit.findMany({ where: {
        campusId: org.id, action: "TVET_STATUS_CHANGED",
        data: { path: ["id"], equals: e1.learnerId },
      } });
      assert.deepEqual(transitions.map(({ actorId, data }) => ({ actorId, data })), [{
        actorId: owner.id, data: { kind: "learners", id: e1.learnerId, from: "PRE_REGISTERED",
          to: "ACTIVE", version: 2, enrolmentId: e1.id },
      }]);
    });
    await t.test("sponsor confirmation and draft attendance remain private",async()=>{
      link=await tvet.linkSupporter(owner.actor,org.id,{learnerId:e1.learnerId,username:guardian.username,relationship:"SPONSOR"});await assert.rejects(tvet.learnerReport(guardian.actor,e1.id,true),{status:403});await assert.rejects(tvet.supporterDecision(owner.actor,link.id,{expectedVersion:1,decision:"CONFIRM"},org.id),{status:403});await assert.rejects(tvet.supporterDecision(outsider.actor,link.id,{expectedVersion:1,decision:"CONFIRM"}),{status:404});
      const relationships = async () => (await tvet.supporters(guardian.actor)).items;
      assert.deepEqual((await relationships())[0].registrations, []);
      const setLearner = status => db.account.update({ where: { id: student.id }, data: { status } });
      await setLearner("SUSPENDED");
      try {
        assert.deepEqual(await relationships(), []);
        await assert.rejects(tvet.supporterDecision(guardian.actor, link.id, { expectedVersion: 1, decision: "CONFIRM" }), { status: 403 });
      } finally { await setLearner("ACTIVE"); }
link=await tvet.supporterDecision(guardian.actor,link.id,{expectedVersion:1,decision:"CONFIRM"});
      const scope = { engine: "TVET", linkId: link.id };
      const sponsored = () => campus.personalFinance(guardian.actor, org.id, scope);
      await assert.rejects(sponsored(), { status: 403 });
      await campus.financeConsent(student.actor, org.id, { ...scope, action: "GRANT", expires: "2030-03-01T00:00:00Z", requestKey: randomUUID() });
      const fee = await campus.financeChange(owner.actor, org.id, { engine: "TVET", action: "SCHEDULE", requestKey: randomUUID(),
        periodId: i.id, effective: "2030-01-01", until: "2030-03-31", programId: p.id, currency: "USD",
        lines: [{ kind: "TUITION", label: "Mechanics", cents: "45050" }] });
      await campus.financeChange(owner.actor, org.id, { engine: "TVET", action: "ISSUE", requestKey: randomUUID(),
        parentId: fee.id, username: student.username, due: "2030-03-31" });
      const [invoice] = (await sponsored()).invoices;
      assert.equal(invoice.outstanding, "45050");
      const officer = await account("cashier");
      const membership = await db.organizationMembership.create({ data: { organizationId: org.id,
        accountId: officer.id, role: "STAFF", permissions: ["organization.campus.billing.manage"] } });
      const payment = { engine: "TVET", action: "PAYMENT", requestKey: randomUUID(),
        parentId: invoice.id, reference: "tvet-001", cents: "1200" };
      const post = (actor, fields = {}) => campus.financeChange(actor, org.id, { ...payment, ...fields });
      await assert.rejects(post(guardian.actor), { status: 403 });
      await assert.rejects(post(officer.actor, { cents: "45051" }), { status: 409 });
      const [receipt, replay] = await Promise.all([post(officer.actor), post(officer.actor)]);
      assert.deepEqual(receipt, replay);
      await assert.rejects(post(officer.actor, { requestKey: randomUUID() }), { status: 409 });
      const statement = (await sponsored()).invoices[0];
      assert.equal(statement.outstanding, "43850");
      assert.deepEqual(statement.entries.map(e => e.id), [receipt.id]);
      for (const key of ["actorId", "reference", "reason"]) assert.ok(!(key in statement.entries[0]));
      const expired = createCampusService({ prisma: db, now: () => new Date("2030-03-01T00:00:00Z") });
      await assert.rejects(expired.personalFinance(guardian.actor, org.id, scope), { status: 403 });
      await db.organizationMembership.update({ where: { id: membership.id }, data: { permissions: [] } });
      await assert.rejects(post(officer.actor), { status: 403 });
      await assert.rejects(campus.financeOverview(officer.actor, org.id, { engine: "TVET" }), { status: 403 });
      assert.equal(await db.virtualCampusAudit.count({ where: { campusId: org.id, actorId: officer.id,
        action: "FINANCE_PAYMENT", data: { path: ["entryId"], equals: receipt.id } } }), 1);
      assert.deepEqual((await relationships())[0].registrations, []);
      await assert.rejects(tvet.learnerReport(guardian.actor, e1.id, true), { status: 403 });
      parent = await account("parent");
      const family = await tvet.linkSupporter(owner.actor, org.id, { learnerId: e1.learnerId, username: parent.username, relationship: "PARENT" });
      await tvet.supporterDecision(parent.actor, family.id, { expectedVersion: family.version, decision: "CONFIRM" });
      assert.deepEqual((await tvet.supporters(parent.actor)).items[0].registrations.map(item => item.id), [e1.id]);
      await setLearner("SUSPENDED");
      try {
        assert.deepEqual(await relationships(), []);
        await assert.rejects(tvet.learnerReport(guardian.actor, e1.id, true), { status: 403 });
        await assert.rejects(sponsored(), { status: 403 });
      } finally { await setLearner("ACTIVE"); }

      att=await tvet.createAttendance(teacher.actor,org.id,{assignmentId:a1.id,heldOn:"2030-02-01",startsAt:480});await assert.rejects(tvet.attendance(teacher.actor,org.id,att.id,{expectedVersion:1,finalize:true,records:[{enrolmentId:e1.id,status:"ABSENT"}]}),{status:400});att=await tvet.attendance(teacher.actor,org.id,att.id,{expectedVersion:1,finalize:false,records:[{enrolmentId:e1.id,status:"ABSENT"},{enrolmentId:e2.id,status:"PRESENT"}]});assert.equal((await tvet.learnerReport(parent.actor,e1.id,true)).attendance.length,0);assert.equal(await db.platformNotification.count({where:{eventKey:{startsWith:"tvet-absence:"},recipientId:guardian.id}}),0);
    });
    await t.test("audit failure rolls attendance back and competing finalization sends one alert",async()=>{
      const recipients = [guardian.id, parent.id]; // confirmed sponsor and parent
      {
        const relationship = "GUARDIAN";
        const person = await account(relationship.toLowerCase());
        const invitation = await tvet.linkSupporter(owner.actor, org.id, { learnerId: e1.learnerId, username: person.username, relationship });
        await tvet.supporterDecision(person.actor, invitation.id, { expectedVersion: invitation.version, decision: "CONFIRM" });
        recipients.push(person.id);
      }
      const pending = await account("pending");
      await tvet.linkSupporter(owner.actor, org.id, { learnerId: e1.learnerId, username: pending.username, relationship: "PARENT" });
      const alerts = () => db.platformNotification.findMany({ where: { eventKey: { startsWith: "tvet-absence:" + att.id + ":" } }, select: { recipientId: true } });
      assert.deepEqual(await alerts(), []);
      const body={expectedVersion:att.version,finalize:true,records:[{enrolmentId:e1.id,status:"ABSENT"},{enrolmentId:e2.id,status:"PRESENT"}]},failing=new Proxy(db,{get(target,key){if(key==="$transaction")return fn=>db.$transaction(real=>fn(new Proxy(real,{get(tx,name){if(name==="virtualCampusAudit")return {create:async()=>{throw Error("Audit unavailable");}};return tx[name];}})));const v=target[key];return typeof v==="function"?v.bind(target):v;}});
      await assert.rejects(createTvetService({prisma:failing,now}).attendance(teacher.actor,org.id,att.id,body),/Audit unavailable/);assert.equal((await db.tvetAttendance.findUnique({where:{id:att.id}})).status,"DRAFT");const pair=await Promise.allSettled([tvet.attendance(teacher.actor,org.id,att.id,body),tvet.attendance(teacher.actor,org.id,att.id,body)]);assert.equal(pair.filter(r=>r.status==="fulfilled").length,1);assert.equal(await db.platformNotification.count({where:{eventKey:{startsWith:"tvet-absence:"},recipientId:guardian.id}}),1);await assert.rejects(db.tvetAttendance.update({where:{id:att.id},data:{version:{increment:1}}}));
      assert.deepEqual((await alerts()).map(row => row.recipientId).sort(), recipients.sort());
    });
    await t.test("written training work stays scoped and preserves attempts outside the competency history",async()=>{
      const deadline=new Date(+now()+60000);
      const closed=createTvetService({prisma:db,now:()=>deadline});
      const task=await tvet.createAssessment(teacher.actor,org.id,{assignmentId:a1.id,title:"Workshop notes",
        kind:"PRACTICAL",required:false,heldOn:"2030-02-01",instructions:"Explain the checklist",deadline:deadline.toISOString()});
      const input={assessmentId:task.id,answer:"My private work"};
      await assert.rejects(tvet.answer(guardian.actor,e1.id,input),{status:403});
      await assert.rejects(tvet.answer(second.actor,e1.id,input),{status:403});
      await Promise.all([1,2].map(()=>tvet.answer(student.actor,e1.id,input)));
      const [work]=(await tvet.learnerReport(student.actor,e1.id)).writtenWork;
      assert.deepEqual(work.attempts.map(a=>a.revision),[2,1]);
      assert.equal((await tvet.learnerReport(parent.actor,e1.id,true)).writtenWork,undefined);
      await assert.rejects(tvet.learnerReport(guardian.actor, e1.id, true), { status: 403 });
      assert.equal(JSON.stringify(await tvet.learnerReport(second.actor,e2.id)).includes(input.answer),false);
      assert.equal((await tvet.training(teacher.actor,org.id,a1.id)).assessments.find(a=>a.id===task.id).submissions.length,2);
      await assert.rejects(db.tvetSubmission.delete({where:{id:work.attempts[0].id}}),/immutable/);
      await assert.rejects(closed.answer(student.actor,e1.id,input),{status:409});
      const result={attempt:1,expectedVersion:0,heldOn:"2030-02-01",finalize:true,outcome:"COMPETENT",feedback:"Clear notes"};
      await assert.rejects(tvet.result(teacher.actor,org.id,task.id,e1.id,result),{status:409});
      await closed.result(teacher.actor,org.id,task.id,e1.id,result);
      assert.equal((await closed.learnerReport(student.actor,e1.id)).progress.assessments.find(a=>a.id===task.id).attempts[0].feedback,"Clear notes");
    });
    await t.test("numeric result drafts are hidden and final scores derive outcomes",async()=>{const input={attempt:1,expectedVersion:0,heldOn:"2030-02-01",finalize:false,score:40};await assert.rejects(tvet.result(other.actor,org.id,score.id,e1.id,input),{status:403});await assert.rejects(tvet.result(teacher.actor,org.id,score.id,e1.id,{...input,score:51}),{status:400});const draft=await tvet.result(teacher.actor,org.id,score.id,e1.id,input);assert.equal((await tvet.learnerReport(student.actor,e1.id)).progress.assessments.find(a=>a.id===score.id).attempts.length,0);const final=await tvet.result(teacher.actor,org.id,score.id,e1.id,{...input,expectedVersion:draft.version,finalize:true});assert.equal(final.outcome,"COMPETENT");await assert.rejects(db.tvetResult.update({where:{id:final.id},data:{feedback:"Tampered"}}));});
    await t.test("Not Yet Competent results allow sequential retakes while retaining history",async()=>{const input={attempt:1,expectedVersion:0,heldOn:"2030-02-01",finalize:true,outcome:"NOT_YET_COMPETENT"};await tvet.result(other.actor,org.id,practical.id,e1.id,input);await assert.rejects(tvet.result(other.actor,org.id,practical.id,e1.id,{...input,attempt:3,outcome:"COMPETENT"}),{status:409});await tvet.result(other.actor,org.id,practical.id,e1.id,{...input,attempt:2,outcome:"COMPETENT"});const r=await tvet.learnerReport(student.actor,e1.id);assert.equal(r.progress.assessments.find(a=>a.id===practical.id).attempts.length,2);assert.equal(r.progress.blockers.some(b=>b.includes("Future curriculum")),false);await assert.rejects(tvet.complete(owner.actor,org.id,e1.id,{expectedVersion:2}),{status:409});});
    await t.test("completion requires attendance; certificates are unique immutable snapshots with reasoned revocation",async()=>{const a=await tvet.createAttendance(teacher.actor,org.id,{assignmentId:a1.id,heldOn:"2030-02-01",startsAt:600});await tvet.attendance(teacher.actor,org.id,a.id,{expectedVersion:1,finalize:true,records:[{enrolmentId:e1.id,status:"PRESENT"},{enrolmentId:e2.id,status:"EXCUSED"}]});e1=await tvet.complete(owner.actor,org.id,e1.id,{expectedVersion:2});assert.equal(e1.status,"COMPLETED");const input={expectedVersion:e1.version,title:"Certificate of Competence"},pair=await Promise.all([tvet.issueCertificate(owner.actor,org.id,e1.id,input),tvet.issueCertificate(owner.actor,org.id,e1.id,input)]);cert=pair[0];assert.equal(cert.id,pair[1].id);await assert.rejects(db.tvetCertificate.update({where:{id:cert.id},data:{title:"Tampered"}}));cert=await tvet.revokeCertificate(owner.actor,org.id,cert.id,{expectedVersion:1,reason:"Institution corrected award."});assert.ok(cert.revokedAt);assert.equal((await tvet.learnerReport(student.actor,e1.id)).enrolment.certificate.number,cert.number);});
    await t.test("sponsor revocation, membership suspension and current instructor MFA are enforced",async()=>{await tvet.supporterDecision(guardian.actor,link.id,{expectedVersion:link.version,decision:"REVOKE"});await assert.rejects(tvet.learnerReport(guardian.actor,e1.id,true),{status:403});const member=await db.tvetLearner.findUnique({where:{id:e1.learnerId}}),suspended=await tvet.status(owner.actor,org.id,"learners",member.id,{expectedVersion:member.version,status:"SUSPENDED"});await assert.rejects(tvet.learnerReport(student.actor,e1.id),{status:403});await tvet.status(owner.actor,org.id,"learners",member.id,{expectedVersion:suspended.version,status:"ACTIVE"});await db.mfaFactor.update({where:{accountId:teacher.id},data:{version:2}});await assert.rejects(tvet.createAttendance(teacher.actor,org.id,{assignmentId:a1.id,heldOn:"2030-02-01",startsAt:700}),{status:403});await db.mfaFactor.update({where:{accountId:teacher.id},data:{version:1}});await assert.rejects(tvet.staffReport(owner.actor,abroad.id,e1.id),{status:404});});
    await t.test("staff announcements and paused or ineligible Campuses never disclose learner records",async()=>{const staff=await campus.publish(owner.actor,org.id,{requestKey:randomUUID(),title:"Private staff",body:"Internal planning"}),all=await campus.publish(owner.actor,org.id,{requestKey:randomUUID(),title:"Training safety",body:"Bring protective equipment",audience:"CAMPUS"});assert.equal(await db.platformNotification.count({where:{recipientId:second.id,eventKey:{endsWith:staff.id}}}),0);assert.equal(await db.platformNotification.count({where:{recipientId:second.id,eventKey:{endsWith:all.id}}}),1);assert.deepEqual((await tvet.learnerReport(second.actor,e2.id)).announcements.map(a=>a.id),[all.id]);await db.productAvailability.update({where:productWhere,data:{enabled:false}});await assert.rejects(tvet.setup(owner.actor,org.id),{status:409});await assert.rejects(tvet.learnerReport(student.actor,e1.id),{status:403});await db.productAvailability.update({where:productWhere,data:{enabled:true}});await db.virtualCampus.update({where:{organizationId:org.id},data:{status:"PAUSED"}});await assert.rejects(tvet.training(teacher.actor,org.id,a1.id),{status:409});await db.virtualCampus.update({where:{organizationId:org.id},data:{status:"ACTIVE"}});await db.organizationOperatingLocation.updateMany({where:{organizationId:org.id},data:{countryCode:"GH"}});await assert.rejects(tvet.learnerReport(student.actor,e1.id),{status:403});await db.organizationOperatingLocation.updateMany({where:{organizationId:org.id},data:{countryCode:"LR"}});});
    await t.test("module-free whole-intake training and returning enrolment reuse one membership",async()=>{const p2=await cfg("programs",{name:"Welding",feeMinor:0,currency:"LRD"}),i2=await cfg("intakes",{programId:p2.id,name:"February",startsOn:"2030-02-01",endsOn:"2030-02-28"}),s2=await cfg("sections",{intakeId:i2.id,name:"Workshop",capacity:3}),a=await tvet.assign(owner.actor,org.id,{intakeId:i2.id,username:teacher.username});await tvet.createAssessment(owner.actor,org.id,{assignmentId:a.id,title:"Safe weld",kind:"COMPETENCY",heldOn:"2030-02-01"});await start(i2);const returned=await tvet.enrol(owner.actor,org.id,{username:student.username,intakeId:i2.id,sectionId:s2.id,source:"RETURNING"});assert.equal(returned.learnerId,e1.learnerId);assert.equal(await db.tvetLearner.count({where:{campusId:org.id,accountId:student.id}}),1);});
  } finally {
    await clearCampusFoundation(db, organizations);
    await clearBilling(db, organizations);
    await db.$transaction(async tx=>{
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
      await tx.tvetSubmission.deleteMany({where:{campusId:{in:organizations}}});
    });
    for(const name of ["tvetCertificate","tvetResult","tvetAttendanceRecord","tvetAttendance","tvetAssessment","tvetSchedule","tvetSupporter","tvetEnrolment","tvetAssignment","tvetSection","tvetModule","tvetIntake","tvetLearner","tvetProgram","campusAnnouncement","virtualCampusAudit"])await db[name].deleteMany({where:{campusId:{in:organizations}}});
    await db.virtualCampus.deleteMany({where:{organizationId:{in:organizations}}});await db.admissionApplication.deleteMany({where:{applicantId:{in:accounts}}});await db.admissionCycle.deleteMany({where:{organizationId:{in:organizations}}});await db.program.deleteMany({where:{organizationId:{in:organizations}}});await db.platformNotification.deleteMany({where:{recipientId:{in:accounts}}});await db.organizationMembership.deleteMany({where:{organizationId:{in:organizations}}});await db.organizationOperatingLocation.deleteMany({where:{organizationId:{in:organizations}}});await clearOrganizationProfiles(db,organizations);await db.organization.deleteMany({where:{id:{in:organizations}}});await db.organizationRequest.deleteMany({where:{id:{in:requests}}});await db.session.deleteMany({where:{accountId:{in:accounts}}});await db.mfaFactor.deleteMany({where:{accountId:{in:accounts}}});await db.account.deleteMany({where:{id:{in:accounts}}});await db.person.deleteMany({where:{id:{in:people}}});if(oldProduct)await db.productAvailability.update({where:productWhere,data:{enabled:oldProduct.enabled}});else await db.productAvailability.deleteMany({where:{product:"VIRTUAL_CAMPUS",countryCode:"LR"}});await db.$disconnect();
  }
});

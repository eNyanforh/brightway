// Synthetic fixtures for a disposable, freshly migrated owner database only.
import { randomUUID, randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { scholarshipCriteria } from "../../shared/scholarship-selection.mjs";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import { hashPassword } from "../src/modules/auth/password.js";
import { base32, secretBox } from "../src/modules/auth/mfa.crypto.js";
import { createTvetService } from "../src/modules/tvet/tvet.service.js";
import { createOpportunityService } from "../src/modules/opportunities/opportunity.service.js";
import { createManualIdentityEvidenceService, MANUAL_IDENTITY_CONSENT } from "../src/modules/manual-identity/manual-identity-evidence.service.js";
import { createManualIdentityReviewService } from "../src/modules/manual-identity/manual-identity-review.service.js";
import { reviewPolicy, MANUAL_REVIEW_CONSENT, submitIdentitySchema } from "../src/modules/manual-identity/manual-identity.policy.js";
import { managementSessionFixture } from "../test-support/management-database-fixture.js";
import { createCampusService } from "../src/modules/campus/campus.service.js";
import { createGradeSchoolService } from "../src/modules/grade-school/grade-school.service.js";
import { createMessagingService } from "../src/modules/messaging/messaging.service.js";
import { seedOrganizationProfile } from "../test-support/organization-profile-seed.js";
import { createProfileService } from "../src/modules/profile/profile.service.js";
import { profilePatchSchema } from "../src/modules/profile/profile.schema.js";
import { historySchema } from "../src/modules/profile/profile-history.schema.js";
import { createCredentialService } from "../src/modules/credentials/credential.service.js";
import { prisma as db } from "../src/config/database.js";

export async function seed(cfg, put) {
  assert.equal(process.env.DATABASE_URL, "postgresql://postgres:"+cfg.password+"@"+new URL(process.env.DATABASE_URL).host+"/bw_owner_demo");
  assert.equal(new URL(process.env.DATABASE_URL).hostname,"127.0.0.1");
  assert.equal(await db.account.count(),0);
  assert.equal(await db.managementStaff.count(),0);
  const now = new Date(), today = now.toISOString().slice(0,10);
  const date = days => new Date(+now+86400000*days).toISOString().slice(0,10);
  const start=date(-14), end=date(90);
  const config={prisma:db};
  const campus=createCampusService(config), school=createGradeSchoolService(config), tvet=createTvetService(config);
  const chat=createMessagingService(config);
  const photo=await sharp({create:{width:640,height:640,channels:3,background:"#245a78"}}).webp().toBuffer();
  const document=await PDFDocument.create();
  document.addPage().drawText("Fictional owner demonstration evidence",{x:45,y:710});
  const pdf=Buffer.from(await document.save());
  function login(alias) {
    const username="demo_"+alias, password="Demo!7"+randomBytes(18).toString("hex"), secret=base32(randomBytes(20));
    cfg.users[alias]={username,password,secret};
    return cfg.users[alias];
  }
  const staff={};
  for(const [alias,capabilities] of Object.entries({root:[],verify:["credential-reviewer","identity-reviewer"],agent:["organization-agent"],
    approve:["organization-approver"],support:["support-agent"],billing:["billing-admin"],moderate:["moderation-agent"],operations:["operations-reader"]})){
    const {username,password,secret}=login(alias), id="mg_"+randomUUID();
    staff[alias]=await db.managementStaff.create({data:{id,username,fullName:"Demo "+alias,email:username+"@example.invalid",
      passwordHash:await hashPassword(password),capabilities,status:"ACTIVE",version:1,isSuperAdmin:alias==="root",emailVerifiedAt:now,
      encryptedSecret:secretBox(cfg.staffKey).seal("management:"+id,secret),recoveryHashes:[]}});
  }
  const people={};
  for(const alias of "member friend pending school training college teacher instructor lecturer pupil trainee student parent sponsor finance registrar".split(" ")){
    const {username,password,secret}=login(alias);
    const account=await db.account.create({data:{username,email:username+"@example.invalid",emailVerifiedAt:now,passwordHash:await hashPassword(password),
      person:{create:{phoneNumber:"+231770000000",firstName:"Avery",lastName:alias[0].toUpperCase()+alias.slice(1),gender:"FEMALE",birthDate:new Date("2000-01-01")}}}});
    const accountId=account.id,sessionId=randomUUID();
    await db.mfaFactor.create({data:{accountId,enabled:true,encryptedSecret:secretBox(cfg.key).seal(accountId,secret),version:1,windowStart:now}});
    await db.session.create({data:{id:sessionId,accountId,tokenHash:randomUUID(),expiresAt:new Date(+now+3600000),mfaVerifiedAt:now,mfaVersion:1}});
    people[alias]={...account,actor:{accountId,sessionId}};
    const storageKey="synthetic/"+randomUUID();
    put("bw-photo",storageKey,photo);
    const asset=await db.photoAsset.create({data:{personId:account.personId,storageKey,state:"CLAIMED",expiresAt:now}});
    await db.profile.create({data:{personId:account.personId,photoId:asset.id,countryCode:"LR",
      ...(["member","pending"].includes(alias)?{}:{headline:"Community educator",region:"Montserrado",locality:"Monrovia",careerFieldMode:"EXPLORING",
        skills:["Communication"],interests:["Career Development"],educationMode:"NONE",experienceMode:"NONE"})}});
  }
  const {member,friend,pupil,trainee,student,parent,sponsor}=people;
  console.log("Preparing identity and credential examples");
  const reviewer=staff.verify,session=await managementSessionFixture(db,reviewer);
  for (const owner of [member,people.pending]) {
    const profiles=createProfileService(config);
    const credentials=createCredentialService({...config,storage:{check(){},async put(k,b){put("bw-photo",k,b);}},process:async bytes=>({bytes,contentType:"application/pdf"})});
  const person = owner.personId;
  let saved = await profiles.patch(person, profilePatchSchema.parse({ expectedVersion: 0, changes: {
    contact: { phoneNumber: "+231770000000" }, location: { region: "Montserrado", locality: "Monrovia" }, headline: "Developer",
    careerField: { mode: "EXPLORING" }, skills: ["Communication"], interests: ["Career Development"],
  } }));
  assert.equal(saved.version, 1);
  assert.equal(saved.completion.complete, false);
  for (const [kind, record] of [
    ["education", { institution: "Fixture school", qualification: "Diploma", startMonth: "2018-09", endMonth: "2020-06" }],
    ["experience", { organization: "Fixture employer", role: "Developer", type: "EMPLOYMENT", startMonth: "2020-07", endMonth: "2023-06" }],
  ]) {
    saved = await profiles.saveHistory(person, kind, historySchema(kind).parse({
      expectedVersion: saved.version, mode: "RECORDS", records: [{ ...record, current: false, description: "" }],
    }));
    const { id: recordId, revision } = saved[kind].records[0];
    assert.equal(saved.completion.eligibleToRequestVerification, false);
    const asset = await credentials.upload(person, kind, recordId, revision, pdf, "application/pdf");
    await credentials.submit(person, owner.id, kind, recordId, {
      expectedVersion: saved.version, revision, evidenceIds: [asset.id],
    });
    const review = await db.credentialReview.findUniqueOrThrow({ where: { kind_recordId: { kind, recordId } } });

    if(owner!==member) { saved=await profiles.read(person); continue; }
    await credentials.transition(reviewer.id, review.id, { expectedVersion: review.version }, true, session.id);
    assert.equal((await profiles.completion(person)).eligibleToRequestVerification, false);
    await credentials.transition(reviewer.id, review.id, {
      expectedVersion: review.version + 1, revision, status: "VERIFIED", note: "Synthetic issuer confirmed the supporting document.",
    }, false, session.id);

    saved=await profiles.read(person);
  }
  if(owner!==member) continue;
  assert(saved.completion.complete);
  const profile=saved,prisma=db;
  const policy=reviewPolicy();
  const storage={check(){},async put(k,b){put("bw-identity",k,b);}};
  const reviews=createManualIdentityReviewService({prisma,policy,storage});
  const uploads=createManualIdentityEvidenceService({prisma,policy,storage,processImage:async bytes=>({bytes,width:640,height:640})});
  const evidence=kind=>uploads.upload(owner.id,kind,photo,"image/png",MANUAL_IDENTITY_CONSENT);
    const submission = await reviews.submit(owner.id, submitIdentitySchema.parse({
      expectedVersion: 0, expectedProfileVersion: profile.version, governmentId: (await evidence("GOVERNMENT_ID")).id,
      selfie: (await evidence("SELFIE")).id, idempotencyKey: randomUUID(), consentVersion: MANUAL_REVIEW_CONSENT,
    }));
    const reviewing=session;
    const id = submission.requestId;
    const version = async () => (await prisma.manualIdentityRequest.findUniqueOrThrow({ where: { id } })).version;
    await reviews.transition(reviewer.id, reviewing.id, id, { expectedVersion: await version() }, true);
    await reviews.transition(reviewer.id, reviewing.id, id, { expectedVersion: await version(), status: "APPROVED",
      attemptId: submission.attemptId, note: "Synthetic identity and selfie reviewed independently." });

  }
  const [leftAccountId,rightAccountId]=[member.id,friend.id].sort();
  await db.networkPair.create({data:{leftAccountId,rightAccountId,status:"CONNECTED",version:2}});
  const thread=await chat.open(member.actor,friend.username);
  await chat.send(friend.actor,thread.id,{body:"Welcome to the BrightWay practice workspace.",requestKey:randomUUID()});
  await db.productAvailability.upsert({where:{product_countryCode:{product:"VIRTUAL_CAMPUS",countryCode:"LR"}},
    create:{product:"VIRTUAL_CAMPUS",countryCode:"LR",enabled:true},update:{enabled:true}});
  for(const [alias,name,engine,teacher] of [["school","Riverbend Demonstration School","GRADE_SCHOOL","teacher"],
    ["training","Juniper Skills Institute","TVET","instructor"],["college","Harbour Learning College","HIGHER_EDUCATION","lecturer"]]){
    console.log("Preparing",name);
    const owner=people[alias].actor,learners=[member.actor,friend.actor];
  const request = await db.organizationRequest.create({ data: {
    applicantId: owner.accountId, assignedAgentId: learners[0].accountId, decidedById: learners[1].accountId,
    decidedAt: now, version: 4, idempotencyKey: randomUUID(), inputHash: "a".repeat(64), fingerprint: randomUUID(),
    name, type: "SCHOOL", offersTraining: true, representativeRole: "Administrator", countryCode: "LR",
    region: "Montserrado", city: "Monrovia", address: "Synthetic school", status: "APPROVED", targetAt: now,
  } });
  const { id } = await db.organization.create({ data: { requestId: request.id, name, type: "SCHOOL",
    offersTraining: true, verifiedAt: now, memberships: { create: { accountId: owner.accountId, role: "PRIMARY_ADMIN" } },
    locations: { create: { countryCode: "LR", region: "Montserrado", city: "Monrovia", address: "Synthetic school", verifiedAt: now } },
  } });
  await seedOrganizationProfile(db, id, now);
  await campus.setup(owner, id, { engine, displayName: name, contactEmail: null, expectedVersion: 0 });
  await campus.activate(owner, id, { expectedVersion: 1 });

    cfg.schools[alias]=id;
    const org=await db.organization.findUnique({where:{id},include:{profilePhoto:true}});
    put("bw-photo",org.profilePhoto.storageKey,photo);
    for(const [role,permission] of [[teacher,"teach"],["finance","billing.manage"],["registrar","register"]]){
      const membership=await db.organizationMembership.create({data:{organizationId:id,accountId:people[role].id,role:"STAFF",permissions:[]}});
      const current=await db.virtualCampus.findUniqueOrThrow({where:{organizationId:id}});
      await campus.setPermission(owner,id,membership.id,{expectedVersion:current.version,expectedGrantVersion:0,enabled:true,
        scope:role==="finance"?"CAMPUS":engine,permission:"organization.campus."+permission});
    }
    await db.organizationPost.create({data:{organizationId:id,authorId:owner.accountId,requestKey:randomUUID(),body:"Welcome to "+name+". Meet our new cohort."}});
    const source=await db.program.create({data:{organizationId:id,authorId:owner.accountId,requestKey:randomUUID(),inputHash:"c".repeat(64),
      title:name+" studies",description:"A fictional practical learning program.",type:"SECONDARY",duration:"One year",field:"Education",studyMode:"ON_CAMPUS",countryCode:"LR",location:"Monrovia",requirements:"Practice application",status:"PUBLISHED"}});
    const cycle=await db.admissionCycle.create({data:{organizationId:id,programId:source.id,authorId:owner.accountId,requestKey:randomUUID(),inputHash:"d".repeat(64),
      title:"Open intake "+alias,opensAt:new Date(start),deadline:new Date(end),questions:[],status:"OPEN"}});
    await db.admissionApplication.create({data:{cycleId:cycle.id,applicantId:friend.id,status:"SUBMITTED",answers:{},submittedAt:now}});
    let periodId,learner;
    if(alias==="school"){
      const configure=(kind,data)=>school.configure(owner,id,kind,data);
      const year=await configure("years",{name:"Practice year",startsOn:date(-40),endsOn:date(200)});
      const period=await configure("periods",{yearId:year.id,name:"First semester",kind:"SEMESTER",startsOn:start,endsOn:end});
      const grade=await configure("classes",{name:"Grade 10"});
      const section=await configure("sections",{classId:grade.id,name:"River",capacity:25});
      const subject=await configure("subjects",{name:"Mathematics",passingMark:50});
      periodId=period.id; learner=pupil;
      const offering=await configure("offerings",{periodId,sectionId:section.id,subjectId:subject.id,mode:"COMPULSORY"});
      await school.assign(owner,id,offering.id,{expectedVersion:1,username:people.teacher.username});
      const reg=await school.register(owner,id,{username:pupil.username,periodId,sectionId:section.id,source:"DIRECT"});
      await school.changeStatus(owner,id,"registration",reg.id,{expectedVersion:1,status:"ACTIVE"});
      await school.createSchedule(owner,id,{offeringId:offering.id,weekday:1,startsAt:480,endsAt:540,room:"River 1"});
      const assessment=await school.createSession(people.teacher.actor,id,"assessments",{offeringId:offering.id,title:"Number patterns",heldOn:today,maxScore:20,weight:20});
      const records=[{registrationId:reg.id,score:16}];
      await school.submit(people.teacher.actor,id,"assessments",assessment.id,{expectedVersion:1,finalize:false,records});
      await school.submit(people.teacher.actor,id,"assessments",assessment.id,{expectedVersion:2,finalize:true,records});
      for(const [who,relationship] of [[parent,"PARENT"],[sponsor,"SPONSOR"]]){
        const link=await school.linkGuardian(owner,id,{studentId:reg.studentId,username:who.username,relationship});
        await school.guardianDecision(who.actor,link.id,{expectedVersion:1,decision:"CONFIRM"});
        if(who===sponsor)await campus.financeConsent(pupil.actor,id,{engine,linkId:link.id,action:"GRANT",expires:new Date(end).toISOString(),requestKey:randomUUID()});
      }
    }else if(alias==="training"){
      const cfg=(kind,data)=>tvet.configure(owner,id,kind,data);
      const program=await cfg("programs",{name:"Welding",feeMinor:0,currency:"LRD"});
      const intake=await cfg("intakes",{programId:program.id,name:"Workshop",startsOn:start,endsOn:end});
      periodId=intake.id; learner=trainee;
      const section=await cfg("sections",{intakeId:periodId,name:"Workshop A",capacity:20});
      const assignment=await tvet.assign(owner,id,{intakeId:periodId,username:people.instructor.username});
      await tvet.createAssessment(owner,id,{assignmentId:assignment.id,title:"Safe weld",kind:"COMPETENCY",heldOn:today});
      await tvet.schedule(owner,id,{assignmentId:assignment.id,weekday:1,startsAt:480,endsAt:540,room:"Workshop"});
      await tvet.start(owner,id,periodId,{expectedVersion:(await db.tvetIntake.findUnique({where:{id:periodId}})).version});
      const reg=await tvet.enrol(owner,id,{username:trainee.username,intakeId:periodId,sectionId:section.id,source:"DIRECT"});
      await tvet.status(owner,id,"enrolments",reg.id,{expectedVersion:1,status:"ACTIVE"});
      const link=await tvet.linkSupporter(owner,id,{learnerId:reg.learnerId,username:sponsor.username,relationship:"SPONSOR"});
      await tvet.supporterDecision(sponsor.actor,link.id,{expectedVersion:1,decision:"CONFIRM"});
      await campus.financeConsent(trainee.actor,id,{engine,linkId:link.id,action:"GRANT",expires:new Date(end).toISOString(),requestKey:randomUUID()});
    }else{
      const issue=(kind,data,actor=owner)=>campus.degreeChange(actor,id,kind,data);
      await issue("settings", { prefix: "BWU", includeYear: true, width: 6, maxCredits: 18, subtype: "UNIVERSITY", timezone: "Africa/Monrovia" });
      const faculty = await issue("faculty", { code: "ENG", name: "Engineering" });
      const department = await issue("department", { code: "CSE", name: "Computer Science", facultyId: faculty.id });
      const program = await issue("program", { sourceId:source.id, name: "Software", code: "BSE", departmentId: department.id, qualification: "Bachelor", description: "Degree", duration: "4 years", credits: 120, requirements: "Diploma", graduation: "Pass" });
      const { id: curriculumId } = await issue("curriculum", { programId: program.id, revision: 1, level: "Foundation" });
      const year = await issue("year", { name: today.slice(0,4), start: date(-40)+"T00:00:00Z", end: date(200)+"T00:00:00Z" });
      const {id:termId}=await issue("term",{yearId:year.id,name:"First",kind:"SEMESTER",start:start+"T00:00:00Z",end:end+"T00:00:00Z",opens:start+"T00:00:00Z",closes:date(50)+"T00:00:00Z"});
      const {id:courseId}=await issue("course",{curriculumId,name:"Programming",code:"CS1",credits:3,hours:45,elective:false,published:true,description:"Systems",objectives:"Build"});
      const {id:offeringId}=await issue("offering",{termId,courseId,section:"A",capacity:20,username:people.lecturer.username,room:"101",weekday:2,mode:"PHYSICAL",startMinute:480,endMinute:540});
      const {id:studentId}=await issue("student",{curriculumId,username:student.username});
      await issue("status",{studentId,expected:"REGISTERED",status:"ACTIVE"});
      await issue("registerTerm",{termId,studentId,curriculumId});
      await issue("enroll",{studentId,offeringId});
      const {id:moduleId}=await issue("module",{offeringId,title:"Getting started",published:true,position:1},people.lecturer.actor);
      await issue("lesson",{offeringId,moduleId,title:"First steps",body:"Write a short program that prints your initials.",position:1,published:true,minutes:10},people.lecturer.actor);
      periodId=termId;learner=student;
    }
    const change=data=>campus.financeChange(owner,id,{engine,requestKey:randomUUID(),...data});
    const fee=await change({action:"SCHEDULE",periodId,effective:today,until:end,currency:"LRD",lines:[{kind:"TUITION",label:"Tuition",cents:"120005"}]});
    await change({action:"ISSUE",parentId:fee.id,username:learner.username,due:date(30)});
  }
  console.log("Preparing opportunities");
  const service=createOpportunityService({...config,storage:{check(){}},imageStorage:{check(){}}});
  const listing = (type, questions = []) => ({
    type, title: "Research assistant " + type,
    description: "Help our team improve community education and research outcomes.",
    location: "Monrovia, Liberia", workMode: "IN_PERSON",
    deadline: date(45)+"T12:00:00Z", questions, requestKey: randomUUID(),
    ...(type === "JOB" ? {
      jobDetails: { type: "FULL_TIME", compensationType: "PAID", salaryMin: null,
        salaryMax: null, salaryCurrency: null, salaryPeriod: null },
      details: { category: "Research", experienceLevel: "ENTRY",
        responsibilities: ["Conduct community research"], requiredQualifications: ["Data collection skills"] },
    } : type === "SCHOLARSHIP" ? {
      details: { category: "RESEARCH", academicLevels: ["MASTERS"], fundingType: "FULLY_FUNDED",
        eligibleCountries: ["Liberia"], selectionCriteria: ["Academic merit"] },
    } : {}),
  });

  for(const type of ["JOB","SCHOLARSHIP","CHALLENGE","EVENT"]){
    const actor=people.school.actor,id=cfg.schools.school;
    const body=listing(type);
    if(type==="JOB")Object.assign(body.details,{eligibilityVersion:1,education:"NO_FORMAL_EDUCATION",vacancies:2,applicationLimit:20});
    const draft=await service.create(actor,id,body);
    const post=await service.setStatus(actor,id,draft.id,{expectedVersion:draft.version,status:"PUBLISHED"});
    await service.saveApplication(friend.actor,post.id,{
      action:"SUBMIT",shareProfile:true,expectedOpportunityVersion:post.version,expectedVersion:0,answers:{},
      ...(type==="JOB"?{contactConsent:true,jobContact:{ name:"Test Applicant", email:"chosen@example.test", phone:"+231000000000", preferred:"BrightWay" }, jobDeclarations:{qualification0:"MEETS"}}:{}),
      ...(type==="SCHOLARSHIP"?{scholarshipDeclarations:Object.fromEntries(scholarshipCriteria(post.details||{}).map(c=>[c.id,"MEETS"]))}:{})
    });
  }
  await db.session.deleteMany({where:{accountId:{in:Object.values(people).map(p=>p.id)}}});
  await db.managementSession.delete({where:{id:session.id}});
  await db.$disconnect();
}

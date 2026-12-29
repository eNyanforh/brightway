import { campusMemberPermissions } from "../campus/campus-permissions.js";
import { chargeEnrolment } from "../billing/billing-core.js";
import { randomUUID } from "node:crypto";
import { createCampusService } from "../campus/campus.service.js";
import { assessEligibility, configuredEngines } from "../campus/campus.schema.js";
import { assertMfaSession } from "../auth/mfa.service.js";
import { notify } from "../notifications/platform-notification.js";
import * as s from "./tvet.schema.js";
const academicRelationships = ["PARENT", "GUARDIAN"];
const REGISTER = "organization.campus.register";
const MANAGE="organization.campus.academics.manage", TEACH="organization.campus.teach", ownHref="/learning?view=campus", supportHref="/learning?view=guardians";
const identity={id:true,username:true,person:{select:{firstName:true,middleName:true,lastName:true}}};
const person=a=>({id:a.id,username:a.username,fullName:[a.person.firstName,a.person.middleName,a.person.lastName].filter(Boolean).join(" ")});
const intakeInclude={program:true,sections:{orderBy:{name:"asc"}}};
const assignmentInclude={intake:{include:{program:true}},section:true,module:true,instructor:{select:identity},schedules:{orderBy:[{weekday:"asc"},{startsAt:"asc"}]}};
const enrolmentInclude={learner:{include:{account:{select:identity}}},intake:{include:intakeInclude},section:true,certificate:true};
const projectEnrolment=r=>({...r,learner:{...r.learner,account:person(r.learner.account)}}), projectAssignment=a=>({...a,instructor:a.instructor?person(a.instructor):null});
const conflict=()=>s.fail(409,"This TVET record changed or already exists. Reload before continuing."), json=v=>JSON.parse(JSON.stringify(v));
export function createTvetService({prisma,now=()=>new Date()}) {
 const campus=createCampusService({prisma,now});
 async function tx(fn){try{return await prisma.$transaction(fn,{timeout:20000});}catch(e){if(["P2002","P2034"].includes(e.code))throw conflict();throw e;}}
 async function staff(db,actor,campusId,write,required){
  const ctx=await campus.authorize(db,actor,s.identifier(campusId),{write,lock:write,requireActive:true,scope:"TVET"});
  if(!configuredEngines(ctx.organization.campus).includes("TVET"))throw s.fail(409,"These operations require a TVET Campus.");
  ctx.manager = ctx.grants.includes(MANAGE);
  ctx.registrar = ctx.grants.includes(REGISTER);
  if (!required.some(permission => ctx.grants.includes(permission))) {
   throw s.fail(403, "This operation requires an assigned Campus permission.");
  }
  return ctx;
 }
 async function work(actor,campusId,write,required,fn){
  return tx(async db=>{
   const ctx=await staff(db,actor,campusId,write,required);
   const result=await fn(db,ctx);
   const current=await staff(db,actor,campusId,false,required);
   if(ctx.grants.some(grant=>!current.grants.includes(grant)))throw s.fail(403,"Campus permissions changed.");
   return result;
  });
 }
 const audit=(db,actor,campusId,action,data)=>db.virtualCampusAudit.create({data:{campusId,actorId:actor.accountId,action:"TVET_"+action,data:json(data)}});
 async function get(db,model,campusId,id,include){const row=await db[model].findFirst({where:{id:s.identifier(id),campusId},...(include?{include}:{})});if(!row)throw s.fail(404,"TVET record is unavailable.");return row;}
 async function live(db,actor,write=false){
  if(!actor?.accountId||!actor?.sessionId)throw s.fail(401,"Please sign in again.");
  const a=await db.account.findUnique({where:{id:actor.accountId},select:{status:true,emailVerifiedAt:true}});
  if(a?.status!=="ACTIVE"||!await db.session.findFirst({where:{id:actor.sessionId,accountId:actor.accountId,expiresAt:{gt:now()}}}))throw s.fail(401,"Please sign in again.");
  if(write&&!a.emailVerifiedAt)throw s.fail(403,"Verify your email before continuing.");
  if((await db.mfaFactor.findUnique({where:{accountId:actor.accountId}}))?.enabled)await assertMfaSession(db,actor.accountId,actor.sessionId,now());
 }
 async function eligible(db,campusId){
  const c=await db.virtualCampus.findUnique({where:{organizationId:campusId},include:{organization:{include:{locations:true,request:{select:{status:true}}}}}}),p=await db.productAvailability.findUnique({where:{product_countryCode:{product:"VIRTUAL_CAMPUS",countryCode:"LR"}}});
  const eligibility=c?assessEligibility(c.organization,p):null;
  if(!configuredEngines(c).includes("TVET")||c.configurationStatus!=="READY"||c.status!=="ACTIVE"||!eligibility.eligible||!eligibility.supportedEngines.includes("TVET"))throw s.fail(403,"Your training Campus is currently unavailable. Contact the institution.");return c;
 }
 async function instructorId(db,campusId,username){const a=await db.account.findUnique({where:{username},select:{id:true,status:true}}),m=a&&await db.organizationMembership.findFirst({where:{organizationId:campusId,accountId:a.id,enabled:true}});if(a?.status!=="ACTIVE"||!m||!(await campusMemberPermissions(db,await db.virtualCampus.findUnique({where:{organizationId:campusId}}),m,"TVET")).includes(TEACH))throw s.fail(400,"The instructor must be active institution staff with assigned teaching permission.");return a.id;}
 async function assignmentAccess(db,ctx,actor,campusId,id){const a=await get(db,"tvetAssignment",campusId,id,assignmentInclude);if(!ctx.manager&&a.instructorId!==actor.accountId)throw s.fail(403,"You can manage only your assigned training groups and modules.");return a;}
 const activeWhere=a=>({campusId:a.campusId,intakeId:a.intakeId,...(a.sectionId?{sectionId:a.sectionId}:{}),status:"ACTIVE",learner:{status:"ACTIVE",account:{status:"ACTIVE"}}});
 const roster=(db,a)=>db.tvetEnrolment.findMany({where:activeWhere(a),include:enrolmentInclude,orderBy:{id:"asc"},take:501});
 function trainingDate(a,date){if(date<a.intake.startsOn||date>a.intake.endsOn)throw s.fail(400,"The training date must fall within this intake.");}
 async function scheduleConflict(db,a,data,instructor=a.instructorId,ignoreId){
  const rows=await db.tvetSchedule.findMany({where:{campusId:a.campusId,weekday:data.weekday,startsAt:{lt:data.endsAt},endsAt:{gt:data.startsAt},...(ignoreId?{id:{not:ignoreId}}:{}),assignment:{intake:{startsOn:{lte:a.intake.endsOn},endsOn:{gte:a.intake.startsOn}}}},include:{assignment:true}});
  if(rows.some(r=>(instructor&&r.assignment.instructorId===instructor)||(r.assignment.intakeId===a.intakeId&&(!a.sectionId||!r.assignment.sectionId||a.sectionId===r.assignment.sectionId))))throw s.fail(409,"This time overlaps training for the instructor or learners in this group.");
 }
 async function batchNotify(db,records){for(let i=0;i<records.length;i+=200)await db.platformNotification.createMany({data:records.slice(i,i+200),skipDuplicates:true});}
 async function report(db,e){
  const scope={campusId:e.campusId,intakeId:e.intakeId,OR:[{sectionId:null},{sectionId:e.sectionId}]};
  const [assessments,results,attendance,c,assignments]=await Promise.all([
   db.tvetAssessment.findMany({where:{campusId:e.campusId,assignment:scope},include:{assignment:{include:{module:true}}},orderBy:{id:"asc"}}),
   db.tvetResult.findMany({where:{enrolmentId:e.id,status:"FINAL"},orderBy:[{assessmentId:"asc"},{attempt:"asc"}]}),
   db.tvetAttendanceRecord.findMany({where:{enrolmentId:e.id,attendance:{status:"FINAL"}},include:{attendance:{include:{assignment:{include:{module:true}}}}},orderBy:{attendance:{heldOn:"desc"}}}),
   db.virtualCampus.findUnique({where:{organizationId:e.campusId},select:{displayName:true}}),db.tvetAssignment.findMany({where:scope,include:assignmentInclude})]);
  const modules=e.intake.requirements?.modules||await db.tvetModule.findMany({where:{campusId:e.campusId,programId:e.programId}});
  return {engine:"TVET",schoolName:c.displayName,enrolment:projectEnrolment(e),progress:s.progress({assessments,results,modules,attendance,minimumAttendance:e.intake.minimumAttendance}),attendance,assignments:assignments.map(projectAssignment)};
 }
 return {
  async setup(actor,campusId,input={}){const q=s.parse(s.query,input);return work(actor,campusId,false,[MANAGE, TEACH, REGISTER],async(db,ctx)=>{
   const assigned=ctx.manager||ctx.registrar?{}:{assignments:{some:{instructorId:actor.accountId}}};
   const intakes=await db.tvetIntake.findMany({where:{campusId,...assigned},include:intakeInclude,orderBy:{startsOn:"desc"}}),intakeId=q.intakeId||intakes[0]?.id||null;
   if(intakeId&&!intakes.some(i=>i.id===intakeId))throw s.fail(404,"Training intake is unavailable.");
   const [programs,assignments,discoverPrograms]=await Promise.all([db.tvetProgram.findMany({where:{campusId,...(!ctx.manager&&!ctx.registrar?{intakes:{some:assigned}}:{})},include:{modules:{orderBy:{name:"asc"}}},orderBy:{name:"asc"}}),intakeId?db.tvetAssignment.findMany({where:{campusId,intakeId,...(!ctx.manager?{instructorId:actor.accountId}:{})},include:assignmentInclude,orderBy:{id:"asc"}}):[],ctx.manager?db.program.findMany({where:{organizationId:campusId},select:{id:true,title:true},orderBy:{title:"asc"}}):[]]);
   return {campusId,displayName:ctx.organization.campus.displayName,canManage:ctx.manager,canRegister:ctx.registrar,canTeach:ctx.grants.includes(TEACH),intakeId,intakes,programs,assignments:assignments.map(projectAssignment),discoverPrograms};
  });},
  async configure(actor,campusId,kind,input){const defs={programs:[s.program,"tvetProgram"],intakes:[s.intake,"tvetIntake"],sections:[s.section,"tvetSection"],modules:[s.moduleInput,"tvetModule"]};if(!defs[kind])throw s.fail(404,"Training setup operation is unavailable.");const [schema,model]=defs[kind],data=s.parse(schema,input);return work(actor,campusId,true,[MANAGE],async db=>{
   if(data.programId)await get(db,"tvetProgram",campusId,data.programId);
   if(data.discoverProgramId&&!await db.program.findFirst({where:{id:data.discoverProgramId,organizationId:campusId}}))throw s.fail(400,"Select a Discover program from this institution.");
   if(kind==="sections"&&(await get(db,"tvetIntake",campusId,data.intakeId)).startedAt)throw s.fail(409,"Sections must be configured before starting the intake.");
   const row=await db[model].create({data:{...data,campusId}});
   if(kind==="sections")await db.tvetIntake.update({where:{id:data.intakeId},data:{version:{increment:1}}});
   if(kind==="modules")await db.tvetIntake.updateMany({where:{campusId,programId:data.programId,startedAt:null},data:{version:{increment:1}}});
   await audit(db,actor,campusId,"CONFIGURED",{kind,recordId:row.id,...data});return row;
  });},
  async assign(actor,campusId,input){const data=s.parse(s.assignment,input);return work(actor,campusId,true,[MANAGE],async db=>{
   const i=await get(db,"tvetIntake",campusId,data.intakeId);if(i.startedAt)throw s.fail(409,"Training scopes must be configured before starting the intake. Existing instructors can be reassigned.");
   if(data.sectionId&&!await db.tvetSection.findFirst({where:{campusId,id:data.sectionId,intakeId:i.id}}))throw s.fail(400,"Choose a section in this intake.");
   if(data.moduleId&&!await db.tvetModule.findFirst({where:{campusId,id:data.moduleId,programId:i.programId}}))throw s.fail(400,"Choose a module in this program.");
   const row=await db.tvetAssignment.create({data:{campusId,programId:i.programId,intakeId:i.id,sectionId:data.sectionId,moduleId:data.moduleId,scopeKey:(data.sectionId||"*")+":"+(data.moduleId||"*"),instructorId:await instructorId(db,campusId,data.username)}});
   await db.tvetIntake.update({where:{id:i.id},data:{version:{increment:1}}});await audit(db,actor,campusId,"INSTRUCTOR_ASSIGNED",{assignmentId:row.id,instructorId:row.instructorId,scopeKey:row.scopeKey});return row;
  });},
  async reassign(actor,campusId,id,input){const data=s.parse(s.instructor,input);return work(actor,campusId,true,[MANAGE],async db=>{
   const a=await get(db,"tvetAssignment",campusId,id,assignmentInclude);if(a.version!==data.expectedVersion)throw conflict();const next=data.username?await instructorId(db,campusId,data.username):null;
   if(!next&&a.intake.startedAt)throw s.fail(409,"A started intake requires a replacement instructor.");for(const v of a.schedules)await scheduleConflict(db,a,v,next,v.id);
   const row=await db.tvetAssignment.update({where:{id:a.id},data:{instructorId:next,version:{increment:1}}});if(!a.intake.startedAt)await db.tvetIntake.update({where:{id:a.intakeId},data:{version:{increment:1}}});await audit(db,actor,campusId,"INSTRUCTOR_CHANGED",{assignmentId:a.id,previousInstructorId:a.instructorId,instructorId:next,version:row.version});return row;
  });},
  async start(actor,campusId,id,input){const data=s.parse(s.expected,input);return work(actor,campusId,true,[MANAGE],async db=>{
   const i=await get(db,"tvetIntake",campusId,id,intakeInclude);if(i.version!==data.expectedVersion||i.startedAt)throw conflict();
   const modules=await db.tvetModule.findMany({where:{campusId,programId:i.programId}}),assignments=await db.tvetAssignment.findMany({where:{campusId,intakeId:id},include:{assessments:true}});
   if(!i.sections.length)throw s.fail(409,"Create at least one section before starting the intake.");
   for(const a of assignments){if(!a.sectionId&&i.sections.reduce((n,v)=>n+v.capacity,0)>500)throw s.fail(409,"Use section assignments for intakes with more than 500 places.");const m=a.instructorId&&await db.organizationMembership.findFirst({where:{organizationId:campusId,accountId:a.instructorId,enabled:true,account:{status:"ACTIVE"}}});if(!m||!(await campusMemberPermissions(db,await db.virtualCampus.findUnique({where:{organizationId:campusId}}),m,"TVET")).includes(TEACH))throw s.fail(409,"Every assigned instructor must retain active teaching permission.");}
   for(const section of i.sections){const required=assignments.filter(a=>!a.sectionId||a.sectionId===section.id).flatMap(a=>a.assessments.filter(v=>v.required).map(v=>({...v,assignment:a})));if(!required.length||modules.filter(m=>m.required).some(m=>!required.some(a=>a.assignment.moduleId===m.id)))throw s.fail(409,"Configure required assessments for every section and every required module before starting.");}
   const row=await db.tvetIntake.update({where:{id},data:{startedAt:now(),version:{increment:1},requirements:json({modules,assessments:assignments.flatMap(a=>a.assessments.filter(v=>v.required).map(v=>v.id)),programName:i.program.name,feeMinor:i.program.feeMinor,currency:i.program.currency})}});await audit(db,actor,campusId,"INTAKE_STARTED",{intakeId:id,requirements:row.requirements});return row;
  });},
  async admissions(actor,campusId,input={}){const q=s.parse(s.query,input);return work(actor,campusId,false,[REGISTER],async db=>{
   const i=q.intakeId?await get(db,"tvetIntake",campusId,q.intakeId,{program:true}):null,where={status:"ACCEPTED",withdrawnAt:null,tvetEnrolment:null,schoolRegistration:null,degreeStudent:null,cycle:{organizationId:campusId,...(i?.program.discoverProgramId?{programId:i.program.discoverProgramId}:{})},...(q.q?{applicant:{OR:[{username:{contains:q.q,mode:"insensitive"}},{person:{firstName:{contains:q.q,mode:"insensitive"}}},{person:{lastName:{contains:q.q,mode:"insensitive"}}}]}}:{})};
   if(q.cursor&&!await db.admissionApplication.findFirst({where:{...where,id:q.cursor}}))throw s.fail(404,"Admission page is unavailable.");const rows=await db.admissionApplication.findMany({where,select:{id:true,applicant:{select:identity},cycle:{select:{title:true}}},orderBy:{id:"asc"},take:51,...(q.cursor?{cursor:{id:q.cursor},skip:1}:{})});return {items:rows.slice(0,50).map(r=>({id:r.id,applicant:person(r.applicant),cycleTitle:r.cycle.title})),nextCursor:rows.length>50?rows[49].id:null};
  });},
  async enrol(actor,campusId,input){const data=s.parse(s.enrolment,input);return work(actor,campusId,true,[REGISTER],async db=>{
   const i=await get(db,"tvetIntake",campusId,data.intakeId,{program:true}),section=await db.tvetSection.findFirst({where:{campusId,id:data.sectionId,intakeId:i.id}});if(!section)throw s.fail(400,"Select a section from this intake.");
   const a=await db.account.findUnique({where:{username:data.username},select:{id:true,status:true}});if(a?.status!=="ACTIVE")throw s.fail(400,"An active BrightWay learner account is required.");
   let learner=await db.tvetLearner.findUnique({where:{campusId_accountId:{campusId,accountId:a.id}}});if(learner&&["SUSPENDED","FORMER"].includes(learner.status))throw s.fail(409,"Restore the learner membership before enrolling.");
   if(data.source==="RETURNING"&&(!learner||!await db.tvetEnrolment.findFirst({where:{learnerId:learner.id,intakeId:{not:i.id},activatedAt:{not:null}}})))throw s.fail(400,"Returning enrolment requires an earlier activated intake.");
   if(data.admissionId&&!await db.admissionApplication.findFirst({where:{id:data.admissionId,applicantId:a.id,status:"ACCEPTED",withdrawnAt:null,schoolRegistration:null,degreeStudent:null,cycle:{organizationId:campusId,...(i.program.discoverProgramId?{programId:i.program.discoverProgramId}:{})}}}))throw s.fail(400,"Choose an accepted admission for this learner and training program.");
   const old=learner&&await db.tvetEnrolment.findUnique({where:{learnerId_intakeId:{learnerId:learner.id,intakeId:i.id}}});if(old){if(old.sectionId!==section.id||old.source!==data.source||old.admissionId!==data.admissionId)throw conflict();await chargeEnrolment(db,old,actor);return old;}
   if(await db.tvetEnrolment.count({where:{campusId,sectionId:section.id,status:{not:"WITHDRAWN"}}})>=section.capacity)throw s.fail(409,"This training section has reached its capacity.");
   if(!learner)learner=await db.tvetLearner.create({data:{campusId,accountId:a.id}});
   const row=await db.tvetEnrolment.create({data:{campusId,learnerId:learner.id,programId:i.programId,intakeId:i.id,sectionId:section.id,source:data.source,admissionId:data.admissionId}});await chargeEnrolment(db,row,actor);await audit(db,actor,campusId,"ENROLLED",{enrolmentId:row.id,learnerId:learner.id,...data});await notify(db,{recipientId:a.id,eventKey:"tvet-enrolment:"+row.id,kind:"CAMPUS_REGISTRATION",title:"Your training enrolment is confirmed. Campus access is being finalized.",href:ownHref,actorAccountId:actor.accountId});return row;
  });},
  async enrolments(actor,campusId,input={}){const q=s.parse(s.query,input);return work(actor,campusId,false,[MANAGE, REGISTER],async (db,ctx)=>{
   const where={campusId,...(q.intakeId?{intakeId:q.intakeId}:{}),...(q.q?{learner:{account:{OR:[{username:{contains:q.q,mode:"insensitive"}},{person:{firstName:{contains:q.q,mode:"insensitive"}}},{person:{lastName:{contains:q.q,mode:"insensitive"}}}]}}}:{})};if(q.cursor&&!await db.tvetEnrolment.findFirst({where:{...where,id:q.cursor}}))throw s.fail(404,"Learner page is unavailable.");
   const rows=await db.tvetEnrolment.findMany({where,include:{...enrolmentInclude,certificate:ctx.manager},orderBy:{id:"asc"},take:51,...(q.cursor?{cursor:{id:q.cursor},skip:1}:{})}),supporters=!ctx.registrar?[]:await db.tvetSupporter.findMany({where:{campusId,learnerId:{in:rows.slice(0,50).map(r=>r.learnerId)}},include:{supporter:{select:identity}}});return {items:rows.slice(0,50).map(projectEnrolment),nextCursor:rows.length>50?rows[49].id:null,supporters:supporters.map(r=>({...r,supporter:person(r.supporter)}))};
  });},
  async status(actor,campusId,kind,id,input){const data=s.parse(s.state,input),member=kind==="learners";return work(actor,campusId,true,[REGISTER],async db=>{
   const model=member?"tvetLearner":"tvetEnrolment",row=await get(db,model,campusId,id,member?undefined:{intake:true});if(row.version!==data.expectedVersion)throw conflict();
   const transitions=member?{PRE_REGISTERED:["ACTIVE","FORMER"],ACTIVE:["SUSPENDED","FORMER"],SUSPENDED:["ACTIVE","FORMER"],FORMER:["ACTIVE"]}:{PRE_REGISTERED:["ACTIVE","WITHDRAWN"],ACTIVE:["SUSPENDED","WITHDRAWN"],SUSPENDED:["ACTIVE","WITHDRAWN"],WITHDRAWN:[],COMPLETED:[]};if(!transitions[row.status]?.includes(data.status))throw s.fail(409,"This learner status transition is unavailable.");
   const learner=member?row:await get(db,"tvetLearner",campusId,row.learnerId);if(!member&&data.status==="ACTIVE"){if(!row.intake.startedAt)throw s.fail(409,"Start the intake after confirming its completion requirements before activating learners.");if(["SUSPENDED","FORMER"].includes(learner.status))throw s.fail(409,"Restore the learner membership first.");if (learner.status === "PRE_REGISTERED") {
     const activated = await db.tvetLearner.update({
       where: { id: learner.id }, data: { status: "ACTIVE", version: { increment: 1 } },
     });
     await audit(db, actor, campusId, "STATUS_CHANGED", {
       kind: "learners", id: learner.id, from: learner.status, to: activated.status,
       version: activated.version, enrolmentId: row.id,
     });
   }}
   const updated=await db[model].update({where:{id:row.id},data:{status:data.status,version:{increment:1},...(!member&&data.status==="ACTIVE"&&!row.activatedAt?{activatedAt:now()}:{})}});await audit(db,actor,campusId,"STATUS_CHANGED",{kind,id:row.id,from:row.status,to:updated.status,version:updated.version});await notify(db,{recipientId:learner.accountId,eventKey:`tvet-status:${kind}:${row.id}:${updated.version}`,kind:"CAMPUS_STATUS",title:"Your training Campus status has changed.",href:ownHref,actorAccountId:actor.accountId});return updated;
  });},
  async schedule(actor,campusId,input){const data=s.parse(s.schedule,input);return work(actor,campusId,true,[MANAGE],async db=>{const a=await get(db,"tvetAssignment",campusId,data.assignmentId,assignmentInclude);if(!a.instructorId)throw s.fail(409,"Assign an instructor before scheduling training.");await scheduleConflict(db,a,data);const row=await db.tvetSchedule.create({data:{campusId,...data}});await audit(db,actor,campusId,"SCHEDULED",{scheduleId:row.id,...data});return row;});},
  async removeSchedule(actor,campusId,id){return work(actor,campusId,true,[MANAGE],async db=>{const row=await get(db,"tvetSchedule",campusId,id);await audit(db,actor,campusId,"SCHEDULE_REMOVED",{scheduleId:row.id});await db.tvetSchedule.delete({where:{id:row.id}});return {id:row.id};});},
  async training(actor,campusId,id){return work(actor,campusId,false,[MANAGE, TEACH],async(db,ctx)=>{const a=await assignmentAccess(db,ctx,actor,campusId,id),[learners,attendance,assessments]=await Promise.all([roster(db,a),db.tvetAttendance.findMany({where:{campusId,assignmentId:a.id},include:{records:true},orderBy:[{heldOn:"desc"},{startsAt:"asc"}],take:200}),db.tvetAssessment.findMany({where:{campusId,assignmentId:a.id},include:{submissions:{orderBy:{revision:"desc"}},results:{orderBy:[{enrolmentId:"asc"},{attempt:"asc"}]}},orderBy:{heldOn:"asc"}})]);if(learners.length>500)throw s.fail(409,"Use section assignments for a roster larger than 500 learners.");return {assignment:projectAssignment(a),learners:learners.map(projectEnrolment),attendance,assessments};});},
  async createAttendance(actor,campusId,input){const data=s.parse(s.attendance,input);return work(actor,campusId,true,[MANAGE, TEACH],async(db,ctx)=>{const a=await assignmentAccess(db,ctx,actor,campusId,data.assignmentId);if(!a.intake.startedAt)throw s.fail(409,"Start the intake before recording attendance.");trainingDate(a,data.heldOn);if(data.heldOn>now())throw s.fail(400,"Attendance cannot be recorded for a future date.");const old=await db.tvetAttendance.findUnique({where:{assignmentId_heldOn_startsAt:{assignmentId:a.id,heldOn:data.heldOn,startsAt:data.startsAt}}});if(old)return old;const row=await db.tvetAttendance.create({data:{campusId,...data}});await audit(db,actor,campusId,"ATTENDANCE_CREATED",{attendanceId:row.id,...data});return row;});},
  async attendance(actor,campusId,id,input){const data=s.parse(s.attendanceSubmission,input);return work(actor,campusId,true,[MANAGE, TEACH],async(db,ctx)=>{const row=await get(db,"tvetAttendance",campusId,id),a=await assignmentAccess(db,ctx,actor,campusId,row.assignmentId);if(row.status!=="DRAFT"||row.version!==data.expectedVersion)throw conflict();const learners=await roster(db,a);if(learners.length>500)throw s.fail(409,"Use section assignments for a roster larger than 500 learners.");s.checkRoster(learners,data.records,data.finalize);
   await db.tvetAttendanceRecord.deleteMany({where:{campusId,attendanceId:row.id}});if(data.records.length)await db.tvetAttendanceRecord.createMany({data:data.records.map(r=>({campusId,attendanceId:row.id,...r}))});const updated=await db.tvetAttendance.update({where:{id:row.id},data:{version:{increment:1},...(data.finalize?{status:"FINAL",finalizedAt:now()}:{})}});await audit(db,actor,campusId,data.finalize?"ATTENDANCE_FINAL":"ATTENDANCE_DRAFT",{attendanceId:row.id,version:updated.version,records:data.records});
   if(data.finalize){const absent=new Set(data.records.filter(r=>r.status==="ABSENT").map(r=>r.enrolmentId)),ids=learners.filter(r=>absent.has(r.id)).map(r=>r.learnerId),links=await db.tvetSupporter.findMany({where:{campusId,learnerId:{in:ids},status:"CONFIRMED",learner:{status:"ACTIVE",account:{status:"ACTIVE"}},supporter:{status:"ACTIVE"}}});await batchNotify(db,links.map(link=>({recipientId:link.supporterId,eventKey:`tvet-absence:${row.id}:${link.id}`,kind:"CAMPUS_ABSENCE",title:"A confirmed learner's training absence was finalized.",href:supportHref,actorAccountId:actor.accountId})));}return {id:row.id,status:updated.status,version:updated.version};
  });},
  async createAssessment(actor,campusId,input){const data=s.parse(s.assessment,input);return work(actor,campusId,true,[MANAGE, TEACH],async(db,ctx)=>{const a=await assignmentAccess(db,ctx,actor,campusId,data.assignmentId);if(data.required&&!ctx.manager)throw s.fail(403,"Academic administration defines required completion assessments.");if(data.required&&a.intake.startedAt)throw s.fail(409,"Required completion assessments are frozen once the intake starts.");trainingDate(a,data.heldOn);
    if(!!data.deadline!==!!data.instructions) throw s.fail(400,"Provide both instructions and a deadline.");
    if(data.deadline && (!a.intake.startedAt || data.deadline<=now() || data.deadline<a.intake.startsOn ||
       +data.deadline>=+a.intake.endsOn+86400000)) throw s.fail(409,"Set a future deadline within a started intake.");
    const old=await db.tvetAssessment.findUnique({where:{assignmentId_title:{assignmentId:a.id,title:data.title}}});if(old){if((old.instructions??undefined)!==data.instructions || Number(old.deadline??0)!==Number(data.deadline??0) || ["kind","required","maxScore","passingMark"].some(k=>old[k]!==data[k])||+old.heldOn!==+data.heldOn)throw conflict();return old;}const row=await db.tvetAssessment.create({data:{campusId,...data}});if(data.required)await db.tvetIntake.update({where:{id:a.intakeId},data:{version:{increment:1}}});if(data.deadline){
      const learners=await db.tvetEnrolment.findMany({where:activeWhere(a),select:{id:true,learner:{select:{accountId:true}}}});
      await batchNotify(db,learners.map(e=>({recipientId:e.learner.accountId,actorAccountId:actor.accountId,
        kind:"CAMPUS",eventKey:"tvet-work:"+row.id+":"+e.id,title:"New training work is available in My Campus.",href:ownHref})));
    }
    await audit(db,actor,campusId,"ASSESSMENT_CREATED",{assessmentId:row.id,assignmentId:a.id,kind:data.kind,required:data.required});return row;});},
  async result(actor,campusId,assessmentId,enrolmentId,input){const data=s.parse(s.result,input);return work(actor,campusId,true,[MANAGE, TEACH],async(db,ctx)=>{const assessment=await get(db,"tvetAssessment",campusId,assessmentId),a=await assignmentAccess(db,ctx,actor,campusId,assessment.assignmentId);if(assessment.deadline && now()<assessment.deadline)throw s.fail(409,"Grade after the assignment closes.");
    if(!a.intake.startedAt)throw s.fail(409,"Start the intake before recording results.");const e=await db.tvetEnrolment.findFirst({where:{id:s.identifier(enrolmentId),...activeWhere(a)}});if(!e || await db.tvetLearner.findFirst({where:{campusId,id:e.learnerId,accountId:actor.accountId}}))throw s.fail(403,"Only other active learners in this training assignment can be assessed.");trainingDate(a,data.heldOn);if(data.heldOn>now()||data.heldOn<assessment.heldOn)throw s.fail(400,"Record an actual assessment date on or after the planned assessment date, up to today.");const outcome=s.outcomeFor(assessment,data),old=await db.tvetResult.findFirst({where:{assessmentId,enrolmentId},orderBy:{attempt:"desc"}}),updating=old&&old.attempt===data.attempt;
   if(updating?old.status!=="DRAFT"||old.version!==data.expectedVersion:data.expectedVersion!==0||data.attempt!==(old?.attempt||0)+1||(old&&(old.status!=="FINAL"||old.outcome!=="NOT_YET_COMPETENT")))throw conflict();const values={heldOn:data.heldOn,score:data.score,outcome,feedback:data.feedback,status:data.finalize?"FINAL":"DRAFT",finalizedAt:data.finalize?now():null},row=updating?await db.tvetResult.update({where:{id:old.id},data:{...values,version:{increment:1}}}):await db.tvetResult.create({data:{campusId,assessmentId,enrolmentId,attempt:data.attempt,...values}});await audit(db,actor,campusId,data.finalize?"RESULT_FINAL":"RESULT_DRAFT",{resultId:row.id,assessmentId,enrolmentId,attempt:row.attempt,version:row.version,...values});if(data.finalize){const learner=await get(db,"tvetLearner",campusId,e.learnerId);await notify(db,{recipientId:learner.accountId,eventKey:"tvet-result:"+row.id,kind:"CAMPUS_GRADES",title:"A finalized training assessment result is available in My Campus.",href:ownHref,actorAccountId:actor.accountId});}return row;
  });},
  async complete(actor,campusId,id,input){const data=s.parse(s.expected,input);return work(actor,campusId,true,[MANAGE],async db=>{const e=await get(db,"tvetEnrolment",campusId,id,enrolmentInclude);if(e.version!==data.expectedVersion||e.status!=="ACTIVE"||e.learner.status!=="ACTIVE"||!e.intake.startedAt)throw conflict();const record=await report(db,e);if(!record.progress.eligible)throw s.fail(409,"Completion requirements are not met: "+record.progress.blockers.join(" "));const row=await db.tvetEnrolment.update({where:{id:e.id},data:{status:"COMPLETED",completedAt:now(),version:{increment:1}}});await audit(db,actor,campusId,"COMPLETED",{enrolmentId:e.id,version:row.version,requirements:e.intake.requirements,progress:record.progress});await notify(db,{recipientId:e.learner.accountId,eventKey:"tvet-completed:"+e.id,kind:"CAMPUS_COMPLETION",title:"Your training program has been marked completed.",href:ownHref,actorAccountId:actor.accountId});return row;});},
  async issueCertificate(actor,campusId,id,input){const data=s.parse(s.certificate,input);return work(actor,campusId,true,[MANAGE],async db=>{const e=await get(db,"tvetEnrolment",campusId,id,enrolmentInclude);if(e.status!=="COMPLETED"||e.version!==data.expectedVersion||e.learner.status!=="ACTIVE")throw s.fail(409,"An active learner with a completed enrolment and current version is required.");if(e.certificate){if(e.certificate.title!==data.title||e.certificate.revokedAt)throw conflict();return e.certificate;}const record=await report(db,e),number="BW-TVET-"+randomUUID().toUpperCase(),row=await db.tvetCertificate.create({data:{campusId,enrolmentId:e.id,issuedById:actor.accountId,number,title:data.title,issuedAt:now(),snapshot:json({institution:record.schoolName,learner:person(e.learner.account),program:e.intake.program.name,intake:e.intake.name,section:e.section.name,completedAt:e.completedAt,attendancePercent:record.progress.attendancePercent,assessments:record.progress.assessments})}});await audit(db,actor,campusId,"CERTIFICATE_ISSUED",{certificateId:row.id,enrolmentId:e.id,number});await notify(db,{recipientId:e.learner.accountId,eventKey:"tvet-certificate:"+row.id,kind:"CAMPUS_CERTIFICATE",title:"Your training certificate or achievement record is available in My Campus.",href:ownHref,actorAccountId:actor.accountId});return row;});},
  async revokeCertificate(actor,campusId,id,input){const data=s.parse(s.revocation,input);return work(actor,campusId,true,[MANAGE],async db=>{const c=await get(db,"tvetCertificate",campusId,id);if(c.version!==data.expectedVersion||c.revokedAt)throw conflict();const row=await db.tvetCertificate.update({where:{id:c.id},data:{revokedAt:now(),revocationReason:data.reason,version:{increment:1}}});await audit(db,actor,campusId,"CERTIFICATE_REVOKED",{certificateId:c.id,reason:data.reason,version:row.version});const e=await get(db,"tvetEnrolment",campusId,c.enrolmentId,{learner:true});await notify(db,{recipientId:e.learner.accountId,eventKey:"tvet-certificate-revoked:"+c.id,kind:"CAMPUS_CERTIFICATE",title:"Your training certificate status has changed. View its record in My Campus.",href:ownHref,actorAccountId:actor.accountId});return row;});},
  async staffReport(actor,campusId,id){return work(actor,campusId,false,[MANAGE],async db=>report(db,await get(db,"tvetEnrolment",campusId,id,enrolmentInclude)));},
  async myCampus(actor){return tx(async db=>{await live(db,actor);const rows=await db.tvetEnrolment.findMany({where:{learner:{accountId:actor.accountId}},include:{...enrolmentInclude,learner:{include:{account:{select:identity},campus:{select:{displayName:true,organization:{select:{profilePhotoId:true}}}}}}},orderBy:{createdAt:"desc"}}),available=new Map();for(const id of new Set(rows.map(r=>r.campusId))){try{await eligible(db,id);available.set(id,true);}catch(e){if(e.status!==403)throw e;available.set(id,false);}}await live(db,actor);return {items:rows.map(r=>({engine:"TVET",id:r.id,campusId:r.campusId,schoolName:r.learner.campus.displayName,photoId:r.learner.campus.organization?.profilePhotoId??null,status:r.status,studentStatus:r.learner.status,available:available.get(r.campusId),year:r.intake.program.name,period:r.intake.name,section:r.section.name,message:r.status==="PRE_REGISTERED"?`Welcome, ${r.learner.account.person.firstName}! Your training enrolment is confirmed. Your Campus access is being finalized by ${r.learner.campus.displayName}.`:null}))};});},
  async answer(actor,enrolmentId,input) {
    const {assessmentId,answer}=s.parse(s.answer,input);
    return tx(async db=>{
      await live(db,actor,true);
      const where={id:s.identifier(enrolmentId),status:"ACTIVE",learner:{accountId:actor.accountId,status:"ACTIVE"}};
      const record=await db.tvetEnrolment.findFirst({where});
      if(!record) throw s.fail(403,"Active learner enrollment required.");
      const {campusId}=record;
      await db.account.updateMany({where:{id:actor.accountId,status:"ACTIVE"},data:{identityRevision:{increment:0}}});
      await db.organization.updateMany({where:{id:campusId,status:"ACTIVE"},data:{staffVersion:{increment:0}}});
      await live(db,actor,true);
      await eligible(db,campusId);
      const task=await get(db,"tvetAssessment",campusId,assessmentId,{assignment:{include:assignmentInclude}});
      const a=task.assignment;
      if(!task.deadline || !a.intake.startedAt || a.instructorId===actor.accountId ||
        !await db.tvetEnrolment.findFirst({where:{...activeWhere(a),...where}}))
        throw s.fail(403,"Training assignment unavailable.");
      const key={campusId,enrolmentId,assessmentId};
      const last=await db.tvetSubmission.findFirst({where:key,orderBy:{revision:"desc"}});
      const submittedAt=now();
      if(submittedAt>=task.deadline) throw s.fail(409,"Assignment closed.");
      const revision=(last?.revision??0)+1;
      const row=await db.tvetSubmission.create({data:{...key,revision,submittedAt,answer},
        select:{id:true,revision:true,submittedAt:true,answer:true}});
      await audit(db,actor,campusId,"WORK_SUBMITTED",{assessmentId,enrolmentId,submissionId:row.id,revision});
      return row;
    });
  },
  async learnerReport(actor,id,asSupporter=false){return tx(async db=>{await live(db,actor);const where={id:s.identifier(id),status:{in:["ACTIVE","COMPLETED"]},learner:{status:"ACTIVE",account:{status:"ACTIVE"},...(asSupporter?{supporters:{some:{supporterId:actor.accountId,status:"CONFIRMED",relationship:{in:academicRelationships}}}}:{accountId:actor.accountId})}},e=await db.tvetEnrolment.findFirst({where,include:enrolmentInclude});if(!e)throw s.fail(403,"Active learner ownership or a confirmed parent or guardian relationship is required.");await eligible(db,e.campusId);const record=await report(db,e),announcements=await db.campusAnnouncement.findMany({where:{campusId:e.campusId,audience:"CAMPUS",withdrawnAt:null},select:{id:true,title:true,body:true,createdAt:true},orderBy:{createdAt:"desc"},take:50});await live(db,actor);await eligible(db,e.campusId);if(!await db.tvetEnrolment.findFirst({where,select:{id:true}}))throw s.fail(403,"Your learner access has changed. Reload your Campus access.");
    if(!asSupporter && e.status==="ACTIVE" && e.intake.startedAt){
      const tasks=record.progress.assessments.filter(task=>task.deadline);
      const submissions=tasks.length ? await db.tvetSubmission.findMany({
        where:{campusId:e.campusId,enrolmentId:e.id,assessmentId:{in:tasks.map(task=>task.id)}},
        select:{id:true,assessmentId:true,answer:true,revision:true,submittedAt:true},orderBy:{revision:"desc"},
      }) : [];
      const instant=now();
      record.writtenWork=tasks.map(({id,title,maxScore,instructions,deadline})=>({
        id,title,maxScore,instructions,deadline,closed:instant>=deadline,
        attempts:submissions.filter(row=>row.assessmentId===id),
      }));
    }
    for(const task of record.progress.assessments) {
      delete task.instructions;
      delete task.deadline;
    }
    return {...record,announcements};});},
  async linkSupporter(actor,campusId,input){const data=s.parse(s.support,input);return work(actor,campusId,true,[REGISTER],async db=>{const learner=await get(db,"tvetLearner",campusId,data.learnerId),a=await db.account.findUnique({where:{username:data.username},select:{id:true,status:true,emailVerifiedAt:true}});if(a?.status!=="ACTIVE"||!a.emailVerifiedAt||a.id===learner.accountId)throw s.fail(400,"Choose a different active parent, guardian or sponsor with verified email.");const old=await db.tvetSupporter.findUnique({where:{learnerId_supporterId:{learnerId:learner.id,supporterId:a.id}}});if(old&&old.status!=="REVOKED"){if(old.relationship!==data.relationship)throw conflict();return old;}const row=old?await db.tvetSupporter.update({where:{id:old.id},data:{status:"PENDING",relationship:data.relationship,confirmedAt:null,version:{increment:1}}}):await db.tvetSupporter.create({data:{campusId,learnerId:learner.id,supporterId:a.id,relationship:data.relationship}});await audit(db,actor,campusId,"SUPPORTER_INVITED",{supporterLinkId:row.id,learnerId:learner.id,supporterId:a.id,relationship:data.relationship});await notify(db,{recipientId:a.id,eventKey:`tvet-support:${row.id}:${row.version}`,kind:"CAMPUS_GUARDIAN",title:"A training institution has requested confirmation of your learner relationship.",href:supportHref,actorAccountId:actor.accountId});return row;});},
  async supporters(actor){return tx(async db=>{await live(db,actor);const rows=await db.tvetSupporter.findMany({where:{supporterId:actor.accountId,status:{not:"REVOKED"},learner:{status:"ACTIVE",account:{status:"ACTIVE"}}},include:{learner:{include:{account:{select:identity},campus:{select:{displayName:true}},enrolments:{where:{status:{in:["ACTIVE","COMPLETED"]}},include:{intake:true},orderBy:{createdAt:"desc"}}}}},orderBy:{createdAt:"desc"}});
   const allowed = new Set();
   for (const id of new Set(rows.map(row => row.campusId))) {
     try { await eligible(db,id); allowed.add(id); }
     catch (error) { if (error.status !== 403) throw error; }
   }
   await live(db,actor);
   return {items:rows.filter(row=>allowed.has(row.campusId)).map(r=>({engine:"TVET",id:r.id,campusId:r.campusId,version:r.version,status:r.status,relationship:r.relationship,schoolName:r.learner.campus.displayName,student:person(r.learner.account),registrations:r.status==="CONFIRMED"&&academicRelationships.includes(r.relationship)&&r.learner.status==="ACTIVE"?r.learner.enrolments.map(e=>({id:e.id,period:e.intake.name,status:e.status})):[]}))};});},
  async supporterDecision(actor,id,input,campusId=null){const data=s.parse(s.supportDecision,input);return tx(async db=>{await live(db,actor,true);if(campusId)await staff(db,actor,campusId,true,[REGISTER]);const link=await db.tvetSupporter.findFirst({where:{id:s.identifier(id),...(campusId?{campusId}:{supporterId:actor.accountId})}});if(!link)throw s.fail(404,"Learner relationship is unavailable.");if(!campusId)await db.organization.update({where:{id:link.campusId},data:{staffVersion:{increment:0}}});const row=await db.tvetSupporter.findUnique({where:{id:link.id}});if(row.version!==data.expectedVersion||row.status==="REVOKED")throw conflict();if(data.decision==="CONFIRM"&&(campusId||row.status!=="PENDING"))throw s.fail(403,"Only the invited parent, guardian or sponsor can confirm this relationship.");if(data.decision==="CONFIRM"){
    await eligible(db,row.campusId);
    if(!await db.tvetLearner.findFirst({where:{id:row.learnerId,campusId:row.campusId,status:"ACTIVE",account:{status:"ACTIVE"}},select:{id:true}}))
      throw s.fail(403,"Learner unavailable.");
  }const updated=await db.tvetSupporter.update({where:{id:row.id},data:{status:data.decision==="CONFIRM"?"CONFIRMED":"REVOKED",confirmedAt:data.decision==="CONFIRM"?now():null,version:{increment:1}}});await audit(db,actor,row.campusId,"SUPPORTER_"+data.decision,{supporterLinkId:row.id,learnerId:row.learnerId,supporterId:row.supporterId});await live(db,actor,true);if(campusId)await staff(db,actor,campusId,false,[REGISTER]);return {id:updated.id,status:updated.status,version:updated.version};});}
 };
}

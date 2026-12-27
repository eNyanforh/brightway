import { reserveAgainstMoves } from "./degree-exceptions.js";
import { academicClock } from "./degree-policy.js";
import { campusError as fail } from "./campus.schema.js";

const fields = ({name,description,objectives,hours,credits,elective}) => ({name,description,objectives,hours,credits,elective});

export async function reviseCatalog({db,key,get},kind,input) {
  const course = await get("course",input.courseId,{archived:false,curriculum:{program:{archived:false}}});
  if (kind === "duplicateCourse") {
    const copy = await db.degreeCourse.create({data:{...key,...fields(course),code:input.code,
      curriculumId:course.curriculumId,published:false,archived:false}});
    const requirements = await db.degreeRequirement.findMany({where:{...key,courseId:course.id},
      select:{requiredId:true,concurrent:true}});
    if (requirements.length) await db.degreeRequirement.createMany({data:requirements.map(r=>({...key,...r,courseId:copy.id}))});
    return copy;
  }
  if (course.published || course.revision!==input.revision)
    throw fail(409,"Only the current draft is editable. Refresh or duplicate the course.");
  await db.degreeRevision.create({data:{...key,courseId:course.id,revision:course.revision,snapshot:fields(course)}});
  return db.degreeCourse.update({where:{...key,id:course.id},data:{...fields(input),revision:{increment:1}}});
}

export async function reschedule(ctx,input,active,instant) {
  const {db,key,get,rights} = ctx;
  const {offeringId,revision,username,...schedule} = input;
  const section = await get("offering",offeringId,active);
  if (section.revision!==revision) throw fail(409,"The timetable changed. Reload before continuing.");
  if (await db.degreeException.findFirst({where:{...key,offeringId,OR:[
    {originalDate:{gte:academicClock(instant,ctx.settings.timezone).date}},{end:{gt:instant}}]}}))
    throw fail(409,"This section has upcoming individual class changes.");
  const lecturer = await db.account.findFirst({where:{username,status:"ACTIVE",emailVerifiedAt:{not:null}},select:{id:true}});
  if (!lecturer || !(await rights(lecturer.id)).includes("organization.campus.teach"))
    throw fail(409,"Select an authorized lecturer.");
  if (await db.degreeEnrollment.findFirst({where:{...key,offeringId,status:{in:["PENDING","ACTIVE"]},student:{accountId:lecturer.id}}}))
    throw fail(409,"Choose a lecturer who is not registered in this section.");
  if (lecturer.id!==section.teacherId && await db.degreeMeeting.findFirst({where:{...key,offeringId,cancelled:false,endsAt:{gt:instant}}}))
    throw fail(409,"Cancel future meetings before assigning a different lecturer.");
  const roster = await db.degreeEnrollment.findMany({where:{...key,offeringId,status:"ACTIVE"},select:{studentId:true}});
  const conflict = await db.degreeOffering.findFirst({where:{...key,...active,termId:section.termId,id:{not:offeringId},
    weekday:schedule.weekday,startMinute:{lt:schedule.endMinute},endMinute:{gt:schedule.startMinute},
    OR:[{teacherId:lecturer.id},...(section.mode==="ONLINE"?[]:[{room:{equals:schedule.room,mode:"insensitive"},mode:{not:"ONLINE"}}]),
      {degreeEnrollmentRows:{some:{status:"ACTIVE",studentId:{in:roster.map(r=>r.studentId)}}}}]}});
  if (conflict) throw fail(409,"Time conflicts with another lecturer, student or room booking.");
  await reserveAgainstMoves(ctx,{...section,...schedule,teacherId:lecturer.id},roster.map(r=>r.studentId),active,instant);
  const updated = await db.degreeOffering.update({where:{...key,id:offeringId},data:{
    ...schedule,teacherId:lecturer.id,revision:{increment:1}}});
  await db.virtualCampusAudit.create({data:{...key,actorId:ctx.accountId,action:"SCHEDULE_CHANGED",
    data:{offeringId,revision,teacherId:section.teacherId,room:section.room,weekday:section.weekday,
      startMinute:section.startMinute,endMinute:section.endMinute}}});
  return updated;
}

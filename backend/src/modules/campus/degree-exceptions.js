import { academicClock, movedClassConflict } from "./degree-policy.js";
import { campusError as fail } from "./campus.schema.js";
import { checkClassDate } from "./degree-calendar.js";

export async function changeSession(ctx,input,active,instant) {
  const {db,key,get,settings} = ctx;
  const {offeringId,originalDate,startsAt:start,endsAt:end,room} = input;
  const row = await get("offering",offeringId,active,{include:{term:true}});
  const clock = d => academicClock(d,settings.timezone);
  const today = clock(instant);
  if ((new Date(originalDate).getUTCDay() || 7)!==row.weekday ||
    originalDate<today.date || (originalDate===today.date && today.minute>=row.startMinute) ||
    originalDate<clock(row.term.start).date || originalDate>clock(new Date(row.term.end.getTime()-1)).date)
    throw fail(409,"Select an upcoming scheduled class date in this period.");
  if (!start) return db.degreeException.create({data:{...key,offeringId,originalDate}});
  const from=clock(start), to=clock(end);
  if (start<=instant || start<row.term.start || end>row.term.end || from.date!==to.date || to.minute<=from.minute)
    throw fail(409,"Choose a future interval on one local date in the term.");
  await checkClassDate(ctx,row.termId,start,end);
  const seats = await db.degreeEnrollment.findMany({where:{...key,offeringId,status:"ACTIVE"},select:{studentId:true}});
  const participants = [{teacherId:row.teacherId},{degreeEnrollmentRows:{some:{status:"ACTIVE",studentId:{in:seats.map(s=>s.studentId)}}}}];
  const roomMatch = {room:{equals:room,mode:"insensitive"}};
  const physical = row.mode!=="ONLINE";
  const weekly = await db.degreeOffering.findFirst({where:{...key,...active,termId:row.termId,
    ...(originalDate===from.date && {id:{not:offeringId}}),weekday:from.weekday,
    startMinute:{lt:to.minute},endMinute:{gt:from.minute},exceptions:{none:{originalDate:from.date}},
    OR:[...participants,...(physical?[{...roomMatch,mode:{not:"ONLINE"}}]:[])]}});
  const overlap = {...key,start:{lt:end},end:{gt:start},OR:[{offering:{...active,OR:participants}},...(physical?[roomMatch]:[])]};
  if (weekly || await db.degreeException.findFirst({where:overlap}) ||
      await db.degreeSitting.findFirst({where:{...overlap,cancelled:false}}) ||
      await db.degreeMeeting.findFirst({where:{...key,cancelled:false,startsAt:{lt:end},endsAt:{gt:start},offering:{...active,OR:participants}}}))
    throw fail(409,"A lecturer, student or room is unavailable at this time.");
  return db.degreeException.create({data:{...key,offeringId,originalDate,start,end,room}});
}

export async function checkMovedClasses({db,key,settings},incoming,current,instant) {
  if (!current.length) return;
  const scope = {...key,offeringId:{in:[incoming.id,...current.map(r=>r.id)]}};
  const changes = await db.degreeException.findMany({where:{...scope,OR:[
    {end:{gt:instant}},{originalDate:{gte:academicClock(instant,settings.timezone).date}}
  ]}});
  if (!changes.some(c=>c.start)) return;
  const exams = await db.degreeSitting.findMany({where:{...scope,cancelled:false,end:{gt:instant}}});
  const live = await db.degreeMeeting.findMany({where:{...scope,cancelled:false,endsAt:{gt:instant}},
    select:{offeringId:true,startsAt:true,endsAt:true}});
  const events = exams.concat(live.map(m=>({offeringId:m.offeringId,start:m.startsAt,end:m.endsAt})));
  if (movedClassConflict(incoming,current,changes,events,settings.timezone))
    throw fail(409,"Rescheduled class conflict.");
}

// A move must reserve its replacement interval even when a competing booking
// is created afterwards. Restrict every lookup to this campus and open term.
export async function reserveAgainstMoves(ctx,section,studentIds,active,instant,event) {
  const {db,key,settings} = ctx;
  const room = event ? event.room : section.mode !== "ONLINE" && section.room;
  const participants = [{teacherId:section.teacherId}];
  if (studentIds.length) participants.push({degreeEnrollmentRows:{some:{status:"ACTIVE",studentId:{in:studentIds}}}});
  const scope = {...active,termId:section.termId};
  const where = {...key,offering:scope,
    OR:[{offering:{OR:participants}},...(room?[{room:{equals:room,mode:"insensitive"},offering:{mode:{not:"ONLINE"}}}]:[])]};
  const failConflict = () => { throw fail(409,"Conflicting rescheduled class."); };
  if (event) {
    if (await db.degreeException.findFirst({where:{...where,start:{lt:event.endsAt},end:{gt:event.startsAt}}})) failConflict();
    return;
  }
  const moves = await db.degreeException.findMany({where:{...where,end:{gt:instant}},select:{start:true,end:true}});
  for (const move of moves) {
    const from = academicClock(move.start,settings.timezone);
    if (from.weekday===section.weekday && from.minute<section.endMinute &&
        academicClock(move.end,settings.timezone).minute>section.startMinute) failConflict();
  }
}

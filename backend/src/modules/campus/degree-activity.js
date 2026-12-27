import { academicClock, classAgenda } from "./degree-policy.js";
// Derive scope from the already authorized dashboard. Registrar access alone
// never grants access to class discussion bodies or instructor summaries.
export async function degreeActivity(ctx, data, instant, released) {
  const {db,key,me,members,manager} = ctx;
  const current = {start:{lte:instant},end:{gt:instant}};
  data.current = await db.degreeTerm.findFirst({where:{...key,...current,closed:false},
    select:{name:true,year:{select:{name:true}}}});
  if (manager) {
    data.activity = await db.virtualCampusAudit.findMany({ where:{...key,action:{startsWith:"DEGREE_"}},
      select:{id:true,action:true,createdAt:true},orderBy:{createdAt:"desc"},take:8 });
    data.counts.registrations = await db.degreeEnrollment.count({where:{...key,status:"PENDING"}});
  }
  const authorized = data.offerings.filter(row => row.assigned || row.enrolled);
  if (!authorized.length) return;
  const scope = {...key,offeringId:{in:authorized.map(row => row.id)}};
  const zone = ctx.settings.timezone;
  const today = academicClock(instant,zone).date;
  const until = new Date(Date.parse(today)+7*86400000);
  const horizon = new Date(until.getTime()+86400000);
  const changes = await db.degreeException.findMany({where:{...scope,OR:[
    {originalDate:{gte:today,lt:until.toISOString().slice(0,10)}},{start:{lt:horizon},end:{gt:instant}}
  ]}});
  // A calendar window belongs to one term. Load all visible terms together,
  // then apply their holidays before merging the seven-day agenda.
  const sectionsByTerm = new Map();
  for (const row of authorized) {
    if (!sectionsByTerm.has(row.termId)) sectionsByTerm.set(row.termId, []);
    sectionsByTerm.get(row.termId).push(row);
  }
  // Include earlier local-day windows that overlap a still-running class.
  // As with horizon, pad the UTC date by one day for all campus offsets.
  const lowerBound = new Date(Date.parse(today) - 86400000);
  const holidays = await db.degreeWindow.findMany({
    where: {...key, termId:{in:[...sectionsByTerm.keys()]}, cancelled:false,
      category:"HOLIDAY", start:{lt:horizon}, end:{gt:lowerBound}},
    select: {termId:true, start:true, end:true}
  });
  data.agenda = [];
  for (const [termId, rows] of sectionsByTerm) {
    const windows = holidays.filter(window => window.termId === termId);
    data.agenda.push(...classAgenda(rows, changes, windows, instant, zone));
  }
  data.agenda.sort((a,b) => a.date.localeCompare(b.date) || a.minute - b.minute);
  data.announcements = await db.degreePost.findMany({where:{...scope,kind:"ANNOUNCEMENT",hidden:false},
    select:{id:true,offeringId:true,body:true,createdAt:true},orderBy:{createdAt:"desc"},take:5});
  data.sessions = await db.degreeMeeting.findMany({where:{...scope,cancelled:false,endsAt:{gt:instant}},
    select:{id:true,offeringId:true,startsAt:true,endsAt:true},orderBy:{startsAt:"asc"},take:8});
  const teaching = authorized.filter(row => row.assigned);
  if (teaching.length) {
    const where = {...members,offeringId:{in:teaching.map(row => row.id)}};
    const groups = await db.degreeEnrollment.groupBy({by:["offeringId"],where,_count:{_all:true}});
    const seats = new Map(groups.map(g => [g.offeringId,g._count._all]));
    for (const row of teaching) row.students = seats.get(row.id) ?? 0;
    data.teaching = { sections:teaching.length, students:await db.degreeStudent.count({
      where:{...key,degreeEnrollmentRows:{some:where}} }) };
  }
  if (!me) return;
  const enrolled = authorized.filter(row => row.enrolled);
  const own = {...key,offeringId:{in:enrolled.map(row => row.id)}};
  const modules = await db.degreeModule.findMany({where:{...own,...released},select:{offeringId:true,
    degreeLessonRows:{where:{published:true},select:{_count:{select:{degreeProgressRows:{where:{studentId:me.id}}}}}}}});
  const attendance = await db.degreeAttendance.groupBy({by:["offeringId","mark"],
    where:{...own,studentId:me.id,finalizedAt:{not:null}},_count:{_all:true}});
  const stats = new Map(enrolled.map(row => [row.id,{total:0,completed:0,present:0,marked:0}]));
  for (const module of modules) {
    const row = stats.get(module.offeringId);
    row.total += module.degreeLessonRows.length;
    for (const lesson of module.degreeLessonRows) row.completed += Number(lesson._count.degreeProgressRows > 0);
  }
  for (const group of attendance) {
    if (group.mark === "EXCUSED") continue;
    const row = stats.get(group.offeringId);
    row.marked += group._count._all;
    if (["PRESENT","LATE"].includes(group.mark)) row.present += group._count._all;
  }
  for (const row of enrolled) row.progress = stats.get(row.id);
}

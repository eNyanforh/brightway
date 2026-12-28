import { publishedTermTotals, assessmentData, changeAssessment } from "./degree-assessments.js";
import { changeSession, checkMovedClasses, reserveAgainstMoves } from "./degree-exceptions.js";
import { reviseCatalog, reschedule } from "./degree-catalog.js";
import { changeDuty } from "./degree-duties.js";
import { recordRollCall } from "./degree-roll-call.js";
import { notifyClass } from "./degree-notices.js";
import { appointments, changeAppointment, leadership } from "./degree-appointments.js";
import { addDrop, changeCalendar, checkClassDate } from "./degree-calendar.js";
import { degreeActivity } from "./degree-activity.js";
import { randomUUID } from "node:crypto";
import { campusError as fail, campusId, campusParse, assessEligibility, enginesEligible } from "./campus.schema.js";
import { campusMemberPermissions } from "./campus-permissions.js";
import { assertMfaSession } from "../auth/mfa.service.js";
import { createsCycle, studentNumber, overlaps, canTransition } from "./degree-policy.js";
import { materials, privateMaterials } from "./degree-materials.js";
import { degreeInputs, degreePages } from "./degree.schema.js";

const engine = "HIGHER_EDUCATION";
const MANAGE = "organization.campus.academics.manage";
const TEACH = "organization.campus.teach";
const REGISTER = "organization.campus.register";
const denied = () => fail(403, "Degree workspace access denied.");
const stale = () => fail(409, "Academic records changed. Reload and check the current status.");
const missing = () => fail(404, "Academic record unavailable.");
const model = name => "degree" + name[0].toUpperCase() + name.slice(1);
const accountView = { select: { username: true, person: { select: { firstName: true, lastName: true } } } };
const studentView = { include: { account: accountView } };
const offeringView = { include: { course: true, term: true, teacher: accountView } };
const accepted = campusId => ({
  status: "ACCEPTED", withdrawnAt: null, schoolRegistration: null, tvetEnrolment: null, degreeStudent: null,
  applicant: { status: "ACTIVE", emailVerifiedAt: { not: null } },
  cycle: { organizationId: campusId, status: { not: "CANCELLED" } },
});
const active = { archived: false, term: { closed: false }, course: { archived: false, published: true, curriculum: { program: { archived: false } } } };

async function currentDuties(db, key, membership) {
  return membership ? await db.degreeDuty.findMany({where:{...key,revoked:false,membershipId:membership.id,
        memberVersion:membership.version,offering:active},select:{role:true,offeringId:true,
        offering:{select:{id:true,section:true,course:{select:{code:true}},term:{select:{name:true}}}}}}) : [];
}

// Navigation only. Never translate a portfolio or section duty into a grant.
export async function hasDegreeAssignment(db, campusId, membership) {
  const key = { campusId };
  return (await appointments(db, key, membership)).length > 0 ||
    (await currentDuties(db, key, membership)).length > 0;
}

export function degreeService({ transaction, now, materialStorage = privateMaterials() }) {
  const released = () => ({ published:true, archived:false, OR:[{releaseAt:null},{releaseAt:{lte:now()}}] });
  async function run(actor, id, write, fn) {
    const key = { campusId: campusId(id) };
    if (!actor?.accountId || !actor.sessionId) throw denied();
    const accountId = actor.accountId;
    return transaction(async db => {
      if (write) {
        // Same lock order as Campus activation. Serialize counters, capacity and enrollment checks.
        await db.account.updateMany({ where: { id: accountId, status: "ACTIVE" }, data: { identityRevision: { increment: 0 } } });
        await db.organization.updateMany({ where: { id, status: "ACTIVE" }, data: { staffVersion: { increment: 0 } } });
      }
      const session = await db.session.findFirst({ where: { id: actor.sessionId, accountId, expiresAt: { gt: now() } } });
      const user = await db.account.findUnique({ where: { id: accountId }, select: { status: true, emailVerifiedAt: true } });
      if (!session || user?.status !== "ACTIVE" || !user.emailVerifiedAt) throw denied();
      if ((await db.mfaFactor.findUnique({ where: { accountId } }))?.enabled) await assertMfaSession(db, accountId, actor.sessionId, now());
      const org = await db.organization.findUnique({ where: { id }, include: { campus: true, request: { select: { status: true } }, locations: true } });
      if (org?.campus?.status !== "ACTIVE" || org.campus.configurationStatus !== "READY" || !org.campus.enabledEngines.includes(engine)) throw denied();
      const product = await db.productAvailability.findUnique({ where: { product_countryCode: { product: "VIRTUAL_CAMPUS", countryCode: "LR" } } });
      const eligibility = assessEligibility(org, product);
      if (!eligibility.eligible || !enginesEligible(org.campus, eligibility)) throw denied();
      const rights = async uid => {
        const member = await db.organizationMembership.findFirst({ where: { accountId: uid, organizationId: id, enabled: true } });
        return campusMemberPermissions(db, org.campus, member, engine);
      };
      const membership = await db.organizationMembership.findFirst({where:{organizationId:id,accountId,enabled:true}});
      const primary = membership?.role === "PRIMARY_ADMIN";
      const posts = await appointments(db,key,membership);
      const grants = await campusMemberPermissions(db,org.campus,membership,engine);
      const manager = grants.includes(MANAGE), registrar = grants.includes(REGISTER), teacher = grants.includes(TEACH);
      const me = await db.degreeStudent.findFirst({ where: { ...key, accountId, status: "ACTIVE" }, include: { curriculum: { include: { program: true } } } });
      const duties = await currentDuties(db, key, membership);
      if (!manager && !registrar && !teacher && !me && !posts.length && !duties.length) throw denied();
      const settings = await db.degreeSettings.findUnique({ where: key });
      async function get(type, rowId, where = {}, view = {}) {
        const row = await db[model(type)].findFirst({ where: { ...where, ...key, id: rowId }, ...view });
        if (!row) throw missing();
        return row;
      }
      const members = { ...key, status: "ACTIVE", student: { status: "ACTIVE", account: { status: "ACTIVE" } } };
      const mine = me ? { degreeEnrollmentRows: { some: { ...members, studentId: me.id } } } : null;
      const teaching = teacher ? { teacherId: accountId } : null;
      const visible = { ...key, ...active, ...(!manager && !registrar && { OR: [mine, teaching].filter(Boolean) }) };
      async function room(offeringId) {
        const offering = await get("offering", offeringId, visible, offeringView);
        const instructor = teacher && offering.teacherId === accountId;
        const enrolled = me && await db.degreeEnrollment.findFirst({ where: { ...members, offeringId, studentId: me.id } });
        if (instructor && await db.degreeEnrollment.findFirst({where:{...key,offeringId,status:"ACTIVE",student:{accountId}}}))
          throw denied();
        if (!instructor && !enrolled) throw denied();
        return { offering, instructor, enrolled };
      }
      async function accessibleLesson(offeringId,lessonId) {
        if (!me) throw denied();
        const lesson = await get("lesson",lessonId,{ published:true, module:{ offeringId,...released() } },
          { include:{module:{select:{sequential:true}}} });
        if (lesson.module.sequential && await db.degreeLesson.findFirst({ where:{
          ...key,moduleId:lesson.moduleId,published:true,position:{lt:lesson.position},
          degreeProgressRows:{none:{studentId:me.id}}
        },select:{id:true} })) throw denied();
      }
      return fn({ duties, primary, posts, accessibleLesson, db, key, org, manager, registrar, teacher, me, settings, get, room, rights, visible, members, accountId });
    });
  }

  async function dashboard(ctx,pages) {
    const size = 50;
    const slice = name => ({skip:((pages[name] ?? 1)-1)*size,take:size+1});
    const pagination = {};
    function trim(data,name) {
      const current = pages[name] ?? 1;
      const more = data[name].length > size;
      if (more) data[name].pop();
      if (more || current>1) pagination[name] = {current,more};
    }
    const { db, key, org, manager, registrar, teacher, me, settings, visible, accountId } = ctx;
    const data = { pagination,primary:ctx.primary, manager, registrar, teacher, me, institution: org.name, settings: settings && {
      timezone: settings.timezone, subtype: settings.subtype, maxCredits: settings.maxCredits, ...(manager && settings),
    } };
    const location = org.locations.find(row => row.primary && row.verifiedAt);
    data.contact = { website:org.website, email:org.contactEmail, phone:org.phoneNumber,
      address:location && [location.address,location.city,location.region,location.countryCode].filter(Boolean).join(", "),
      verifiedAt:org.verifiedAt };
    data.calendar = await db.degreeWindow.findMany({where:{...key,cancelled:false,term:{closed:false},end:{gt:now()}},
      orderBy:{start:"asc"},take:100});
    data.offerings = await db.degreeOffering.findMany({ where: visible, ...offeringView, orderBy: [{ weekday: "asc" }, { startMinute: "asc" },{id:"asc"}], ...slice("offerings") });
    trim(data,"offerings");
    data.exceptions = await db.degreeException.findMany({where:{...key,offeringId:{in:data.offerings.map(r=>r.id)}},
      orderBy:{originalDate:"asc"},take:500});
    data.duties = ctx.duties;
    if (ctx.primary) data.delegations = await db.degreeDuty.findMany({where:{...key,revoked:false},select:{
      id:true,role:true,offering:{select:{section:true,course:{select:{code:true}},term:{select:{name:true}}}},
      membership:{select:{account:{select:{username:true}}}}}});
    // Examination visibility follows current assignments across every offering page.
    const exams = ctx.duties.filter(r=>r.role==="EXAM_OFFICER").map(r=>r.offeringId);
    data.sittings = await db.degreeSitting.findMany({where:{...key,cancelled:false,end:{gt:now()},offering:{...active,
      OR:[{id:{in:exams}}, ...(teacher ? [{teacherId:accountId}] : []), ...(me ? [{degreeEnrollmentRows:{some:{status:"ACTIVE",studentId:me.id}}}] : [])]}},
      include:{offering:{select:{section:true,course:{select:{code:true}},term:{select:{name:true}}}}},orderBy:[{start:"asc"},{id:"asc"}],take:100});
    if (me) {
      // Records outlive classroom visibility. Scope to this active student and
      // active enrollments, including closed terms. Never project grading notes.
      data.transcript = await db.degreeEnrollment.findMany({
        where: { ...key, studentId: me.id, status:"ACTIVE", results:{some:{}} },
        orderBy: [{ offering:{ term:{ start:"desc" } } }, { id:"asc" }],
        select: {
          id:true,
          offering:{ select:{
            term:{select:{ id:true, name:true, year:{select:{name:true}} }},
            course:{select:{ code:true, name:true, credits:true }},
          }},
          results:{ orderBy:{revision:"desc"}, select:{
            revision:true, grade:true, gradePoints:true, earned:true, maximum:true, createdAt:true,
          }},
        },
      });
      data.termTotals = publishedTermTotals(data.transcript);
      data.history = await db.degreeRegistration.findMany({where:{...key,studentId:me.id},
        select:{id:true,termId:true,curriculumId:true,term:{select:{name:true,start:true,end:true,gradingBands:true,year:{select:{name:true}}}},
          curriculum:{select:{level:true,revision:true}}},orderBy:{term:{start:"desc"}}});
      data.credits = await db.degreePriorCredit.findMany({ where:{ ...key, studentId:me.id },
        select:{ credits:true, createdAt:true, course:{select:{code:true,name:true}} }, orderBy:{createdAt:"desc"} });
      const own = await db.degreeEnrollment.findMany({ where: { ...key, studentId: me.id, status: { in: ["ACTIVE","PENDING"] } },
        select: { offeringId: true, status: true, requestId: true } });
      const mine = new Map(own.map(r => [r.offeringId,r]));
      data.offerings = data.offerings.map(row => ({ ...row, enrolled: mine.get(row.id)?.status === "ACTIVE" }));
      const instant = now();
      const available = await db.degreeOffering.findMany({ where: { ...key, ...active,
        term: { closed:false, OR:[{ opens:{lte:instant}, closes:{gt:instant} },{ windows:{some:addDrop(instant)} }] },
        OR:data.history.map(r => ({termId:r.termId,course:{ ...active.course,curriculumId:r.curriculumId }})),
        degreeEnrollmentRows: { none: { studentId: me.id, status: "ACTIVE" } } },
        select: { id: true, course: { select: { code: true, name: true, credits: true } },
          section: true, term: { select: { name: true } }, weekday: true, startMinute: true, endMinute: true },
        orderBy: { id: "asc" }, ...slice("available") });
      data.available = available.map(o => ({ ...o, requestId: mine.get(o.id)?.requestId }));
      trim(data,"available");
    }
    if (registrar) {
      // Project only registrar decisions. A later archive must not erase
      // graduation, transfer or suspension evidence from the register.
      const decisions = await db.virtualCampusAudit.findMany({
        where: { ...key, action: "DEGREE_STATUS" },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...slice("progression"),
        select: { id: true, createdAt: true, data: true },
      });
      data.progression = decisions.map(({ id, createdAt, data }) => ({
        id, createdAt, number: data.number, previous: data.previous, status: data.status,
      }));
      trim(data, "progression");
      const eligible = accepted(key.campusId);
      data.admission = await db.admissionApplication.findMany({
        where: { ...eligible, cycle: { ...eligible.cycle, program: { degreePrograms: { some: { ...key, archived:false } } } } },
        select: { id:true, applicant:{ select:{username:true} }, cycle:{ select:{title:true, programId:true} } },
        orderBy:{ id:"asc" }, ...slice("admission") });
      data.requests = await db.degreeEnrollment.findMany({ where: { ...key, status: "PENDING" }, ...slice("requests"),
        orderBy: [{ createdAt: "asc" },{id:"asc"}], select: { requestId: true, student: { select: { number: true, status: true } },
          offering: { select: { section: true, course: { select: { code: true } }, term: { select: { name: true } } } } } });
      for (const name of ["admission","requests"]) trim(data,name);
    }
    if (manager || registrar) {
      data.source = manager ? await db.program.findMany({ where: { organizationId:key.campusId, status:"PUBLISHED" },
        select:{id:true,title:true}, orderBy:[{title:"asc"},{id:"asc"}], ...slice("source") }) : [];
      trim(data, "source");
      for (const name of ["faculty","department","program","curriculum","year","term","course","student"]) {
        if (name === "student" && !registrar) continue;
        data[name] = await db[model(name)].findMany({ where: key, ...(name === "student" && studentView), orderBy: [{ createdAt: "desc" },{id:"asc"}], ...slice(name) });
        trim(data,name);
      }
      data.requirements = await db.degreeRequirement.findMany({where:key, take:500, select:{
        id:true, concurrent:true, course:{select:{code:true}}, required:{select:{code:true}} }});
      data.counts = {};
      for (const name of ["program","course","student","offering"]) {
        data.counts[name] = await db[model(name)].count({ where: { ...key, ...(name === "student" ? { status: "ACTIVE" } : { archived: false }) } });
      }
      data.counts.pending = await db.campusStudentInvitation.count({ where: { ...key, engine, state: "PENDING", expiresAt: { gt: now() } } });
    }
    data.offerings = data.offerings.map(row => ({ ...row, assigned: teacher && row.teacherId === accountId }));
    await leadership(ctx,data);
    await degreeActivity(ctx,data,now(),released());
    return data;
  }

  async function classroom({ db, key, room, me, members, registrar }, offeringId) {
    const { offering, instructor } = await room(campusId(offeringId));
    const scope = { ...key, offeringId };
    const published = instructor ? {} : { published: true };
    const modules = await db.degreeModule.findMany({ where: { ...scope, ...(!instructor && released()) }, orderBy: { position: "asc" },
      include: { degreeLessonRows: { where: published, orderBy: { position: "asc" }, include: {
        resources: { where: { archived: false }, select: { id: true, contentType: true, size: true } },
        _count: { select: { degreeProgressRows: instructor ? true : { where: { studentId: me.id } } } },
      } } } });
    for (const module of modules) {
      module.total = module.degreeLessonRows.length;
      if (instructor || !module.sequential) continue;
      const gap = module.degreeLessonRows.findIndex(l => !l._count.degreeProgressRows);
      if (gap >= 0) module.degreeLessonRows = module.degreeLessonRows.slice(0,gap+1);
    }
    const fields = { id:true, kind:true, body:true, createdAt:true, author:accountView };
    const posts = await db.degreePost.findMany({ where: { ...scope, hidden:false, parentId:null },
      orderBy: [{pinned:"desc"},{createdAt:"desc"},{id:"asc"}], take:50,
      select:{ ...fields, pinned:true, locked:true, replies:{ where:{hidden:false},
        orderBy:[{createdAt:"desc"},{id:"asc"}], take:20, select:fields } } });
    const reports = instructor ? await db.degreeReport.findMany({ where:{ ...key, reviewed:false, post:{ offeringId } },
      orderBy:{createdAt:"asc"}, take:100, select:{id:true,category:true,post:{select:{id:true,body:true,hidden:true}}} }) : [];
    const attendance = await db.degreeAttendance.findMany({ where: { ...scope, ...(!instructor && { studentId: me.id, finalizedAt: { not: null } }) },
      ...(instructor && { include: { student: { select: { number: true } } } }), orderBy: [{ heldOn: "desc" },{ id: "asc" }], take: 501 });
    const history = instructor ? await db.virtualCampusAudit.findMany({ where: { ...key, action: "ATTENDANCE_REVIEW",
      data: { path: ["offeringId"], equals: offeringId } }, select: { data: true, createdAt: true },
      orderBy: { createdAt: "desc" }, take: 100 }) : [];
    const roster = instructor ? await db.degreeEnrollment.findMany({ where: { ...members, offeringId }, take: 500,
      select: { student: { select: { id: true, number: true, account: accountView } } } }) : [];
    const sessions = await db.degreeMeeting.findMany({ where: scope, orderBy: { startsAt: "desc" }, take: 100 });
    const meetings = sessions.map(({ url, ...session }) => ({ ...session,
      ...(!session.cancelled && session.startsAt <= now() && session.endsAt > now() && { url }),
    }));
    return { ...await assessmentData(db, scope, instructor ? null : me.id, now), offering, instructor, modules, posts, reports, attendance: attendance.slice(0,500), truncated: attendance.length > 500, history, amend: instructor && registrar, roster, meetings, media: !!(materialStorage?.media && materialStorage?.scan), uploads: !!materialStorage };
  }

  async function change(ctx, kind, data) {
    const { db, key, get, manager, registrar, accountId, rights, settings, room, me } = ctx;
    const create = (type, values) => db[model(type)].create({ data: { ...key, ...values } });
    const patch = (type, id, values) => db[model(type)].update({ where: { campusId_id: { ...key, id } }, data: values });
    const account = async username => {
      const row = await db.account.findFirst({ where: { username, status: "ACTIVE" }, select: { id: true } });
      if (!row) throw missing();
      return row.id;
    };
    if (kind === "settings") {
      if (!manager) throw denied();
      return db.degreeSettings.upsert({ where: key, create: { ...key, ...data, sequence: 1 }, update: data });
    }
    if (kind === "appoint" || kind === "revokeAppointment") return changeAppointment(ctx,kind,data);
    if (!settings) throw fail(409, "Configure the institution before continuing.");
    if (["publishTask","submitTask","draftMark","releaseMark","publishResult"].includes(kind)) return changeAssessment(ctx,kind,data,now);
    if (["duty","revokeDuty","propose","sitting","cancelSitting"].includes(kind)) return changeDuty(ctx,kind,data,active,now());
    if (kind === "grading" || kind === "registerTerm") {
      if (kind === "grading" ? !manager : !registrar) throw denied();
      const term = await get("term",data.termId,{closed:false});
      if (kind === "grading") {
        if (await db.degreeRegistration.findFirst({where:{...key,termId:term.id}}))
          throw fail(409,"Grading rules are frozen after registration begins.");
        return patch("term",term.id,{gradingBands:data.gradingBands});
      }
      const student = await get("student",data.studentId,{status:"ACTIVE"},{include:{curriculum:true}});
      if (student.accountId === accountId) throw denied();
      await get("curriculum",data.curriculumId,{programId:student.curriculum.programId,program:{archived:false}});
      const instant = now();
      if ((instant < term.opens || instant >= term.closes) &&
          !await db.degreeWindow.findFirst({where:{...key,termId:term.id,...addDrop(instant)}}))
        throw fail(409,"Registration is closed.");
      return create("registration",data);
    }
    const self = kind === "request" || kind === "retract";
    if (self || ["place","student","status","enroll","withdraw","decide"].includes(kind)) {
      if (self ? !me : !registrar) throw denied();
      if (kind === "request") data = { offeringId: data.offeringId, studentId: me.id };
      if (kind === "decide" || kind === "retract") {
        const pending = await db.degreeEnrollment.findFirst({ where: { ...key, status: "PENDING",
          requestId: data.requestId, ...(self && { studentId: me.id }) } });
        if (!pending) throw stale();
        if (!self && (await get("student",pending.studentId)).accountId === accountId) throw denied();
        if (self || !data.approve) return patch("enrollment", pending.id, {
          status: self ? "CANCELLED" : "DECLINED", requestId: null });
        data = { offeringId: pending.offeringId, studentId: pending.studentId };
      }
      if (kind === "student" || kind === "place") {
        const curriculum = await get("curriculum", data.curriculumId, { program: { archived: false } });
        let uid;
        if (kind === "place") {
          const program = await get("program", curriculum.programId, { archived:false });
          if (!program.sourceId) throw stale();
          const eligible = accepted(key.campusId);
          const admission = await db.admissionApplication.findFirst({
            where:{ ...eligible, id:data.admissionId, cycle:{ ...eligible.cycle, programId:program.sourceId } },
            select:{ applicantId:true } });
          if (!admission) throw missing();
          uid = admission.applicantId;
        } else uid = await account(data.username);
        if (uid === accountId) throw denied();
        let number = data.number;
        if (number && !manager) throw denied();
        if (!number) {
          const counter = { ...settings };
          do {
            number = studentNumber(counter, now());
            counter.sequence++;
          } while (await db.degreeStudent.findFirst({ where: { ...key, number } }));
          await db.degreeSettings.update({ where: key, data: { sequence: counter.sequence } });
        }
        return create("student", { admissionId:data.admissionId ?? null, curriculumId: curriculum.id, accountId: uid, number, status: "REGISTERED" });
      }
      const student = await get("student", data.studentId);
      if (!self && student.accountId === accountId) throw denied();
      if (kind === "status") {
        if (student.status !== data.expected || !canTransition(student.status, data.status)) throw stale();
        return patch("student", student.id, { status: data.status });
      }
      const previous = await db.degreeEnrollment.findFirst({ where: { ...key, ...data } });
      const offering = await get("offering", data.offeringId, active, offeringView);
      if ((now() < offering.term.opens || now() >= offering.term.closes) &&
          !await db.degreeWindow.findFirst({where:{...key,termId:offering.termId,...addDrop(now())}})) throw fail(409, "Registration is closed.");
      const credits = new Set((await db.degreePriorCredit.findMany({
        where:{ ...key, studentId:student.id }, select:{courseId:true} })).map(row => row.courseId));
      if (kind === "withdraw") {
        if (!credits.has(offering.courseId) && await db.degreeEnrollment.findFirst({
          where:{ ...key, studentId:student.id, status:"ACTIVE", offering:{ ...active, termId:offering.termId,
            course:{ ...active.course, requirements:{ some:{ concurrent:true, requiredId:offering.courseId } } } } } }))
          throw fail(409,"Withdraw the dependent course first.");
        if (previous?.status !== "ACTIVE") throw stale();
        return patch("enrollment", previous.id, { status: "WITHDRAWN" });
      }
      if (offering.teacherId === student.accountId) throw denied();
      // A prior membership version no longer gives section authority.
      const staff = await db.organizationMembership.findFirst({
        where: { organizationId: key.campusId, accountId: student.accountId, enabled: true },
        select: { id: true, version: true },
      });
      if (staff && await db.degreeDuty.findFirst({
        where: { ...key, offeringId: offering.id, revoked: false, membershipId: staff.id, memberVersion: staff.version },
        select: { id: true },
      })) throw denied();
      if (student.status !== "ACTIVE" || !await db.degreeRegistration.findFirst({where:{...key,studentId:student.id,
        termId:offering.termId,curriculumId:offering.course.curriculumId}})) throw fail(409,"Register this student for the correct term and curriculum first.");
      if (previous?.status === "ACTIVE") {
        if (self) throw stale();
        return previous;
      }
      if (previous?.status === "PENDING" && kind !== "decide") throw stale();
      const registrations = await db.degreeEnrollment.findMany({ where: { ...key, studentId: student.id, status: "ACTIVE",
        offering: { termId: offering.termId, archived: false } }, include: { offering: offeringView } });
      const exams = await db.degreeSitting.findMany({where:{...key,offeringId:offering.id,cancelled:false,end:{gt:now()}}});
      if (exams.length && await db.degreeSitting.findFirst({where:{...key,cancelled:false,
        offeringId:{in:registrations.map(r=>r.offeringId)},OR:exams.map(e=>({start:{lt:e.end},end:{gt:e.start}}))}}))
        throw fail(409,"Examination schedule conflict.");
      const requirements = await db.degreeRequirement.findMany({ where:{ ...key, courseId:offering.courseId },
        include:{required:{select:{code:true}}} });
      for (const edge of requirements) {
        if (credits.has(edge.requiredId)) continue;
        if (edge.concurrent && registrations.some(r => r.offering.courseId === edge.requiredId &&
            r.offering.course.published && !r.offering.course.archived)) continue;
        throw fail(409, (edge.concurrent ? "Register first or show credit for " : "Verified credit required for ") + edge.required.code);
      }
      if (registrations.some(r => r.offering.courseId === offering.courseId || overlaps(r.offering, offering))) throw fail(409, "Course already selected or timetable conflict.");
      await checkMovedClasses(ctx,offering,registrations.map(r=>r.offering),now());
      if (registrations.reduce((n, r) => n + r.offering.course.credits, offering.course.credits) > settings.maxCredits) throw fail(409, "Credit limit exceeded.");
      const size = await db.degreeEnrollment.count({ where: { ...key, offeringId: offering.id, status: "ACTIVE" } });
      if (size >= offering.capacity) throw fail(409, "Section is full.");
      const state = self ? { status: "PENDING", requestId: randomUUID() } : { status: "ACTIVE", requestId: null };
      return previous ? patch("enrollment", previous.id, state) : create("enrollment", { ...data, ...state });
    }

    if (["meeting","cancel","reference","editModule","editLesson","module","lesson","publish","post","reply","lock","pin","report","review","revise","hide","rollCall","attendance","correct","finalize","complete"].includes(kind)) {
      const { offeringId, ...values } = data;
      const { instructor, enrolled, offering } = await room(offeringId);
      if (kind === "post" && (instructor || data.kind === "DISCUSSION")) {
        return create("post", { ...data, authorId: accountId, hidden: false });
      }
      if (kind === "reply") {
        await get("post",data.parentId,{ offeringId, kind:"DISCUSSION", hidden:false, locked:false, parentId:null });
        return create("post",{ ...data, authorId:accountId, kind:"DISCUSSION", hidden:false });
      }
      if (kind === "report") {
        const post = await get("post",data.postId,{ offeringId, hidden:false });
        if (post.parentId) await get("post",post.parentId,{ offeringId, hidden:false });
        if (post.authorId === accountId) throw denied();
        const identity = { ...key, postId:post.id, reporterId:accountId };
        return db.degreeReport.upsert({ where:{ campusId_postId_reporterId:identity },
          create:{ ...identity, category:data.category }, update:{} });
      }
      if (kind === "complete") {
        if (!enrolled) throw denied();
        await ctx.accessibleLesson(offeringId,data.lessonId);
        const identity = { ...key, studentId: me.id, lessonId: data.lessonId };
        return db.degreeProgress.upsert({ where: { campusId_lessonId_studentId: identity }, create: identity, update: {} });
      }
      if (!instructor) throw denied();
      if (kind === "meeting") {
        await checkClassDate(ctx,offering.termId,data.startsAt,data.endsAt);
        if (data.startsAt < offering.term.start || data.endsAt > offering.term.end || data.endsAt <= now()) throw fail(400, "Schedule within the current period.");
        if (await db.degreeMeeting.findFirst({ where: { ...key, cancelled: false, startsAt: { lt: data.endsAt },
          endsAt: { gt: data.startsAt }, offering: { archived: false, teacherId: accountId } } })) throw fail(409, "Lecturer meeting conflict.");
        const roster = await db.degreeEnrollment.findMany({where:{...key,offeringId,status:"ACTIVE"},select:{studentId:true}});
        await reserveAgainstMoves(ctx,offering,roster.map(r=>r.studentId),active,now(),data);
        return create("meeting", data);
      }
      if (kind === "cancel") {
        await get("meeting", data.id, { offeringId, cancelled: false });
        return db.degreeMeeting.update({ where: { id: data.id, ...key, offeringId }, data: { cancelled: true } });
      }
      if (kind === "editModule" || kind === "editLesson" || kind === "reference") {
        const { id, ...changes } = values;
        const module = kind === "editModule";
        const type = module ? "module" : "lesson";
        await get(type,id,module ? {offeringId} : {module:{offeringId}});
        if (module && changes.releaseAt && changes.releaseAt >= offering.term.end) throw fail(400,"Release before the term ends.");
        return patch(type,id,changes);
      }
      if (kind === "module") return create("module", data);
      if (kind === "lesson") {
        await get("module", data.moduleId, { offeringId });
        return create("lesson", values);
      }
      if (kind === "publish") {
        await get(data.type, data.id, data.type === "module" ? { offeringId } : { module: { offeringId } });
        return patch(data.type, data.id, { published: data.published });
      }
      if (kind === "review") {
        const report = await db.degreeReport.findFirst({ where:{ ...key, id:data.id, reviewed:false, post:{ offeringId } } });
        if (!report) throw missing();
        return db.degreeReport.update({ where:{id:report.id}, data:{reviewed:true} });
      }
      if (["lock","pin","revise"].includes(kind)) {
        const post = await get("post",data.id,{ offeringId, hidden:false, parentId:null,
          kind:kind === "lock" ? "DISCUSSION" : "ANNOUNCEMENT" });
        if (kind === "revise" && post.authorId !== accountId) throw denied();
        const field = { lock:"locked", pin:"pinned", revise:"body" }[kind];
        return patch("post",post.id,{ [field]:data[field] });
      }
      if (kind === "hide") {
        await get("post", data.id, { offeringId });
        return patch("post", data.id, { hidden: true });
      }
      if (kind === "finalize" || kind === "correct") {
        const row = await get("attendance", data.id, { offeringId });
        if (row.revision !== data.revision) throw stale();
        if (row.finalizedAt && (kind === "finalize" || !registrar)) throw denied();
        if (kind === "correct" && row.mark === data.mark) throw fail(400, "Select a different mark.");
        const result = await patch("attendance", row.id, { revision: { increment: 1 },
          ...(kind === "finalize" ? { finalizedAt: now() } : { mark: data.mark }) });
        await db.virtualCampusAudit.create({ data: { ...key, actorId: accountId, action: "ATTENDANCE_REVIEW",
          data: { offeringId, recordId: row.id, before: row.mark, after: result.mark, revision: result.revision,
            finalized: !!result.finalizedAt, reason: data.reason ?? "Finalized" } } });
        return result;
      }
      if (kind === "attendance" || kind === "rollCall") {
        const date = new Date(data.heldOn);
        if (date < offering.term.start || date >= offering.term.end || date > now()) throw fail(400, "Select an elapsed class date in this term.");
        if (kind === "rollCall") return recordRollCall(ctx,data,now());
        if (!await db.degreeEnrollment.findFirst({ where: { ...ctx.members, offeringId, studentId: data.studentId } })) throw missing();
        return create("attendance", data);
      }
      throw denied();
    }

    if (!manager) throw denied();
    if (kind === "moveClass" || kind === "cancelClass") return changeSession(ctx,data,active,now());
    if (kind === "reschedule") return reschedule(ctx,data,active,now());
    if (["editCourse","duplicateCourse"].includes(kind)) return reviseCatalog(ctx,kind,data);
    if (["window","cancelWindow","closeTerm"].includes(kind)) return changeCalendar(ctx,kind,data,now());
    if (["requirement","priorCredit","releaseCourse"].includes(kind)) {
      const course = await get("course",data.courseId,{archived:false,curriculum:{program:{archived:false}}});
      if (kind === "releaseCourse") return patch("course",course.id,{published:true});
      if (kind === "priorCredit") {
        if (!registrar) throw denied();
        const student = await get("student",data.studentId,{status:"ACTIVE",curriculumId:course.curriculumId});
        if (student.accountId === accountId) throw denied();
        if (await db.degreeEnrollment.findFirst({where:{ ...key, studentId:student.id,status:"ACTIVE",
          offering:{courseId:course.id,archived:false,term:{closed:false}} }})) throw stale();
        return create(kind,{ ...data,credits:course.credits });
      }
      await get("course",data.requiredId,{archived:false,curriculumId:course.curriculumId});
      if (await db.degreeOffering.findFirst({where:{ ...key,courseId:course.id }}))
        throw fail(409,"Define requirements before creating sections.");
      const edges = await db.degreeRequirement.findMany({where:key, select:{courseId:true,requiredId:true}});
      if (createsCycle(edges,course.id,data.requiredId)) throw fail(409,"Circular course requirement.");
      return create(kind,data);
    }
    if (kind === "archive") {
      if (data.type === "course" && await db.degreeRequirement.findFirst({where:{...key,requiredId:data.id,course:{archived:false}}}))
        throw fail(409,"An active course requires this course.");
      await get(data.type, data.id, { archived: false });
      return patch(data.type, data.id, { archived: true });
    }
    if (kind === "department" && data.facultyId) await get("faculty", data.facultyId, { archived: false });
    if (kind === "program" && data.sourceId && !await db.program.findFirst({
      where:{ id:data.sourceId, organizationId:key.campusId, status:"PUBLISHED" }, select:{id:true} })) throw missing();
    if (kind === "program" && data.departmentId) await get("department", data.departmentId, { archived: false });
    if (kind === "curriculum") await get("program", data.programId, { archived: false });
    if (kind === "course") await get("curriculum", data.curriculumId, { program: { archived: false } });
    if (kind === "year" || kind === "term") {
      if (kind === "term") await get("year", data.yearId, { start: { lte: data.start }, end: { gte: data.end } });
      const collision = await db[model(kind)].findFirst({ where: { ...key, start: { lt: data.end }, end: { gt: data.start } } });
      if (collision) throw fail(409, "Academic dates overlap.");
    }
    if (kind === "offering") {
      const { username, ...section } = data;
      await get("course", data.courseId, { published: true, archived: false, curriculum: { program: { archived: false } } });
      await get("term", data.termId, { closed: false });
      const teacherId = await account(username);
      if (!(await rights(teacherId)).includes(TEACH)) throw fail(409, "Select a current degree lecturer.");
      const conflict = await db.degreeOffering.findFirst({ where: { ...key, termId: data.termId, archived: false, weekday: data.weekday,
        startMinute: { lt: data.endMinute }, endMinute: { gt: data.startMinute },
        OR: [{ teacherId }, ...(data.mode === "ONLINE" ? [] : [{ room: { equals: data.room, mode: "insensitive" }, mode: { not: "ONLINE" } }])] } });
      if (conflict) throw fail(409, "Lecturer or room already scheduled.");
      await reserveAgainstMoves(ctx,{...section,teacherId},[],active,now());
      return create(kind, { ...section, teacherId, archived: false });
    }
    const extra = ["faculty","department","program","course"].includes(kind) ? { archived: false } : kind === "term" ? { closed: false } : {};
    return create(kind, { ...data, ...extra });
  }
  return {
    ...materials(run, materialStorage),
    degreeDashboard: async (actor,id,input={}) => {
      const pages = campusParse(degreePages,input);
      return run(actor,id,false,ctx=>dashboard(ctx,pages));
    },
    degreeRoom: (actor, id, section) => run(actor, id, false, ctx => classroom(ctx, section)),
    degreeChange(actor, id, kind, input) {
      if (!Object.hasOwn(degreeInputs, kind)) throw missing();
      const data = campusParse(degreeInputs[kind], input);
      return run(actor, id, true, async ctx => {
        const row = await change(ctx, kind, data);
        await notifyClass(ctx,kind,data,row);
        await ctx.db.virtualCampusAudit.create({ data: { campusId: id, actorId: actor.accountId, action: "DEGREE_" + kind.toUpperCase(),
          data: { recordId: row.id, ...(kind === "status" && { previous: data.expected }), ...(row.status && { status: row.status }), ...(row.number && { number: row.number }) } } });
        return { id: row.id, ...(row.number && { number: row.number }) };
      });
    },
  };
}

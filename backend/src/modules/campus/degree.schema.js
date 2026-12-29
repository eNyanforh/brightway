import { validBands, approvedReference } from "./degree-policy.js";
import { z } from "zod";

const label = z.string().trim().min(1).max(150);
const body = z.string().trim().min(1).max(8000);
const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9.-]{0,29}$/);
const id = z.uuid();
const count = z.int().positive().max(10000);
const date = z.iso.datetime().transform(value => new Date(value));
const username = z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,30}$/);
const unit = { code, name: label };
const form = z.strictObject;
export const degreeInputs = Object.freeze({
  publishTask: form({offeringId:id, title:label, instructions:body, kind:z.enum(["ASSIGNMENT","EXAM","QUIZ"]), maximum:count, deadline:date}),
  submitTask: form({offeringId:id, taskId:id, answer:body}),
  draftMark: form({offeringId:id, taskId:id, studentId:id, expected:z.int().nonnegative(), attempt:z.int().nonnegative(), points:z.int().nonnegative(), feedback:body}),
  releaseMark: form({offeringId:id, taskId:id, studentId:id, expected:count}),
  publishResult: form({offeringId:id, studentId:id, expected:z.int().nonnegative(), markIds:z.array(id).min(1).max(500), reason:z.string().trim().max(500)}),
  settings: form({
    subtype: z.enum(["UNIVERSITY","COLLEGE","COMMUNITY_COLLEGE","PROFESSIONAL"]),
    timezone: label.refine(timeZone => {
      try { new Intl.DateTimeFormat("en", { timeZone }); return true; } catch { return false; }
    }),
    prefix: code, includeYear: z.boolean(), width: z.int().min(3).max(12), maxCredits: count,
  }),
  duty: form({username,offeringId:id,duty:z.enum(["ASSISTANT","EXAM_OFFICER"])}),
  revokeDuty: form({id}),
  propose: form({offeringId:id,title:label,position:count}),
  sitting: form({offeringId:id,name:label,room:label,startsAt:date,endsAt:date}).refine(v=>v.startsAt<v.endsAt),
  cancelSitting: form({id,offeringId:id}),
  appoint: form({ username, role:z.enum(["DEAN","HEAD","DIRECTOR"]), facultyId:id.optional(), departmentId:id.optional() })
    .refine(v => (v.role==="DEAN") === !!v.facultyId && (v.role==="HEAD") === !!v.departmentId),
  revokeAppointment: form({ id }),
  faculty: form(unit),
  department: form({ ...unit, facultyId: id.optional() }),
  program: form({ ...unit, sourceId: id.optional(), departmentId: id.optional(), qualification: label, description: body,
    credits: count, duration: label, requirements: body, graduation: body }),
  curriculum: form({ programId: id, revision: count, level: label }),
  window: form({ name:label, termId:id, category:z.enum(["ADD_DROP","TEACHING","HOLIDAY","EXAM","RESULTS"]), start:date,end:date }).refine(v=>v.start<v.end),
  cancelWindow: form({ id }),
  closeTerm: form({ id }),
  year: form({ name: label, start: date, end: date }).refine(v => v.start < v.end),
  registerTerm: form({studentId:id,termId:id,curriculumId:id}),
  grading: form({termId:id,gradingBands:body.refine(validBands)}),
  term: form({ name: label, yearId: id, kind: z.enum(["SEMESTER","TRIMESTER","TERM"]),
    start: date, end: date, opens: date, closes: date }).refine(v => v.start < v.end && v.opens < v.closes && v.closes <= v.end),
  requirement: form({ courseId:id, requiredId:id, concurrent:z.boolean() }),
  priorCredit: form({ courseId:id, studentId:id, evidence:label }),
  releaseCourse: form({ courseId:id }),
  duplicateCourse: form({courseId:id,code}),
  editCourse: form({courseId:id,revision:count,name:label,description:body,objectives:body,credits:count,hours:count,elective:z.boolean()}),
  moveClass: form({offeringId:id,originalDate:z.iso.date(),startsAt:date,endsAt:date,room:label}).refine(v=>v.startsAt<v.endsAt),
  cancelClass: form({offeringId:id,originalDate:z.iso.date()}),
  reschedule: form({offeringId:id,revision:count,username,room:label,weekday:z.int().min(1).max(7),
    startMinute:z.int().min(0),endMinute:z.int().max(1440)}).refine(v=>v.startMinute<v.endMinute),
  course: form({ ...unit, curriculumId: id, description: body, objectives: body, credits: count,
    hours: count, elective: z.boolean(), published: z.boolean() }),
  offering: form({ courseId: id, termId: id, section: label, username, capacity: count,
    mode: z.enum(["ONLINE","PHYSICAL","HYBRID"]), room: label, weekday: z.int().min(1).max(7),
    startMinute: z.int().min(0), endMinute: z.int().max(1440) }).refine(v => v.startMinute < v.endMinute),
  place: form({ curriculumId: id, admissionId: id }),
  student: form({ username, curriculumId: id, number: code.optional() }),
  status: form({ studentId: id, expected: label, status: label }),
  request: form({ offeringId: id }),
  retract: form({ requestId: id }),
  decide: form({ requestId: id, approve: z.boolean() }),
  enroll: form({ offeringId: id, studentId: id }),
  withdraw: form({ offeringId: id, studentId: id }),
  archive: form({ type: z.enum(["faculty","department","program","course","offering"]), id }),
  meeting: form({ offeringId: id, url: z.string().max(300).regex(/^https:\/\/(?:meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}|(?:[a-z0-9-]+\.)?zoom\.us\/j\/\d{9,11})$/), startsAt: date, endsAt: date }).refine(v => v.startsAt < v.endsAt),
  cancel: form({ offeringId: id, id }),
  editModule: form({ offeringId:id, id, title:label, position:count, releaseAt:date.nullable(), sequential:z.boolean(), archived:z.boolean() }),
  reference: form({ offeringId:id, id, resourceTitle:label.nullable(), resourceUrl:z.string().refine(approvedReference).nullable() })
    .refine(v => (v.resourceTitle===null) === (v.resourceUrl===null)),
  editLesson: form({ offeringId:id, id, title:label, position:count, body, minutes:count }),
  module: form({ offeringId: id, title: label, position: count, published: z.boolean() }),
  lesson: form({ offeringId: id, moduleId: id, title: label, body, minutes: count, position: count, published: z.boolean() }),
  publish: form({ offeringId: id, type: z.enum(["module","lesson"]), id, published: z.boolean() }),
  reply: form({ offeringId:id, parentId:id, body }),
  report: form({ offeringId:id, postId:id, category:z.enum(["HARASSMENT","PRIVACY","SPAM","OTHER"]) }),
  review: form({ offeringId:id, id }),
  lock: form({ offeringId:id, id, locked:z.boolean() }),
  pin: form({ offeringId:id, id, pinned:z.boolean() }),
  revise: form({ offeringId:id, id, body }),
  post: form({ offeringId: id, kind: z.enum(["DISCUSSION","ANNOUNCEMENT"]), body }),
  hide: form({ offeringId: id, id }),
  finalize: form({ offeringId: id, id, revision: count }),
  correct: form({ offeringId: id, id, revision: count, reason: label, mark: z.enum(["PRESENT","ABSENT","LATE","EXCUSED"]) }),
  rollCall: form({offeringId:id,heldOn:z.iso.date(),finalize:z.boolean(),marks:z.array(form({studentId:id,mark:z.enum(["PRESENT","ABSENT","LATE","EXCUSED"])})).min(1).max(500)})
    .refine(r => new Set(r.marks.map(m=>m.studentId)).size===r.marks.length),
  attendance: form({ offeringId: id, studentId: id, heldOn: z.iso.date(), mark: z.enum(["PRESENT","ABSENT","LATE","EXCUSED"]) }),
  complete: form({ offeringId: id, lessonId: id }),
});

const page = z.string().regex(/^[1-9][0-9]{0,4}$/).transform(Number).optional();
export const degreePages = form({
  faculty:page, department:page, program:page, curriculum:page, year:page, term:page,
  course:page, student:page, progression:page, offerings:page, available:page, admission:page, requests:page, source:page,
});

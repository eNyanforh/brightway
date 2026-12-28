import { campusError as fail } from "./campus.schema.js";
import { validBands } from "./degree-policy.js";

const conflict = message => fail(409, message);
const stale = () => conflict("Assessment changed. Reload before continuing.");
const newest = { revision: "desc" };

export async function assessmentData(db, scope, studentId, now) {
  const where = studentId ? { studentId } : {};
  const tasks = await db.degreeTask.findMany({
    where: scope, orderBy: [{ deadline: "asc" }, { id: "asc" }],
    include: {
      attempts: { where, orderBy: newest },
      marks: { where: studentId ? { studentId, released: true } : {}, orderBy: newest },
    },
  });
  const results = await db.degreeResult.findMany({
    where: { ...scope, ...where }, orderBy: newest,
    select: { studentId:true, revision:true, earned:true, maximum:true, grade:true, gradePoints:true,
      createdAt:true, ...(!studentId && { reason:true }) },
  });
  const instant = now();
  return { tasks: tasks.map(task => ({ ...task, closed: instant >= task.deadline })), results };
}

// Called inside the degree write transaction after the existing organization lock.
export async function changeAssessment(ctx, kind, input, now) {
  const { db, room, key, members } = ctx;
  const { offeringId, taskId, expected } = input;
  const { instructor, enrolled, offering } = await room(offeringId);
  const scope = { ...key, offeringId };
  if (kind === "submitTask" ? !enrolled : !instructor) throw fail(403, "Assessment access denied.");
  if (kind === "publishTask") {
    if (input.deadline <= now() || input.deadline > offering.term.end)
      throw conflict("Choose a future deadline within this term.");
    if (await db.degreeResult.findFirst({ where: scope })) throw conflict("Course results already published.");
    if (await db.degreeTask.count({ where: scope }) >= 500) throw conflict("Assessment limit reached.");
    return db.degreeTask.create({ data: { ...key, ...input } });
  }

  const studentId = enrolled?.studentId ?? input.studentId;
  const learner = { ...scope, studentId };
  if (instructor && !await db.degreeEnrollment.findFirst({ where: { ...members, offeringId, studentId } }))
    throw fail(404, "Enrollment unavailable.");
  if (kind === "publishResult") return publishResult(db, learner, input, offering.term, now);
  const task = await ctx.get("task", taskId, { offeringId });
  const where = { ...learner, taskId };
  const last = await db.degreeAttempt.findFirst({ where, orderBy: newest });
  const attempt = last?.revision ?? 0;
  const instant = now();
  if (kind === "submitTask") {
    if (instant >= task.deadline) throw conflict("Submission deadline reached.");
    return db.degreeAttempt.create({ data: { ...where, revision: attempt + 1, answer: input.answer, submittedAt: instant } });
  }
  const mark = await db.degreeMark.findFirst({ where, orderBy: newest });
  if ((mark?.revision ?? 0) !== expected) throw stale();
  const base = { ...where, revision: expected + 1, attempt };
  if (kind === "draftMark") {
    if (attempt !== input.attempt) throw stale();
    if (input.points > task.maximum || (!attempt && (input.points || instant < task.deadline)))
      throw conflict("Check the maximum score and submission status.");
    return db.degreeMark.create({ data: { ...base, points: input.points, feedback: input.feedback, released: false } });
  }
  if (!mark || mark.released || mark.attempt !== attempt) throw stale();
  if (instant < task.deadline) throw conflict("Release feedback after the deadline.");
  return db.degreeMark.create({ data: { ...base, points: mark.points, feedback: mark.feedback, released: true } });
}

async function publishResult(db, learner, input, term, now) {
  const { studentId, campusId, offeringId } = learner;
  const previous = await db.degreeResult.findFirst({ where: learner, orderBy: newest });
  if ((previous?.revision ?? 0) !== input.expected) throw stale();
  if (previous && !input.reason) throw conflict("Explain the correction.");
  const scale = previous?.scale ?? term.gradingBands;
  if (!scale || !validBands(scale) || !await db.degreeRegistration.findFirst({where:{campusId,termId:term.id,studentId}}))
    throw conflict("A registered term with a frozen grading scale is required.");
  const tasks = await db.degreeTask.findMany({ where: { campusId, offeringId }, orderBy: { id:"asc" },
    include: { marks: { where: { studentId }, orderBy: newest, take: 1 } } });
  const instant = now();
  if (!tasks.length || tasks.some(t => t.deadline > instant || !t.marks[0]?.released))
    throw conflict("Close and release every assessment first.");
  const markIds = tasks.map(t => t.marks[0].id);
  if (markIds.length !== input.markIds.length || markIds.some(id => !input.markIds.includes(id))) throw stale();
  if (previous && markIds.every(id => previous.markIds.includes(id))) throw conflict("No new scores to publish.");
  const earned = tasks.reduce((total,t) => total + t.marks[0].points, 0);
  const maximum = tasks.reduce((total,t) => total + t.maximum, 0);
  // Compare hundredths of a percent without rounding a borderline result up.
  const [grade,,gradePoints] = scale.trim().split(/\r?\n/).map(line => line.trim().split(/\s+/))
    .find(([,threshold]) => earned * 10000 >= maximum * Math.round(Number(threshold) * 100));
  return db.degreeResult.create({ data: { ...learner, earned, maximum, markIds, scale, grade, gradePoints,
    revision: input.expected + 1, reason: input.reason } });
}

// Only the current published revision counts. These are descriptive totals,
// independent of any institutional GPA, pass, repeat or credit award rules.
export function publishedTermTotals(enrollments) {
  const terms = new Map();
  for (const { offering: { term, course }, results: [current] } of enrollments) {
    if (!current) continue;
    const totals = terms.get(term.id) ?? {
      id: term.id, year: term.year.name, name: term.name,
      courses: 0, listedCredits: 0, earned: 0, maximum: 0,
    };
    totals.courses++;
    totals.listedCredits += course.credits;
    totals.earned += current.earned;
    totals.maximum += current.maximum;
    terms.set(term.id, totals);
  }
  return [...terms.values()];
}

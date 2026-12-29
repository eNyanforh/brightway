import { randomUUID } from "node:crypto";
import { campusError } from "./campus.schema.js";

// Called only after the assigned-instructor and elapsed-term checks. The caller
// holds the Campus write lock for the roster check, writes, audit and notices.
export async function recordRollCall(ctx, input, now) {
  const { db,key,members,accountId } = ctx;
  const { offeringId, heldOn, marks, finalize } = input;
  const roster = await db.degreeEnrollment.findMany({ where:{ ...members,offeringId },
    select:{ studentId:true,student:{select:{accountId:true}} }, take:501 });
  const ids = new Set(marks.map(m => m.studentId));
  if (roster.length !== marks.length || roster.some(r => !ids.has(r.studentId)))
    throw campusError(409,"Roster changed. Refresh and review all marks.");
  const id = randomUUID();
  const rows = marks.map(m => ({...key,...m,offeringId,heldOn,id:randomUUID(),finalizedAt:finalize ? now : null}));
  await db.degreeAttendance.createMany({data:rows});
  await db.virtualCampusAudit.create({data:{...key,actorId:accountId,action:"ROLL_CALL",
    data:{recordId:id,offeringId,heldOn,finalized:finalize,records:rows.map(r=>r.id)}}});
  if (finalize) {
    const recipients = roster.filter(r=>r.student.accountId !== accountId).map(r=>({
      recipientId:r.student.accountId,eventKey:"degree:roll-call:"+id,kind:"CAMPUS",
      title:"An attendance record is available.",href:"/learning?view=campus",
    }));
    if (recipients.length) await db.platformNotification.createMany({data:recipients,skipDuplicates:true});
  }
  return {id};
}

const messages = {
  publishTask: "A new assessment is available.",
  releaseMark: "Assessment feedback is available.",
  publishResult: "Your course result is available.",
  sitting: "An examination has been scheduled.",
  cancelSitting: "An examination has been cancelled.",
  moveClass:"A class has been rescheduled.",
  cancelClass:"A class has been cancelled.",
  reschedule:"Your weekly timetable has changed.",
  meeting: "A live class has been scheduled.",
  cancel: "A live class has been cancelled.",
  post: "A classroom announcement is available.",
  reply: "There is a reply to your classroom discussion.",
  decide: "Your course registration request has been reviewed.",
  finalize: "An attendance record is available.",
  correct: "An attendance record has been updated.",
};

export async function notifyClass(ctx,kind,input,row) {
  const {key,db,members,accountId,rights} = ctx;
  if (!Object.hasOwn(messages,kind) || (kind === "post" && row.kind !== "ANNOUNCEMENT") ||
      (kind === "correct" && !row.finalizedAt)) return;
  const eventKey = ["degree",kind,kind === "decide" ? input.requestId : row.id,row.revision ?? 0].join(":");
  const recipients = new Set();
  if (kind === "decide") {
    const student = await db.degreeStudent.findFirst({where:{...key,id:row.studentId,status:"ACTIVE",account:{status:"ACTIVE"}},
      select:{accountId:true}});
    if (student) recipients.add(student.accountId);
  } else {
    const where = {...members,offeringId:input.offeringId};
    if (row.studentId) where.studentId = row.studentId;
    if (kind === "reply") {
      const topic = await db.degreePost.findFirstOrThrow({where:{...key,id:input.parentId,offeringId:input.offeringId},
        select:{authorId:true,offering:{select:{teacherId:true}}}});
      where.student = {...members.student,accountId:topic.authorId};
      if (topic.authorId === topic.offering.teacherId && (await rights(topic.authorId)).includes("organization.campus.teach") &&
          await db.account.findFirst({where:{id:topic.authorId,status:"ACTIVE"},select:{id:true}})) recipients.add(topic.authorId);
    }
    const enrolled = await db.degreeEnrollment.findMany({where,select:{student:{select:{accountId:true}}}});
    for (const entry of enrolled) recipients.add(entry.student.accountId);
  }
  recipients.delete(accountId);
  const ids = Array.from(recipients);
  for (let i=0;i<ids.length;i+=200) {
    await db.platformNotification.createMany({skipDuplicates:true,data:ids.slice(i,i+200).map(recipientId=>({
      recipientId,eventKey,kind:"CAMPUS",title:messages[kind],href:"/learning?view=campus",
    }))});
  }
}

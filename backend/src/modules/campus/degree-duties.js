import { reserveAgainstMoves } from "./degree-exceptions.js";
import { campusError as fail } from "./campus.schema.js";

export async function changeDuty(ctx,kind,data,active,instant) {
  const {db,key,get,primary,duties} = ctx;
  if (kind === "duty" || kind === "revokeDuty") {
    if (!primary) throw fail(403,"Primary administrator required.");
    if (kind === "revokeDuty") {
      await get("duty",data.id,{revoked:false});
      return db.degreeDuty.update({where:{...key,id:data.id},data:{revoked:true}});
    }
    await get("offering",data.offeringId,active);
    const member = await db.organizationMembership.findFirst({where:{organizationId:key.campusId,enabled:true,role:"STAFF",
      account:{username:data.username,status:"ACTIVE",emailVerifiedAt:{not:null}}}});
    if (!member) throw fail(404,"Choose active staff.");
    if (await db.degreeEnrollment.findFirst({where:{...key,offeringId:data.offeringId,
      status:{in:["PENDING","ACTIVE"]},student:{accountId:member.accountId}}}))
      throw fail(409,"Choose staff who are not registered in this section.");
    return db.degreeDuty.create({data:{...key,membershipId:member.id,memberVersion:member.version,role:data.duty,offeringId:data.offeringId}});
  }
  const {offeringId} = data;
  const role = kind === "propose" ? "ASSISTANT" : "EXAM_OFFICER";
  if (!duties.some(r=>r.offeringId===offeringId && r.role===role)) throw fail(403,"Section duty required.");
  const section = await get("offering",offeringId,active);
  if (kind === "propose") return db.degreeModule.create({data:{...key,...data,published:false}});
  if (kind === "cancelSitting") {
    await get("sitting",data.id,{offeringId,cancelled:false,start:{gt:instant}});
    return db.degreeSitting.update({where:{...key,id:data.id},data:{cancelled:true}});
  }
  const {startsAt:start,endsAt:end,room,name} = data;
  if (start <= instant || !await db.degreeWindow.findFirst({where:{...key,termId:section.termId,category:"EXAM",
    cancelled:false,start:{lte:start},end:{gte:end}}})) throw fail(409,"Select a future time inside the examination window.");
  const roster = await db.degreeEnrollment.findMany({where:{...key,offeringId,status:"ACTIVE"},select:{studentId:true}});
  if (await db.degreeSitting.findFirst({where:{...key,cancelled:false,start:{lt:end},end:{gt:start},OR:[
    {offeringId},{room:{equals:room,mode:"insensitive"}},{offering:{teacherId:section.teacherId}},
    {offering:{degreeEnrollmentRows:{some:{status:"ACTIVE",studentId:{in:roster.map(r=>r.studentId)}}}}}
  ]}})) throw fail(409,"Conflicting examination time.");
  await reserveAgainstMoves(ctx,section,roster.map(r=>r.studentId),active,instant,data);
  return db.degreeSitting.create({data:{...key,offeringId,start,end,room,name}});
}

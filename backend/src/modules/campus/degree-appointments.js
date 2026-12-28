import { campusError } from "./campus.schema.js";

export async function appointments(db,key,member) {
  if (!member) return [];
  return db.degreeAppointment.findMany({where:{
    ...key,membershipId:member.id,memberVersion:member.version,revoked:false,
    OR:[{role:"DIRECTOR"},{role:"DEAN",faculty:{archived:false}},
      {role:"HEAD",department:{archived:false,OR:[{facultyId:null},{faculty:{archived:false}}]}}],
  }});
}

export async function leadership(ctx,data) {
  const { db,key,primary,posts } = ctx;
  if (primary) {
    const list = await db.degreeAppointment.findMany({where:{...key,revoked:false},
      include:{membership:{select:{enabled:true,version:true,account:{select:{username:true,status:true}}}},
        department:{select:{name:true}},faculty:{select:{name:true}}}});
    data.appointments = list.map(r => ({id:r.id,role:r.role,username:r.membership.account.username,
      unit:r.department?.name ?? r.faculty?.name ?? "Institution",
      stale:!r.membership.enabled || r.memberVersion !== r.membership.version || r.membership.account.status !== "ACTIVE"}));
  }
  if (!posts.length) return;
  const scope = posts.some(r => r.role === "DIRECTOR") ? {} : {OR:posts.map(r => r.role === "HEAD"
    ? {departmentId:r.departmentId} : {department:{facultyId:r.facultyId,archived:false}})};
  data.portfolio = await db.degreeProgram.findMany({where:{...key,archived:false,...scope},
    select:{id:true,name:true,code:true,qualification:true,credits:true,department:{select:{name:true}}},
    orderBy:{name:"asc"},take:200});
}

export async function changeAppointment({db,key,get,primary},kind,data) {
  if (!primary) throw campusError(403,"Only the primary administrator may change appointments.");
  if (kind === "revokeAppointment") {
    await get("appointment",data.id,{revoked:false});
    return db.degreeAppointment.update({where:{...key,id:data.id},data:{revoked:true}});
  }
  const {username,...unit} = data;
  const member = await db.organizationMembership.findFirst({where:{
    organizationId:key.campusId,enabled:true,role:"STAFF",account:{username,status:"ACTIVE",emailVerifiedAt:{not:null}} }});
  if (!member) throw campusError(404,"Choose a current staff member.");
  if (unit.facultyId) await get("faculty",unit.facultyId,{archived:false});
  if (unit.departmentId) await get("department",unit.departmentId,{archived:false,OR:[{facultyId:null},{faculty:{archived:false}}]});
  return db.degreeAppointment.create({data:{...key,...unit,membershipId:member.id,memberVersion:member.version}});
}

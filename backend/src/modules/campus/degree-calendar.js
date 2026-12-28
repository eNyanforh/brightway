import { campusError } from "./campus.schema.js";

const conflict = message => campusError(409,message);
const overlap = (start,end) => ({start:{lt:end},end:{gt:start},cancelled:false});
export const addDrop = instant => ({category:"ADD_DROP",cancelled:false,start:{lte:instant},end:{gt:instant}});

export async function changeCalendar({db,key,get},kind,data,instant) {
  if (kind === "closeTerm") {
    await get("term",data.id,{closed:false});
    if (await db.degreeEnrollment.findFirst({where:{...key,status:"PENDING",offering:{termId:data.id}}}))
      throw conflict("Resolve pending registration requests before closing this period.");
    return db.degreeTerm.update({where:{...key,id:data.id},data:{closed:true}});
  }
  if (kind === "cancelWindow") {
    const window = await get("window",data.id,{cancelled:false,term:{closed:false},end:{gt:instant}});
    if (window.category === "EXAM" && await db.degreeSitting.findFirst({where:{...key,cancelled:false,
      offering:{termId:window.termId},start:{lt:window.end},end:{gt:window.start}}}))
      throw conflict("Cancel scheduled examinations before removing the window.");
    return db.degreeWindow.update({where:{...key,id:data.id},data:{cancelled:true}});
  }
  const {termId,category,start,end} = data;
  await get("term",termId,{closed:false,start:{lte:start},end:{gte:end}});
  const exclude = {EXAM:["TEACHING","HOLIDAY"],HOLIDAY:["EXAM"],TEACHING:["EXAM"]};
  const categories = [category,...(exclude[category] || [])];
  if (await db.degreeWindow.findFirst({where:{...key,termId,...overlap(start,end),category:{in:categories}}}))
    throw conflict("Academic windows conflict.");
  if (category === "HOLIDAY" && await db.degreeMeeting.findFirst({where:{
    ...key,cancelled:false,offering:{termId,archived:false},startsAt:{lt:end},endsAt:{gt:start}
  }})) throw conflict("Reschedule existing meetings before adding this holiday.");
  if (category === "HOLIDAY" && await db.degreeException.findFirst({where:{
    ...key,offering:{termId,archived:false},start:{lt:end},end:{gt:start}
  }})) throw conflict("Reschedule moved classes before adding this holiday.");
  return db.degreeWindow.create({data:{...key,...data}});
}

export async function checkClassDate({db,key},termId,start,end) {
  if (await db.degreeWindow.findFirst({where:{...key,termId,category:"HOLIDAY",...overlap(start,end)}}))
    throw conflict("Select a date outside academic holidays.");
}

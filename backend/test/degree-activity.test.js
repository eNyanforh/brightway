import test from "node:test";
import assert from "node:assert/strict";
import { degreeActivity } from "../src/modules/campus/degree-activity.js";

const now = new Date("2030-02-01T08:00:00Z");
const term = {start:new Date("2030-01-01Z"),end:new Date("2030-03-01Z")};
const at = hour => new Date(`2030-02-01T${String(hour).padStart(2,"0")}:00:00Z`);
const section = (id, termId, startMinute) => ({
  id, termId, term, weekday:5, startMinute, endMinute:startMinute+60, room:id, assigned:true
});

async function dashboard(offerings, windows=[], changes=[], me=null, instant=now) {
  const empty = async () => [];
  const db = {
    degreeTerm:{findFirst:async()=>null},
    degreeWindow:{findMany:async ({where}) => windows.filter(w =>
      w.campusId===where.campusId && (!where.termId || where.termId.in.includes(w.termId)) &&
      !w.cancelled && w.category===where.category && w.start<where.start.lt && w.end>where.end.gt)},
    degreeException:{findMany:async()=>changes},
    degreePost:{findMany:empty}, degreeMeeting:{findMany:empty},
    degreeEnrollment:{groupBy:empty}, degreeStudent:{count:async()=>0},
    degreeModule:{findMany:empty}, degreeAttendance:{groupBy:empty}
  };
  const data = {offerings};
  const key = {campusId:"campus"};
  await degreeActivity({db,key,me,members:key,settings:{timezone:"Africa/Monrovia"}},data,instant,{published:true});
  return data;
}

const holiday = {campusId:"campus",category:"HOLIDAY",termId:"first",start:at(9),end:at(11),cancelled:false};

// Synthetic overlapping terms exercise isolation defensively. Normal creation rejects overlaps.
test("a holiday in one term does not hide another term's class or moved session", async () => {
  const rows = [section("closed","first",540),section("open","second",540),section("moved","second",780)];
  const changes = [{offeringId:"moved",originalDate:"2030-02-01",start:at(10),end:at(11),room:"Lab"}];
  const data = await dashboard(rows,[holiday],changes);
  assert.deepEqual(data.agenda.map(r=>[r.offeringId,r.minute,r.moved]),[["open",540,false],["moved",600,true]]);
});

test("learner agenda ignores a holiday from a term outside the current page", async () => {
  const row = {...section("active","second",600),assigned:false,enrolled:true};
  const data = await dashboard([row],[holiday],[],{id:"student"});
  assert.deepEqual(data.agenda.map(r=>r.offeringId),["active"]);
});

test("agenda merges terms chronologically and omits cancelled or unauthorized sections", async () => {
  const rows = [section("later","first",720),section("early","second",540),
    section("cancelled","second",650),{...section("other","third",610),assigned:false}];
  const data = await dashboard(rows,[{...holiday,cancelled:true}],[
    {offeringId:"cancelled",originalDate:"2030-02-01"},
    {offeringId:"other",originalDate:"2030-02-01",start:at(10),end:at(11),room:"Hidden"}
  ]);
  assert.deepEqual(data.agenda.map(r=>r.offeringId),["early","later"]);
});

test("an interrupted class stays off the agenda after a partial holiday ends", async () => {
  const rows = [section("interrupted","first",540),section("later","first",600)];
  const partial = {...holiday, end:new Date("2030-02-01T09:30:00Z")};
  for (const minute of ["15","30","45"]) {
    const instant = new Date(`2030-02-01T09:${minute}:00Z`);
    const data = await dashboard(rows,[partial],[],null,instant);
    assert.deepEqual(data.agenda.map(r=>r.offeringId),["later"]);
  }
});

test("a class beginning exactly at holiday end remains available", async () => {
  const row = section("after","first",660);
  const data = await dashboard([row],[holiday],[],null,at(11));
  assert.equal(data.agenda[0].ongoing,true);
});

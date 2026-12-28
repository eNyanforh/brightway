import {afterEach,expect,it,vi} from "vitest";
import {cleanup,render,screen,within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {MemoryRouter} from "react-router-dom";
import TvetWorkspace from "../components/tvet/TvetWorkspace";
import MyCampus from "../components/grade-school/MyCampus";
import {tvetApi as api} from "../api/tvet";
import {schoolApi} from "../api/grade-school";
import {setup,enrolment,assignment,assessment,report} from "./fixtures/tvet";
vi.mock("../api/tvet",()=>({tvetApi:Object.fromEntries(["answer","setup","configure","start","assign","reassign","training","admissions","enrolments","enrol","status","report","complete","certificate","revokeCertificate","schedule","removeSchedule","createAttendance","attendance","assessment","result","supporter","revokeSupporter","myReport","supporterReport","supporterDecision"].map(k=>[k,vi.fn()]))}));
vi.mock("../api/grade-school",()=>({schoolApi:{myCampus:vi.fn(),guardians:vi.fn(),myReport:vi.fn(),guardianDecision:vi.fn()}}));
afterEach(()=>{cleanup();vi.resetAllMocks();});
const mount=e=>{render(<MemoryRouter>{e}</MemoryRouter>);return userEvent.setup();};
const teaching=(values={})=>{api.setup.mockResolvedValue(setup(false));api.training.mockResolvedValue({assignment,learners:[enrolment],attendance:[],assessments:[assessment],...values});};
it("preserves fee drafts after conflicts and sends integer minor units",async()=>{api.setup.mockResolvedValue(setup());api.configure.mockRejectedValue(new Error("Program exists"));const u=mount(<TvetWorkspace campusId="campus"/>);await u.type(await screen.findByLabelText("Program or trade name"),"Welding");await u.clear(screen.getByLabelText("Institution program fee"));await u.type(screen.getByLabelText("Institution program fee"),"12.50");await u.click(screen.getByRole("button",{name:"Add training program"}));await screen.findByRole("alert");expect(screen.getByLabelText("Program or trade name").value).toBe("Welding");expect(api.configure).toHaveBeenCalledWith("campus","programs",{name:"Welding",feeMinor:1250,currency:"USD",discoverProgramId:null});});
it("shows TVET instructor schedules without exposing attendance or assessment forms on that module",async()=>{
 api.setup.mockResolvedValue(setup());api.training.mockResolvedValue({assignment,learners:[enrolment],attendance:[],assessments:[assessment]});
 mount(<TvetWorkspace campusId="campus" module="training"/>);
 await screen.findByRole("heading",{name:"Scheduled training"});
 expect(screen.getByRole("button",{name:"Schedule training"})).toBeTruthy();
 expect(screen.queryByRole("button",{name:"Create attendance session"})).toBeNull();
 expect(screen.queryByRole("button",{name:"Add training assessment"})).toBeNull();
 expect(screen.queryByText("Engine practical")).toBeNull();
});
it("restricts instructor UI to assigned training",async()=>{teaching();mount(<TvetWorkspace campusId="campus"/>);await screen.findByRole("heading",{name:"Training attendance"});expect(screen.queryByRole("button",{name:"Programs & intakes"})).toBeNull();expect(screen.queryByLabelText("Replacement instructor username")).toBeNull();expect(screen.queryByLabelText("Completion requirement")).toBeNull();});
it("retakes preserve the prior final outcome and retain unsaved feedback on failure",async()=>{teaching({assessments:[{...assessment,results:[{id:"first",enrolmentId:"enrolment",attempt:1,version:1,status:"FINAL",outcome:"NOT_YET_COMPETENT",score:null}]}]});api.result.mockRejectedValue(new Error("Retry result"));const u=mount(<TvetWorkspace campusId="campus"/>);await screen.findByText(/Record reassessment attempt 2/);const f=screen.getByRole("form",{name:"Assessment for Synthetic Learner"});await u.selectOptions(within(f).getByLabelText("Competency outcome"),"COMPETENT");await u.type(within(f).getByLabelText("Assessment feedback"),"Demonstrated independently");await u.click(within(f).getByRole("button",{name:"Finalize assessment result"}));await screen.findByText("Retry result");expect(within(f).getByLabelText("Assessment feedback").value).toBe("Demonstrated independently");expect(api.result).toHaveBeenCalledWith("campus","assessment","enrolment",expect.objectContaining({attempt:2,expectedVersion:0,finalize:true,outcome:"COMPETENT"}));});
it("locks competent final results",async()=>{teaching({assessments:[{...assessment,results:[{id:"final",enrolmentId:"enrolment",attempt:1,version:1,status:"FINAL",outcome:"COMPETENT",score:null}]}]});mount(<TvetWorkspace campusId="campus"/>);await screen.findByText("Competent · Final record locked");expect(screen.queryByLabelText("Competency outcome")).toBeNull();});
it("separates attendance draft and final actions without losing failed input",async()=>{teaching({attendance:[{id:"attendance",heldOn:"2026-11-11",startsAt:480,status:"DRAFT",version:1,records:[]}],assessments:[]});api.attendance.mockRejectedValue(new Error("Include every learner"));const u=mount(<TvetWorkspace campusId="campus"/>),f=await screen.findByRole("form",{name:"Training attendance roster"});await u.selectOptions(within(f).getByLabelText("Attendance for Synthetic Learner"),"ABSENT");await u.click(within(f).getByRole("button",{name:"Save attendance draft"}));await screen.findByText("Include every learner");expect(api.attendance).toHaveBeenLastCalledWith("campus","attendance",expect.objectContaining({finalize:false,records:[{enrolmentId:"enrolment",status:"ABSENT"}]}));await u.click(within(f).getByRole("button",{name:"Finalize training attendance"}));expect(api.attendance).toHaveBeenLastCalledWith("campus","attendance",expect.objectContaining({finalize:true}));});
it("clears academic content after authority is revoked",async()=>{api.setup.mockResolvedValue(setup());api.configure.mockRejectedValue(Object.assign(new Error("Permission revoked"),{status:403}));const u=mount(<TvetWorkspace campusId="campus"/>);await u.type(await screen.findByLabelText("Program or trade name"),"Welding");await u.click(screen.getByRole("button",{name:"Add training program"}));await screen.findByText("Permission revoked");expect(screen.queryByLabelText("Program or trade name")).toBeNull();});
it("completion stays disabled until the report requirements are met",async()=>{api.setup.mockResolvedValue(setup());api.enrolments.mockResolvedValue({items:[enrolment],supporters:[],nextCursor:null});api.admissions.mockResolvedValue({items:[],nextCursor:null});api.report.mockResolvedValue(report());const u=mount(<TvetWorkspace campusId="campus"/>);await u.click(await screen.findByRole("button",{name:"Learners & completion"}));await u.click(await screen.findByRole("button",{name:"View learner record"}));await screen.findByText("Minimum attendance has not been met.");expect(screen.getByRole("button",{name:"Mark program completed"}).disabled).toBe(true);});
it("TVET certificate module reads learner completion evidence without enrolment controls",async()=>{
 api.setup.mockResolvedValue(setup()); api.enrolments.mockResolvedValue({items:[enrolment],supporters:[],nextCursor:null}); api.report.mockResolvedValue(report());
 const u=mount(<TvetWorkspace campusId="campus" module="certificates"/>);
 await screen.findByRole("heading",{name:"Completion & certificates"});
 expect(screen.queryByText("Enrol a learner")).toBeNull();
 expect(api.admissions).not.toHaveBeenCalled();
 await u.click(await screen.findByRole("button",{name:"Review completion evidence"}));
 await screen.findByRole("region",{name:"TVET learner record"});
 expect(screen.getByRole("button",{name:"Mark program completed"}).disabled).toBe(true);
 expect(api.report).toHaveBeenCalledWith("campus","enrolment",expect.any(AbortSignal));
});
it("revoked TVET learner-report access clears the institutional learner list",async()=>{
 api.setup.mockResolvedValue(setup());api.enrolments.mockResolvedValue({items:[enrolment],supporters:[],nextCursor:null});api.admissions.mockResolvedValue({items:[],nextCursor:null});
 api.report.mockRejectedValue(Object.assign(new Error("Training access revoked"),{status:403}));
 const u=mount(<TvetWorkspace campusId="campus" module="certificates"/>);
 await u.click(await screen.findByRole("button",{name:"Review completion evidence"}));
 await screen.findByRole("alert");
 expect(screen.queryByRole("button",{name:"Review completion evidence"})).toBeNull();
 expect(screen.queryByText("Synthetic TVET Institute")).toBeNull();
});
it("completed learners open the TVET report using their own engine",async()=>{schoolApi.myCampus.mockResolvedValue({items:[{engine:"TVET",id:"enrolment",schoolName:"Institute",status:"COMPLETED",studentStatus:"ACTIVE",period:"Intake",section:"A"}]});api.myReport.mockResolvedValue(report());const u=mount(<MyCampus/>);await u.click(await screen.findByRole("button",{name:"Open my Campus"}));await screen.findByRole("region",{name:"TVET learner record"});expect(api.myReport).toHaveBeenCalledWith("enrolment",expect.any(AbortSignal));expect(schoolApi.myReport).not.toHaveBeenCalled();});
it("sponsors confirm only through the TVET relationship endpoint",async()=>{schoolApi.guardians.mockResolvedValue({items:[{engine:"TVET",id:"support",schoolName:"Institute",relationship:"SPONSOR",student:{fullName:"Learner"},status:"PENDING",version:1,registrations:[]}]});api.supporterDecision.mockResolvedValue({status:"CONFIRMED"});const u=mount(<MyCampus guardians/>);await u.click(await screen.findByRole("button",{name:"Confirm learner relationship"}));expect(api.supporterDecision).toHaveBeenCalledWith("support",{expectedVersion:1,decision:"CONFIRM"});expect(schoolApi.guardianDecision).not.toHaveBeenCalled();});
it("pre-enrolled learners see Come Later without requesting a report",async()=>{schoolApi.myCampus.mockResolvedValue({items:[{engine:"TVET",id:"enrolment",schoolName:"Institute",status:"PRE_REGISTERED",studentStatus:"PRE_REGISTERED",period:"Intake",section:"A",message:"Welcome! Access is being finalized."}]});mount(<MyCampus/>);await screen.findByRole("link",{name:"Come Later"});expect(api.myReport).not.toHaveBeenCalled();});


it("presents TVET intake training, competencies and issued certificate in distinct learner views", async () => {
  schoolApi.myCampus.mockResolvedValue({ items: [{ engine: "TVET", id: "enrolment", campusId: "campus", schoolName: "Synthetic TVET Institute", status: "COMPLETED", studentStatus: "ACTIVE", period: "November intake", section: "Workshop A" }] });
  const certificate = { title: "Automotive Mechanics Certificate", number: "CERT-001", issuedAt: "2026-12-31", revokedAt: null, snapshot: { learner: { fullName: "Synthetic Learner" }, program: "Automotive Mechanics", intake: "November intake", institution: "Synthetic TVET Institute", completedAt: "2026-12-30" } };
  api.myReport.mockResolvedValue({ ...report(), enrolment: { ...enrolment, status: "COMPLETED", certificate }, assignments: [{ ...assignment, schedules: [{ id: "training", weekday: 2, startsAt: 540, endsAt: 660, room: "Workshop 2" }] }], progress: { ...report().progress, eligible: true, blockers: [], assessments: [{ ...assessment, attempts: [{ id: "attempt", attempt: 1, outcome: "COMPETENT", heldOn: "2026-11-15", score: null }] }] } });
  const user = mount(<MyCampus />);
  await user.click(await screen.findByRole("button", { name: "Open my Campus" }));
  const campus = await screen.findByRole("region", { name: "TVET learner record" });
  await user.click(within(campus).getByRole("button", { name: "Training schedule" }));
  expect(within(campus).getByRole("table")).toHaveProperty("textContent", expect.stringContaining("Workshop 2"));
  await user.click(within(campus).getByRole("button", { name: "Competencies" }));
  expect(within(campus).getByText(/Attempt 1: Competent/)).toBeTruthy();
  await user.click(within(campus).getByRole("button", { name: "Certificate" }));
  expect(within(campus).getByRole("heading", { name: "Automotive Mechanics Certificate" })).toBeTruthy();
});
it("submits personal TVET work without creating a competency outcome",async()=>{
  schoolApi.myCampus.mockResolvedValue({items:[{engine:"TVET",id:enrolment.id,schoolName:"Institute",status:"ACTIVE",studentStatus:"ACTIVE"}]});
  api.myReport.mockResolvedValue({...report(),writtenWork:[{id:"task",title:"Workshop notes",deadline:"2030-02-01T13:00:00Z",
    instructions:"List your checks",attempts:[],closed:false}]});
  api.answer.mockResolvedValue({id:"work",answer:"Check tools",revision:1,submittedAt:"2030-02-01T12:00:00Z"});
  const u=mount(<MyCampus/>);
  await u.click(await screen.findByRole("button",{name:"Open my Campus"}));
  await u.click(await screen.findByRole("button",{name:"Competencies"}));
  await u.type(screen.getByLabelText("Your answer"),"Check tools");
  await u.click(screen.getByRole("button",{name:"Submit answer"}));
  await screen.findByText("Latest submission · Attempt 1");
  expect(api.answer).toHaveBeenCalledWith(enrolment.id,{assessmentId:"task",answer:"Check tools"});
  expect(api.result).not.toHaveBeenCalled();
});

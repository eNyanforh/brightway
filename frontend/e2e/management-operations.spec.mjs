import { backgroundMessaging } from "./support/background-messaging.mjs";
import { test,expect } from "@playwright/test";
const id="11111111-1111-4111-8111-111111111111",orgId="22222222-2222-4222-8222-222222222222",caseId="33333333-3333-4333-8333-333333333333";
const staff={id:`mg_${orgId}`,username:"synthetic_root",fullName:"Synthetic Administrator",realm:"management",isSuperAdmin:true};
const pendingPost={id:"44444444-4444-4444-8444-444444444444",type:"QUESTION",body:"How can we improve student research skills?",tags:["Research"],questionDetails:{title:"How can students plan research projects?"},moderationStatus:"PENDING",moderationVersion:1,createdAt:"2026-11-07T12:00:00Z",author:{username:"synthetic_author"}};
const publishedPost={...pendingPost,id:"55555555-5555-4555-8555-555555555555",body:"I completed my academic software-engineering project.",moderationStatus:"PUBLISHED",moderationVersion:3,author:{username:"published_scholar"}};
const tools=[["users","Users","/management/users"],["directory","Organizations","/management/organizations"],["team","Team access","/management/team"],["support","Support","/management/support"],["moderation","Reports","/management/reports"],["post-reviews","Post review","/management/post-reviews"],["audit","Audit log","/management/audit"],["operations","Operations","/management/operations"]].map(([key,label,to])=>({key,label,to,allowed:true,description:"Synthetic operations tool."}));
async function fixture(page){
 const state={unexpected:[],errors:[],writes:[],status:"ACTIVE",version:0,readStatus:200,caseVersion:1,assigned:null,messages:[{id:"synthetic-message",body:"A synthetic support request.",createdAt:"2026-11-04T12:00:00Z",internal:false,authorAccountId:id}],kind:"SUPPORT",postRows:[{...pendingPost},{...publishedPost}]};page.on("pageerror",e=>state.errors.push(e.message));
 await page.route("**/*",async route=>{const background=backgroundMessaging(route);if(background)return background;const url=new URL(route.request().url()),path=url.pathname;if(url.origin!=="http://127.0.0.1:4187")return route.abort();if(!path.startsWith("/api/"))return route.continue();const body=route.request().postDataJSON(),reply=(data,status=200)=>route.fulfill({status,json:status<400?{success:true,data}:{success:false,message:data}});
 const user={id,username:"synthetic_user",person:{firstName:"Synthetic",lastName:"Applicant"},status:state.status,accessVersion:state.version,createdAt:"2026-11-01T12:00:00Z",emailVerifiedAt:"2026-11-01T12:00:00Z"};const org={id:orgId,name:"Synthetic Learning Centre",username:"synthetic_school",status:"ACTIVE",accessVersion:0,type:"SCHOOL",createdAt:"2026-11-01T12:00:00Z",verifiedAt:"2026-11-01T12:00:00Z"};
 const item={id:caseId,subject:"Synthetic support case",kind:state.kind,status:state.assigned?"IN_PROGRESS":"OPEN",priority:"NORMAL",version:state.caseVersion,assignedStaffId:state.assigned,createdAt:"2026-11-04T12:00:00Z"};
 if(path==="/api/v1/management/auth/me")return reply({staff});if(path==="/api/v1/management")return reply({allowed:true,staffId:staff.id,username:staff.username,fullName:staff.fullName,role:{label:"Super Admin",isSuperAdmin:true,version:1},tools,audits:[]});
 if(path==="/api/v1/management/security/step-up"){state.writes.push({path,body});return reply({verified:true});}
 if(path==="/api/v1/management/tools/users")return reply({items:[user]});if(path===`/api/v1/management/tools/users/${id}`)return reply({entity:user,activeSessions:state.status==="ACTIVE"?2:0,history:[]});
 if(path===`/api/v1/management/tools/users/${id}/actions`){state.writes.push({path,body});state.status=body.action==="SUSPEND"?"SUSPENDED":"ACTIVE";state.version++;return reply({id,status:state.status,accessVersion:state.version});}
 if(path==="/api/v1/management/tools/organizations")return reply({items:[org]});if(path===`/api/v1/management/tools/organizations/${orgId}`)return reply({entity:org,history:[]});
 if(path==="/api/v1/management/tools/team")return reply({items:[{...staff,status:"ACTIVE",version:1,capabilities:[],createdAt:"2026-11-01T12:00:00Z"}]});
 if(path==="/api/v1/management/tools/post-reviews"){
   const status=url.searchParams.get("status")||"PENDING";
   return reply({items:state.postRows.filter(item=>item.moderationStatus===status),nextCursor:null,status});
 }
 if(/^\/api\/v1\/management\/tools\/post-reviews\/[^/]+\/decision$/.test(path)){
   state.writes.push({path,body});
   const row=state.postRows.find(item=>path.includes(item.id));
   if(!row||row.moderationVersion!==body.expectedVersion)return reply("Post changed",409);
   row.moderationStatus=body.decision;row.moderationVersion++;
   return reply({id:row.id,moderationStatus:row.moderationStatus,moderationVersion:row.moderationVersion});
 }
 if(path==="/api/v1/management/tools/audit")return reply({items:[{id:caseId,actorUsername:staff.username,actorId:staff.id,action:"ACCOUNT_SUSPEND",source:"OPERATIONS",targetType:"ACCOUNT",targetId:id,createdAt:"2026-11-04T12:00:00Z"}]});
 if(path==="/api/v1/management/tools/operations")return reply({asOf:"2026-11-04T12:00:00Z",counts:Object.fromEntries(["identityPastTarget","credentialPastTarget","organizationPastTarget","openCases","pendingWebhookJobs","failedWebhookJobs","expiredManagementSessions","expiredManagementProofs","identityRetentionDue","identityDeletionPending"].map(key=>[key,0]))});
 if(path==="/api/v1/management/tools/cases"){if(state.readStatus!==200)return reply("Synthetic case access unavailable",state.readStatus);state.kind=url.searchParams.get("kind");return reply({items:[{...item,kind:state.kind}]});}
 if(path===`/api/v1/management/tools/cases/${caseId}` && state.readStatus!==200)return reply("Synthetic case access unavailable",state.readStatus);if(path===`/api/v1/management/tools/cases/${caseId}`)return reply({...item,creatorAccountId:id,messages:state.messages,...state.report});
 if(path===`/api/v1/management/tools/cases/${caseId}/actions`){state.writes.push({path,body});state.assigned=staff.id;state.caseVersion++;if(body.action==="REMOVE_OPPORTUNITY")delete state.report.opportunity;return reply({id:caseId,version:state.caseVersion});}
 if(path===`/api/v1/management/tools/cases/${caseId}/messages`){state.writes.push({path,body});state.messages.push({id:crypto.randomUUID(),body:body.body,internal:body.internal,authorStaffId:staff.id,authorStaff:{fullName:staff.fullName},createdAt:"2026-11-04T13:00:00Z"});state.caseVersion++;return reply({id:caseId,version:state.caseVersion});}
 if(path==="/api/v1/auth/me")return reply({account:user});if(path==="/api/v1/profile/me")return reply({profile:{version:1,photo:null,location:{},skills:[],interests:[]}});if(path==="/api/v1/work/access")return reply({hasWork:false});
 if(path==="/api/v1/support/cases")return reply({items:[item]});if(path===`/api/v1/support/cases/${caseId}`)return reply({...item,messages:state.messages.filter(m=>!m.internal).map(m=>({...m,author:m.authorStaffId?"BrightWay Support":"You"}))});
 state.unexpected.push(path);return reply("Unexpected synthetic API request",500);
 });return state;
}
async function layout(page){expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);await expect(page.locator("main h1")).toHaveCount(1);}
async function confirm(page,info){const dialog=page.getByRole("dialog");await dialog.getByLabel("Reason for this action").fill("Synthetic documented operational reason.");if(info)await info.attach(`sensitive-action-${info.project.name}`,{body:await page.screenshot({fullPage:true}),contentType:"image/png"});await dialog.getByLabel("Your management password").fill("synthetic passphrase");await dialog.getByLabel("Fresh management MFA code").fill("123456");await dialog.locator("form").evaluate(form=>{form.requestSubmit();form.requestSubmit();});await expect(dialog).toHaveCount(0);}

test("all eight operations pages render responsive real-data layouts",async({page},info)=>{const state=await fixture(page);for(const[path,heading,ready]of[["users","Users","Synthetic Applicant"],["directory","Organization oversight","Synthetic Learning Centre"],["team","Team access","Named management staff"],["support","Support workspace","Case queue"],["reports","Reports & moderation","Case queue"],["post-reviews","Post review","Published posts"],["audit","Audit log","ACCOUNT SUSPEND"],["operations","Operations","Review targets"]]){await page.goto(`/superadmin/${path}`);await expect(page.getByRole("heading",{name:heading,exact:true})).toBeVisible();await expect(page.getByText(ready,{exact:true}).first()).toBeVisible();await layout(page);await info.attach(`${path}-${info.project.name}`,{body:await page.screenshot({fullPage:true}),contentType:"image/png"});}expect(state.errors).toEqual([]);expect(state.unexpected).toEqual([]);expect(state.writes).toEqual([]);});
test("suspension asks for fresh MFA and submits one versioned reasoned action",async({page},info)=>{const state=await fixture(page);await page.goto("/superadmin/users");await page.getByRole("button",{name:/Synthetic Applicant/}).click();await page.getByRole("button",{name:"Suspend access",exact:true}).click();await confirm(page,info);await expect(page.getByRole("button",{name:"Restore access",exact:true})).toBeVisible();expect(state.writes).toHaveLength(2);expect(state.writes[0].path).toContain("step-up");expect(state.writes[1].body).toMatchObject({action:"SUSPEND",expectedVersion:0,reason:"Synthetic documented operational reason."});expect(state.writes[1].body.requestKey).toMatch(/^[a-f0-9-]{36}$/);await layout(page);expect(state.errors).toEqual([]);expect(state.unexpected).toEqual([]);});
test("case assignment gates replies and requester navigation never exposes internal notes",async({page})=>{const state=await fixture(page);await page.goto("/superadmin/support");await page.getByRole("button",{name:/Synthetic support case/}).click();await expect(page.getByRole("button",{name:"Send message",exact:true})).toHaveCount(0);await page.getByRole("button",{name:"Assign case to me",exact:true}).click();await confirm(page);await page.getByLabel("Internal note · visible only to authorized management staff").check();await page.getByRole("textbox",{name:"Private internal note",exact:true}).fill("Synthetic private internal marker");await page.getByRole("button",{name:"Send message",exact:true}).click();await expect(page.getByText("Synthetic private internal marker",{exact:true})).toBeVisible();await layout(page);await page.getByRole("textbox",{name:"Private internal note",exact:true}).fill("Keep this unsent sensitive draft");state.readStatus=503;await page.evaluate(()=>window.dispatchEvent(new Event("focus")));await expect(page.getByRole("alert").filter({hasText:"Synthetic case access unavailable"})).toBeVisible();await expect(page.getByRole("textbox",{name:"Private internal note",exact:true})).toHaveValue("Keep this unsent sensitive draft");await expect(page.getByRole("button",{name:"Send message",exact:true})).toBeDisabled();state.readStatus=403;await page.evaluate(()=>window.dispatchEvent(new Event("focus")));await expect(page.getByRole("textbox",{name:"Private internal note",exact:true})).toHaveCount(0);await expect(page.getByText("Synthetic private internal marker",{exact:true})).toHaveCount(0);await page.goto("/help");await page.getByRole("button",{name:/Synthetic support case/}).click();await expect(page.getByRole("heading",{name:"Conversation",exact:true})).toBeVisible();await expect(page.getByText("Synthetic private internal marker")).toHaveCount(0);await expect(page.getByLabel("Your reply",{exact:true})).toBeVisible();await layout(page);expect(state.errors).toEqual([]);expect(state.unexpected).toEqual([]);});

test("pending legacy post receives human moderation with fresh MFA and versioned decline",async({page})=>{
  const state=await fixture(page);
  await page.goto("/superadmin/post-reviews");
  await expect(page.getByRole("heading",{name:"Post review",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Pending review"}).click();
  await page.getByRole("button",{name:/synthetic_author/}).click();
  await expect(page.getByText("How can students plan research projects?")).toBeVisible();
  await expect(page.getByText(/How can we improve student research skills/)).toBeVisible();
  await page.getByRole("button",{name:"Decline post"}).click();
  await confirm(page);
  await expect(page.getByText(/Post declined/)).toBeVisible();
  expect(state.writes).toHaveLength(2);
  expect(state.writes[0].path).toContain("/management/security/step-up");
  expect(state.writes[1].path).toContain("/post-reviews/"+pendingPost.id+"/decision");
  expect(state.writes[1].body).toMatchObject({
    decision:"REJECTED",expectedVersion:1,reason:"Synthetic documented operational reason.",
  });
  expect(state.writes[1].body.requestKey).toMatch(/^[a-f0-9-]{36}$/);
  await layout(page);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("Management removes and restores an auto-published post with fresh MFA and version checks",async({page})=>{
  const state=await fixture(page);
  await page.goto("/superadmin/post-reviews");
  // Published is the default moderation queue for human review.
  await expect(page.getByRole("heading",{name:"Published posts",exact:true})).toBeVisible();
  await page.getByRole("button",{name:/published_scholar/}).click();
  await expect(page.getByText("I completed my academic software-engineering project.")).toBeVisible();
  await page.getByRole("button",{name:"Remove post"}).click();
  await confirm(page);
  await expect(page.getByText(/Published post removed/)).toBeVisible();
  expect(state.writes.at(-1).body).toMatchObject({
    decision:"REJECTED",expectedVersion:3,
    reason:"Synthetic documented operational reason.",
  });
  await page.getByRole("button",{name:"Removed / declined"}).click();
  await expect(page.getByRole("heading",{name:"Removed and declined posts"})).toBeVisible();
  await page.getByRole("button",{name:/published_scholar/}).click();
  await page.getByRole("button",{name:"Restore post"}).click();
  await confirm(page);
  await expect(page.getByText("Post published or restored.")).toBeVisible();
  expect(state.writes.at(-1).body).toMatchObject({decision:"PUBLISHED",expectedVersion:4});
  expect(state.writes.filter(call=>call.path.includes("/management/security/step-up"))).toHaveLength(2);
  await layout(page);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("removing a reported opportunity requires assignment, a fresh confirmation and both reviewed versions", async ({ page }) => {
  const state = await fixture(page);
  state.report = { targetType: "OPPORTUNITY", targetId: orgId, opportunity: {
    type: "EVENT", title: "Synthetic campus open day", description: "Public program description",
    version: 7, organization: { name: "Synthetic institution" },
  } };
  await page.goto("/superadmin/reports");
  await page.getByRole("button", { name: /Synthetic support case/ }).click();
  await expect(page.getByText("Synthetic campus open day", { exact: true })).toBeVisible();
  const remove = page.getByRole("button", { name: "Remove published opportunity" });
  await expect(remove).toHaveCount(0);
  await expect(page.getByText("Open reported access record")).toHaveCount(0);
  await page.getByRole("button", { name: "Assign case to me" }).click();
  await confirm(page);
  await remove.click();
  await confirm(page);
  await expect(page.getByText("This listing is no longer publicly available.")).toBeVisible();
  expect(state.writes.filter(row => row.body.action === "REMOVE_OPPORTUNITY").map(row => row.body))
    .toEqual([expect.objectContaining({ expectedVersion: 2, opportunityVersion: 7 })]);
  await layout(page);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

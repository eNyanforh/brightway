// Run only from a fresh checkout. Nothing here is imported by the deployed application.
import { execFileSync, spawn } from "node:child_process";
import { randomBytes, createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, statSync, appendFileSync } from "node:fs";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { setTimeout as pause } from "node:timers/promises";
import assert from "node:assert/strict";
import { S3Client } from "@aws-sdk/client-s3";
import { totp } from "../src/modules/auth/mfa.crypto.js";

process.umask(0o077);
process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const [command, arg] = process.argv.slice(2);
const dir = homedir() + "/.brightway-owner-v1";
const state = dir + "/local.json";
const read = path => JSON.parse(readFileSync(path, "utf8"));
const random = () => randomBytes(32).toString("hex");
const docker = (...args) => execFileSync("docker", args, { encoding: "utf8" }).trim();
const fresh = command === "init";
if (fresh) {
  mkdirSync(dir, { mode: 0o700 });
  mkdirSync(dir + "/objects");
} else if (!existsSync(state)) throw Error("Run init in a clean checkout first");
assert.equal(statSync(dir).mode & 0o077, 0, "Use a private Linux home directory");
const cfg = fresh ? { key: random(), staffKey: random(), mail: random(), verify: random(), password: random(),
  tag: random().slice(0,16), users: {}, schools: {} } : read(state);
const save = () => writeFileSync(state, JSON.stringify(cfg), { mode: 0o600 });
if (command === "accounts") {
  for (const [name,user] of Object.entries(cfg.users)) console.log(name, user.username, user.password, user.secret ? "MFA" : "");
  for (const [name,id] of Object.entries(cfg.schools)) console.log(name, "http://127.0.0.1:5173/organization-workspace/"+id);
  process.exit(0);
}
if (command === "code") {
  const secret = cfg.users[arg]?.secret;
  assert(secret, "Choose an MFA alias listed by accounts");
  console.log(totp(secret, BigInt(Math.floor(Date.now()/30000))));
  process.exit(0);
}
if (command === "mail") {
  console.log(existsSync(dir+"/mail") ? readFileSync(dir+"/mail","utf8").trim().split("\n").slice(-5).join("\n") : "No local messages");
  process.exit(0);
}
const name = "bw-owner-" + cfg.tag;
if (fresh) {
  process.env.POSTGRES_PASSWORD = cfg.password;
  cfg.container = docker("run","-d","--name",name,"--label","bw.owner="+cfg.tag,
    "-e","POSTGRES_PASSWORD","-e","POSTGRES_DB=bw_owner_demo","-p","127.0.0.1::5432","postgres:16-alpine");
  delete process.env.POSTGRES_PASSWORD;
  save();
}
assert.match(cfg.container,/^[0-9a-f]{64}$/);
const info = JSON.parse(docker("inspect",cfg.container))[0];
assert(info.Id === cfg.container && info.Name === "/"+name && info.Config.Labels["bw.owner"] === cfg.tag);
if (command === "reset") {
  assert.equal(arg,"DELETE-DEMO","Use reset DELETE-DEMO to remove only this disposable local installation");
  docker("rm","-fv",cfg.container);
  rmSync(dir,{recursive:true});
  process.exit(0);
}
if (command === "stop") { docker("stop",cfg.container); process.exit(0); }
assert(["init","start","check","upgrade"].includes(command));
if (!info.State.Running) docker("start",cfg.container);
for (let i=0;i<90;i++) {
  try { docker("exec",cfg.container,"pg_isready","-h","127.0.0.1","-U","postgres","-d","bw_owner_demo"); break; }
  catch { await pause(1000); }
}
const port = docker("port",cfg.container,"5432/tcp");
assert.match(port,/^127\.0\.0\.1:\d+$/);
const url = "postgresql://postgres:"+cfg.password+"@"+port+"/bw_owner_demo";
for (const file of ["..",".","../frontend"]) for(const suffix of ["",".local",".development",".development.local"])
  assert(!existsSync(file+"/.env"+suffix),"Use a fresh checkout without environment files");
const { PATH, HOME, TERM } = process.env;
for (const k of Object.keys(process.env)) delete process.env[k];
Object.assign(process.env,{ PATH, HOME, TERM: TERM||"dumb", NODE_ENV:"development", CLIENT_URL:"http://127.0.0.1:5173",
  DATABASE_URL:url, DIRECT_URL:url, MFA_ENCRYPTION_KEY:cfg.key, MANAGEMENT_MFA_ENCRYPTION_KEY:cfg.staffKey,
  MANAGEMENT_EMAIL_SECRET:cfg.mail, EMAIL_VERIFICATION_SECRET:cfg.verify, EMAIL_FROM:"owner@example.invalid",
  RESEND_API_KEY:random(), R2_ACCOUNT_ID:random().slice(0,32), R2_ACCESS_KEY_ID:random(), R2_SECRET_ACCESS_KEY:random(),
  CAMPUS_SCAN_ATTACHMENTS:"true",CAMPUS_PRIVATE_STORAGE:"true",R2_CAMPUS_BUCKET:"bw-campus",R2_BUCKET:"bw-photo", R2_IDENTITY_BUCKET:"bw-identity", R2_POST_BUCKET:"bw-post", R2_MESSAGE_BUCKET:"bw-message",
  R2_APPLICATION_BUCKET:"bw-application", MANUAL_IDENTITY_RETENTION_DAYS:"30",
  VIRTUAL_CAMPUS_PREVIEW_ENABLED:"true", VIRTUAL_CAMPUS_PREVIEW_ORGANIZATION_IDS:Object.values(cfg.schools).join(",") });
const object = (bucket,key) => dir+"/objects/"+createHash("sha256").update(bucket+"\0"+key).digest("hex");
const put = (bucket,key,data) => writeFileSync(object(bucket,key), data);
if (fresh || command === "upgrade") {
  if (!fresh) assert(cfg.ready,"Existing demo must be initialized.");
  for(const args of [["generate"],["migrate","deploy"]]) execFileSync("../node_modules/.bin/prisma",args,{stdio:"inherit"});
  if (!fresh) {
    console.log("Local demo updated without reseeding. Run start.");
    process.exit(0);
  }
  const { seed } = await import("./seed.mjs");
  await seed(cfg,put);
  cfg.ready = true;
  save();
  console.log("Demo ready. Run accounts in a private terminal, then start.");
  process.exit(0);
}
assert(cfg.ready,"Incomplete setup. Reset the demo and initialize again.");
// Replace transport only in this process. Do not pass through unknown calls.
const request = globalThis.fetch;
globalThis.fetch = async (address, options) => {
  assert.equal(String(address),"https://api.resend.com/emails");
  const {to,text} = JSON.parse(options.body);
  assert.deepEqual([to].flat().map(x=>/^[a-z0-9._+-]+@example\.invalid$/i.test(x)),[true]);
  appendFileSync(dir+"/mail",JSON.stringify({to,text})+"\n");
  return Response.json({id:random()});
};
S3Client.prototype.send = async function(command) {
  const {Bucket,Key,Body} = command.input;
  const path = object(Bucket,Key);
  switch (command.constructor.name) {
    case "PutObjectCommand": put(Bucket,Key,Body); return {};
    case "DeleteObjectCommand": rmSync(path,{force:true}); return {};
    case "GetObjectCommand": {
      const bytes = readFileSync(path);
      return { ContentLength:bytes.length, Body:{transformToByteArray:async()=>bytes, async *[Symbol.asyncIterator](){yield bytes;} } };
    }
    default: throw Error("Unsupported local storage request");
  }
};
const { default:app } = await import("../src/app.js");
if(command==="start"){
  const { prisma } = await import("../src/config/database.js");
  const { processCompetitions } = await import("../src/modules/opportunities/competition.js");
  const { reconcileChallengeUploads } = await import("../src/modules/opportunities/challenge-cleanup.js");
  const { createApplicationStorage } = await import("../src/modules/opportunities/opportunity.storage.js");
  const { createBillingService } = await import("../src/modules/billing/billing.service.js");
  const billing=createBillingService({prisma});
  let busy=false, nextBilling=0;
  async function reminders(){
    if(busy)return;
    busy=true;
    try{
      await processCompetitions(prisma);
      await reconcileChallengeUploads(prisma,createApplicationStorage());
      if(Date.now()>=nextBilling){
        await billing.processNotices(Object.values(cfg.schools));
        nextBilling=Date.now()+3600000;
      }
    }catch{console.error("Local reminder sweep deferred. Check the database and restart.");}
    finally{busy=false;}
  }
  setInterval(reminders,60000).unref();
  void reminders();
}
const server = app.listen(5000,"127.0.0.1");
await new Promise((resolve,reject)=>server.once("listening",resolve).once("error",reject));
const web=spawn("../node_modules/.bin/vite",["--host","127.0.0.1","--port","5173","--strictPort"],{cwd:"../frontend",stdio:"inherit",env:{PATH,HOME,NODE_ENV:"development"}});
let closing=false;
const close=()=>{closing=true;web.kill();server.close();server.closeAllConnections();};
process.on("SIGINT",close);
process.on("SIGTERM",close);
web.once("exit",code=>{if(code && !(closing && code===143))process.exitCode=code;server.close();});
if(command==="check"){
  try {
    const origin="http://127.0.0.1:5173";
    for(let i=0;i<60;i++){
      try { if((await request(origin)).ok)break; } catch {}
      await pause(500);
    }
    assert((await request(origin+"/api/v1/health")).ok);
    assert.equal((await request(origin+"/api/v1/auth/me")).status,401);
    for(const alias of ["member","root","student","school"]){
      const management=alias==="root";
      const {username,password,secret}=cfg.users[alias];
      const prefix=management?"/management/auth":"/auth";
      const jar=new Map();
      const call=async(path,body)=>{
        const response=await request(origin+"/api/v1"+path,{
          headers:{Origin:origin,"Content-Type":"application/json",Cookie:[...jar].map(([key,value])=>key+"="+value).join("; ")},
          method:body?"POST":"GET",body:body&&JSON.stringify(body)
        });
        for(const line of response.headers.getSetCookie()){
          const pair=line.split(";")[0], pos=pair.indexOf("=");
          jar.set(pair.slice(0,pos),pair.slice(pos+1));
        }
        return response;
      };
      assert((await call(prefix+"/login",{identifier:username,password})).ok,alias+" password");
      assert.equal((await call(prefix+"/me")).status,401);
      const code=totp(secret, BigInt(Math.floor(Date.now()/30000)));
      assert((await call(prefix+(management?"/verify":"/mfa/verify-login"),{code})).ok,alias+" MFA");
      assert((await call(prefix+"/me")).ok,alias+" session");
      if(alias==="student"){
        const degrees=await call("/my-campus/degrees");
        assert(degrees.ok && (await degrees.text()).includes(cfg.schools.college),"Degree discovery");
      }
      if(alias==="school"||alias==="member"){
        const workspace=await call("/organization-workspace/"+cfg.schools.school+"/campus");
        assert.equal(workspace.status,alias==="school"?200:403);
      }
      assert((await call(prefix+"/logout",{})).ok);
      console.log("Login, MFA and logout passed",alias);
    }
    console.log("Local proxy and unauthenticated denial passed");
  } finally {close();}
}

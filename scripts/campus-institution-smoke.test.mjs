import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const script = fileURLToPath(new URL("./campus-institution-smoke.mjs", import.meta.url));
const execute = env => promisify(execFile)(process.execPath, [script], { env });

test("private acceptance probe checks degree separation without logging identifiers", async t => {
  const env = { BW_UAT_READ_ONLY_ACK: "I_APPROVE_READ_ONLY_CHECKS" };
  for (const key of ["SCHOOL","TVET","SCHOOL_REGISTRATION","SCHOOL_OFFERING","TVET_ENROLMENT","TVET_ASSIGNMENT","DEGREE"]) {
    env["BW_UAT_" + key + "_ID"] = randomUUID();
  }
  for (const key of ["SCHOOL_ADMIN","SCHOOL_TEACHER","SCHOOL_LEARNER","SCHOOL_GUARDIAN","TVET_ADMIN","TVET_INSTRUCTOR","TVET_LEARNER","TVET_SUPPORTER","OUTSIDER","DEGREE_DELEGATE","DEGREE_LEARNER","DEGREE_DUAL"]) {
    env["BW_UAT_" + key + "_COOKIE"] = "synthetic=" + key;
  }
  const id = env.BW_UAT_DEGREE_ID;
  let exposeStaff = false;
  const server = createServer((req,res) => {
    assert.equal(req.method,"GET");
    const role = req.headers.cookie.split("=")[1];
    const path = req.url;
    const learner = ["DEGREE_LEARNER","DEGREE_DUAL"].includes(role);
    const deny = role === "OUTSIDER" || path.endsWith("/workspace/degree") ||
      (path.endsWith("/billing") && !role.endsWith("_ADMIN")) ||
      (["SCHOOL_TEACHER","TVET_INSTRUCTOR"].includes(role) && /registrations|enrolments/.test(path));
    const data = path.endsWith("/degrees") ? (learner || exposeStaff ? [{campusId:id}] : []) : {
      campus:{enabledEngines:["GRADE_SCHOOL","TVET"],status:"ACTIVE"}, eligible:true,
      years:[],classes:[],programs:[],intakes:[],charges:[{amountCents:100}],balanceCents:0,enrolment:{},
      organization:{id},areas:[{key:"degree"}],enginePermissions:{HIGHER_EDUCATION:[]},
      duties:[{}],me:learner?{status:"ACTIVE"}:null,
    };
    res.writeHead(deny && !path.endsWith("/degrees") ? 403 : 200, {"Cache-Control":"no-store"});
    res.end(JSON.stringify({success:true,data}));
  });
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  t.after(() => server.close());
  env.BW_UAT_BASE_URL = "http://127.0.0.1:" + server.address().port;
  const result = await execute(env);
  assert.match(result.stdout,/PASS  Degree separation/);
  exposeStaff = true;
  await assert.rejects(execute(env), error => {
    assert.match(error.stderr,/FAIL  Degree personal discovery for delegate/);
    assert.ok(!error.stderr.includes(id) && !error.stderr.includes("synthetic="));
    return true;
  });
  delete env.BW_UAT_DEGREE_DUAL_COOKIE;
  await assert.rejects(execute(env), /Missing required UAT setting/);
});

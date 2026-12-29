// Opt-in Challenges release gate; generic staging startup remains unchanged.
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { validateStagingEnvironment } from "./check-staging-env.js";

const fail = (name) => { throw Error("Challenges staging check failed: " + name); };
const required = (env, name) => {
  if (!env[name]?.trim()) fail(name);
  return env[name].trim();
};
function dbTarget(value) {
  let u;
  try { u = new URL(value); } catch { fail("database URL"); }
  if (!["postgres:", "postgresql:"].includes(u.protocol) ||
      !/^([a-z0-9-]+\.)*[a-z0-9-]+$/i.test(u.hostname) || u.hostname.endsWith(".") ||
      !/^\/[a-zA-Z0-9_-]+$/.test(u.pathname) || u.hash ||
      u.searchParams.getAll("sslmode").length !== 1 ||
      u.searchParams.get("sslmode") !== "verify-full" ||
      [...u.searchParams.keys()].some(k => k !== "sslmode"))
    fail("database URL (TLS verify-full and no extra options required)");
  return u.hostname.toLowerCase() + ":" + (u.port || "5432") + u.pathname;
}
export function validateChallengesTargets(env) {
  validateStagingEnvironment(env);
  if (env.NODE_TLS_REJECT_UNAUTHORIZED === "0" || env.PGSSLMODE && env.PGSSLMODE !== "verify-full")
    fail("TLS environment override");
  if (env.CHALLENGES_STAGING_ACK !== "synthetic-only-approved-targets")
    fail("CHALLENGES_STAGING_ACK");
  const direct = dbTarget(required(env, "DIRECT_URL"));
  const runtime = dbTarget(required(env, "DATABASE_URL"));
  const recovery = dbTarget(required(env, "CHALLENGES_RECOVERY_DATABASE_URL"));
  // Exact nonsecret host:port/database identities independently supplied by owner.
  for (const [actual, key] of [[direct,"CHALLENGES_STAGING_DIRECT_TARGET"],
    [runtime,"CHALLENGES_STAGING_RUNTIME_TARGET"],
    [recovery,"CHALLENGES_RECOVERY_DATABASE_TARGET"]]) {
    if (actual !== required(env,key) || /(^|[.\/_-])(prod|production|live)([.\/_-]|$)/i.test(actual))
      fail(key);
  }
  if (recovery === direct || recovery === runtime ||
      recovery.replace("-pooler.", ".") === direct.replace("-pooler.", ".") ||
      recovery.replace("-pooler.", ".") === runtime.replace("-pooler.", ".") ||
      direct.replace("-pooler.", ".") !== runtime.replace("-pooler.", "."))
    fail("database isolation");
  const app = required(env,"R2_APPLICATION_BUCKET");
  const backup = required(env,"CHALLENGES_BACKUP_BUCKET");
  const restore = required(env,"CHALLENGES_RECOVERY_BUCKET");
  const buckets = [env.R2_BUCKET, env.R2_IDENTITY_BUCKET, env.R2_POST_BUCKET,
    env.R2_MESSAGE_BUCKET, env.R2_CAMPUS_BUCKET, app, backup, restore].filter(Boolean).map(x=>x.trim());
  if (new Set(buckets).size !== buckets.length ||
      buckets.some(x=>!/^[-a-z0-9]{3,63}$/.test(x) || /(^|[-])(prod|production|live)([-]|$)/i.test(x)))
    fail("distinct staging buckets");
  if (env.R2_ACCOUNT_ID !== required(env,"CHALLENGES_STAGING_R2_ACCOUNT_ID") ||
      app !== required(env,"CHALLENGES_STAGING_APPLICATION_BUCKET") ||
      backup !== required(env,"CHALLENGES_APPROVED_BACKUP_BUCKET") ||
      restore !== required(env,"CHALLENGES_APPROVED_RECOVERY_BUCKET"))
    fail("approved R2 targets");
  const origin = new URL(env.CLIENT_URL);
  if (/(^|[.\/-])(prod|production|live)([.\/-]|$)/i.test(origin.hostname) ||
      origin.origin !== required(env,"CHALLENGES_STAGING_ORIGIN"))
    fail("approved HTTPS origin");
  required(env,"CHALLENGES_BACKUP_ACCESS_KEY_ID");
  required(env,"CHALLENGES_BACKUP_SECRET_ACCESS_KEY");
  required(env,"CHALLENGES_RECOVERY_ACCESS_KEY_ID");
  required(env,"CHALLENGES_RECOVERY_SECRET_ACCESS_KEY");
  if (new Set([env.R2_ACCESS_KEY_ID,env.CHALLENGES_BACKUP_ACCESS_KEY_ID,
    env.CHALLENGES_RECOVERY_ACCESS_KEY_ID].map(key => key.trim())).size !== 3) fail("separate storage credentials");
  return {app,backup,restore};
}

export async function runChallengesPreflight(env, probes, {health=false}={}) {
  const targets = validateChallengesTargets(env); // No I/O before all checks.
  const checks = [
    ["runtime database",()=>probes.database(env.DATABASE_URL,false)],
    ["direct database",()=>probes.database(env.DIRECT_URL,false)],
    ["empty recovery database",()=>probes.database(env.CHALLENGES_RECOVERY_DATABASE_URL,true)],
    ["migration status",()=>probes.migrations()],
    ["application bucket",()=>probes.bucket(targets.app,env.R2_ACCESS_KEY_ID,env.R2_SECRET_ACCESS_KEY,false)],
    ["backup bucket",()=>probes.bucket(targets.backup,env.CHALLENGES_BACKUP_ACCESS_KEY_ID,env.CHALLENGES_BACKUP_SECRET_ACCESS_KEY,false)],
    ["empty recovery bucket",()=>probes.bucket(targets.restore,env.CHALLENGES_RECOVERY_ACCESS_KEY_ID,env.CHALLENGES_RECOVERY_SECRET_ACCESS_KEY,true)],
    ...(health ? [["application health",()=>probes.health(env.CLIENT_URL)]] : []),
  ];
  for (const [name,probe] of checks) {
    try { if (await probe() !== true) fail(name); } catch { fail(name); }
  }
  return {passed:checks.map(([name])=>name), email:"configuration only", mfa:"configuration only",
    health:health?"checked":"pending", hostedAcceptance:false};
}
async function realProbes(env) {
  const { Client } = await import("pg");
  const { S3Client, HeadBucketCommand, ListObjectsV2Command } = await import("@aws-sdk/client-s3");
  return {
    async database(url,empty) {
      const db = new Client({connectionString:url,connectionTimeoutMillis:10000,query_timeout:10000});
      try {
        await db.connect();
        const q = await db.query(empty ?
          "SELECT count(*)::int AS n FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND n.nspname NOT LIKE 'pg_temp_%' AND c.relkind IN ('r','p','v','m','f','S')" :
          "SELECT 1 AS n");
        return q.rows[0].n === (empty?0:1);
      } finally { await db.end(); }
    },
    migrations() {
      const result=spawnSync("npx",["--no-install","prisma","migrate","status"],
        {cwd:resolve("backend"),env,timeout:60000,stdio:"ignore"});
      return result.status===0;
    },
    async bucket(bucket,accessKeyId,secretAccessKey,empty) {
      const prefix=env.R2_JURISDICTION && env.R2_JURISDICTION!=="default"?env.R2_JURISDICTION+".":"";
      const client=new S3Client({region:"auto",endpoint:"https://"+env.R2_ACCOUNT_ID+"."+prefix+"r2.cloudflarestorage.com",
        credentials:{accessKeyId,secretAccessKey},maxAttempts:1});
      try {
        await client.send(new HeadBucketCommand({Bucket:bucket}),{abortSignal:AbortSignal.timeout(10000)});
        if (!empty) return true;
        const result=await client.send(new ListObjectsV2Command({Bucket:bucket,MaxKeys:1}),{abortSignal:AbortSignal.timeout(10000)});
        return result.KeyCount===0 && !result.IsTruncated;
      } finally {client.destroy();}
    },
    async health(origin) {
      const response=await fetch(new URL("/api/v1/health",origin),{redirect:"error",signal:AbortSignal.timeout(10000)});
      if (!response.ok) return false;
      const body=await response.json();
      return body.success===true && body.data?.status==="healthy" && body.data?.service==="brightway-backend";
    },
  };
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  try {
    validateChallengesTargets(process.env);
    const result=await runChallengesPreflight(process.env,await realProbes(process.env),{health:process.argv.includes("--health")});
    console.log(JSON.stringify(result));
  } catch {
    // Never print provider errors, URLs, credentials or query output.
    console.error("Challenges staging preflight failed. Check approved configuration and service status.");
    process.exitCode=1;
  }
}

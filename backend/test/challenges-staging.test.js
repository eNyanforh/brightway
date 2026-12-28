import test from "node:test";
import assert from "node:assert/strict";
import { validateChallengesTargets, runChallengesPreflight } from "../scripts/check-challenges-staging.js";
const fixture=()=>({
 NODE_ENV:"production",BRIGHTWAY_STAGE:"private-staging",STAGING_DATABASE_ACK:"isolated-staging-database",
 CLIENT_URL:"https://staging.invalid",DATABASE_URL:"postgresql://test:secret@stage-pooler.neon.tech/staging?sslmode=verify-full",
 DIRECT_URL:"postgresql://test:secret@stage.neon.tech/staging?sslmode=verify-full",
 MFA_ENCRYPTION_KEY:"a".repeat(64),MANAGEMENT_MFA_ENCRYPTION_KEY:"b".repeat(64),
 EMAIL_VERIFICATION_SECRET:"c".repeat(32),MANAGEMENT_EMAIL_SECRET:"d".repeat(32),
 RESEND_API_KEY:"synthetic",EMAIL_FROM:"test@staging.invalid",R2_ACCOUNT_ID:"a".repeat(32),
 R2_ACCESS_KEY_ID:"app-key",R2_SECRET_ACCESS_KEY:"synthetic",R2_BUCKET:"stage-photos",
 R2_IDENTITY_BUCKET:"stage-identity",R2_APPLICATION_BUCKET:"stage-applications",MANUAL_IDENTITY_RETENTION_DAYS:"30",
 CHALLENGES_STAGING_ACK:"synthetic-only-approved-targets",
 CHALLENGES_STAGING_DIRECT_TARGET:"stage.neon.tech:5432/staging",
 CHALLENGES_STAGING_RUNTIME_TARGET:"stage-pooler.neon.tech:5432/staging",
 CHALLENGES_RECOVERY_DATABASE_URL:"postgresql://test:secret@restore.neon.tech/recovery?sslmode=verify-full",
 CHALLENGES_RECOVERY_DATABASE_TARGET:"restore.neon.tech:5432/recovery",
 CHALLENGES_BACKUP_BUCKET:"stage-backup",CHALLENGES_RECOVERY_BUCKET:"stage-recovery",
 CHALLENGES_APPROVED_BACKUP_BUCKET:"stage-backup",CHALLENGES_APPROVED_RECOVERY_BUCKET:"stage-recovery",
 CHALLENGES_STAGING_R2_ACCOUNT_ID:"a".repeat(32),CHALLENGES_STAGING_APPLICATION_BUCKET:"stage-applications",
 CHALLENGES_STAGING_ORIGIN:"https://staging.invalid",CHALLENGES_BACKUP_ACCESS_KEY_ID:"backup-key",
 CHALLENGES_BACKUP_SECRET_ACCESS_KEY:"synthetic",CHALLENGES_RECOVERY_ACCESS_KEY_ID:"restore-key",
 CHALLENGES_RECOVERY_SECRET_ACCESS_KEY:"synthetic"
});
test("isolated configuration accepted",()=>assert.equal(validateChallengesTargets(fixture()).app,"stage-applications"));
for(const [name,patch] of Object.entries({
 missing:{R2_APPLICATION_BUCKET:""},sharedBucket:{CHALLENGES_RECOVERY_BUCKET:"stage-applications"},
 production:{DIRECT_URL:"postgresql://test:secret@prod.neon.tech/staging?sslmode=verify-full",CHALLENGES_STAGING_DIRECT_TARGET:"prod.neon.tech:5432/staging"},
 wrongTarget:{CHALLENGES_STAGING_DIRECT_TARGET:"other.neon.tech:5432/staging"},
 wrongBackup:{CHALLENGES_BACKUP_BUCKET:"other-backup"},
 productionOrigin:{CLIENT_URL:"https://prod.invalid",CHALLENGES_STAGING_ORIGIN:"https://prod.invalid"},
 tlsOverride:{NODE_TLS_REJECT_UNAUTHORIZED:"0"},
 pgTlsOverride:{PGSSLMODE:"disable"},
 duplicateTLS:{DIRECT_URL:fixture().DIRECT_URL+"&sslmode=disable"},
 encodedRecovery:{CHALLENGES_RECOVERY_DATABASE_URL:fixture().DIRECT_URL.replace("/staging","/%73taging"),CHALLENGES_RECOVERY_DATABASE_TARGET:"stage.neon.tech:5432/%73taging"},
 dottedRecovery:{CHALLENGES_RECOVERY_DATABASE_URL:fixture().DIRECT_URL.replace("stage.neon.tech","stage.neon.tech."),CHALLENGES_RECOVERY_DATABASE_TARGET:"stage.neon.tech.:5432/staging"},
 wrongOrigin:{CHALLENGES_STAGING_ORIGIN:"https://other.invalid"},
 sameRecovery:{CHALLENGES_RECOVERY_DATABASE_URL:fixture().DIRECT_URL,CHALLENGES_RECOVERY_DATABASE_TARGET:fixture().CHALLENGES_STAGING_DIRECT_TARGET},
 weakTLS:{DIRECT_URL:fixture().DIRECT_URL.replace("verify-full","require")},
 sharedCampusBackup:{R2_CAMPUS_BUCKET:"stage-backup"},
 paddedSharedKey:{CHALLENGES_RECOVERY_ACCESS_KEY_ID:" app-key "},
 sharedKey:{CHALLENGES_RECOVERY_ACCESS_KEY_ID:"app-key"}
})) test("reject "+name+" before network",async()=>{
 let calls=0;
 await assert.rejects(runChallengesPreflight({...fixture(),...patch},{database:()=>{calls++;return true;}}));
 assert.equal(calls,0);
});
test("mock probes and optional health",async()=>{
 const calls=[];
 const result=await runChallengesPreflight(fixture(),{
 database:async(_,empty)=>{calls.push(empty);return true;},
 migrations:()=>true,bucket:async(_,__,___,empty)=>{calls.push(empty);return true;},
 health:()=>true
 },{health:true});
 assert.deepEqual(calls,[false,false,true,false,false,true]);
 assert.equal(result.passed.length,8);
 assert.equal(result.hostedAcceptance,false);
});
test("probe failure stops and hides provider details",async()=>{
 await assert.rejects(runChallengesPreflight(fixture(),{database:()=>{throw Error("secret provider error");}}),
 e=>e.message==="Challenges staging check failed: runtime database");
});

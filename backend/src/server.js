import { createCampusRollout } from "./modules/campus/campus-rollout.js";
import { createBillingService } from "./modules/billing/billing.service.js";
import { reconcileChallengeUploads } from "./modules/opportunities/challenge-cleanup.js";
import { createApplicationStorage } from "./modules/opportunities/opportunity.storage.js";
import {processCompetitions} from "./modules/opportunities/competition.js";
import { processHiring } from "./modules/opportunities/hiring.js";

import app from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./config/database.js";

const server = app.listen(env.PORT, () => {
  console.log("==================================");
  console.log(" BrightWay Backend API");
  console.log("==================================");
  console.log(`Environment: ${env.NODE_ENV}`);
  console.log(`Port: ${env.PORT}`);
  console.log(
    `Health: http://localhost:${env.PORT}/api/v1/health`
  );
});

/**
 * Close the HTTP server and disconnect Prisma.
 */
async function shutdown(signal) {
  clearInterval(hiringTimer);
  console.log(`${signal} received. Shutting down...`);

  server.close(async (error) => {
    try {
      await prisma.$disconnect();
    } catch (disconnectError) {
      console.error("Database shutdown error:", disconnectError);
      process.exitCode = 1;
    }

    if (error) {
      console.error("HTTP shutdown error:", error);
      process.exitCode = 1;
    }
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

const challengeStorage = createApplicationStorage();
let cleaning = false;
async function cleanup() {
  if (cleaning) return;
  cleaning = true;
  try {
    const { failed } = await reconcileChallengeUploads(prisma, challengeStorage);
    if (failed) console.error("Challenge file cleanup deferred", failed);
  } catch {
    console.error("Challenge file cleanup unavailable. Retrying next minute.");
  } finally {
    cleaning = false;
  }
}

const preview = createCampusRollout(env);
const billing = preview.enabled ? createBillingService({ prisma }) : null;
let nextBillingCheck = 0;
let running=false;
async function reminders(){
  void cleanup();
  if(running)return;
  running=true;
  if (billing && Date.now() >= nextBillingCheck) {
    try {
      const { inspected } = await billing.processNotices(preview.organizationIds);
      // Drain full batches at the next tick without delaying the other reminder jobs.
      nextBillingCheck = Date.now() + (inspected === 200 ? 0 : 3600000);
    } catch {
      console.error("Campus billing reminder sweep unavailable. Retrying next minute.");
    }
  }
  try{await processHiring(prisma);}
  catch{console.error("Recruitment reminder sweep failed. Retrying next minute.");}
  try{await processCompetitions(prisma);}
  catch{console.error("Competition reminder sweep failed. Retrying next minute.");}
  finally{running=false;}
}
const hiringTimer=setInterval(reminders,60000);
hiringTimer.unref();
void reminders();

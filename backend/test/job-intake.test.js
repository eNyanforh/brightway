import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { createOpportunityService } from "../src/modules/opportunities/opportunity.service.js";
import { createOpportunityRoutes } from "../src/modules/opportunities/opportunity.routes.js";

test("MVP exposes no hiring commands, team, interviews, offers, documents or calendar", async () => {
  const opportunities = createOpportunityService({ prisma: {} });
  for (const method of ["vacancies","recruitmentBoard","saveJobTeam","jobAction","hiringList","hiringAction","hiringFile","hiringCalendar"])
    assert.equal(opportunities[method], undefined);
  const app = express();
  app.use(createOpportunityRoutes({ opportunities, nodeEnv: "development", clientUrl: "http://localhost:5173",
    sessions: { authenticate: async () => { throw Error("Deferred routes must not be registered"); } } }));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const org = "/organization-workspace/example";
  try {
    const base = "http://127.0.0.1:" + server.address().port;
    for (const [method, path] of [
      ["GET", org + "/recruitment"], ["GET", org + "/recruitment/id"], ["PUT", org + "/recruitment/id"],
      ["POST", org + "/applications/id/recruitment"], ["GET", org + "/hiring"], ["GET", "/applications/me/id/hiring"],
      ...["", org].flatMap(prefix => [["POST", prefix + "/applications/me/id/hiring"],
        ["GET", prefix + "/applications/me/id/hiring/doc"], ["GET", prefix + "/applications/me/id/calendar/round"]]),
    ]) assert.equal((await fetch(base + path, { method })).status, 404, method + " " + path);
  } finally { server.close(); }
});

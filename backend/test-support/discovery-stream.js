import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { createSessionService } from "../src/modules/auth/session.service.js";
import { createLearningRoutes } from "../src/modules/learning/learning.routes.js";
import { createOpportunityRoutes } from "../src/modules/opportunities/opportunity.routes.js";
import { createDirectorySearchRoutes } from "../src/modules/search/directory-search.routes.js";
import { createMessagingRoutes } from "../src/modules/messaging/messaging.routes.js";

// Reuse the same real accounts, publication, admission and conversation throughout.
export async function discoveryStream({ db, now, learning, search, messaging, notifications,
  opportunities, applicant, owner, org, program, cycleId, eventId, title, conversation, block }) {
  const app = express();
  const config = { sessions: createSessionService({ prisma: db, now }),
    clientUrl: "http://localhost", nodeEnv: "test" };
  app.use("/api/v1", createLearningRoutes({ ...config, learning }),
    createOpportunityRoutes({ ...config, opportunities }),
    createDirectorySearchRoutes({ ...config, search }),
    createMessagingRoutes({ ...config, messaging, notifications, pollIntervalMs: 100 }));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    res.status(err.status || 500).json({ success: false });
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port + "/api/v1";
  const get = async (path, status = 200) => {
    const response = await fetch(base + path, { headers: { Cookie: "brightway_session=" + applicant.token },
      signal: AbortSignal.timeout(10000) });
    assert.equal(response.status, status, path);
    assert.match(response.headers.get("cache-control"), /no-store/);
    return response;
  };
  const events = "/messaging/events?conversationId=" + conversation.id;
  async function connect() {
    const response = await get(events);
    assert.match(response.headers.get("content-type"), /text\/event-stream/);
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let pending = "";
    async function until(name) {
      const marker = "event: " + name + "\n";
      while (!pending.includes(marker)) {
        const chunk = await reader.read();
        assert.equal(chunk.done, false, "Stream ended before " + name);
        pending += chunk.value;
      }
      pending = pending.slice(pending.indexOf(marker) + marker.length);
    }
    await until("sync");
    return { until, close: () => reader.cancel() };
  }
  try {
    for (const [path, matches] of [
      ["/search?kind=people&q=" + encodeURIComponent(owner.username), row => row.username === owner.username],
      ["/search?kind=organizations&q=" + encodeURIComponent(org.name), row => row.href === "/organizations/" + org.id],
      ["/opportunities?type=EVENT&q=" + encodeURIComponent(title), row => row.id === eventId],
      ["/learning/discover?kind=institutions&countryCode=GH", row => row.id === org.id],
      ["/learning/discover?kind=programs&q=" + encodeURIComponent(program.title), row => row.id === program.id],
      ["/learning/discover?kind=admissions&countryCode=GH", row => row.id === cycleId],
    ]) {
      const { data } = await (await get(path)).json();
      assert.ok(data.items.some(matches), path);
    }
    const first = await connect();
    await messaging.typing(owner.actor, conversation.id, { active: true });
    await first.until("typing:start");
    await first.close();
    const resumed = await connect();
    await messaging.typing(owner.actor, conversation.id, { active: false });
    await resumed.until("typing:stop");
    await block();
    await resumed.until("access:changed");
    await resumed.close();
    await (await get(events, 404)).text();
    await (await get("/messaging/conversations/" + conversation.id, 404)).text();
    console.log("HTTP discovery, live typing, reconnect and block revocation passed");
  } finally {
    const closed = once(server, "close");
    server.close();
    server.closeAllConnections();
    await closed;
  }
}

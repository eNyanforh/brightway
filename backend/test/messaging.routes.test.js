import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createMessagingRoutes } from "../src/modules/messaging/messaging.routes.js";
const id = "33333333-3333-4333-8333-333333333333";
const origin = "http://localhost:5173";
test("messaging HTTP rejects cross-origin writes and impersonation; live streams emit typed events and close when authority changes", async () => {
  let opened = 0, snapshots = 0, revoked = false;
  const actor = { account: { id }, sessionId: id };
  const sessions = { authenticate: async token => { if (token !== "valid") throw Object.assign(Error("Sign in"), { status: 401 }); return actor; } };
  const messaging = {
    async open(a, username) { assert.deepEqual(a, { accountId: id, sessionId: id }); opened++; return { id, username }; },
    async snapshot() { if (revoked) throw Object.assign(Error("Revoked"), { status: 401 }); snapshots++; const n = snapshots > 1 ? "b" : "a"; return { messages: n, read: n, delivered: n, presence: { active: true, typing: snapshots > 1 } }; },
  };
  const app = express(); app.use(express.json());
  app.use(createMessagingRoutes({ messaging, notifications: { list: async () => ({ items: [] }) }, sessions, clientUrl: origin, nodeEnv: "test", limiter: (_r, _s, next) => next(), pollIntervalMs: 20 }));
  app.use((e, _req, res, _next) => res.status(e.status || 500).json({ message: e.message }));
  const server = app.listen(0, "127.0.0.1"); await new Promise(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const headers = { Cookie: "brightway_session=valid", Origin: origin, "Content-Type": "application/json" };
  try {
    assert.equal((await fetch(base + "/messaging/conversations", { method: "POST", headers: { ...headers, Origin: "https://evil.invalid" }, body: JSON.stringify({ username: "alice" }) })).status, 403);
    assert.equal(opened, 0);
    assert.equal((await fetch(base + "/messaging/conversations", { method: "POST", headers, body: JSON.stringify({ username: "alice", senderAccountId: id }) })).status, 400);
    assert.equal((await fetch(base + "/messaging/conversations", { method: "POST", headers, body: JSON.stringify({ username: "alice" }) })).status, 200);
    assert.equal(opened, 1);
    assert.equal((await fetch(base + "/messaging/events")).status, 401);
    const response = await fetch(base + "/messaging/events", { headers: { Cookie: headers.Cookie }, signal: AbortSignal.timeout(4000) });
    assert.equal(response.headers.get("cache-control"), "no-store"); assert.equal(response.headers.get("x-accel-buffering"), "no");
    const reader = response.body.getReader(); let text = "";
    while (!text.includes("event: typing:start")) { const chunk = await reader.read(); assert.equal(chunk.done, false); text += new TextDecoder().decode(chunk.value); }
    for (const name of ["sync", "message:new", "message:delivered", "message:read", "conversation:read", "presence:update", "typing:start"]) assert(text.includes(`event: ${name}\n`), name);
    await reader.cancel();
    const resumed = await fetch(base + "/messaging/events", { headers: { Cookie: headers.Cookie }, signal: AbortSignal.timeout(4000) });
    assert.equal(resumed.status, 200);
    const second = resumed.body.getReader();
    assert.match(new TextDecoder().decode((await second.read()).value), /event: sync/);
    revoked = true;
    while (true) { const chunk = await second.read(); if (chunk.done) break; text += new TextDecoder().decode(chunk.value); }
    assert(text.includes("event: access:changed"));
    assert(!text.includes("senderStaffId"));
    const denied = await fetch(base + "/messaging/events", { headers: { Cookie: headers.Cookie }, signal: AbortSignal.timeout(4000) });
    assert.equal(denied.status, 401);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});

test("pending live tabs count toward the account limit and failed snapshots release their slots", async () => {
  const app = express();
  const sessions = { authenticate: async () => ({ account: { id }, sessionId: id }) };
  let calls = 0, release, ready;
  const gate = new Promise(resolve => { release = resolve; });
  const pending = new Promise(resolve => { ready = resolve; });
  const messaging = { async snapshot() {
    calls++;
    if (calls === 4) ready();
    if (calls <= 4) {
      await gate;
      throw Object.assign(Error("Revoked"), { status: 401 });
    }
    return {};
  } };
  app.use(createMessagingRoutes({ sessions, messaging, notifications: { list: async () => ({ items: [] }) },
    clientUrl: origin, nodeEnv: "test" }));
  app.use((error, req, res, next) => res.sendStatus(error.status || 500));
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const signal = AbortSignal.timeout(8000);
  const open = () => fetch("http://127.0.0.1:" + server.address().port + "/messaging/events", {
    headers: { Cookie: "brightway_session=valid" }, signal,
  });
  const attempts = Promise.allSettled(Array.from({ length: 4 }, open));
  try {
    await Promise.race([pending, new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }))]);
    assert.equal((await open()).status, 429);
    assert.equal(calls, 4);
    release();
    for (const result of await attempts) assert.equal(result.value?.status, 401);
    const reconnect = await open();
    assert.equal(reconnect.status, 200);
    await reconnect.body.cancel();
  } finally {
    release();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await attempts;
  }
});

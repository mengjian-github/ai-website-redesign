// Offline test for /api/auth/me + /api/auth/logout against a standard
// shipsite_sessions row (id, token_hash = SHA-256 hex of the shipsite_session
// cookie token, user_sub, user_email, expires_at ISO). No network, no DB.
import { strict as assert } from "node:assert";
import { api as apiRequest } from "../backend/api.mjs";

const TOKEN = "offline-test-token-0123456789abcdef";
const hex = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(TOKEN)))].map(b => b.toString(16).padStart(2, "0")).join("");
const NOW = new Date().toISOString();
const LATER = new Date(Date.now() + 86400000).toISOString();

const rows = {
  shipsite_sessions: [{ id: "sess_1", token_hash: hex, user_sub: "sub_abc", user_email: "owner@example.com", expires_at: LATER }],
  users: [{ id: "google:sub_abc", google_sub: "sub_abc", email: "owner@example.com", name: "Site Owner", picture: null }],
};

function makeDb() {
  return {
    prepare(sql) {
      const table = /FROM (shipsite_sessions|users|sessions|orders|plans)/.exec(sql)?.[1];
      const deleting = /DELETE FROM (shipsite_sessions|sessions)/.exec(sql)?.[1];
      const binds = [];
      return {
        bind(...args) { binds.push(...args); return this; },
        async first() {
          if (table === "shipsite_sessions") return rows.shipsite_sessions.find(r => r.token_hash === binds[0] && r.expires_at > binds[1]) || null;
          if (table === "users") return rows.users.find(u => u.google_sub === binds[0] || u.id === binds[0] || u.id === binds[1]) || null;
          return null;
        },
        async run() {
          if (deleting === "shipsite_sessions") rows.shipsite_sessions = rows.shipsite_sessions.filter(r => r.token_hash !== binds[0]);
          if (deleting === "sessions") rows.sessions = [];
          return { success: true };
        },
        async all() { return { results: [] }; },
      };
    },
  };
}

function req(path, cookieHeader, html = false, method = "GET") {
  return new Request(`https://site.example${path}`, { method, headers: { cookie: cookieHeader, ...(html ? { accept: "text/html" } : { "x-requested-with": "fetch" }) } });
}

const env = { DB: makeDb(), SHIPSITE_PROJECT_ID: "proj_test" };

// me() with an unexpired shipsite_sessions row
{
  const res = await apiRequest(req("/api/auth/me", `shipsite_session=${TOKEN}`), env);
  const body = await res.json();
  assert.equal(res.status, 200, `me status ${res.status}: ${JSON.stringify(body)}`);
  assert.equal(body.signedIn, true);
  assert.equal(body.user.email, "owner@example.com");
  assert.equal(body.user.name, "Site Owner");
  assert.ok(typeof body.plan === "string" && body.plan.length > 0);
  assert.equal(typeof body.subscription, "boolean");
  console.log("  PASS me() with standard session row ->", JSON.stringify({ signedIn: body.signedIn, email: body.user.email, plan: body.plan, subscription: body.subscription }));
}
// me() with an expired row -> 401 {"signedIn":false}
{
  rows.shipsite_sessions[0].expires_at = "2020-01-01T00:00:00.000Z";
  const res = await apiRequest(req("/api/auth/me", `shipsite_session=${TOKEN}`), env);
  const body = await res.json();
  assert.equal(res.status, 401);
  assert.equal(body.signedIn, false);
  console.log("  PASS me() with expired row -> 401 {\"signedIn\":false}");
}
// logout deletes the row and clears both cookies (JSON for fetch)
{
  rows.shipsite_sessions = [{ id: "sess_1", token_hash: hex, user_sub: "sub_abc", user_email: "owner@example.com", expires_at: NOW }];
  const res = await apiRequest(req("/api/auth/logout", `shipsite_session=${TOKEN}; shipsite_session_hint=1; __session=x`, false, "POST"), env);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).ok, true);
  assert.equal(rows.shipsite_sessions.length, 0, "session row not deleted");
  const setCookies = res.headers.getSetCookie().join(" | ");
  assert.match(setCookies, /shipsite_session=/);
  assert.match(setCookies, /shipsite_session_hint=/);
  assert.match(setCookies, /__session=/);
  console.log("  PASS logout (fetch) deletes row, clears shipsite_session + hint");
}
// logout as browser navigation -> 303 to /
{
  rows.shipsite_sessions = [{ id: "sess_1", token_hash: hex, user_sub: "sub_abc", user_email: "owner@example.com", expires_at: NOW }];
  const res = await apiRequest(req("/api/auth/logout", `shipsite_session=${TOKEN}`, true, "POST"), env);
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/");
  assert.equal(rows.shipsite_sessions.length, 0);
  console.log("  PASS logout (browser) -> 303 to /");
}
// me() after logout -> 401
{
  const res = await apiRequest(req("/api/auth/me", `shipsite_session=${TOKEN}`), env);
  assert.equal(res.status, 401);
  assert.equal((await res.json()).signedIn, false);
  console.log("  PASS me() after logout -> 401");
}
console.log("auth session offline harness PASSED");

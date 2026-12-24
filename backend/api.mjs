import { ensureAllowance } from "./allowance.mjs";
import { beginCheckout, beginPortal, paymentStatus, paymentWebhook } from "./billing.mjs";
import { paymentRelay } from "./relay.mjs";
import { activePlan, allowanceFor, b64, canonicalTier, cookie, cookies, currentUser, directionsFor, hash, hmac, json, page, paymentKey, randomToken, wantsHtml } from "./core.mjs";

const secureCookie = request => new URL(request.url).protocol === "https:";
const safeNext = value => typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "/";
const sessionHint = (value, age, secure) => cookie("shipsite_session_hint", value, age, secure, false);

async function googleStart(request, env) {
  const url = new URL(request.url);
  const next = safeNext(url.searchParams.get("next") || url.searchParams.get("returnTo"));
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    if (wantsHtml(request)) return Response.redirect(`${url.origin}/api/auth/google/callback?error=auth_not_configured`, 302);
    return json({ error: "auth_not_configured", message: "Google sign-in is not connected. The free editor needs no account." }, 409);
  }
  const state = randomToken(), browserState = randomToken(), verifier = randomToken(), nonce = randomToken();
  const challenge = b64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  await env.DB.prepare("INSERT INTO auth_states(state_hash,cookie_hash,verifier,nonce,next_path,expires_at) VALUES(?,?,?,?,?,?)").bind(await hash(state), await hash(browserState), verifier, nonce, next, Date.now() + 600000).run();
  const target = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  target.search = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: `${url.origin}/api/auth/google/callback`, response_type: "code", scope: "openid email profile", state, nonce, code_challenge: challenge, code_challenge_method: "S256" });
  return new Response(null, { status: 303, headers: { location: target.href, "set-cookie": cookie("__oauth", browserState, 600, secureCookie(request)) } });
}

async function googleCallback(request, env) {
  const url = new URL(request.url), error = url.searchParams.get("error");
  if (error) return page("Sign-in is not available", "Google sign-in has not been connected for this site. You can still use every free editor feature without an account.");
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return wantsHtml(request) ? page("Sign-in is not available", "Google sign-in is not connected. The free editor remains available without an account.", 409) : json({ error: "auth_not_configured" }, 409);
  const state = url.searchParams.get("state"), code = url.searchParams.get("code"), saved = cookies(request).__oauth;
  if (!state || !code || !saved) return json({ error: "invalid_state" }, 409);
  const row = await env.DB.prepare("SELECT * FROM auth_states WHERE state_hash=? AND cookie_hash=? AND expires_at>?").bind(await hash(state), await hash(saved), Date.now()).first();
  if (!row) return json({ error: "invalid_state" }, 409);
  await env.DB.prepare("DELETE FROM auth_states WHERE state_hash=?").bind(await hash(state)).run();
  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: `${url.origin}/api/auth/google/callback`, grant_type: "authorization_code", code_verifier: row.verifier }) });
    if (!tokenResponse.ok) return json({ error: "token_exchange_failed" }, 409);
    const tokens = await tokenResponse.json();
    const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { authorization: `Bearer ${tokens.access_token}` } });
    if (!profileResponse.ok) return json({ error: "profile_failed" }, 409);
    const profile = await profileResponse.json();
    if (!profile.sub || !profile.email) return json({ error: "profile_incomplete" }, 409);
    const existing = await env.DB.prepare("SELECT id FROM users WHERE google_sub=?").bind(profile.sub).first();
    const id = existing?.id || `google:${profile.sub}`;
    await env.DB.prepare("INSERT INTO users(id,google_sub,email,name,picture,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET email=excluded.email,name=excluded.name,picture=excluded.picture").bind(id, profile.sub, profile.email, profile.name || null, profile.picture || null, Date.now()).run();
    const token = randomToken(), expires = Date.now() + 30 * 86400000;
    await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,kind,expires_at) VALUES(?,?,'session',?)").bind(await hash(token), id, expires).run();
    const secure = secureCookie(request);
    return new Response(null, { status: 303, headers: { location: safeNext(row.next_path), "set-cookie": [cookie("__session", token, 2592000, secure), sessionHint("1", 2592000, secure), cookie("__oauth", "", 0, secure)] } });
  } catch { return json({ error: "oauth_failed" }, 409); }
}

// SHA-256 hex of the shipsite_session cookie token — the shipsite_sessions
// table the platform auth module writes (id, token_hash, user_sub, user_email,
// expires_at ISO) keys its rows by exactly this digest.
async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// The platform sign-in session, if any is unexpired. Reads only
// shipsite_sessions, never the site's own `sessions` table.
async function shipsiteSession(request, env) {
  const token = cookies(request).shipsite_session;
  if (!token) return null;
  const row = await env.DB.prepare("SELECT * FROM shipsite_sessions WHERE token_hash=? AND expires_at>?")
    .bind(await sha256Hex(token), new Date().toISOString()).first();
  if (!row) return null;
  // The profile's name and picture live in the site's users row (keyed by the
  // google sub or the google:<sub> id the site's own callback used to write).
  const profile = await env.DB.prepare("SELECT id,email,name,picture FROM users WHERE google_sub=? OR id=?")
    .bind(row.user_sub, `google:${row.user_sub}`).first();
  const userId = profile?.id || `google:${row.user_sub}`;
  return { id: userId, email: row.user_email || profile?.email || null, name: profile?.name || null, picture: profile?.picture || null };
}

async function me(request, env) {
  const user = (await shipsiteSession(request, env)) || await currentUser(request, env);
  if (!user) return json({ signedIn: false, user: null }, 401);
  const plan = await activePlan(env, user.id), tier = canonicalTier(plan?.tier || "free");
  return json({ signedIn: true, user: { email: user.email, name: user.name || null, picture: user.picture || null }, plan: tier, subscription: Boolean(plan), tier: plan?.tier || "free", entitlement: { enhancedExportsPerMonth: allowanceFor(tier), directionsPerReport: directionsFor(tier), paidUntil: plan?.paid_until || null } });
}

async function logout(request, env) {
  const token = cookies(request).__session;
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await hash(token)).run();
  // The platform sign-in session is revoked the same way: its row is deleted
  // from shipsite_sessions by the SHA-256 hex of the shipsite_session token.
  const shipsiteToken = cookies(request).shipsite_session;
  if (shipsiteToken) await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash=?").bind(await sha256Hex(shipsiteToken)).run();
  const secure = secureCookie(request), headers = { "set-cookie": [cookie("__session", "", 0, secure), cookie("shipsite_session", "", 0, secure), cookie("shipsite_session_hint", "", 0, secure), sessionHint("", 0, secure)] };
  if (request.headers.get("x-requested-with") === "fetch" || !wantsHtml(request)) return json({ ok: true }, 200, headers);
  return new Response(null, { status: 303, headers: { ...headers, location: "/" } });
}

function contactProblem(body) {
  if (body.website || body.attachment || body.attachments) return "Attachments are not accepted.";
  const email = String(body.email || "").trim(), message = String(body.message || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) return "Enter a valid email address.";
  if (message.length < 10 || message.length > 4000) return "Write a message between 10 and 4000 characters.";
  for (const field of ["name", "subject", "pageUrl", "clientRequestId"]) if (String(body[field] || "").length > 500) return "One of the fields is too long.";
  return "";
}
async function contact(request, env) {
  const sourceOrigin = request.headers.get("Origin");
  if (sourceOrigin) {
    try {
      if (new URL(sourceOrigin).origin !== new URL(request.url).origin) return json({ error: "cross_origin", message: "Submit the form from this site." }, 403);
    } catch { return json({ error: "cross_origin", message: "Submit the form from this site." }, 403); }
  }
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "invalid_json" }, 400);
  const problem = contactProblem(body);
  if (problem) return json({ error: "validation", message: problem }, 400);
  const ip = request.headers.get("cf-connecting-ip") || "unknown", bucket = await hash(`contact|${ip}`), now = Date.now(), windowStart = Math.floor(now / 3600000) * 3600000;
  await env.DB.prepare("INSERT INTO rate_limits(bucket_hash,window_start,hits,expires_at) VALUES(?,?,1,?) ON CONFLICT(bucket_hash,window_start) DO UPDATE SET hits=hits+1").bind(bucket, windowStart, windowStart + 3700000).run();
  const hits = await env.DB.prepare("SELECT hits FROM rate_limits WHERE bucket_hash=? AND window_start=?").bind(bucket, windowStart).first();
  if (Number(hits?.hits || 0) > 5) return json({ error: "rate_limited", message: "Too many messages. Try again later." }, 429);
  const email = String(body.email).trim(), message = String(body.message).trim(), windowKey = Math.floor(now / 300000);
  const requestKey = await hash(`${ip}|${email}|${message}|${windowKey}`), id = requestKey.slice(0, 40);
  const inserted = await env.DB.prepare("INSERT OR IGNORE INTO shipsite_contact_messages(id,request_key,created_at,ip,email,name,subject,message,page_url,metadata_json) VALUES(?,?,?,?,?,?,?,?,?,?)").bind(id, requestKey, now, ip, email, String(body.name || "").slice(0, 200), String(body.subject || "").slice(0, 200), message, String(body.pageUrl || "").slice(0, 500), JSON.stringify({ clientRequestId: String(body.clientRequestId || "").slice(0, 200) })).run();
  return json({ ok: true, stored: true, duplicate: !inserted.meta.changes, id, message: "Your message was stored. Expect a reply at the email you provided." }, 201);
}

const eventNames = new Set(["page_view", "task_start", "task_complete"]);
const pages = new Set(["/", "/pricing", "/contact", "/privacy", "/cookies", "/terms", "/refund"]);
const pageFields = new Set(["entrance", "referrer", "utm_source", "utm_medium", "utm_campaign", "utm_content"]);
async function event(request, env) {
  const skip = () => new Response(null, { status: 204 });
  const url = new URL(request.url), h = request.headers;
  if (env.SHIPSITE_ENVIRONMENT !== "production" || url.search || h.get("Origin") !== url.origin ||
      h.get("DNT") === "1" || h.get("Sec-GPC") === "1" ||
      (h.has("Sec-Fetch-Site") && h.get("Sec-Fetch-Site") !== "same-origin") ||
      /headless|playwright|puppeteer|lighthouse|shipsite|crawler|bot\b/i.test(h.get("user-agent") || "") ||
      [...h.keys()].some(k => /^x-(?:shipsite-)?(?:probe|qa|test|synthetic|preview|smoke)(?:-|$)/i.test(k)) ||
      !/^application\/json(?:;|$)/i.test(h.get("content-type") || "") ||
      Number(h.get("content-length")) > 4096) return skip();
  const raw = await request.text();
  if (raw.length > 4096) return skip();
  let body;
  try { body = JSON.parse(raw); } catch { return skip(); }
  if (!body || !eventNames.has(body.name) || typeof body.path !== "string" ||
      Object.keys(body).some(k => !["name","path","props","sid"].includes(k)) ||
      ("sid" in body && body.sid !== "")) return skip();
  const path = body.path === "/" ? "/" : body.path.replace(/\/$/, "");
  if (!pages.has(path) || body.path === "//" || (body.name !== "page_view" && path !== "/")) return skip();
  const p = body.props;
  if (!p || typeof p !== "object" || Array.isArray(p)) return skip();
  const version = p.site_version_id;
  if (typeof version !== "string" || !/^ver_[a-f0-9]{8}-[a-f0-9]{3}$/.test(version) ||
      ["ver_1714962e-ad1","ver_0b32217b-b44","ver_8e5cfbd5-97a","ver_9b467b1e-826"].includes(version)) return skip();
  for (const key of Object.keys(p)) {
    if (key === "site_version_id") continue;
    if (body.name === "page_view" && pageFields.has(key)) continue;
    if (body.name === "task_start" && key === "retry" && p.retry === true) continue;
    return skip();
  }
  const result = await env.DB.prepare("INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES(?,?,?,?,?,?)")
    .bind(crypto.randomUUID(), body.name, path, JSON.stringify({site_version_id: version}), new Date().toISOString(), null).run();
  if (result?.success !== true || result.meta?.changes !== 1) return json({error:"event_unavailable"},503);
  return json({ accepted: true });
}

// One resolution for every signed-in route: the platform session cookie the
// sign-in kit writes (`shipsite_session`, read by shipsiteSession against
// shipsite_sessions) first, then the legacy `__session` cookie that
// currentUser reads. A route that called only currentUser left the checkout
// with no user even though /api/auth/me said signed in, so a paying buyer was
// sent back to Google's sign-in (QA: site-outcome:checkout-signed-in).
export const signedInUser = (request, env) => (shipsiteSession(request, env) || currentUser(request, env));

export async function api(request, env) {
  const url = new URL(request.url), path = url.pathname, method = request.method;
  if (path === "/api/health" && method === "GET") return json({ ok: true });
  if (path === "/api/auth/config" && method === "GET") return json({ sign_in_ready: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET), googleClientId: env.GOOGLE_CLIENT_ID || null });
  if (path === "/api/auth/google/start" && method === "GET") return googleStart(request, env);
  if (path === "/api/auth/google/callback" && method === "GET") return googleCallback(request, env);
  if (path === "/api/auth/me" && method === "GET") return me(request, env);
  if (path === "/api/auth/logout" && method === "POST") return logout(request, env);
  if (path === "/api/_site/contact" && method === "POST") return contact(request, env);
  if (path === "/api/_site/events" && method === "POST") return event(request, env);
  if (path === "/api/pay/status" && method === "GET") return json(await paymentStatus(env));
  if (path === "/api/pay/plan" && method === "GET") {
    const user = await signedInUser(request, env);
    if (!user) return json({ signedIn: false, plan: "free", entitlement: { kind: "local_standard", enhancedExportsPerMonth: 0, directionsPerReport: 0 } });
    const plan = await activePlan(env, user.id), tier = canonicalTier(plan?.tier || "free");
    return json({ signedIn: true, plan: tier, tier: plan?.tier || "free", subscription: Boolean(plan), entitlement: { enhancedExportsPerMonth: allowanceFor(tier), directionsPerReport: directionsFor(tier), paidUntil: plan?.paid_until || null } });
  }
  if (path === "/api/pay/allowance" && method === "GET") return ensureAllowance(request, env);
  if (path === "/api/pay/allowance-key" && method === "GET") {
    const key = await env.DB.prepare("SELECT public_jwk FROM quota_keys WHERE active=1").first();
    if (!key) return json({ error: "no_active_key" }, 404);
    return json(JSON.parse(key.public_jwk));
  }
  if (path === "/api/pay/checkout" && method === "GET") {
    const user = await signedInUser(request, env);
    if (!user) return Response.redirect(`${url.origin}/api/auth/google/start?next=${encodeURIComponent(url.pathname + url.search)}`, 303);
    try { return await beginCheckout(request, env, user); } catch (error) { return wantsHtml(request) ? page("Checkout is not available", "Checkout could not be started right now. Your free editor and saved downloads are unaffected.", 503, "Review pricing", "/pricing/") : json({ error: error.code || "checkout_unavailable" }, 503); }
  }
  if (path === "/api/pay/portal" && method === "GET") {
    const user = await signedInUser(request, env);
    if (!user) return Response.redirect(`${url.origin}/api/auth/google/start?next=/api/pay/portal`, 303);
    try { return await beginPortal(request, env, user); } catch (error) { return wantsHtml(request) ? page("Billing portal is not available", "Billing management is unavailable for this account. Contact the site with your purchase reference.", 503) : json({ error: error.code || "portal_unavailable" }, 503); }
  }
  if (path === "/api/pay/return" && method === "GET") return page("Checkout return", "A return to this page does not grant a paid plan. Access is enabled only after the payment provider's signed confirmation is processed. Your free editor and saved downloads remain available.");
  if (path === "/api/pay/webhook" && method === "POST") return paymentWebhook(request, env);
  if (path === "/api/pay/relay" && method === "POST") return paymentRelay(request, env);
  return json({ error: "not_found" }, 404);
}

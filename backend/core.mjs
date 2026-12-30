const enc = new TextEncoder();
export const json = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers } });
export const wantsHtml = request => (request.headers.get("accept") || "").includes("text/html");
const escape = value => String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const page = (title, body, status = 200, action = "Return to the free editor", href = "/") => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${escape(title)} — AI Website Redesign</title><style>body{font:17px/1.65 system-ui,sans-serif;max-width:680px;margin:8vh auto;padding:24px;color:#11263a;background:#f4f8fa}main{background:#fff;padding:36px;border-radius:18px}a{display:inline-block;background:#087ca7;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none}</style></head><body><main><h1>${escape(title)}</h1><p>${escape(body)}</p><a href="${escape(href)}">${escape(action)}</a></main></body></html>`, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } });
export const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
export async function hmac(value, secret) { const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return b64(await crypto.subtle.sign("HMAC", key, enc.encode(value))); }
export async function hash(value) { return b64(await crypto.subtle.digest("SHA-256", enc.encode(String(value)))); }
export const randomToken = () => b64(crypto.getRandomValues(new Uint8Array(32)));
export function cookies(request) { const result = {}; for (const part of (request.headers.get("cookie") || "").split(";")) { const at = part.indexOf("="); if (at < 0) continue; try { result[part.slice(0, at).trim()] = decodeURIComponent(part.slice(at + 1).trim()); } catch { /* Ignore malformed cookies. */ } } return result; }
export function cookie(name, value, maxAge, secure = true, httpOnly = true) { return `${name}=${encodeURIComponent(value)}; Path=/; ${httpOnly ? "HttpOnly; " : ""}SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`; }
export async function currentUser(request, env, kind = "session") {
  const token = cookies(request)[kind === "buyer" ? "__buyer" : "__session"];
  if (!token || !env.DB) return null;
  const tokenHash = await hash(token);
  return env.DB.prepare("SELECT u.id,u.email,u.customer_id,s.kind,s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.kind=? AND s.expires_at>?").bind(tokenHash, kind, Date.now()).first();
}
export async function activePlan(env, userId) {
  if (!userId) return null;
  return env.DB.prepare("SELECT * FROM plans WHERE user_id=? AND refunded_at IS NULL AND paid_until>? AND status IN ('active','trialing','past_due')").bind(userId, Date.now()).first();
}
export const canonicalTier = tier => String(tier || "").replace(/-year$/, "");
// One-time packs are sold in payment mode; recurring plans in subscription mode.
// Shared by checkout, the relay validator and the offline test harness so every
// path maps a tier to its Stripe mode identically. No one-time pack is on sale
// in this contract yet, so the set is empty and every tier is recurring.
const oneTimeTiers = new Set([]);
export const checkoutModeFor = tier => (oneTimeTiers.has(tier) ? "payment" : "subscription");
export const allowanceFor = tier => canonicalTier(tier) === "studio" ? 80 : canonicalTier(tier) === "pro" ? 20 : 0;
export const directionsFor = tier => canonicalTier(tier) === "studio" ? 3 : canonicalTier(tier) === "pro" ? 1 : 0;
// Production always charges with the live key. Everywhere else the test key
// wins; a non-production environment may only fall back to the other variable
// when it clearly holds a Stripe test key (sk_test_/rk_test_), never a live one.
const isTestKey = key => typeof key === "string" && (key.startsWith("sk_test_") || key.startsWith("rk_test_"));
export function paymentKey(env) {
  if (env.SHIPSITE_ENVIRONMENT === "production") return env.PAYMENT_SECRET_KEY;
  return env.PAYMENT_TEST_SECRET_KEY || (isTestKey(env.PAYMENT_SECRET_KEY) ? env.PAYMENT_SECRET_KEY : "");
}
export function priceCatalog(env) { return env.SHIPSITE_ENVIRONMENT === "production" ? "live" : "test"; }
export async function stripe(env, path, options = {}) {
  const key = paymentKey(env);
  if (!key) throw Object.assign(new Error("Payment credentials are not configured."), { code: "payment_not_configured" });
  const headers = { authorization: `Bearer ${key}`, ...(options.headers || {}) };
  if (options.body) headers["content-type"] = "application/x-www-form-urlencoded";
  const response = await fetch(`https://api.stripe.com/v1/${path}`, { method: options.method || "GET", headers, body: options.body });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data?.error?.message || "Stripe request failed."), { code: data?.error?.code || "stripe_error", status: response.status });
  return data;
}
export const form = values => { const body = new URLSearchParams(); for (const [key, value] of Object.entries(values)) if (value !== undefined && value !== null && value !== "") body.set(key, String(value)); return body; };

// SHA-256 hex of the shipsite_session cookie token — the shipsite_sessions
// table the platform auth module writes (id, token_hash, user_sub, user_email,
// expires_at ISO) keys its rows by exactly this digest.
export async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// The platform sign-in session, if any is unexpired. Reads only
// shipsite_sessions, never the site's own `sessions` table. Lives here so both
// api.mjs (pay routes, me, logout) and allowance.mjs can read it without a
// circular import between them.
export async function shipsiteSession(request, env) {
  const token = cookies(request).shipsite_session;
  if (!token) return null;
  const row = await env.DB.prepare("SELECT * FROM shipsite_sessions WHERE token_hash=? AND expires_at>?")
    .bind(await sha256Hex(token), new Date().toISOString()).first();
  if (!row) return null;
  const sub = row.user_sub;
  if (typeof sub !== "string" || !sub.trim()) return null;
  // Only the signed-in subject can recover the matching local profile.
  const profile = await env.DB.prepare("SELECT id,email,name,picture,customer_id FROM users WHERE google_sub=?")
    .bind(sub).first();
  if (!profile && await env.DB.prepare("SELECT 1 AS found FROM users WHERE id=?").bind('google:' + sub).first()) return null;
  return { id: profile?.id || 'google:' + sub, subject: sub, email: row.user_email || profile?.email || null,
    customer_id: profile?.customer_id || null, name: profile?.name || null, picture: profile?.picture || null };
}

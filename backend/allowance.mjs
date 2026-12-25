import { activePlan, allowanceFor, b64, canonicalTier, currentUser, directionsFor, json, randomToken, shipsiteSession } from "./core.mjs";

export async function makeToken(env, userId, browser, periodStart, expiresAt, amount, kid, privateJwk) {
  const key = await crypto.subtle.importKey("jwk", JSON.parse(privateJwk), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const payload = { sub: userId, browser_hash: browser, period_start: periodStart, exp: Math.floor(expiresAt / 1000), amount, kid };
  const encoded = b64(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(encoded));
  return `${encoded}.${b64(signature)}`;
}

async function signingKey(env) {
  let key = await env.DB.prepare("SELECT * FROM quota_keys WHERE active=1").first();
  if (key) return key;
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const privateJwk = JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey));
  const publicJwk = JSON.stringify(await crypto.subtle.exportKey("jwk", pair.publicKey));
  const kid = randomToken().slice(0, 24), now = Date.now();
  await env.DB.prepare("INSERT INTO quota_keys(kid,private_jwk,public_jwk,active,created_at) VALUES(?,?,?,1,?)").bind(kid, privateJwk, publicJwk, now).run();
  key = await env.DB.prepare("SELECT * FROM quota_keys WHERE kid=?").bind(kid).first();
  return key;
}

export async function ensureAllowance(request, env) {
  const user = (await shipsiteSession(request, env)) || await currentUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);
  const plan = await activePlan(env, user.id);
  const tier = canonicalTier(plan?.tier || "free");
  const url = new URL(request.url), browser = url.searchParams.get("browser") || "";
  if (!/^[A-Za-z0-9_-]{16,200}$/.test(browser)) return json({ error: "invalid_browser" }, 400);
  if (!plan) return json({ tier: "free", directions: 0, amount: 0, remaining: 0, token: null, publicKey: null });
  const now = new Date(), period = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const periodStart = period.getTime();
  const expiresAt = Math.min(next.getTime(), Number(plan.paid_until));
  const existing = await env.DB.prepare("SELECT * FROM quota_batches WHERE user_id=? AND period_start=? AND browser_hash=?").bind(user.id, periodStart, browser).first();
  let batch = existing;
  if (!batch) {
    const assigned = await env.DB.prepare("SELECT COALESCE(SUM(amount),0) AS total FROM quota_batches WHERE user_id=? AND period_start=?").bind(user.id, periodStart).first();
    const remaining = Math.max(0, allowanceFor(tier) - Number(assigned?.total || 0));
    if (remaining < 1) return json({ error: "allowance_exhausted", tier, directions: directionsFor(tier), amount: 0, remaining: 0 }, 409);
    const id = randomToken().slice(0, 32), key = await signingKey(env), issuedAt = Date.now();
    await env.DB.prepare("INSERT OR IGNORE INTO quota_batches(id,user_id,period_start,expires_at,browser_hash,tier,amount,directions,kid,issued_at) VALUES(?,?,?,?,?,?,?,?,?,?)").bind(id, user.id, periodStart, expiresAt, browser, tier, remaining, directionsFor(tier), key.kid, issuedAt).run();
    batch = await env.DB.prepare("SELECT * FROM quota_batches WHERE user_id=? AND period_start=? AND browser_hash=?").bind(user.id, periodStart, browser).first();
  }
  if (!batch) return json({ error: "allowance_unavailable" }, 409);
  const key = await env.DB.prepare("SELECT * FROM quota_keys WHERE kid=?").bind(batch.kid).first();
  if (!key?.private_jwk) return json({ error: "signing_key_unavailable" }, 503);
  const token = await makeToken(env, user.id, browser, periodStart, Number(batch.expires_at), Number(batch.amount), batch.kid, key.private_jwk);
  return json({ tier: batch.tier, directions: batch.directions, amount: batch.amount, remaining: batch.amount, periodStart, expiresAt: batch.expires_at, token, publicKey: JSON.parse(key.public_jwk) });
}

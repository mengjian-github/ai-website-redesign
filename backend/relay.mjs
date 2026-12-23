// Dynamic imports keep this module free of the JSON-with-type assertions that
// plain Node cannot read, so the offline harness can load the pure helpers.

const { json } = await import("./core.mjs");

// Relay path: an operator-side relay forwards this project's payment events to
// POST /api/pay/relay. Every request carries a fresh Stripe-Signature over the
// raw body, verified with OWNER_RELAY_SECRET before anything else happens. The
// route fails closed when the secret is absent. Probes (shipsite.relay.probe)
// are identity checks only and never touch business data; real events run the
// same fulfill-once pipeline as the direct webhook path.

const RELAY_PROJECT = "prj_deb0e1d8-85b";
const RELAY_HOST = "aiwebsiteredesign.net";
const PROBE_TYPE = "shipsite.relay.probe";
const TOLERANCE_SECONDS = 300;
const LIVE_TIERS = new Set(["pro", "pro-year", "studio", "studio-year"]);
const ONE_TIME_TIERS = new Set([]); // no one-time pack is on sale in this contract

const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, "0")).join("");

function signatureParts(header) {
  const parts = String(header || "").split(",").map(item => item.split("="));
  return {
    timestamp: parts.find(([key]) => key === "t")?.[1] || "",
    signatures: parts.filter(([key]) => key === "v1").map(([, value]) => value)
  };
}

// Fresh timestamp + HMAC-SHA256 over `${timestamp}.${rawBody}`, constant-time.
export async function verifyRelaySignature(rawBody, header, secret) {
  if (!secret) return false; // fail closed without the secret
  const { timestamp, signatures } = signatureParts(header);
  if (!timestamp || !signatures.length) return false;
  const stamp = Number(timestamp);
  if (!Number.isInteger(stamp) || Math.abs(Date.now() / 1000 - stamp) > TOLERANCE_SECONDS) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${rawBody}`)));
  return signatures.some(signature => signature.length === expected.length && [...signature].reduce((diff, char, index) => diff | (char.charCodeAt(0) ^ expected.charCodeAt(index)), 0) === 0);
}

async function fulfillProcessEvent(env, event) {
  // Imported lazily so this module stays importable by the offline harness
  // without pulling the whole billing pipeline in.
  const { processEvent } = await import("./billing.mjs");
  await processEvent(env, event);
}

// Match a durable order for a direct or relayed event.
// Returns {ok:true, order} or {ok:false, reason}.
export async function matchDurableOrder(env, { orderId, checkoutId, subscriptionId, customerId, amountCents, currency, tier }) {
  if (!orderId && !checkoutId && !subscriptionId && !customerId) return { ok: false, reason: "missing_order_reference" };
  const cols = ["id AS id", "user_id AS user_id", "tier AS tier", "amount_cents AS amount_cents", "currency AS currency", "status AS status", "checkout_id AS checkout_id", "subscription_id AS subscription_id"];
  let order = null;
  if (orderId) order = await env.DB.prepare(`SELECT ${cols.join(",")} FROM orders WHERE id=?`).bind(orderId).first();
  if (!order && checkoutId) order = await env.DB.prepare(`SELECT ${cols.join(",")} FROM orders WHERE checkout_id=?`).bind(checkoutId).first();
  if (!order && subscriptionId) order = await env.DB.prepare(`SELECT ${cols.join(",")} FROM orders WHERE subscription_id=? ORDER BY created_at DESC`).bind(subscriptionId).first();
  if (!order) return { ok: false, reason: "order_not_found" };
  if (customerId) {
    const user = await env.DB.prepare("SELECT id FROM users WHERE id=? AND customer_id=?").bind(order.user_id, customerId).first();
    if (!user) return { ok: false, reason: "purchaser_mismatch" };
  }
  if (tier && order.tier !== tier) return { ok: false, reason: "plan_mismatch" };
  if (currency && String(order.currency).toLowerCase() !== String(currency).toLowerCase()) return { ok: false, reason: "currency_mismatch" };
  if (amountCents != null && Number(order.amount_cents) !== Number(amountCents)) return { ok: false, reason: "amount_mismatch" };
  if (order.status === "refunded") return { ok: false, reason: "order_refunded" };
  return { ok: true, order };
}

function metadataValue(meta, ...keys) {
  for (const key of keys) {
    const value = meta?.[key];
    if (typeof value === "string" && value) return value;
  }
  return "";
}

function eventAmount(object) {
  if (object.amount_total != null) return Number(object.amount_total);
  if (object.amount_paid != null) return Number(object.amount_paid);
  if (object.amount != null) return Number(object.amount);
  return null;
}

// Validate a real relayed event. Returns {ok:true} or {ok:false, status, error}.
// Probes are handled before this and never reach it.
export async function validateRelayEvent(env, event) {
  if (!event?.id || !event?.type) return { ok: false, status: 400, error: "invalid_event" };
  const object = event.data?.object || {};
  const meta = object.metadata || {};
  const mode = event.livemode === true;
  if (!mode) return { ok: false, status: 400, error: "live_mode_required" };

  const projectId = metadataValue(meta, "shipsite_project_id");
  const eventProject = event.project || "";
  if (projectId !== RELAY_PROJECT || (eventProject && eventProject !== RELAY_PROJECT)) {
    return { ok: false, status: 403, error: "project_mismatch" };
  }

  const type = event.type;
  const isProbe = type === PROBE_TYPE;
  if (isProbe) return { ok: false, status: 400, error: "probe_not_allowed" }; // probes answered earlier

  // Resolve the durable order this event must match.
  const tier = metadataValue(meta, "tier", "shipsite_tier_id");
  const amount = eventAmount(object);
  const currency = object.currency || "";
  const subscriptionId = object.subscription || (type.startsWith("customer.subscription.") ? object.id : "") || "";
  const checkoutId = type === "checkout.session.completed" ? object.id : "";
  const orderId = metadataValue(meta, "order_id");
  const customerId = typeof object.customer === "string" ? object.customer : "";

  const lookup = await matchDurableOrder(env, { orderId, checkoutId, subscriptionId, customerId, amountCents: amount, currency, tier: tier || undefined });
  if (!lookup.ok) {
    const status = ["project_mismatch"].includes(lookup.reason) ? 403 : 400;
    return { ok: false, status, error: lookup.reason };
  }
  const order = lookup.order;
  if (tier && !LIVE_TIERS.has(tier)) return { ok: false, status: 400, error: "unknown_plan" };

  // Renewals, refunds and cancellation all flow through the shared pipeline;
  // dedupe by event id makes fulfillment happen once across paths.
  if (type === "invoice.paid" && !object.subscription) return { ok: false, status: 400, error: "missing_subscription" };
  if (type === "charge.refunded" && !object.customer && !orderId) return { ok: false, status: 400, error: "missing_refund_reference" };
  if (type === "customer.subscription.deleted" && !subscriptionId) return { ok: false, status: 400, error: "missing_subscription" };

  return { ok: true, order, tier: order.tier };
}

export async function paymentRelay(request, env) {
  const secret = env.OWNER_RELAY_SECRET;
  const rawBody = await request.text(); // raw body for signature verification
  if (!secret) return json({ error: "relay_not_configured" }, 503); // fail closed
  const header = request.headers.get("stripe-signature") || "";
  if (!(await verifyRelaySignature(rawBody, header, secret))) return json({ error: "invalid_signature" }, 400);

  let event;
  try { event = JSON.parse(rawBody); } catch { return json({ error: "invalid_json" }, 400); }
  if (!event || typeof event !== "object" || !event.type) return json({ error: "invalid_event" }, 400);

  // Probe: identity check only. It carries no transaction id and no data, so it
  // is handled here, before transaction validation, and compared against the
  // configured project and hostname — never against values inferred from the
  // request (scheme, Host header, or the probe's own fields). Accept only for
  // this project and host: 204 with X-Shipsite-Relay-Host, never read or write
  // business data; either mismatch is a 403.
  if (event.type === PROBE_TYPE) {
    const project = typeof event.project === "string" ? event.project : "";
    const host = typeof event.host === "string" ? event.host : "";
    if (project !== RELAY_PROJECT || host !== RELAY_HOST) return json({ error: "probe_rejected" }, 403);
    return new Response(null, { status: 204, headers: { "X-Shipsite-Relay-Host": RELAY_HOST } });
  }

  // Real events require an id: they are acknowledged without side effects
  // rather than recorded, so a replayed idless event can never fulfill.
  if (!event.id) return json({ error: "invalid_event" }, 400);

  // Real event: same idempotent fulfill-once pipeline as the direct webhook.
  const duplicate = await env.DB.prepare("SELECT event_id FROM payment_events WHERE event_id=?").bind(event.id).first();
  if (duplicate) return json({ received: true, duplicate: true });
  const check = await validateRelayEvent(env, event);
  if (!check.ok) {
    // Unrelated or mismatched notifications are acknowledged without side effects.
    return json({ received: true, accepted: false, reason: check.error }, check.status);
  }
  await env.DB.prepare("INSERT INTO payment_events(event_id,event_at,processed_at) VALUES(?,?,?)").bind(event.id, Number(event.created || 0) * 1000, Date.now()).run();
  try {
    await fulfillProcessEvent(env, event);
  } catch (error) {
    await env.DB.prepare("DELETE FROM payment_events WHERE event_id=?").bind(event.id).run();
    console.error("relay_processing_failed", event.type, error.message);
    return json({ error: "processing_failed" }, 500);
  }
  return json({ received: true, accepted: true });
}

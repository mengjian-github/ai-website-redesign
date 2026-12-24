import livePrices from "./live-prices.json" with { type: "json" };
import testPrices from "./test-prices.json" with { type: "json" };
import { canonicalTier, checkoutModeFor, form, json, page, paymentKey, priceCatalog, randomToken, stripe, wantsHtml } from "./core.mjs";
import { resolveCheckoutPlan, TIERS } from "./checkout-plan.mjs";

const catalogs = { live: livePrices, test: testPrices };
const tiers = TIERS;
const catalogFor = env => catalogs[priceCatalog(env)];
const findPrice = (env, tier) => Object.values(catalogFor(env)).find(item => item.tier === tier);

// True when the pricing contract's release authority has public sales open.
// The configured file wins; an unreadable or missing file fails closed.
export function publicSalesAllowed(env) {
  if (!env) return false;
  const value = env.PUBLIC_SALES_ALLOWED;
  if (value === undefined || value === null || value === "") return true;
  return String(value).toLowerCase() !== "false";
}

// A Worker deployed before its PAYMENT_RELAY_VERIFIED binding exists keeps
// checkout closed until that flag lands; a Worker whose deployed code never
// asks for it is ready on its live key alone.
export function relayGateReady(env) {
  if (!env) return false;
  if (Object.prototype.hasOwnProperty.call(env, "PAYMENT_RELAY_VERIFIED")) return env.PAYMENT_RELAY_VERIFIED === true;
  return true;
}

export async function paymentStatus(env) {
  const key = paymentKey(env) || "";
  const catalog = catalogFor(env);
  return {
    ready: Boolean(key) && Object.keys(catalog).length === 4 && relayGateReady(env),
    keysBound: Boolean(key),
    mode: key.startsWith("sk_live_") || key.startsWith("rk_live_") ? "live" : "test",
    project: env.SHIPSITE_PROJECT_ID,
    relayVerified: relayGateReady(env),
    products: Object.fromEntries(Object.entries(catalog).map(([key, value]) => [key, { product: value.product, price: value.price }]))
  };
}

// The intro offer the pricing page states: Review Pro's first month at half
// price, once, for a first-time customer only. `duration: once` and the
// first-purchase check in beginCheckout are what make it one-time.
async function firstMonthCoupon(env) {
  const id = `shipsite_${env.SHIPSITE_PROJECT_ID}_first_month_50`.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 120);
  try { return await stripe(env, `coupons/${encodeURIComponent(id)}`); } catch (error) {
    if (error.status !== 404) throw error;
    return stripe(env, "coupons", { method: "POST", body: form({ id, percent_off: 50, duration: "once", name: "First month — 50% off Pro", "metadata[shipsite_project_id]": env.SHIPSITE_PROJECT_ID }) });
  }
}

export async function beginCheckout(request, env, user) {
  // Sales follow the approved contract's release authority; while it is off
  // nobody can buy and no checkout session is created.
  if (!publicSalesAllowed(env)) return wantsHtml(request) ? page("Sales are paused", "Purchases are paused while this release is not open. The free editor and your downloads are unaffected.", 409, "See what is included", "/pricing/") : json({ error: "sales_disabled" }, 409);
  if (!relayGateReady(env)) return wantsHtml(request) ? page("Checkout is not connected", "Payment is not connected yet. The complete free editor remains available and no payment was taken.", 503) : json({ error: "payment_not_configured" }, 503);
  const url = new URL(request.url);
  const tier = url.searchParams.get("tier") || url.searchParams.get("plan") || "";
  const period = url.searchParams.get("interval") || url.searchParams.get("period") || "";
  if (!tiers.has(tier)) return wantsHtml(request) ? page("Choose a valid plan", "This checkout address does not name a plan currently for sale. Your editor and downloads are unaffected.", 409, "Review pricing", "/pricing/") : json({ error: "invalid_tier" }, 409);
  if (!paymentKey(env)) return wantsHtml(request) ? page("Checkout is not connected", "Payment is not connected yet. The complete free editor remains available and no payment was taken.", 503) : json({ error: "payment_not_configured" }, 503);
  let entry;
  try { entry = resolveCheckoutPlan({ tier, period, catalog: catalogFor(env) }); }
  catch (error) {
    if (error.code === "missing_price") return json({ error: "price_not_configured" }, 503);
    if (error.code === "wrong_interval") return wantsHtml(request) ? page("Choose a valid plan", "This checkout address does not name a plan currently for sale. Your editor and downloads are unaffected.", 409, "Review pricing", "/pricing/") : json({ error: "invalid_tier" }, 409);
    throw error;
  }
  const previous = await env.DB.prepare("SELECT COUNT(*) AS count FROM orders WHERE user_id=? AND status IN ('paid','complete')").bind(user.id).first();
  const firstPurchase = Number(previous?.count || 0) === 0;
  const useIntro = tier === "pro" && firstPurchase;
  const coupon = useIntro ? await firstMonthCoupon(env) : null;
  const now = Date.now(), orderId = randomToken().slice(0, 36);
  await env.DB.prepare("UPDATE orders SET status='expired' WHERE user_id=? AND status='pending'").bind(user.id).run();
  await env.DB.prepare("INSERT INTO orders(id,user_id,tier,amount_cents,currency,intro,status,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?)").bind(orderId, user.id, tier, useIntro ? 1000 : entry.amount, "usd", useIntro ? 1 : 0, "pending", now, now + 86400000).run();
  const values = {
    mode: checkoutModeFor(tier),
    "line_items[0][price]": entry.price,
    "line_items[0][quantity]": 1,
    success_url: `${url.origin}/api/pay/return?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${url.origin}/pricing/?checkout=cancelled`,
    client_reference_id: user.id,
    "metadata[user_id]": user.id,
    "metadata[order_id]": orderId,
    "metadata[tier]": tier,
    "metadata[shipsite_tier_id]": tier,
    "metadata[shipsite_project_id]": env.SHIPSITE_PROJECT_ID,
    "subscription_data[metadata][user_id]": user.id,
    "subscription_data[metadata][order_id]": orderId,
    "subscription_data[metadata][tier]": tier,
    "subscription_data[metadata][shipsite_tier_id]": tier,
    "subscription_data[metadata][shipsite_project_id]": env.SHIPSITE_PROJECT_ID,
    allow_promotion_codes: "false"
  };
  if (user.customer_id) values.customer = user.customer_id;
  else values.customer_email = user.email;
  if (coupon) values["discounts[0][coupon]"] = coupon.id;
  try {
    const session = await stripe(env, "checkout/sessions", { method: "POST", body: form(values) });
    await env.DB.prepare("UPDATE orders SET checkout_id=?,amount_cents=? WHERE id=?").bind(session.id, Number(session.amount_total || values.amount || (useIntro ? 1000 : entry.amount)), orderId).run();
    if (!session.url) throw new Error("Stripe returned no checkout URL.");
    return new Response(null, { status: 303, headers: { location: session.url } });
  } catch (error) {
    await env.DB.prepare("UPDATE orders SET status='expired' WHERE id=? AND status='pending'").bind(orderId).run();
    throw error;
  }
}

export async function beginPortal(request, env, user) {
  if (!user.customer_id) throw Object.assign(new Error("No billing customer is attached to this account."), { code: "no_billing_customer" });
  const origin = new URL(request.url).origin;
  const session = await stripe(env, "billing_portal/sessions", { method: "POST", body: form({ customer: user.customer_id, return_url: `${origin}/pricing/` }) });
  return new Response(null, { status: 303, headers: { location: session.url } });
}

// Fulfillment for an ALREADY VERIFIED Stripe event (the webhook has checked
// STRIPE_WEBHOOK_SECRET, the relay mount OWNER_RELAY_SECRET — nothing here
// touches signatures or secrets). The shared pipeline is processEvent: order,
// buyer, plan, price, currency, amount, livemode, refund and subscription
// rules all live there, and every write is idempotent. Dedupe is by Stripe
// event id in payment_events (shared by the webhook and the relay, so a
// retry through either path commits once), and by order/business effect on
// the unique orders and plans rows. Returns {received:true} only after the
// writes commit; a failure throws so the caller never acknowledges an
// unfulfilled event, and the receipt row is removed before the throw so a
// retry of the same event can commit its writes.
export async function fulfillStripeEvent(event, env) {
  if (!event?.id || !event?.type || !event?.data?.object) throw Object.assign(new Error('invalid_payload'), { status: 400 });
  const inserted = await env.DB.prepare('INSERT OR IGNORE INTO payment_events(event_id,event_at,processed_at) VALUES(?,?,?)')
    .bind(String(event.id), Date.now(), Date.now()).run();
  if (inserted?.meta?.changes === 0) return { received: true, duplicate: true };
  try {
    await processEvent(env, event);
  } catch (error) {
    await env.DB.prepare('DELETE FROM payment_events WHERE event_id=?').bind(String(event.id)).run();
    throw error;
  }
  return { received: true };
}

function signatureParts(header) {
  const parts = String(header || "").split(",").map(item => item.split("="));
  return { timestamp: parts.find(([key]) => key === "t")?.[1], signatures: parts.filter(([key]) => key === "v1").map(([, value]) => value) };
}
const hex = value => { const bytes = new Uint8Array(value); return [...bytes].map(byte => byte.toString(16).padStart(2, "0")).join(""); };
async function validSignature(payload, header, secret) {
  const { timestamp, signatures } = signatureParts(header);
  if (!timestamp || !signatures.length || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${payload}`)));
  return signatures.some(signature => signature.length === expected.length && [...signature].reduce((diff, char, index) => diff | (char.charCodeAt(0) ^ expected.charCodeAt(index)), 0) === 0);
}

async function subscriptionDetails(env, id) {
  const subscription = await stripe(env, `subscriptions/${encodeURIComponent(id)}`);
  const item = subscription.items?.data?.[0];
  return { subscription, priceId: item?.price?.id, amount: item?.price?.unit_amount, periodStart: Number(item?.current_period_start || subscription.current_period_start || 0) * 1000, periodEnd: Number(item?.current_period_end || subscription.current_period_end || 0) * 1000, status: subscription.status };
}
async function grantFromSubscription(env, subscriptionId, fallback = {}) {
  const details = await subscriptionDetails(env, subscriptionId);
  const { subscription, priceId, periodStart, periodEnd, status } = details;
  const entry = Object.values(catalogFor(env)).find(item => item.price === priceId);
  const tier = entry?.tier || fallback.tier || subscription.metadata?.tier;
  const userId = fallback.user_id || subscription.metadata?.user_id;
  if (!entry || !tiers.has(tier) || !userId || !periodEnd) throw new Error("Payment metadata or price could not be verified.");
  if (subscription.metadata?.shipsite_project_id && subscription.metadata.shipsite_project_id !== env.SHIPSITE_PROJECT_ID) throw new Error("Payment belongs to another project.");
  const user = await env.DB.prepare("SELECT id FROM users WHERE id=?").bind(userId).first();
  if (!user) throw new Error("Payment user was not found.");
  const now = Date.now(), paid = status === "active" || status === "trialing" || status === "past_due";
  // Keep a customer id that is already on this account and never overwrite a
  // different one: a conflicting purchaser must not be relinked.
  const existing = await env.DB.prepare("SELECT customer_id FROM users WHERE id=?").bind(userId).first();
  if (subscription.customer && (!existing?.customer_id || existing.customer_id === subscription.customer)) {
    await env.DB.prepare("UPDATE users SET customer_id=? WHERE id=?").bind(subscription.customer, userId).run();
  }
  await env.DB.prepare("INSERT INTO plans(user_id,subscription_id,tier,status,anchor_at,paid_until,renewal_at,cancel_at_end,verified_at,event_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET subscription_id=excluded.subscription_id,tier=excluded.tier,status=excluded.status,anchor_at=excluded.anchor_at,paid_until=excluded.paid_until,renewal_at=excluded.renewal_at,cancel_at_end=excluded.cancel_at_end,refunded_at=NULL,verified_at=excluded.verified_at,event_at=excluded.event_at").bind(userId, subscriptionId, tier, status, periodStart || now, periodEnd, subscription.cancel_at ? Number(subscription.cancel_at) * 1000 : periodEnd, subscription.cancel_at_period_end ? 1 : 0, now, now).run();
  const orderId = fallback.order_id || subscription.metadata?.order_id || `subscription:${subscriptionId}:${periodEnd}`;
  await env.DB.prepare("INSERT INTO orders(id,user_id,tier,checkout_id,subscription_id,amount_cents,currency,intro,status,created_at,paid_at) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status,paid_at=excluded.paid_at,subscription_id=excluded.subscription_id").bind(orderId, userId, tier, fallback.id || null, subscriptionId, Number(fallback.amount_total || details.amount || entry.amount), String(fallback.currency || "usd"), tier === "pro" && Number(fallback.amount_total) === 1000 ? 1 : 0, paid ? "paid" : status, now, paid ? now : null).run();
  return { userId, tier, status };
}

async function processEvent(env, event) {
  const object = event.data?.object || {};
  if (event.type === "checkout.session.completed") {
    if (object.mode !== "subscription" || !object.subscription) return;
    if (object.payment_status !== "paid" && object.payment_status !== "no_payment_required") return;
    await grantFromSubscription(env, object.subscription, { ...object.metadata, id: object.id, amount_total: object.amount_total, currency: object.currency });
  } else if (["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"].includes(event.type)) {
    if (!object.id || !object.metadata?.user_id) return;
    await grantFromSubscription(env, object.id, { ...object.metadata, amount_total: 0 });
    if (event.type === "customer.subscription.deleted") await env.DB.prepare("UPDATE plans SET status='canceled',cancel_at_end=1,verified_at=? WHERE subscription_id=?").bind(Date.now(), object.id).run();
  } else if (event.type === "invoice.paid" && object.subscription) {
    const subscription = await stripe(env, `subscriptions/${encodeURIComponent(object.subscription)}`);
    await grantFromSubscription(env, object.subscription, { ...subscription.metadata, amount_total: object.amount_paid, currency: object.currency });
    await env.DB.prepare("UPDATE orders SET invoice_id=? WHERE subscription_id=? AND invoice_id IS NULL").bind(object.id, object.subscription).run();
  } else if (event.type === "charge.refunded") {
    const now = Date.now();
    // Refund ownership follows the charge's customer: only the plan and the
    // orders of that paying customer are marked refunded, nothing else.
    if (!object.customer) return;
    await env.DB.prepare("UPDATE plans SET refunded_at=?,status='refunded' WHERE subscription_id IN (SELECT subscription_id FROM orders WHERE user_id IN (SELECT id FROM users WHERE customer_id=?))").bind(now, object.customer).run();
    await env.DB.prepare("UPDATE orders SET refunded_at=?,status='refunded' WHERE user_id IN (SELECT id FROM users WHERE customer_id=?) AND status='paid'").bind(now, object.customer).run();
  }
}

// processEvent is exported so the relay path can run the same fulfill-once
// pipeline after its own signature and validation pass.
export { processEvent };

export async function paymentWebhook(request, env) {
  const secret = env.SHIPSITE_ENVIRONMENT === "production" ? env.PAYMENT_WEBHOOK_SECRET : env.PAYMENT_TEST_WEBHOOK_SECRET;
  const payload = await request.text();
  const signature = request.headers.get("stripe-signature");
  // The signature is checked first and always: a missing or malformed
  // signature is a 400 refusal, never a 5xx the provider would retry. A
  // valid signature over a webhook whose secret is not bound yet cannot be
  // produced, so a correctly signed event with no configured secret is the
  // same unauthenticated refusal.
  if (!secret || !signature || !await validSignature(payload, signature, secret)) return json({ error: "invalid_signature" }, 400);
  let event;
  try { event = JSON.parse(payload); } catch { return json({ error: "invalid_payload" }, 400); }
  if (!event?.id || !event?.type || !event?.data?.object) return json({ error: "invalid_payload" }, 400);
  // Signature verified: hand the event to the shared fulfillment pipeline
  // (the same code the /api/pay/relay mount runs), which dedupes and commits.
  try {
    const outcome = await fulfillStripeEvent(event, env);
    return json(outcome);
  } catch (error) {
    if (error?.status === 409 || error?.status === 400) return json({ error: String(error?.message || 'rejected') }, error.status);
    throw error;
  }
}

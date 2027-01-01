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

// Server-side commerce events (owner-accounts.md "Events"): one helper, one
// row at the moment each event happens. evs_ + 16 lower-hex ids, no browser
// session (aggregate mode carries no sid). site_version_id comes only from the
// build's SHIPSITE_EVENT_VERSION; test mode is flagged and probes are marked.
function evsId() { return `evs_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`; }
function serverEventStmt(env, name, props, opts = {}) {
  const stored = { ...props };
  if (typeof env.SHIPSITE_EVENT_VERSION === "string" && /^ver_[a-f0-9]{8}-[a-f0-9]{3}$/.test(env.SHIPSITE_EVENT_VERSION)) stored.site_version_id = env.SHIPSITE_EVENT_VERSION;
  if (env.SHIPSITE_ENVIRONMENT !== "production") stored.test = true;
  if (opts.probe) stored.probe = 1;
  const at = Number.isFinite(opts.at) ? opts.at : Date.now();
  return env.DB.prepare("INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES(?,?,?,?,?,?)")
    .bind(evsId(), name, "/pricing", JSON.stringify(stored), new Date(at).toISOString(), "");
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
  // Resolve only after the tier, currency, pricing and public-sales checks.
  // A bridge session can be valid before the first local order.
  if (user.subject) {
    if (!user.email) throw new Error("A verified account is required.");
    await env.DB.prepare("INSERT INTO users(id,google_sub,email,created_at) VALUES(?,?,?,?) ON CONFLICT(google_sub) DO NOTHING")
      .bind(user.id,user.subject,user.email,Date.now()).run();
    const buyer = await env.DB.prepare("SELECT id,customer_id FROM users WHERE google_sub=?").bind(user.subject).first();
    if (!buyer || buyer.id !== user.id) throw new Error("Buyer verification failed.");
    user = { ...user, customer_id: buyer.customer_id };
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
    // Record the entrance to checkout the moment the provider session exists.
    // Best-effort: measurement must never block a real purchase.
    try {
      await serverEventStmt(env, "checkout_started", {
        plan_id: tier, offer_id: useIntro ? "pro-intro" : tier,
        order_id: await hash(session.id), provider: "stripe",
        moment: url.searchParams.get("moment") || "", variant: url.searchParams.get("variant") || "",
        ref: url.searchParams.get("sfr") || ""
      }, { probe: request.headers.get("x-shipsite-probe") === "1" }).run();
    } catch {}
    return new Response(null, { status: 303, headers: { location: session.url } });
  } catch (error) {
    await env.DB.prepare("UPDATE orders SET status='expired' WHERE id=? AND status='pending'").bind(orderId).run();
    try {
      const reason = /fetch|network|timeout|abort|no checkout url/i.test(String(error?.message || error)) ? "timeout_or_network" : "other";
      await serverEventStmt(env, "checkout_error", { plan_id: tier, reason, provider: "stripe" }, { probe: request.headers.get("x-shipsite-probe") === "1" }).run();
    } catch {}
    throw error;
  }
}

export async function beginPortal(request, env, user) {
  if (!user.customer_id) throw Object.assign(new Error("No billing customer is attached to this account."), { code: "no_billing_customer" });
  const origin = new URL(request.url).origin;
  const session = await stripe(env, "billing_portal/sessions", { method: "POST", body: form({ customer: user.customer_id, return_url: `${origin}/pricing/` }) });
  return new Response(null, { status: 303, headers: { location: session.url } });
}

// The direct webhook and the mounted relay have already checked their
// signatures. A shared event key becomes durable only with its business effect.
export async function fulfillStripeEvent(event, env) {
  if (!event?.id || !event?.type || !event?.data?.object) throw new Error("Invalid receipt.");
  const db = env.DB;
  const seen = () => db.prepare("SELECT 1 AS ok FROM payment_events WHERE event_id=?").bind(event.id).first();
  if (await seen()) return { received: true, duplicate: true };
  const ops = await verifiedWrites(env,event);
  if (ops === null) return { received: true, ignored: true };
  try {
    const result = await db.batch(ops);
    if (result.length !== ops.length || result.some(r => r.success !== true)) throw new Error("Receipt not committed.");
  } catch (error) {
    if (await seen()) return { received: true, duplicate: true };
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
function requirePayment(ok) {
  if (!ok) throw new Error("Payment proof incomplete.");
}

// The final receipt enforces a known postcondition in the same transaction.
// processed_at is NOT NULL. A stale or conflicting update rolls back fully.
function receiptCheck(db, event, condition, args) {
  return db.prepare("INSERT INTO payment_events(event_id,event_at,processed_at) SELECT ?,?,CASE WHEN EXISTS (" + condition + ") THEN ? ELSE NULL END")
    .bind(event.id,event.created*1000,...args,Date.now());
}

async function verifiedWrites(env,event) {
  const db = env.DB, object = event.data.object, live = env.SHIPSITE_ENVIRONMENT === "production";
  const now = Date.now(), when = event.created * 1000;
  const kind = event.type;
  requirePayment(event.livemode === live && object.livemode === live && Number.isSafeInteger(when) && when > 0 && env.SHIPSITE_PROJECT_ID);
  const prior = "SELECT * FROM orders WHERE id=?";
  const existing = "SELECT * FROM plans WHERE user_id=?";
  if (kind === "charge.refunded") {
    if (!object.refunded || object.amount_refunded !== object.amount) return null;
    requirePayment(object.paid === true && object.amount > 0 && !!object.customer && !!object.invoice);
    const order = await db.prepare("SELECT o.* FROM orders o JOIN users u ON u.id=o.user_id WHERE o.invoice_id=? AND u.customer_id=?")
      .bind(object.invoice,object.customer).first();
    requirePayment(order && order.amount_cents === object.amount && order.currency === object.currency && order.subscription_id);
    if (order.refunded_at) return null;
    requirePayment(order.status === "paid");
    // A full refund of an old invoice must never revoke a later paid period.
    const plan = await db.prepare(existing).bind(order.user_id).first();
    requirePayment(plan?.subscription_id === order.subscription_id && plan.event_at <= when);
    const sub = await stripe(env,"subscriptions/"+encodeURIComponent(order.subscription_id));
    requirePayment(sub.customer === object.customer && sub.latest_invoice === object.invoice &&
      sub.metadata?.shipsite_project_id === env.SHIPSITE_PROJECT_ID);
    return [
      db.prepare("UPDATE orders SET refunded_at=?,status='refunded' WHERE id=? AND status='paid' AND invoice_id=?").bind(when,order.id,object.invoice),
      db.prepare("UPDATE plans SET refunded_at=?,status='refunded',event_at=? WHERE user_id=? AND subscription_id=? AND event_at<=?").bind(when,when,order.user_id,order.subscription_id,when),
      serverEventStmt(env, "refund", { plan: order.tier, amount_usd: object.amount_refunded / 100, provider: "stripe", order_id: await hash(order.checkout_id || order.id) }, { at: when }),
      receiptCheck(db,event,"SELECT 1 FROM orders o JOIN plans p ON p.user_id=o.user_id AND o.subscription_id=p.subscription_id WHERE o.id=? AND o.status='refunded' AND p.status='refunded'",[order.id])
    ];
  }
  if (kind.startsWith("customer.subscription.")) {
    if (!object.id || !object.customer) return null;
    const plan = await db.prepare("SELECT p.* FROM plans p JOIN users u ON u.id=p.user_id WHERE p.subscription_id=? AND u.customer_id=?")
      .bind(object.id,object.customer).first();
    // A lifecycle event is not payment evidence. Never create a plan, raise
    // its tier or extend its paid-through time here.
    if (!plan || plan.refunded_at || plan.event_at > when) return null;
    const revoked = ["unpaid","canceled","incomplete_expired"].includes(object.status);
    if (object.metadata?.shipsite_project_id && object.metadata.shipsite_project_id !== env.SHIPSITE_PROJECT_ID) return null;
    return [
      db.prepare("UPDATE plans SET status=CASE WHEN ?=1 THEN 'canceled' ELSE status END,cancel_at_end=?,event_at=? WHERE user_id=? AND subscription_id=? AND refunded_at IS NULL AND event_at<=?")
        .bind(revoked?1:0,object.cancel_at_period_end||revoked?1:0,when,plan.user_id,object.id,when),
      receiptCheck(db,event,"SELECT 1 FROM plans WHERE user_id=? AND subscription_id=? AND event_at=? AND refunded_at IS NULL",[plan.user_id,object.id,when])
    ];
  }
  const renewal = kind === "invoice.paid" && object.billing_reason === "subscription_cycle";
  if (!renewal && kind !== "checkout.session.completed" && kind !== "checkout.session.async_payment_succeeded") return null;
  if (!renewal && object.payment_status === "unpaid") return null;
  if (!renewal) requirePayment(object.payment_status === "paid" && object.mode === "subscription");
  requirePayment(object.id && object.customer && object.subscription && object.currency === "usd");
  const { subscription:sub, priceId, amount, periodStart, periodEnd, status } = await subscriptionDetails(env,object.subscription);
  const meta = sub.metadata;
  requirePayment(sub.livemode === live && sub.id === object.subscription && sub.customer === object.customer && meta?.order_id &&
    meta.shipsite_project_id === env.SHIPSITE_PROJECT_ID && status === "active" && periodStart > 0 &&
    periodStart <= now && periodEnd > now && sub.items?.data?.length === 1 && sub.items.data[0].quantity === 1);
  const order = await db.prepare(prior).bind(meta.order_id).first();
  if (order?.refunded_at || order?.status === "refunded") return null;
  requirePayment(order && order.user_id === meta.user_id && order.tier === meta.tier && order.tier === meta.shipsite_tier_id &&
    order.currency === object.currency && (!order.subscription_id || order.subscription_id === sub.id));
  const buyer = await db.prepare("SELECT * FROM users WHERE id=?").bind(order.user_id).first();
  const price = findPrice(env, order.tier);
  requirePayment(buyer && (!buyer.customer_id || buyer.customer_id === sub.customer) &&
    price && price.price === priceId && amount === price.amount && sub.items.data[0].price.currency === order.currency);
  const plan = await db.prepare(existing).bind(buyer.id).first();
  if (plan && (plan.event_at > when || (plan.subscription_id === sub.id && plan.refunded_at))) return null;
  requirePayment(!plan || plan.subscription_id === sub.id ||
    (plan.paid_until <= now && plan.subscription_id !== sub.id && !renewal && plan.event_at < when));
  const inv = sub.latest_invoice && await stripe(env,"invoices/"+encodeURIComponent(sub.latest_invoice));
  requirePayment(inv && inv.id === sub.latest_invoice);
  requirePayment(inv.customer === object.customer && inv.subscription === sub.id && inv.currency === object.currency &&
    inv.livemode === live && inv.status === "paid" && inv.paid === true);
  if (renewal) {
    requirePayment(plan?.subscription_id === sub.id && order.status === "paid" && order.subscription_id === sub.id &&
      inv.id === object.id && inv.amount_paid === object.amount_paid && object.amount_paid === price.amount &&
      object.status === "paid" && object.paid === true && periodEnd > plan.paid_until);
  } else {
    const md = object.metadata;
    requirePayment(object.id === order.checkout_id && object.client_reference_id === order.user_id &&
      md?.order_id === order.id && md.tier === order.tier && md.shipsite_tier_id === order.tier && md.user_id === order.user_id &&
      md.shipsite_project_id === env.SHIPSITE_PROJECT_ID && order.amount_cents > 0 && object.amount_total === order.amount_cents &&
      object.amount_total === (order.intro && order.tier === "pro" ? 1000 : price.amount) && inv.amount_paid === object.amount_total);
    if (order.status === "paid" && plan?.subscription_id === sub.id && order.invoice_id === inv.id) return null;
    requirePayment(order.status === "pending" && (!plan || plan.subscription_id !== sub.id || plan.paid_until <= periodEnd));
  }
  const ops = [
    db.prepare("UPDATE users SET customer_id=? WHERE id=? AND (customer_id IS NULL OR customer_id=?)").bind(sub.customer,buyer.id,sub.customer)
  ];
  if (!renewal) ops.push(db.prepare("UPDATE orders SET status='paid',paid_at=?,subscription_id=?,invoice_id=? WHERE id=? AND checkout_id=? AND status='pending' AND refunded_at IS NULL AND amount_cents=? AND user_id=? AND tier=?")
    .bind(when,sub.id,inv.id,order.id,order.checkout_id,order.amount_cents,buyer.id,order.tier));
  else ops.push(db.prepare("INSERT INTO orders(id,user_id,tier,invoice_id,subscription_id,amount_cents,currency,intro,status,created_at,expires_at,paid_at) VALUES(?,?,?,?,?,?,?,0,'paid',?,?,?)")
    .bind("renew:"+inv.id,buyer.id,order.tier,inv.id,sub.id,inv.amount_paid,inv.currency,when,periodEnd,when));
  ops.push(db.prepare("INSERT INTO plans(user_id,subscription_id,tier,status,anchor_at,paid_until,renewal_at,cancel_at_end,verified_at,event_at) VALUES(?,?,?,'active',?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET subscription_id=excluded.subscription_id,tier=excluded.tier,status=excluded.status,anchor_at=excluded.anchor_at,paid_until=excluded.paid_until,renewal_at=excluded.renewal_at,cancel_at_end=excluded.cancel_at_end,refunded_at=NULL,verified_at=excluded.verified_at,event_at=excluded.event_at WHERE plans.event_at <= excluded.event_at AND ((plans.subscription_id=excluded.subscription_id AND plans.paid_until<=excluded.paid_until AND plans.refunded_at IS NULL) OR (plans.subscription_id<>excluded.subscription_id AND plans.paid_until<=?))")
    .bind(buyer.id,sub.id,order.tier,periodStart,periodEnd,periodEnd,sub.cancel_at_period_end?1:0,now,when,now));
  const paidCents = renewal ? inv.amount_paid : object.amount_total;
  const orderDigest = await hash(order.checkout_id || order.id);
  ops.push(serverEventStmt(env, "purchase", {
    plan: order.tier, amount_usd: paidCents / 100, provider: "stripe", order_id: orderDigest,
    ...(order.intro && order.tier === "pro" ? { offer: "pro-intro" } : {})
  }, { at: when }));
  if (!renewal && kind === "checkout.session.completed") ops.push(serverEventStmt(env, "checkout_completed", { plan: order.tier, amount_usd: paidCents / 100, provider: "stripe", order_id: orderDigest }, { at: when }));
  ops.push(receiptCheck(db,event,"SELECT 1 FROM orders o JOIN users u ON u.id=o.user_id JOIN plans p ON p.user_id=u.id AND p.subscription_id=o.subscription_id WHERE o.id=? AND o.status='paid' AND o.invoice_id=? AND o.subscription_id=? AND p.status='active' AND u.customer_id=? AND p.tier=o.tier AND p.paid_until=? AND p.refunded_at IS NULL",
    [renewal?"renew:"+inv.id:order.id,inv.id,sub.id,sub.customer,periodEnd]));
  return ops;
}

export async function processEvent(env,event) {
  return fulfillStripeEvent(event,env);
}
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

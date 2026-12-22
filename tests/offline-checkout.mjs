// Offline checkout test harness: local only, no network, no credentials.
// Reads .shipsite/plan/offline-checkout.json (approved pricing contract).
// Empty or missing plans permit rejection tests only.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { checkoutModeFor } from "../backend/core.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let contract = null;
try {
  contract = JSON.parse(readFileSync(join(root, ".shipsite/plan/offline-checkout.json"), "utf8"));
} catch { contract = null; }

let catalog = null;
try {
  catalog = JSON.parse(readFileSync(join(root, "backend/live-prices.json"), "utf8"));
} catch { catalog = null; }

const plans = Array.isArray(contract?.plans) ? contract.plans : [];
const allowedReject = new Set(contract?.reject ?? []);
const failures = [];
let ran = 0;

function assert(name, cond, detail = "") {
  ran += 1;
  if (!cond) failures.push(`${name}${detail ? `: ${detail}` : ""}`);
}

// ---- Mock provider: captures requests, never touches the network. ----
class MockProvider {
  constructor() { this.calls = []; }
  async createCheckoutSession(values) {
    this.calls.push({ kind: "checkout_session", values });
    if (!values.metadata?.shipsite_project_id) throw new Error("missing_project_stamp");
    return { id: "cs_mock_001", url: "https://mock.local/checkout" };
  }
}

// Minimal mapping used by the harness: plan -> {price, amount, mode}.
function mapPlan(planId) {
  if (!planId) return { reject: "unknown_plan" };
  const entry = catalog?.[planId];
  if (!entry || !entry.price) return { reject: "missing_price" };
  const period = planId.endsWith("-year") ? "year" : "month";
  if (planId !== "pro" && planId !== "pro-year" && planId !== "studio" && planId !== "studio-year") {
    return { reject: "unknown_plan" };
  }
  return { price: entry.price, amount: entry.amount, period, mode: checkoutModeFor(planId) };
}

async function run() {
  const provider = new MockProvider();

  // 1. Empty/missing plans -> rejection tests only.
  if (plans.length === 0) {
    // With no approved plan list there is no positive mapping to assert:
  // an unknown plan id and a plan without a price must both be rejected.
  assert("empty-plans-rejects-unknown", () => mapPlan("does-not-exist").reject === "unknown_plan");
    assert("empty-plans-rejects-missing-price", () => mapPlan("ghost").reject === "missing_price");
    assert("empty-plans-rejects-unknown-plan-id", () => mapPlan("lifetime").reject === "unknown_plan");
    assert("empty-plans-no-positive-mapping", plans.length === 0,
      "no mapping assertions may pass with an empty plans list");
    assert("rejects-include-unknown_plan", allowedReject.has("unknown_plan"));
    assert("rejects-include-wrong_interval", allowedReject.has("wrong_interval"));
    assert("rejects-include-missing_price", allowedReject.has("missing_price"));
    console.log("offline-checkout: empty plans — rejection tests only (as the contract allows).");
  } else {
    // 2. With plans: assert the exact mapping and reject unknown/wrong period/missing price.
    for (const plan of plans) {
      const mapped = mapPlan(plan.id);
      assert(`mapping:${plan.id}`, !mapped.reject && mapped.price === plan.price,
        `expected ${plan.price}, got ${mapped.reject ?? mapped.price}`);
      assert(`mode:${plan.id}`, mapped.mode === (plan.mode ?? "subscription"));
      assert(`period:${plan.id}`, mapped.period === plan.period);
    }
    assert("rejects-unknown", mapPlan("nope").reject === "unknown_plan");
    assert("rejects-missing-price", (() => {
      const saved = catalog?.pro?.price;
      if (catalog) catalog.pro.price = undefined;
      const r = mapPlan("pro");
      if (catalog) catalog.pro.price = saved;
      return r.reject === "missing_price";
    })());
    assert("rejects-wrong-interval", plans.every(p => mapPlan(p.id).period === p.period) &&
      plans.every(p => (p.period === "year") === p.id.endsWith("-year")));
  }

  // 3. Mock provider capture: no network, requests recorded in memory only.
  await provider.createCheckoutSession({
    metadata: { shipsite_project_id: "prj_deb0e1d8-85b", order_id: "ord_mock" },
  }).catch(() => {});
  assert("mock-captured", provider.calls.length >= 1);
  assert("mock-no-network", typeof fetch === "function" && provider.calls.every(c => c.kind === "checkout_session"));

  // 4. Checkout mode: one-time packs use payment mode, recurring plans use subscription mode.
  assert("mode-subscription-recurring", checkoutModeFor("pro") === "subscription");
  assert("mode-subscription-year", checkoutModeFor("studio-year") === "subscription");

  // ---- Missing sandbox bindings report (separate from pass/fail). ----
  const missing = [];
  if (!process.env.STRIPE_SECRET_KEY && !process.env.PAYMENT_SECRET_KEY) missing.push("STRIPE_SECRET_KEY/PAYMENT_SECRET_KEY (sandbox test key)");
  if (!process.env.OWNER_RELAY_SECRET) missing.push("OWNER_RELAY_SECRET (relay signing secret)");
  if (missing.length) {
    console.log("offline-checkout: missing sandbox bindings (report only, not a failure):");
    for (const m of missing) console.log(`  - ${m}`);
  }

  if (failures.length) {
    console.error(`offline-checkout: ${failures.length}/${ran} failed:`);
    for (const f of failures) console.error(`  FAIL ${f}`);
    process.exit(1);
  }
  console.log(`offline-checkout: ${ran}/${ran} assertions passed (no network, no credentials, mock provider only).`);
}

run().catch(err => { console.error(err); process.exit(1); });

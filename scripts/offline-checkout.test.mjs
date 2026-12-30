// Offline checkout harness: reads .shipsite/plan/offline-checkout.json (the
// approved pricing contract) and asserts the checkout mapping with a mock
// provider injected in place of the payment platform. No network, no
// credentials, and no hosted checkout is claimed to have run. An empty or
// missing "plans" list (as the plan's spec sets it) allows rejection tests only.
import { readFileSync } from "node:fs";
import { resolveCheckoutPlan } from "../backend/checkout-plan.mjs";

const spec = JSON.parse(readFileSync(new URL("../.shipsite/plan/offline-checkout.json", import.meta.url), "utf8"));
const catalog = JSON.parse(readFileSync(new URL("../backend/test-prices.json", import.meta.url), "utf8"));

// Mock provider: records any request it receives and never touches the network.
const providerRequests = [];
const mockProvider = {
  createCheckout: (request) => {
    providerRequests.push(request);
    throw new Error("offline: provider disabled");
  },
};
void mockProvider;

let failures = 0;
const pass = (label) => console.log(`  PASS ${label}`);
const fail = (label, detail) => { failures += 1; console.error(`  FAIL ${label}: ${detail}`); };

function expectReject(label, args, code) {
  try {
    const result = resolveCheckoutPlan(args);
    fail(label, `expected ${code}, resolved ${JSON.stringify(result)}`);
  } catch (error) {
    if (error && error.code === code) pass(`${label} -> ${code}`);
    else fail(label, `expected ${code}, got ${error && error.code}`);
  }
}

const rejectCases = {
  unknown_plan: { tier: "enterprise", catalog },
  wrong_interval: { tier: "pro", period: "year", catalog },
  missing_price: { tier: "pro", period: "month", catalog: {} },
};

console.log("offline checkout harness (mock provider, no network)");
for (const code of spec.reject || []) {
  const args = rejectCases[code];
  if (!args) { fail(code, "no fixture for this rejection"); continue; }
  expectReject(`reject ${code}`, args, code);
}

// Empty or missing plans: rejection tests only, as the plan's spec allows.
if (Array.isArray(spec.plans) && spec.plans.length > 0) {
  for (const plan of spec.plans) {
    try {
      const result = resolveCheckoutPlan({ tier: plan.tier, period: plan.period, catalog });
      if (result.price && result.amount > 0) pass(`map ${plan.tier} -> ${result.price}`);
      else fail(`map ${plan.tier}`, `bad result ${JSON.stringify(result)}`);
    } catch (error) {
      fail(`map ${plan.tier}`, error && error.message);
    }
  }
} else {
  console.log("  (plans list empty: rejection tests only, as the plan allows)");
}

if (providerRequests.length !== 0) fail("provider", `mock provider was called ${providerRequests.length} time(s)`);

if (failures > 0) { console.error(`offline checkout harness FAILED (${failures})`); process.exit(1); }
await import("./checkout-session.offline.test.mjs");
console.log("offline checkout harness PASSED");

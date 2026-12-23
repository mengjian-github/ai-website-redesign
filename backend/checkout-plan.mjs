// Pure tier -> price resolution for checkout. No network, no database and no
// provider calls: the offline harness (scripts/offline-checkout.test.mjs) runs
// this against an injected catalog to assert the approved mapping and every
// rejection named in .shipsite/plan/offline-checkout.json.
export const TIERS = new Set(["pro", "pro-year", "studio", "studio-year"]);
export const INTERVAL_BY_TIER = { "pro": "month", "pro-year": "year", "studio": "month", "studio-year": "year" };

function reject(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

export function resolveCheckoutPlan({ tier, period, catalog }) {
  if (!TIERS.has(tier)) throw reject("unknown_plan", `unknown plan: ${tier}`);
  const entry = catalog && catalog[tier];
  if (!entry || !entry.price) throw reject("missing_price", `no price configured for: ${tier}`);
  const interval = INTERVAL_BY_TIER[tier];
  if (period && period !== interval) throw reject("wrong_interval", `plan ${tier} bills ${interval}, not ${period}`);
  return { tier, price: entry.price, amount: entry.amount, interval };
}

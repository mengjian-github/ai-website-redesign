// Full-route offline regression for the first verified ShipSite session.
// Uses the real API, migrations and checkout code with in-memory SQLite and an
// injected mock fetch. It never reads credentials or makes a network request.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../worker.mjs";

const call = (request, env) => worker.fetch(request, env, {});
import { sha256Hex } from "../backend/core.mjs";

const catalog = JSON.parse(readFileSync(new URL("../backend/test-prices.json", import.meta.url), "utf8"));
const migrationDir = new URL("../migrations/", import.meta.url);
const migrations = readdirSync(migrationDir).filter(name => name.endsWith(".sql")).sort();
const env = {
  SHIPSITE_ENVIRONMENT: "preview",
  SHIPSITE_PROJECT_ID: "prj_offline_checkout",
  PAYMENT_TEST_SECRET_KEY: "sk_test_offline_fixture",
};

function database() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys=ON;");
  for (const name of migrations) sqlite.exec(readFileSync(new URL(name, migrationDir), "utf8"));
  const DB = {
    prepare(sql) {
      let args = [];
      return {
        bind(...values) { args = values; return this; },
        async first() { return sqlite.prepare(sql).get(...args) || null; },
        async all() { return { results: sqlite.prepare(sql).all(...args) }; },
        async run() {
          const result = sqlite.prepare(sql).run(...args);
          return { success: true, meta: { changes: Number(result.changes) } };
        },
      };
    },
  };
  return { sqlite, env: { ...env, DB } };
}

async function sessionRequest(DB, { sub, email, plan, period }) {
  const token = `offline_${sub}`;
  await DB.prepare("INSERT INTO shipsite_sessions(id,token_hash,user_sub,user_email,expires_at) VALUES(?,?,?,?,?)")
    .bind(`session_${sub}`, await sha256Hex(token), sub, email, new Date(Date.now() + 3600000).toISOString()).run();
  return new Request(`https://preview.example/api/pay/checkout?plan=${encodeURIComponent(plan)}&period=${encodeURIComponent(period)}`, {
    headers: { accept: "application/json", cookie: `shipsite_session=${token}` },
  });
}

async function run() {
  const requests = [];
  let checkoutNumber = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    assert.equal(url.origin, "https://api.stripe.com");
    const body = Object.fromEntries(new URLSearchParams(init.body || ""));
    requests.push({ method: init.method || "GET", path: url.pathname, body });
    if ((init.method || "GET") === "GET" && url.pathname.startsWith("/v1/coupons/")) {
      return Response.json({ id: "coupon_offline_first_month", percent_off: 50, duration: "once" });
    }
    if (init.method === "POST" && url.pathname === "/v1/checkout/sessions") {
      checkoutNumber += 1;
      const id = `cs_test_offline_${checkoutNumber}`;
      return Response.json({ id, url: `https://checkout.stripe.com/c/pay/${id}` });
    }
    throw new Error(`Unexpected offline provider call: ${init.method || "GET"} ${url.pathname}`);
  };

  try {
    // B1: a valid first platform login has no local users row. Checkout must
    // create the canonical buyer before inserting the foreign-keyed order.
    {
      const { sqlite, env: localEnv } = database();
      const before = requests.length;
      const response = await call(await sessionRequest(localEnv.DB, {
        sub: "first-verified-subject", email: "buyer@example.test", plan: "pro", period: "month",
      }), localEnv);
      assert.equal(response.status, 303);
      assert.match(response.headers.get("location") || "", /^https:\/\/checkout\.stripe\.com\/c\/pay\/cs_test_offline_/);
      const user = sqlite.prepare("SELECT * FROM users").get();
      assert.equal(user.id, "google:first-verified-subject");
      assert.equal(user.google_sub, "first-verified-subject");
      const order = sqlite.prepare("SELECT * FROM orders").get();
      assert.equal(order.user_id, user.id);
      assert.equal(order.status, "pending");
      assert.equal(order.amount_cents, 1000);
      assert.equal(order.currency, "usd");
      assert.equal(order.intro, 1);
      const checkout = requests.slice(before).find(call => call.path === "/v1/checkout/sessions");
      assert.ok(checkout, "the mock hosted checkout was requested");
      assert.equal(checkout.body["line_items[0][price]"], catalog.pro.price);
      assert.equal(checkout.body["metadata[order_id]"], order.id);
      assert.equal(checkout.body["metadata[user_id]"], user.id);
      assert.equal(checkout.body["metadata[shipsite_project_id]"], env.SHIPSITE_PROJECT_ID);
      assert.equal(checkout.body["discounts[0][coupon]"], "coupon_offline_first_month");
      sqlite.close();
      console.log("  PASS first verified session creates buyer and reaches mock hosted checkout");
    }

    // A matching verified subject reuses its existing local identity and
    // customer, even when that identity has a non-canonical local id.
    {
      const { sqlite, env: localEnv } = database();
      sqlite.prepare("INSERT INTO users(id,google_sub,email,customer_id,created_at) VALUES(?,?,?,?,?)")
        .run("local-existing", "existing-subject", "existing@example.test", "cus_offline_existing", Date.now());
      const before = requests.length;
      const response = await call(await sessionRequest(localEnv.DB, {
        sub: "existing-subject", email: "existing@example.test", plan: "pro-year", period: "year",
      }), localEnv);
      assert.equal(response.status, 303);
      assert.equal(sqlite.prepare("SELECT COUNT(*) AS count FROM users").get().count, 1);
      const order = sqlite.prepare("SELECT * FROM orders").get();
      assert.equal(order.user_id, "local-existing");
      assert.equal(order.amount_cents, catalog["pro-year"].amount);
      assert.equal(order.intro, 0);
      const checkout = requests.slice(before).find(call => call.path === "/v1/checkout/sessions");
      assert.equal(checkout.body["line_items[0][price]"], catalog["pro-year"].price);
      assert.equal(checkout.body.customer, "cus_offline_existing");
      assert.equal(checkout.body["discounts[0][coupon]"], undefined);
      sqlite.close();
      console.log("  PASS verified existing profile is reused without duplication");
    }

    // Equal email addresses never transfer ownership. A different verified
    // subject gets its own canonical buyer and cannot claim the other account.
    {
      const { sqlite, env: localEnv } = database();
      sqlite.prepare("INSERT INTO users(id,google_sub,email,created_at) VALUES(?,?,?,?)")
        .run("someone-else", "other-subject", "shared@example.test", Date.now());
      const before = requests.length;
      const response = await call(await sessionRequest(localEnv.DB, {
        sub: "new-subject", email: "shared@example.test", plan: "studio", period: "month",
      }), localEnv);
      assert.equal(response.status, 303);
      assert.equal(sqlite.prepare("SELECT COUNT(*) AS count FROM users").get().count, 2);
      const order = sqlite.prepare("SELECT * FROM orders").get();
      assert.equal(order.user_id, "google:new-subject");
      assert.notEqual(order.user_id, "someone-else");
      assert.equal(order.amount_cents, catalog.studio.amount);
      const checkout = requests.slice(before).find(call => call.path === "/v1/checkout/sessions");
      assert.equal(checkout.body["line_items[0][price]"], catalog.studio.price);
      assert.equal(checkout.body["metadata[user_id]"], "google:new-subject");
      sqlite.close();
      console.log("  PASS matching email alone never claims another local account");
    }

    // The fourth paid interval follows the same full route and exact catalog
    // mapping; Pro annual and monthly plus Studio monthly are covered above.
    {
      const { sqlite, env: localEnv } = database();
      const before = requests.length;
      const response = await call(await sessionRequest(localEnv.DB, {
        sub: "studio-annual-subject", email: "annual@example.test", plan: "studio-year", period: "year",
      }), localEnv);
      assert.equal(response.status, 303);
      const order = sqlite.prepare("SELECT * FROM orders").get();
      assert.equal(order.amount_cents, catalog["studio-year"].amount);
      const checkout = requests.slice(before).find(call => call.path === "/v1/checkout/sessions");
      assert.equal(checkout.body["line_items[0][price]"], catalog["studio-year"].price);
      assert.equal(checkout.body["discounts[0][coupon]"], undefined);
      sqlite.close();
      console.log("  PASS Studio annual uses its exact annual price and amount");
    }

    // Rejections happen before provider calls or order creation.
    {
      const { sqlite, env: localEnv } = database();
      const before = requests.length;
      const response = await call(await sessionRequest(localEnv.DB, {
        sub: "wrong-period", email: "period@example.test", plan: "pro", period: "year",
      }), localEnv);
      assert.equal(response.status, 409);
      assert.equal((await response.json()).error, "invalid_tier");
      assert.equal(requests.length, before);
      assert.equal(sqlite.prepare("SELECT COUNT(*) AS count FROM orders").get().count, 0);
      sqlite.close();
      console.log("  PASS wrong period is rejected before provider or order writes");
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
  console.log("offline signed-session checkout route PASSED (mock provider only)");
}

await run();

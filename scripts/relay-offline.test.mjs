// Offline relay harness: runs the real POST /api/pay/relay handler (paymentRelay)
// with a temporary key and no network. Proves signature verification, freshness,
// the probe contract (204 + X-Shipsite-Relay-Host) and the 403/400 rejections.
import { createHmac } from "node:crypto";
import { paymentRelay } from "../backend/relay.mjs";

const KEY = "temp-relay-key-for-offline-test";
const PROJECT = "prj_deb0e1d8-85b";
const HOST = "aiwebsiteredesign.net";
const RAW = JSON.stringify({ type: "shipsite.relay.probe", project: PROJECT, host: HOST });
const env = { OWNER_RELAY_SECRET: KEY };

const sign = (raw, key, t) => createHmac("sha256", key).update(`${t}.${raw}`, "utf8").digest("hex");
const t = Math.floor(Date.now() / 1000);
const post = (raw, header) => new Request("https://example.com/api/pay/relay", { method: "POST", headers: header ? { "stripe-signature": header } : {}, body: raw });

let failures = 0;
const check = (label, ok, detail) => { if (ok) console.log(`  PASS ${label}`); else { failures += 1; console.error(`  FAIL ${label}: ${detail}`); } };

// 1. Valid probe -> 204 with the host header.
const good = await paymentRelay(post(RAW, `t=${t},v1=${sign(RAW, KEY, t)}`), env);
check("valid probe -> 204", good.status === 204, `status ${good.status}`);
check("probe returns X-Shipsite-Relay-Host", good.headers.get("X-Shipsite-Relay-Host") === HOST, String(good.headers.get("X-Shipsite-Relay-Host")));

// 2. Wrong host signed correctly -> 403.
const wrongHost = JSON.stringify({ type: "shipsite.relay.probe", project: PROJECT, host: "evil.example.com" });
const r2 = await paymentRelay(post(wrongHost, `t=${t},v1=${sign(wrongHost, KEY, t)}`), env);
check("wrong host -> 403", r2.status === 403, `status ${r2.status}`);

// 3. Wrong project signed correctly -> 403.
const wrongProject = JSON.stringify({ type: "shipsite.relay.probe", project: "prj_other", host: HOST });
const r3 = await paymentRelay(post(wrongProject, `t=${t},v1=${sign(wrongProject, KEY, t)}`), env);
check("wrong project -> 403", r3.status === 403, `status ${r3.status}`);

// 4. Wrong signature -> 400/401/403.
const badSig = await paymentRelay(post(RAW, `t=${t},v1=${"0".repeat(64)}`), env);
check("wrong signature -> 400/401/403", [400, 401, 403].includes(badSig.status), `status ${badSig.status}`);

// 5. Stale timestamp -> rejected (400/401/403).
const stale = t - 4000;
const r5 = await paymentRelay(post(RAW, `t=${stale},v1=${sign(RAW, KEY, stale)}`), env);
check("stale timestamp -> 400/401/403", [400, 401, 403].includes(r5.status), `status ${r5.status}`);

// 6. Missing secret -> fail closed (not 204).
const r6 = await paymentRelay(post(RAW, `t=${t},v1=${sign(RAW, KEY, t)}`), { });
check("missing OWNER_RELAY_SECRET -> not 204 (fail closed)", r6.status !== 204, `status ${r6.status}`);

if (failures > 0) { console.error(`relay offline harness FAILED (${failures})`); process.exit(1); }
console.log("relay offline harness PASSED");

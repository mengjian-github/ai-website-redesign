import { chromium, webkit } from "playwright";

const BASE = process.env.SHIPSITE_URL;
const BROWSER = process.env.SHIPSITE_BROWSER || "chromium";
const results = { controls: [], downloads: [], share: { ok: null }, overflow: [], consoleErrors: [], failedRequests: [] };
function rec(name, ok, detail) { results.controls.push({ name, ok, detail }); console.log(`  ${ok ? "PASS" : "FAIL"} ${name}: ${detail}`); }

async function overflow(page, label) {
  const w = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (w > 2) results.overflow.push(`${label}: +${w}px`);
}

async function runTool(page, label, phone) {
  await page.goto(BASE + "/", { waitUntil: "load" });
  // idle state: dropzone visible, sample button works
  const idle = page.locator('[data-capability="redesign"]');
  await idle.waitFor();
  rec(`${label} idle state`, (await idle.getAttribute("data-state")) === "idle", await idle.getAttribute("data-state"));
  await page.click("#sample");
  const ws = page.locator('[data-tool-output="redesign"]');
  await ws.waitFor({ timeout: 15000 });
  rec(`${label} sample produces result`, await ws.isVisible(), "workspace rendered from sample");
  await overflow(page, label + " workspace");

  // Mark region flow
  await page.getByRole("button", { name: /Mark region/ }).click();
  await page.fill("#region", "Book a visit button");
  await page.selectOption("#fg", { index: 1 });
  await page.selectOption("#bg", { index: 0 });
  await page.selectOption("#use", "normal");
  const ratio = await page.locator("[data-ratio]").first().textContent();
  const m = ratio && ratio.match(/(\d+\.\d+)/);
  rec(`${label} contrast computed`, !!m && parseFloat(m[1]) > 1, `ratio=${(ratio || "").trim()}`);
  await page.selectOption("#use", "large");
  const verdict = await page.locator('[data-capability="redesign"] [aria-live="polite"]').first().textContent();
  rec(`${label} verdict reads AA state`, /Below AA contrast|Meets AA contrast|Confirm text size/.test(verdict || ""), (verdict || "").trim().slice(0, 60));
  await page.getByRole("button", { name: "Save pair to checklist" }).click();
  const saved = await page.locator('[data-capability="redesign"] ol li').count();
  rec(`${label} pair saved`, saved >= 1, `saved=${saved}`);

  // Edit draft
  await page.click("#edit");
  await page.fill("#heading", "Book a clinic visit");
  await page.fill("#ink", "#1E2024");
  await page.fill("#fill", "#F3F0F2");
  const draft = page.locator("[data-draft]");
  const dratio = await page.locator('[data-capability="redesign"] p', { hasText: /:1/ }).first().textContent();
  rec(`${label} draft updates and shows ratio`, (await draft.textContent()).includes("Book a clinic visit") && /\d+\.\d+/.test(dratio || ""), (dratio || "").trim().slice(0, 40));
  await page.selectOption("#font", "serif");
  await page.selectOption("#layout", "stack");
  const font = await draft.evaluate(el => getComputedStyle(el).fontFamily);
  rec(`${label} draft settings apply`, /serif/i.test(font), font);
  await page.click("#edit"); // toggles to "Close editor"

  // Desktop / mobile preview toggle
  await page.click("#mobile");
  const narrow = await page.locator("[data-draft]").evaluate(el => el.classList.contains("phone"));
  rec(`${label} mobile preview toggles`, narrow, `class=${narrow}`);
  await page.click("#desktop");

  // Downloads
  await page.click('button:has-text("Downloads")');
  const files = page.locator('[data-tool-output="redesign"] a[download]');
  const n = await files.count();
  rec(`${label} three downloads offered`, n === 3, `links=${n}`);
  const bytes = [];
  for (let i = 0; i < n; i++) {
    const link = files.nth(i);
    const name = await link.getAttribute("download");
    const [dl] = await Promise.all([page.waitForEvent("download"), link.click()]);
    const path = await dl.path();
    const head = await (await import("fs/promises")).readFile(path, "utf8").catch(() => "");
    const okBytes = head.length > 50;
    bytes.push(name);
    results.downloads.push({ name, ok: okBytes, type: name.endsWith(".css") ? "text/css" : name.endsWith(".html") ? "text/html" : "text/plain", bytes: head.length });
    rec(`${label} download ${name}`, okBytes, `${head.length} chars, starts "${head.slice(0, 24).replace(/\n/g, " ")}"`);
  }
  rec(`${label} downloads include css+html+txt`, bytes.join(",").includes("design-tokens.css") && bytes.join(",").includes("redesign.html") && bytes.join(",").includes("review-checklist.txt"), bytes.join(","));

  // Restart restores empty inputs
  await page.getByRole("button", { name: /Start over/ }).click();
  const back = await page.locator('[data-capability="redesign"] input[type="file"]').count();
  rec(`${label} restart returns to empty dropzone`, back === 1, `fileInput=${back}`);
}

async function phoneRun(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { delete Navigator.prototype.gpu; });
  const page = await ctx.newPage();
  await runTool(page, "phone", true);
  const files = ["", "/pricing/", "/privacy/", "/terms/", "/cookies/", "/refund/", "/contact/", "/ai-website-redesign-privacy/"];
  for (const f of files) { const r = await page.goto(BASE + f, { waitUntil: "load" }); rec("phone status " + (f || "/"), r.status() === 200, String(r.status())); await overflow(page, "phone " + (f || "/")); }
  // first screen: tool visible without scrolling at 390
  await page.goto(BASE + "/", { waitUntil: "load" });
  const tool = await page.locator('[data-capability="redesign"]').boundingBox();
  rec("phone tool on first screen", tool && tool.y < 844 && tool.height > 120, JSON.stringify(tool));
  await ctx.close();
}

async function contactForm(page) {
  await page.goto(BASE + "/contact/", { waitUntil: "load" });
  await page.fill('input[name="name"]', "Verify Live");
  await page.fill('input[type="email"]', "verify-live@example.com");
  await page.fill('textarea[name="message"]', "verify-live functional check of the contact form.");
  const [resp] = await Promise.all([
    page.waitForResponse(r => r.url().includes("/contact") && r.request().method() === "POST", { timeout: 20000 }).catch(() => null),
    page.click('[data-shipsite-contact] button[type="submit"], [data-shipsite-contact] button'),
  ]);
  const status = await page.locator('[data-shipsite-status]').textContent();
  const ok = resp && resp.status() < 300 && status && /stored|sent|thank/i.test(status);
  rec("contact form posts and stores", !!ok, `resp=${resp && resp.status()} status="${(status || "").trim().slice(0, 60)}"`);
}

(async () => {
  const browser = BROWSER === "webkit" ? await webkit.launch() : await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on("console", msg => { if (msg.type() === "error" && !/\[Report Only\]|report-only/.test(msg.text())) results.consoleErrors.push(msg.text().slice(0, 160)); });
  page.on("requestfailed", r => { const f = r.failure() && r.failure().errorText; if (r.url().includes(new URL(BASE).host) && f !== "net::ERR_ABORTED" && !/Load request cancelled|cancelled|aborted/i.test(f || "")) results.failedRequests.push(`${f || "failed"} ${r.url().slice(0, 120)}`); });
  page.on("response", r => { if (r.url().startsWith(BASE) && r.status() >= 400) results.failedRequests.push(`${r.status()} ${r.url().slice(0, 120)}`); });

  for (const f of ["", "/pricing/", "/privacy/", "/ai-website-redesign-privacy/", "/terms/", "/cookies/", "/refund/", "/contact/"]) {
    const r = await page.goto(BASE + f, { waitUntil: "load" });
    rec("page " + (f || "/"), r.status() === 200, String(r.status()));
    await overflow(page, "desktop " + (f || "/"));
  }

  await runTool(page, "desktop", false);
  await contactForm(page);

  // first-screen geometry at 1440x900: tool, its primary action and result region within viewport
  await page.goto(BASE + "/", { waitUntil: "load" });
  const geo = await page.evaluate(() => {
    const vh = window.innerHeight;
    const ids = ["screenshot", "sample"];
    return ids.map(id => { const el = document.getElementById(id); if (!el) return id + ":missing"; const b = el.getBoundingClientRect(); return `${id}:${b.bottom <= vh ? "on" : "off"}screen`; }).join(" ");
  });
  rec("desktop controls within first screen", !/off|missing/.test(geo), geo);

  if (BROWSER === "chromium") await phoneRun(browser);
  await browser.close();

  const okAll = results.controls.every(c => c.ok) && results.downloads.every(d => d.ok) && results.overflow.length === 0 && results.consoleErrors.length === 0 && results.failedRequests.length === 0;
  console.log('VERIFY_LIVE ' + JSON.stringify({ controls: results.controls, downloads: results.downloads, overflow: results.overflow, consoleErrors: results.consoleErrors, failedRequests: results.failedRequests }));
  process.exit(okAll ? 0 : 1);
})().catch(e => { console.error("VERIFY_LIVE crashed:", e.message); process.exit(1); });

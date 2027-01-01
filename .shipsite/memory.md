# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-12-26 · 沿原预览恢复隐私指南步骤正文宽度，保留结账验收。 — owner's words: "沿原预览恢复隐私指南步骤正文宽度，保留结账验收" — examples, not rules: /ai-website-redesign-privacy/ 的 A worked example 及故障排查列表; p 被放到序号的窄列：1440下只有32px，320只有28px，段落竖排 — why: 步骤正文在窄序号列里被挤成竖排，需要按原预览恢复宽度，同时不得动之前未通过的结账检查结果。 (from owner)
- 2026-12-21 · Restore only first-party anonymous page views, task starts and successful completions, using the prepared backend and privacy notices, excluding probes, tests, identifiers, third-party analytics and historical data, whil — owner's words: "Restore only first-party anonymous page views, task starts and successful completions. Use the prepared backend and privacy notices. Exclude probes, tests, identifiers, third-party analytics and historical data. Preserve existing product functionality. enable-first-party-measurement" — why: The operator wants measurement restored on this site with privacy kept intact and nothing else disturbed. (from owner)
- 2026-12-21 · Keep this site's analytics at none (no ownerMeasurement) and generate the repair only from the current production version ver_9b467b1e-826, never adopting or restoring the old preview ver_8e5cfbd5-97a, while preserving t — owner's words: "AI Website Redesign 原项停采纠偏，仅从正式 ver_9b467b1e-826 生成一份新修复，保留现网来源与回滚检查。不要采用、恢复或发布旧预览 ver_8e5cfbd5-97a。" — examples, not rules: ver_9b467b1e-826; ver_8e5cfbd5-97a — why: The original item's correction was halted (停采纠偏) and must be rebuilt from the verified current source with rollback safety intact. (from owner)
- 2026-12-21 · Verify the tool and export work only in an isolated environment, write nothing to production tests or historical event data, and halt the run if the source provenance cannot be confirmed or the build still shows aggregat — owner's words: "只在隔离环境验证工具和导出正常，模拟旧脚本进入事件接口也不写库。检查构建后实际浏览器脚本与请求，保留自动质检、安全、来源、版本、回滚校验，不手发，不向生产写测试。遇来源不能证实或构建仍为 aggregate 则按原保护停下。" — why: The operator requires no backfill, no writes to production, and a stop-and-protect outcome when verification fails. (from owner)

## Never do
_(none yet)_

## Product decisions
- 2026-12-24 · 首页首屏全页只保留一枚实心主按钮——工作台里的「Choose a screenshot」；页眉「Start a draft」入口做成胭脂描边按钮，结果态以实算的对比度大读数（如 10.13:1）为主角。 — why: 站长原则要求单一实心主操作与工具优先；此前草稿页眉与工作台各有一枚实心按钮，已改为描边入口。 (from run_7acef195-c5d-design)
- 2026-12-21 · Maker chose build: The sandbox build check runs to the end and reports its result inside the pre-deploy gate window, so this version can be deployed. Concretely: (1) reproduce the — why: The only finding is in the build pipeline, not in the product: the pre-deploy gate recorded that the sandbox build check reported no result inside its window, so nothing was deployed. There is no tester report, no real-path run and no previ (from run_ab3924be-783)
- 2026-12-17 · 标准编辑与三种本地文件不设登录门槛，订阅只用于增强评审报告。 — why: 站主要求保留收费，最新定价文案明确了报告次数和方向数，不能把原有免费下载改成收费。 (from run_d20d54ab-f64-design)

## Open issues
- 2027-01-01 · 正式站 /pricing 的 canonical 输出为重复拼接的 "https://aiwebsiteredesign.net/https://aiwebsiteredesign.net/pricing/"，且 robotsMeta 为 noindex, follow；待当前统计修复 QA 上线后核实并修正 canonical（并确认 pricing 是否有意 noindex）。 — why: 2027-01-01 fetch_page 生产 /pricing（ver_e8f831c8-981）实测发现，重复域名的 canonical 会影响 Google 收录与排名信号。 (from dijiang:turn_ade30f68211e49cc8ece)
- 2026-12-30 · QA keeps finding: commerce:site-payment-redirect: the site's checkout session (GET /api/pay/checkout) did not reach Stripe's hosted checkout (at /api/pay/checkout, HTTP 503): Checkout is not available Checkout could not  — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_42a57e04-189-infra-qa)
- 2026-12-24 · QA keeps finding: site-outcome:checkout-manage-missing: the site sells a subscription and its pricing page offers no way to manage or cancel it, on the page or in its menus (a control marked data-shipsite-billing-portal  — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_f6b6d7ac-568-infra-qa)
- 2026-12-24 · 本站云浏览器被站长关闭，render_draft 出不了图；设计阶段用 self_check_draft 与 check_design 闭环交付，不要等截图。 — why: 本轮 render_draft 两次返回 owner_browser_unavailable:cloud_browser_held，首屏只能靠源码自检与契约校验证明。 (from run_7acef195-c5d-design)
- 2026-12-21 · Run run_ab3924be-783 was never deployed: the sandbox build check reported no result inside the pre-deploy gate window; the next build must reproduce the check, find the step that never finishes or never reports, and make — why: build_check excerpt: generated_build_failed:pre_deploy_gate:build_check_callback_missing. No tester report and no real-path run exist for that version, so nothing about the pages was measured. (from run_ab3924be-783)

## Lessons
- 2027-01-01 · Production visits were uncountable because backend/api.mjs event() stored page_view props as {site_version_id} only, dropping entrance/referrer/utm_*; fixed by whitelisting entrance===true and bounded referrer/utm string — why: Local dev-Worker matrix after fix: landing/reload/internal/back each store exactly one page_view, only landings carry entrance:true; DNT/GPC send nothing; server-only names 400; blocked versions skipped. Production D1 had 65 page_view rows with no entrance. (from run_503a7eec-ac2)
- 2026-12-24 · 对比度读数必须按 WCAG 相对亮度公式实算，且草稿、契约、文案三处一致：#114A3E 压 #FFFFFF 为 10.13:1、#287262 为 5.72:1、#1F2937 为 14.68:1、#767676 为 4.54:1、#8A8A8A 为 3.45:1；此前草稿里的 9.84 与 5.80 是手算错误。 — why: 验收用例与首页草稿曾因手算错误写成 9.84:1 / 5.80:1，与 tool_specs 实算的 10.13:1 / 5.72:1 不一致；构建与质检会按契约数字逐项核对。 (from run_7acef195-c5d-design)

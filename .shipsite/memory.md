# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-12-21 · Restore only first-party anonymous page views, task starts and successful completions, using the prepared backend and privacy notices, excluding probes, tests, identifiers, third-party analytics and historical data, whil — owner's words: "Restore only first-party anonymous page views, task starts and successful completions. Use the prepared backend and privacy notices. Exclude probes, tests, identifiers, third-party analytics and historical data. Preserve existing product functionality. enable-first-party-measurement" — why: The operator wants measurement restored on this site with privacy kept intact and nothing else disturbed. (from owner)
- 2026-12-21 · Keep this site's analytics at none (no ownerMeasurement) and generate the repair only from the current production version ver_9b467b1e-826, never adopting or restoring the old preview ver_8e5cfbd5-97a, while preserving t — owner's words: "AI Website Redesign 原项停采纠偏，仅从正式 ver_9b467b1e-826 生成一份新修复，保留现网来源与回滚检查。不要采用、恢复或发布旧预览 ver_8e5cfbd5-97a。" — examples, not rules: ver_9b467b1e-826; ver_8e5cfbd5-97a — why: The original item's correction was halted (停采纠偏) and must be rebuilt from the verified current source with rollback safety intact. (from owner)
- 2026-12-21 · Verify the tool and export work only in an isolated environment, write nothing to production tests or historical event data, and halt the run if the source provenance cannot be confirmed or the build still shows aggregat — owner's words: "只在隔离环境验证工具和导出正常，模拟旧脚本进入事件接口也不写库。检查构建后实际浏览器脚本与请求，保留自动质检、安全、来源、版本、回滚校验，不手发，不向生产写测试。遇来源不能证实或构建仍为 aggregate 则按原保护停下。" — why: The operator requires no backfill, no writes to production, and a stop-and-protect outcome when verification fails. (from owner)

## Never do
_(none yet)_

## Product decisions
- 2026-12-21 · Maker chose build: The sandbox build check runs to the end and reports its result inside the pre-deploy gate window, so this version can be deployed. Concretely: (1) reproduce the — why: The only finding is in the build pipeline, not in the product: the pre-deploy gate recorded that the sandbox build check reported no result inside its window, so nothing was deployed. There is no tester report, no real-path run and no previ (from run_ab3924be-783)
- 2026-12-17 · 标准编辑与三种本地文件不设登录门槛，订阅只用于增强评审报告。 — why: 站主要求保留收费，最新定价文案明确了报告次数和方向数，不能把原有免费下载改成收费。 (from run_d20d54ab-f64-design)

## Open issues
- 2026-12-21 · Run run_ab3924be-783 was never deployed: the sandbox build check reported no result inside the pre-deploy gate window; the next build must reproduce the check, find the step that never finishes or never reports, and make — why: build_check excerpt: generated_build_failed:pre_deploy_gate:build_check_callback_missing. No tester report and no real-path run exist for that version, so nothing about the pages was measured. (from run_ab3924be-783)

## Lessons
_(none yet)_

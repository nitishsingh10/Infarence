# Infarence Retrospective

## 1. The hardest bug to explain

A reviewer found two numbers that were difficult to reconcile on paper. A workload batched 50,000 requests originally, while the optimal recommendation batched zero. Although the monthly bill fell from $49.50 to $34.00, the explanation previously advised moving more requests into batch processing.

Checking the math confirmed the $15.50 saving was accurate: when online cache hit rates are high enough, shifting traffic into batch can sacrifice warm cache reads and raise total cost. The buggy sentence had inferred traffic direction from batching's dollar saving rather than comparing actual before-and-after batch counts. Commit `b108843` corrected the explanation by comparing real request counts and adding a regression test.

That fix exposed a deeper integer optimization issue: increasing the delay tolerance could occasionally raise the computed minimum bill. For ten requests at a 50% online hit rate, batching two leaves eight online requests (four hits), whereas batching three leaves seven online requests (three hits). When floor rounding loses a hit, the two-batch optimum must still be considered even when three requests can wait.

Commit `c40da14` resolved this by enumerating candidate batch boundaries around cold starts, group transitions, and modular remainder periods (`100 / gcd`), ensuring a relaxed constraint never eliminates an already feasible optimum. The [billing tests](packages/engine/tests/billing.test.ts) verify both the $0.0124 two-call optimum and full agreement against exhaustive search on smaller inputs.

## 2. Reversing — and refining — the default recommendation

Early versions let any cheaper candidate compete as soon as it cleared the task's quality floor, maximizing headline savings regardless of benchmark coverage. A coding example challenged that assumption: Gemini Hydrogen cost $23.328 for 360 agentic calls while a hosted DeepSeek Flash variant cost roughly $3.32, yet no shared Terminal-Bench score verified parity on that hosted endpoint.

Commit `bcf590e` tightened Preserve to reject any candidate lacking a matching benchmark score, dropping the sample's default saving from $534.92 to $364.92 because GPT-5.4 mini and GPT-6 Luna share no tagging test. However, user testing showed that blocking every uncompared model made the default too conservative ("Keep" on nearly everything) even when two models sat in the same quality tier (`General`).

The final refinement resolved both issues cleanly: task quality tiers (`tiers`) and app compatibility govern eligibility, while shared benchmarks confirm or bound drops as `Tested` vs `Untested` confidence labels rather than silently blocking uncompared pairs. On the default sample, Luna now shows a clear `Untested` badge alongside a `Same tier (General)` **Quality of work if switched** summary and a `±15%` savings range (`$531.17–$538.67/mo`), while disabling model switches still reveals the conservative `$364.92/mo` baseline plus `$236.91/mo` of separate unconfirmed routing upside. DeepSeek direct coverage also remains transparently documented at two distinct offerings rather than counting legacy aliases as a third model.

## 3. How the intake prompt changed

The first [Groq adapter](apps/api/src/intake/provider.ts) already requested literal `modelMention` quotes and instructed the model not to convert periods or guess missing counts. Two failure classes still surfaced during testing and production hardening.

First was a schema-compliance failure: Groq returned HTTP 400 when `inferred` was modeled as an open array and an unsupported field label appeared. Commit `3ae833f` replaced the open array with strict required boolean flags for each extractable field, turning invalid model outputs into clean, non-retried fallback errors so manual entry always remains intact.

Second were semantic misreadings. An input like `"Support uses GPT-6 Luna, not GPT-5.4 mini."` passed naive literal substring checks because the rejected model appeared verbatim in the prompt. Commit `b3e30a8` added explicit contrast examples to the prompt and local negation/passage checks in code. Another regression where `"120 chats every day"` returned `period: "month"` was fixed by overriding mismatched periods deterministically from explicit daily phrases, yielding exact `3,650` monthly requests in [intake tests](packages/engine/tests/intake.test.ts).

## 4. Using AI coding tools and checking their work

AI coding assistants (including Antigravity for multi-file debugging, performance tuning, and documentation audits) accelerated TypeScript scaffolding, deterministic pricing tests, Playwright E2E scenarios, React UI polish, and documentation syncing across seven calendar days. I verified each subsystem independently rather than relying on test passes written alongside the same change, treating generated explanations as unverified hypotheses until checked against source files and live behavior.

One concrete defect caught during verification involved cross-workload evidence leakage: an extraction draft containing a named model in workload 1 (`GPT-5.4 mini`) and a vague phrase in workload 2 (`GPT-4-class`) satisfied a global substring validator and assigned `GPT-5.4 mini` to both rows. Commit `886a8f0` bound model-mention validation strictly to each workload's own passage and added paired regression fixtures.

Every calculation invariant—exact `bigint` units (`10^17`/USD), batch-vs-cache exhaustive checks, database pool concurrency locks (`TEST_DATABASE_URL`), Guided estimation scenarios (100 users × 12 chats, 30-minute durations, 62,000-token budgets), forex failure fallback, and localStorage unavailability across `/breakdown`—was verified with automated tests (`173` Vitest cases and `88` desktop/phone browser checks) plus live deployment inspection.

## 5. Self-assessment

- **Discipline — [9/10].** Shipped incrementally across December 18–24 with separated Conventional Commits; I struggled slightly with pacing at times, but worked consistently across all seven days.
- **Code quality — [10/10].** Shared one pure TypeScript engine across React, Next.js SSR, Express, and Postgres with strict TypeScript, zero-warning ESLint, and Prettier enforced on every change, adding concise comments for maintainability.
- **Design sense — [10/10].** Refined the workflow based on live user testing—moving the dense breakdown off `/` onto `/breakdown`, adding Guided estimation, live INR conversion, quality impact cards, and clickable modal graphs.
- **Problem-solving — [8/10].** Translated pricing anomalies (batching reversals, modular rounding boundaries, uncompared model confidence, and cross-page storage fallbacks) into bounded invariants and permanent regression tests.
- **Product thinking — [9/10].** Conducted customer interviews directly with creators, developers, and an agency founder, adapting Infarence from a raw token calculator into a transparent decision tool with multiple features shaped by user feedback.

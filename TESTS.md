# Verification and test inventory

## Reproduce the run

The 2026-12-24 local run against disposable PostgreSQL and Chromium verified **173 Vitest cases in 17 files** (0 skipped) and **44 browser scenarios in seven files** across desktop and phone (**88 browser executions**, 0 skipped). That is **217 distinct expanded cases** and **261 total executions**. The inventory below comes from the Vitest JSON reporter and Playwright's test list. It counts parameter values separately and lists each browser scenario once.

1. From the root, run `npm ci` using Node 24 and npm. Use a new local PostgreSQL database with a user allowed to create and drop schemas. Set `TEST_DATABASE_URL` in the test shell to that database on `localhost` or `127.0.0.1`. Never use a production database. Keep provider credentials unset.
2. Run `npm run check`. This runs Prettier in check mode, ESLint, TypeScript for all workspaces, Vitest and production builds. To run Vitest alone use `npm test`. For one file use `npx vitest run packages/engine/tests/plans.test.ts`. Add `-t "no double counting"` to narrow by title.
3. Run `npx playwright install --only-shell chromium`. On a fresh Linux machine use `npx playwright install --with-deps --only-shell chromium`. After both builds use `npm run test:browser -w @infarence/web`. Append `-- --project phone` or `-- --project desktop` for one profile. To focus on the estimator append `-- estimator.e2e.ts` instead.
4. Leave ports 3197 and 4197 free. [Playwright](apps/web/playwright.config.ts) starts the production frontend and, with the test database set, [an isolated compiled Express service](apps/api/tests/reports/browser-fixture.ts). The fixture migrates a random schema twice, checks all five tables and drops that schema on shutdown. Without the variable, database-dependent checks are skipped. A shortened run cannot establish the totals above.

[GitHub Actions](.github/workflows/ci.yml) runs on pushes to main and pull requests. It provisions PostgreSQL 17, installs from the lockfile, checks formatting, lint and types, runs tests and builds, then installs Chromium and runs both profiles. Supertest exercises Express routing. Injected transports and Playwright interception cover external failures without real email or LLM charges. The desktop viewport starts at 1366 × 900 and touch mode at 390 × 844. Some checks resize to 320 or 768 pixels.

## How to audit a change

Run `npx vitest run --reporter=json --outputFile=/tmp/infarence-vitest.json` with the test database set. Compare each file's `assertionResults` with the Vitest sections below. In `apps/web`, run `npx playwright test --list --reporter=json` to see scenario titles and the two projects. Listing alone does not run the tests. To run any individual file, use the linked path after `npx vitest run` or the browser filename after `npm run test:browser -w @infarence/web --`.

- **Cost engine and double counting**. Start with `plans.test.ts`. The controlled $100 → $60 → $50 example attributes $40 to switching and $10 to batching. The optional $10 commitment stays separate. Billing also checks every feasible split on small workloads.
- **LLM validation and security**. Read the intake validator beside the API transport tests. The PostgreSQL guard test races separate pools for the final budget slot. Report tests check claim ownership, permissions, storage failure and public projections.
- **New guided regressions**. The profile cases isolate per-user counts, minute durations and conflicting token periods. The engine checks integer remainders. The guided browser cases exercise all three transfers, including 1,200 chats and a monthly budget spread across 150 calls.
- **Benchmark eligibility**. Compare the policy tests with the mixed HTTP preview and desktop and phone checks. They distinguish missing evidence, a lower rating, a different host and a different task.

## Vitest

### Express estimate contracts

[apps/api/tests/app.test.ts](apps/api/tests/app.test.ts) · 10 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 1 | `reports health without requiring credentials` | No keys configured. GET /health returns ok |
| 2 | `recomputes line items using server rates and sends exact decimal strings` | 100,000 calls with 1,200 in and 300 out. $90 input and $135 output in exact nanodollars |
| 3 | `rejects client-supplied totals` | Submit a computed total. 400 before pricing |
| 4 | `identifies the invalid field` | Negative input length. Error identifies inputTokens |
| 5 | `keeps malformed request contents out of errors` | Broken JSON with private text. 400 without reflecting content |
| 6 | `caps JSON body size` | Body over 4 KiB. 413 |
| 7 | `returns exact aggregate amounts and separates commitment` | $1,270 baseline, $25 default tagging bill ($735.08 total) and $534.92 monthly savings. Check no-store headers. |
| 8 | `rejects invented discounts outside the bounds and extra result fields` | Invalid discount or injected result. 400 with row/field details |
| 9 | `enforces editor restrictions and rejects forged benchmark assessments` | Antigravity excludes unsupported hosts. A client-supplied score is rejected. |
| 10 | `returns the correct benchmark and score for each workload in a single preview` | A single POST returns all five task-specific comparisons with matching sources and units. |

### Database concurrency and shared budget

[apps/api/tests/intake/guard.test.ts](apps/api/tests/intake/guard.test.ts) · 1 case

| ID | Test | What it checks |
| ---: | --- | --- |
| 11 | `serializes concurrent reservations across pools, caps IP attempts and rolls over at UTC midnight` | Twelve callers compete for one remaining slot across pools. One admitted, eleven denied. Same IP gets five slots per minute. UTC rollover and expiry block dispatch |

### Intake transport, validation and limits

[apps/api/tests/intake/router.test.ts](apps/api/tests/intake/router.test.ts) · 20 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 12 | `books first, sends one strict request, returns only the validated draft` | Inject an instruction in a valid description. Reserve first, issue one strict request and return sanitized fields |
| 13 | `withholds a copied identity before returning a multi-workload draft to the browser` | Provider repeats the first workload’s ID. Second workload remains unresolved |
| 14 | `rejects invalid submissions before admission and keeps the version probe free` | Probe version or send foreign origin, blanks, extra keys or overlong text. No reservation and no model call |
| 15 | `blocks rate before dispatch` | Minute allowance consumed. Return rate without sending |
| 16 | `blocks budget before dispatch` | Daily allowance consumed. Return budget without sending |
| 17 | `blocks rollover before dispatch` | Last minute of UTC day. Return rollover without sending |
| 18 | `blocks unverified before dispatch` | Price or admission uncertain. Return unverified without sending |
| 19 | `fails closed without a key or when a reservation is uncertain` | Missing key or thrown reservation error. 503 and zero provider requests |
| 20 | `handles invalid_output without retry` | Broken completion JSON. 502 invalid_output, one attempt |
| 21 | `handles invalid_output without retry` | Row contains savings. 502 invalid_output, one attempt |
| 22 | `handles invalid_output without retry` | Truncated finish reason. 502 invalid_output, one attempt |
| 23 | `handles invalid_output without retry` | Old inferred list instead of flags. 502 invalid_output, one attempt |
| 24 | `handles invalid_output without retry` | Extra price flag. 502 invalid_output, one attempt |
| 25 | `handles invalid_output without retry` | Null preference marked inferred. 502 invalid_output, one attempt |
| 26 | `handles invalid_output without retry` | Groq 400 json_validate_failed. 502 invalid_output, rejected text withheld |
| 27 | `handles provider without retry` | Other upstream 400. 502 provider, one attempt |
| 28 | `handles provider_limit without retry` | Upstream 429. 502 provider_limit, one attempt |
| 29 | `handles provider without retry` | Upstream 500. 502 provider, one attempt |
| 30 | `keeps one reservation when the provider times out` | Stalled provider transport. Abort and retain the single reservation |
| 31 | `normalizes empty model quotes to null and uses medium reasoning effort` | Empty model quote normalizes to null, ambiguous model stays null, medium reasoning sent |

### Report storage, consent and delivery

[apps/api/tests/reports/router.test.ts](apps/api/tests/reports/router.test.ts) · 7 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 32 | `rejects untrusted origins, oversized requests and unavailable storage` | Wrong origin, large body or missing store. 403, 413 or unavailable without persisting |
| 33 | `recomputes, deduplicates and reads a privacy-filtered report after edits` | Replay a save, then change its input. Stable ID on replay, conflict on change, only allowed snapshot fields readable |
| 34 | `stores a private lead before delivery and retries failures with one stable key` | Simulate failure then concurrent resubmission. One private lead, stable mail key and terminal acceptance |
| 35 | `never claims delivery without a configured mailer and rejects invalid contacts` | No mailer or invalid contact. Reject bad inputs, distinguish unavailable from unrequested email |
| 36 | `bounds readiness while waiting for a pool slot and recovers after release` | Exhaust the pool and issue parallel probes. One bounded pending query and readiness recovers |
| 37 | `limits concurrent contact attempts by network and operation` | Race requests from one network. Five contacts admitted, saves and other IPs independent |
| 38 | `reports unavailable when the configured database refuses connections` | Connection refused with mail configured. Both availability flags false, no mail |

### Number formatting

[apps/web/tests/display.test.ts](apps/web/tests/display.test.ts) · 5 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 39 | `finds a common precision for sub-cent workloads instead of adding rounded prices` | Two $0.006 rows. Display $0.012 total and $0.006 lines |
| 40 | `formats small charges and negative changes without floating-point conversion` | Tiny, negative and zero amounts. Preserve smallest unit, minus sign and cents |
| 41 | `reconciles visible technical and optional amounts separately` | Technical estimate plus optional offer. Displayed amounts reconcile separately |
| 42 | `distinguishes blank, invalid and grouped counts from zero` | Blank, zero, grouped and malformed strings. Missing, 0, parsed integer or NaN respectively |
| 43 | `converts USD amounts using forex rates without floating-point drift` | Convert exact scaled USD bigint values to INR without floating-point rounding |

### Local editor storage

[apps/web/tests/drafts.test.ts](apps/web/tests/drafts.test.ts) · 6 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 44 | `round trips multiple rows and their assumptions` | Serialize and reload multiple drafts. All fields survive |
| 45 | `preserves blanks and identifies the affected row` | One unfinished row. Keep blanks and associate validation with the row |
| 46 | `rejects corrupt or enriched storage` | Malformed or extra stored data. Reject restoration |
| 47 | `restores sample provenance without sending it to the engine` | Sample metadata round trip. Local flag survives, engine projection excludes it |
| 48 | `recognizes original samples in older local drafts` | Legacy rows without flags. Recognize unchanged samples in place |
| 49 | `upgrades stored rows without quality settings and retains a later explicit choice` | An old draft gets secure defaults while an explicit later choice survives restoration. |

### Private draft reuse

[apps/web/tests/intake-client.test.ts](apps/web/tests/intake-client.test.ts) · 5 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 50 | `reuses only identical, version-matched data in one session for under 30 minutes` | Reuse a draft while changing text, time or version. Hit only before expiry with matching digest |
| 51 | `clears the cache after reload even when the user never asks for a second draft` | Reload with a cached draft. Clear at original deadline even without a second request |
| 52 | `disables extraction on a public site without a secure API origin` | Public host with missing or insecure API. No paid request |
| 53 | `does not store invalid output` | Invalid extraction. No cached result |
| 54 | `keeps unresolved periods, model, and token counts blank and preserves explicit zeroes` | Unknown quantities and explicit zero. Review shows blanks and keeps zero |

### Guided language and activity profiles

[apps/web/tests/usage-profiles.test.ts](apps/web/tests/usage-profiles.test.ts) · 7 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 55 | `keeps a Google Cloud coding session distinct from a named model or an API request` | A cloud platform alone gives no billable model. |
| 56 | `respects a combined session total without guessing a split, period or model` | A stated total survives while unclear identity and split stay unresolved. |
| 57 | `carries supported quantities and asks for fractional time conversions` | Convert known units and leave fractional conversions open for review. |
| 58 | `distinguishes individual, aggregate and ambiguous audience counts` | 100 × 12 differs from 200 across 100 people. A bare pair of counts needs confirmation. |
| 59 | `converts minutes and mixed durations without guessing between alternatives` | Handle 30 minutes, 90 minutes and mixed hours. Reject competing durations. |
| 60 | `binds each token count to its local scope instead of the activity period` | Keep 12 sessions separate from the scope of the 62,000-token figure. |
| 61 | `does not read each month as each person or assume the upper end of a range` | A time modifier cannot multiply the audience. Recognize compact and fractional time formats. |

### Task benchmarks and score units

[packages/engine/tests/benchmarks.test.ts](packages/engine/tests/benchmarks.test.ts) · 8 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 62 | `covers every task and restricts scores to the verified catalog releases` | Count exact release matches by task. Exclude unsuffixed Flash results. |
| 63 | `uses the task's own score even when the same pair reverses order` | Carbon improves chat but falls below Hydrogen for supplied-document answers. |
| 64 | `keeps judge ratings on a ten-point scale and caps balanced losses at half a point` | A 0.13-point decrease is within Balanced. A 0.83-point decrease fails. |
| 65 | `never subtracts two ratings from different evaluations of the combined task` | Two different Fronset tests cannot establish one score delta. |
| 66 | `preserves the Chat score and source in a saved report` | Round-trip the snapshot and compare the rating and source with local optimization. |
| 67 | `preserves the Classification / extraction score and source in a saved report` | Round-trip the snapshot and compare the rating and source with local optimization. |
| 68 | `preserves the Summarisation score and source in a saved report` | Round-trip the snapshot and compare the rating and source with local optimization. |
| 69 | `preserves the RAG / Q&A score and source in a saved report` | Round-trip the snapshot and compare the rating and source with local optimization. |

### Billing and allocation

[packages/engine/tests/billing.test.ts](packages/engine/tests/billing.test.ts) · 11 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 70 | `bills 500 requests online and 500 in batch` | Half of 1,000 requests can wait. $1.50 split and $0.65 in the batch cache variant |
| 71 | `keeps warm online traffic when batching loses reuse` | 90% online hits. Zero batched, $0.34 total |
| 72 | `rejects costly writes and forces a cold start` | Low hits then nominal 100% hits. Avoid costly writes and charge at least one cold prefix |
| 73 | `rejects invalid percentages, context, missing numbers and injected savings` | Out-of-range or injected row fields. Reject bad rows and accept valid controls |
| 74 | `uses whole-request long pricing and separate peak assumptions` | Haiku around 100,000 inputs and DeepSeek time mix. Apply correct whole-request band and weighted rate |
| 75 | `skips expensive storage, including when there is only one request` | Storage exceeds reuse benefit. Prefer plain processing even for a single request |
| 76 | `charges the unique suffix and output once on cache hits` | Partially repeated prompt. Bill suffix and output once with correct prefix reads and writes |
| 77 | `keeps an existing warm cache in the baseline` | Existing online caching. $0.34 baseline with no new saving |
| 78 | `retains the two-request optimum when a third request can wait` | Raise delay from 20% to 30% for ten requests. Two batches remain optimal at $0.0124 |
| 79 | `matches every feasible split and never costs more as delay tolerance grows` | Sweep delay from 0 to 100 against exhaustive enumeration. Equal minimum at every setting and no increase |
| 80 | `finds an intermediate optimum at billion-request scale` | One billion requests and 50% tolerance. 499,999,998 batched with fewer than 20 evaluations |

### Capability and application checks

[packages/engine/tests/capability.test.ts](packages/engine/tests/capability.test.ts) · 8 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 81 | `distinguishes tested score drops from untested switches without blocking missing scores` | A lower published score and an untested hosted variant receive distinct reasons and confidence levels (`Tested` vs `Untested`). |
| 82 | `compares like tasks when tested, permits untested tier matches and enforces app restrictions` | Compare shared evaluations where present, permit uncompared tier matches as `Untested`, and enforce tolerance. |
| 83 | `keeps app constraints independent of savings and treats unknowns conservatively` | Even Maximum cannot bypass an editor restriction. |
| 84 | `allows untested tier-matched switches by default while enforcing tested drops and app lists` | Direct API permits tier-matched `Together AI · Flash` (`Untested`), Antigravity retains `Hydrogen`, and `Direct DeepSeek` `-8.58 pp` drop remains blocked under Preserve/Balanced. |
| 85 | `keeps same-model savings and counts only real confirmed partial routes when switching is off` | Keep eligible cache and batch savings and exclude a 100% route when switching is disabled. |
| 86 | `allows a verified gain and permits a 0.50 point drop only in balanced or maximum mode` | Check tier floors, `Untested` / `Tested` candidates, and approved editor lists before ranking alternatives. |
| 87 | `always returns three options including rejected models and computes savings ranges` | Fill remaining comparison slots with rejected options + reasons and compute ±15% savings ranges. |
| 88 | `defaults legacy inputs safely and freezes the report's original basis` | New inputs receive defaults. Historical snapshots without an assessment remain readable. |

### Catalog and evidence

[packages/engine/tests/catalog.test.ts](packages/engine/tests/catalog.test.ts) · 5 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 89 | `keeps versions, primary sources and explicit task assessments together` | Inspect all catalog IDs and task profiles. Unique IDs, six hosts and HTTPS evidence links |
| 90 | `maps only verified DeepSeek aliases to one billable model` | Try legacy direct and hosted names. Only approved aliases resolve directly, two direct entries |
| 91 | `treats extraction and tool orchestration differently` | Luna extraction versus agents. Levels 2 and 0, unknown models score 0 |
| 92 | `distinguishes direct evidence from inferred fit and missing support` | Inspect evidence and copied profiles. Separate guidance, benchmark, indirect and unverified |
| 93 | `includes Claude 5.6 releases, applies effective-dated rates and flags stale catalogs` | Verify Claude Opus/Sonnet 5.6, scheduled 2027-01-12 Gemini write rate switch, and 30-day freshness check. |

### Guided calculation and integer allocation

[packages/engine/tests/guided.test.ts](packages/engine/tests/guided.test.ts) · 13 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 94 | `prices 49,600 input and 12,400 output tokens without rounding per call or session` | Reconcile exact per-session and monthly amounts with ordinary billing. |
| 95 | `keeps token and call totals exact for uneven and very large workloads` | Up to one billion calls need no more than three groups. |
| 96 | `keeps tiny charges until the display boundary and accepts zero output` | Preserve small input costs when output is zero. |
| 97 | `rejects invalid or unbillable assumptions { provider: 'OpenAI' }` | Reject the invalid input before returning any scenario. |
| 98 | `rejects invalid or unbillable assumptions { model: 'unknown' }` | Reject the invalid input before returning any scenario. |
| 99 | `rejects invalid or unbillable assumptions { unitsPerMonth: 0 }` | Reject the invalid input before returning any scenario. |
| 100 | `rejects invalid or unbillable assumptions { callsPerUnit: 1.5 }` | Reject the invalid input before returning any scenario. |
| 101 | `rejects invalid or unbillable assumptions { inputPercent: 101 }` | Reject the invalid input before returning any scenario. |
| 102 | `rejects invalid or unbillable assumptions { unitsPerMonth: 100000000 }` | Reject the invalid input before returning any scenario. |
| 103 | `rejects invalid or unbillable assumptions { tokensPerUnit: 20 }` | Reject the invalid input before returning any scenario. |
| 104 | `rejects invalid or unbillable assumptions { callsPerUnit: 1, …(1) }` | The high case exceeds the output limit with one call and 200,000 middle tokens. |
| 105 | `rejects invalid or unbillable assumptions { monthly: 12 }` | Reject the invalid input before returning any scenario. |
| 106 | `preserves monthly and per-request budgets through every scenario and ordinary pricing` | Recover exact aggregate tokens for an uneven monthly budget and for repeated per-call budgets. |

### Single-model calculation

[packages/engine/tests/index.test.ts](packages/engine/tests/index.test.ts) · 14 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 107 | `matches the hand calculation for 100,000 requests` | 120M input and 30M output tokens. $225 total |
| 108 | `keeps fractions of a cent until display` | A very small call. 5,250 nanodollars retained |
| 109 | `charges only for input when there is no output` | No generated tokens. Only input charged |
| 110 | `accepts a known zero volume and rejects missing volume` | Zero versus omitted request count. Zero costs nothing, missing rejected |
| 111 | `accepts the exact context and output limits at maximum volume` | Maximum count at exact context and output boundaries. Exact 780,000,000,000,000,000 nanodollars |
| 112 | `rejects invalid or untrusted fields {"inputTokens":0}` | {"inputTokens":0}. Reject legacy workload before pricing |
| 113 | `rejects invalid or untrusted fields {"inputTokens":399701}` | {"inputTokens":399701}. Reject legacy workload before pricing |
| 114 | `rejects invalid or untrusted fields {"outputTokens":128001}` | {"outputTokens":128001}. Reject legacy workload before pricing |
| 115 | `rejects invalid or untrusted fields {"monthlyRequests":-1}` | {"monthlyRequests":-1}. Reject legacy workload before pricing |
| 116 | `rejects invalid or untrusted fields {"monthlyRequests":1000000001}` | {"monthlyRequests":1000000001}. Reject legacy workload before pricing |
| 117 | `rejects invalid or untrusted fields {"outputTokens":0.5}` | {"outputTokens":0.5}. Reject legacy workload before pricing |
| 118 | `rejects invalid or untrusted fields {"provider":"Other"}` | {"provider":"Other"}. Reject legacy workload before pricing |
| 119 | `rejects invalid or untrusted fields {"model":"unknown"}` | {"model":"unknown"}. Reject legacy workload before pricing |
| 120 | `rejects invalid or untrusted fields {"price":0}` | {"price":0}. Reject legacy workload before pricing |

### LLM output validation

[packages/engine/tests/intake.test.ts](packages/engine/tests/intake.test.ts) · 36 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 121 | `retains inferred fields and withholds ambiguous model and volume choices` | Known model and a GPT-4-class job. Retain inferred flags and zeroes, withhold unknown ID and volume |
| 122 | `keeps a single workload's model and recovers an explicit daily period` | Model and daily volume in different sentences. Retain exact ID and daily unit |
| 123 | `prefers every day over provider period unknown` | Provider period unknown for 120 chats every day. Day wins, 3,650 monthly, stable on revalidation |
| 124 | `prefers every day over provider period day` | Provider period day for 120 chats every day. Day wins, 3,650 monthly, stable on revalidation |
| 125 | `prefers every day over provider period week` | Provider period week for 120 chats every day. Day wins, 3,650 monthly, stable on revalidation |
| 126 | `prefers every day over provider period month` | Provider period month for 120 chats every day. Day wins, 3,650 monthly, stable on revalidation |
| 127 | `prefers every day over provider period year` | Provider period year for 120 chats every day. Day wins, 3,650 monthly, stable on revalidation |
| 128 | `resolves periods per workload and withholds conflicting units` | Weekly and monthly rows or conflicting period cues. 520 and 120 monthly, conflicts unresolved |
| 129 | `leaves unclear volume descriptions for manual review` | Alternative or uncertain units. Leave period unknown |
| 130 | `never rounds away annual requests or silently creates extra ones` | Nonintegral annual, weekly and daily averages. Leave fractions blank, preserve exact monthly integers |
| 131 | `grounds the model and inferred host in the same passage as each workload` | Support and tagging with copied ID, reordered rows. Only the support passage validates that ID |
| 132 | `accepts repeated literals in distinct workloads but refuses to share one passage` | Repeated literal versus two claims on one passage. Accept separate evidence, clear shared claims |
| 133 | `does not resolve an invented mention or fill missing identity` | Invented quote or missing identity. No invented model, retain only actual hints |
| 134 | `accepts only the affirmed model in Support uses GPT-6 Luna, not GPT-5.4 mini.` | Direct contrast. Keep Luna and withhold the excluded mini |
| 135 | `accepts only the affirmed model in Support does not use GPT-5.4 mini but uses GPT-6 Luna.` | Active denial. Keep Luna and withhold the excluded mini |
| 136 | `accepts only the affirmed model in Support doesn’t use GPT-5.4 mini, it uses GPT-6 Luna.` | Contraction. Keep Luna and withhold the excluded mini |
| 137 | `accepts only the affirmed model in Support uses GPT-6 Luna instead of GPT-5.4 mini.` | Instead of. Keep Luna and withhold the excluded mini |
| 138 | `accepts only the affirmed model in Support uses GPT-6 Luna rather than GPT-5.4 mini.` | Rather than. Keep Luna and withhold the excluded mini |
| 139 | `accepts only the affirmed model in GPT-5.4 mini is not used for support, GPT-6 Luna is.` | Passive denial. Keep Luna and withhold the excluded mini |
| 140 | `handles negation separately in each workload` | Negation across two passages. Apply exclusion to its own workload |
| 141 | `requires independent host evidence for a DeepSeek suggestion` | Direct host suggested without separate evidence. Require independent hosting cue |
| 142 | `requires independent host evidence for a Together AI suggestion` | Together suggested without separate evidence. Require independent hosting cue |
| 143 | `keeps hosting evidence local and preserves direct Flash aliases` | Mix hosting cues and legacy Flash ID. Keep each host local and accept the direct alias |
| 144 | `requires a complete model phrase even when the extractor supplies a shorter quote` | Partial family, path or version strings. Reject substrings but accept a separate exact phrase |
| 145 | `rejects untrusted output {"model":"unknown"}` | {"model":"unknown"}. Reject the entire multi-row draft |
| 146 | `rejects untrusted output {"provider":"Google"}` | {"provider":"Google"}. Reject the entire multi-row draft |
| 147 | `rejects untrusted output {"prefix":-1}` | {"prefix":-1}. Reject the entire multi-row draft |
| 148 | `rejects untrusted output {"delay":101}` | {"delay":101}. Reject the entire multi-row draft |
| 149 | `rejects untrusted output {"requests":1.5}` | {"requests":1.5}. Reject the entire multi-row draft |
| 150 | `rejects untrusted output {"inputTokens":0}` | {"inputTokens":0}. Reject the entire multi-row draft |
| 151 | `rejects untrusted output {"price":0}` | {"price":0}. Reject the entire multi-row draft |
| 152 | `rejects untrusted output {"tier":2}` | {"tier":2}. Reject the entire multi-row draft |
| 153 | `rejects untrusted output {"savings":500}` | {"savings":500}. Reject the entire multi-row draft |
| 154 | `rejects untrusted output {"recommendation":"switch"}` | {"recommendation":"switch"}. Reject the entire multi-row draft |
| 155 | `rejects untrusted output {"inferred":["price"]}` | {"inferred":["price"]}. Reject the entire multi-row draft |
| 156 | `rejects untrusted output {}` | task is undefined (omitted in JSON). Reject the entire multi-row draft |

### Plan selection and double counting

[packages/engine/tests/plans.test.ts](packages/engine/tests/plans.test.ts) · 14 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 157 | `reconciles $100 → $60 → $50 with no double counting and a separate $10 commitment` | $100 baseline, $60 switch, $50 batch and ineligible prefix. $40 switch + $10 batch, zero route/cache, $600 annual, $40 after commitment |
| 158 | `conserves integer requests and never credits both routing and switching` | Compare unconfirmed pilot and confirmed 30% route. Keep pilot separate, allocate 70,003 + 30,000 and zero switch credit |
| 159 | `does not resell existing discounts or stack the commercial offer` | Original negotiated rates or existing batch. No repeated discount, no invented saving |
| 160 | `preserves negative changes and blocks incomplete totals` | Force a higher floor with and without switch permission. Show $40 increase or withhold aggregate |
| 161 | `filters context, output, and incompatible batch cache rates` | Narrow replacement or incompatible reuse. Exclude oversize options and suppress batch reads |
| 162 | `sums before rounding and changes only tagging when delay tolerance changes` | Delay tolerance change alters tagging by $25 while keeping support unchanged. Verify exact reconciliation. |
| 163 | `uses strict thresholds without rounding` | One unit around $50 and $1,000. Alerts below, ordinary at both boundaries, call above |
| 164 | `applies commitment to only the new destination of a mixed-rate route` | Mixed route with negotiated original rate. Apply 20% only to new eligible spend |
| 165 | `shows negative switching value when losing a negotiated rate` | Switch sacrifices negotiated discount. −$5 switch plus $10 batch equals $5 saved |
| 166 | `deduplicates hosts in the comparison while pricing both endpoints` | Same Flash family at two hosts. Evaluate both, show one full-model alternative |
| 167 | `explains the $49.50 to $34.00 reversal using the actual batch counts` | Warm cache beats 50,000 batches. Recommend moving them online and explain $15.50 saving |
| 168 | `distinguishes a batch increase from unchanged batch volume` | Increased batch versus equal batch volume. Describe 30,000 moving to batch or prefix reuse respectively |
| 169 | `estimates cache hit rates from traffic volume, pattern and provider TTL` | Steady vs burst request frequencies against 5-min and 30-min caches produce differentiated suggested hit rates. |
| 170 | `switches Gemini 4 cache write rates on 2027-01-12` | Effective-dated pricing switches Gemini 4 write cost from 1× before 2027-01-12 to 1.25× input on/after 2027-01-12. |

### Public snapshot contracts

[packages/engine/tests/reports.test.ts](packages/engine/tests/reports.test.ts) · 3 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 171 | `returns only allowed inputs and exact frozen amounts` | With Maximum, keep the exact $534.92 saving and remove identifying labels. |
| 172 | `reads retired IDs without repricing and retains missing plans` | Load a historical model and an infeasible plan. Preserve old version, retired ID and missing winner |
| 173 | `separates report inputs from consent and private fields` | Inject totals or private data into a report. Reject extras, normalize contact email and require intent |

## Playwright on desktop and phone

### Application and benchmark controls

[apps/web/tests/browser/capability.e2e.ts](apps/web/tests/browser/capability.e2e.ts) · 3 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 174 | `compares like benchmarks, enforces app access and restores both choices` | Verifies Untested tier-matched Direct API switches, rejected benchmark drop (`-8.58 pp`), 3 comparison options, step order, and persisted app/strategy choices. |
| 175 | `keeps unconfirmed routing out of savings and lets a visitor review it without a full switch` | A pilot contributes $0 until confirmation. An editor restriction removes an incompatible route. |
| 176 | `shows native scores and benchmark sources for each additional workload` | Changing tasks replaces the rating and evidence link together. |

### Estimator interactions

[apps/web/tests/browser/estimator.e2e.ts](apps/web/tests/browser/estimator.e2e.ts) · 6 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 177 | `only tagging changes when the delay share changes` | Verifies no inline breakdown on `/`, Quality of work card on `#estimate`, clickable modal charts, Cards/Details views, and expanded options on `/breakdown`. |
| 178 | `preserves incomplete rows across reload, handles invalid values and resets` | Duplicate and reload a blank row, then reset. Retain blanks, show bounds and restore sample |
| 179 | `separates the pilot and resolves legacy versions` | Confirm pilot, choose legacy Flash, require frontier. Route 30,000, resolve alias and suppress blocked totals |
| 180 | `survives disabled local storage` | Simulate unavailable local storage. Warn, keep in-session calculations working, and preserve edits when navigating to `/breakdown`. |
| 181 | `explains why 50,000 batched requests should move online` | Online hit rate exceeds batch hit rate. Explain moving 50,000 online and $49.50 to $34.00 change |
| 182 | `shows task-specific evidence and labels inferred tiers` | Expands comparisons and hosted evidence, tests traffic-pattern (`burst`) cache hit suggestions, and verifies catalog freshness footer notes. |

### Guided scenario review

[apps/web/tests/browser/guided.e2e.ts](apps/web/tests/browser/guided.e2e.ts) · 10 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 183 | `estimates a routine locally and only transfers the reviewed middle scenario` | The default stays Middle. Three hours daily becomes 900 calls and $19.44 without an intake request. |
| 184 | `preserves a combined session total, supports corrections and protects manual work` | Editing call counts keeps 62,000 tokens. Cancel and transfer both protect existing work. |
| 185 | `uses validated AI hints once and refuses an unsupported model claim` | An ungrounded model stays unresolved despite a usable task hint. |
| 186 | `keeps the local questions available after a budget rejection` | A budget rejection leaves local estimation available. |
| 187 | `lets incomplete AI drafts try the guide without losing precise edits` | Switching paths preserves unfinished manual work. |
| 188 | `asks how often each customer chats and discards that basis when switching activities` | 500 customers require an activity frequency. A change of unit clears the previous count. |
| 189 | `reviews individual volume before converting chats to requests` | 100 × 12 yields 1,200 chats and 3,600 API calls. |
| 190 | `uses the selected Low scenario for the bill and editable rows` | The low case transfers 120 calls with 2,480 input tokens each. |
| 191 | `uses the selected High scenario for the bill and editable rows` | The high case transfers 120 calls with 9,920 input tokens each and retains sub-cent precision. |
| 192 | `prices five calls per half-hour and preserves a whole month's token budget` | 30 minutes daily means 150 calls. Summing the resulting rows recovers 62,000 tokens. |

### AI review interactions

[apps/web/tests/browser/intake.e2e.ts](apps/web/tests/browser/intake.e2e.ts) · 10 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 193 | `requires review of every row and appends only after explicit confirmation` | Review multi-row suggestion with an ambiguous model. Preserve original until all rows are valid and confirmed |
| 194 | `cancel preserves manual edits, exact resubmission reuses the draft and reset clears it` | Cancel and resubmit identical text. Manual edit preserved, draft reused, reset clears cache |
| 195 | `uses the explicit daily count in the reviewed draft and final bill` | Review 120 daily chats. 3,650 monthly and $41.55 bill |
| 196 | `leaves a negated model and its host unselected` | Provider selects negated model. No preselected excluded model |
| 197 | `requires an explicit host and hosted model for shared Flash names` | Ambiguous Flash, then choose Together. Explicit host required, $43.20 current cost |
| 198 | `shows the original annual volume and the effect of the user's monthly choice` | Four yearly requests, choose one monthly. Show 0.333 average and twelve projected annual requests |
| 199 | `explains a timeout and preserves even unfinished manual entries` | Timeout with unfinished field. Show timeout, retain name and blank tokens |
| 200 | `replaces untouched examples by default after review` | Confirm with unedited sample. Default to replacing both examples |
| 201 | `keeps manual work alongside a confirmed draft and drops only untouched examples` | Mix sample and personal edits. Retain personal row, drop untouched example |
| 202 | `keeps an untouched sample replaceable through numeric focus and blur` | Tab through grouped volume. No saved edit, reviewed row replaces sample |

### Navigation and layout

[apps/web/tests/browser/navigation.e2e.ts](apps/web/tests/browser/navigation.e2e.ts) · 3 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 203 | `keeps the estimate within reach while editing on a narrow screen` | Jump to estimate and back, tighten quality. Focus follows navigation, show increase then current bill only |
| 204 | `recovers a collapsed advanced error and focuses a newly added workload` | Hide invalid cache choice, then add row. Reveal and focus checkbox, then new name |
| 205 | `keeps long amounts legible and chart rows aligned on small screens` | Mix one billion requests and fractional savings. Keep $272,435,250.024 legible, align chart and avoid overflow |

### Sharing and delivery

[apps/web/tests/browser/reports.e2e.ts](apps/web/tests/browser/reports.e2e.ts) · 10 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 206 | `offers a call or alerts without bundling consent` | Exercise both extremes of savings. Call and alerts remain separate opt-ins |
| 207 | `checks contact availability before collecting private details` | Check availability before asking for details. Unavailable services give an honest fallback |
| 208 | `retains a saved link and retries only the failed step` | Simulate failed contact after save. Reuse saved link and retry only failed action |
| 209 | `saves privately, renders crawler metadata and forks a report without changing the original` | Save, capture contact, inspect crawler HTML, card and fork. No private fields, 1200 × 630 PNG, original and local inputs unchanged |
| 210 | `ignores a late save response after reopening email` | Close during save and reopen. Old success cannot change the new form |
| 211 | `ignores a late contact response after reopening email` | Close during contact and reopen. Old contact cannot complete the new form |
| 212 | `ignores a late failure response after reopening email` | Close during a failing request and reopen. Old error cannot appear in the new form |
| 213 | `isolates private API traffic and keeps the manual estimator usable without provider keys` | Real compiled API without provider keys. Restrict origin, return 503 for intake and preserve $169.92 manual result |
| 214 | `rechecks contact readiness once when the store recovers` | A negative probe followed by a positive one exposes the email field only after confirmation. Exactly two GETs. |
| 215 | `rechecks contact readiness once when the store stays offline` | Two negative probes leave private fields hidden, display the fallback and stop. No POST. |

### Currency conversion and full-page breakdown

[apps/web/tests/browser/currency-and-breakdown.e2e.ts](apps/web/tests/browser/currency-and-breakdown.e2e.ts) · 2 cases

| ID | Test | What it checks |
| ---: | --- | --- |
| 216 | `converts estimates with forex rates and navigates to full-page breakdown` | Switch currency to INR, persist across reload, inspect full-width `/breakdown` and edit workload back on `/` |
| 217 | `reverts to USD and surfaces an alert when exchange-rate retrieval fails` | Simulate `/api/forex` 500 failure. Reverts selected code to `USD`, preserves USD totals, and alerts cleanly. |

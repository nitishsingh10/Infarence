# Verification and test inventory

## Reproduce the run

On 2026-12-23 a clean worktree at `df8c5e3` with Node 24.11.1 and a disposable PostgreSQL 17 instance passed **129 Vitest cases across 13 files** and **27 Chromium scenarios across four files**, each run on desktop and phone. That makes 156 case definitions after parameter expansion and **183 executions**. No cases were skipped. These are local results. No live Groq generation, inbox delivery or deployed Lighthouse score is implied.

1. From the root, run `npm ci` using Node 24 and npm. Use a new local PostgreSQL database with a user allowed to create and drop schemas. Set `TEST_DATABASE_URL` in the test shell to that database on `localhost` or `127.0.0.1`. Never use a production database. Keep provider credentials unset.
2. Run `npm run check`. This runs Prettier in check mode, ESLint, TypeScript for all workspaces, Vitest and production builds. To run Vitest alone use `npm test`. For one file use `npx vitest run packages/engine/tests/plans.test.ts`. Add `-t "no double counting"` to narrow by title.
3. Run `npx playwright install --only-shell chromium`. On a fresh Linux machine use `npx playwright install --with-deps --only-shell chromium`. After both builds use `npm run test:browser -w @infarence/web`. Append `-- --project phone` or `-- --project desktop` for one profile. To focus on the estimator append `-- estimator.e2e.ts` instead.
4. Leave ports 3197 and 4197 free. [Playwright](apps/web/playwright.config.ts) starts the production frontend and, with the test database set, [an isolated compiled Express service](apps/api/tests/reports/browser-fixture.ts). The fixture migrates a random schema twice, checks all five tables and drops that schema on shutdown. Without the variable, database-dependent checks are skipped. A shortened run cannot establish the totals above.

[GitHub Actions](.github/workflows/ci.yml) runs on pushes to main and pull requests. It provisions PostgreSQL 17, installs from the lockfile, checks formatting, lint and types, runs tests and builds, then installs Chromium and runs both profiles. Supertest exercises Express routing. Injected transports and Playwright interception cover external failures without real email or LLM charges. The desktop viewport starts at 1366 × 900 and touch mode at 390 × 844. Some checks resize to 320 or 768 pixels.

## Where to start

- **Cost engine** — Cases 50, 51, 52, 54 and 56 isolate billing rules. Cases 58–60 guard against missing an intermediate batch split when cache hits round down.
- **No double counting** — Case 115 uses controlled rates. A $100 bill falls to $60 after switching and $50 after batching. The new prefix is too short for a cache hit. The $10 commitment comes after the $50 saving.
- **LLM validation** — Cases 79 and 89 check unresolved fields and identity leakage. Cases 103–114 reject one bad row even when a neighboring row is valid.
- **Concurrency and privacy** — Case 9 races independent pools for the last budget slot. Cases 30–35 cover private storage, duplicate sends, unavailable databases and rate limits. Case 152 checks public HTML, JSON and the social image.
- **Regression policy** — Recreate arithmetic errors with a small independent calculation. Recreate UI failures with the original interaction order, including delayed responses after reopening a dialog. Keep provider output controllable so rare errors can be reproduced.

## Inventory

IDs below identify test cases in this document. Each table links to its source. Repeated titles represent separate inputs to a parameterized test. The last four tables run once per browser profile. All paths are relative to the repository root.

### Express estimate routes

[apps/api/tests/app.test.ts](apps/api/tests/app.test.ts)

| ID | Test name | File | Feature | Scenario | Expected behavior |
| ---: | --- | --- | --- | --- | --- |
| 1 | `reports health without requiring credentials` | [app.test.ts](apps/api/tests/app.test.ts) | API | No keys configured | GET /health returns ok |
| 2 | `recomputes line items using server rates and sends exact decimal strings` | [app.test.ts](apps/api/tests/app.test.ts) | API | 100,000 calls with 1,200 in and 300 out | $90 input and $135 output in exact nanodollars |
| 3 | `rejects client-supplied totals` | [app.test.ts](apps/api/tests/app.test.ts) | API | Submit a computed total | 400 before pricing |
| 4 | `identifies the invalid field` | [app.test.ts](apps/api/tests/app.test.ts) | API | Negative input length | Error identifies inputTokens |
| 5 | `keeps malformed request contents out of errors` | [app.test.ts](apps/api/tests/app.test.ts) | API | Broken JSON with private text | 400 without reflecting content |
| 6 | `caps JSON body size` | [app.test.ts](apps/api/tests/app.test.ts) | API | Body over 4 KiB | 413 |
| 7 | `returns exact aggregate amounts and separates commitment` | [app.test.ts](apps/api/tests/app.test.ts) | API | Two sample workloads | $1,270 baseline, $25 tagging winner and no-store header |
| 8 | `rejects invented discounts outside the bounds and extra result fields` | [app.test.ts](apps/api/tests/app.test.ts) | API | Invalid discount or injected result | 400 with row/field details |

### Shared AI budget

[apps/api/tests/intake/guard.test.ts](apps/api/tests/intake/guard.test.ts)

| ID | Test name | File | Feature | Scenario | Expected behavior |
| ---: | --- | --- | --- | --- | --- |
| 9 | `serializes concurrent reservations across pools, caps IP attempts and rolls over at UTC midnight` | [guard.test.ts](apps/api/tests/intake/guard.test.ts) | **Admission** | Twelve callers compete for one remaining slot across pools | One admitted, eleven denied. Same IP gets five slots per minute. UTC rollover and expiry block dispatch |

### Groq request handling

[apps/api/tests/intake/router.test.ts](apps/api/tests/intake/router.test.ts)

| ID | Test name | File | Feature | Scenario | Expected behavior |
| ---: | --- | --- | --- | --- | --- |
| 10 | `books first, sends one strict request, returns only the validated draft` | [router.test.ts](apps/api/tests/intake/router.test.ts) | Intake API | Inject an instruction in a valid description | Reserve first, issue one strict request and return sanitized fields |
| 11 | `withholds a copied identity before returning a multi-workload draft to the browser` | [router.test.ts](apps/api/tests/intake/router.test.ts) | Intake API | Provider repeats the first workload’s ID | Second workload remains unresolved |
| 12 | `rejects invalid submissions before admission and keeps the version probe free` | [router.test.ts](apps/api/tests/intake/router.test.ts) | Intake API | Probe version or send foreign origin, blanks, extra keys or overlong text | No reservation and no model call |
| 13 | `blocks rate before dispatch` | [router.test.ts](apps/api/tests/intake/router.test.ts) | Intake API | Minute allowance consumed | Return rate without sending |
| 14 | `blocks budget before dispatch` | [router.test.ts](apps/api/tests/intake/router.test.ts) | Intake API | Daily allowance consumed | Return budget without sending |
| 15 | `blocks rollover before dispatch` | [router.test.ts](apps/api/tests/intake/router.test.ts) | Intake API | Last minute of UTC day | Return rollover without sending |
| 16 | `blocks unverified before dispatch` | [router.test.ts](apps/api/tests/intake/router.test.ts) | Intake API | Price or admission uncertain | Return unverified without sending |
| 17 | `fails closed without a key or when a reservation is uncertain` | [router.test.ts](apps/api/tests/intake/router.test.ts) | Intake API | Missing key or thrown reservation error | 503 and zero provider requests |
| 18 | `handles invalid_output without retry` | [router.test.ts](apps/api/tests/intake/router.test.ts) | Intake API | Broken completion JSON | 502 invalid_output, one attempt |
| 19 | `handles invalid_output without retry` | [router.test.ts](apps/api/tests/intake/router.test.ts) | Intake API | Row contains savings | 502 invalid_output, one attempt |
| 20 | `handles invalid_output without retry` | [router.test.ts](apps/api/tests/intake/router.test.ts) | Intake API | Truncated finish reason | 502 invalid_output, one attempt |
| 21 | `handles invalid_output without retry` | [router.test.ts](apps/api/tests/intake/router.test.ts) | Intake API | Old inferred list instead of flags | 502 invalid_output, one attempt |
| 22 | `handles invalid_output without retry` | [router.test.ts](apps/api/tests/intake/router.test.ts) | Intake API | Extra price flag | 502 invalid_output, one attempt |
| 23 | `handles invalid_output without retry` | [router.test.ts](apps/api/tests/intake/router.test.ts) | Intake API | Null preference marked inferred | 502 invalid_output, one attempt |
| 24 | `handles invalid_output without retry` | [router.test.ts](apps/api/tests/intake/router.test.ts) | Intake API | Groq 400 json_validate_failed | 502 invalid_output, rejected text withheld |
| 25 | `handles provider without retry` | [router.test.ts](apps/api/tests/intake/router.test.ts) | Intake API | Other upstream 400 | 502 provider, one attempt |
| 26 | `handles provider_limit without retry` | [router.test.ts](apps/api/tests/intake/router.test.ts) | Intake API | Upstream 429 | 502 provider_limit, one attempt |
| 27 | `handles provider without retry` | [router.test.ts](apps/api/tests/intake/router.test.ts) | Intake API | Upstream 500 | 502 provider, one attempt |
| 28 | `keeps one reservation when the provider times out` | [router.test.ts](apps/api/tests/intake/router.test.ts) | Intake API | Stalled provider transport | Abort and retain the single reservation |

### Report persistence and privacy

[apps/api/tests/reports/router.test.ts](apps/api/tests/reports/router.test.ts)

| ID | Test name | File | Feature | Scenario | Expected behavior |
| ---: | --- | --- | --- | --- | --- |
| 29 | `rejects untrusted origins, oversized requests and unavailable storage` | [router.test.ts](apps/api/tests/reports/router.test.ts) | Report API | Wrong origin, large body or missing store | 403, 413 or unavailable without persisting |
| 30 | `recomputes, deduplicates and reads a privacy-filtered report after edits` | [router.test.ts](apps/api/tests/reports/router.test.ts) | Report API | Replay a save, then change its input | Stable ID on replay, conflict on change, only allowed snapshot fields readable |
| 31 | `stores a private lead before delivery and retries failures with one stable key` | [router.test.ts](apps/api/tests/reports/router.test.ts) | Report API | Simulate failure then concurrent resubmission | One private lead, stable mail key and terminal acceptance |
| 32 | `never claims delivery without a configured mailer and rejects invalid contacts` | [router.test.ts](apps/api/tests/reports/router.test.ts) | Report API | No mailer or invalid contact | Reject bad inputs, distinguish unavailable from unrequested email |
| 33 | `bounds readiness while waiting for a pool slot and recovers after release` | [router.test.ts](apps/api/tests/reports/router.test.ts) | Report API | Exhaust the pool and issue parallel probes | One bounded pending query and readiness recovers |
| 34 | `limits concurrent contact attempts by network and operation` | [router.test.ts](apps/api/tests/reports/router.test.ts) | Report API | Race requests from one network | Five contacts admitted, saves and other IPs independent |
| 35 | `reports unavailable when the configured database refuses connections` | [router.test.ts](apps/api/tests/reports/router.test.ts) | Report API | Connection refused with mail configured | Both availability flags false, no mail |

### Number formatting

[apps/web/tests/display.test.ts](apps/web/tests/display.test.ts)

| ID | Test name | File | Feature | Scenario | Expected behavior |
| ---: | --- | --- | --- | --- | --- |
| 36 | `finds a common precision for sub-cent workloads instead of adding rounded prices` | [display.test.ts](apps/web/tests/display.test.ts) | Display | Two $0.006 rows | Display $0.012 total and $0.006 lines |
| 37 | `formats small charges and negative changes without floating-point conversion` | [display.test.ts](apps/web/tests/display.test.ts) | Display | Tiny, negative and zero amounts | Preserve smallest unit, minus sign and cents |
| 38 | `reconciles visible technical and optional amounts separately` | [display.test.ts](apps/web/tests/display.test.ts) | Display | Technical estimate plus optional offer | Displayed amounts reconcile separately |
| 39 | `distinguishes blank, invalid and grouped counts from zero` | [display.test.ts](apps/web/tests/display.test.ts) | Display | Blank, zero, grouped and malformed strings | Missing, 0, parsed integer or NaN respectively |

### Local editor storage

[apps/web/tests/drafts.test.ts](apps/web/tests/drafts.test.ts)

| ID | Test name | File | Feature | Scenario | Expected behavior |
| ---: | --- | --- | --- | --- | --- |
| 40 | `round trips multiple rows and their assumptions` | [drafts.test.ts](apps/web/tests/drafts.test.ts) | Drafts | Serialize and reload multiple drafts | All fields survive |
| 41 | `preserves blanks and identifies the affected row` | [drafts.test.ts](apps/web/tests/drafts.test.ts) | Drafts | One unfinished row | Keep blanks and associate validation with the row |
| 42 | `rejects corrupt or enriched storage` | [drafts.test.ts](apps/web/tests/drafts.test.ts) | Drafts | Malformed or extra stored data | Reject restoration |
| 43 | `restores sample provenance without sending it to the engine` | [drafts.test.ts](apps/web/tests/drafts.test.ts) | Drafts | Sample metadata round trip | Local flag survives, engine projection excludes it |
| 44 | `recognizes original samples in older local drafts` | [drafts.test.ts](apps/web/tests/drafts.test.ts) | Drafts | Legacy rows without flags | Recognize unchanged samples in place |

### Private draft reuse

[apps/web/tests/intake-client.test.ts](apps/web/tests/intake-client.test.ts)

| ID | Test name | File | Feature | Scenario | Expected behavior |
| ---: | --- | --- | --- | --- | --- |
| 45 | `reuses only identical, version-matched data in one session for under 30 minutes` | [intake-client.test.ts](apps/web/tests/intake-client.test.ts) | Session | Reuse a draft while changing text, time or version | Hit only before expiry with matching digest |
| 46 | `clears the cache after reload even when the user never asks for a second draft` | [intake-client.test.ts](apps/web/tests/intake-client.test.ts) | Session | Reload with a cached draft | Clear at original deadline even without a second request |
| 47 | `disables extraction on a public site without a secure API origin` | [intake-client.test.ts](apps/web/tests/intake-client.test.ts) | Session | Public host with missing or insecure API | No paid request |
| 48 | `does not store invalid output` | [intake-client.test.ts](apps/web/tests/intake-client.test.ts) | Session | Invalid extraction | No cached result |
| 49 | `keeps unresolved periods, model, and token counts blank and preserves explicit zeroes` | [intake-client.test.ts](apps/web/tests/intake-client.test.ts) | Session | Unknown quantities and explicit zero | Review shows blanks and keeps zero |

### Billing and allocation

[packages/engine/tests/billing.test.ts](packages/engine/tests/billing.test.ts)

| ID | Test name | File | Feature | Scenario | Expected behavior |
| ---: | --- | --- | --- | --- | --- |
| 50 | `bills 500 requests online and 500 in batch` | [billing.test.ts](packages/engine/tests/billing.test.ts) | **Billing** | Half of 1,000 requests can wait | $1.50 split and $0.65 in the batch cache variant |
| 51 | `keeps warm online traffic when batching loses reuse` | [billing.test.ts](packages/engine/tests/billing.test.ts) | **Billing** | 90% online hits | Zero batched, $0.34 total |
| 52 | `rejects costly writes and forces a cold start` | [billing.test.ts](packages/engine/tests/billing.test.ts) | **Billing** | Low hits then nominal 100% hits | Avoid costly writes and charge at least one cold prefix |
| 53 | `rejects invalid percentages, context, missing numbers and injected savings` | [billing.test.ts](packages/engine/tests/billing.test.ts) | Billing | Out-of-range or injected row fields | Reject bad rows and accept valid controls |
| 54 | `uses whole-request long pricing and separate peak assumptions` | [billing.test.ts](packages/engine/tests/billing.test.ts) | **Billing** | Haiku around 100,000 inputs and DeepSeek time mix | Apply correct whole-request band and weighted rate |
| 55 | `skips expensive storage, including when there is only one request` | [billing.test.ts](packages/engine/tests/billing.test.ts) | Billing | Storage exceeds reuse benefit | Prefer plain processing even for a single request |
| 56 | `charges the unique suffix and output once on cache hits` | [billing.test.ts](packages/engine/tests/billing.test.ts) | **Billing** | Partially repeated prompt | Bill suffix and output once with correct prefix reads and writes |
| 57 | `keeps an existing warm cache in the baseline` | [billing.test.ts](packages/engine/tests/billing.test.ts) | Billing | Existing online caching | $0.34 baseline with no new saving |
| 58 | `retains the two-request optimum when a third request can wait` | [billing.test.ts](packages/engine/tests/billing.test.ts) | Billing | Raise delay from 20% to 30% for ten requests | Two batches remain optimal at $0.0124 |
| 59 | `matches every feasible split and never costs more as delay tolerance grows` | [billing.test.ts](packages/engine/tests/billing.test.ts) | Billing | Sweep delay from 0 to 100 against exhaustive enumeration | Equal minimum at every setting and no increase |
| 60 | `finds an intermediate optimum at billion-request scale` | [billing.test.ts](packages/engine/tests/billing.test.ts) | Billing | One billion requests and 50% tolerance | 499,999,998 batched with fewer than 20 evaluations |

### Catalog and evidence

[packages/engine/tests/catalog.test.ts](packages/engine/tests/catalog.test.ts)

| ID | Test name | File | Feature | Scenario | Expected behavior |
| ---: | --- | --- | --- | --- | --- |
| 61 | `keeps versions, primary sources and explicit task assessments together` | [catalog.test.ts](packages/engine/tests/catalog.test.ts) | Catalog | Inspect all catalog IDs and task profiles | Unique IDs, six hosts and HTTPS evidence links |
| 62 | `maps only verified DeepSeek aliases to one billable model` | [catalog.test.ts](packages/engine/tests/catalog.test.ts) | Catalog | Try legacy direct and hosted names | Only approved aliases resolve directly, two direct entries |
| 63 | `treats extraction and tool orchestration differently` | [catalog.test.ts](packages/engine/tests/catalog.test.ts) | Catalog | Luna extraction versus agents | Levels 2 and 0, unknown models score 0 |
| 64 | `distinguishes direct evidence from inferred fit and missing support` | [catalog.test.ts](packages/engine/tests/catalog.test.ts) | Catalog | Inspect evidence and copied profiles | Separate guidance, benchmark, indirect and unverified |

### Single-model calculation

[packages/engine/tests/index.test.ts](packages/engine/tests/index.test.ts)

| ID | Test name | File | Feature | Scenario | Expected behavior |
| ---: | --- | --- | --- | --- | --- |
| 65 | `matches the hand calculation for 100,000 requests` | [index.test.ts](packages/engine/tests/index.test.ts) | Legacy | 120M input and 30M output tokens | $225 total |
| 66 | `keeps fractions of a cent until display` | [index.test.ts](packages/engine/tests/index.test.ts) | Legacy | A very small call | 5,250 nanodollars retained |
| 67 | `charges only for input when there is no output` | [index.test.ts](packages/engine/tests/index.test.ts) | Legacy | No generated tokens | Only input charged |
| 68 | `accepts a known zero volume and rejects missing volume` | [index.test.ts](packages/engine/tests/index.test.ts) | Legacy | Zero versus omitted request count | Zero costs nothing, missing rejected |
| 69 | `accepts the exact context and output limits at maximum volume` | [index.test.ts](packages/engine/tests/index.test.ts) | Legacy | Maximum count at exact context and output boundaries | Exact 780,000,000,000,000,000 nanodollars |
| 70 | `rejects invalid or untrusted fields {"inputTokens":0}` | [index.test.ts](packages/engine/tests/index.test.ts) | Legacy | {"inputTokens":0} | Reject legacy workload before pricing |
| 71 | `rejects invalid or untrusted fields {"inputTokens":399701}` | [index.test.ts](packages/engine/tests/index.test.ts) | Legacy | {"inputTokens":399701} | Reject legacy workload before pricing |
| 72 | `rejects invalid or untrusted fields {"outputTokens":128001}` | [index.test.ts](packages/engine/tests/index.test.ts) | Legacy | {"outputTokens":128001} | Reject legacy workload before pricing |
| 73 | `rejects invalid or untrusted fields {"monthlyRequests":-1}` | [index.test.ts](packages/engine/tests/index.test.ts) | Legacy | {"monthlyRequests":-1} | Reject legacy workload before pricing |
| 74 | `rejects invalid or untrusted fields {"monthlyRequests":1000000001}` | [index.test.ts](packages/engine/tests/index.test.ts) | Legacy | {"monthlyRequests":1000000001} | Reject legacy workload before pricing |
| 75 | `rejects invalid or untrusted fields {"outputTokens":0.5}` | [index.test.ts](packages/engine/tests/index.test.ts) | Legacy | {"outputTokens":0.5} | Reject legacy workload before pricing |
| 76 | `rejects invalid or untrusted fields {"provider":"Other"}` | [index.test.ts](packages/engine/tests/index.test.ts) | Legacy | {"provider":"Other"} | Reject legacy workload before pricing |
| 77 | `rejects invalid or untrusted fields {"model":"unknown"}` | [index.test.ts](packages/engine/tests/index.test.ts) | Legacy | {"model":"unknown"} | Reject legacy workload before pricing |
| 78 | `rejects invalid or untrusted fields {"price":0}` | [index.test.ts](packages/engine/tests/index.test.ts) | Legacy | {"price":0} | Reject legacy workload before pricing |

### LLM output validation

[packages/engine/tests/intake.test.ts](packages/engine/tests/intake.test.ts)

| ID | Test name | File | Feature | Scenario | Expected behavior |
| ---: | --- | --- | --- | --- | --- |
| 79 | `retains inferred fields and withholds ambiguous model and volume choices` | [intake.test.ts](packages/engine/tests/intake.test.ts) | **Validation** | Known model and a GPT-4-class job | Retain inferred flags and zeroes, withhold unknown ID and volume |
| 80 | `keeps a single workload's model and recovers an explicit daily period` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Model and daily volume in different sentences | Retain exact ID and daily unit |
| 81 | `prefers every day over provider period unknown` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Provider period unknown for 120 chats every day | Day wins, 3,650 monthly, stable on revalidation |
| 82 | `prefers every day over provider period day` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Provider period day for 120 chats every day | Day wins, 3,650 monthly, stable on revalidation |
| 83 | `prefers every day over provider period week` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Provider period week for 120 chats every day | Day wins, 3,650 monthly, stable on revalidation |
| 84 | `prefers every day over provider period month` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Provider period month for 120 chats every day | Day wins, 3,650 monthly, stable on revalidation |
| 85 | `prefers every day over provider period year` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Provider period year for 120 chats every day | Day wins, 3,650 monthly, stable on revalidation |
| 86 | `resolves periods per workload and withholds conflicting units` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Weekly and monthly rows or conflicting period cues | 520 and 120 monthly, conflicts unresolved |
| 87 | `leaves unclear volume descriptions for manual review` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Alternative or uncertain units | Leave period unknown |
| 88 | `never rounds away annual requests or silently creates extra ones` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Nonintegral annual, weekly and daily averages | Leave fractions blank, preserve exact monthly integers |
| 89 | `grounds the model and inferred host in the same passage as each workload` | [intake.test.ts](packages/engine/tests/intake.test.ts) | **Validation** | Support and tagging with copied ID, reordered rows | Only the support passage validates that ID |
| 90 | `accepts repeated literals in distinct workloads but refuses to share one passage` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Repeated literal versus two claims on one passage | Accept separate evidence, clear shared claims |
| 91 | `does not resolve an invented mention or fill missing identity` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Invented quote or missing identity | No invented model, retain only actual hints |
| 92 | `accepts only the affirmed model in Support uses GPT-6 Luna, not GPT-5.4 mini.` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Direct contrast | Keep Luna and withhold the excluded mini |
| 93 | `accepts only the affirmed model in Support does not use GPT-5.4 mini but uses GPT-6 Luna.` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Active denial | Keep Luna and withhold the excluded mini |
| 94 | `accepts only the affirmed model in Support doesn’t use GPT-5.4 mini, it uses GPT-6 Luna.` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Contraction | Keep Luna and withhold the excluded mini |
| 95 | `accepts only the affirmed model in Support uses GPT-6 Luna instead of GPT-5.4 mini.` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Instead of | Keep Luna and withhold the excluded mini |
| 96 | `accepts only the affirmed model in Support uses GPT-6 Luna rather than GPT-5.4 mini.` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Rather than | Keep Luna and withhold the excluded mini |
| 97 | `accepts only the affirmed model in GPT-5.4 mini is not used for support, GPT-6 Luna is.` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Passive denial | Keep Luna and withhold the excluded mini |
| 98 | `handles negation separately in each workload` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Negation across two passages | Apply exclusion to its own workload |
| 99 | `requires independent host evidence for a DeepSeek suggestion` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Direct host suggested without separate evidence | Require independent hosting cue |
| 100 | `requires independent host evidence for a Together AI suggestion` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Together suggested without separate evidence | Require independent hosting cue |
| 101 | `keeps hosting evidence local and preserves direct Flash aliases` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Mix hosting cues and legacy Flash ID | Keep each host local and accept the direct alias |
| 102 | `requires a complete model phrase even when the extractor supplies a shorter quote` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | Partial family, path or version strings | Reject substrings but accept a separate exact phrase |
| 103 | `rejects untrusted output {"model":"unknown"}` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | {"model":"unknown"} | Reject the entire multi-row draft |
| 104 | `rejects untrusted output {"provider":"Google"}` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | {"provider":"Google"} | Reject the entire multi-row draft |
| 105 | `rejects untrusted output {"prefix":-1}` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | {"prefix":-1} | Reject the entire multi-row draft |
| 106 | `rejects untrusted output {"delay":101}` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | {"delay":101} | Reject the entire multi-row draft |
| 107 | `rejects untrusted output {"requests":1.5}` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | {"requests":1.5} | Reject the entire multi-row draft |
| 108 | `rejects untrusted output {"inputTokens":0}` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | {"inputTokens":0} | Reject the entire multi-row draft |
| 109 | `rejects untrusted output {"price":0}` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | {"price":0} | Reject the entire multi-row draft |
| 110 | `rejects untrusted output {"tier":2}` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | {"tier":2} | Reject the entire multi-row draft |
| 111 | `rejects untrusted output {"savings":500}` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | {"savings":500} | Reject the entire multi-row draft |
| 112 | `rejects untrusted output {"recommendation":"switch"}` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | {"recommendation":"switch"} | Reject the entire multi-row draft |
| 113 | `rejects untrusted output {"inferred":["price"]}` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | {"inferred":["price"]} | Reject the entire multi-row draft |
| 114 | `rejects untrusted output {}` | [intake.test.ts](packages/engine/tests/intake.test.ts) | Validation | task is undefined (omitted in JSON) | Reject the entire multi-row draft |

### Plan selection and attribution

[packages/engine/tests/plans.test.ts](packages/engine/tests/plans.test.ts)

| ID | Test name | File | Feature | Scenario | Expected behavior |
| ---: | --- | --- | --- | --- | --- |
| 115 | `reconciles $100 → $60 → $50 with no double counting and a separate $10 commitment` | [plans.test.ts](packages/engine/tests/plans.test.ts) | **Optimizer** | $100 baseline, $60 switch, $50 batch and ineligible prefix | $40 switch + $10 batch, zero route/cache, $600 annual, $40 after commitment |
| 116 | `conserves integer requests and never credits both routing and switching` | [plans.test.ts](packages/engine/tests/plans.test.ts) | Optimizer | Compare unconfirmed pilot and confirmed 30% route | Keep pilot separate, allocate 70,003 + 30,000 and zero switch credit |
| 117 | `does not resell existing discounts or stack the commercial offer` | [plans.test.ts](packages/engine/tests/plans.test.ts) | Optimizer | Original negotiated rates or existing batch | No repeated discount, no invented saving |
| 118 | `preserves negative changes and blocks incomplete totals` | [plans.test.ts](packages/engine/tests/plans.test.ts) | Optimizer | Force a higher floor with and without switch permission | Show $40 increase or withhold aggregate |
| 119 | `filters context, output, and incompatible batch cache rates` | [plans.test.ts](packages/engine/tests/plans.test.ts) | Optimizer | Narrow replacement or incompatible reuse | Exclude oversize options and suppress batch reads |
| 120 | `sums before rounding and changes only tagging when delay tolerance changes` | [plans.test.ts](packages/engine/tests/plans.test.ts) | Optimizer | Compare live-only tagging against sample | Support unchanged, $25 delta and exact reconciliation |
| 121 | `uses strict thresholds without rounding` | [plans.test.ts](packages/engine/tests/plans.test.ts) | Optimizer | One unit around $50 and $1,000 | Alerts below, ordinary at both boundaries, call above |
| 122 | `applies commitment to only the new destination of a mixed-rate route` | [plans.test.ts](packages/engine/tests/plans.test.ts) | Optimizer | Mixed route with negotiated original rate | Apply 20% only to new eligible spend |
| 123 | `shows negative switching value when losing a negotiated rate` | [plans.test.ts](packages/engine/tests/plans.test.ts) | Optimizer | Switch sacrifices negotiated discount | −$5 switch plus $10 batch equals $5 saved |
| 124 | `deduplicates hosts in the comparison while pricing both endpoints` | [plans.test.ts](packages/engine/tests/plans.test.ts) | Optimizer | Same Flash family at two hosts | Evaluate both, show one full-model alternative |
| 125 | `explains the $49.50 to $34.00 reversal using the actual batch counts` | [plans.test.ts](packages/engine/tests/plans.test.ts) | Optimizer | Warm cache beats 50,000 batches | Recommend moving them online and explain $15.50 saving |
| 126 | `distinguishes a batch increase from unchanged batch volume` | [plans.test.ts](packages/engine/tests/plans.test.ts) | Optimizer | Increased batch versus equal batch volume | Describe 30,000 moving to batch or prefix reuse respectively |

### Snapshot contracts

[packages/engine/tests/reports.test.ts](packages/engine/tests/reports.test.ts)

| ID | Test name | File | Feature | Scenario | Expected behavior |
| ---: | --- | --- | --- | --- | --- |
| 127 | `returns only allowed inputs and exact frozen amounts` | [reports.test.ts](packages/engine/tests/reports.test.ts) | Snapshot | Serialize and restore a snapshot | No private labels, exact $534.92 saving |
| 128 | `reads retired IDs without repricing and retains missing plans` | [reports.test.ts](packages/engine/tests/reports.test.ts) | Snapshot | Load a historical model and an infeasible plan | Preserve old version, retired ID and missing winner |
| 129 | `separates report inputs from consent and private fields` | [reports.test.ts](packages/engine/tests/reports.test.ts) | Snapshot | Inject totals or private data into a report | Reject extras, normalize contact email and require intent |

### Estimator interactions

[apps/web/tests/browser/estimator.e2e.ts](apps/web/tests/browser/estimator.e2e.ts)

| ID | Test name | File | Feature | Scenario | Expected behavior |
| ---: | --- | --- | --- | --- | --- |
| 130 | `only tagging changes when the delay share changes` | [estimator.e2e.ts](apps/web/tests/browser/estimator.e2e.ts) | Editor | Remove delay tolerance and inspect evidence | Tagging doubles to $50, support unchanged, Edit focuses name |
| 131 | `preserves incomplete rows across reload, handles invalid values and resets` | [estimator.e2e.ts](apps/web/tests/browser/estimator.e2e.ts) | Editor | Duplicate and reload a blank row, then reset | Retain blanks, show bounds and restore sample |
| 132 | `separates the pilot and resolves legacy versions` | [estimator.e2e.ts](apps/web/tests/browser/estimator.e2e.ts) | Editor | Confirm pilot, choose legacy Flash, require frontier | Route 30,000, resolve alias and suppress blocked totals |
| 133 | `survives disabled local storage` | [estimator.e2e.ts](apps/web/tests/browser/estimator.e2e.ts) | Editor | Simulate unavailable local storage | Warn and keep in-memory estimation working |
| 134 | `explains why 50,000 batched requests should move online` | [estimator.e2e.ts](apps/web/tests/browser/estimator.e2e.ts) | Editor | Online hit rate exceeds batch hit rate | Explain moving 50,000 online and $49.50 to $34.00 change |
| 135 | `shows task-specific evidence and labels inferred tiers` | [estimator.e2e.ts](apps/web/tests/browser/estimator.e2e.ts) | Editor | Expand comparisons and hosted evidence | Show direct guidance and label indirect evidence |

### AI review interactions

[apps/web/tests/browser/intake.e2e.ts](apps/web/tests/browser/intake.e2e.ts)

| ID | Test name | File | Feature | Scenario | Expected behavior |
| ---: | --- | --- | --- | --- | --- |
| 136 | `requires review of every row and appends only after explicit confirmation` | [intake.e2e.ts](apps/web/tests/browser/intake.e2e.ts) | Review | Review multi-row suggestion with an ambiguous model | Preserve original until all rows are valid and confirmed |
| 137 | `cancel preserves manual edits, exact resubmission reuses the draft and reset clears it` | [intake.e2e.ts](apps/web/tests/browser/intake.e2e.ts) | Review | Cancel and resubmit identical text | Manual edit preserved, draft reused, reset clears cache |
| 138 | `uses the explicit daily count in the reviewed draft and final bill` | [intake.e2e.ts](apps/web/tests/browser/intake.e2e.ts) | Review | Review 120 daily chats | 3,650 monthly and $41.55 bill |
| 139 | `leaves a negated model and its host unselected` | [intake.e2e.ts](apps/web/tests/browser/intake.e2e.ts) | Review | Provider selects negated model | No preselected excluded model |
| 140 | `requires an explicit host and hosted model for shared Flash names` | [intake.e2e.ts](apps/web/tests/browser/intake.e2e.ts) | Review | Ambiguous Flash, then choose Together | Explicit host required, $43.20 current cost |
| 141 | `shows the original annual volume and the effect of the user's monthly choice` | [intake.e2e.ts](apps/web/tests/browser/intake.e2e.ts) | Review | Four yearly requests, choose one monthly | Show 0.333 average and twelve projected annual requests |
| 142 | `explains a timeout and preserves even unfinished manual entries` | [intake.e2e.ts](apps/web/tests/browser/intake.e2e.ts) | Review | Timeout with unfinished field | Show timeout, retain name and blank tokens |
| 143 | `replaces untouched examples by default after review` | [intake.e2e.ts](apps/web/tests/browser/intake.e2e.ts) | Review | Confirm with unedited sample | Default to replacing both examples |
| 144 | `keeps manual work alongside a confirmed draft and drops only untouched examples` | [intake.e2e.ts](apps/web/tests/browser/intake.e2e.ts) | Review | Mix sample and personal edits | Retain personal row, drop untouched example |
| 145 | `keeps an untouched sample replaceable through numeric focus and blur` | [intake.e2e.ts](apps/web/tests/browser/intake.e2e.ts) | Review | Tab through grouped volume | No saved edit, reviewed row replaces sample |

### Navigation and layout

[apps/web/tests/browser/navigation.e2e.ts](apps/web/tests/browser/navigation.e2e.ts)

| ID | Test name | File | Feature | Scenario | Expected behavior |
| ---: | --- | --- | --- | --- | --- |
| 146 | `keeps the estimate within reach while editing on a narrow screen` | [navigation.e2e.ts](apps/web/tests/browser/navigation.e2e.ts) | Navigation | Jump to estimate and back, tighten quality | Focus follows navigation, show increase then current bill only |
| 147 | `recovers a collapsed advanced error and focuses a newly added workload` | [navigation.e2e.ts](apps/web/tests/browser/navigation.e2e.ts) | Navigation | Hide invalid cache choice, then add row | Reveal and focus checkbox, then new name |
| 148 | `keeps long amounts legible and chart rows aligned on small screens` | [navigation.e2e.ts](apps/web/tests/browser/navigation.e2e.ts) | Navigation | Mix one billion requests and fractional savings | Keep $272,435,250.024 legible, align chart and avoid overflow |

### Sharing and delivery

[apps/web/tests/browser/reports.e2e.ts](apps/web/tests/browser/reports.e2e.ts)

| ID | Test name | File | Feature | Scenario | Expected behavior |
| ---: | --- | --- | --- | --- | --- |
| 149 | `offers a call or alerts without bundling consent` | [reports.e2e.ts](apps/web/tests/browser/reports.e2e.ts) | Sharing | Exercise both extremes of savings | Call and alerts remain separate opt-ins |
| 150 | `checks contact availability before collecting private details` | [reports.e2e.ts](apps/web/tests/browser/reports.e2e.ts) | Sharing | Check availability before asking for details | Unavailable services give an honest fallback |
| 151 | `retains a saved link and retries only the failed step` | [reports.e2e.ts](apps/web/tests/browser/reports.e2e.ts) | Sharing | Simulate failed contact after save | Reuse saved link and retry only failed action |
| 152 | `saves privately, renders crawler metadata and forks a report without changing the original` | [reports.e2e.ts](apps/web/tests/browser/reports.e2e.ts) | **Sharing** | Save, capture contact, inspect crawler HTML, card and fork | No private fields, 1200 × 630 PNG, original and local inputs unchanged |
| 153 | `ignores a late save response after reopening email` | [reports.e2e.ts](apps/web/tests/browser/reports.e2e.ts) | Sharing | Close during save and reopen | Old success cannot change the new form |
| 154 | `ignores a late contact response after reopening email` | [reports.e2e.ts](apps/web/tests/browser/reports.e2e.ts) | Sharing | Close during contact and reopen | Old contact cannot complete the new form |
| 155 | `ignores a late failure response after reopening email` | [reports.e2e.ts](apps/web/tests/browser/reports.e2e.ts) | Sharing | Close during a failing request and reopen | Old error cannot appear in the new form |
| 156 | `isolates private API traffic and keeps the manual estimator usable without provider keys` | [reports.e2e.ts](apps/web/tests/browser/reports.e2e.ts) | Sharing | Real compiled API without provider keys | Restrict origin, return 503 for intake and preserve $509.92 manual result |

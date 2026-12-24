# How a workload becomes a report

The important boundary is **confirmation**. A visitor can change a draft without creating a database record. A model can propose inputs, but only confirmed inputs enter the calculator. A saved report can be read years later without running today's calculator over yesterday's prices, as long as its snapshot format remains readable.

## System map

```mermaid
flowchart TD
    Gd["Local activity profiles"] -->|review frequency and tokens| Sc["Select low, middle or high"]
    Sc -->|exact call groups| U["Browser editor and review"]
    U -->|validated rows| E["Engine in browser"]
    V["Versioned prices, task tiers, benchmarks and app lists"] --> E
    V --> S
    E -->|live estimate| U
    U <-->|manual edits| L["Local storage"]
    U <-->|last validated draft| T["Tab session storage"]
    U -->|description or confirmed inputs| A["Express API"]
    A <-->|validate and reprice| S["Same engine on server"]
    A <-->|reservations, snapshots, leads| D[("PostgreSQL / Neon")]
    A <-->|one admitted extraction| G["Groq"]
    A -->|requested report email| R["Resend"]
    P["Visitor or crawler"] -->|public link or card| N["Next.js server"]
    N -->|read public snapshot| A
```

### One repository, three workspaces

| Code | Responsibility | Why this boundary |
| --- | --- | --- |
| [apps/web](apps/web/app) | React editor, browser calculation, review, local storage and sharing. Next.js server renders saved results and images. | A client-only app would need another way to give crawlers real numbers before JavaScript runs. Next adds a server runtime and separate build-time and runtime settings. |
| [apps/api](apps/api/src) | Express handles request sizes, allowed origins, Groq, report saves, contact and delivery. | A separate service can own long-lived PostgreSQL pools. Using Next handlers would simplify deployment and eliminate cross-origin setup. |
| [packages/engine](packages/engine/src/index.ts) | TypeScript contracts, catalogs, pricing, ranking and public projections. | A browser copy avoids a network trip per edit. Keeping the same package on the server prevents a second implementation drifting, although deployed versions can still differ. |

npm workspaces and a single lockfile resolve local imports. Next transpiles the engine. esbuild bundles the API with Express and pg external. Strict TypeScript catches mismatched shapes at development time. Zod checks JSON, browser storage and provider output at runtime. Tailwind utilities, local CSS and CSS horizontal contribution bars render the responsive charts while text labels carry exact amounts.

The engine uses functions that take rows and catalogs and return new data. A pricing closure captures the rates for one destination without sharing mutable counters between alternatives. Tests can supply controlled prices. Time, secrets, SQL and network calls stay outside that calculation. The cost is more intermediate data, especially when comparing all hosts. Drizzle parameterizes SQL and pg manages connections. PostgreSQL makes a shared limit possible across replicas. An in-process counter would reset on restart and give each replica its own allowance.

## From input to recommendation

### Manual path

1. [Estimator](apps/web/app/estimator.tsx) restores device drafts after hydration. With no saved data it shows the two examples. Reset clears stored workloads and the AI cache. A shared-report copy has independent state.
2. [Draft conversion](apps/web/app/drafts.ts) keeps strings during editing. An empty input stays missing. A typed zero stays zero. Focus can temporarily remove grouping without marking a sample as user data.
3. [Row validation](packages/engine/src/workloads.ts) projects only engine fields, checks 1–30 rows, exact provider/model pairing, whole percentages, 0–1 billion monthly requests, 1–1,050,000 input tokens and 0–384,000 output tokens. Per-model bounds can be tighter. An existing batch cannot exceed delay tolerance. Existing caching needs an eligible prefix. Any invalid row blocks the aggregate.
4. A valid change calls `optimize` locally (with `effectiveCatalog(asOfDate)` applying any scheduled rate changes such as the January 12, 2027 Gemini 4 cache write rule). The UI shows each row's recommendation with a `Same model`/`Tested`/`Untested` confidence pill, a ±15% savings range, explicit step ordering (`1. Model switch/routing → 2. Batching → 3. Caching`), separate unconfirmed `Potential routing saving`, three comparison cards per row (including rejected options with price/reason when fewer than three eligible families exist), live forex currency conversion (`/api/forex`) and a dedicated `/breakdown` view. No save or paid call is needed. The separate `POST /estimate` legacy calculator and `POST /optimize` multi-row API support stateless clients.

The estimator renders the built-in sample immediately on initial paint, merges local or in-session drafts after hydration, and reuses the validated report across accordion changes. The [intake dialog](apps/web/app/intake-dialog.tsx) loads when requested. The [chart layer](apps/web/app/contribution-bars.tsx) uses lightweight CSS bars while exact signed text amounts stay visible. Per-host evidence mounts when the visitor opens the comparison or dedicated `/breakdown` view, keeping startup JavaScript small.

### Guided path

[Activity profiles](apps/web/app/usage-profiles.ts) provide editable examples for one routine. “100 users each making 12 chats per month” means 1,200 chats. “200 chats per month for 100 users” means 200 chats. An unclear relationship leaves the quantity blank for confirmation. With 10 assumed calls per hour, 30 minutes becomes five calls. A tool name sets an application constraint and does not establish a model or a subscription price.

[Guided review](apps/web/app/guided-estimate.tsx) separates token scope from frequency. Twelve sessions a month with 62,000 tokens each means 744,000 tokens in the middle scenario. At ten calls per session that gives 120 requests. Half and double change only token consumption. For a monthly token budget the engine distributes that budget over all calls in the month. For a per-call total it repeats the budget on every request.

[Grouping](packages/engine/src/guided.ts) rounds the input share once per budget and assigns the remainder to output. It spreads each integer count evenly over calls, giving the first few calls one extra token. Two remainder boundaries create at most three different request sizes. This preserves every token and applies context pricing to actual call sizes. All scenarios must validate. The selected scenario alone transfers to the editor. It starts at list prices with no batch or cache savings assumed. Only ordinary rows persist, so a saved report cannot reconstruct the original prose or hypothetical range.

### AI-assisted path

```mermaid
sequenceDiagram
    actor Person
    participant UI as Browser
    participant API as Express
    participant DB as PostgreSQL
    participant LLM as Groq
    Person->>UI: Request draft
    UI->>API: GET /intake/version
    API-->>UI: Contract digest
    alt Valid matching draft in this tab
        UI->>UI: Revalidate against description
    else Cache miss
        UI->>API: POST /intake
        API->>DB: Admit IP and reserve worst case
        alt Admitted
            API->>LLM: One strict extraction
            LLM-->>API: Untrusted completion
            API->>API: Check structure and source evidence
            API-->>UI: Validated rows or safe error
        else Refused or uncertain
            API-->>UI: Manual fallback
        end
    end
    opt Usable draft
        UI-->>Person: Show inferred and missing fields
        Person->>UI: Correct each row and confirm
        UI->>UI: Merge rows and recalculate
    end
```

The browser sends a description only after an explicit request and a cache miss. The server verifies the answer's model, finish state, field types and allowed keys. It grounds a quoted model in the relevant workload, checks negation and requires separate host evidence for shared names. Ambiguity can leave a blank field. A malformed row rejects the whole draft. The browser repeats validation. [PROMPTS.md](PROMPTS.md) includes the wire format, limits and regression history.

The review converts daily, weekly and annual counts using 365 days, 52 weeks and 12 months. A nonintegral monthly average requires a user choice. Inferred values are marked. Confirmation replaces untouched samples by default, preserves personal rows unless replacement is selected, and respects the 30-row limit. Failure or cancellation leaves manual work intact.

## Pricing a confirmed row

### Baseline and units

[Billing](packages/engine/src/billing.ts) starts with the original host, existing batch fraction, cache setting and negotiated discount. For a plain group with `n` requests, average input `i`, output `o` and rates `p` and `q` per million, the dollar charge is `n × (i × p + o × q) / 1,000,000`. Long-context factors depend on **input per request**. Context validation checks input, output and their sum for every candidate, including the retained half of a route.

One dollar equals `10^17` internal units. The engine rounds each per-million rate times one million to an integer, then multiplies by token count and 100,000 using `bigint`. This leaves room for percentages and small cache charges. Request allocation uses whole counts rounded down. The original single-model endpoint separately uses nanodollars. Snapshots serialize integers as decimal strings. [Display logic](apps/web/app/amounts.ts) tries cents first and raises precision when rounding would hide a charge or prevent reconciliation. Only chart geometry converts the totals to floating point.

### Candidate plans and eligibility

[Ranking](packages/engine/src/plans.ts) looks up the selected task in [the quality matrix](MODEL_TIERS.md). Tiers 1, 2 and 3 correspond to increasing minimum requirements. Tier 0 never qualifies. A model can be billable as the baseline while failing the requested floor.

[Capability checks](packages/engine/src/capability.ts) apply to both switches and partial routes. A direct API workload may change provider. Cursor and Antigravity restrict new destinations to listed releases. An unknown app allows no new destination. The current model can still be costed even without a listing.

[Benchmark lookup](packages/engine/src/benchmarks.ts) matches both IDs within one evaluation. Preserve requires a nonnegative score difference when a shared test exists and no lower task tier; Balanced permits a tested drop of 500 hundredths of a percentage point or 50 hundredths of a ten-point rating. Rather than blocking uncompared pairs, both strategies pass candidates on task tier and label them `Untested` so users can inspect the confidence gap alongside a ±15% tokenization/verbosity variance range. Maximum also accepts tested score drops below the Balanced floor while keeping quality floor and application restrictions intact. No strategy converts a tier into a score, borrows evidence from another host or lets an LLM rank plans.

When fewer than three eligible model families exist, `optimize` fills the remaining slots in `options` (up to three per line) with rejected candidates annotated with their price (or limit failure), quality tier and rejection reason. An unconfirmed routing pilot stays excluded from headline savings and is surfaced separately as `potentialRoutingSaving`. Advanced settings also expose `suggestCacheHitRate(requests, model, batch, trafficPattern)` using monthly request frequency, steady vs burst traffic, and provider cache TTL.

- **Keep** the current host if eligible. Compare caching and processing modes even if model switching is off.
- **Switch** all traffic to an eligible candidate when permitted. Full-model comparisons remain visible when a switch is disabled.
- **Route** `floor(requests × easy / 100)` requests to a small, eligible model from another family and keep the remainder on the eligible original. The default 30% is a cautious illustration that leaves the majority unchanged. There is no request classifier or measured evidence for that share. Only a confirmed, nonempty, partial split competes. Each destination gets its own processing split and cold starts.

Existing negotiated discounts apply only to retained traffic, after processing costs. Direct DeepSeek can use a weighted off-peak assumption. Other destinations start at list rates. Average token counts and hit assumptions carry across hosts. Tokenization and traffic patterns may change in a real migration.

### Caching and batching interact

The shared prefix is the largest whole block inside `inputTokens × prefix%`. It becomes zero below the model minimum. The engine checks batch compatibility and considers online and batch hits separately. For a group of size `n`, hits are the lesser of `floor(n × hitRate / 100)` and `max(0, n − coldRequests)`. Every miss pays the applicable prefix write price. Every hit pays the read price. Every request pays for the remaining suffix and output exactly once. The optional storage term prices one prefix over 720 hours per nonempty group. No active cache policy currently charges storage.

The optimizer compares cached and uncached group costs. Expensive writes can erase a read discount. A 24-hour tolerance is an upper bound on batching. Moving one more request can lose a rounded online cache hit. Checking only zero and maximum batch can therefore miss the cheapest plan.

`candidateBatchCounts` uses the repeating remainder of whole percentage rates. The period is `100 / gcd(100, onlineHit, compatibleBatchHit)`, at most 100. It considers each side of empty-group and cold-start boundaries and the ends of the feasible interval. Between boundaries, stepping by one period changes each fixed policy's hit count linearly. The minimum of those linear costs reaches a minimum at an end of each remainder class. This keeps the search bounded even for a billion requests. [Exhaustive comparison tests](packages/engine/tests/billing.test.ts) check smaller cases.

Exact ties keep the starting bill first, then the existing split with cache optimization, all online, the maximum split and finally other candidates in search order. Across plans, lower cost wins, then keeping the model, fewer counted changes and fewer destinations. Remaining ties retain insertion order. The comparison keeps the cheapest full plan per family.

### Where savings come from

Let `B` be the actual baseline, `A` the sum after reallocating traffic, `P` the chosen split before changing cache policy and `F` its final charge. Allocation receives `B − A` under **either** switching or routing. Batch receives `A − P`. Cache receives `P − F`. The differences telescope to `B − F`. In particular, cache gains from an abandoned model disappear. A lost discount can contribute a negative amount.

The engine adds rows before display rounding. Annual savings are twelve times the monthly difference. If a row has no valid plan, the report retains the current bill and withholds aggregate savings. A forced upgrade is shown as an increase. Strictly above $1,000 monthly savings the app offers a call. From $0 up to but excluding $50 it offers price-drop signup. Both exact thresholds use ordinary sharing. The optional commitment saves one fifth of pooled optimized spend without negotiated discounts. It never affects these thresholds.

## Worked example

Use the [sample rows](packages/engine/src/workloads.ts) and [catalog rates](PRICING_SOURCES.md). Token quantities below are in millions.

- **Support** starts at `240 × $2 + 40 × $10 = $880`. A 1,440-token prefix gets 70,000 reads and 30,000 writes. The new bill is `96 × $2 + 100.8 × $0.10 + 43.2 × $2.50 + 40 × $10 = $710.08`. Caching contributes $169.92.
- **Tagging (default Preserve & Maximum)** starts at `400 × $0.75 + 20 × $4.50 = $390`. GPT-5.4 mini and GPT-6 Luna share no tagging benchmark, so under task-tier eligibility Luna qualifies (`General` tier 2, badged `Untested`). Luna online costs `400 × $0.10 + 20 × $0.50 = $50`. The entire job can wait, so the batch bill is $25. Switching contributes $340 and batching $25.
- Together, the four contributions sum to `340 + 0 + 25 + 169.92 = $534.92` (`$1,270 − $735.08`, or **$6,419.04/yr**, with a ±15% likely range of `$531.17–$538.67/mo` from Luna's switched traffic). Optional commitment removes another $147.016, leaving $588.064 before display rounding.
- **Same-model fallback (`Allow a full model switch` off on tagging)** keeps GPT-5.4 mini and batches every tag at $195, yielding `$905.08` (**$364.92/mo** or **$4,379.04/yr** saved) while showing Luna separately as **Potential routing saving** until confirmed.

## Saving, sharing and email

```mermaid
sequenceDiagram
    participant UI as Browser
    participant API as Express
    participant DB as PostgreSQL
    participant Mail as Resend
    UI->>API: POST /reports with public inputs and request ID
    API->>API: Validate and recompute using server catalog
    API->>DB: Insert snapshot or reuse matching request
    DB-->>API: Random report ID
    API-->>UI: Public ID
    opt Contact requested
        UI->>API: POST /reports/:id/contact
        API->>DB: Upsert private lead
        opt Delivery requested and mail configured
            API->>DB: Claim delivery atomically
            opt This worker wins
                API->>Mail: Report link and stable retry key
                Mail-->>API: Acceptance or failure
                API->>DB: Update delivery state
            end
        end
        API-->>UI: Storage and delivery outcomes
    end
```

1. The browser replaces names with generic labels and sends confirmed inputs and a UUIDv4 retry key. [Express](apps/api/src/reports/router.ts) enforces limits, validates the body and calls [snapshot](packages/engine/src/reports.ts). Server recalculation protects against fabricated browser totals. The server's deployed catalog governs a new save.
2. A unique request key reuses an equal JSONB snapshot. A different snapshot under that key returns 409. The server generates a separate public UUID. There is no report update API.
3. [Next.js](apps/web/app/r/%5Bid%5D/page.tsx) fetches the stored public projection through `GET /reports/:id`. A request-local React cache shares the read with metadata generation. The page, Twitter card tags and 1200 × 630 PNG at `/r/{id}/card` use frozen figures. The public query never joins leads. A public URL can be forwarded. Generic names protect labels, but volumes and assumptions can still be sensitive.
4. The browser checks availability before collecting contact details. [The store](apps/api/src/reports/store.ts) shares an in-flight readiness query and bounds the wait at 1.5 seconds. A cold connection can miss that deadline. On an explicit negative response the browser waits one second and rechecks once within the original five-second deadline. The dialog withholds contact fields throughout and cancels the probe on close. No write or email is retried by this check. Email is normalized, optional company and role are limited to 100 characters each, and at least one of delivery, follow-up or alerts is required. Duplicate submissions merge positive preferences. This form has no opt-out workflow.
5. A conditional update gives one worker permission to send. [Resend](apps/api/src/reports/email.ts) gets a plain-text link with the lead ID as part of its idempotency key. The call has a ten-second deadline. A stale sending claim can be reclaimed after one minute. Retries stop 23 hours after the first attempt, inside [Resend’s 24-hour key lifetime](https://resend.com/docs/dashboard/emails/idempotency-keys). Acceptance is terminal and does not prove inbox delivery. Closing the dialog invalidates its UI session. An old response cannot change a reopened form.

Saved recommendations include the original assessment text, checked date and source URLs. The report reader validates historical records without filling missing assessments from today’s catalog. Editing a copy deliberately recalculates with current rules. Older inputs without strategy or application start a new calculation in Preserve and Direct API. Deploy shared catalog updates to both workspaces together to avoid temporary differences between a preview and a newly saved report.

### Data ownership and transactions

[Migration runner](apps/api/src/migrate.ts) executes [intake](apps/api/migrations/0001_intake.sql) and [reports](apps/api/migrations/0002_reports.sql) in order on one connection. An explicit command starts a transaction and commits only after both scripts succeed. Disconnecting on failure rolls back uncommitted DDL. Rerunning creates missing tables but cannot upgrade a changed column automatically.

| Table | Record and concurrency rule |
| --- | --- |
| `intake_daily` | One UTC date and total reserved nanodollars. A guarded upsert and database check bound the total. |
| `intake_limits` | Minute and keyed IP digest, with an atomic attempt count. |
| `report_limits` | Minute and operation-specific network digest. Save, copy and contact have independent counters. |
| `public_reports` | Public ID, unique private request ID, frozen JSONB, creation and first-copy times. Copy tracking can change the timestamp, never the bill. |
| `report_leads` | Many leads can reference one report. Unique report/email pair, optional profile, preferences, delivery state and attempt times stay private. |

Ordinary writes are atomic SQL statements. A lead is durable before sending. An external mail service cannot participate in a PostgreSQL transaction, so separate states and idempotency protect retries. No open transaction waits for email.

| Mechanism | Lifetime and purpose |
| --- | --- |
| Provider prompt cache | A **modeled** billing policy for repeated prefixes. Infarence never submits production workloads to warm it. |
| AI extraction cache | One validated draft in tab session storage for up to 30 minutes, keyed by description and version digest. No raw description in that entry. |
| Manual persistence | Local storage retains editable rows, including blanks, between reloads until replaced or cleared. It is readable on that browser profile. |
| Report storage | A durable public snapshot in PostgreSQL, with no automatic expiry. Historical prices remain fixed. |

### Abuse limits and failure boundaries

Private browser routes compare an incoming Origin with one configured origin. Non-browser requests can omit it, so this is no authentication mechanism. Trust only the actual reverse proxy network. IP keys use HMAC-SHA256 with a server secret. Old minute buckets are pruned opportunistically. Intake allows five attempts per minute, contact five, saves ten and copy events ten per operation and network. The intake, contact and save JSON limits are 16, 4 and 64 KiB respectively. These counters do not cover every public read.

[Admission](apps/api/src/intake/guard.ts) checks the IP and reserves $0.0237568 in one SQL statement before dispatch. At most 210 worst-case attempts fit in the shared $5 UTC day. Failures receive no refund. Missing credentials, an uncertain database result, stale rate verification, the final UTC minute or admission taking over ten seconds prevent dispatch. Groq receives one call with a 20-second abort signal. The browser allows 32 seconds including the version check. Manual editing stays available. The bound assumes a dedicated on-demand key, the [pinned rates](PRICING_SOURCES.md) and one shared ledger. It cannot limit unrelated use of a leaked or reused key.

## What would change at 10,000 reports per day

These are planning assumptions. No load test has established this throughput. Ten thousand saves per day average 0.116 per second. A hypothetical 100-fold burst is about 12 per second, before shared-page reads, preview bots and retries. The first questions are how large the snapshots are and how often each link is reopened.

- Measure p95 save and card latency, event-loop delay, pool wait time, snapshot bytes, failure counts, mail backlog and budget denials. Record aggregate counters without prompts, addresses or report IDs as metric labels.
- Load-test a mixture of one-row and 30-row reports. Scale stateless Express instances horizontally when CPU or queue time rises. Each process can open four report and five intake connections. Budget up to nine per replica against the Neon pool and leave capacity for migrations. More replicas cannot remove contention on a single daily budget row.
- Cache immutable public cards and validated public projections by ID and format version, with a purge path. Keep private writes, availability and extraction outside shared caches. The current read path uses no persistent fetch cache. Track egress and cache misses before paying for extra infrastructure.
- Move delivery to a transactional outbox and bounded workers if synchronous email becomes the slow step. Preserve the claim key and distinguish queued from accepted. Monitor retries, stalled jobs and provider quotas.
- At this volume the current daily guard permits at most 2.1% as many paid calls as saves, even before failures. Keep manual entry prominent. Model cost per save from observed storage, compute, image traffic and email volume as well as AI. Increasing replicas or adding a queue costs money even if conversion stays flat.

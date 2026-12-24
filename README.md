# Infarence

Infarence helps engineers and founders estimate a monthly LLM bill and decide which changes are worth testing. It prices live traffic, delayed work and cache reuse, then checks cheaper model choices against task evidence and application support. It also shows an optional commitment from Meterline, a fictional capacity and routing provider.

**Live deployment URL** — https://infarence-1.vercel.app/

**Demo video** — [YouTube walkthrough](https://youtu.be/dsN05vhQgK8) · [LinkedIn showcase](https://lnkd.in/p/diVFnqtz)

## Start with a decision

A live support reply has to arrive now. A ticket label might only be needed tomorrow morning. Putting both through the same model and processing mode hides the price of that difference.

### Choose an input path

- **Guided estimate** works locally. Describe one routine, such as “100 users each making 12 chats per month”. Confirm the count, model, API calls, combined tokens and input share. Select **Low**, **Middle** or **High** to transfer half, the stated amount or twice the text into the calculator. The user count stays fixed. A chat may involve several API calls.
- **Manual entry** supports 30 rows. Use monthly API calls and average billed input and output per call. Count system instructions and billed reasoning. The browser remembers edits on this device.
- **Describe workloads with AI** sends a description to Groq through Express on request. Check inferred values and unresolved fields on up to eight drafts. Confirmation replaces untouched examples and lets you keep personal rows. No model call is needed to price them.

### Choose what can change

Set the task, quality floor, application, repeated input and delay tolerance for each workload. Use advanced settings for existing batches, discounts, cache hits, off-peak traffic and the easy share for routing.

| Strategy | What a new destination must demonstrate |
| --- | --- |
| **Preserve current capability** (default) | At least the current task tier; shared benchmark scores must not drop (**Tested**), while uncompared pairs pass on tier and show **Untested**. |
| **Balanced savings** | At least the current task tier and any shared score within 5 percentage points or 0.50 rating points out of 10 (**Tested**), or **Untested** when no shared test exists. |
| **Maximum savings** | A lower benchmark score is also permitted. The quality floor and application restrictions still apply. |

All three respect the chosen floor, context limits and app restrictions. Check plan access separately. The [benchmark guide](MODEL_TIERS.md) explains how task tiers, `Tested`/`Untested` confidence labels and shared benchmark comparisons work. Every workload always shows three model comparison cards—filling remaining slots with rejected models, their price (or limit failure), quality tier and rejection reason. Turning off full switching still permits same-model savings and confirmed partial routes. Unconfirmed routing appears separately as **Potential routing saving** without inflating headline savings. Each recommendation displays a **±15% savings range** for model-switch tokenization/length variance, suggests a **cache hit rate** from monthly request volume, traffic pattern (`steady` vs `burst`) and provider cache TTL, and explains the **step order** (`1. Model switch/routing → 2. Batching → 3. Caching`), including why an individual step can be negative.

Inspect the four contributions, compare models, switch display currencies using live forex rates (`/api/forex`) or open the dedicated full-page breakdown (`/breakdown`). A higher required tier can increase spend. The optional 20% capacity offer stays separate. Saving creates a public link to an immutable snapshot of usage, assumptions and costs. Names and contact details stay out of that link. Email, call requests and price-drop signup are optional.

## Screenshots

Captured in Chromium against a local production build with the built-in sample and a disposable PostgreSQL database.

![Manual workload editor beside the monthly estimate, contribution chart, and switch quality panel](docs/screenshots/estimator.png)

![Selecting High for a guided coding session with an explicit token count](docs/screenshots/guided.png)

![Workload breakdown page with an open option modal showing stage-by-stage cost flow and charts](docs/screenshots/comparison.png)

![Saved public report with generic workload labels and an option to edit a copy](docs/screenshots/report.png)

[See the phone layout and live estimate shortcut](docs/screenshots/mobile.png)

## Reproduce the sample

Choose **Load sample** if you have already edited the form. Both rows use **Good enough is fine**. Leave the illustrative 30% route unconfirmed.

| Monthly workload | Input / output per call | Current | Preserve both (default) | Tagging on Preserve, delay 0% |
| --- | --- | ---: | ---: | ---: |
| 100,000 live chats on Claude Sonnet 5.5 | 2,400 / 400 | $880.00 | $710.08 | $710.08 |
| 500,000 tags on GPT-5.4 mini | 800 / 40 | $390.00 | $25.00 | $50.00 |
| Monthly bill | | **$1,270.00** | **$735.08** | **$760.08** |
| Monthly savings | | | **$534.92** | **$509.92** |
| Annual savings | | | **$6,419.04** | **$6,119.04** |

Support keeps its model and reuses a 60% prefix at a 70% hit rate. Under **Preserve current capability**, GPT-5.4 mini qualifies on task tier (`General` = tier 2) to move to GPT-6 Luna (`Untested` because the two models share no published tagging benchmark) and batches every overnight tag for **$25.00/mo** (**$534.92/mo** total savings, with a **±15% likely range of $531.17 to $538.67/mo** because of Luna's switched volume). Switching to **Maximum savings** produces the same **$735.08** bill on this sample, whereas turning **Allow a full model switch** off on tagging keeps GPT-5.4 mini at **$195.00** batch (**$364.92/mo** total savings, **$905.08** bill).

While keeping the switch enabled, set tagging's **Can wait 24 hours** to 0%. Its proposed cost becomes $50.00 and total savings fall to $509.92. See the [worked calculation](ARCHITECTURE.md#worked-example) and [published rates](PRICING_SOURCES.md).

## Coverage

The [catalog](packages/engine/src/catalog.ts) contains 22 provider/model entries across six hosts, tracks effective-dated scheduled price changes (such as the Gemini 4 January 12, 2027 cache write update) and flags catalogs older than 30 days. The two Flash hosts have separate prices and share one comparison family.

| Host | Entries |
| --- | --- |
| OpenAI | GPT-6.3 Astra, GPT-6.2 Sol, GPT-6 Luna, GPT-5.4 mini |
| Anthropic | Claude Fable 5.2, Opus 5.6, Opus 5.5, Sonnet 5.6, Sonnet 5.5, Haiku 5.5 |
| Google | Gemini 4 Carbon, Neon, Hydrogen, Gemini 3.1 Flash-Lite |
| Mistral | Large 4, Small 4, Ministral 3 3B |
| DeepSeek | V4 Pro 0813, V4.1 Flash 1214 |
| Together AI | Kimi K3.1 Pro, DeepSeek V4.1 Flash 1214, Qwen3.5 9B |

Direct DeepSeek has only two verified offerings. Two older Flash IDs resolve to Flash. The brief's three distinct model categories are therefore incomplete for that provider. [Model tiers](MODEL_TIERS.md) explains the evidence and limits for each of the six tasks.

## Quick start

Use Node.js 24, npm and Git. Start in the repository root. The manual estimator works without keys or a database.

```sh
npm ci
npm run dev
```

Open <http://localhost:3000>. Express listens on port 4000 by default. The root command runs both workspaces. Stop it before building the same checkout.

### Enable optional services

Use the [API example](apps/api/.env.example) and [web example](apps/web/.env.example) as templates for ignored `apps/api/.env` and `apps/web/.env.local`. Keep secret values in the API service only. Restart after editing configuration.

| Location | Variable | Purpose |
| --- | --- | --- |
| Web | `NEXT_PUBLIC_API_ORIGIN` | Browser-visible Express origin, set before building. Local default is `http://localhost:4000`. |
| Web | `SITE_ORIGIN` | Absolute frontend origin for crawler metadata. |
| Web | `REPORT_API_ORIGIN` | Optional server-to-server origin for report and image reads. Defaults to the public API origin, then local Express. |
| API | `PORT`, `API_HOST` | Listening port and optional bind address. Use loopback for private local testing. |
| API | `WEB_ORIGIN` | One exact frontend origin, no trailing slash. Default is `http://localhost:3000`. |
| API | `DATABASE_URL` | PostgreSQL connection supplied privately. Use a pooled TLS connection for Neon. |
| API | `INTAKE_IP_SECRET` | Random secret of at least 32 characters, shared by replicas for network rate limits. Required with the database for reports and intake. |
| API | `TRUSTED_PROXY_CIDRS` | Optional comma-separated trusted proxy addresses or subnets. Leave unset for direct traffic. |
| API | `GROQ_INTAKE_KEY` | Dedicated on-demand key for [plain-English intake](PROMPTS.md). |
| API | `RESEND_API_KEY`, `RESEND_FROM` | Transactional mail key and verified sender. Delivery also requires an HTTPS `WEB_ORIGIN`. |
| Test shell | `TEST_DATABASE_URL` | Disposable local PostgreSQL only. See [test instructions](TESTS.md). |

Create a PostgreSQL database with permission to create tables, set the API connection and secret, then run the following command once per environment. Startup does not run migrations.

```sh
npm run migrate -w @infarence/api
```

The [two migrations](apps/api/migrations) run in one transaction. Existing tables survive reruns. Free local calculation remains available through database, extraction or email outages.

### Verify and build

```sh
npm run check
npx playwright install --only-shell chromium
npm run test:browser -w @infarence/web
```

`check` runs formatting, ESLint, TypeScript, Vitest and both production builds. Export `TEST_DATABASE_URL` for a disposable loopback database before running either suite for database coverage. [TESTS.md](TESTS.md) maps each test to its assertions.

For a production-only build run `npm run build`. In two terminals, with runtime variables supplied by the environment, run `npm run start -w @infarence/api` and `npm run start -w @infarence/web`. The compiled API start command does not load the development file.

### Deploy separately

1. Provision Neon and run the migration command against the intended database from a trusted environment. Keep the connection and mail and AI credentials off the frontend.
2. Create a [Render web service](https://render.com/docs/web-services) from the repository root using Node 24. Build with `npm ci --include=dev && npm run build -w @infarence/api` and start with `npm run start -w @infarence/api`. Accept the platform port and set the health check to `/health`. Verify trusted proxy ranges before enabling per-IP production traffic.
3. Import the [monorepo on Vercel](https://vercel.com/docs/monorepos) with `apps/web` as the Next.js project root. Include workspace sources outside that directory. Configure the web origins before building. Match `SITE_ORIGIN` and the API's `WEB_ORIGIN` to the final HTTPS frontend. Rebuild if the public API origin changes. Redeploy both workspaces after shared engine changes, including when only `packages/engine` changed.
4. Check `/reports/availability` separately from liveness. Try the sample, save a report, open it in a private window and inspect its `/card` image. Check the deployed URL with mobile Lighthouse. Test paid intake and delivery only with authorized credentials.

## Code map

| Workspace | What runs there |
| --- | --- |
| [apps/web](apps/web) | Next.js App Router, React, Tailwind CSS, CSS contribution charts, local drafts and server-rendered report pages |
| [apps/api](apps/api) | Express, Zod, Drizzle and PostgreSQL, Groq and Resend HTTP clients |
| [packages/engine](packages/engine) | Independent TypeScript validation, pricing, eligibility, plan ranking and public projections |
| [CI](.github/workflows/ci.yml) | GitHub Actions with PostgreSQL, Vitest, Supertest and Playwright |

## Decisions

1. **One shared estimator.** Calling an API on each edit would add latency and disclose unfinished inputs. Sharing TypeScript gives immediate previews and independent server checks. Both deployments must keep their catalogs aligned.
2. **Separate Express service.** Next.js route handlers could reduce deployment work. Express keeps credentials, admission and database pools behind an independently testable boundary. The extra service needs explicit origin configuration and monitoring.
3. **Pure pricing functions.** A mutable calculator class could reuse state between alternatives. Separate input and result values let tests replay a plan without hidden state. Large reports allocate more intermediate objects.
4. **Integer money.** Floating-point dollar totals can disagree by a cent. Scaled integers preserve tiny cache charges across rows. JSON requires explicit string conversion and the display must choose a common precision.
5. **AI drafts only.** A generated recommendation would be difficult to reproduce. Groq extracts fields and deterministic code prices them after confirmation. Ambiguous descriptions require another editing step.

## Limits

Estimates use average text-token counts, published rates and user assumptions. Tokenizers, tools, taxes, regional terms and actual cache reuse can change an invoice. Validate quality on representative examples before migrating. Infarence does not route live traffic, schedule meetings or automatically rerun reports when prices change. Price alerts currently record interest. The public link is a disclosure boundary, with no login or built-in revocation control.

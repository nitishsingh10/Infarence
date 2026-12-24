# Infarence

Infarence combines *inference* and *fare*. It helps engineers and founders compare what their LLM workloads cost today with what they could cost under different models, caching policies and batch schedules. It is a free planning tool for Meterline, a fictional capacity and routing provider.

**Live deployment URL** — https://infarence-1.vercel.app/

**Demo video** — [TODO — add publicly viewable recording]

## Start with a decision

A live support reply has to arrive now. A ticket label might only be needed tomorrow morning. Putting both through the same model and processing mode hides the price of that difference.

1. Open the sample or reset it and enter up to 30 workloads. Use monthly requests and average **billed** input and output tokens per request. Include the system message in input and any billed reasoning in output.
2. Alternatively, describe up to eight workloads. Review inferred values and fill unresolved fields before confirming. Skip this step to keep the description off the network.
3. Choose a task and a quality floor. Set the repeated prefix and the fraction that can wait 24 hours. Use advanced settings for existing batches, discounts, cache hits, off-peak share or a routing pilot.
4. Inspect the current and proposed bills, signed savings, four contributions and up to three eligible model families per row. A stricter quality floor can increase spend. The separate Meterline offer assumes a fictional 20% discount.
5. Save a public snapshot after reviewing what it reveals. Email delivery, call requests and price-drop signup are optional. Anyone with the link can see usage, assumptions and costs. Editing a copy leaves the original intact.

## Screenshots

Captured in Chromium against a local production build with the built-in sample and a disposable PostgreSQL database.

![Manual workload editor beside the monthly estimate and contribution chart](docs/screenshots/estimator.png)

![Three replacement options for overnight tagging with different costs and quality evidence](docs/screenshots/comparison.png)

![Saved public report with generic workload labels and an option to edit a copy](docs/screenshots/report.png)

[See the phone layout and live estimate shortcut](docs/screenshots/mobile.png)

## Reproduce the sample

Choose **Load sample** if you have already edited the form. Both rows use **Good enough is fine**. Leave the illustrative 30% route unconfirmed.

| Monthly workload | Input / output per request | Today | Proposed | Reason |
| --- | --- | ---: | ---: | --- |
| 100,000 live chats on Claude Sonnet 5.5 | 2,400 / 400 | $880.00 | $710.08 | Keep the model. Reuse a 60% prefix at 70% online hits. |
| 500,000 tags on GPT-5.4 mini | 800 / 40 | $390.00 | $25.00 | Switch to GPT-6 Luna and batch all tags. |
| Total | | $1,270.00 | $735.08 | $534.92 per month or $6,419.04 per year |

Set **Can wait 24 hours** on tagging to 0%. Its proposed bill becomes $50 and the monthly saving falls to $509.92. Support stays at $710.08. These are reproducible estimates from the [versioned catalog](PRICING_SOURCES.md). The [worked calculation](ARCHITECTURE.md#worked-example) shows exactly where each dollar goes.

## Coverage

The [catalog](packages/engine/src/catalog.ts) contains 20 provider/model entries across six hosts. The two Flash hosts have separate prices and share one comparison family.

| Host | Entries |
| --- | --- |
| OpenAI | GPT-6.3 Astra, GPT-6.2 Sol, GPT-6 Luna, GPT-5.4 mini |
| Anthropic | Claude Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5 |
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

`check` runs formatting, ESLint, TypeScript, Vitest and both production builds. Set the isolated test variable before running either suite for database coverage. [TESTS.md](TESTS.md) maps each test to its assertions.

For a production-only build run `npm run build`. In two terminals, with runtime variables supplied by the environment, run `npm run start -w @infarence/api` and `npm run start -w @infarence/web`. The compiled API start command does not load the development file.

### Deploy separately

1. Provision Neon and run the migration command against the intended database from a trusted environment. Keep the connection and mail and AI credentials off the frontend.
2. Create a [Render web service](https://render.com/docs/web-services) from the repository root using Node 24. Build with `npm ci --include=dev && npm run build -w @infarence/api` and start with `npm run start -w @infarence/api`. Accept the platform port and set the health check to `/health`. Verify trusted proxy ranges before enabling per-IP production traffic.
3. Import the [monorepo on Vercel](https://vercel.com/docs/monorepos) with `apps/web` as the Next.js project root. Include workspace sources outside that directory. Configure the web origins before building. Match `SITE_ORIGIN` and the API's `WEB_ORIGIN` to the final HTTPS frontend. Rebuild if the public API origin changes.
4. Check `/reports/availability` separately from liveness. Try the sample, save a report, open it in a private window and inspect its `/card` image. Check the deployed URL with mobile Lighthouse. Test paid intake and delivery only with authorized credentials.

## Code map

| Workspace | What runs there |
| --- | --- |
| [apps/web](apps/web) | Next.js App Router, React, Tailwind CSS, Recharts, local drafts and server-rendered report pages |
| [apps/api](apps/api) | Express, Zod, Drizzle and PostgreSQL, Groq and Resend HTTP clients |
| [packages/engine](packages/engine) | Independent TypeScript validation, pricing, eligibility, plan ranking and public projections |
| [CI](.github/workflows/ci.yml) | GitHub Actions with PostgreSQL, Vitest, Supertest and Playwright |

## Decisions

1. **One shared estimator.** Calling an API on each edit would add latency and disclose unfinished inputs. Sharing TypeScript gives immediate previews and independent server checks. Both deployments must keep their catalogs aligned.
2. **Separate Express service.** Next.js route handlers could reduce deployment work. Express keeps credentials, admission and database pools behind an independently testable boundary. The extra service needs explicit origin configuration and monitoring.
3. **Pure pricing functions.** A mutable calculator class could reuse state between alternatives. Separate input and result values let tests replay a plan without hidden state. Large reports allocate more intermediate objects.
4. **Integer money.** Floating-point dollar totals can disagree by a cent. Scaled integers preserve tiny cache charges across rows. JSON requires explicit string conversion and the display must choose a common precision.
5. **AI drafts only.** A single generated recommendation would be simpler to present but difficult to reproduce. Groq extracts fields and deterministic code prices them after confirmation. Ambiguous descriptions require another editing step.

## Limits

Estimates use average text-token counts, published rates and user assumptions. Tokenizers, tools, taxes, regional terms and actual cache reuse can change an invoice. Validate quality on representative examples before migrating. Infarence does not route live traffic, schedule meetings or automatically rerun reports when prices change. Price alerts currently record interest. The public link is a disclosure boundary, with no login or built-in revocation control.

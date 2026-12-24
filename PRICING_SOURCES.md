# Price audit

This audit compared the [engine catalog](packages/engine/src/catalog.ts) version `2026-12-24.1`, the [original single-model rate](packages/engine/src/pricing.ts) and [intake limits](apps/api/src/intake/rates.ts) with the linked provider pages on **2026-12-24**. Both the check date and saved-report date are **2026-12-24**, with scheduled future price changes stored via effective-dated `schedule` rules (`effectiveCatalog`). The tables cover all 22 catalog IDs. Cache combinations and long-context prices derived from a published multiplier use that multiplier once. All figures use USD per million billed text tokens unless a time unit is shown. Batch pairs are input then output. The model ID on each first line is the exact lookup key.

**Audit result.** The published base input and output rates matched all 22 entries. There are material limits on coverage, caching eligibility and the lifespan of these numbers. Where a miss costs regular input, “write” below is the engine's effective miss rate. There is no second input charge for that prefix. A missing batch or cache policy gives no saving. It never implies free processing.

## OpenAI

The [pricing tables](https://developers.openai.com/api/docs/pricing?pricing=batch) list separate 30-minute cache write, read and batch columns. The GPT-6 entries assume [explicit breakpoints](https://developers.openai.com/api/docs/guides/prompt-caching) and at least 1,024 visible prefix tokens. Above 272,000 input tokens the engine doubles the full input, write and read rates and multiplies full output by 1.5. Long batch uses half those long rates. It excludes fast, regional and 12-hour pricing.

- GPT-6.3 Astra (`gpt-6.3-astra`): input $8 / output $40 per 1M tokens — <https://developers.openai.com/api/docs/models/gpt-6.3-astra> — checked 2026-12-24
- Prompt caching: write $10 / read $0.4 per 1M tokens — <https://developers.openai.com/api/docs/models/gpt-6.3-astra> — checked 2026-12-24
- GPT-6.3 Astra batch: input $4 / output $20 per 1M tokens — <https://developers.openai.com/api/docs/pricing?pricing=batch> — checked 2026-12-24
- Batch prompt caching: write $5 / read $0.2 per 1M tokens — <https://developers.openai.com/api/docs/pricing?pricing=batch> — checked 2026-12-24
- GPT-6.3 Astra long: input $16 / output $60 / write $20 / read $0.8 per 1M tokens — <https://developers.openai.com/api/docs/pricing?pricing=batch> — checked 2026-12-24
- GPT-6.3 Astra long batch: input $8 / output $30 / write $10 / read $0.4 per 1M tokens — <https://developers.openai.com/api/docs/pricing?pricing=batch> — checked 2026-12-24

- GPT-6.2 Sol (`gpt-6.2-sol`): input $2 / output $10 per 1M tokens — <https://developers.openai.com/api/docs/models/gpt-6.2-sol> — checked 2026-12-24
- Prompt caching: write $2.5 / read $0.1 per 1M tokens — <https://developers.openai.com/api/docs/models/gpt-6.2-sol> — checked 2026-12-24
- GPT-6.2 Sol batch: input $1 / output $5 per 1M tokens — <https://developers.openai.com/api/docs/pricing?pricing=batch> — checked 2026-12-24
- Batch prompt caching: write $1.25 / read $0.05 per 1M tokens — <https://developers.openai.com/api/docs/pricing?pricing=batch> — checked 2026-12-24
- GPT-6.2 Sol long: input $4 / output $15 / write $5 / read $0.2 per 1M tokens — <https://developers.openai.com/api/docs/pricing?pricing=batch> — checked 2026-12-24
- GPT-6.2 Sol long batch: input $2 / output $7.5 / write $2.5 / read $0.1 per 1M tokens — <https://developers.openai.com/api/docs/pricing?pricing=batch> — checked 2026-12-24

- GPT-6 Luna (`gpt-6-luna`): input $0.1 / output $0.5 per 1M tokens — <https://developers.openai.com/api/docs/models/gpt-6-luna> — checked 2026-12-24
- Prompt caching: write $0.125 / read $0.01 per 1M tokens — <https://developers.openai.com/api/docs/models/gpt-6-luna> — checked 2026-12-24
- GPT-6 Luna batch: input $0.05 / output $0.25 per 1M tokens — <https://developers.openai.com/api/docs/pricing?pricing=batch> — checked 2026-12-24
- Batch prompt caching: write $0.0625 / read $0.005 per 1M tokens — <https://developers.openai.com/api/docs/pricing?pricing=batch> — checked 2026-12-24
- GPT-6 Luna long: input $0.2 / output $0.75 / write $0.25 / read $0.02 per 1M tokens — <https://developers.openai.com/api/docs/pricing?pricing=batch> — checked 2026-12-24
- GPT-6 Luna long batch: input $0.1 / output $0.375 / write $0.125 / read $0.01 per 1M tokens — <https://developers.openai.com/api/docs/pricing?pricing=batch> — checked 2026-12-24

- GPT-5.4 mini (`gpt-5.4-mini-2026-03-17`): input $0.75 / output $4.5 per 1M tokens — <https://developers.openai.com/api/docs/models/gpt-5.4-mini> — checked 2026-12-24
- GPT-5.4 mini batch: input $0.375 / output $2.25 per 1M tokens — <https://developers.openai.com/api/docs/models/gpt-5.4-mini> — checked 2026-12-24

- GPT-5.4 mini cached input (excluded): read $0.075 per 1M tokens — <https://developers.openai.com/api/docs/models/gpt-5.4-mini> — checked 2026-12-24
- GPT-5.4 mini batch basis: 50% reduction on input and output — <https://developers.openai.com/api/docs/guides/batch> — checked 2026-12-24

The [Batch API](https://developers.openai.com/api/docs/guides/batch) supplies the half-price assumption for GPT-5.4 mini. Its listed cached read is $0.075/M, but the eligible minimum varies with settings. The engine omits cache savings. The legacy estimate uses the same $0.75 and $4.50 expressed as 750 and 4,500 thousandths of a dollar per million.

## Anthropic

The [cache minimum](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) for these four versions is 512 tokens. The engine uses five-minute writes. [Batch and caching](https://platform.claude.com/docs/en/about-claude/pricing) can combine. Combined rates below apply the 50% batch factor to read and write charges. Haiku uses the higher band on the entire request over 100,000 input tokens including cached tokens. The one-hour option is outside this estimate.

- Claude Fable 5.2 (`claude-fable-5-2`): input $8 / output $40 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Prompt caching: write $10 / read $0.2 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Claude Fable 5.2 batch: input $4 / output $20 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Batch prompt caching: write $5 / read $0.1 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24

- Claude Opus 5.6 (`claude-opus-5-6`): input $4 / output $20 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Prompt caching: write $5 / read $0.2 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Claude Opus 5.6 batch: input $2 / output $10 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Batch prompt caching: write $2.5 / read $0.1 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24

- Claude Opus 5.5 (`claude-opus-5-5`): input $4 / output $20 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Prompt caching: write $5 / read $0.2 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Claude Opus 5.5 batch: input $2 / output $10 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Batch prompt caching: write $2.5 / read $0.1 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24

- Claude Sonnet 5.6 (`claude-sonnet-5-6`): input $2 / output $10 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Prompt caching: write $2.5 / read $0.1 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Claude Sonnet 5.6 batch: input $1 / output $5 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Batch prompt caching: write $1.25 / read $0.05 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24

- Claude Sonnet 5.5 (`claude-sonnet-5-5`): input $2 / output $10 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Prompt caching: write $2.5 / read $0.1 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Claude Sonnet 5.5 batch: input $1 / output $5 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Batch prompt caching: write $1.25 / read $0.05 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24

- Claude Haiku 5.5 (`claude-haiku-5-5`): input $0.1 / output $0.5 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Prompt caching: write $0.125 / read $0.01 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Claude Haiku 5.5 batch: input $0.05 / output $0.25 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Batch prompt caching: write $0.0625 / read $0.005 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Claude Haiku 5.5 long: input $0.5 / output $2.5 / write $0.625 / read $0.05 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24
- Claude Haiku 5.5 long batch: input $0.25 / output $1.25 / write $0.3125 / read $0.025 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-24

Both current 5.6 releases and the retained 5.5 versions are included above. All six Anthropic entries use published five-minute prompt caching and half-price batch multipliers.

## Google

The [Gemini pricing schedule](https://ai.google.dev/gemini-api/docs/pricing) includes thinking tokens in output. Use the text columns. Gemini 4 [implicit caching](https://ai.google.dev/gemini-api/docs/caching) requires 4,096 tokens in the catalog and has no separate storage fee. Reuse is best effort, even within the stated maximum of 24 hours in memory. The engine uses ordinary input for a miss and the published batch read column for batch hits. It uses the 65,536 default synchronous output limit for these Gemini 4 models.

- Gemini Carbon (`gemini-4-carbon`): input $4 / output $20 per 1M tokens — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-24
- Prompt caching: write $4 / read $0.2 per 1M tokens — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-24
- Gemini Carbon batch: input $2 / output $10 per 1M tokens — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-24
- Batch prompt caching: write $2 / read $0.1 per 1M tokens — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-24

- Gemini Neon (`gemini-4-neon`): input $3 / output $15 per 1M tokens — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-24
- Prompt caching: write $3 / read $0.15 per 1M tokens — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-24
- Gemini Neon batch: input $1.5 / output $7.5 per 1M tokens — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-24
- Batch prompt caching: write $1.5 / read $0.075 per 1M tokens — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-24

- Gemini Hydrogen (`gemini-4-hydrogen`): input $1.5 / output $7.5 per 1M tokens — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-24
- Prompt caching: write $1.5 / read $0.075 per 1M tokens — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-24
- Gemini Hydrogen batch: input $0.75 / output $3.75 per 1M tokens — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-24
- Batch prompt caching: write $0.75 / read $0.0375 per 1M tokens — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-24

- Gemini 3.1 Flash-Lite (`gemini-3.1-flash-lite`): input $0.25 / output $1.5 per 1M tokens — <https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite> — checked 2026-12-24
- Gemini 3.1 Flash-Lite batch: input $0.125 / output $0.75 per 1M tokens — <https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite> — checked 2026-12-24

- Flash-Lite cached input (excluded): standard $0.025 / batch $0.0125 per 1M tokens — <https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite> — checked 2026-12-24
- Flash-Lite cache storage (excluded): standard $1 / batch $0.50 per 1M tokens per hour — <https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite> — checked 2026-12-24

The engine records these Flash-Lite values but omits them from recommendations because it lacks a verified minimum for this model. Do not transfer the Gemini 4 rule.

**Scheduled change (automated by date).** Google announces a Gemini 4 cache write rate of 1.25× input starting **2027-01-12** in its [pricing notice](https://ai.google.dev/gemini-api/docs/pricing) ($5.00/M for Carbon, $3.75/M for Neon, $1.875/M for Hydrogen; batch writes half those rates). [Catalog resolution](packages/engine/src/catalog.ts) stores that effective-dated `schedule` entry on each Gemini 4 model so `optimize()` automatically switches from 1× input before `2027-01-12` UTC to 1.25× input on and after `2027-01-12` UTC. A catalog freshness helper (`catalogFreshness`) flags entries more than 30 days after `checkedOn`.

## Mistral

[Batch processing](https://docs.mistral.ai/inference/batch-processing) lists a 50% discount. Rates below apply it to both token types. [Prompt caching](https://docs.mistral.ai/inference/conversations/advanced/prompt-caching) uses complete blocks of 64 tokens. The engine models only Large 4 cache reads, with provider-managed retention, and skips batch/cache stacking. Small 4 and Ministral have no separate read price in their linked model tables.

- Mistral Large 4 (`mistral-large-4-0`): input $0.7 / output $2.1 per 1M tokens — <https://docs.mistral.ai/models/mistral-large-4-0> — checked 2026-12-24
- Prompt caching: write $0.7 / read $0.07 per 1M tokens — <https://docs.mistral.ai/models/mistral-large-4-0> — checked 2026-12-24
- Mistral Large 4 batch: input $0.35 / output $1.05 per 1M tokens — <https://docs.mistral.ai/models/mistral-large-4-0> — checked 2026-12-24

- Mistral Small 4 (`mistral-small-4-0-26-03`): input $0.15 / output $0.6 per 1M tokens — <https://docs.mistral.ai/models/mistral-small-4-0-26-03> — checked 2026-12-24
- Mistral Small 4 batch: input $0.075 / output $0.3 per 1M tokens — <https://docs.mistral.ai/models/mistral-small-4-0-26-03> — checked 2026-12-24

- Ministral 3 · 3B (`ministral-3-3b-25-12`): input $0.1 / output $0.1 per 1M tokens — <https://docs.mistral.ai/models/ministral-3-3b-25-12> — checked 2026-12-24
- Ministral 3 · 3B batch: input $0.05 / output $0.05 per 1M tokens — <https://docs.mistral.ai/models/ministral-3-3b-25-12> — checked 2026-12-24

The IDs are catalog identifiers from the model cards. Check the provider's API alias before integration. The estimator makes no Mistral calls.

## DeepSeek

The [direct pricing table](https://api-docs.deepseek.com/quick_start/pricing/) has two billable entries. The default below is peak. Weekdays 01:00–04:00 and 06:00–10:00 UTC are peak except Chinese public holidays. The user supplies the off-peak share. The engine weights the whole charge uniformly by that share. No discounted batch rate is used.

- DeepSeek V4 Pro 0813 (`deepseek-v4-pro`): input $1.32 / output $3.96 per 1M tokens — <https://api-docs.deepseek.com/quick_start/pricing/> — checked 2026-12-24
- Prompt caching: write $1.32 / read $0.044 per 1M tokens — <https://api-docs.deepseek.com/quick_start/pricing/> — checked 2026-12-24
- DeepSeek V4 Pro 0813 off-peak: input $0.66 / output $1.98 / read $0.022 per 1M tokens — <https://api-docs.deepseek.com/quick_start/pricing/> — checked 2026-12-24

- DeepSeek V4.1 Flash 1214 (`deepseek-flash`): input $0.3 / output $1.2 per 1M tokens — <https://api-docs.deepseek.com/quick_start/pricing/> — checked 2026-12-24
- Prompt caching: write $0.3 / read $0.006 per 1M tokens — <https://api-docs.deepseek.com/quick_start/pricing/> — checked 2026-12-24
- DeepSeek V4.1 Flash 1214 off-peak: input $0.15 / output $0.6 / read $0.003 per 1M tokens — <https://api-docs.deepseek.com/quick_start/pricing/> — checked 2026-12-24

[Context caching](https://api-docs.deepseek.com/guides/kv_cache) can reuse an exact persisted prefix. In the shared partial-prefix example, the second request creates the unit for a later hit. The engine therefore leaves two requests cold per group. Its one-token lower bound and step are modeling assumptions. They do not guarantee a hit. Eviction, request order and prefix boundaries matter.

The accepted legacy names `deepseek-v4-flash` and `deepseek-v4-flash-vision-exp` resolve to `deepseek-flash`. Neither creates a third model. Together's Flash has separate rates and shares the comparison family.

## Together AI

Use the exact hosted row in [serverless models](https://docs.together.ai/docs/serverless/models). Other precision, fast, spot or unsuffixed variants can have different prices. These text models are outside the [discounted batch list](https://docs.together.ai/docs/inference/batch/overview), so the calculator gives no batch reduction. No cache benefit is applied because the implementation lacks a verified eligibility rule. Its 8,192 output cap is a local safety assumption.

- Kimi K3.1 Pro (`moonshotai/Kimi-K3.1-Pro`): input $2 / output $10 per 1M tokens — <https://docs.together.ai/docs/serverless/models> — checked 2026-12-24

- DeepSeek V4.1 Flash 1214 (`deepseek-ai/DeepSeek-V4.1-Flash-1214`): input $0.24 / output $0.96 per 1M tokens — <https://docs.together.ai/docs/serverless/models> — checked 2026-12-24

- Qwen3.5 9B (`Qwen/Qwen3.5-9B`): input $0.17 / output $0.25 per 1M tokens — <https://docs.together.ai/docs/serverless/models> — checked 2026-12-24

- Kimi K3.1 Pro cached input (excluded): read $0.20 per 1M tokens — <https://docs.together.ai/docs/serverless/models> — checked 2026-12-24
- Flash 1214 cached input (excluded): read $0.0048 per 1M tokens — <https://docs.together.ai/docs/serverless/models> — checked 2026-12-24

Qwen3.5 9B has no listed read price in the [serverless table](https://docs.together.ai/docs/serverless/models). The hosted Flash 1214 price differs from both the unsuffixed Together entry and direct DeepSeek.

## Groq

- openai/gpt-oss-20b: input $0.17 / output $0.36 per 1M tokens — <https://console.groq.com/docs/model/openai/gpt-oss-20b> — checked 2026-12-24

- openai/gpt-oss-20b cached input (excluded from the guard): read $0.09 per 1M tokens — <https://console.groq.com/docs/model/openai/gpt-oss-20b> — checked 2026-12-24

This is an internal extraction cost. [The request](apps/api/src/intake/provider.ts) uses on-demand text generation without tools. The [reservation](apps/api/src/intake/rates.ts) deliberately ignores the cheaper $0.09/M cached input rate. It counts the entire 131,072-token context at 170 nanodollars per token plus the application's 4,096-token completion limit at 360 nanodollars per token. This over-reserves even if the two limits cannot be used simultaneously.

```text
131,072 × 170 + 4,096 × 360 = 23,756,800 nanodollars = $0.0237568
210 attempts × $0.0237568 = $4.988928
211 attempts × $0.0237568 = $5.0126848
```

The [guard](apps/api/src/intake/guard.ts) denies attempt 211 even if the earlier calls were short. Failed calls keep their reservation. The pinned verification interval starts 2026-12-20 and ends before 2027-01-19 UTC. Reviewing the documentation does not renew that interval.

## How to interpret the numbers

- Standard published prices exclude tools, regional premiums, multimodal inputs, free allowances and taxes. The model list is a snapshot. A matching price does not establish current access in every account.
- [Billing](packages/engine/src/billing.ts) allows a user-entered negotiated reduction of 0–100% on the original destination only. An existing batch share or cache policy is already part of the starting bill. Hit rates and delay tolerance come from the workload.
- A nonempty group can carry a storage term of 720 hours × cached prefix millions × hourly price. No enabled policy currently uses a nonzero storage price. The 30-day convention is a modeling choice.
- The [commitment calculation](packages/engine/src/plans.ts) is the assignment's hypothetical 20% reduction of the remaining eligible published-rate spend. It excludes destinations with a negotiated reduction and appears separately from the four technical contributions. It is not a published vendor rate.

# Which models may compete?

A support team may accept a tiny classifier for “billing or technical” but refuse to let it pick tools and issue refunds. [The quality catalog](packages/engine/src/quality.ts) assigns a separate level to each model and task before [the optimizer](packages/engine/src/plans.ts) compares costs. Version `2026-12-24.3` is an editorial rubric. Task tiers govern eligibility; shared published benchmarks confirm or bound score drops and label uncompared pairs transparently as **Untested** instead of blocking migration.

## Reading the matrix

| Level | Meaning in this estimator | Minimum preference |
| ---: | --- | --- |
| 0 | Unverified. Withhold the recommendation, even at the lowest floor. | None |
| 1 | Supported for a bounded task where the caller checks output. | Cheapest that works |
| 2 | General use for the named task, pending evaluation on the team's data. | Good enough is fine |
| 3 | Frontier candidate for especially demanding work in that column. | Must stay frontier |

A higher level passes a lower floor. Unknown IDs have no recommendation evidence. A user's current model can still be priced even when its quality is below the new requirement. A full switch must be allowed. A confirmed route requires both models to qualify and the alternate to be marked small and belong to a different family. Batching, caching and commitment never raise a tier. Token limits can still exclude a qualifying model.

**Every cell links to the evidence the application uses.** The number is the assigned level. The letter tells you how strong the connection is. Across 22 hosted entries and six tasks (132 cells), **G** means guidance for that use (9), **B** means a cited provider benchmark (1), **I** means an indirect engineering judgment (118) and **U** means evidence withheld (4). For U, the link identifies the model reviewed. No benchmark failure is implied. The source links, levels and evidence types were checked against the catalog on 2026-12-24.

| Model and host | Chat | Classification / extraction | Summarisation | Code generation | RAG / Q&A | Agentic / multi-step |
| --- | --- | --- | --- | --- | --- | --- |
| OpenAI · GPT-6.3 Astra | [3I][e1] | [3I][e1] | [3I][e1] | [3G][e2] | [3I][e1] | [3I][e1] |
| OpenAI · GPT-6.2 Sol | [2I][e3] | [2I][e3] | [2I][e3] | [2G][e2] | [2I][e3] | [2G][e2] |
| OpenAI · GPT-6 Luna | [1I][e4] | [2G][e2] | [1I][e4] | [1I][e4] | [1I][e4] | [0U][e4] |
| OpenAI · GPT-5.4 mini | [2I][e5] | [2I][e5] | [2I][e5] | [2I][e5] | [2I][e5] | [2I][e5] |
| Anthropic · Claude Fable 5.2 | [3I][e6] | [3I][e6] | [3I][e6] | [3I][e6] | [3I][e6] | [3G][e6] |
| Anthropic · Claude Opus 5.6 | [3I][e6] | [3I][e6] | [3I][e6] | [3I][e6] | [3I][e6] | [3G][e6] |
| Anthropic · Claude Opus 5.5 | [3I][e6] | [3I][e6] | [3I][e6] | [3I][e6] | [3I][e6] | [3G][e6] |
| Anthropic · Claude Sonnet 5.6 | [2I][e6] | [2I][e6] | [2I][e6] | [2I][e6] | [2I][e6] | [2I][e6] |
| Anthropic · Claude Sonnet 5.5 | [2I][e6] | [2I][e6] | [2I][e6] | [2I][e6] | [2I][e6] | [2I][e6] |
| Anthropic · Claude Haiku 5.5 | [1I][e6] | [2G][e6] | [1I][e6] | [1I][e6] | [1I][e6] | [1I][e6] |
| Google · Gemini Carbon | [3I][e7] | [3I][e7] | [3I][e7] | [3I][e7] | [3I][e7] | [3I][e7] |
| Google · Gemini Neon | [2I][e8] | [2I][e8] | [2I][e8] | [3I][e8] | [3I][e8] | [2I][e8] |
| Google · Gemini Hydrogen | [2I][e9] | [2I][e9] | [2I][e9] | [2I][e9] | [2I][e9] | [2I][e9] |
| Google · Gemini 3.1 Flash-Lite | [1I][e10] | [2G][e10] | [1I][e10] | [0U][e10] | [1I][e10] | [1I][e10] |
| Mistral · Mistral Large 4 | [2I][e11] | [2I][e11] | [2I][e11] | [2I][e11] | [2I][e11] | [2I][e11] |
| Mistral · Mistral Small 4 | [2I][e12] | [2I][e12] | [2I][e12] | [2I][e12] | [2I][e12] | [1I][e12] |
| Mistral · Ministral 3 · 3B | [1I][e13] | [1I][e13] | [1I][e13] | [0U][e13] | [1I][e13] | [0U][e13] |
| DeepSeek · DeepSeek V4 Pro 0813 | [2I][e14] | [2I][e14] | [2I][e14] | [2I][e14] | [2I][e14] | [2I][e14] |
| DeepSeek · DeepSeek V4.1 Flash 1214 | [2I][e14] | [2I][e14] | [2I][e14] | [2I][e14] | [2I][e14] | [2B][e14] |
| Together AI · Kimi K3.1 Pro | [2I][e15] | [2I][e15] | [2I][e15] | [2I][e15] | [2I][e15] | [2I][e15] |
| Together AI · DeepSeek V4.1 Flash 1214 | [2I][e14] | [2I][e14] | [2I][e14] | [2I][e14] | [2I][e14] | [2I][e14] |
| Together AI · Qwen3.5 9B | [1I][e16] | [1I][e16] | [1I][e16] | [1I][e16] | [1I][e16] | [1I][e16] |

[e1]: https://developers.openai.com/api/docs/models/gpt-6.3-astra
[e2]: https://developers.openai.com/api/docs/guides/model-selection
[e3]: https://developers.openai.com/api/docs/models/gpt-6.2-sol
[e4]: https://developers.openai.com/api/docs/models/gpt-6-luna
[e5]: https://developers.openai.com/api/docs/models/gpt-5.4-mini
[e6]: https://platform.claude.com/docs/en/models/overview
[e7]: https://ai.google.dev/gemini-api/docs/models/gemini-4-carbon
[e8]: https://ai.google.dev/gemini-api/docs/models/gemini-4-neon
[e9]: https://ai.google.dev/gemini-api/docs/models/gemini-4-hydrogen
[e10]: https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite
[e11]: https://docs.mistral.ai/models/mistral-large-4-0
[e12]: https://docs.mistral.ai/models/mistral-small-4-0-26-03
[e13]: https://docs.mistral.ai/models/ministral-3-3b-25-12
[e14]: https://api-docs.deepseek.com/updates/
[e15]: https://huggingface.co/moonshotai/Kimi-K3.1-Pro
[e16]: https://huggingface.co/Qwen/Qwen3.5-9B

## Why these placements

Each rationale below applies to the linked cells in its row. Task evidence is interpreted differently by column. For chat I look for following instructions over turns. For extraction I look for structured answers and field selection. For summaries I use writing and document comprehension as proxies for keeping key facts. For code I favor implementation and debugging evidence. For retrieval-augmented generation (RAG) I look for answers grounded in supplied text. For agents I look for sustained tool use and recovery from mistakes. Structured output alone cannot prove correct labels, and a long context alone cannot prove faithful answers.

### OpenAI

- **Astra.** The [selection guide][e2] describes difficult implementation and debugging. The [model description][e1] supports reasoning and iterative tool use. The highest chat, extraction, summary and Q&A levels extrapolate from following complex instructions and synthesizing information. In particular, a frontier extraction score needs a task-specific test.
- **Sol.** Everyday coding and multistep app work are named uses in the [guide][e2]. Document writing and general instruction following support ordinary chat, summary, field extraction and Q&A. There is no separate basis here for promoting those tasks above General.
- **Luna.** Routine triage and extracting fields are explicit uses. The narrower positioning supports short answers, simple rewriting, focused edits and bounded Q&A at level 1. The catalog withholds autonomous workflows even if the API exposes tools.
- **GPT-5.4 mini.** The [model card][e5] highlights code, computer use and subagents. General instructions and structured responses motivate level 2 for chat and classification. Summary and grounded Q&A use weaker proxies. A coding subagent's success does not establish independent long-horizon performance.

### Anthropic

- **Fable 5.2.** [Anthropic's overview][e6] places it on hard reasoning and sustained agents. Frontier coding and synthesis are plausible transfers. The chat, extraction, summarisation and retrieval cells still require comparison with simpler models on actual customer cases.
- **Opus 5.6 & 5.5.** [Anthropic's current overview][e6] highlights Opus 5.6 with 1M context and adaptive thinking for sustained coding, research and tool workflows, alongside the [Opus 5.5 release](https://www.anthropic.com/claude-opus-5-5). Dialogue, constrained extraction, summarisation and grounded answers inherit a broad reasoning judgment. The application classifies both agent cells as guidance.
- **Sonnet 5.6 & 5.5.** Both [Sonnet 5.6][e6] and the [5.5 release](https://www.anthropic.com/claude-sonnet-5-5) sit at General across all six tasks for balanced speed, coding and tool workloads. Check domain factuality and benchmarks separately because 5.6 does not yet appear in the third-party benchmark snapshots below.
- **Haiku 5.5.** The [overview][e6] specifically recommends high-volume classification and extraction. The lighter profile motivates Supported for short conversations, summaries, small code changes, Q&A and limited tool work. Routing a request is a weaker claim than completing its entire workflow.

### Google

- **Carbon.** The [card][e7] emphasizes advanced reasoning and complex engineering. Those capabilities inform code, knowledge synthesis and agent judgments. The across-the-board Frontier levels for chat, labels and summaries are extrapolations. A clean JSON response can still contain a wrong label.
- **Neon.** [Complex software engineering and knowledge work][e8] explain the two higher placements. The transfer from knowledge work to grounded RAG is particularly uncertain. General chat, structured output, document processing and agent support warrant evaluation at level 2.
- **Hydrogen.** [Everyday code and agent workflows][e9] support ordinary tool-assisted work. The remaining four ratings use text generation, structured responses and context handling as indirect signals. A large input window is useful for summaries but does not measure omission rates.
- **Flash-Lite.** [Simple extraction][e10] motivates General for short predictable labels. Fast responses and lightweight workflows suggest Supported for chat, summaries, bounded Q&A and short agent steps. Coding remains unverified in the catalog.

### Mistral

- **Large 4.** [Instruction following, reasoning, structured output and tools][e11] support ordinary dialogue, extraction and agent steps. Document work informs summaries and Q&A. General coding is an inference from technical reasoning, with no common coding benchmark cited here.
- **Small 4.** The [model card][e12] combines instruction, reasoning and Devstral capabilities. This supports General coding and text work, including schema-driven labels and document questions. Tool access alone gives less confidence in autonomous recovery, so agents stay at 1.
- **Ministral 3 3B.** The [compact model][e13] supports chat, structured answers and document Q&A. Bounded summarisation is inferred from those capabilities. Code and independent tool orchestration have no qualifying rating.

### DeepSeek and hosted models

- **V4 Pro 0813.** The [August release notes][e14] describe coding and agent improvements. General chat, extraction, summary and Q&A derive from instructions and reasoning. The code caps all six at General because results depend on the surrounding workflow.
- **V4.1 Flash 1214, direct.** The [December update][e14] reports **83.3 on OSWorld V2.1's offline subset of 82 tasks**. This is the provider's result under its evaluation conditions. It supports the agent placement without establishing a general success rate. Coding evidence and instruction following motivate the other General ratings. It says little about summary faithfulness.
- **Kimi K3.1 Pro on Together AI.** [Moonshot's card][e15] covers research, code and long-running tool tasks. Those suggest General coding, Q&A and agent use. Chat, labels and summaries are transfers from broader text handling. The hosted NVFP4 configuration needs its own evaluation.
- **Flash 1214 on Together AI.** This row inherits the direct release's General judgments for all six tasks. [Together lists FP4][hosted]. The direct benchmark cannot be attributed to this deployment. The optimizer prices both hosts but shows one family in the comparison.
- **Qwen3.5 9B on Together AI.** [Qwen's card][e16] includes reasoning and tool use. The catalog takes a cautious entry-level position across dialogue, labels, short summaries, small code tasks, supplied-context Q&A and short tool sequences. [The hosted FP8 row][hosted] has no equivalent per-task evaluation here.

[hosted]: https://docs.together.ai/docs/serverless/models

## How the recommendation uses evidence

The [policy](packages/engine/src/capability.ts) checks each destination for full switches and partial routes. The task floor and model limits always apply. A model with a published score can still be ineligible.

- **Preserve current capability** requires the same or a higher editorial level. If the current and candidate models share a published evaluation, the candidate's score must be at least as high (**Tested**). If they share no evaluation, eligibility still passes on task tier and the candidate receives an **Untested** confidence label. Keeping the existing host needs no new evidence (**Same model**).
- **Balanced savings** keeps the chosen task tier and tolerates a tested drop of five percentage points or 0.50 points out of ten (**Tested**). This is a product choice based on 5% of each scale's full range. Uncompared pairs remain eligible on task tier and are labeled **Untested**. Neither allowance establishes statistical equivalence.
- **Maximum savings** also permits tested score drops beyond the Balanced bound after tier and app checks pass. A missing score means **Untested**. The optimizer never treats it as zero.

For example, the agent test gives Hydrogen 53.53% and direct Flash 1214 44.95%. The 8.58 percentage point drop still rules out both Preserve and Balanced (`Benchmark drop exceeds`). Hosted Flash has no matching result on Terminal-Bench 4.1, so under task-tier eligibility it remains eligible with an explicit **Untested** confidence badge rather than blocking Direct API recommendations. For tagging, GPT-5.4 mini lacks a common evaluation with Luna; both share level 2 (`General`) for Classification / extraction, so Preserve already unlocks the move to Luna (`Untested`) while highlighting the ±15% tokenization/length range.

### Application checks

[Antigravity](https://antigravity.google/docs/models/) lists Gemini Hydrogen, Neon and Carbon among our priced choices. [Cursor](https://cursor.com/docs/models) lists those three Gemini 4 models plus Claude Haiku 5.5, Sonnet 5.5 & 5.6, Opus 5.5 & 5.6, Fable 5.2, GPT-6 Luna, GPT-6.2 Sol and GPT-6.3 Astra. These are conservative intersections checked on 2026-12-24. Check plan limits, retention permissions, reasoning settings and actual charges separately. A model listing does not certify access through an account. Direct API permits migration. Other app blocks new destinations until compatibility can be established. None of these restrictions prevents pricing the current workload.

## Published comparisons

On 2026-12-24 the [comparison tables](packages/engine/src/benchmarks.ts) were checked against seven public evaluations. The 44 observations below use exact catalog IDs. Missing entries have no accepted result here. Each score is a published point estimate, stored as integer hundredths of its own unit. No models were run for this review. Fronset uses [AI judge ratings](https://fronset.ai/benchmark/methodology/) with confidence intervals. Its ratings are separate from accuracy percentages. The combined classification and extraction menu can use either test, but both models must share one. Check which subtask the recommendation names before using it.

### Chat · [Scale MultiChallenge · multi-turn conversation](https://labs.scale.com/leaderboard/multichallenge)

Multi-turn instruction following and memory. Scale lists high reasoning for the matched entries except Flash-Lite, which has no mode label. The table uses the absolute score, independent of the statistical rank.

| Catalog ID | Score (%) |
| --- | ---: |
| `gemini-4-carbon` | 85.90 |
| `gemini-4-hydrogen` | 80.60 |
| `claude-fable-5-2` | 80.40 |
| `gpt-6.2-sol` | 72.00 |
| `claude-haiku-5-5` | 67.67 |
| `gemini-3.1-flash-lite` | 60.61 |

### Classification / extraction · [Fronset · topic classification](https://fronset.ai/benchmark/task/topic-section-assignment/)

Assigning content to a topic tests label selection. It does not demonstrate schema fidelity on an extraction pipeline.

| Catalog ID | Rating out of 10 |
| --- | ---: |
| `gemini-4-neon` | 8.51 |
| `gpt-6.2-sol` | 8.50 |
| `gemini-4-hydrogen` | 8.42 |
| `gemini-4-carbon` | 8.40 |

### Classification / extraction · [Fronset · atomic fact extraction](https://fronset.ai/benchmark/task/atomic-fact-claim-extraction/)

Breaking a passage into individual factual claims tests extraction. Use the topic test separately for classification.

| Catalog ID | Rating out of 10 |
| --- | ---: |
| `gpt-6-luna` | 7.68 |
| `claude-opus-5-5` | 6.61 |
| `claude-haiku-5-5` | 6.50 |

### Summarisation · [Fronset · structured content summarisation](https://fronset.ai/benchmark/task/structured-content-summarization/)

Coverage and fidelity of structured summaries may transfer poorly to long transcripts or creative rewriting.

| Catalog ID | Rating out of 10 |
| --- | ---: |
| `gpt-6-luna` | 8.55 |
| `claude-haiku-5-5` | 8.35 |
| `gpt-6.2-sol` | 8.32 |
| `claude-sonnet-5-5` | 8.28 |
| `claude-opus-5-5` | 7.94 |
| `gemini-4-hydrogen` | 7.72 |
| `gemini-4-neon` | 7.68 |
| `gemini-4-carbon` | 7.59 |

### Code generation · [Code Migration v1.1 · Pi](https://www.vals-ai.com/benchmarks/code-migration-v1-1)

This tests changes to an existing codebase under Pi. No older migration version or other agent result is substituted.

| Catalog ID | Score (%) |
| --- | ---: |
| `gpt-6.3-astra` | 91.83 |
| `claude-sonnet-5-5` | 86.88 |
| `claude-fable-5-2` | 83.27 |
| `claude-opus-5-5` | 81.01 |
| `claude-haiku-5-5` | 52.36 |
| `deepseek-v4-pro` | 51.99 |
| `gpt-6-luna` | 46.67 |

### RAG / Q&A · [FACTS Grounding · supplied documents only](https://www.kaggle.com/facts-leaderboard)

The combined public and private Grounding score measures answers given source material. It excludes the retriever and is separate from the full FACTS suite.

| Catalog ID | Score (%) |
| --- | ---: |
| `gemini-4-neon` | 81.60 |
| `gemini-4-hydrogen` | 78.70 |
| `gpt-6.2-sol` | 78.00 |
| `gemini-4-carbon` | 77.20 |
| `gpt-6-luna` | 76.70 |

### Agentic / multi-step · [Terminal-Bench 4.1 · Mini-SWE-agent](https://www.vals-ai.com/benchmarks/terminal-bench-4-1)

These scores use the same agent harness for terminal tasks. A different tool budget or editor may change the result.

| Catalog ID | Score (%) |
| --- | ---: |
| `gpt-6.3-astra` | 71.72 |
| `claude-fable-5-2` | 66.16 |
| `gemini-4-carbon` | 64.14 |
| `claude-sonnet-5-5` | 63.64 |
| `gemini-4-neon` | 63.64 |
| `claude-opus-5-5` | 62.12 |
| `gpt-6.2-sol` | 58.08 |
| `gemini-4-hydrogen` | 53.53 |
| `deepseek-flash` | 44.95 |
| `claude-haiku-5-5` | 35.86 |
| `mistral-large-4-0` | 26.26 |

## Review priorities

**Withheld** means GPT-6 Luna on agents, Flash-Lite on code, and Ministral 3 3B on code and agents. **Indirect** means the link supplies a capability or model description. The exact tier remains unproven. All 118 indirect placements remain judgments. The weakest claims to verify first are the frontier blanket ratings on routine extraction and summaries, Neon's RAG level, cross-host quality parity and model-size-based downgrades. None of the exact numerical tiers is a provider guarantee.

Before switching, compare the current and proposed model on the same held-out requests with identical tools, retrieval inputs and grading. Check missed categories and invalid fields for tagging, factual omissions for summaries, cited support for RAG, passing tests for code and completed tasks with safe tool use for agents. Different tokenizers, reasoning budgets, harnesses, quantization and benchmark subsets prevent a fair ranking by unrelated public scores. No such customer evaluation has been run here.

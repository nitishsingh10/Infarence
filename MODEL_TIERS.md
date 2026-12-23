# Which models may compete?

A support team may accept a tiny classifier for “billing or technical” but refuse to let it pick tools and issue refunds. [The quality catalog](packages/engine/src/quality.ts) assigns a separate level to each model and task before [the optimizer](packages/engine/src/plans.ts) compares costs. Version `2026-12-19.3` is an editorial rubric. It is not the result of a common evaluation run.

## Reading the matrix

| Level | Meaning in this estimator | Minimum preference |
| ---: | --- | --- |
| 0 | Unverified. Withhold the recommendation, even at the lowest floor. | None |
| 1 | Supported for a bounded task where the caller checks output. | Cheapest that works |
| 2 | General use for the named task, pending evaluation on the team's data. | Good enough is fine |
| 3 | Frontier candidate for especially demanding work in that column. | Must stay frontier |

A higher level passes a lower floor. Unknown IDs have no recommendation evidence. A user's current model can still be priced even when its quality is below the new requirement. A full switch must be allowed. A confirmed route requires both models to qualify and the alternate to be marked small and belong to a different family. Batching, caching and commitment never raise a tier. Token limits can still exclude a qualifying model.

**Every cell links to the evidence the application uses.** The number is the assigned level. The letter tells you how strong the connection is. Across 20 hosted entries and six tasks, **G** means guidance for that use (8), **B** means a cited provider benchmark (1), **I** means an indirect engineering judgment (107) and **U** means evidence withheld (4). For U, the link identifies the model reviewed, not a claim that it failed a benchmark. I checked the sources on 2026-12-23.

| Model and host | Chat | Classification / extraction | Summarisation | Code generation | RAG / Q&A | Agentic / multi-step |
| --- | --- | --- | --- | --- | --- | --- |
| OpenAI · GPT-6.3 Astra | [3I][e1] | [3I][e1] | [3I][e1] | [3G][e2] | [3I][e1] | [3I][e1] |
| OpenAI · GPT-6.2 Sol | [2I][e3] | [2I][e3] | [2I][e3] | [2G][e2] | [2I][e3] | [2G][e2] |
| OpenAI · GPT-6 Luna | [1I][e4] | [2G][e2] | [1I][e4] | [1I][e4] | [1I][e4] | [0U][e4] |
| OpenAI · GPT-5.4 mini | [2I][e5] | [2I][e5] | [2I][e5] | [2I][e5] | [2I][e5] | [2I][e5] |
| Anthropic · Claude Fable 5.2 | [3I][e6] | [3I][e6] | [3I][e6] | [3I][e6] | [3I][e6] | [3G][e6] |
| Anthropic · Claude Opus 5.5 | [3I][e6] | [3I][e6] | [3I][e6] | [3I][e6] | [3I][e6] | [3G][e6] |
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
- **Opus 5.5.** The [version-specific release](https://www.anthropic.com/claude-opus-5-5) is useful because the catalog's overview now foregrounds 5.6. Sustained work on code and knowledge tasks supports the agent and code placements. Dialogue, constrained extraction, summarisation and grounded answers inherit a broad reasoning judgment. The application calls the agent cell guidance, not a benchmark.
- **Sonnet 5.5.** The [5.5 release](https://www.anthropic.com/claude-sonnet-5-5) provides context for general technical and tool-assisted work. The same intermediate floor extends to dialogue, extraction, summaries and Q&A through instruction following. Check domain factuality separately.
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

## Review priorities

**Withheld** means GPT-6 Luna on agents, Flash-Lite on code, and Ministral 3 3B on code and agents. **Indirect** means the link supplies a capability or model description, not proof of the exact tier. All 107 indirect placements remain judgments. The weakest claims to verify first are the frontier blanket ratings on routine extraction and summaries, Neon's RAG level, cross-host quality parity and model-size-based downgrades. None of the exact numerical tiers is a provider guarantee.

Before switching, compare the current and proposed model on the same held-out requests with identical tools, retrieval inputs and grading. Check missed categories and invalid fields for tagging, factual omissions for summaries, cited support for RAG, passing tests for code and completed tasks with safe tool use for agents. Different tokenizers, reasoning budgets, harnesses, quantization and benchmark subsets prevent a fair ranking by unrelated public scores. No such customer evaluation has been run here.

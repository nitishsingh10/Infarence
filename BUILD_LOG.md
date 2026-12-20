# Build LOGS 

## Day 1 — 2026-12-18
**Hours worked:** 2 hours

**Shipped today:**
- Reviewed and understood the problem statement and assignment constraints.
- Researched existing products, including TrueFoundry and BenchLM.ai.
- Prepared an initial plan for the project architecture and cost engine.


**Learned:**
- Existing products offer features such as model comparison, cost estimation and intelligent routing.
- Identified an opportunity to combine workload analysis, deterministic cost optimization and explainable recommendations into a single workflow.

**Stuck on:** 
- Finalizing the architecture and deciding how different optimization strategies should interact without double-counting savings.

**Tomorrow:** 
- Research LLM pricing across different providers and finalize the system architecture.


## Day 2 — 2026-12-19
**Hours worked:** 5 hours

**Shipped today:**
- Next.js frontend and Express backend.
- Independent TypeScript cost engine.
- Single-workload and multi-workload estimators.
- Pricing catalog covering six providers.
- Task-specific quality filtering.
- Five optimization strategies.
- Savings breakdown and recommendations.
- Local storage persistence.
- Automated testing and GitHub Actions.
- Fixed batching recommendation bug

**Learned:** 
- LLM providers charge separately for input and output tokens, often at different rates.
- Prompt caching rules, minimum token requirements and cache write costs vary across providers.
- Calculating savings sequentially prevents multiple optimization strategies from claiming the same savings.
- Integer arithmetic helps avoid floating-point precision errors when calculating small monetary amounts.
- Higher online cache hit rates can sometimes outweigh batch processing discounts.
- Comparing eligible plans using predefined mathematical rules produces reproducible recommendations.

**Stuck on:** 
- Batching recommendation bug — The calculated savings were correct, but the recommendation suggested increasing batching when reducing it was cheaper. Fixed this by comparing actual request counts and added regression tests.
- DeepSeek model coverage — Only two distinct directly available models were identified. Legacy aliases resolve to existing models. Documented this limitation transparently.

**Tomorrow:** 
- Integrate AI-assisted plain-English workload intake.
- Implement editable extraction previews.
- Implement private caching for repeated intake requests.
- Implement manual fallback behavior.
- Enforce the shared $5 daily API spending limit.


## Day 3 — 2026-12-20
**Hours worked:** 4 hours

**Shipped today:**
- Integrated Groq API for plain-English workload extraction.
- Implemented structured AI responses with Zod schema validation.
- Added editable extraction previews with indicators for AI-inferred values.
- Implemented private session-based caching with a 30-minute expiration.
- Added manual fallback for failed, invalid or timed-out AI responses.
- Integrated Neon PostgreSQL for shared API budget enforcement.
- Implemented a $5 daily API spending limit and per-IP rate limiting.
- Fixed ambiguous hosting provider identification and cross-workload model assignment.
- Improved daily, weekly and annual request-volume conversions.
- Resolved Groq structured output validation failures.
- Successfully verified live Groq API and database connectivity.
- Expanded automated test coverage to 101 unit and integration tests, alongside 22 browser tests.

**Learned:**
- Structurally valid JSON can still contain factually incorrect information.
- AI-generated information requires deterministic validation before entering the cost engine.
- Model identity and hosting provider are separate concepts, as the same model can be served by multiple providers at different prices.
- Reserving the maximum possible API cost before making a request prevents concurrent requests from exceeding the shared daily budget.
- Exact-match caching prevents incorrect reuse of AI responses for similar descriptions containing different numerical values.

**Stuck on:**
- Ambiguous hosting providers — The AI was selecting a provider based on the model name. Resolved by requiring explicit hosting evidence or manual selection.
- Cross-workload model assignment — Models belonging to one workload were incorrectly assigned to another. Resolved through workload-specific passage validation.
- Fractional request volumes — Four annual requests were being rounded to zero monthly requests. Resolved by requiring an explicit monthly assumption.
- Groq API returned HTTP 400 due to an unsupported field in the generated response. Resolved by redesigning the structured output schema.

**Tomorrow:**
- Resolve the remaining AI intake validation edge cases.
- Implement server-side report generation and persistence using Neon PostgreSQL.
- Implement email-based lead capture and transactional email delivery.
- Implement public shareable report URLs with privacy protection.
- Implement dynamic Open Graph previews.
- Continue engineering documentation and schedule customer conversations.

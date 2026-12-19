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

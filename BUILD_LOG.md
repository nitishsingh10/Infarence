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



## Day 4 — 2026-12-21
**Hours worked:** 3 hours

**Shipped today:**
- Implemented server-side report generation and persistence using Neon PostgreSQL.
- Implemented immutable report snapshots with pricing and engine versions.
- Implemented public shareable report URLs with privacy protection.
- Integrated Resend for transactional email delivery.
- Implemented email-based lead capture with separate consent for follow-ups and price alerts.
- Added dynamic Open Graph previews for shared reports.
- Implemented duplicate submission protection and API rate limiting.
- Added server-side recalculation before saving reports.
- Improved batch optimization to account for rounded cache hits.

**Learned:**
- Client-side calculations improve responsiveness, while server-side recalculation protects the integrity of saved reports.
- Immutable snapshots preserve historical estimates even when model pricing changes.
- Idempotency prevents duplicate database records and repeated email deliveries during retries.
- Public report data and private customer information should be stored separately.

**Stuck on:**
- Batch optimization — Comparing only the minimum and maximum batching percentages could overlook cheaper intermediate combinations due to rounded cache hits. Improved the optimization algorithm.
- Sample workload persistence — Interacting with sample input fields without changing their values could cause them to be retained during AI intake. Further regression testing is required.
- Email submission handling — Delayed responses from previous submissions could affect newly opened dialogs. Resolved by isolating submission sessions.
- Code readability — Identified duplicated validation helpers, ambiguous naming and insufficient separation between logical blocks. Planned a readability refactor.

**Tomorrow:**
- Complete the code readability and maintainability refactor.
- Resolve remaining identified bugs.
- Finalize UI/UX and visual design.
- Improve mobile responsiveness and accessibility.
- Deploy the frontend and backend.
- Verify production functionality and Lighthouse scores.
- Continue assignment documentation and customer interviews.


## Day 5 — 2026-12-22
**Hours worked:** 2 hours

**Shipped today:**
- Completed the code readability and maintainability refactor.
- Improved variable naming, logical spacing, comments and separation of responsibilities.
- Fixed the sample workload persistence bug identified on Day 4.
- Implemented live cost estimates for mobile and tablet users.
- Verified manual calculator fallback when AI services are unavailable.

**Learned:**
- Separating formatting changes from actual user input prevents unintended application state changes.
- Responsive design involves maintaining usability throughout the entire user journey.
- Automatically navigating users to invalid fields improves the experience when working with multiple workloads.
- Financial applications must preserve numerical precision while ensuring readability across different screen sizes.
- Testing compiled production builds helps identify integration issues that isolated unit tests may miss.
- Database migrations should be repeatable without corrupting existing database structures.
- Meaningful naming, comments and separation of responsibilities make complex business logic easier to understand and maintain.

**Stuck on:**
- Sample workload persistence — Focusing and leaving a numeric input without changing its value incorrectly marked the sample as user-created. Resolved by separating display formatting from actual input changes and adding regression tests.
- Mobile estimation experience — Users had to scroll repeatedly between workload inputs and calculated results. Resolved by adding a live estimate shortcut.
- Hidden validation errors — Invalid fields inside collapsed workloads were difficult to locate. Resolved through automatic navigation and focus management.
- Monetary precision on smaller screens — Large financial values caused layout issues. Improved responsive formatting while preserving calculation precision.

**Tomorrow:**
- Complete all remaining assignment documentation.
- Conduct and document genuine customer conversations.
- Finalize pricing sources and model tier justifications.
- Complete GTM strategy and unit economics.
- Verify production deployment and Lighthouse scores.
- Perform final end-to-end testing.
- Verify all mandatory submission requirements.
- Complete the final submission.


## Day 6 — 2026-12-23
**Hours worked:** 3 hours

**Shipped today:**
- Completed the technical and entrepreneurial documentation drafts.
- Documented the system architecture, data flow and major engineering trade-offs.
- Documented pricing sources for 20 model entries across six providers.
- Documented task-specific model quality tiers and supporting evidence.
- Documented the complete AI intake prompt, response schema and prompt evolution.
- Worked on frontend and backend deployment using Vercel and Render..
- Added a custom domain to Resend for transactional email delivery.

**Learned:**
- A successful local production build does not guarantee a successful cloud deployment because dependency installation and environment configuration can differ.
- Monorepo deployments require careful handling of shared dependencies and workspace-level development packages.
- Transactional email providers require domain verification before sending emails to arbitrary recipients.
- Model pricing and quality assessments need traceable sources and regular revalidation.
- A free cost optimization tool can generate business value by identifying potential customers with significant recurring infrastructure expenditure.
- Customer acquisition costs include the time spent acquiring users even when no money is spent on advertisements.
- Qualified business opportunities are a more meaningful success metric for Infarence than daily active users.
- Technical documentation becomes considerably easier to maintain when implementation responsibilities are clearly separated.

**Stuck on:**
- Vercel deployment — The frontend compiled successfully but failed during TypeScript validation because the workspace installation excluded @types/node from the repository root. Tested a solution by explicitly including root workspace dependencies during installation.
- Transactional email delivery — Resend's default testing domain restricted email delivery to the registered account. Added a custom domain and configured the sender address for production delivery.
- Pricing documentation — Different providers use different pricing structures, caching policies and eligibility conditions. Documented these differences along with their sources and limitations.
- Unit economics — Estimating customer acquisition costs and conversion rates without historical customer data required clearly stated assumptions and mathematical projections.

**Tomorrow:**
- Complete the remaining customer conversation documentation.
- Complete the personal retrospective.
- Verify production deployment and transactional email delivery.
- Run Lighthouse audits on the deployed application.
- Record and upload the product demonstration video.
- Update the README with the final deployment and demonstration links.
- Review all documentation against the original assignment requirements.
- Complete final end-to-end testing and submit the assignment.



## Day 7 — 2026-12-24
**Hours worked:** 9 hours

**Shipped today:**
- Fixed guided-estimation parsing and scenario selection (per-user vs aggregate activity counts, minute-based durations, per-session vs monthly token scoping, and Low / Middle / High scenario selection).
- Updated the engine capability policy (2.3.0) so task quality tiers govern eligibility and missing benchmark pairs display Untested instead of blocking valid recommendations.
- Added Claude Opus 5.6 and Claude Sonnet 5.6 (22 catalog models across 6 hosts, catalog 2026-12-24.1, quality 2026-12-24.3), automated over-30-day catalog freshness warnings, and effective-dated rate schedules (2027-01-12 Gemini 4 cache write surcharge).
- Added traffic-pattern (Steady traffic vs Occasional bursts) cache hit suggestions, ±15% switched-traffic savings ranges, separate unconfirmed Potential routing saving, step-order explanations (Model switch/routing to Batching to Caching), and always-visible 3-option comparisons including rejected models and reasons.
- Added live forex currency conversion (/api/forex) and moved the workload breakdown off the main estimator page  onto the dedicated breakdown page so the form and sticky estimate panel fit cleanly on screen.
- Added a Quality of work if switched impact card directly on estimates, plus Cards / Details views, View other suggested options, and clickable option cards that open a full modal with interactive cost, stage, and traffic/cache mix graphs.


**Learned:**
- Blocking switches whenever a shared benchmark score was missing caused conservative defaults to stay on the current model too often; decoupling task-tier eligibility from benchmark confidence (Tested vs Untested) keeps recommendations useful while staying honest about missing comparisons.
- Leaving idle native dialog elements in multiple repeated list items creates duplicate IDs and strict-selector conflicts; mounting dialogs on demand with unique generated IDs avoids collisions.


**Stuck on:**
- Duplicate dialog selectors and stacked text spacing — Fixed duplicate DOM IDs, conditionally mounted option modals, deduplicated guided workload task titles (Guided · Code generation), and replaced negative-margin caption styles in the quality impact card.
- Sample baseline propagation across tests — Unlocking tier-matched Untested switches shifted default sample tagging from GPT-5.4 mini ($195) to GPT-6 Luna ($25, total savings $534.92/mo), requiring updates to E2E expectations including forked saved reports ($449.96) tested in Postgres CI.

**Tomorrow:**
- Nothing as today is the submission day


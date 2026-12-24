# Infarence retrospective

*Draft for personal review. Confirm the choice of hardest bug, add any firsthand debugging details and replace the rating blanks before submission.*

## 1. The hardest bug to explain

A reviewer found two numbers that should have been easy to reconcile. The original workload batched 50,000 requests. The recommendation batched zero. The monthly bill fell from $49.50 to $34, yet the explanation told the visitor to move more work into batch.

The first question was whether the bill or the sentence was wrong. The $15.50 difference checked out. With enough online cache reuse, giving up that reuse to get half-price processing can actually cost more. The original explanation used the saving attributed to batching to infer which way the traffic moved. That number answers a different question. Commit `b108843` compared the actual before and after counts and added a regression for the reversal.

That correction still left a harder search problem. A later review showed that allowing more requests to wait could increase the cheapest reported bill. A simple check is to take ten calls at a 50% online hit rate. With two batched calls, eight remain online and four can hit. With three batched calls, seven remain online and only three can hit. The two-call option should remain available.

Commit `c40da14` checks candidates around cold starts and the ends of repeating percentage remainders. The [billing tests](packages/engine/tests/billing.test.ts) check the $0.0124 two-call optimum and compare the bounded search with exhaustive enumeration. A useful invariant came out of the bug. Relaxing a constraint cannot make the previous feasible plan disappear.

## 2. Reversing the default recommendation

The earlier comparison let a cheaper model compete once it cleared the workload's quality floor. That made it easy to demonstrate savings. It also gave the same treatment to two different questions. Can a model handle this kind of task at all? Is there evidence that it will preserve the capability the customer already pays for?

A coding example made the distinction concrete. Gemini Hydrogen cost $23.328 for 360 calls under the entered assumptions. The inexpensive hosted Flash alternative came to about $3.32. The screenshot prompted a question about whether the suggested models were really as capable as Hydrogen. A shared General label gave no convincing answer. Even a result for direct Flash would leave uncertainty about the separately hosted version.

The change in `bcf590e` moved the burden of evidence to the replacement. Preserve now requires a comparable score and a sufficient task rating. An editor can rule out a destination independently of cost. A missing comparison can leave zero switching savings. The visitor can still test a less restrictive strategy and inspect the evidence gap.

The [sample](README.md#reproduce-the-sample) makes this reversal measurable. The default saves $364.92 per month. Changing only the tagger to Maximum saves $534.92. The extra $170 is a useful price for a decision. Is it worth evaluating a new model on actual ticket categories? Until that evaluation, the smaller saving is the more defensible starting point.

## 3. How the intake prompt changed

The first [Groq adapter](apps/api/src/intake/provider.ts) in `7d6cff2` already asked for uncertain values to be left blank. It requested literal model mentions and instructed the model to keep the period stated by the visitor. Two kinds of failure survived those instructions.

One was structural. The development log records a Groq HTTP 400 when a generated list contained an unsupported inference field. The application never received a usable draft. Commit `3ae833f` gave every permitted field a required boolean flag. The adapter turns the true flags into the list the editor expects. A rejected generation now produces a safe error and a path back to manual entry.

The other was semantic. Consider the reported input “Support uses GPT-6 Luna, not GPT-5.4 mini.” A simulated completion selected mini and quoted it exactly. The original mention check could find that name. The sentence explicitly rules it out. Commit `b3e30a8` added a contrast example to the prompt and a deterministic check on the surrounding words. Separate passage checks prevent borrowing another workload's model.

Another regression supplies 120 chats every day but returns a monthly period. Clear textual evidence now overrides that answer, yielding 3,650 monthly calls. The [fixtures](packages/engine/tests/intake.test.ts) demonstrate what the validator accepts. They cannot measure how often Groq makes these mistakes. That is why editing and confirmation remain part of the workflow.

## 4. Using AI coding tools and checking their work

Codex helped implement the TypeScript workspaces, write calculation and validation tests, exercise the browser flows and prepare technical documentation. Claude reviewed milestones and supplied counterexamples. Keeping those roles separate was useful when a plausible implementation passed the existing tests.

One concrete mistake in the AI-assisted implementation was the check for a quoted model anywhere in the description. The review used a support workload that named GPT-5.4 mini and a tagging workload described only as GPT-4-class. A simulated extraction assigned mini to both. The first sentence supplied enough evidence for the old validator to accept the second assignment. Commit `886a8f0` tied evidence to individual passages. A test now needs to show both outcomes together. Support keeps its model while tagging stays unresolved.

The project used several independent checks. Small bills were calculated from published input and output prices. A separate exhaustive calculation challenged the batch search. PostgreSQL tests raced reservations, and desktop and phone tests inspected what the visitor could actually save. The provider adapter was exercised through a stub transport so schema changes could be reviewed without buying more completions.

The application confines AI to extracting draft fields. Prices, rounding, benchmark comparisons, public report totals and budget admission stay in code. Customer conversations and the personal scores below need the author's own account. An automated test report cannot supply either one.

## 5. Self-assessment

*Author to complete. Use a score from 1 to 10 for each dimension. Check each proposed reason against your own experience.*

- **Discipline — ___/10.** The repository shows changes across six calendar dates, with separate commits for the original optimizer, review fixes and evidence checks. Reconcile the dates with the daily log before drawing conclusions about the schedule.
- **Code quality — ___/10.** The browser and API share one typed calculation engine. Grouping uneven API calls preserves tokens, though the language rules still need careful regression tests whenever new wording is supported.
- **Design sense — ___/10.** A visitor can now select Low, Middle or High, inspect the price and transfer that exact scenario. The evidence behind a recommendation still takes several steps to inspect on a phone.
- **Problem-solving — ___/10.** The batch fix translated a surprising result into a property that could be tested against every split on small inputs while keeping large workloads practical.
- **Product thinking — ___/10.** The default recommendation gives up some apparent savings when a replacement lacks evidence. A useful follow-up question for real buyers is whether a smaller, defensible estimate helps them start an internal review.

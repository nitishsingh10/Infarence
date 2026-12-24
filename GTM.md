# Getting the first 100 engineers to run an estimate

## Who has a reason to try it today?

Start with the **Head of Engineering at a seed or Series A customer-support software company**. The team already runs an assistant in production and tags or summarises tickets overnight. Assume $5,000–$25,000 in monthly LLM spend. Treat that range as a hypothesis.

The trigger is an invoice that grew faster than resolved tickets. Finance wants a savings estimate before the next budget review. Engineering needs to protect live response time. Likely searches include “LLM cost per support ticket”, “Claude cache writes more expensive than reads” and “OpenAI batch vs prompt caching”. I would lead with one question. How much of last month's bill paid for an immediate answer that nobody needed until morning?

The first useful action is to put chat and tagging on separate lines, then turn full switching off to inspect batching ($195 vs $390 when changing tagging delay from 100% to zero) while support stays at $710.08. Allowing the task-tier switch to GPT-6 Luna produces the $25 tagging plan (marked `Untested` on missing benchmarks). Ask which ticket labels must survive a trial before counting that saving.

I would look for engineers comparing costs in Hacker News discussions and among readers of the [Latent Space newsletter](https://www.latent.space/about). The [OpenRouter community Discord](https://openrouter.ai/support/) is a place to learn how developers describe routing problems. I would use the latter two to refine language, without pitching in support threads or counting either as a source of signups.

## A 30-day experiment with no ad budget

Count one first estimate using personal workload inputs per new visitor, excluding untouched samples. The following targets assume first-touch attribution and no overlap. A visitor can finish without giving an email. Anonymous counts will approximate people.

| Channel and timing | Work to do | Visits | First estimates | Team hours |
| --- | --- | ---: | ---: | ---: |
| [Show HN](https://news.ycombinator.com/showhn.html), days 1–7 | Publish the usable calculator with a hand calculation. Invite counterexamples where batching costs more. Answer the technical thread. | 120 | 30 | 6 |
| [Product Hunt](https://help.producthunt.com/en/collections/19793093-launch-guide), days 8–14 | Show the before-and-after ticket example and public report. Ask makers which assumption they would challenge. | 100 | 20 | 4 |
| Founder introductions, days 1–30 | Use the [YC customer support directory](https://www.ycombinator.com/companies/industry/customer-support) to identify teams with both workloads. Ask mutual contacts for individual introductions and offer a short invoice walkthrough. | 20 | 10 | 4 |
| Meterline gateway, days 1–30 | Offer an optional cost review in the gateway usage summary for teams without a capacity commitment. | 160 | 40 | 6 |
| **Total** | | **400** | **100** | **20** |

The gateway is Meterline's distinctive channel. It could highlight an account's rising request volume at the moment its owner checks usage. Link to the estimator with a channel tag and explain how to reset the sample. Do not put account identifiers, prompts or usage in a URL. This placement and the audience size are assumptions. If access is unavailable, the other channels target only 60 users. I would test more introductions before promising the remaining 40.

## What would count as progress?

By day seven I would look for 100 visits, 25 first estimates, ten saved reports, two explicit call requests and one booking. By day 30 the [target funnel](METRICS.md) calls for 40 reports, eight requests and six bookings. These are projections. If engineers run a comparison but avoid sharing, ask whether the public disclosure or the estimate itself is the obstacle.

Above $1,000 estimated monthly savings, a call can test whether demand is steady enough for committed capacity or mixed enough for routing. A public report lets the engineering lead bring finance into that discussion. An alert signup alone gives no permission to call.

# What a report has to earn

## A contract worth pursuing

Assume a team signs a **$36,000 annual capacity contract** with Meterline. That is $3,000 a month of predictable demand, a portion of the [target account's](GTM.md) assumed $5,000–$25,000 monthly spend. Assume Meterline recognizes the full contract as recurring revenue and pays $28,800 a year for underlying capacity and variable service. First-year gross profit is $7,200 at a 20% margin. The margin is an assumption independent of the calculator's fictional 20% customer discount. I give no credit for renewals or extra gateway fees.

## Cost of the first cohort

This is a hypothetical cohort. The [30-day plan](GTM.md) targets 100 first estimates, 40 public reports, eight call requests, six booked calls, [four qualified opportunities](METRICS.md) and one contract. Use $40 per hour for founder or employee acquisition work and $60 per booked call for preparation, follow-up and sales time. There is no ad spend.

| Channel | Hours × $40 | Estimates | Cost per estimate | Expected wins | Acquisition labor per win |
| --- | ---: | ---: | ---: | ---: | ---: |
| Show HN | $240 | 30 | $8 | 0.30 | $800 |
| Product Hunt | $160 | 20 | $8 | 0.20 | $800 |
| Founder introductions | $160 | 10 | $16 | 0.10 | $1,600 |
| Meterline gateway | $240 | 40 | $6 | 0.40 | $600 |

These expected values assume the same 1% estimate-to-contract rate across channels. Add six calls × $60 per expected win. Channel CAC including sales is therefore $1,160, $1,160, $1,960 and $960 respectively. Blended CAC is ($800 + $360) / 1 = **$1,160**.

Assume $80 per month for the tool, split into $40 web and API hosting, $25 database and $15 email and monitoring. Replace these allowances with actual invoices once available. Assume 20 uncached extractions averaging 3,000 input and 500 output tokens. At the [checked Groq rates](PRICING_SOURCES.md#groq), one costs (3,000 × $0.17 + 500 × $0.36) / 1,000,000 = $0.00069. Twenty cost $0.0138. The $0.0237568 reservation per attempt is a safety ceiling. A report save itself makes no model call.

Operating cost per saved report is $80.0138 / 40 ≈ **$2.00**. Including acquisition and sales, it is $1,240.0138 / 40 ≈ **$31.00**.

## What must convert?

For 40 reports let `b` be the booking rate and `c` the fraction of bookings won. Expected first-year contribution is `40 × b × (7,200 × c − 60) − 880.0138`. It compares a cohort's first-year margin with the one month of costs that acquired it, excluding product development, central overhead and taxes.

| Scenario | Report to booking | Booking to paid | Expected wins | Contribution |
| --- | ---: | ---: | ---: | ---: |
| Conservative | 5% | 5% | 0.10 | −$280.01 |
| Base | 15% | 1 in 6 | 1.00 | $5,959.99 |
| Optimistic | 20% | 25% | 2.00 | $13,039.99 |

At six bookings, break-even requires $1,240.0138 / (6 × $7,200) ≈ 2.87% of bookings to close. At one win per six bookings, the booking rate must exceed $880.0138 / (40 × $1,140) ≈ 1.93%. In one small cohort even a single missed close can erase the return.

## The $1 million ARR test

By month 18, 28 active contracts produce $1,008,000 ARR. With no churn, no sales delay and unchanged conversion, that takes 168 bookings, 1,120 reports and 2,800 first estimates. The base pace yields only 18 contracts or $648,000 ARR. After 100 estimates in month one, the next 17 months need 2,700 / 17 ≈ 159 each. At 25% completion that takes about 636 monthly visits. Gateway reach, realized margin and close rate matter more than the extraction bill. If only a reseller fee qualifies as revenue, the ARR target needs a different contract count.

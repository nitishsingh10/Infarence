# Measuring whether reports lead to useful conversations

## North Star

**Qualified Meterline opportunities from Infarence per monthly cohort.** Count distinct companies with a saved report, explicit follow-up permission and a completed conversation confirming recurring demand, a decision maker and a plausible capacity or routing project. Attribute each company to its first qualifying report cohort. Review after 30 days and update for late decisions. A visitor may use the calculator once and still start a valuable contract.

## Three input metrics

1. **Estimate completion** equals new visitors who reach a valid estimate with their own inputs divided by new calculator visitors. Count a guided or AI draft only after transfer into a valid estimate. Exclude untouched examples and repeated edits.
2. **Report save rate** equals first-time completers who successfully save at least one snapshot divided by all first-time completers.
3. **Report-to-booking rate** equals saved reports credited with a booked call divided by saved reports. Credit one originating report per booking and deduplicate reschedules. Count a follow-up checkbox only as a request until a time is agreed.

## Expected funnel

For the [first 30 days](GTM.md), assume 400 visitors → 100 first estimates → 40 saved reports → eight call requests → six bookings → four qualified opportunities → one contract. For planning, assume one save per saver. The three rates are 25%, 40% and 15%. One win from six bookings matches [the financial model](UNIT_ECONOMICS.md). These are planning targets. Week one targets 100 visitors, 25 completions, ten saves, two requests and one booking. Actual conversions are unknown.

## Record the smallest useful trail

Today [PostgreSQL](apps/api/migrations/0002_reports.sql) records snapshot creation, first copy time when reported by the browser, lead preferences and delivery state. A copy does not prove someone opened the report. The system has no visitor analytics, booking integration or closed-won tracking.

First add consent-aware visit and first-valid-estimate events with a short-lived random identifier and allowlisted channel. Count successful saves on the server. Keep the mapping from a report to a permitted follow-up in a restricted sales system. Record bookings, qualification and signed contracts there. Use aggregate channel totals for analysis. Never put email, IP address, prompts, model usage or public link tokens in the analytics feed. Delete temporary joins after attribution.

## When to change direction

If fewer than **20 of the first 100 visitors** complete an estimate, inspect where guided and manual users stop before spending more time on distribution. If fewer than **two of the first 100 saved reports** lead to a booking within 30 days of each save, pause wider distribution. That is near the modeled 1.93% break-even boundary. Review the share of high-savings reports and ask consenting teams what blocked action. If high-saving teams rarely request a call, test an invoice review offer before trying to attract more traffic.

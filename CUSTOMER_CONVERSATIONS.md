# Customer Conversations

## Conversation 1 - Bhumika Jalhotra

**Role:** Content Creator & Crystal Startup
**Company stage:** KoiKoi
**Date:** 22/12/2026
**Duration:** 21 minutes
**Approximate monthly LLM API spend:** INR 4000-5000 (partly subsidised)

### Current workflow and challenges

Bhumika a content maker and business development intern at KoiKoi(online gift/message delivery service url : https://koikoiapp.com). Apart from that she herself has a crystal business and is bringing to the e commerce.
She mainly uses AI for Data Analysis, Video Editing and Building the Soulful crystal ecomrce platform.

- Claude is prominent tool for her editing job and data analysis, 
it takes about INR 40-50 when editing a reel(when calculated) and around INR 200 of her data analysis job.
- She Uses Antigravity(Gemini Hydrogen) for building her website, she is not regularly into development but when asked
she said cost comes around 500-600 INR per day.

- Although company cost is subsidised sometimes it goes out of budget and costs more than INR 100 for a single reel.
- On her own websites she wants to add AI support but not sure how to manage the cost of it.

### Direct quotes

- "I try to keep my cost as low as possible but claude sometimes goes over my budget"

- "Sometimes claude ko pata nahi kya hojata hai paise bhi chale jate hai aur kaam bhi rehjata hai"

- "Mujhe samajh ata nhi ki kis kaam me kitne rupay kat rahe hai"

- "I think it would be great if something could me help manage and control the cost of AI usage"

### Experience with Infarence

- I gave her a walkthrough of Infarence and told them about it's functionality and how it could help.
- They did not know much about token system so I helped her into the fields by asking the duration of edit and coding manually, as our product lacked guided estimate at that time it was the only option.
- She understood how it worked atlast but seemed confused when spoken about the tokens and requests and Describe with AI didnot worked for her. 
- She was surprised to know how much she could have saved.

### What surprised me

- She uses Ai on daily basis but did not know much about tokens and requests 
- I thought describe workload with Ai can be helpfull but it was not in her case.

### What changed in the product

- I brought the Guided estimate feature.
- Guided estimate feature helps you understand and know your workload by asking simple questions and gives you an estimate of your actual workload



## Conversation 2 - Esha Bajaj

**Role:** Full-Stack Software Developer & Freelancer
**Company stage:** Yugam International School
**Date:** 23/12/2026
**Duration:** 23 minutes
**Approximate monthly LLM API spend:** INR 5000-6000(subsidized) and 5000-6000 freelance work.

### Current workflow and challenges

Esha is full-stack developer and works on multiple projects at her job and uses LLMs across both day-to-day coding and production app features.

- Uses Cursor with flagship Claude/OpenAI models or coding, usually thinking in hours or coding sessions per day rather than tokens per call.
- Also runs a lightweight production job via direct API calls, where system prompts and repo context stay mostly repeated across requests.
- Finds it hard to compare costs across providers cleanly because subscriptions/IDE model lists restrict which models are available (e.g., Cursor vs Antigravity vs direct API), and switching blindly to a cheaper model risks breaking multi-step code at her job or freelance work.

### Direct quotes

- "I know how many hours I spend in Cursor every day, not how many input tokens each prompt sends."

- "Cheaper models look good on pricing pages, but I don't want my coding quality to degrade."

- "Keeping API keys and billing numbers in USD makes it harder to judge what I'm actually spending in INR"

### Experience with Infarence

- Walked Esha through Infarence on both their coding workflow (using Guided estimate with session duration and token budget) and their background API workload.
- Used the Cursor / Antigravity compatibility filter and Quality of work if switched card on the estimate to verify that suggested swaps either stay on the same task tier (General / Frontier) or clearly show Tested / Untested benchmark confidence and any rejected options.
- Guided access helped them and when changing she got to know how billing changes with instant estimate feature and it suprised her.

### What surprised me

- Even experienced developers who call LLM APIs daily rarely know their average input/output token counts or cache TTL hit rate without checking billing logs.
- Showing why a cheaper model was rejected built more trust than just showing a lower dollar total.

### What changed in the product

- Added multiple currencies to map the cost easily.



## Conversation 3 - Karan Ram

**Role:** Co-Founder & CTO
**Company stage:** DevFox
**Date:** 24/12/2026
**Duration:** 27 minutes
**Approximate monthly LLM API spend:**  INR 25,000–60,000 across client projects

### Current workflow and challenges

Karan runs a small software solutions company that builds softwares and internal tools for client businesses.

- Every client wants "AI features" added cleanly, so the team scopes LLM API costs upfront per client workload (some live customer chat, some overnight document tagging or batch summarization).
- Clients ask two hard questions during proposals: "Can we run this cheaper?" and "If we use a cheaper model, will accuracy drop?"
- Because client traffic varies wildly—some clients have steady daytime traffic while others run occasional bursts—guessing one fixed cache hit rate or quoting a single fixed dollar saving makes client budgets miss expectations after launch.
- Quotes are prepared internally in USD API rates, but local clients ask for monthly numbers in INR and want to see visual proof of why a specific model was picked or rejected without digging through raw billing math.

### Direct quotes

- "Clients always ask for the cheapest model, unhe lagta hai isse kya hi faraq padega then blame us or output lengths blow up the bill."

- "I can't put an aggressive routing assumption in a client proposal unless they actually agree to split easy vs hard requests."

- "Mujhe Client ko pehle samjhna padta hai uske baad samjhana padta hai, pr unhe dikkat hoti hai"

- "Explaining batching, caching, and model switching on a call takes forever unless there's a clear visual breakdown I can share with the client."

### Experience with Infarence

- Walked Karan through Infarence using two representative client workloads (a live client support assistant and an overnight extraction pipeline), then opened See workload breakdown and switched the display currency to INR (1 USD = ₹92.85).
- On the Monthly estimate sidebar, showed the Quality of work if switched card (Same tier (General) / Untested confidence + destination profile) and the ±15% savings range so they can quote safe client bounds instead of one brittle number.
- Turned off Allow a full model switch on a conservative client line to demonstrate how Potential routing saving stays visibly separated from confirmed headline savings until the client signs off on routing easy traffic.
- Switched to breakdown, clicked directly on suggested option cards to open the full chart modal, and expanded View other suggested options to compare both eligible models and rejected options in Cards and Details views.
- Used Advanced assumptions → Traffic pattern (Occasional bursts vs Steady traffic) to apply realistic cache hit estimates for bursty client portals rather than assuming 70% warm cache hits everywhere.
- Used Save & share to generate a public report link with generic workload labels so client company names stay private.

### What surprised me

- Having rejected alternatives shown alongside their prices and reasons mattered almost as much to a B2B founder as showing the cheapest option—it gave them a ready answer when clients asked "why not model X?".
-  Keeping unconfirmed routing upside separate from headline savings matched how agencies actually price fixed-scope vs variable-scope deliverables.

- They felt UX could be much better

### What changed in the product

- Improved UX and UX
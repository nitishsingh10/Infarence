# Customer Conversations

## Conversation 1 - Bhumika Jalhotra

**Role:** Content Creator & Crystal Startup Founder
**Company stage:** KoiKoi (online gift and message delivery, <https://koikoiapp.com>)
**Date:** 22/12/2026
**Duration:** 21 minutes
**Approximate monthly LLM API spend:** INR 4,000–5,000 (partly subsidized)

### Current workflow and challenges

Bhumika works at KoiKoi while building her crystal e-commerce store ("Soulful"). She uses AI daily for reel editing, data analysis, and site building. Claude handles editing (INR 40–50/reel, sometimes exceeding INR 100) and analysis (~INR 200/job); Antigravity (Gemini Hydrogen) powers coding (INR 500–600 on active days). Even with partial subsidies, spikes exceed budget, and she is unsure how to manage website AI support costs.

### Direct quotes

- "I try to keep my cost as low as possible but claude sometimes goes over my budget"
- "Sometimes claude ko pata nahi kya hojata hai paise bhi chale jate hai aur kaam bhi rehjata hai"
- "Mujhe samajh ata nhi ki kis kaam me kitne rupay kat rahe hai"
- "I think it would be great if something could me help manage and control the cost of AI usage"

### Experience with Infarence

Walked Bhumika through Infarence manually because the guided flow did not exist yet. Confused by tokens and requests and unsuccessful with Describe with AI, she relied on my translating her editing and coding duration into inputs, then was surprised by the savings.

### What surprised me

Even a daily AI user lacked intuition for tokens and requests, and plain-English AI extraction failed without workload framing.

### What changed in the product

Built Guided estimate so users answer simple routine questions instead of guessing token counts.

---

## Conversation 2 - Esha Bajaj

**Role:** Full-Stack Software Developer & Freelancer
**Company stage:** Yugam International School
**Date:** 24/12/2026
**Duration:** 23 minutes
**Approximate monthly LLM API spend:** INR 5,000–6,000 (subsidized at work) + INR 5,000–6,000 (freelance)

### Current workflow and challenges

Esha builds full-stack projects across her day job and freelance work. She uses Cursor with flagship Claude and OpenAI models for coding—estimating usage by daily hours or sessions rather than tokens—alongside a direct API workload with repeated system prompts. She struggles to compare costs across providers because IDE model lists restrict switching (Cursor vs Antigravity vs Direct API) and fears degrading multi-step code quality.

### Direct quotes

- "I know how many hours I spend in Cursor every day, not how many input tokens each prompt sends."
- "Cheaper models look good on pricing pages, but I don't want my coding quality to degrade."
- "Keeping API keys and billing numbers in USD makes it harder to judge what I'm actually spending in INR"

### Experience with Infarence

Walked Esha through both her Cursor coding workflow (using Guided estimate with session duration and token budget) and her direct API job. She used the Cursor compatibility filter, the Quality of work if switched card, and live estimate updates, and was surprised how immediately pricing changed across modes.

### What surprised me

Even experienced developers using LLM APIs daily rarely know their token averages or cache TTL hit rates without checking billing logs, and seeing rejection reasons built more trust than lower totals alone.

### What changed in the product

Added live multi-currency conversion (including INR) so developers can evaluate spend directly in local currency.

---

## Conversation 3 - Karan Ram

**Role:** Co-Founder & CTO
**Company stage:** DevFox (software and internal tools agency)
**Date:** 24/12/2026
**Duration:** 27 minutes
**Approximate monthly LLM API spend:** INR 25,000–60,000 across client projects

### Current workflow and challenges

Karan leads DevFox, building custom client software and internal tools. Clients want AI features (chat, overnight tagging, batch summaries) cheaper without losing accuracy. Bursty traffic makes fixed cache assumptions unreliable, and USD quotes need INR and visual proof before client approval.

### Direct quotes

- "Clients always ask for the cheapest model, unhe lagta hai isse kya hi faraq padega then blame us or output lengths blow up the bill."
- "I can't put an aggressive routing assumption in a client proposal unless they actually agree to split easy vs hard requests."
- "Mujhe Client ko pehle samjhna padta hai uske baad samjhana padta hai, pr unhe dikkat hoti hai"
- "Explaining batching, caching, and model switching on a call takes forever unless there's a clear visual breakdown I can share with the client."

### Experience with Infarence

Walked Karan through a live assistant and tagging sample switched to INR (`1 USD = ₹92.85`), reviewing Quality of work, ±15% range, and separate routing upside. On `/breakdown`, he opened card chart modals, toggled Cards vs Details across options, tested burst cache suggestions, and used Save & share for privacy. He felt UX could still be cleaner.

### What surprised me

Showing rejection reasons mattered nearly as much for client trust as winners, and isolating unconfirmed routing matched agency scoping.

### What changed in the product

Streamlined `/` layout, moved deep comparisons to `/breakdown`, and added clickable card modals with charts.

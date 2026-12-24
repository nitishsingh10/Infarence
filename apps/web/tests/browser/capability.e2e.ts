// Regression for Hydrogen, a tempting cheaper unverified replacement, and the
// distinction between a routing pilot and a confirmed cost reduction.
import { expect, test, type Page } from "@playwright/test";

async function openBreakdown(page: Page) {
  await page.getByRole("link", { name: "See workload breakdown" }).click();
  await expect(page).toHaveURL(/\/breakdown$/);
  return page.locator(".recommendation");
}

async function editWorkload(page: Page) {
  await page.getByRole("button", { name: "Edit workload" }).first().click();
  await expect(page).toHaveURL(/\/\?edit=0$/);
}

async function hydrogen(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Remove Live support assistant" }).click();
  await page.locator("#provider").selectOption("Google");
  await page.locator("#model").selectOption("gemini-4-hydrogen");
  await page.locator("#task").selectOption("Agentic / multi-step");
  await page.locator("#monthlyRequests").fill("360");
  await page.locator("#inputTokens").fill("19200");
  await page.locator("#outputTokens").fill("4800");
  await page.locator("#delay").fill("0");
  return openBreakdown(page);
}

test("compares like benchmarks, enforces app access and restores both choices", async ({
  page,
}) => {
  const recommendation = await hydrogen(page);
  await expect(recommendation).toContainText("Switch to Together AI · DeepSeek V4.1 Flash 1214");
  await expect(recommendation).toContainText("Untested");
  await expect(recommendation).toContainText("53.53% → unverified");
  await expect(recommendation).toContainText(
    "Step order: 1. Model switch/routing → 2. Batching → 3. Caching",
  );
  await page.locator("summary", { hasText: /^Compare models/ }).click();
  await expect(page.locator(".option")).toHaveCount(3);
  await page.getByText("Eligibility by host").click();
  const direct = page
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: "DeepSeek · DeepSeek V4.1 Flash" }) })
    .last();
  await direct.locator("summary").click();
  await expect(direct).toContainText("53.53% → 44.95% (-8.58 pp)");
  await expect(direct.getByRole("link", { name: /Benchmark/ })).toHaveAttribute(
    "href",
    /terminal-bench-4-1/,
  );

  await editWorkload(page);
  await expect(page.locator("#strategy")).toHaveValue("Preserve current capability");
  await page.locator("#strategy").selectOption("Maximum savings");
  await expect(page.locator(".quality-impact")).toContainText("Together AI");
  await openBreakdown(page);
  await expect(recommendation).toContainText("Switch to Together AI");
  await expect(recommendation).toContainText("Capability difference unknown");

  await editWorkload(page);
  await page.locator("#application").selectOption("Antigravity");
  await openBreakdown(page);
  await expect(recommendation).toContainText("Keep Google · Gemini Hydrogen");
  await expect(recommendation.getByRole("link", { name: /App models/ })).toHaveAttribute(
    "href",
    /antigravity.google/,
  );

  await editWorkload(page);
  await page.locator("#model").selectOption("gemini-4-carbon");
  await page.locator("#strategy").selectOption("Balanced savings");
  await openBreakdown(page);
  await expect(recommendation).toContainText("Switch to Google · Gemini Neon");
  await expect(recommendation).toContainText("-0.50 pp");

  await editWorkload(page);
  await page.reload();
  await expect(page.locator("#strategy")).toHaveValue("Balanced savings");
  await expect(page.locator("#application")).toHaveValue("Antigravity");
  await openBreakdown(page);
  await expect(recommendation).toContainText("Switch to Google · Gemini Neon");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("keeps unconfirmed routing out of savings and lets a visitor review it without a full switch", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Remove Live support assistant" }).click();
  await page.locator("#provider").selectOption("Google");
  await page.locator("#model").selectOption("gemini-4-hydrogen");
  await page.locator("#task").selectOption("Agentic / multi-step");
  await page.locator("#monthlyRequests").fill("360");
  await page.locator("#inputTokens").fill("19200");
  await page.locator("#outputTokens").fill("4800");
  await page.locator("#delay").fill("0");
  await page.getByLabel("Allow a full model switch").uncheck();
  await expect(page.locator(".savings strong")).toHaveText("$0.00");
  await expect(page.locator(".quality-impact")).toContainText("Unchanged");

  const recommendation = await openBreakdown(page);
  await expect(recommendation).toContainText("Full switching is off");
  await expect(recommendation).toContainText("Review the routing pilot");
  await expect(page.locator(".routing-pilot")).toContainText("108 requests");

  await editWorkload(page);
  await page.locator("#application").selectOption("Antigravity");
  await openBreakdown(page);
  await expect(recommendation).toContainText("No cheaper partial route");

  await editWorkload(page);
  await page.locator("#application").selectOption("Direct API");
  await page.locator("#delay").fill("100");
  await openBreakdown(page);
  await expect(recommendation).toContainText("Move 360 requests");

  await editWorkload(page);
  await page.locator("#delay").fill("0");
  await expect(page.locator("#delay")).toHaveValue("0");
  await page.locator("#strategy").selectOption("Maximum savings");
  await openBreakdown(page);
  await expect(recommendation).not.toContainText("Move 360 requests");
  await expect(page.locator(".routing-pilot")).toContainText("108 requests");
  await page.getByRole("button", { name: "Review easy requests" }).click();
  await expect(page).toHaveURL(/\/\?edit=0$/);
  await page.locator("summary", { hasText: "Advanced assumptions" }).click();
  await page.getByLabel("Include this easy share", { exact: false }).check();
  await expect(page.locator(".savings strong")).toHaveText(/\$5\.75/);
  await openBreakdown(page);
  await expect(recommendation).toContainText("Route 108 requests");
  await expect(recommendation).toContainText("-8.58 pp");

  await editWorkload(page);
  await page.locator("#application").selectOption("Antigravity");
  await expect(page.locator(".savings strong")).toHaveText("$0.00");
  await openBreakdown(page);
  await expect(page.locator(".routing-pilot")).toHaveCount(0);
});

// Changing the task must update both the score and the link to the test that produced it.
test("shows native scores and benchmark sources for each additional workload", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Remove Live support assistant" }).click();
  await page.locator("#provider").selectOption("Google");
  await page.locator("#model").selectOption("gemini-4-hydrogen");
  await page.locator("#monthlyRequests").fill("360");
  await page.locator("#inputTokens").fill("19200");
  await page.locator("#outputTokens").fill("4800");
  await page.locator("#delay").fill("0");

  for (const [task, score, source] of [
    ["Chat", "80.60%", "labs.scale.com/leaderboard/multichallenge"],
    ["RAG / Q&A", "78.70%", "www.kaggle.com/facts-leaderboard"],
    ["Summarisation", "7.72/10", "fronset.ai/benchmark/task/structured-content-summarization/"],
    [
      "Classification / extraction",
      "8.42/10",
      "fronset.ai/benchmark/task/topic-section-assignment/",
    ],
  ] as const) {
    await page.locator("#task").selectOption(task);
    const recommendation = await openBreakdown(page);
    await expect(recommendation).toContainText(score);
    await expect(recommendation.getByRole("link", { name: /Benchmark/ })).toHaveAttribute(
      "href",
      "https://" + source,
    );
    await editWorkload(page);
  }
  await page.locator("#strategy").selectOption("Balanced savings");
  await expect(page.getByText(/Allow a tested drop of up to/)).toContainText(
    "0.50 points out of 10",
  );
  await page.locator("#provider").selectOption("OpenAI");
  await page.locator("#model").selectOption("gpt-6-luna");
  const recommendation = await openBreakdown(page);
  await expect(recommendation).toContainText("atomic fact extraction");
  await expect(recommendation).toContainText("7.68/10");
  await expect(recommendation.getByRole("link", { name: /Benchmark/ })).toHaveAttribute(
    "href",
    "https://fronset.ai/benchmark/task/atomic-fact-claim-extraction/",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

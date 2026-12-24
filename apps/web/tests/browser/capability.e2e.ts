// Regression for Hydrogen, a tempting cheaper unverified replacement, and the
// distinction between a routing pilot and a confirmed cost reduction.
import { expect, test, type Page } from "@playwright/test";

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
  return page.locator(".recommendation");
}

test("compares like benchmarks, enforces app access and restores both choices", async ({
  page,
}) => {
  const recommendation = await hydrogen(page);
  await expect(page.locator("#strategy")).toHaveValue("Preserve current capability");
  await expect(recommendation).toContainText("Keep Google · Gemini Hydrogen");
  await expect(recommendation).toContainText("53.53%");
  await page.getByText("Compare models", { exact: false }).click();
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
  await page.locator("#strategy").selectOption("Maximum savings");
  await expect(recommendation).toContainText("Switch to Together AI");
  await expect(recommendation).toContainText("Capability difference unknown");
  await page.locator("#application").selectOption("Antigravity");
  await expect(recommendation).toContainText("Keep Google · Gemini Hydrogen");
  await expect(recommendation.getByRole("link", { name: /App models/ })).toHaveAttribute(
    "href",
    /antigravity.google/,
  );
  await page.locator("#model").selectOption("gemini-4-carbon");
  await page.locator("#strategy").selectOption("Balanced savings");
  await expect(recommendation).toContainText("Switch to Google · Gemini Neon");
  await expect(recommendation).toContainText("-0.50 pp");
  await page.reload();
  await expect(page.locator("#strategy")).toHaveValue("Balanced savings");
  await expect(page.locator("#application")).toHaveValue("Antigravity");
  await expect(recommendation).toContainText("Switch to Google · Gemini Neon");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("keeps unconfirmed routing out of savings and lets a visitor review it without a full switch", async ({
  page,
}) => {
  const recommendation = await hydrogen(page);
  await page.getByLabel("Allow a full model switch").uncheck();
  await expect(recommendation).toContainText("Full switching is off");
  await expect(recommendation).toContainText("No cheaper partial route");
  await expect(page.locator(".savings strong")).toHaveText("$0.00");
  await page.locator("#delay").fill("100");
  await expect(recommendation).toContainText("Move 360 requests");
  await page.locator("#delay").fill("0");
  await page.locator("#strategy").selectOption("Maximum savings");
  await expect(page.locator(".routing-pilot")).toContainText("108 requests");
  await expect(page.locator(".savings strong")).toHaveText("$0.00");
  await page.getByRole("button", { name: "Review easy requests" }).click();
  await expect(page.locator("#easy")).toBeFocused();
  await page.getByLabel("Include this easy share", { exact: false }).check();
  await expect(recommendation).toContainText("Route 108 requests");
  await expect(recommendation).toContainText("-8.58 pp");
  await expect(page.locator(".savings strong")).toHaveText(/\$5\.75/);
  await page.locator("#application").selectOption("Antigravity");
  await expect(page.locator(".savings strong")).toHaveText("$0.00");
  await expect(page.locator(".routing-pilot")).toHaveCount(0);
});

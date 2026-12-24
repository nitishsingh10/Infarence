// Walks through manual estimation, editing and saved browser inputs on desktop and phone.

import { expect, test } from "@playwright/test";

// Start each scenario in a fresh browser context and fail on unexpected horizontal scrolling.
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".savings")).toContainText("$534.92");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

// Walk through the actual sample across /, Quality impact on #estimate, and /breakdown.
test("only tagging changes when the delay share changes", async ({ page }) => {
  // Breakdown no longer clutters the main estimator page, while quality impact appears on #estimate.
  await expect(page.locator("#breakdown")).toHaveCount(0);
  await expect(page.locator(".quality-impact")).toContainText("Same tier (General)");
  await expect(page.locator(".quality-impact")).toContainText(
    "OpenAI · GPT-5.4 mini → OpenAI · GPT-6 Luna",
  );

  await page.getByLabel("Optimization strategy").selectOption("Maximum savings");
  await expect(page.locator(".savings")).toContainText("$534.92");
  await page.getByLabel("Can wait 24 hours").fill("0");
  await expect(page.locator(".savings")).toContainText("$509.92");

  await page.getByRole("link", { name: "See workload breakdown" }).click();
  await expect(page).toHaveURL(/\/breakdown$/);
  const support = page.locator("article").first();
  const tagging = page.locator("article").last();
  await expect(support).toContainText("$710.08");
  await expect(tagging).toContainText("$50.00 / month");
  await tagging.getByText("Inspect bill and assumptions").click();
  await expect(tagging.locator(".stages")).toContainText("After batch $50.00");

  // Clicking any suggested card opens a full modal with data and graphs (no View details button).
  await expect(tagging.getByRole("button", { name: "View details" })).toHaveCount(0);
  await tagging.locator(".suggested-card-trigger").first().click();
  const modal = page.locator("dialog.option-modal");
  await expect(modal).toBeVisible();
  await expect(modal).toContainText("Optimization stage flow");
  await expect(modal).toContainText("Spend vs baseline");
  await expect(modal).toContainText("Traffic & cache mix");
  await expect(modal).toContainText("Quality & benchmarks");
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);

  await tagging.getByRole("button", { name: "Details", exact: true }).click();
  await expect(tagging.locator(".suggested-details-list .suggested-detail-row")).toHaveCount(3);
  await tagging.getByRole("button", { name: /View other suggested options/ }).click();
  expect(
    await tagging.locator(".suggested-details-list .suggested-detail-row").count(),
  ).toBeGreaterThan(3);
  await tagging.getByRole("button", { name: "Cards", exact: true }).click();
  expect(await tagging.locator(".suggested-grid .suggested-card").count()).toBeGreaterThan(3);

  await tagging.getByText("Compare models", { exact: false }).click();
  await expect(tagging.locator(".option").getByText("Quality evidence")).toHaveCount(3);
  await tagging.getByRole("button", { name: "Edit workload" }).click();
  await expect(page).toHaveURL(/\/\?edit=1$/);
  await expect(page.locator("#name")).toBeFocused();
});

// Editing, duplicating, reloading and clearing must never revive a removed user row.
test("preserves incomplete rows across reload, handles invalid values and resets", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Duplicate Overnight ticket tagging" }).click();
  await page.getByLabel("Workload name").fill("Custom task");
  await page.getByLabel("Monthly requests").fill("");
  await expect(page.locator(".savings")).toHaveCount(0);
  await page.reload();
  await page.locator(".row-title").filter({ hasText: "Custom task" }).click();
  await expect(page.getByLabel("Monthly requests")).toHaveValue("");
  await page.getByLabel("Monthly requests").fill("0");
  await page.getByLabel("Repeated input").fill("101");
  await expect(page.getByText("Maximum 100.")).toBeVisible();
  await page.getByRole("button", { name: "Remove Custom task" }).click();
  await expect(page.locator(".savings")).toContainText("$534.92");
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByText("Add your first workload", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Add workload" }).click();
  await expect(page.getByLabel("Monthly requests")).toHaveValue("");
  await page.getByRole("button", { name: "Load sample" }).click();
  await expect(page.locator(".metrics")).toContainText("$735.08");
});

// Confirm the illustrative pilot explicitly and verify keyboard operation and alias visibility.
test("separates the pilot and resolves legacy versions", async ({ page }) => {
  await page.getByRole("button", { name: "How it works" }).press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  // The direct coverage gap is discoverable without switching the user's provider.
  const guide = page.getByRole("dialog");
  await expect(guide).toContainText("A third direct model could not be verified");
  await expect(guide).toContainText("deepseek-v4-flash-vision-exp");
  await expect(guide.getByRole("link", { name: "Together AI ↗", exact: true })).toHaveAttribute(
    "href",
    "https://docs.together.ai/docs/serverless/models",
  );
  await page.keyboard.press("Escape");
  await page.locator(".row-title").first().click();
  await page.getByLabel("Optimization strategy").selectOption("Maximum savings");
  await page.getByText("Advanced assumptions").click();
  await page.getByLabel("Include this easy share", { exact: false }).check();
  await expect(page.locator(".quality-impact")).toContainText("Route 30% of traffic");
  await page.getByRole("link", { name: "See workload breakdown" }).click();
  await expect(page.locator("article").first().locator(".recommendation")).toContainText(
    "Route 30,000",
  );
  await page.locator("article").first().getByRole("button", { name: "Edit workload" }).click();
  await expect(page).toHaveURL(/\/\?edit=0$/);
  await page.getByLabel("Provider", { exact: true }).selectOption("DeepSeek");
  await page.getByLabel("Model", { exact: true }).selectOption("deepseek-v4-flash");
  await expect(
    page.getByText("deepseek-v4-flash → deepseek-flash", { exact: false }),
  ).toBeVisible();
  await page.getByLabel("Quality floor").selectOption("Must stay frontier");
  await expect(page.getByText("No complete plan", { exact: false })).toBeVisible();
  await expect(page.locator(".savings")).toHaveCount(0);
});

// A storage exception should leave the entire estimator usable in memory.
test("survives disabled local storage", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("disabled");
      },
    }),
  );
  await page.reload();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("could not be read");
  await page.getByLabel("Can wait 24 hours").fill("50");
  await expect(page.locator(".savings")).toContainText("$522.42");
  await expect(page.locator(".savings")).toContainText("Likely range:");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("only last until reload");
  // Navigating to /breakdown while localStorage is unavailable must keep in-session calculations.
  await page.getByRole("link", { name: "See workload breakdown" }).click();
  await expect(page).toHaveURL(/\/breakdown$/);
  await expect(page.locator(".breakdown-banner")).toContainText("$522.42");
  await expect(page.locator("article").last()).toContainText("$37.50 / month");
});

// Reproduce the reviewer's warm-cache case using only visible controls.
test("explains why 50,000 batched requests should move online", async ({ page }) => {
  await page.getByRole("button", { name: "Remove Overnight ticket tagging" }).click();
  await page.getByLabel("Input tokens").fill("1000");
  await page.getByLabel("Output tokens").fill("0");
  await page.getByLabel("Repeated input").fill("100");
  await page.getByLabel("Can wait 24 hours").fill("50");
  await page.getByText("Advanced assumptions").click();
  await page.getByLabel("Already batched").fill("50");
  await page.getByLabel("Already caching eligible prefixes").check();
  await page.getByLabel("Online hit rate").fill("90");
  await page.getByLabel("Batch hit rate").fill("50");

  // Check both the figures and the direction a user would act on, plus traffic cache suggestion & freshness.
  await page.getByLabel("Traffic pattern").selectOption("burst");
  await expect(page.locator(".cache-suggestion")).toContainText("occasional bursts");
  await page.getByRole("button", { name: "Apply suggested" }).click();
  await expect(page.locator("footer")).toContainText("Scheduled Gemini update 2027-01-12");
  await page.getByLabel("Online hit rate").fill("90");
  await page.getByLabel("Batch hit rate").fill("50");

  await page.getByRole("link", { name: "See workload breakdown" }).click();
  const recommendation = page.locator(".recommendation");
  await expect(recommendation).toContainText("$49.50 → $34.00 / month · $15.50 saved");
  await expect(recommendation).toContainText("0 batched · 90,000 cache hits");
  await expect(recommendation).toContainText("50,000 requests from batch to online");
});

// A visitor can inspect the basis for a recommendation and also audit a model outside the top three.
test("shows task-specific evidence and labels inferred tiers", async ({ page }) => {
  await page.getByLabel("Optimization strategy").selectOption("Maximum savings");
  await page.getByRole("link", { name: "See workload breakdown" }).click();
  const tagging = page.locator("article").last();
  await tagging.getByText("Compare models", { exact: false }).click();
  const luna = tagging.locator(".option").filter({ hasText: "GPT-6 Luna" });
  await expect(luna).toContainText("Provider guidance");
  await expect(luna.getByRole("link", { name: "Quality evidence" })).toHaveAttribute(
    "href",
    /guides\/model-selection$/,
  );
  await tagging.getByText("Eligibility by host").click();
  const host = tagging
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: "Together AI · DeepSeek" }) })
    .last();
  await host.locator("summary").click();
  await expect(host.getByText(/Indirect evidence/)).toBeVisible();
});

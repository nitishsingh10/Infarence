// Exercise the stacked estimator, keyboard focus and error recovery on both browser profiles.

import { expect, test } from "@playwright/test";

// A live shortcut must agree with the complete report. Use a narrow phone and tablet
// to cover each single-column layout, including navigation in both directions.
test("keeps the estimate within reach while editing on a narrow screen", async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize({ width: isMobile ? 320 : 768, height: 740 });
  await page.goto("/");
  const preview = page.locator(".estimate-shortcut");
  await expect(preview).toBeInViewport();
  await expect(preview).toContainText("Sample");
  await expect(preview).toContainText("$534.92");
  await page.getByLabel("Can wait 24 hours").fill("0");
  await expect(preview).toBeInViewport();
  await expect(preview).toContainText("$509.92");
  await expect(preview).not.toContainText("Sample");

  await preview.press("Enter");
  await expect(page.locator("#estimate")).toBeFocused();
  await expect(page.locator(".savings")).toBeInViewport();
  await expect(page.locator(".savings")).toContainText("$509.92");
  await page.getByRole("link", { name: "Edit workloads" }).click();
  await expect(page.locator("#workloads")).toBeFocused();
  await expect(page.getByRole("button", { name: "Describe workloads with AI" })).toBeInViewport();

  // The quality floor can rule out the entire report. Never retain the last savings.
  await page.getByLabel("Optimization strategy").selectOption("Maximum savings");
  await page.getByLabel("Quality floor").selectOption("Must stay frontier");
  await expect(preview).toContainText("Monthly increase");
  await expect(preview).toContainText("$1,440.08");
  await page.getByLabel("Allow a full model switch").uncheck();
  await expect(preview).toContainText("Current bill");
  await expect(preview).not.toContainText("savings");
  await preview.click();
  await expect(page.getByText(/No complete plan/)).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => innerWidth),
  );
});

// When a hidden error prevents pricing, jump into the affected row and disclose its message.
test("recovers a collapsed advanced error and focuses a newly added workload", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  await page.locator(".row-title").first().click();
  await page.getByLabel("Repeated input").fill("0");
  await page.getByText("Advanced assumptions").click();
  const cache = page.getByLabel("Already caching eligible prefixes");
  await cache.check();
  await expect(cache).toHaveAccessibleDescription(/Increase the repeated prefix/);
  await page.locator(".row-title").first().click();
  await expect(cache).toHaveCount(0);
  await page
    .getByRole("button", { name: isMobile ? /Estimate paused/ : "Review first error" })
    .click();
  await expect(cache).toBeFocused();
  await expect(cache).toBeInViewport();
  await cache.uncheck();
  await expect(page.locator(".savings")).toBeVisible();

  await page.getByRole("button", { name: "Add workload" }).click();
  await expect(page.locator("#name")).toBeFocused();
  await expect(page.locator("#name")).toBeInViewport();
});

// Mix a very large bill and a fractional saving to force more than two decimal places.
test("keeps long amounts legible and chart rows aligned on small screens", async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize({ width: isMobile ? 320 : 390, height: 680 });
  await page.goto("/");
  await page.getByLabel("Optimization strategy").selectOption("Maximum savings");
  await page.locator("#monthlyRequests").fill("1000000000");
  await page.locator("#inputTokens").fill("255555");
  await page.locator("#outputTokens").fill("22011");
  await page.locator(".row-title").first().click();
  await page.locator("#monthlyRequests").fill("3");
  await page.locator("#inputTokens").fill("12345");
  await page.locator("#outputTokens").fill("47");
  await expect(page.locator(".savings strong")).toHaveText("$272,435,250.024");
  await expect(page.locator(".plot .contrib-bars")).toBeVisible();

  // The underlying text should fit on one line, including the last digits of the saving.
  const lines = await page.locator(".metrics strong, .savings strong").evaluateAll((amounts) =>
    amounts.map((amount) => {
      const text = document.createRange();
      text.selectNodeContents(amount);
      return text.getClientRects().length;
    }),
  );
  expect(lines).toEqual([1, 1, 1]);
  const heights = await page
    .locator(".plot-values strong")
    .evaluateAll((values) => values.map((value) => value.clientHeight));
  expect(new Set(heights).size).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

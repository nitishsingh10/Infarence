// Exercises the live currency switcher and dedicated full-page workload breakdown.

import { expect, test } from "@playwright/test";

test("converts estimates with forex rates and navigates to full-page breakdown", async ({
  page,
}) => {
  await page.route("**/api/forex", (route) =>
    route.fulfill({
      json: {
        base: "USD",
        date: "2026-12-23",
        source: "frankfurter",
        rates: {
          USD: 1,
          EUR: 0.9365,
          GBP: 0.78357,
          INR: 92.85,
          JPY: 161.76,
          CAD: 1.4381,
          AUD: 1.5393,
          SGD: 1.3012,
          CHF: 0.86617,
        },
      },
    }),
  );

  await page.goto("/");
  await expect(page.locator(".savings")).toContainText("$534.92");

  // Switch currency to INR and verify headline, breakdown and rate notice update cleanly.
  await page.getByLabel("Display currency").selectOption("INR");
  await expect(page.getByRole("status").filter({ hasText: "1 USD = ₹92.85" })).toBeVisible();
  await expect(page.locator(".savings")).toContainText("₹49,667.32");

  // Reloading preserves the selected currency and fetches forex rates.
  await page.reload();
  await expect(page.getByLabel("Display currency")).toHaveValue("INR");
  await expect(page.locator(".savings")).toContainText("₹49,667.32");

  // Navigate to the dedicated full-page breakdown and verify full-width rendering.
  await page.getByRole("link", { name: "See workload breakdown" }).click();
  await expect(page).toHaveURL(/\/breakdown$/);
  await expect(page.locator("h1")).toHaveText("Full workload breakdown");
  await expect(page.locator(".breakdown-banner")).toContainText("₹49,667.32");
  await expect(page.locator("article")).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // Switch back to USD on the breakdown page and jump back to edit the second workload.
  await page.getByLabel("Display currency").selectOption("USD");
  await expect(page.locator(".breakdown-banner")).toContainText("$534.92");
  await page.locator("article").last().getByRole("button", { name: "Edit workload" }).click();
  await expect(page).toHaveURL(/\/\?edit=1$/);
  await expect(page.locator("#name")).toHaveValue("Overnight ticket tagging");
});

test("reverts to USD and surfaces an alert when exchange-rate retrieval fails", async ({
  page,
}) => {
  await page.route("**/api/forex", (route) =>
    route.fulfill({ status: 500, json: { error: "down" } }),
  );
  await page.goto("/");
  await page.getByLabel("Display currency").selectOption("INR");
  await expect(page.locator(".forex-error")).toContainText(
    "Could not load INR exchange rate. Showing amounts in USD.",
  );
  await expect(page.getByLabel("Display currency")).toHaveValue("USD");
  await expect(page.locator(".savings")).toContainText("$534.92");
});

// Exercises human review and draft merging with simulated extraction responses.

import { expect, test, type Page } from "@playwright/test";

// A literal, supported model and a deliberately incomplete second workload exercise both paths.
const text = "GPT-5.4 mini handles 120 chats per day. A GPT-4-class bot answers 800 requests.";
const chat = {
  name: "Chat assistant",
  provider: "OpenAI",
  model: "gpt-5.4-mini-2026-03-17",
  modelMention: "GPT-5.4 mini",
  task: "Chat",
  preference: "Good enough is fine",
  requests: 120,
  period: "day",
  inputTokens: 900,
  outputTokens: 150,
  prefix: 0,
  delay: 0,
  inferred: [
    "name",
    "provider",
    "inputTokens",
    "outputTokens",
    "task",
    "prefix",
    "preference",
    "delay",
  ],
};
const incomplete = {
  ...chat,
  name: "Questions",
  provider: null,
  model: null,
  modelMention: "GPT-4-class",
  period: "unknown",
  requests: 800,
  outputTokens: null,
  inferred: ["name", "task"],
};

// Intercept all intake traffic so CI cannot accidentally submit a description to a paid service.
async function setup(page: Page, rows: unknown[] = [chat], error?: string) {
  const calls = { versions: 0, descriptions: [] as string[] };
  const version = "test-version";
  await page.route("**/intake**", async (route) => {
    const request = route.request();
    const headers = { "access-control-allow-origin": "*" };
    if (request.method() === "GET") {
      calls.versions++;
      return route.fulfill({ headers, json: { version } });
    }
    calls.descriptions.push(request.postDataJSON().description);
    if (error) {
      return route.fulfill({ headers, status: 504, json: { error } });
    }
    return route.fulfill({ headers, json: { version, draft: { rows } } });
  });
  await page.goto("/");
  await expect(page.locator(".savings")).toContainText("$364.92");
  return calls;
}

// Real clicks and keystrokes exercise the same submission gate on phones and desktops.
async function describe(page: Page, description = text) {
  await page.getByRole("button", { name: "Describe workloads with AI" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Workload description").fill(description);
  return dialog;
}

test("requires review of every row and appends only after explicit confirmation", async ({
  page,
}) => {
  const calls = await setup(page, [chat, incomplete]);
  const dialog = await describe(page);
  expect(calls).toEqual({ versions: 0, descriptions: [] });
  await dialog.getByRole("button", { name: "Create draft" }).click();
  await expect(dialog.getByText("Workload 1 of 2")).toBeVisible();
  await expect(dialog.getByLabel("Monthly requests")).toHaveValue("3,650");
  await expect(dialog.locator('label[for="review-monthlyRequests"]')).toContainText("Estimated");
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await dialog.getByLabel("Workload name").fill("Reviewed chat");
  await dialog.getByRole("button", { name: "Next workload" }).click();

  // Missing counts cannot become zero and a model family must never choose the first model.
  const confirm = dialog.getByRole("button", { name: "Confirm and calculate" });
  await expect(confirm).toBeDisabled();
  await expect(dialog).toContainText("GPT-4-class");
  await expect(dialog).toContainText("800 requests with no clear period");
  await expect(dialog.getByLabel("Monthly requests")).toHaveValue("");
  await expect(dialog.getByLabel("Output tokens")).toHaveValue("");
  await dialog.getByLabel("Provider", { exact: true }).selectOption("OpenAI");
  await expect(dialog.getByLabel("Model", { exact: true })).toHaveValue("");
  await dialog.getByLabel("Model", { exact: true }).selectOption(chat.model);
  await dialog.getByLabel("Monthly requests").fill("800");
  await dialog.getByLabel("Output tokens").fill("90");
  await expect(confirm).toBeEnabled();
  await expect(page.locator("article")).toHaveCount(2);
  await expect(page.locator(".savings")).toContainText("$364.92");
  expect(await page.evaluate(() => localStorage.length)).toBe(0);

  // Keeping the samples is an explicit choice. Edits never resubmit to the extractor.
  const replace = dialog.getByLabel("Replace 2 existing workloads");
  await expect(replace).toBeChecked();
  await replace.uncheck();
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("article")).toHaveCount(4);
  await expect(page.locator("#name")).toHaveValue("Reviewed chat");
  const before = await page.locator(".metrics").innerText();
  await page.getByLabel("Monthly requests").fill("100000");
  await expect(page.locator(".metrics")).not.toHaveText(before);
  expect(calls).toEqual({ versions: 1, descriptions: [text] });
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(text);
});

test("cancel preserves manual edits, exact resubmission reuses the draft and reset clears it", async ({
  page,
}) => {
  const calls = await setup(page);
  await page.locator("#name").fill("Keep this edit");
  const dialog = await describe(page);
  await dialog.getByText("Create draft").click();
  await expect(dialog.getByText("Workload 1 of 1")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("#name")).toHaveValue("Keep this edit");

  // Reload the same tab, choose replacement explicitly and verify the saved workload count.
  await page.reload();
  await describe(page);
  await dialog.getByText("Create draft").click();
  await expect(dialog).toContainText("Reused in this tab");
  expect(calls).toEqual({ versions: 2, descriptions: [text] });
  await dialog.getByLabel("Replace 2 existing workloads").check();
  await dialog.getByText("Confirm and calculate").click();
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.locator("#name")).toHaveValue(chat.name);

  // A confirmed reset must remove both the workload and the private extraction.
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Reset" }).click();
  await describe(page);
  await dialog.getByText("Create draft").click();
  await expect(dialog.getByText("Workload 1 of 1")).toBeVisible();
  expect(calls).toEqual({ versions: 3, descriptions: [text, text] });
});

// A wrong provider period cannot silently turn a daily workload into a monthly one.
test("uses the explicit daily count in the reviewed draft and final bill", async ({ page }) => {
  await setup(page, [
    {
      ...chat,
      name: "Support",
      model: "gpt-6.3-astra",
      modelMention: "GPT-6.3 Astra",
      period: "month",
      inputTokens: 923,
      outputTokens: 100,
    },
  ]);
  const dialog = await describe(
    page,
    "Support uses GPT-6.3 Astra. We process 120 chats every day.",
  );
  await dialog.getByText("Create draft").click();
  await expect(dialog.getByLabel("Monthly requests")).toHaveValue("3,650");
  await dialog.getByLabel("Replace 2 existing workloads").check();
  await dialog.getByText("Confirm and calculate").click();
  await expect(page.locator(".metrics")).toContainText("$41.55");
});

// If extraction picks the rejected alternative, require a manual correction before pricing.
test("leaves a negated model and its host unselected", async ({ page }) => {
  await setup(page, [chat]);
  const dialog = await describe(page, "Support uses GPT-6 Luna, not GPT-5.4 mini.");
  await dialog.getByText("Create draft").click();
  const confirm = dialog.getByText("Confirm and calculate");
  const model = dialog.getByLabel("Model", { exact: true });
  await expect(model).toHaveValue("");
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel("Provider", { exact: true }).selectOption("OpenAI");
  await expect(confirm).toBeDisabled();
  await model.selectOption("gpt-6-luna");
  await expect(confirm).toBeEnabled();
});

// A shared name must never let the provider's guess through to the calculator.
test("requires an explicit host and hosted model for shared Flash names", async ({ page }) => {
  const flash = "DeepSeek V4.1 Flash 1214";
  await setup(page, [
    {
      ...chat,
      provider: "DeepSeek",
      model: "deepseek-flash",
      modelMention: flash,
      requests: 100000,
      period: "month",
      inputTokens: 1000,
      outputTokens: 200,
    },
  ]);
  const dialog = await describe(
    page,
    "We use " + flash + " for 100,000 monthly requests with 1,000 input and 200 output tokens.",
  );
  await dialog.getByText("Create draft").click();
  const confirm = dialog.getByText("Confirm and calculate");
  const provider = dialog.getByLabel("Provider", { exact: true });
  const model = dialog.getByLabel("Model", { exact: true });
  await expect(provider).toHaveValue("");
  await expect(model).toHaveValue("");
  await expect(confirm).toBeDisabled();
  await provider.selectOption("Together AI");
  await expect(confirm).toBeDisabled();
  await model.selectOption("deepseek-ai/DeepSeek-V4.1-Flash-1214");
  await dialog.getByLabel("Replace 2 existing workloads").check();
  await confirm.click();
  await expect(page.locator(".metrics")).toContainText("$43.20");
});

// An infrequent annual workload requires a deliberate monthly assumption before any calculation.
test("shows the original annual volume and the effect of the user's monthly choice", async ({
  page,
}) => {
  const calls = await setup(page, [{ ...chat, requests: 4, period: "year" }]);
  const dialog = await describe(page, "GPT-5.4 mini handles 4 requests per year.");
  await dialog.getByText("Create draft").click();
  const monthly = dialog.getByLabel("Monthly requests");
  const confirm = dialog.getByText("Confirm and calculate");
  await expect(monthly).toHaveValue("");
  await expect(dialog).toContainText("4 requests per year");
  await expect(dialog).toContainText("0.333 per month");
  await expect(confirm).toBeDisabled();
  await monthly.fill("1");
  await expect(dialog).toContainText("This choice projects 12 requests per year.");
  await expect(confirm).toBeEnabled();
  await expect(page.locator("article")).toHaveCount(2);
  await confirm.click();
  await expect(page.locator("#monthlyRequests")).toHaveValue("1");
  expect(calls.descriptions).toHaveLength(1);
});

// A timed-out API call must leave the original form accessible with no silent retry.
test("explains a timeout and preserves even unfinished manual entries", async ({ page }) => {
  const calls = await setup(page, [], "timeout");
  await page.locator("#name").fill("Before timeout");
  await page.locator("#inputTokens").fill("");
  const dialog = await describe(page);
  await dialog.getByText("Create draft").click();
  await expect(dialog.getByRole("alert")).toContainText("timed out");
  await dialog.getByText("Use manual form").click();
  await expect(page.locator("#name")).toHaveValue("Before timeout");
  await expect(page.locator("#inputTokens")).toHaveValue("");
  await page.locator("#inputTokens").fill("800");
  await expect(page.locator(".savings")).toContainText("$364.92");
  expect(calls.descriptions).toEqual([text]);
});

// Untouched examples must never inflate a first estimate after the user confirms an AI draft.
test("replaces untouched examples by default after review", async ({ page }) => {
  await setup(page);
  const dialog = await describe(page);
  await dialog.getByText("Create draft").click();
  await dialog.getByText("Confirm and calculate").click();
  await expect(dialog).toHaveCount(0);
  expect(await page.locator(".row-title").count()).toBe(1);
  await page.reload();
  await expect(page.locator("#name")).toHaveValue(chat.name);
  await expect(page.locator(".row-title")).toHaveCount(1);
});

// A deliberate duplicate and an edited example are both real work even after a reload.
test("keeps manual work alongside a confirmed draft and drops only untouched examples", async ({
  page,
}) => {
  await setup(page);
  await page.locator("#name").fill("Edited job");
  await page.getByRole("button", { name: "Duplicate Edited job" }).click();
  await page.reload();
  const dialog = await describe(page);
  await dialog.getByText("Create draft").click();
  await expect(dialog.getByLabel("Replace 3 existing workloads")).not.toBeChecked();
  await dialog.getByText("Confirm and calculate").click();
  await expect(dialog).toHaveCount(0);
  expect(await page.locator(".row-title").count()).toBe(3);
  await expect(page.locator(".row-title")).toContainText([
    "Edited job",
    "Edited job copy",
    chat.name,
  ]);
  await expect(page.locator("#name")).toHaveValue(chat.name);
});

// Keyboard navigation may remove grouping for display, but must never turn a sample into user data.
test("keeps an untouched sample replaceable through numeric focus and blur", async ({ page }) => {
  await setup(page);
  const requests = page.locator("#monthlyRequests");
  await requests.focus();
  await expect(requests).toHaveValue("500000");
  await requests.press("Tab");
  await expect(requests).toHaveValue("500,000");
  expect(await page.evaluate(() => localStorage.getItem("infarence.manual.v2"))).toBeNull();

  // Confirming a draft after tabbing through the form must leave only the reviewed estimate.
  const dialog = await describe(page);
  await dialog.getByText("Create draft").click();
  await expect(dialog.getByLabel("Replace 2 existing workloads")).toBeChecked();
  await dialog.getByText("Confirm and calculate").click();
  await expect(page.locator(".row-title")).toHaveCount(1);
  await expect(requests).toHaveValue("3,650");
});

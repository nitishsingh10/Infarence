// Exercise the guided flow in an isolated browser. All API traffic is intercepted,
// including on failure paths where a regression could otherwise spend real credits.

import { expect, test, type Page } from "@playwright/test";

const routine = "I use Antigravity for three hours every day with the Google Cloud API.";
const session = "I use Gemini Hydrogen for coding. One session takes 62,000 combined tokens.";

// The AI can identify a task but has no token data or evidence for the asserted model.
const incomplete = {
  name: "Coding",
  provider: "OpenAI",
  model: "gpt-5.4-mini-2026-03-17",
  modelMention: "GPT-5.4 mini",
  task: "Code generation",
  preference: null,
  requests: null,
  period: "unknown",
  inputTokens: null,
  outputTokens: null,
  prefix: null,
  delay: null,
  inferred: ["task"],
};

async function start(page: Page, text: string, failure = false, precise = false) {
  const requests: string[] = [];
  await page.route("**/intake**", async (route) => {
    const method = route.request().method();
    requests.push(method);
    const headers = { "access-control-allow-origin": "*" };
    const version = "fixture";
    if (method === "GET") {
      return route.fulfill({ headers, json: { version } });
    }
    if (failure) {
      return route.fulfill({ headers, status: 429, json: { error: "budget" } });
    }
    return route.fulfill({ headers, json: { version, draft: { rows: [incomplete] } } });
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: precise ? "Describe workloads with AI" : /Guided estimate/ })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Workload description").fill(text);
  return { dialog, requests };
}

test("estimates a routine locally and only transfers the reviewed middle scenario", async ({
  page,
  isMobile,
}) => {
  if (isMobile) {
    await page.setViewportSize({ width: 320, height: 715 });
  }
  const { dialog, requests } = await start(page, routine);
  await dialog.getByText("Continue", { exact: true }).click();
  await expect(dialog.getByLabel("Hours per session")).toHaveValue("3");
  await expect(dialog.getByLabel("Sessions per month")).toHaveValue("30");
  await expect(dialog.getByText("Calculate range")).toBeDisabled();
  await dialog.getByLabel("Which model").selectOption("example");
  await expect(dialog.getByRole("table")).toHaveCount(0);
  await dialog.getByText("Calculate range").click();
  await expect(dialog.locator(".guided-range")).toContainText("$9.72");
  await expect(dialog.locator(".guided-total")).toContainText("$19.44");
  await expect(dialog.locator(".guided-range")).toContainText("$38.88");
  await expect(dialog).toContainText("example model");
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(page.locator(".row-title")).toHaveCount(2);
  await dialog.getByText("Use middle scenario").click();
  await expect(page.locator(".metrics")).toContainText("$19.44");
  await expect(page.locator(".row-title")).toHaveCount(1);
  await page.reload();
  await expect(page.locator("#name")).toHaveValue(/Example model/);
  await expect(page.locator("#monthlyRequests")).toHaveValue("900");
  await expect(page.locator("#application")).toHaveValue("Antigravity");
  await expect(page.locator("#strategy")).toHaveValue("Preserve current capability");
  // Only the reviewed application enum can survive. No trace of the description
  // may leak into names, metadata or any other local storage entry.
  const stored = await page.evaluate(() => Object.values(localStorage).join(""));
  expect(stored).toContain('"application":"Antigravity"');
  expect(stored.replace('"application":"Antigravity"', "")).not.toContain("Antigravity");
  expect(stored).not.toContain("three hours");
  expect(stored).not.toContain("Google Cloud");
  expect(requests).toEqual([]);
});

test("preserves a combined session total, supports corrections and protects manual work", async ({
  page,
}) => {
  const { dialog, requests } = await start(page, session);
  await dialog.getByText("Continue", { exact: true }).click();
  await expect(dialog.getByLabel("Which model")).toHaveValue("gemini-4-hydrogen");
  await dialog.getByText(/Weekdays/).click();
  await dialog.getByText("Adjust usage assumptions").click();
  await expect(dialog.getByLabel("Combined tokens per session")).toHaveValue("62,000");
  await dialog.getByLabel("Calls per session").fill("18");
  await dialog.getByLabel("Input share").fill("101");
  await expect(dialog.getByText("Calculate range")).toBeDisabled();
  await dialog.getByLabel("Input share").fill("80");
  await dialog.getByText("Calculate range").click();
  await expect(dialog.locator(".guided-total")).toContainText("$3.68");
  await dialog.getByText("How we calculated this").click();
  await expect(dialog).toContainText("49,600 input tokens and 12,400 output tokens");
  await dialog.getByText("Edit assumptions").click();
  await dialog.getByLabel("Sessions per month").fill("0");
  await expect(dialog.getByText("Calculate range")).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.locator(".row-title")).toHaveCount(2);
  await page.locator("#name").fill("Personal work");
  await page.getByRole("button", { name: /Guided estimate/ }).click();
  await dialog.getByLabel("Workload description").fill(session);
  await dialog.getByText("Continue", { exact: true }).click();
  await dialog.getByText(/Weekdays/).click();
  await dialog.getByText("Calculate range").click();
  await dialog.getByText("Use middle scenario").click();
  await expect(page.locator(".row-title")).toHaveCount(2);
  await expect(page.locator(".row-title").first()).toContainText("Personal work");
  expect(requests).toEqual([]);
});

test("uses validated AI hints once and refuses an unsupported model claim", async ({ page }) => {
  const { dialog, requests } = await start(page, "I build software with an assistant.");
  await dialog.getByText("Use AI", { exact: true }).click();
  await expect(dialog.getByLabel("What do you usually do")).toHaveValue("Building features");
  await expect(dialog.getByLabel("Which model")).toHaveValue("");
  await dialog.getByLabel("Which model").selectOption("example");
  await dialog.getByLabel("Hours per session").fill("2");
  await dialog.getByLabel("Sessions per month").fill("20");
  await dialog.getByText("Calculate range").click();
  await dialog.getByText("Edit assumptions").click();
  expect(requests).toEqual(["GET", "POST"]);
});

test("keeps the local questions available after a budget rejection", async ({ page }) => {
  const { dialog, requests } = await start(page, "I summarize 30 PDFs every week.", true);
  await dialog.getByText("Use AI", { exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("allowance");
  await dialog.getByText("Continue", { exact: true }).click();
  await dialog.getByLabel("Which model").selectOption("gemini-4-hydrogen");
  await expect(dialog.getByLabel("Documents per month")).toHaveValue("130");
  await dialog.getByText("Calculate range").click();
  await expect(dialog.locator(".guided-total")).toContainText("$1.76");
  expect(requests).toEqual(["GET", "POST"]);
});

test("lets incomplete AI drafts try the guide without losing precise edits", async ({ page }) => {
  const { dialog, requests } = await start(page, routine, false, true);
  await dialog.getByText("Create draft").click();
  await dialog.getByLabel("Workload name").fill("Saved edit");
  await dialog.getByText("Estimate from the original description instead").click();
  await expect(dialog.getByLabel("Hours per session")).toHaveValue("3");
  await dialog.getByText("Back", { exact: true }).click();
  await expect(dialog.getByLabel("Workload name")).toHaveValue("Saved edit");
  expect(requests).toEqual(["GET", "POST"]);
});

// A customer can make several chats, each of which can involve several calls.
test("asks how often each customer chats and discards that basis when switching activities", async ({
  page,
}) => {
  const { dialog, requests } = await start(
    page,
    "I run a customer support chatbot for 500 customers",
  );
  await dialog.getByText("Continue", { exact: true }).click();
  await dialog.getByLabel("Which model").selectOption("gemini-4-hydrogen");
  await expect(dialog.getByLabel("Active people")).toHaveValue("500");
  await expect(dialog.getByText("Calculate range")).toBeDisabled();
  await dialog.getByLabel("Chats per person per month").fill("2");
  await expect(dialog).toContainText("1,000 chats per month");
  await dialog.getByText("Calculate range").click();
  await expect(dialog.locator(".guided-total")).toContainText("$8.10");
  await dialog.getByText("Edit assumptions").click();
  await dialog.getByLabel("What do you usually do").selectOption("Summarizing documents");
  await expect(dialog.getByLabel("Documents per month")).toHaveValue("");
  await expect(dialog.getByText("Calculate range")).toBeDisabled();
  expect(requests).toEqual([]);
});

// Count interactions first. The activity then determines how many API calls each one makes.
test("reviews individual volume before converting chats to requests", async ({ page }) => {
  const { dialog } = await start(page, "I have 100 users each making 12 chats per month.");
  await dialog.getByText("Continue", { exact: true }).click();
  await dialog.getByLabel("Which model").selectOption("example");
  await expect(dialog.getByLabel("Chats per person per month")).toHaveValue("12");
  await expect(dialog).toContainText("1,200 chats per month across all users");
  await dialog.getByText("Calculate range").click();
  await dialog.getByText("Use middle scenario").click();
  await expect(page.locator("#monthlyRequests")).toHaveValue("3,600");
});

// Transfer both outer scenarios and verify the main calculator independently prices the same calls.
for (const [choice, price, input] of [
  ["Low", "$1.00", "2,480"],
  ["High", "$4.02", "9,920"],
] as const) {
  test(`uses the selected ${choice} scenario for the bill and editable rows`, async ({ page }) => {
    const { dialog } = await start(
      page,
      "I use Cursor for 12 sessions per month using 62,000 total tokens per session.",
    );
    await dialog.getByText("Continue", { exact: true }).click();
    await dialog.getByLabel("Which model").selectOption("example");
    await expect(dialog.getByLabel("Sessions per month")).toHaveValue("12");
    await expect(dialog).toContainText("62,000 combined tokens per session");
    await dialog.getByText("Calculate range").click();
    await expect(dialog.getByRole("radio", { name: "Middle scenario" })).toBeChecked();
    await dialog.getByRole("radio", { name: choice + " scenario" }).check();
    await expect(dialog.locator(".guided-total")).toContainText(price);
    await dialog.getByText("Use " + choice.toLowerCase() + " scenario").click();
    await expect(page.locator("#inputTokens")).toHaveValue(input);
    await expect(page.locator("#monthlyRequests")).toHaveValue("120");
    // The detailed view increases precision if rounded contributions would disagree.
    await expect(page.locator(".metrics strong").first()).toHaveText(
      choice === "High" ? "$4.018" : "$1.00",
    );
  });
}

test("prices five calls per half-hour and preserves a whole month's token budget", async ({
  page,
}) => {
  const { dialog } = await start(
    page,
    "I use Cursor for 30 minutes every day. I use 62,000 tokens per month.",
  );
  await dialog.getByText("Continue", { exact: true }).click();
  await dialog.getByLabel("Which model").selectOption("example");
  await expect(dialog.getByLabel("Hours per session")).toHaveValue("0.5");
  await expect(dialog).toContainText("5 calls · 62,000 combined tokens per month");
  await dialog.getByText("Calculate range").click();
  await dialog.getByText("How we calculated this").click();
  await expect(dialog).toContainText("49,600 input tokens and 12,400 output tokens per month");
  await dialog.getByText("Use middle scenario").click();
  const totals = await page.evaluate(() => {
    const rows = JSON.parse(localStorage.getItem("infarence.manual.v2")!);
    let calls = 0,
      tokens = 0;
    for (const row of rows) {
      const count = Number(row.monthlyRequests);
      calls += count;
      tokens += count * (Number(row.inputTokens) + Number(row.outputTokens));
    }
    return { calls, tokens };
  });
  expect(totals).toEqual({ calls: 150, tokens: 62000 });
});

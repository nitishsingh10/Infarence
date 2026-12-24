// Exercises report sharing and contact flows in Chromium without sending real email.

import { expect, test, type Page } from "@playwright/test";

// No production or developer API may receive a test save or lead.
const backend = "http://127.0.0.1:4197";
const enabled = !!process.env.TEST_DATABASE_URL;
const id = "eb51285a-d048-4cb3-8ce3-9cc3d21d13ab";
const headers = { "Access-Control-Allow-Origin": "*" };

async function start(page: Page) {
  await page.goto("/");
  await expect(page.locator(".savings")).toContainText("$364.92");
}

// At the two extremes, call and alert signups must remain separate from transactional email.
test("offers a call or alerts without bundling consent", async ({ page }) => {
  const leads: unknown[] = [];
  await page.route("**/reports**", (route) => {
    if (route.request().url().endsWith("/availability")) {
      return route.fulfill({ headers, json: { contact: true, delivery: false } });
    }
    const lead = route.request().url().endsWith("/contact");
    if (lead) {
      leads.push(route.request().postDataJSON());
    }
    return route.fulfill({
      headers,
      json: lead ? { stored: true, delivery: "not_requested" } : { id },
    });
  });
  await start(page);
  await page.getByLabel("Optimization strategy").selectOption("Maximum savings");
  await page.locator("#monthlyRequests").fill("2000000");
  await page.getByRole("button", { name: "Request a Meterline call" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Contact me", { exact: false })).toBeChecked();
  await dialog.getByLabel("Email address").fill("person@example.org");
  await dialog.getByText("Save my request").click();
  await expect(dialog.getByRole("status")).toContainText("call request");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Remove Live support assistant" }).click();
  await page.locator("#monthlyRequests").fill("1000");
  await page.getByRole("button", { name: "Get price alerts" }).click();
  await dialog.getByLabel("Email address").fill("person@example.org");
  await dialog.getByText("Save my request").click();
  await expect(dialog.getByRole("status")).toContainText("alert signup");
  expect(leads).toEqual([
    { email: "person@example.org", delivery: false, followUp: true, alerts: false },
    { email: "person@example.org", delivery: false, followUp: false, alerts: true },
  ]);
});

// Do not solicit personal information when the service cannot confirm which requests it supports.
test("checks contact availability before collecting private details", async ({ page }) => {
  const methods: string[] = [];
  await page.route("**/reports**", (route) => {
    methods.push(route.request().method());
    return route.fulfill({ headers, status: 503, json: { error: "unavailable" } });
  });
  await start(page);
  await page.getByRole("button", { name: "Email report" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("alert")).toContainText("Contact options are unavailable");
  await expect(dialog.getByLabel("Email address")).toHaveCount(0);
  await dialog.getByText("Share without email").click();
  await expect(dialog.getByText("Create report link")).toBeEnabled();
  expect(methods).toEqual(["GET"]);
});

// A failed save never produces a fake link, and a failed email never loses a real saved link.
test("retains a saved link and retries only the failed step", async ({ page }) => {
  const keys: string[] = [];
  let attempts = 0;
  await page.route("**/reports**", (route) => {
    const request = route.request();
    if (request.url().endsWith("/availability")) {
      return route.fulfill({ headers, json: { contact: true, delivery: true } });
    }
    if (request.url().endsWith("/contact")) {
      attempts++;
      return route.fulfill({
        headers,
        json: { stored: true, delivery: attempts === 1 ? "failed" : "accepted" },
      });
    }
    keys.push(request.postDataJSON().requestId);
    return route.fulfill({
      headers,
      status: keys.length === 1 ? 503 : 201,
      json: keys.length === 1 ? { error: "unavailable" } : { id },
    });
  });
  await start(page);
  await page.getByRole("button", { name: "Email report" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Email address").fill("reader@example.org");
  await dialog.getByText("Save my request").click();
  await expect(dialog.getByRole("alert")).toContainText("couldn’t confirm the save");
  await expect(dialog.getByLabel("Saved report link")).toHaveCount(0);
  await dialog.getByText("Save my request").click();
  await expect(dialog.getByRole("status")).toContainText("couldn’t confirm email");
  await expect(dialog.getByLabel("Saved report link")).toHaveValue(new RegExp(id));
  await dialog.getByText("Retry email").click();
  await expect(dialog.getByRole("status")).toContainText("accepted");
  await expect(dialog.getByLabel("Email address")).toHaveCount(0);
  await dialog.getByText("Done").click();
  await expect(dialog).not.toBeVisible();
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
  expect(attempts).toBe(2);
});

// Route browser writes to the same isolated Express instance as the server-rendered page.
test("saves privately, renders crawler metadata and forks a report without changing the original", async ({
  page,
  request,
  context,
}) => {
  test.skip(!enabled, "Requires the isolated PostgreSQL test service");
  await page.route("**/reports**", async (route) => {
    const req = route.request();
    const response = await route.fetch({ url: backend + new URL(req.url()).pathname });
    await route.fulfill({ response, headers });
  });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await start(page);
  await page.locator("#name").fill("ConfidentialWorkload");
  await page.getByRole("button", { name: "Save & share" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Anyone with it can see");
  await expect(dialog.getByLabel("Email address")).toHaveCount(0);
  await dialog.getByText("Create report link").click();
  const link = await dialog.getByLabel("Saved report link").inputValue();
  await dialog.getByText("Copy link").click();
  await expect(dialog.getByText("Copied", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

  // Attach a lead, then inspect both public API data and the entire pre-hydration HTML.
  await dialog.getByText("Email & contact options").click();
  await expect(dialog).toContainText("Email delivery is unavailable");
  await expect(dialog.getByLabel("Email me the report link")).toBeDisabled();
  await dialog.getByLabel("Sign me up for model price drops").check();
  await dialog.getByLabel("Email address").fill("private@example.org");
  await dialog.getByText("Company details (optional)").click();
  await dialog.getByLabel("Company", { exact: true }).fill("SecretBusiness");
  await dialog.getByLabel("Role", { exact: true }).fill("PrivateRole");
  await dialog.getByText("Save my request").click();
  await expect(dialog.getByRole("status")).toContainText("price alert signup");
  const html = await (await request.get(link, { headers: { "User-Agent": "Twitterbot" } })).text();
  const payload = await (await request.get(backend + "/reports/" + link.split("/").at(-1))).text();
  for (const privateField of [
    "ConfidentialWorkload",
    "private@example.org",
    "SecretBusiness",
    "PrivateRole",
  ]) {
    expect(html).not.toContain(privateField);
    expect(payload).not.toContain(privateField);
  }
  const head = html.split("</head>")[0]!;
  expect(head).toContain('property="og:image" content="' + link + '/card"');
  expect(head).toContain('name="twitter:card" content="summary_large_image"');
  expect(head).toContain("$364.92");
  const card = await request.get(link + "/card");
  expect(card.headers()["referrer-policy"]).toBe("no-referrer");
  expect(card.headers()["x-content-type-options"]).toBe("nosniff");
  expect(card.headers()["content-type"]).toContain("image/png");
  const png = await card.body();
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);

  // Editing must use a new save key, with the previous public bill and private editor unchanged.
  await page.goto(link);
  await expect(page.locator(".savings")).toContainText("$364.92");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator("article").first()).toContainText("Preserve current capability");
  await page.getByText("Edit a copy").click();
  await page.locator("#monthlyRequests").fill("50000");
  await page.getByRole("button", { name: "Save & share" }).click();
  await dialog.getByText("Create report link").click();
  const fork = await dialog.getByLabel("Saved report link").inputValue();
  expect(fork).not.toBe(link);
  await page.goto(fork);
  await expect(page.locator(".savings")).toContainText("$279.96");
  await page.goto(link);
  await expect(page.locator(".savings")).toContainText("$364.92");
  await page.goto("/");
  await expect(page.locator(".row-title").last()).toContainText("ConfidentialWorkload");
});

// Resolve a previous submission only once a different dialog has loaded its contact options.
for (const step of ["save", "contact", "failure"]) {
  test("ignores a late " + step + " response after reopening email", async ({ page }) => {
    const pending = Promise.withResolvers<void>();
    const blocked = Promise.withResolvers<void>();
    const contacts: string[] = [];
    await page.route("**/reports**", async (route) => {
      const req = route.request();
      if (req.url().endsWith("/availability")) {
        return route.fulfill({ headers, json: { contact: true, delivery: true } });
      }
      const contact = req.url().endsWith("/contact");
      if (contact) {
        contacts.push(req.postDataJSON().email);
      }
      // Delay only the previous attempt. A second submission should be independent.
      if (contact === (step !== "save") && contacts.length <= 1) {
        blocked.resolve();
        await pending.promise;
        if (step === "failure") {
          return route.fulfill({ headers, status: 503, json: { error: "unavailable" } });
        }
      }
      await route.fulfill({
        headers,
        json: contact ? { stored: true, delivery: "accepted" } : { id },
      });
    });
    await start(page);
    const open = page.getByRole("button", { name: "Email report" });
    await open.click();
    const dialog = page.getByRole("dialog");
    const email = dialog.getByLabel("Email address");
    await email.fill("first@example.org");
    await dialog.getByText("Save my request").click();
    await blocked.promise;
    if (step === "failure") {
      await dialog.getByRole("button", { name: "Close sharing" }).click();
    } else {
      await page.keyboard.press("Escape");
    }
    await expect(dialog).not.toBeVisible();
    await open.click();
    await expect(email).toBeEnabled();
    await expect(email).toHaveValue("");
    await email.fill("second@example.org");

    // Allow the old response to reach the browser before checking the new form and its lock.
    const finished = page.waitForEvent(
      "requestfinished",
      (req) =>
        req.method() === "POST" && req.url().endsWith(step === "save" ? "/reports" : "/contact"),
    );
    pending.resolve();
    await finished;
    await page.evaluate(
      () =>
        new Promise<void>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        ),
    );
    await expect(email).toBeEnabled();
    await expect(email).toHaveValue("second@example.org");
    await expect(dialog.getByRole("status")).toHaveCount(0);
    await expect(dialog.getByRole("alert")).toHaveCount(0);
    expect(contacts).toEqual(step === "save" ? [] : ["first@example.org"]);
    await dialog.getByText("Save my request").click();
    await expect(dialog.getByRole("status")).toContainText("accepted");
    expect(contacts.at(-1)).toBe("second@example.org");
  });
}

// Verify the compiled API's actual origin checks and unavailable services before a release.
test("isolates private API traffic and keeps the manual estimator usable without provider keys", async ({
  request,
  page,
}) => {
  test.skip(!enabled, "Requires the isolated PostgreSQL test service");
  await start(page);
  const origin = new URL(page.url()).origin;
  const available = await request.get(backend + "/reports/availability", { headers: { origin } });
  expect(available.headers()["access-control-allow-origin"]).toBe(origin);
  expect(available.headers()["cache-control"]).toContain("no-store");
  expect(await available.json()).toEqual({ contact: true, delivery: false });

  const blocked = await request.get(backend + "/reports/availability", {
    headers: { origin: "https://other.example" },
  });
  expect(blocked.status()).toBe(403);
  expect(blocked.headers()["access-control-allow-origin"]).toBeUndefined();

  // Only the loopback test backend receives this description. It has no Groq key.
  let intakeStatus: number | undefined;
  await page.route("**/intake**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const response = await route.fetch({ url: backend + path });
    if (route.request().method() === "POST") {
      intakeStatus = response.status();
    }
    await route.fulfill({ response });
  });
  await page.getByRole("button", { name: "Describe workloads with AI" }).click();
  await page.getByLabel("Workload description").fill("Support handles 120 chats every day.");
  await page.getByRole("button", { name: "Create draft" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("unavailable");
  expect(intakeStatus).toBe(503);
  await page.getByRole("button", { name: "Use manual form" }).click();
  await page.getByLabel("Can wait 24 hours").fill("0");
  await expect(page.locator(".savings")).toContainText("$169.92");
});

// A sleeping database can miss the first readiness deadline and then recover.
// Never retry a write, collect private details early or poll a persistent outage.
for (const recovers of [true, false]) {
  test(
    "rechecks contact readiness once when the store " + (recovers ? "recovers" : "stays offline"),
    async ({ page }) => {
      const methods: string[] = [];
      const pending = Promise.withResolvers<void>();
      await page.route("**/reports**", async (route) => {
        methods.push(route.request().method());
        if (methods.length === 2) {
          await pending.promise;
        }
        const available = recovers && methods.length === 2;
        await route.fulfill({ headers, json: { contact: available, delivery: available } });
      });
      await start(page);
      await page.getByRole("button", { name: "Email report" }).click();
      const dialog = page.getByRole("dialog");
      const email = dialog.getByLabel("Email address");
      try {
        await expect.poll(() => methods.length, { timeout: 3500 }).toBe(2);
        await expect(email).toHaveCount(0);
      } finally {
        pending.resolve();
      }
      if (recovers) {
        await expect(email).toBeVisible();
      } else {
        await expect(dialog.getByRole("alert")).toContainText("Contact options are unavailable");
        await expect(email).toHaveCount(0);
      }
      expect(methods).toEqual(["GET", "GET"]);
    },
  );
}

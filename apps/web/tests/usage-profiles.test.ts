// Natural language can suggest an activity. Only the visitor can approve its assumptions.
import { expect, it } from "vitest";
import { suggestUsage } from "../app/usage-profiles";

it("keeps a Google Cloud coding session distinct from a named model or an API request", () => {
  const usage = suggestUsage(
    "I use Antigravity for three hours every day with the Google Cloud API",
  );
  expect(usage).toMatchObject({
    hours: "3",
    units: "30",
    application: "Antigravity",
    googleCloud: true,
    profile: { unit: "session" },
    total: "",
  });
  expect(usage.model).toBeUndefined();
});

it("respects a combined session total without guessing a split, period or model", () => {
  const usage = suggestUsage(
    "I am using Gemini hydrogen for coding and usually for one session the input output combined around 62,000 tokens",
  );
  expect(usage.total).toBe("62,000");
  expect(usage.units).toBe("");
  expect(usage.model?.id).toBe("gemini-4-hydrogen");
  expect(suggestUsage("Each session uses 100 input tokens and 200 output tokens total").total).toBe(
    "",
  );
  expect(suggestUsage("Coding using something else, not Gemini Hydrogen").model).toBeUndefined();
  expect(suggestUsage("DeepSeek V4.1 Flash 1214").model).toBeUndefined();
});

it("carries supported quantities and asks for fractional time conversions", () => {
  expect(suggestUsage("I summarize 30 PDFs every week")).toMatchObject({
    units: "130",
    profile: { unit: "document" },
  });
  expect(suggestUsage("I summarize 1 document weekly")).toMatchObject({
    units: "",
    note: expect.stringContaining("4.33"),
  });
  expect(suggestUsage("I run support for 500 customers").units).toBe("");
  expect(suggestUsage("I use Cursor 1.5 hours on weekdays")).toMatchObject({
    hours: "1.5",
    units: "22",
  });
});

// The same quantities can describe two very different monthly bills.
it("distinguishes individual, aggregate and ambiguous audience counts", () => {
  expect(suggestUsage("I have 100 users each making 12 chats per month.")).toMatchObject({
    units: "12",
    audience: "100",
    byPerson: true,
  });
  expect(suggestUsage("200 chats per month for 100 users")).toMatchObject({
    units: "200",
    byPerson: false,
  });
  expect(suggestUsage("100 users, 12 chats per month")).toMatchObject({
    units: "",
    note: expect.stringContaining("per person"),
  });
  expect(suggestUsage("100 students ask 6 questions per person per month")).toMatchObject({
    units: "6",
    byPerson: true,
  });
});

it("converts minutes and mixed durations without guessing between alternatives", () => {
  expect(suggestUsage("I use Cursor for 30 minutes every day.")).toMatchObject({
    hours: "0.5",
    units: "30",
  });
  expect(suggestUsage("Cursor for 90 mins").hours).toBe("1.5");
  expect(suggestUsage("Cursor 1 hour and 45 minutes").hours).toBe("1.75");
  expect(suggestUsage("Cursor 20 min or 2 hours").hours).toBeNull();
});

it("binds each token count to its local scope instead of the activity period", () => {
  const text = "I use Cursor for 12 sessions per month using 62,000 total tokens per ";
  for (const [suffix, basis] of [
    ["session", "unit"],
    ["month", "month"],
    ["request", "call"],
  ]) {
    expect(suggestUsage(text + suffix + ".")).toMatchObject({
      total: "62,000",
      units: "12",
      tokenBasis: basis,
    });
  }
  expect(suggestUsage("Cursor 12 sessions per month using 62000 tokens").confirmTokens).toBe(true);
});

it("does not read each month as each person or assume the upper end of a range", () => {
  expect(suggestUsage("200 chats each month for 100 users")).toMatchObject({
    units: "200",
    byPerson: false,
  });
  expect(suggestUsage("Cursor for 30 to 60 minutes").hours).toBeNull();
  expect(suggestUsage("Cursor for half an hour").hours).toBe("0.5");
  expect(suggestUsage("Cursor for 1h30m").hours).toBe("1.5");
  expect(suggestUsage("Cursor for .5 hours").hours).toBe("0.5");
});

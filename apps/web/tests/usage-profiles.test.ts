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

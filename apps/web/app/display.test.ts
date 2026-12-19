import { expect, it } from "vitest";
import { estimateMonthlyCost, price } from "@infarence/engine";
import { displayBill, readCount } from "./display";

function bill(monthlyRequests: number, inputTokens: number, outputTokens: number) {
  return displayBill(estimateMonthlyCost({
    provider: price.provider, model: price.model, monthlyRequests, inputTokens, outputTokens,
  }, price));
}

it("keeps displayed costs consistent when rounding both items up would overstate the bill", () => {
  expect(bill(1000, 7, 2)).toEqual({
    input: "$0.005", output: "$0.009", monthly: "$0.014", annual: "$0.171",
  });
});

it("keeps tiny charges visible and annualizes the exact total", () => {
  expect(bill(1, 1, 0).monthly).toBe("$0.000001");
  expect(bill(1000, 8, 0).annual).toBe("$0.07");
});

it("distinguishes blank, invalid and grouped counts from zero", () => {
  expect(readCount(" ")).toBeUndefined();
  expect(readCount("0")).toBe(0);
  expect(readCount("1,000,000")).toBe(1_000_000);
  for (const text of ["1,2", "2.3", "-1", "1e3", "0x10"]) expect(readCount(text)).toBeNaN();
});

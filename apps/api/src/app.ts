import express, { type ErrorRequestHandler } from "express";
import { estimateMonthlyCost, price, workloadSchema } from "@infarence/engine";

export const app = express();
app.disable("x-powered-by");
app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.post("/estimate", express.json({ limit: "4kb" }), (req, res) => {
  const parsed = workloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      errors: parsed.error.issues.map(issue => ({
        field: issue.path[0] ?? "workload",
        message: issue.message,
      })),
    });
    return;
  }

  const bill = estimateMonthlyCost(parsed.data, price);
  // JSON numbers could silently round large nanodollar amounts.
  res.json({
    ...bill,
    input: { ...bill.input, nanoUsd: bill.input.nanoUsd.toString() },
    output: { ...bill.output, nanoUsd: bill.output.nanoUsd.toString() },
    totalNanoUsd: bill.totalNanoUsd.toString(),
  });
});

const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === "entity.too.large") {
    res.status(413).json({ error: "Provide a single workload under 4 KB." });
  } else if (error.status >= 400 && error.status < 500) {
    res.status(error.status).json({ error: "Provide a valid JSON workload." });
  } else {
    res.status(500).json({ error: "Could not calculate the estimate." });
  }
};
app.use(handleError);

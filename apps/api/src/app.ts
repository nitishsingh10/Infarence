// Wires Express routes and the two stateless estimate APIs without starting an HTTP server.

import express, { type ErrorRequestHandler } from "express";
import {
  estimateMonthlyCost,
  price,
  workloadSchema,
  reportSchema,
  optimize,
  type Analysis,
} from "@infarence/engine";
import { reportConfig, reportRouter } from "./reports/router.ts";
import { intakeConfig, intakeRouter } from "./intake/router.ts";

// The server never accepts catalog data or client-computed totals.
export const app = express();
app.disable("x-powered-by");

// Only trust addresses in an explicitly configured reverse proxy network.
if (process.env.TRUSTED_PROXY_CIDRS) {
  app.set("trust proxy", process.env.TRUSTED_PROXY_CIDRS);
}

app.use("/intake", intakeRouter(intakeConfig()));
app.use("/reports", reportRouter(reportConfig()));

// Expose a credential-free liveness check for local and production builds.
app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

// Preserve the original single-row endpoint for existing clients.
app.post("/estimate", express.json({ limit: "4kb" }), (req, res) => {
  const parsed = workloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      errors: parsed.error.issues.map((issue) => ({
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

// The private preview includes the editable row and full winning arithmetic. Only
// /reports persists data, using the separate, stricter public snapshot allowlist.
function previewAnalysis(analysis: Analysis) {
  const { row, baseline, winner, reason, pilot, alternatives, checks } = analysis;
  return {
    row,
    baseline,
    winner,
    reason,
    pilot,
    alternatives: alternatives.slice(0, 3).map(({ target, total, proof }) => ({
      model: target.model.id,
      total,
      proof,
    })),
    rejected: checks
      .filter((check) => check.reason)
      .map((check) => ({
        model: check.model.id,
        reason: check.reason,
        assessment: check.proof.assessment,
      })),
  };
}

// Independently validate and recalculate multi-row previews. Nothing is stored or logged.
app.post("/optimize", express.json({ limit: "64kb" }), (req, res) => {
  const rows = reportSchema.safeParse(req.body);
  if (!rows.success) {
    res.status(400).json({
      errors: rows.error.issues.map((issue) => ({ path: issue.path, message: issue.message })),
    });
    return;
  }

  const report = optimize(rows.data);
  const analyses = report.analyses.map(previewAnalysis);

  const body = JSON.stringify({ ...report, analyses }, (_key, value) =>
    typeof value === "bigint" ? value.toString() : value,
  );
  res.set("Cache-Control", "no-store").type("application/json").send(body);
});

// Keep parser errors generic so malformed request contents are never echoed.
const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }
  if (error.type === "entity.too.large") {
    res.status(413).json({ error: "Request too large. Send fewer workloads." });
  } else if (error.status >= 400 && error.status < 500) {
    res.status(error.status).json({ error: "Provide a valid JSON workload." });
  } else {
    res.status(500).json({ error: "Could not calculate the estimate." });
  }
};

app.use(handleError);

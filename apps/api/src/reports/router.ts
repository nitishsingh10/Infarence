import express from "express";
import { reportId, saveSchema, serializeSnapshot, snapshot } from "@infarence/engine";
import { browserOrigin } from "../origin.ts";
import { connectReports, type ReportStore } from "./store.ts";

type Config = { origin: string; store?: ReportStore };

// Database credentials and rate-limit keys are backend-only. No local success fallback.
export function reportConfig(): Config {
  const { DATABASE_URL: url, INTAKE_IP_SECRET: secret, WEB_ORIGIN: origin } = process.env;
  return {
    origin: origin ?? "http://localhost:3000",
    store: url && secret && secret.length >= 32 ? connectReports(url, secret) : undefined,
  };
}

export function reportRouter({ store, origin }: Config) {
  const router = express.Router();
  router.use(browserOrigin(origin));
  // Validate URL tokens before querying the database. No enumeration or list route.
  router.param("id", (_req, res, next, id) => {
    if (!reportId.safeParse(id).success) return res.status(404).json({ error: "missing" });
    next();
  });
  router.get("/:id", async (req, res) => {
    if (!store) return res.status(503).json({ error: "unavailable" });
    const data = await store.read(req.params.id);
    if (!data) return res.status(404).json({ error: "missing" });
    res.type("application/json").send(serializeSnapshot(data));
  });

  // Bound request sizes before parsing and recompute every bill from validated fields.
  router.post("/", express.json({ limit: "64kb", inflate: false }), async (req, res) => {
    if (!store) return res.status(503).json({ error: "unavailable" });
    if (!(await store.allow(req.ip ?? "", "save"))) return res.status(429).json({ error: "rate" });
    const parsed = saveSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "invalid" });
    const id = await store.save(parsed.data.requestId, snapshot(parsed.data.rows));
    if (!id) return res.status(409).json({ error: "conflict" });
    res.status(201).json({ id });
  });

  // Clipboard events contain only the public link ID. No IP or visitor profile is recorded.
  router.post(
    "/:id/copied",
    express.raw({ type: "*/*", limit: 64, inflate: false }),
    async (req, res) => {
      if (!store) return res.status(503).json({ error: "unavailable" });
      if (!(await store.allow(req.ip ?? "", "copy")))
        return res.status(429).json({ error: "rate" });
      await store.copied(req.params.id);
      res.sendStatus(204);
    },
  );

  // Keep parser, database and validation details private on every failure path.
  const failure: express.ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) return next(error);
    const status =
      error.status === 413 ? 413 : error.status >= 400 && error.status < 500 ? 400 : 503;
    res.status(status).json({ error: status === 503 ? "unavailable" : "invalid" });
  };
  router.use(failure);
  return router;
}

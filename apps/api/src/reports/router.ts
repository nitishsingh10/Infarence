import express from "express";
import {
  contactSchema,
  reportId,
  saveSchema,
  serializeSnapshot,
  snapshot,
} from "@infarence/engine";
import { resend, type Mailer } from "./email.ts";
import { browserOrigin } from "../origin.ts";
import { connectReports, type ReportStore } from "./store.ts";

type Config = { origin: string; store?: ReportStore; mail?: Mailer };

// Database credentials and rate-limit keys are backend-only. No local success fallback.
export function reportConfig(): Config {
  const {
    DATABASE_URL: url,
    INTAKE_IP_SECRET: secret,
    WEB_ORIGIN: origin,
    RESEND_API_KEY: key,
    RESEND_FROM: from,
  } = process.env;
  return {
    origin: origin ?? "http://localhost:3000",
    store: url && secret && secret.length >= 32 ? connectReports(url, secret) : undefined,
    // A localhost URL is unusable to a recipient on another device.
    mail:
      key && from && origin && origin.startsWith("https://")
        ? resend(key, from, origin)
        : undefined,
  };
}

export function reportRouter({ store, origin, mail }: Config) {
  const router = express.Router();
  router.use(browserOrigin(origin));
  // Let visitors check available contact options without submitting an address or creating a report.
  router.get("/availability", async (_req, res) => {
    // Both actions must be able to persist the lead before any email is attempted.
    const contact = store ? await store.ready() : false;
    res.json({ contact, delivery: contact && !!mail });
  });

  // Validate URL tokens before querying the database. No enumeration or list route.
  router.param("id", (_req, res, next, id) => {
    if (!reportId.safeParse(id).success) {
      return res.status(404).json({ error: "missing" });
    }
    next();
  });
  router.get("/:id", async (req, res) => {
    if (!store) {
      return res.status(503).json({ error: "unavailable" });
    }
    const data = await store.read(req.params.id);
    if (!data) {
      return res.status(404).json({ error: "missing" });
    }
    res.type("application/json").send(serializeSnapshot(data));
  });

  // Bound request sizes before parsing and recompute every bill from validated fields.
  router.post("/", express.json({ limit: "64kb", inflate: false }), async (req, res) => {
    if (!store) {
      return res.status(503).json({ error: "unavailable" });
    }
    if (!(await store.allow(req.ip ?? "", "save"))) {
      return res.status(429).json({ error: "rate" });
    }
    const parsed = saveSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "invalid" });
    }
    const id = await store.save(parsed.data.requestId, snapshot(parsed.data.rows));
    if (!id) {
      return res.status(409).json({ error: "conflict" });
    }
    res.status(201).json({ id });
  });

  // Persist explicit requests before contacting Resend. Responses never include lead data.
  router.post("/:id/contact", express.json({ limit: "4kb", inflate: false }), async (req, res) => {
    if (!store) {
      return res.status(503).json({ error: "unavailable" });
    }
    if (!(await store.allow(req.ip ?? "", "contact"))) {
      return res.status(429).json({ error: "rate" });
    }
    const parsed = contactSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "invalid" });
    }
    const lead = await store.capture(req.params.id, parsed.data);
    if (!lead) {
      return res.status(404).json({ error: "missing" });
    }
    const saved = (delivery: string) => res.json({ stored: true, delivery });
    if (!parsed.data.delivery) {
      return saved("not_requested");
    }
    if (!mail) {
      return saved("unavailable");
    }
    // Duplicate and in-flight submissions share one send. A network timeout can be retried
    // manually with the original idempotency key even if acceptance was uncertain.
    try {
      const status = await store.claim(lead);
      if (status !== "claimed") {
        return saved(status);
      }
      const accepted = await mail(parsed.data.email, req.params.id, lead).catch(() => false);
      await store.finish(lead, accepted);
      return saved(accepted ? "accepted" : "failed");
    } catch {
      return saved("pending");
    }
  });

  // Clipboard events contain only the public link ID. No IP or visitor profile is recorded.
  router.post(
    "/:id/copied",
    express.raw({ type: "*/*", limit: 64, inflate: false }),
    async (req, res) => {
      if (!store) {
        return res.status(503).json({ error: "unavailable" });
      }
      if (!(await store.allow(req.ip ?? "", "copy"))) {
        return res.status(429).json({ error: "rate" });
      }
      await store.copied(req.params.id);
      res.sendStatus(204);
    },
  );

  // Keep parser, database and validation details private on every failure path.
  const failure: express.ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }
    const status =
      error.status === 413 ? 413 : error.status >= 400 && error.status < 500 ? 400 : 503;
    res.status(status).json({ error: status === 503 ? "unavailable" : "invalid" });
  };
  router.use(failure);
  return router;
}

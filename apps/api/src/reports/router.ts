// Handles public report reads and writes separately from private contact requests.

import express from "express";
import {
  contactSchema,
  type Contact,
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

/**
 * A stored lead and an accepted email are independent outcomes. Only the process that
 * wins the database claim can call Resend. A failed status update leaves the result
 * pending, so a retry can use the same lead ID without creating a second message.
 */
async function deliverReport(
  store: ReportStore,
  mail: Mailer | undefined,
  contact: Contact,
  reportId: string,
  leadId: string,
) {
  if (!contact.delivery) {
    return "not_requested";
  }
  if (!mail) {
    return "unavailable";
  }

  try {
    const status = await store.claim(leadId);
    if (status !== "claimed") {
      return status;
    }

    const accepted = await mail(contact.email, reportId, leadId).catch(() => false);
    await store.finish(leadId, accepted);
    return accepted ? "accepted" : "failed";
  } catch {
    return "pending";
  }
}

// Bound malformed request errors without exposing the parser or database exception.
function reportErrorStatus(status: number) {
  if (status === 413) {
    return 413;
  }
  return status >= 400 && status < 500 ? 400 : 503;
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

    // Pricing happens here on the server. The retry key identifies the save, not the public URL.
    const recalculated = snapshot(parsed.data.rows);
    const id = await store.save(parsed.data.requestId, recalculated);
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

    const leadId = await store.capture(req.params.id, parsed.data);
    if (!leadId) {
      return res.status(404).json({ error: "missing" });
    }

    const delivery = await deliverReport(store, mail, parsed.data, req.params.id, leadId);
    return res.json({ stored: true, delivery });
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
    const status = reportErrorStatus(error.status);
    res.status(status).json({ error: status === 503 ? "unavailable" : "invalid" });
  };

  router.use(failure);
  return router;
}

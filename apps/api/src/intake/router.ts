import express from "express";
import { descriptionSchema } from "@infarence/engine";
import { connectGuard, type Reserve } from "./guard.ts";
import { extract, extractionVersion, IntakeFailure } from "./provider.ts";

type IntakeConfig = {
  origin: string;
  key?: string;
  reserve?: Reserve;
  send?: typeof fetch;
  timeoutMs?: number;
};

// Configuration stays entirely on Express. Never initialize a paid path without all three secrets.
export function intakeConfig(): IntakeConfig {
  const {
    GROQ_INTAKE_KEY: key,
    DATABASE_URL: url,
    INTAKE_IP_SECRET: secret,
    WEB_ORIGIN: origin,
  } = process.env;
  return {
    origin: origin ?? "http://localhost:3000",
    key,
    reserve: key && url && secret && secret.length >= 32 ? connectGuard(url, secret) : undefined,
  };
}

// Keep the endpoint independently testable with injected transport and admission control.
export function intakeRouter(config: IntakeConfig) {
  const router = express.Router();
  router.use((req, res, next) => {
    // Allow only the configured web origin. Non-browser clients still face the shared guards.
    res.set("Cache-Control", "private, no-store").vary("Origin");
    const origin = req.get("origin");
    if (origin && origin !== config.origin) return res.status(403).json({ error: "origin" });
    if (origin) res.set("Access-Control-Allow-Origin", origin);
    if (req.method === "OPTIONS") {
      res.set("Access-Control-Allow-Methods", "GET, POST");
      res.set("Access-Control-Allow-Headers", "Content-Type");
      return res.sendStatus(204);
    }
    next();
  });
  // This free check lets a tab reject stale drafts after a backend release.
  router.get("/version", (_req, res) => {
    res.json({ version: extractionVersion });
  });

  router.post("/", express.json({ limit: "16kb", inflate: false }), async (req, res) => {
    const body = descriptionSchema.safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "description" });
    if (!config.key || !config.reserve || !req.ip)
      return res.status(503).json({ error: "unavailable" });

    // Close the gate on any missing or ambiguous database result. Express ignores forwarded
    // headers unless a known proxy is explicitly trusted by the server.
    try {
      const decision = await config.reserve(req.ip);
      if (decision !== "reserved")
        return res
          .status(decision === "rate" || decision === "budget" ? 429 : 503)
          .json({ error: decision });
    } catch {
      return res.status(503).json({ error: "unverified" });
    }

    // No additional attempts on failure. Return only fixed error identifiers, never upstream text.
    try {
      const draft = await extract(body.data.description, config.key, config.send, config.timeoutMs);
      return res.json({ version: extractionVersion, draft });
    } catch (error) {
      const code = error instanceof IntakeFailure ? error.message : "provider";
      return res.status(code === "timeout" ? 504 : 502).json({ error: code });
    }
  });
  return router;
}

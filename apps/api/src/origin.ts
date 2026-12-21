// Applies the configured browser origin and handles CORS preflight for private requests.

import type { RequestHandler } from "express";

// Match a single configured browser origin. API clients still face database-backed limits.
export function browserOrigin(allowed: string): RequestHandler {
  return (req, res, next) => {
    res.set("Cache-Control", "private, no-store").vary("Origin");
    const origin = req.get("origin");
    if (origin && origin !== allowed) {
      return res.status(403).json({ error: "origin" });
    }
    if (origin) {
      res.set("Access-Control-Allow-Origin", origin);
    }
    if (req.method === "OPTIONS") {
      res.set("Access-Control-Allow-Methods", "GET, POST");
      res.set("Access-Control-Allow-Headers", "Content-Type");
      return res.sendStatus(204);
    }
    next();
  };
}

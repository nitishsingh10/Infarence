-- Create the shared Groq reservation ledger and request limits. No prompts are stored.

-- Shared UTC ledger. A database constraint also blocks an oversized first reservation.
CREATE TABLE IF NOT EXISTS intake_daily (
  billing_day date PRIMARY KEY,
  -- Five billion nanodollars equals the shared $5 ceiling for one UTC day.
  reserved_nano_usd bigint NOT NULL CHECK (reserved_nano_usd BETWEEN 0 AND 5000000000)
);

-- Only keyed network digests are stored. Expired minute buckets are pruned on later requests.
CREATE TABLE IF NOT EXISTS intake_limits (
  bucket timestamptz NOT NULL,
  client_key text NOT NULL,
  attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 5),
  PRIMARY KEY (bucket, client_key)
);

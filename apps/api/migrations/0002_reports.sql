-- Create public snapshots, private contacts and their own limits independently of AI usage.

-- The opaque link and private retry key are independent. Only the API creates snapshot data.
CREATE TABLE IF NOT EXISTS public_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Only the client retrying a save knows this key. The public URL uses id instead.
  request_id uuid NOT NULL UNIQUE,
  snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  first_copy_at timestamptz
);

-- Each row records an explicit request. The unique key also serializes simultaneous submissions.
CREATE TABLE IF NOT EXISTS report_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public_reports(id),
  email text NOT NULL,
  company text,
  role text,
  spend_band text,
  follow_up boolean NOT NULL,
  alerts boolean NOT NULL,
  -- A request expresses intent. Only a confirmed provider response records acceptance.
  delivery_requested boolean NOT NULL,
  first_attempt timestamptz,
  last_attempt timestamptz,
  delivery text NOT NULL DEFAULT 'pending' CHECK (
    delivery IN ('pending', 'sending', 'failed', 'accepted')
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (report_id, email)
);

-- Separate counters prevent sharing activity from consuming the AI budget.
CREATE TABLE IF NOT EXISTS report_limits (
  bucket timestamptz NOT NULL,
  client_key text NOT NULL,
  attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 10),
  PRIMARY KEY (bucket, client_key)
);

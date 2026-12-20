-- Delivery log for the "report is ready" email (one row per quiz session).
-- A session is emailed at most once: status = 'sent' short-circuits later attempts.
CREATE TABLE IF NOT EXISTS report_emails (
  session_id TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  email TEXT,
  provider_id TEXT,
  error TEXT,
  attempts INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- D1 schema for Elwyn (Cloudflare D1, SQLite dialect)
-- Run once per environment (remote D1 console or `wrangler d1 execute elwyn-db --remote --file=migrations/0001_init.sql`).

CREATE TABLE IF NOT EXISTS quiz_sessions (
  id TEXT PRIMARY KEY,             -- public report token (/report/?token=...)
  created_at TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'en',
  answers TEXT NOT NULL,           -- JSON [{id, v}]
  scores TEXT NOT NULL,            -- JSON {bigfive, riasec, answered}
  paid INTEGER NOT NULL DEFAULT 0,
  paid_at TEXT,
  email TEXT,
  creem_checkout_id TEXT,
  creem_order_id TEXT,
  report TEXT,                     -- JSON report, filled after payment
  report_model TEXT
);

CREATE INDEX IF NOT EXISTS idx_quiz_sessions_paid ON quiz_sessions(paid);
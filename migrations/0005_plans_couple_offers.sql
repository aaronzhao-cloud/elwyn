-- Elwyn five-plan commerce: purchases, exit offers, pack / All-Access entitlements, Couple / Friends invites.
-- Run once: npx wrangler d1 execute elwyn-db --remote --file=migrations/0005_plans_couple_offers.sql
CREATE TABLE IF NOT EXISTS purchases (
  token TEXT PRIMARY KEY,
  plan TEXT NOT NULL,
  email TEXT,
  creem_checkout_id TEXT,
  creem_order_id TEXT,
  creem_subscription_id TEXT,
  amount_cents INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exit_offers (
  token TEXT PRIMARY KEY,
  price_cents INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS entitlements (
  email TEXT NOT NULL,
  kind TEXT NOT NULL,
  credits INTEGER NOT NULL DEFAULT 0,
  plan TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  current_period_end TEXT,
  creem_subscription_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (email, kind)
);

CREATE TABLE IF NOT EXISTS couple_packs (
  buyer_token TEXT PRIMARY KEY,
  buyer_email TEXT,
  test TEXT NOT NULL,
  partner_email TEXT,
  invite_token TEXT UNIQUE,
  partner_token TEXT,
  status TEXT NOT NULL DEFAULT 'pending_invite',
  created_at TEXT NOT NULL,
  invited_at TEXT,
  completed_at TEXT
);

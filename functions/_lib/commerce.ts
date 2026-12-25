import type { Env } from './http.ts';

export type PlanKey = 'single' | 'pack3' | 'monthly' | 'yearly' | 'couple';

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS purchases (
    token TEXT PRIMARY KEY,
    plan TEXT NOT NULL,
    email TEXT,
    creem_checkout_id TEXT,
    creem_order_id TEXT,
    creem_subscription_id TEXT,
    amount_cents INTEGER,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS exit_offers (
    token TEXT PRIMARY KEY,
    price_cents INTEGER NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS entitlements (
    email TEXT NOT NULL,
    kind TEXT NOT NULL,
    credits INTEGER NOT NULL DEFAULT 0,
    plan TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    current_period_end TEXT,
    creem_subscription_id TEXT,
    creem_customer_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (email, kind)
  )`,
  `CREATE TABLE IF NOT EXISTS couple_packs (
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
  )`,
];

const ready = new WeakSet<object>();

/** Creates the commerce tables lazily so deploys work before the D1 migration is run manually. */
export async function ensureCommerceTables(env: Env): Promise<void> {
  if (!env.DB) return;
  const key = env.DB as unknown as object;
  if (ready.has(key)) return;
  for (const sql of SCHEMA) await env.DB.prepare(sql).run();
  ready.add(key);
}

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function normalizePlan(raw: unknown): PlanKey {
  const plan = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (plan === 'pack3' || plan === 'monthly' || plan === 'yearly' || plan === 'couple') return plan;
  return 'single';
}

export function planLabel(plan: string | null | undefined): string {
  return (
    {
      single: 'Single Report',
      pack3: '3 Report Pack',
      monthly: 'All-Access Monthly',
      yearly: 'All-Access Yearly',
      couple: 'Couple / Friends Pack',
      all_access: 'All-Access',
    }[plan || ''] || 'Single Report'
  );
}

export function addDaysIso(days: number, from: Date = new Date()): string {
  return new Date(from.getTime() + days * 86400_000).toISOString();
}

export async function recordPurchase(env: Env, input: {
  token: string;
  plan: PlanKey | 'all_access';
  email?: string | null;
  checkoutId?: string | null;
  orderId?: string | null;
  subscriptionId?: string | null;
  amountCents?: number | null;
}): Promise<void> {
  await ensureCommerceTables(env);
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO purchases
       (token, plan, email, creem_checkout_id, creem_order_id, creem_subscription_id, amount_cents, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(token) DO UPDATE SET
       plan = excluded.plan,
       email = COALESCE(excluded.email, purchases.email),
       creem_checkout_id = COALESCE(excluded.creem_checkout_id, purchases.creem_checkout_id),
       creem_order_id = COALESCE(excluded.creem_order_id, purchases.creem_order_id),
       creem_subscription_id = COALESCE(excluded.creem_subscription_id, purchases.creem_subscription_id),
       amount_cents = COALESCE(excluded.amount_cents, purchases.amount_cents)`
  )
    .bind(
      input.token,
      input.plan,
      input.email || null,
      input.checkoutId || null,
      input.orderId || null,
      input.subscriptionId || null,
      Number.isFinite(Number(input.amountCents)) ? Number(input.amountCents) : null,
      now
    )
    .run();
}

export async function grantPack3(env: Env, email: string, credits: number): Promise<void> {
  await ensureCommerceTables(env);
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO entitlements (email, kind, credits, plan, status, created_at, updated_at)
     VALUES (?, 'pack3', ?, 'pack3', 'active', ?, ?)
     ON CONFLICT(email, kind) DO UPDATE SET
       credits = entitlements.credits + excluded.credits,
       status = 'active',
       updated_at = excluded.updated_at`
  )
    .bind(email, credits, now, now)
    .run();
}

export async function grantAllAccess(
  env: Env,
  email: string,
  plan: 'monthly' | 'yearly',
  subscriptionId: string | null,
  currentPeriodEnd: string,
  customerId?: string | null
): Promise<void> {
  await ensureCommerceTables(env);
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO entitlements
       (email, kind, credits, plan, status, current_period_end, creem_subscription_id, creem_customer_id, created_at, updated_at)
     VALUES (?, 'all_access', 0, ?, 'active', ?, ?, ?, ?, ?)
     ON CONFLICT(email, kind) DO UPDATE SET
       plan = excluded.plan,
       status = 'active',
       current_period_end = excluded.current_period_end,
       creem_subscription_id = COALESCE(excluded.creem_subscription_id, entitlements.creem_subscription_id),
       creem_customer_id = COALESCE(excluded.creem_customer_id, entitlements.creem_customer_id),
       updated_at = excluded.updated_at`
  )
    .bind(email, plan, currentPeriodEnd, subscriptionId, customerId || null, now, now)
    .run();
}

export async function upsertCouplePack(env: Env, buyerToken: string, buyerEmail: string | null, test: string): Promise<void> {
  await ensureCommerceTables(env);
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO couple_packs (buyer_token, buyer_email, test, status, created_at)
     VALUES (?, ?, ?, 'pending_invite', ?)
     ON CONFLICT(buyer_token) DO UPDATE SET
       buyer_email = COALESCE(excluded.buyer_email, couple_packs.buyer_email),
       test = excluded.test`
  )
    .bind(buyerToken, buyerEmail, test, now)
    .run();
}

export interface CoupleRow {
  buyer_token: string;
  buyer_email: string | null;
  test: string;
  partner_email: string | null;
  invite_token: string | null;
  partner_token: string | null;
  status: string;
  created_at: string;
  invited_at: string | null;
  completed_at: string | null;
}

export interface ExitOfferRow {
  token: string;
  price_cents: number;
  expires_at: string;
  used: number;
  created_at: string;
}

export interface PurchaseRow {
  token: string;
  plan: string;
  email: string | null;
  amount_cents: number | null;
  creem_subscription_id: string | null;
}

export async function getPurchase(env: Env, token: string): Promise<PurchaseRow | null> {
  await ensureCommerceTables(env);
  return env.DB.prepare('SELECT token, plan, email, amount_cents, creem_subscription_id FROM purchases WHERE token = ?')
    .bind(token)
    .first<PurchaseRow>();
}

export async function getCouplePack(env: Env, buyerToken: string): Promise<CoupleRow | null> {
  await ensureCommerceTables(env);
  return env.DB.prepare('SELECT * FROM couple_packs WHERE buyer_token = ?')
    .bind(buyerToken)
    .first<CoupleRow>();
}

export async function getExitOffer(env: Env, token: string): Promise<ExitOfferRow | null> {
  await ensureCommerceTables(env);
  return env.DB.prepare('SELECT * FROM exit_offers WHERE token = ?')
    .bind(token)
    .first<ExitOfferRow>();
}

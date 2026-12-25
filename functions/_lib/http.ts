export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run<T = unknown>(): Promise<{ success?: boolean; results?: T[]; meta?: { changes?: number } }>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

export interface Env {
  DB: D1Database;
  SITE_URL?: string;
  CREEM_API_KEY?: string;
  CREEM_PRODUCT_ID?: string;
  /** Optional JSON map of test slug → Creem product id, e.g. {"type-16":"prod_xxx"}. */
  CREEM_PRODUCT_IDS?: string;
  CREEM_PRODUCT_ID_PACK3?: string;
  CREEM_PRODUCT_ID_MONTHLY?: string;
  CREEM_PRODUCT_ID_YEARLY?: string;
  CREEM_PRODUCT_ID_COUPLE?: string;
  /** Defaults to https://api.creem.io. Use https://test-api.creem.io for test mode. */
  CREEM_API_URL?: string;
  CREEM_WEBHOOK_SECRET?: string;
  AI_BASE_URL?: string;
  AI_API_KEY?: string;
  AI_MODEL?: string;
  /** Optional JSON merged into the primary AI request body (e.g. {"enable_thinking":false}). */
  AI_EXTRA_BODY?: string;
  /** Abort an AI request after this many ms (default 25000). */
  AI_TIMEOUT_MS?: string;
  /** Optional backup provider; used when the primary fails or returns unusable JSON. */
  AI_FALLBACK_BASE_URL?: string;
  AI_FALLBACK_API_KEY?: string;
  AI_FALLBACK_MODEL?: string;
  /** Resend API key used to email the PDF report (see secrets/凭据.md). */
  RESEND_API_KEY?: string;
  /** Sender shown in the email, e.g. "Elwyn <reports@elwyn.app>". Defaults to reports@elwyn.app. */
  MAIL_FROM?: string;
  /** Optional override of https://api.resend.com (tests / staging). */
  RESEND_API_URL?: string;
  /** Owner's inbox for "new payment" notification emails (empty = disabled). */
  OWNER_NOTIFY_EMAIL?: string;
}

export interface PageContext {
  request: Request;
  env: Env;
  params: Record<string, string | string[]>;
}

export interface SessionRow {
  id: string;
  created_at: string;
  lang: string;
  test?: string;
  answers: string;
  scores: string;
  paid: number;
  paid_at: string | null;
  email: string | null;
  creem_checkout_id: string | null;
  creem_order_id: string | null;
  report: string | null;
  report_model: string | null;
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

export function randomToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

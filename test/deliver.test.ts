import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHmac } from 'node:crypto';
import { onRequestPost as creemWebhook } from '../functions/api/webhook/creem';
import { onRequestGet as reportGet } from '../functions/api/report/[token]';
import {
  deliverReportEmail,
  ensureReportEmailsTable,
  reportUrlFor,
  __resetEmailTableFlag,
  type DeliverOptions,
} from '../functions/_lib/deliver';
import { fontFileName, type FontLoader } from '../functions/_lib/pdf';
import { getLocalizedTest } from '../src/data/tests/localized';
import type { Env, SessionRow } from '../functions/_lib/http';

const FONT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'fonts', 'noto');
const loadFont: FontLoader = async (lang) => new Uint8Array(fs.readFileSync(path.join(FONT_DIR, fontFileName(lang))));

const TEST_SLUG = 'attachment-style';

function genericScoresJson(): string {
  const t = getLocalizedTest(TEST_SLUG, 'en');
  assert.ok(t, 'fixture test exists');
  const dims: Record<string, number> = {};
  for (const d of t!.dimensions ?? []) dims[d.key] = 50;
  return JSON.stringify({ dims, answered: 30 });
}

function storedGenericReport(): string {
  return JSON.stringify({
    headline: 'Steady and grounded',
    summary: 'You stay calm under pressure and value clear commitments.',
    blocks: [
      {
        title: 'How you connect',
        paragraphs: ['You open up slowly but stay loyal.'],
        bullets: ['Listens first', 'Keeps promises'],
      },
      { title: 'What to do next', paragraphs: ['Set one small boundary this week.'] },
    ],
    disclaimer: 'This is a reflection tool, not a diagnosis.',
  });
}

function makeRow(over: Partial<SessionRow> = {}): SessionRow {
  return {
    id: 'tok_test_1234567890',
    created_at: new Date().toISOString(),
    lang: 'en',
    test: TEST_SLUG,
    answers: '[]',
    scores: genericScoresJson(),
    paid: 0,
    paid_at: null,
    email: null,
    creem_checkout_id: null,
    creem_order_id: null,
    report: null,
    report_model: null,
    ...over,
  };
}

/** Minimal in-memory D1 double understanding only the SQL this feature issues. */
class FakeDB {
  sessions = new Map<string, SessionRow>();
  emails = new Map<
    string,
    {
      session_id: string;
      status: string;
      email: string | null;
      provider_id: string | null;
      error: string | null;
      attempts: number;
      updated_at?: string;
    }
  >();
  sqlLog: string[] = [];

  prepare(query: string) {
    const norm = query.replace(/\s+/g, ' ').trim();
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- methods of the returned statement object must reach the FakeDB owner
    const db = this;
    const make = (args: unknown[]) => ({
      bind(...next: unknown[]) {
        return make(next);
      },
      async first<T>(): Promise<T | null> {
        return db.first(norm, args) as T | null;
      },
      async run() {
        db.sqlLog.push(norm.split(' ').slice(0, 4).join(' '));
        return db.run(norm, args);
      },
      async all() {
        return { results: [] as unknown[] };
      },
    });
    return make([]);
  }

  first(q: string, args: unknown[]): unknown {
    if (q.startsWith('SELECT * FROM quiz_sessions WHERE id = ?')) {
      const r = this.sessions.get(String(args[0]));
      return r ? { ...r } : null;
    }
    if (q.startsWith('SELECT status FROM report_emails WHERE session_id = ?')) {
      const r = this.emails.get(String(args[0]));
      return r ? { status: r.status } : null;
    }
    throw new Error(`FakeDB: unhandled first: ${q}`);
  }

  run(q: string, args: unknown[]) {
    if (q.startsWith('CREATE TABLE IF NOT EXISTS report_emails')) return { success: true };
    if (q.startsWith('UPDATE quiz_sessions SET paid = 1')) {
      const [paidAt, email, checkoutId, orderId, token] = args as [
        string,
        string | null,
        string | null,
        string | null,
        string,
      ];
      const row = this.sessions.get(token);
      if (row) {
        row.paid = 1;
        row.paid_at = paidAt;
        row.email = email ?? row.email;
        row.creem_checkout_id = checkoutId ?? row.creem_checkout_id;
        row.creem_order_id = orderId ?? row.creem_order_id;
      }
      return { success: true };
    }
    if (q.startsWith('UPDATE quiz_sessions SET report = ?, report_model = ? WHERE id = ?')) {
      const [report, model, token] = args as [string, string, string];
      const row = this.sessions.get(token);
      if (row) {
        row.report = report;
        row.report_model = model;
      }
      return { success: true };
    }
    if (q.startsWith('INSERT OR IGNORE INTO report_emails')) {
      const [sessionId, email, createdAt, updatedAt] = args as [string, string | null, string, string];
      if (this.emails.has(sessionId)) return { success: true, meta: { changes: 0 } };
      this.emails.set(sessionId, {
        session_id: sessionId,
        status: 'sending',
        email,
        provider_id: null,
        error: null,
        attempts: 1,
        updated_at: updatedAt || createdAt,
      });
      return { success: true, meta: { changes: 1 } };
    }
    if (q.startsWith('UPDATE report_emails SET status =')) {
      const [email, nowIso, sessionId, staleBefore] = args as [string | null, string, string, string];
      const prev = this.emails.get(sessionId);
      if (!prev) return { success: true, meta: { changes: 0 } };
      const retryable =
        prev.status === 'failed' ||
        prev.status === 'not_configured' ||
        (prev.status === 'sending' && (prev.updated_at ?? '') < staleBefore);
      if (!retryable) return { success: true, meta: { changes: 0 } };
      prev.status = 'sending';
      prev.email = email ?? prev.email;
      prev.error = null;
      prev.attempts += 1;
      prev.updated_at = nowIso;
      return { success: true, meta: { changes: 1 } };
    }
    if (q.startsWith('INSERT INTO report_emails')) {
      const [sessionId, status, email, providerId, error, , updatedAt] = args as [
        string,
        string,
        string | null,
        string | null,
        string | null,
        string,
        string,
      ];
      const prev = this.emails.get(sessionId);
      this.emails.set(sessionId, {
        session_id: sessionId,
        status,
        email: email ?? prev?.email ?? null,
        provider_id: providerId ?? prev?.provider_id ?? null,
        error,
        attempts: prev?.attempts ?? 1,
        updated_at: updatedAt,
      });
      return { success: true, meta: { changes: 1 } };
    }
    throw new Error(`FakeDB: unhandled run: ${q}`);
  }
}

interface ResendCall {
  url: string;
  body: {
    from: string;
    to: string[];
    subject: string;
    html: string;
    text: string;
    attachments?: Array<{ filename: string; content: string }>;
  };
  auth: string;
}

function makeFetchMock(behavior?: (call: ResendCall) => Response | undefined) {
  const calls: ResendCall[] = [];
  let failNext = 0;
  const fake = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('/fonts/noto/')) {
      const name = u.split('/').pop() || '';
      const file = path.join(FONT_DIR, name);
      if (!fs.existsSync(file)) return new Response('not found', { status: 404 });
      return new Response(fs.readFileSync(file), { status: 200 });
    }
    if (u.endsWith('/emails')) {
      const call: ResendCall = {
        url: u,
        body: JSON.parse(String(init?.body)),
        auth: String((init?.headers as Record<string, string>)?.authorization || ''),
      };
      calls.push(call);
      if (behavior) {
        const r = behavior(call);
        if (r) return r;
      }
      if (failNext > 0) {
        failNext--;
        return new Response(JSON.stringify({ message: 'boom' }), { status: 500 });
      }
      return new Response(JSON.stringify({ id: `email_${calls.length}` }), { status: 200 });
    }
    throw new Error(`unexpected fetch: ${u}`);
  }) as typeof fetch;
  return { fake, calls, failNextResend: (n: number) => (failNext = n) };
}

async function withFetch<T>(fake: typeof fetch, fn: () => Promise<T>): Promise<T> {
  const orig = globalThis.fetch;
  globalThis.fetch = fake;
  try {
    return await fn();
  } finally {
    globalThis.fetch = orig;
  }
}

function makeEnv(db: FakeDB, extra: Partial<Env> = {}): Env {
  return {
    DB: db as unknown as Env['DB'],
    SITE_URL: 'https://elwyn.app',
    RESEND_API_KEY: 're_test_key',
    ...extra,
  };
}

function signedWebhookRequest(body: unknown, secret = 'whsec_test'): Request {
  const raw = JSON.stringify(body);
  const sig = createHmac('sha256', secret).update(raw).digest('hex');
  return new Request('https://elwyn.app/api/webhook/creem', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'creem-signature': sig },
    body: raw,
  });
}

function checkoutCompleted(opts: { token: string; email?: string; checkoutId?: string; orderId?: string }) {
  return {
    eventType: 'checkout.completed',
    object: {
      id: opts.checkoutId ?? 'ch_test_1',
      order: { id: opts.orderId ?? 'ord_test_1' },
      customer: opts.email ? { email: opts.email } : undefined,
      metadata: { token: opts.token },
    },
  };
}

const WEBHOOK_SECRET = 'whsec_test';

test.beforeEach(() => {
  __resetEmailTableFlag();
});

test('webhook: valid signature → marks paid, emails PDF in user language, second call is idempotent', async () => {
  const db = new FakeDB();
  const row = makeRow({ id: 'tok_abc12345678', lang: 'en', report: storedGenericReport() });
  db.sessions.set(row.id, row);
  const { fake, calls } = makeFetchMock();
  const env = makeEnv(db, { CREEM_WEBHOOK_SECRET: WEBHOOK_SECRET });

  await withFetch(fake, async () => {
    const res = await creemWebhook({
      request: signedWebhookRequest(checkoutCompleted({ token: row.id, email: 'buyer@example.com' })),
      env,
      params: {},
    });
    assert.equal(res.status, 200);
    const out = (await res.json()) as { received: boolean; email: string };
    assert.equal(out.received, true);
    assert.equal(out.email, 'sent');

    // Second delivery of the same event must not send again.
    const res2 = await creemWebhook({
      request: signedWebhookRequest(checkoutCompleted({ token: row.id, email: 'buyer@example.com' })),
      env,
      params: {},
    });
    assert.equal(res2.status, 200);
    assert.equal(((await res2.json()) as { email: string }).email, 'skipped');
  });

  assert.equal(row.paid, 1);
  assert.equal(row.email, 'buyer@example.com');
  assert.equal(row.creem_order_id, 'ord_test_1');
  assert.equal(calls.length, 1);

  const body = calls[0].body;
  assert.equal(calls[0].auth, 'Bearer re_test_key');
  assert.deepEqual(body.to, ['buyer@example.com']);
  assert.ok(body.subject.length > 0);
  assert.ok(body.html.includes('https://elwyn.app/report/?token=tok_abc12345678'));
  assert.equal(body.attachments?.length, 1);
  const att = body.attachments![0];
  assert.equal(att.filename, `elwyn-report-${TEST_SLUG}-en.pdf`);
  const pdf = Buffer.from(att.content, 'base64');
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.ok(pdf.length > 5000);
  assert.equal(db.emails.get(row.id)?.status, 'sent');
  assert.equal(db.emails.get(row.id)?.provider_id, 'email_1');
});

test('webhook: email row records language, localized link and localized subject', async () => {
  const db = new FakeDB();
  const row = makeRow({ id: 'tok_ja1234567890', lang: 'ja', report: null });
  db.sessions.set(row.id, row);
  const { fake, calls } = makeFetchMock();
  const env = makeEnv(db, { CREEM_WEBHOOK_SECRET: WEBHOOK_SECRET });

  await withFetch(fake, async () => {
    const res = await creemWebhook({
      request: signedWebhookRequest(checkoutCompleted({ token: row.id, email: 'jp@example.com' })),
      env,
      params: {},
    });
    assert.equal(((await res.json()) as { email: string }).email, 'sent');
  });

  assert.equal(calls.length, 1);
  // fallback report path (no stored report, no AI keys) still produces a report and stores it
  assert.ok(row.report && row.report.length > 10);
  assert.ok(calls[0].body.subject.includes('レポート'));
  assert.ok(calls[0].body.html.includes('https://elwyn.app/ja/report/?token=tok_ja1234567890'));
  assert.equal(calls[0].body.attachments?.[0].filename, `elwyn-report-${TEST_SLUG}-ja.pdf`);
});

test('webhook: invalid signature is rejected (401) and sends nothing', async () => {
  const db = new FakeDB();
  const row = makeRow({ id: 'tok_sig12345678' });
  db.sessions.set(row.id, row);
  const { fake, calls } = makeFetchMock();
  const env = makeEnv(db, { CREEM_WEBHOOK_SECRET: WEBHOOK_SECRET });

  await withFetch(fake, async () => {
    const req = new Request('https://elwyn.app/api/webhook/creem', {
      method: 'POST',
      headers: { 'creem-signature': 'deadbeef' },
      body: '{}',
    });
    const res = await creemWebhook({ request: req, env, params: {} });
    assert.equal(res.status, 401);
  });
  assert.equal(row.paid, 0);
  assert.equal(calls.length, 0);
});

test('webhook: missing RESEND key marks not_configured but still confirms payment (200)', async () => {
  const db = new FakeDB();
  const row = makeRow({ id: 'tok_nokey1234567', report: storedGenericReport() });
  db.sessions.set(row.id, row);
  const { fake, calls } = makeFetchMock();
  const env = makeEnv(db, { CREEM_WEBHOOK_SECRET: WEBHOOK_SECRET, RESEND_API_KEY: '' });

  await withFetch(fake, async () => {
    const res = await creemWebhook({
      request: signedWebhookRequest(checkoutCompleted({ token: row.id, email: 'x@example.com' })),
      env,
      params: {},
    });
    assert.equal(res.status, 200);
    const out = (await res.json()) as { received: boolean; email: string };
    assert.equal(out.received, true);
    assert.equal(out.email, 'not_configured');
  });
  assert.equal(row.paid, 1);
  assert.equal(calls.length, 0);
  assert.equal(db.emails.get(row.id)?.status, 'not_configured');
});

test('webhook: Resend failure is recorded and does not fail the response; next attempt retries and sends', async () => {
  const db = new FakeDB();
  const row = makeRow({ id: 'tok_fail12345678', report: storedGenericReport() });
  db.sessions.set(row.id, row);
  const ctx = makeFetchMock();
  ctx.failNextResend(1);
  const env = makeEnv(db, { CREEM_WEBHOOK_SECRET: WEBHOOK_SECRET });

  await withFetch(ctx.fake, async () => {
    const res = await creemWebhook({
      request: signedWebhookRequest(checkoutCompleted({ token: row.id, email: 'retry@example.com' })),
      env,
      params: {},
    });
    assert.equal(res.status, 200);
    assert.equal(((await res.json()) as { email: string }).email, 'failed');
    assert.equal(row.paid, 1);
    assert.equal(db.emails.get(row.id)?.status, 'failed');
    assert.match(db.emails.get(row.id)?.error || '', /resend_500/);

    // Simulate the user opening the report page (fallback path via waitUntil).
    const pending: Promise<unknown>[] = [];
    const reportRes = await reportGet({
      request: new Request(`https://elwyn.app/api/report/${row.id}`),
      env,
      params: { token: row.id },
      waitUntil: (p: Promise<unknown>) => pending.push(p),
    });
    assert.equal(reportRes.status, 200);
    const body = (await reportRes.json()) as { paid: boolean };
    assert.equal(body.paid, true);
    await Promise.all(pending);
  });

  assert.equal(ctx.calls.length, 2);
  assert.equal(db.emails.get(row.id)?.status, 'sent');
  assert.equal(db.emails.get(row.id)?.attempts, 2);
});

test('deliverReportEmail: webhook and report page racing at the same moment send only one email', async () => {
  const db = new FakeDB();
  const row = makeRow({
    id: 'tok_race12345678',
    paid: 1,
    paid_at: new Date().toISOString(),
    email: 'race@example.com',
    report: storedGenericReport(),
  });
  db.sessions.set(row.id, row);
  const { fake, calls } = makeFetchMock();
  const env = makeEnv(db, { CREEM_WEBHOOK_SECRET: WEBHOOK_SECRET });

  await withFetch(fake, async () => {
    const results = await Promise.all([
      deliverReportEmail(env, row.id),
      deliverReportEmail(env, row.id),
      deliverReportEmail(env, row.id),
    ]);
    const statuses = results.map((r) => r.status).sort();
    assert.equal(statuses.filter((x) => x === 'sent').length, 1, 'exactly one delivery succeeds');
    assert.equal(statuses.filter((x) => x === 'skipped').length, 2, 'the others skip');
  });

  assert.equal(calls.length, 1);
  assert.equal(db.emails.get(row.id)?.status, 'sent');
  assert.equal(db.emails.get(row.id)?.attempts, 1);
});

test('report endpoint: unpaid session never triggers an email', async () => {
  const db = new FakeDB();
  const row = makeRow({ id: 'tok_free12345678', paid: 0, email: 'early@example.com', report: storedGenericReport() });
  db.sessions.set(row.id, row);
  const ctx = makeFetchMock();
  const env = makeEnv(db);

  await withFetch(ctx.fake, async () => {
    const pending: Promise<unknown>[] = [];
    const res = await reportGet({
      request: new Request(`https://elwyn.app/api/report/${row.id}`),
      env,
      params: { token: row.id },
      waitUntil: (p: Promise<unknown>) => pending.push(p),
    });
    assert.equal(res.status, 200);
    assert.equal(((await res.json()) as { paid: boolean }).paid, false);
    await Promise.all(pending);
  });
  assert.equal(ctx.calls.length, 0);
});

test('deliverReportEmail: paid session already sent is skipped; unpaid/no-email/unknown return early', async () => {
  const db = new FakeDB();
  db.sessions.set('tok_unknown12345', makeRow({ id: 'tok_unknown12345', paid: 0 }));
  const pending = makeRow({
    id: 'tok_skip12345678',
    paid: 1,
    email: 'skip@example.com',
    report: storedGenericReport(),
  });
  db.sessions.set(pending.id, pending);
  db.emails.set(pending.id, {
    session_id: pending.id,
    status: 'sent',
    email: 'skip@example.com',
    provider_id: 'email_old',
    error: null,
    attempts: 1,
  });
  const noEmail = makeRow({ id: 'tok_noemail12345', paid: 1, email: null, report: storedGenericReport() });
  db.sessions.set(noEmail.id, noEmail);
  const ctx = makeFetchMock();
  const env = makeEnv(db);

  await withFetch(ctx.fake, async () => {
    assert.equal((await deliverReportEmail(env, 'missing')).status, 'no_report');
    assert.equal((await deliverReportEmail(env, 'tok_unknown12345')).status, 'not_paid');
    assert.equal((await deliverReportEmail(env, noEmail.id)).status, 'no_email');
    assert.equal((await deliverReportEmail(env, pending.id)).status, 'skipped');
  });
  assert.equal(ctx.calls.length, 0);
});

test('deliverReportEmail: generic report missing → generates and stores fallback report before sending', async () => {
  const db = new FakeDB();
  const row = makeRow({ id: 'tok_gen123456789', paid: 1, email: 'gen@example.com', report: null });
  db.sessions.set(row.id, row);
  const ctx = makeFetchMock();
  const env = makeEnv(db);

  let result: Awaited<ReturnType<typeof deliverReportEmail>>;
  await withFetch(ctx.fake, async () => {
    result = await deliverReportEmail(env, row.id, { loadFont });
  });
  assert.equal(result!.status, 'sent');
  assert.ok(row.report);
  assert.ok(row.report_model);
  assert.equal(ctx.calls.length, 1);
});

test('deliverReportEmail: PDF generation failure is recorded, not thrown', async () => {
  const db = new FakeDB();
  const row = makeRow({ id: 'tok_badfont12345', paid: 1, email: 'bf@example.com', report: storedGenericReport() });
  db.sessions.set(row.id, row);
  const ctx = makeFetchMock();
  const env = makeEnv(db);
  const opts: DeliverOptions = {
    loadFont: async () => {
      throw new Error('font_fetch_failed_404');
    },
  };
  let result: Awaited<ReturnType<typeof deliverReportEmail>>;
  await withFetch(ctx.fake, async () => {
    result = await deliverReportEmail(env, row.id, opts);
  });
  assert.equal(result!.status, 'failed');
  assert.match(result!.error || '', /font_fetch_failed_404/);
  assert.equal(ctx.calls.length, 0);
  assert.equal(db.emails.get(row.id)?.status, 'failed');
  assert.equal(db.sessions.get(row.id)?.paid, 1);
});

test('reportUrlFor prefixes non-English languages and leaves English at the root', () => {
  assert.equal(reportUrlFor('https://elwyn.app', 'en', 'abc'), 'https://elwyn.app/report/?token=abc');
  assert.equal(reportUrlFor('https://elwyn.app/', 'de', 'abc'), 'https://elwyn.app/de/report/?token=abc');
  assert.equal(reportUrlFor('https://elwyn.app', 'ja', 'a b'), 'https://elwyn.app/ja/report/?token=a%20b');
});

test('ensureReportEmailsTable issues CREATE TABLE IF NOT EXISTS once per isolate', async () => {
  const db = new FakeDB();
  const env = makeEnv(db);
  await ensureReportEmailsTable(env);
  const n = db.sqlLog.filter((s) => s.startsWith('CREATE TABLE')).length;
  await ensureReportEmailsTable(env);
  assert.equal(db.sqlLog.filter((s) => s.startsWith('CREATE TABLE')).length, n);
});

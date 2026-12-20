import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { onRequestPost as creemWebhook } from '../functions/api/webhook/creem';
import {
  buildOwnerPaymentNotice,
  formatMoney,
  notifyOwnerPayment,
  type CreemCheckoutObject,
} from '../functions/_lib/notify';
import type { Env } from '../functions/_lib/http';

const WEBHOOK_SECRET = 'whsec_test';

interface ResendCall {
  url: string;
  auth: string;
  body: { from?: string; to?: string[]; subject?: string; html?: string; text?: string };
}

function makeFetch(handler?: (call: ResendCall) => Response | undefined) {
  const calls: ResendCall[] = [];
  const fake = (async (url: string | URL | Request, init?: RequestInit) => {
    const call: ResendCall = {
      url: String(url),
      auth: String((init?.headers as Record<string, string>)?.authorization || ''),
      body: JSON.parse(String(init?.body)),
    };
    calls.push(call);
    if (handler) {
      const r = handler(call);
      if (r) return r;
    }
    return new Response(JSON.stringify({ id: `email_${calls.length}` }), { status: 200 });
  }) as typeof fetch;
  return { fake, calls };
}

function withFetch<T>(fake: typeof fetch, fn: () => Promise<T>): Promise<T> {
  const orig = globalThis.fetch;
  globalThis.fetch = fake;
  return fn().finally(() => {
    globalThis.fetch = orig;
  });
}

function signedRequest(body: unknown): Request {
  const raw = JSON.stringify(body);
  const sig = createHmac('sha256', WEBHOOK_SECRET).update(raw).digest('hex');
  return new Request('https://elwyn.app/api/webhook/creem', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'creem-signature': sig },
    body: raw,
  });
}

function paymentEvent(over: Partial<CreemCheckoutObject> = {}) {
  return {
    eventType: 'checkout.completed',
    object: {
      id: 'ch_pay_123',
      order: {
        id: 'ord_pay_456',
        amount: 990,
        amount_paid: 990,
        currency: 'USD',
        created_at: '2026-12-20T10:00:00.000Z',
      },
      product: { id: 'prod_1', name: 'Elwyn Premium Report', currency: 'USD' },
      customer: { email: 'buyer@example.com' },
      ...over,
    },
  };
}

test('formatMoney converts Creem minor units to human money', () => {
  assert.equal(formatMoney(990, 'USD'), '$9.90 USD');
  assert.equal(formatMoney(1000, 'EUR'), '€10.00 EUR');
  assert.equal(formatMoney(500, 'JPY'), 'JPY 5.00');
  assert.equal(formatMoney(undefined, 'USD'), 'USD（金额未知）');
});

test('buildOwnerPaymentNotice includes product, amount, buyer and order ids and escapes HTML', () => {
  const notice = buildOwnerPaymentNotice({
    id: 'ch_1',
    order: { id: 'ord_1', amount_paid: 990, currency: 'USD', created_at: '2026-12-20T10:00:00Z' },
    product: { name: '<b>Premium</b> Report' },
    customer: { email: 'buyer+tag@example.com' },
  });
  assert.ok(notice.subject.includes('$9.90 USD'));
  assert.ok(notice.text.includes('<b>Premium</b> Report'));
  assert.ok(notice.text.includes('buyer+tag@example.com'));
  assert.ok(notice.text.includes('ord_1'));
  assert.ok(notice.text.includes('ch_1'));
  assert.ok(notice.html.includes('&lt;b&gt;Premium&lt;/b&gt; Report'));
  assert.ok(!notice.html.includes('<b>Premium</b>'));
});

test('notifyOwnerPayment skips silently when OWNER_NOTIFY_EMAIL is not set', async () => {
  const { fake, calls } = makeFetch();
  const env = { RESEND_API_KEY: 're_test_key' } as Env;
  const res = await withFetch(fake, () => notifyOwnerPayment(env, paymentEvent().object));
  assert.equal(res.ok, false);
  assert.equal(res.error, 'not_configured');
  assert.equal(calls.length, 0);
});

test('notifyOwnerPayment sends the notice through Resend', async () => {
  const { fake, calls } = makeFetch();
  const env = {
    RESEND_API_KEY: 're_test_key',
    MAIL_FROM: 'Elwyn <reports@elwyn.app>',
    OWNER_NOTIFY_EMAIL: 'owner@example.com',
  } as Env;
  const res = await withFetch(fake, () => notifyOwnerPayment(env, paymentEvent().object));
  assert.equal(res.ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.resend.com/emails');
  assert.equal(calls[0].auth, 'Bearer re_test_key');
  assert.equal(calls[0].body.from, 'Elwyn <reports@elwyn.app>');
  assert.deepEqual(calls[0].body.to, ['owner@example.com']);
  assert.ok(calls[0].body.subject?.includes('$9.90 USD'));
  assert.ok(calls[0].body.html?.includes('buyer@example.com'));
  assert.ok(calls[0].body.text?.includes('ord_pay_456'));
});

test('webhook checkout.completed also emails the owner (no buyer token → only owner mail)', async () => {
  const { fake, calls } = makeFetch();
  const env = {
    DB: {} as Env['DB'],
    RESEND_API_KEY: 're_test_key',
    CREEM_WEBHOOK_SECRET: WEBHOOK_SECRET,
    OWNER_NOTIFY_EMAIL: 'owner@example.com',
  } as Env;

  const res = await withFetch(fake, () => creemWebhook({ request: signedRequest(paymentEvent()), env, params: {} }));
  assert.equal(res.status, 200);
  const out = (await res.json()) as { received: boolean; owner_notify?: string; email?: string };
  assert.equal(out.received, true);
  assert.equal(out.owner_notify, 'sent');
  assert.equal(out.email, undefined);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].body.to, ['owner@example.com']);
  assert.ok(calls[0].body.html?.includes('Elwyn Premium Report'));
  assert.ok(calls[0].body.text?.includes('buyer@example.com'));
});

test('webhook still succeeds when the owner notification fails', async () => {
  const { fake, calls } = makeFetch(() => new Response(JSON.stringify({ message: 'boom' }), { status: 500 }));
  const env = {
    DB: {} as Env['DB'],
    RESEND_API_KEY: 're_test_key',
    CREEM_WEBHOOK_SECRET: WEBHOOK_SECRET,
    OWNER_NOTIFY_EMAIL: 'owner@example.com',
  } as Env;

  const res = await withFetch(fake, () => creemWebhook({ request: signedRequest(paymentEvent()), env, params: {} }));
  assert.equal(res.status, 200);
  const out = (await res.json()) as { received: boolean; owner_notify?: string };
  assert.equal(out.received, true);
  assert.ok(out.owner_notify?.startsWith('resend_500'));
  assert.equal(calls.length, 1);
});

test('webhook with bad signature sends no owner notification', async () => {
  const { fake, calls } = makeFetch();
  const env = {
    DB: {} as Env['DB'],
    RESEND_API_KEY: 're_test_key',
    CREEM_WEBHOOK_SECRET: WEBHOOK_SECRET,
    OWNER_NOTIFY_EMAIL: 'owner@example.com',
  } as Env;
  const raw = JSON.stringify(paymentEvent());
  const req = new Request('https://elwyn.app/api/webhook/creem', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'creem-signature': 'deadbeef' },
    body: raw,
  });
  const res = await withFetch(fake, () => creemWebhook({ request: req, env, params: {} }));
  assert.equal(res.status, 401);
  assert.equal(calls.length, 0);
});

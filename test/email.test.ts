import test from 'node:test';
import assert from 'node:assert/strict';
import { LOCALE_DEFS, type SiteLang } from '../src/i18n/config';
import { buildReportEmail, sendResendEmail, toBase64, fillTemplate, escapeHtml } from '../functions/_lib/mail';
import type { Env } from '../functions/_lib/http';

const LANGS = LOCALE_DEFS.map((l) => l.code) as SiteLang[];
const input = {
  testTitle: 'Career Fit Test',
  resultName: 'Data Analyst',
  headline: 'Your profile fits analyst roles',
  summary: 'You think in systems and like clear feedback.',
  reportUrl: 'https://elwyn.app/report/?token=abc123',
};

test('buildReportEmail produces localized subject/body with all placeholders filled for all 23 languages', () => {
  for (const lang of LANGS) {
    const mail = buildReportEmail(lang, input);
    assert.ok(mail.subject.length > 3, `${lang}: empty subject`);
    assert.ok(mail.html.includes('<!doctype html>'), `${lang}: html missing`);
    assert.ok(mail.html.includes(input.reportUrl.replace(/&/g, '&amp;')), `${lang}: link missing`);
    assert.ok(mail.html.includes('Elwyn'), `${lang}: brand missing`);
    const placeholders = /\{(test|result|n|total)\}/.test(mail.text + mail.html + mail.subject);
    assert.equal(placeholders, false, `${lang}: unfilled placeholder`);
    assert.ok(mail.text.includes(input.reportUrl), `${lang}: text link missing`);
  }
});

test('email mentions the test title and result in the local language', () => {
  const ja = buildReportEmail('ja', input);
  assert.ok(ja.html.includes('Career Fit Test'));
  assert.ok(ja.text.includes('Data Analyst'));
  assert.ok(/レポート/.test(ja.subject));
  const de = buildReportEmail('de', { ...input, resultName: 'Datenanalyst' });
  assert.ok(de.subject.includes('Elwyn'));
  assert.ok(de.html.includes('Datenanalyst'));
});

test('escapeHtml neutralizes script/markup in every interpolated field', () => {
  const evil = '<script>alert("x")</script>&\'';
  const mail = buildReportEmail('en', {
    testTitle: evil,
    resultName: evil,
    headline: evil,
    summary: evil,
    reportUrl: 'https://elwyn.app/report/?token=1&x="2"',
  });
  assert.equal(mail.html.includes('<script>'), false);
  assert.ok(mail.html.includes('&lt;script&gt;'));
  assert.equal(escapeHtml('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  // Text part must not contain the raw url with an unescaped attribute quote issue: it is plain text.
  assert.ok(mail.text.includes('<script>'));
});

test('fillTemplate leaves unknown placeholders intact', () => {
  assert.equal(fillTemplate('a {x} b {y}', { x: 1 }), 'a 1 b {y}');
});

test('toBase64 round-trips binary bytes including >32KB chunks', () => {
  const bytes = new Uint8Array(70_000);
  for (let i = 0; i < bytes.length; i++) bytes[i] = i % 256;
  const b64 = toBase64(bytes);
  const back = Buffer.from(b64, 'base64');
  assert.equal(back.length, bytes.length);
  assert.deepEqual(new Uint8Array(back).subarray(0, 10), bytes.subarray(0, 10));
  assert.equal(Buffer.from(toBase64(new Uint8Array([37, 80, 68, 70])), 'base64').toString(), '%PDF');
});

function envWith(extra: Partial<Env> = {}): Env {
  return { DB: {} as Env['DB'], ...extra };
}

function withFetch(fake: typeof fetch, fn: () => Promise<void>): Promise<void> {
  const orig = globalThis.fetch;
  globalThis.fetch = fake;
  return fn().finally(() => {
    globalThis.fetch = orig;
  });
}

test('sendResendEmail posts base64 attachment + bearer key and returns provider id', async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fake = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init || {} });
    return new Response(JSON.stringify({ id: 'email_123' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  await withFetch(fake, async () => {
    const res = await sendResendEmail(envWith({ RESEND_API_KEY: 're_test_key' }), {
      to: 'buyer@example.com',
      subject: 'Hi',
      html: '<b>hi</b>',
      text: 'hi',
      attachments: [{ filename: 'report.pdf', content: new Uint8Array([37, 80, 68, 70]) }],
    });
    assert.deepEqual(res, { ok: true, providerId: 'email_123' });
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.resend.com/emails');
  const headers = calls[0].init.headers as Record<string, string>;
  assert.equal(headers.authorization, 'Bearer re_test_key');
  const body = JSON.parse(String(calls[0].init.body));
  assert.deepEqual(body.to, ['buyer@example.com']);
  assert.equal(body.from, 'Elwyn <reports@elwyn.app>');
  assert.equal(body.attachments[0].filename, 'report.pdf');
  assert.equal(body.attachments[0].content, toBase64(new Uint8Array([37, 80, 68, 70])));
});

test('sendResendEmail returns not_configured without any network call when key is missing', async () => {
  let called = false;
  const fake = (async () => {
    called = true;
    return new Response('{}');
  }) as unknown as typeof fetch;
  await withFetch(fake, async () => {
    const res = await sendResendEmail(envWith({}), { to: 'a@b.c', subject: 's', html: 'h', text: 't' });
    assert.equal(res.ok, false);
    assert.equal(res.error, 'not_configured');
  });
  assert.equal(called, false);
});

test('sendResendEmail reports API errors and network failures without throwing', async () => {
  const fakeErr = (async () =>
    new Response(JSON.stringify({ message: 'invalid from address' }), { status: 422 })) as typeof fetch;
  await withFetch(fakeErr, async () => {
    const res = await sendResendEmail(envWith({ RESEND_API_KEY: 're_x', MAIL_FROM: 'bad' }), {
      to: 'a@b.c',
      subject: 's',
      html: 'h',
      text: 't',
    });
    assert.equal(res.ok, false);
    assert.match(res.error || '', /resend_422/);
    assert.match(res.error || '', /invalid from address/);
  });

  const fakeDown = (async () => {
    throw new Error('connection reset');
  }) as typeof fetch;
  await withFetch(fakeDown, async () => {
    const res = await sendResendEmail(envWith({ RESEND_API_KEY: 're_x' }), {
      to: 'a@b.c',
      subject: 's',
      html: 'h',
      text: 't',
    });
    assert.equal(res.ok, false);
    assert.match(res.error || '', /resend_network/);
  });
});

test('sendResendEmail respects MAIL_FROM and RESEND_API_URL overrides', async () => {
  let seenUrl = '';
  let seenBody: Record<string, unknown> = {};
  const fake = (async (url: string | URL | Request, init?: RequestInit) => {
    seenUrl = String(url);
    seenBody = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ id: 'x' }), { status: 200 });
  }) as typeof fetch;
  await withFetch(fake, async () => {
    const res = await sendResendEmail(
      envWith({
        RESEND_API_KEY: 'k',
        MAIL_FROM: 'Elwyn <hi@elwyn.app>',
        RESEND_API_URL: 'https://proxy.example.test/',
      }),
      {
        to: 'a@b.c',
        subject: 's',
        html: 'h',
        text: 't',
      }
    );
    assert.equal(res.ok, true);
  });
  assert.equal(seenUrl, 'https://proxy.example.test/emails');
  assert.equal(seenBody.from, 'Elwyn <hi@elwyn.app>');
});

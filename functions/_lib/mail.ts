import type { SiteLang } from '../../src/i18n/config.ts';
import { getMessages } from '../../src/i18n/messages/index.ts';
import type { Env } from './http.ts';

export function fillTemplate(tpl: string, vars: Record<string, string | number>): string {
  return tpl.replace(/\{(\w+)\}/g, (_, key: string) => (key in vars ? String(vars[key]) : `{${key}}`));
}

export function escapeHtml(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface ReportEmailInput {
  testTitle: string;
  /** The user's result / headline shown in the email body. */
  resultName: string;
  headline: string;
  summary: string;
  reportUrl: string;
  siteUrl?: string;
}

export interface BuiltEmail {
  subject: string;
  html: string;
  text: string;
}

/** Builds the localized "your report is ready" email (HTML + plain text). */
export function buildReportEmail(lang: SiteLang, input: ReportEmailInput): BuiltEmail {
  const m = getMessages(lang).email;
  const intro = fillTemplate(m.intro, { test: input.testTitle });
  const result = fillTemplate(m.result, { result: input.resultName });
  const url = input.reportUrl;
  const brand = 'Elwyn';
  const site = (input.siteUrl || 'https://elwyn.app').replace(/\/+$/, '');
  const year = new Date().getFullYear();

  const subject = m.subject;
  const text = [
    m.greeting,
    '',
    intro,
    '',
    result,
    '',
    `${input.headline}\n${input.summary}`,
    '',
    m.viewOnline,
    url,
    '',
    m.keepNote,
    '',
    m.signoff,
    '',
    m.footer,
  ].join('\n');

  const esc = escapeHtml;
  const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const html = `<!doctype html>
<html lang="${lang}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f5f7fb;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f7fb;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;border:1px solid #e6eaf2;font-family:${font};color:#111827;">
        <tr><td style="padding:28px 32px 8px 32px;">
          <div style="font-size:18px;font-weight:700;color:#2563eb;letter-spacing:-0.2px;">${brand}</div>
        </td></tr>
        <tr><td style="padding:12px 32px 0 32px;">
          <h1 style="margin:0 0 16px 0;font-size:22px;line-height:1.3;color:#111827;">${esc(subject)}</h1>
          <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;">${esc(m.greeting)}</p>
          <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">${esc(intro)}</p>
          <div style="margin:0 0 18px 0;padding:12px 16px;background:#eff6ff;border-left:3px solid #2563eb;border-radius:6px;font-size:15px;font-weight:600;color:#1e3a8a;">${esc(result)}</div>
          <h2 style="margin:0 0 8px 0;font-size:17px;line-height:1.35;color:#111827;">${esc(input.headline)}</h2>
          <p style="margin:0 0 22px 0;font-size:15px;line-height:1.65;color:#374151;">${esc(input.summary)}</p>
          <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px 0;"><tr><td style="background:#2563eb;border-radius:8px;">
            <a href="${esc(url)}" style="display:inline-block;padding:12px 22px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;">${esc(m.openReport)}</a>
          </td></tr></table>
          <p style="margin:0 0 6px 0;font-size:14px;line-height:1.6;color:#374151;">${esc(m.viewOnline)}</p>
          <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;word-break:break-all;"><a href="${esc(url)}" style="color:#2563eb;">${esc(url)}</a></p>
          <p style="margin:0 0 20px 0;font-size:13px;line-height:1.6;color:#6b7280;">${esc(m.keepNote)}</p>
          <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#111827;">${esc(m.signoff)}</p>
        </td></tr>
        <tr><td style="padding:16px 32px 24px 32px;border-top:1px solid #e6eaf2;">
          <p style="margin:0;font-size:12px;line-height:1.6;color:#9ca3af;">${esc(m.footer)} · © ${year} ${brand} · <a href="${esc(site)}" style="color:#9ca3af;">${esc(site.replace(/^https?:\/\//, ''))}</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  return { subject, html, text };
}

export interface EmailAttachment {
  filename: string;
  /** Raw bytes; encoded to base64 in the Resend payload. */
  content: Uint8Array;
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export interface SendEmailInput extends BuiltEmail {
  to: string;
  attachments?: EmailAttachment[];
}

export interface SendResult {
  ok: boolean;
  providerId?: string;
  error?: string;
}

/** Sends one email through Resend's REST API. Never throws; returns a structured result. */
export async function sendResendEmail(env: Env, input: SendEmailInput): Promise<SendResult> {
  const key = (env.RESEND_API_KEY || '').trim();
  if (!key) return { ok: false, error: 'not_configured' };
  const from = (env.MAIL_FROM || 'Elwyn <reports@elwyn.app>').trim();
  const base = (env.RESEND_API_URL || 'https://api.resend.com').trim().replace(/\/+$/, '');

  const payload: Record<string, unknown> = {
    from,
    to: [input.to],
    subject: input.subject,
    html: input.html,
    text: input.text,
  };
  if (input.attachments?.length) {
    payload.attachments = input.attachments.map((a) => ({ filename: a.filename, content: toBase64(a.content) }));
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    const res = await fetch(`${base}/emails`, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    let body: { id?: string; message?: string; error?: string } = {};
    try {
      body = (await res.json()) as typeof body;
    } catch {
      /* non-JSON error body */
    }
    if (!res.ok) {
      const msg = body.message || body.error || `http_${res.status}`;
      return { ok: false, error: `resend_${res.status}: ${String(msg).slice(0, 240)}` };
    }
    return { ok: true, providerId: body.id };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `resend_network: ${msg}`.slice(0, 260) };
  } finally {
    clearTimeout(timer);
  }
}

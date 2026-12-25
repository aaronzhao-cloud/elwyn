import type { Env } from './http';
import { escapeHtml, sendResendEmail, type SendResult } from './mail';

/** The parts of the Creem `checkout.completed` checkout object we read for the owner notice. */
export interface CreemCheckoutObject {
  id?: string;
  order?: {
    id?: string;
    amount?: number;
    amount_paid?: number;
    currency?: string;
    created_at?: string;
  };
  product?: { id?: string; name?: string; currency?: string };
  customer?: { id?: string; email?: string; name?: string };
  customer_email?: string;
  email?: string;
  metadata?: { token?: string };
}

export interface OwnerPaymentNotice {
  subject: string;
  html: string;
  text: string;
}

const CURRENCY_SIGN: Record<string, string> = { USD: '$', EUR: '€', GBP: '£', CNY: '¥' };

/** Formats a Creem amount (smallest currency unit, e.g. 990 → $9.90). */
export function formatMoney(amountCents: unknown, currency: unknown): string {
  const cur = String(currency || '').toUpperCase();
  if (typeof amountCents !== 'number' || !Number.isFinite(amountCents)) {
    return cur ? `${cur}（金额未知）` : '金额未知';
  }
  const value = (amountCents / 100).toFixed(2);
  const sign = CURRENCY_SIGN[cur];
  return sign ? `${sign}${value} ${cur}` : cur ? `${cur} ${value}` : value;
}

/** Builds the "you got a new payment" email sent to the site owner. */
export function buildOwnerPaymentNotice(obj: CreemCheckoutObject, now: Date = new Date()): OwnerPaymentNotice {
  const product = String(obj.product?.name || obj.product?.id || '未知产品').trim();
  const money = formatMoney(obj.order?.amount_paid ?? obj.order?.amount, obj.order?.currency || obj.product?.currency);
  const buyer = String(obj.customer?.email || obj.customer_email || obj.email || '未知').trim();
  const orderId = obj.order?.id || '-';
  const checkoutId = obj.id || '-';
  const time = obj.order?.created_at || now.toISOString();

  const rows: [string, string][] = [
    ['产品', product],
    ['实付', money],
    ['买家邮箱', buyer],
    ['订单号', orderId],
    ['Checkout', checkoutId],
    ['时间', time],
  ];

  const subject = `New payment ${money} · ${product} — Elwyn`;
  const text = [
    ...['有人付款了 🎉', ''],
    ...rows.map(([k, v]) => `${k}：${v}`),
    '',
    'Creem 后台：https://www.creem.io/dashboard/payments',
  ].join('\n');

  const esc = escapeHtml;
  const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const trs = rows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:8px 12px;font-size:14px;color:#6b7280;white-space:nowrap;border-bottom:1px solid #eef1f6;">${esc(k)}</td>` +
        `<td style="padding:8px 12px;font-size:14px;color:#111827;border-bottom:1px solid #eef1f6;word-break:break-all;">${esc(v)}</td></tr>`
    )
    .join('');
  const html = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f5f7fb;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f7fb;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;border:1px solid #e6eaf2;font-family:${font};">
        <tr><td style="padding:24px 28px 8px 28px;">
          <div style="font-size:16px;font-weight:700;color:#2563eb;">Elwyn · 收款通知</div>
          <h1 style="margin:10px 0 6px 0;font-size:22px;color:#111827;">有人付款了 🎉</h1>
          <p style="margin:0 0 16px 0;font-size:15px;color:#374151;">${esc(money)} · ${esc(product)}</p>
        </td></tr>
        <tr><td style="padding:0 28px 12px 28px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #eef1f6;">${trs}</table>
        </td></tr>
        <tr><td style="padding:4px 28px 24px 28px;">
          <a href="https://www.creem.io/dashboard/payments" style="font-size:14px;color:#2563eb;">在 Creem 后台查看</a>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  return { subject, html, text };
}

/**
 * Emails the site owner about a completed payment. Never throws.
 * Requires OWNER_NOTIFY_EMAIL + RESEND_API_KEY; silently skips when not configured.
 */
export async function notifyOwnerPayment(env: Env, obj: CreemCheckoutObject): Promise<SendResult> {
  const to = (env.OWNER_NOTIFY_EMAIL || '').trim();
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { ok: false, error: 'not_configured' };
  const notice = buildOwnerPaymentNotice(obj);
  return sendResendEmail(env, { to, subject: notice.subject, html: notice.html, text: notice.text });
}

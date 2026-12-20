import { json, type PageContext } from '../../_lib/http';
import { deliverReportEmail } from '../../_lib/deliver';
import { notifyOwnerPayment, type CreemCheckoutObject } from '../../_lib/notify';

async function verifyHmacHex(secret: string, body: string, provided: string): Promise<boolean> {
  if (!provided) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(body));
  const hex = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (hex.length !== provided.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ provided.charCodeAt(i);
  return diff === 0;
}

interface CreemEvent {
  eventType?: string;
  type?: string;
  object?: CreemCheckoutObject & {
    request_id?: string;
    order_id?: string;
  };
}

/**
 * POST /api/webhook/creem — Creem webhook.
 * Verifies the `creem-signature` HMAC-SHA256 header, then marks the session paid on `checkout.completed`.
 */
export async function onRequestPost({ request, env }: PageContext): Promise<Response> {
  const webhookSecret = (env.CREEM_WEBHOOK_SECRET || '').trim();
  if (!env.DB || !webhookSecret) return json({ error: 'not_configured' }, 500);

  const raw = await request.text();
  const signature = request.headers.get('creem-signature') || '';
  const valid = await verifyHmacHex(webhookSecret, raw, signature);
  if (!valid) return json({ error: 'invalid_signature' }, 401);

  let evt: CreemEvent;
  try {
    evt = JSON.parse(raw) as CreemEvent;
  } catch {
    return json({ error: 'bad_json' }, 400);
  }

  const type = evt.eventType || evt.type;
  let emailStatus: string | undefined;
  let ownerNotify: string | undefined;
  if (type === 'checkout.completed') {
    const obj = evt.object || {};
    const token = obj.metadata?.token || obj.request_id || '';
    if (token) {
      const email = obj.customer?.email || obj.customer_email || obj.email || null;
      const checkoutId = obj.id ?? null;
      const orderId = obj.order?.id ?? obj.order_id ?? null;
      await env.DB.prepare(
        `UPDATE quiz_sessions
            SET paid = 1,
                paid_at = ?,
                email = COALESCE(?, email),
                creem_checkout_id = COALESCE(?, creem_checkout_id),
                creem_order_id = COALESCE(?, creem_order_id)
          WHERE id = ?`
      )
        .bind(new Date().toISOString(), email, checkoutId, orderId, token)
        .run();

      // Unlock is already saved; generate the PDF + send the email now. Failures are
      // recorded in report_emails and must never fail the webhook (Creem would retry).
      try {
        const res = await deliverReportEmail(env, token);
        emailStatus = res.status;
      } catch {
        emailStatus = 'failed';
      }
    }

    // Tell the site owner about every completed payment. Never fail the webhook
    // because of this (Creem would retry and could duplicate buyer emails).
    try {
      const r = await notifyOwnerPayment(env, obj);
      ownerNotify = r.ok ? 'sent' : r.error || 'failed';
    } catch {
      ownerNotify = 'failed';
    }
  }

  return json({
    received: true,
    ...(emailStatus ? { email: emailStatus } : {}),
    ...(ownerNotify ? { owner_notify: ownerNotify } : {}),
  });
}

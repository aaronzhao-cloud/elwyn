import { json, type PageContext } from '../../_lib/http';
import { deliverReportEmail } from '../../_lib/deliver';
import { notifyOwnerPayment, type CreemCheckoutObject } from '../../_lib/notify';
import {
  addDaysIso,
  ensureCommerceTables,
  grantAllAccess,
  grantPack3,
  normalizeEmail,
  normalizePlan,
  recordPurchase,
  upsertCouplePack,
} from '../../_lib/commerce';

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

interface CreemRefundObject {
  status?: string;
  metadata?: { token?: string; plan?: string; offer?: string; test?: string; lang?: string };
  checkout?: { id?: string; metadata?: { token?: string; plan?: string } };
  order?: { id?: string; amount?: number; amount_paid?: number; currency?: string; created_at?: string };
  order_id?: string;
  transaction?: { order?: string | { id?: string } };
}

interface CreemEventObject extends Omit<CreemCheckoutObject, 'metadata'>, CreemRefundObject {
  request_id?: string;
  subscription?: string | { id?: string; status?: string; current_period_end?: string };
  subscription_id?: string;
  current_period_end?: string;
  status?: string;
  product?: { id?: string; name?: string; currency?: string };
}

interface CreemEvent {
  eventType?: string;
  type?: string;
  object?: CreemEventObject;
}

/**
 * POST /api/webhook/creem — Creem webhook.
 * Verifies the `creem-signature` HMAC-SHA256 header, then unlocks reports and grants
 * pack / subscription / couple entitlements for the five Elwyn plans.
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

  const type = evt.eventType || evt.type || '';
  const t = type.toLowerCase();

  // Refund or chargeback: take the paid access away again.
  if (type === 'refund.created' || type === 'dispute.created') {
    const obj = evt.object || {};
    if (type === 'refund.created' && obj.status && obj.status !== 'succeeded') {
      return json({ received: true, revoked: false, reason: 'refund_not_succeeded' });
    }
    const txOrder = typeof obj.transaction?.order === 'string' ? obj.transaction.order : obj.transaction?.order?.id;
    const orderId = obj.order?.id || obj.order_id || txOrder || null;
    const checkoutId = obj.checkout?.id || null;
    let token = obj.checkout?.metadata?.token || obj.metadata?.token || obj.request_id || '';
    if (!token && orderId) {
      const hit = await env.DB.prepare('SELECT id FROM quiz_sessions WHERE creem_order_id = ?')
        .bind(orderId)
        .first<{ id: string }>();
      token = hit?.id || '';
    }
    if (!token && checkoutId) {
      const hit = await env.DB.prepare('SELECT id FROM quiz_sessions WHERE creem_checkout_id = ?')
        .bind(checkoutId)
        .first<{ id: string }>();
      token = hit?.id || '';
    }
    if (!token) return json({ received: true, revoked: false, reason: 'session_not_found' });
    await env.DB.prepare('UPDATE quiz_sessions SET paid = 0 WHERE id = ?').bind(token).run();
    // Clear the email log so a genuine re-purchase sends the PDF again.
    try {
      await env.DB.prepare('DELETE FROM report_emails WHERE session_id = ?').bind(token).run();
    } catch {
      /* table may not exist yet */
    }
    try {
      await ensureCommerceTables(env);
      const purchase = await env.DB.prepare('SELECT plan FROM purchases WHERE token = ?').bind(token).first<{ plan: string }>();
      if (purchase?.plan === 'couple') {
        await env.DB.prepare("UPDATE couple_packs SET status = 'canceled' WHERE buyer_token = ?").bind(token).run();
      } else if (purchase?.plan === 'monthly' || purchase?.plan === 'yearly') {
        const sub = await env.DB.prepare('SELECT creem_subscription_id FROM purchases WHERE token = ?').bind(token).first<{ creem_subscription_id: string | null }>();
        if (sub?.creem_subscription_id) {
          await env.DB.prepare("UPDATE entitlements SET status = 'refunded', updated_at = ? WHERE creem_subscription_id = ?")
            .bind(new Date().toISOString(), sub.creem_subscription_id)
            .run();
        }
      }
    } catch {
      /* commerce tables may not exist on old deployments */
    }
    return json({ received: true, revoked: true });
  }

  // Subscription lifecycle events (renewal, cancel, portal updates).
  if (t.startsWith('subscription.')) {
    const obj = evt.object || {};
    const subField = obj.subscription;
    const subId =
      (typeof subField === 'string' ? subField : subField?.id) || obj.subscription_id || null;
    const email = normalizeEmail(obj.customer?.email || obj.customer_email || obj.email);
    const meta = obj.metadata || {};
    const plan = normalizePlan(meta.plan);
    await ensureCommerceTables(env);
    const now = new Date().toISOString();
    const canceled = t.includes('canceled') || t.includes('cancelled') || t.includes('expired') || t.includes('paused');
    const active = !canceled && !t.includes('scheduled_cancel') && (t.includes('paid') || t.includes('active') || t.includes('renewed') || t.includes('trialing'));
    if (subId && canceled) {
      await env.DB.prepare("UPDATE entitlements SET status = 'canceled', updated_at = ? WHERE creem_subscription_id = ?")
        .bind(now, subId)
        .run();
      return json({ received: true, subscription: 'canceled' });
    }
    if (subId && active) {
      const periodEnd =
        obj.current_period_end ||
        (typeof subField === 'object' ? subField?.current_period_end : undefined) ||
        addDaysIso(plan === 'yearly' ? 365 : 30);
      const upd = await env.DB.prepare(
        "UPDATE entitlements SET status = 'active', current_period_end = ?, updated_at = ? WHERE creem_subscription_id = ?"
      )
        .bind(periodEnd, now, subId)
        .run();
      if (!Number(upd.meta?.changes ?? 0) && email && (plan === 'monthly' || plan === 'yearly')) {
        await grantAllAccess(env, email, plan, subId, periodEnd, obj.customer?.id ?? null);
      }
      return json({ received: true, subscription: 'active', current_period_end: periodEnd });
    }
    return json({ received: true, subscription: 'ignored' });
  }

  let emailStatus: string | undefined;
  let ownerNotify: string | undefined;
  let plan: ReturnType<typeof normalizePlan> | undefined;
  if (type === 'checkout.completed') {
    const obj = evt.object || {};
    const meta = obj.metadata || {};
    const token = meta.token || obj.request_id || '';
    plan = normalizePlan(meta.plan);
    let firstPayment = true;
    let sessionTest = 'career-fit';
    if (token) {
      const prev = await env.DB.prepare('SELECT paid FROM quiz_sessions WHERE id = ?')
        .bind(token)
        .first<{ paid?: number }>();
      firstPayment = !prev?.paid;
      sessionTest = meta.test || 'career-fit';
      const email = normalizeEmail(obj.customer?.email || obj.customer_email || obj.email);
      const checkoutId = obj.id ?? null;
      const orderId = obj.order?.id ?? obj.order_id ?? null;
      const subField = obj.subscription;
      const subscriptionId =
        (typeof subField === 'string' ? subField : subField?.id) || obj.subscription_id || null;
      const amountCents = obj.order?.amount_paid ?? obj.order?.amount ?? null;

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

      if (plan === 'couple' || plan === 'pack3' || plan === 'monthly' || plan === 'yearly') {
        await ensureCommerceTables(env);
        if (plan === 'couple' && !meta.test) {
          const hit = await env.DB.prepare('SELECT test FROM quiz_sessions WHERE id = ?').bind(token).first<{ test?: string }>();
          sessionTest = hit?.test || sessionTest;
        }
        await recordPurchase(env, {
          token,
          plan: plan || 'single',
          email,
          checkoutId,
          orderId,
          subscriptionId,
          amountCents,
        });

        if (plan === 'couple') {
          await upsertCouplePack(env, token, email, sessionTest);
        } else if (plan === 'pack3') {
          // The report being unlocked right now is report 1 of 3; two credits remain.
          if (email && firstPayment) await grantPack3(env, email, 2);
        } else if (plan === 'monthly' || plan === 'yearly') {
          const periodEnd =
            obj.current_period_end ||
            (typeof subField === 'object' ? subField?.current_period_end : undefined) ||
            addDaysIso(plan === 'yearly' ? 365 : 30);
          if (email) {
            await grantAllAccess(env, email, plan, subscriptionId, periodEnd, obj.customer?.id ?? null);
          }
        }
      } else if (meta.offer === 'exit') {
        await ensureCommerceTables(env);
        await env.DB.prepare('UPDATE exit_offers SET used = 1 WHERE token = ?').bind(token).run();
      }

      // Unlock is already saved; generate the PDF + send the email now. Failures are
      // recorded in report_emails and must never fail the webhook (Creem would retry).
      try {
        const res = await deliverReportEmail(env, token);
        emailStatus = res.status;
      } catch {
        emailStatus = 'failed';
      }
    }

    // Tell the site owner about a new payment once (not again when Creem replays the
    // same event, which happens on retries). Never fail the webhook because of this.
    if (firstPayment) {
      try {
        const r = await notifyOwnerPayment(env, obj as CreemCheckoutObject);
        ownerNotify = r.ok ? 'sent' : r.error || 'failed';
      } catch {
        ownerNotify = 'failed';
      }
    } else {
      ownerNotify = 'skipped';
    }
  }

  return json({
    received: true,
    ...(plan ? { plan } : {}),
    ...(emailStatus ? { email: emailStatus } : {}),
    ...(ownerNotify ? { owner_notify: ownerNotify } : {}),
  });
}

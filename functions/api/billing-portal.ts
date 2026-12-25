import { json, type PageContext } from '../_lib/http';
import { ensureCommerceTables } from '../_lib/commerce';

interface SessionLite {
  id: string;
  paid: number;
}

interface EntitlementPortalRow {
  creem_customer_id: string | null;
  creem_subscription_id: string | null;
}

/**
 * POST /api/billing-portal — body: { token }.
 * Returns a short-lived Creem customer portal link so an All-Access subscriber can
 * update their card or cancel the subscription.
 */
export async function onRequestPost({ request, env }: PageContext): Promise<Response> {
  if (!env.DB) return json({ error: 'db_not_configured' }, 500);
  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  const token = typeof body?.token === 'string' ? body.token : '';
  if (!token) return json({ error: 'missing_token' }, 400);

  const session = await env.DB.prepare('SELECT id, paid FROM quiz_sessions WHERE id = ?')
    .bind(token)
    .first<SessionLite>();
  if (!session?.paid) return json({ error: 'not_paid' }, 403);

  await ensureCommerceTables(env);
  const row = await env.DB.prepare(
    `SELECT e.creem_customer_id, e.creem_subscription_id
       FROM purchases p
       JOIN entitlements e
         ON e.email = p.email AND e.kind = 'all_access'
      WHERE p.token = ? AND p.plan IN ('monthly', 'yearly')
      LIMIT 1`
  )
    .bind(token)
    .first<EntitlementPortalRow>();
  if (!row?.creem_customer_id) return json({ error: 'no_subscription' }, 404);

  const apiKey = (env.CREEM_API_KEY || '').trim();
  if (!apiKey) return json({ error: 'payments_not_configured' }, 503);
  const api = (env.CREEM_API_URL || 'https://api.creem.io').trim().replace(/\/+$/, '');

  const payload: Record<string, string> = { customer_id: row.creem_customer_id };
  if (row.creem_subscription_id) payload.subscription_id = row.creem_subscription_id;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(`${api}/v1/customers/billing`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'user-agent': 'Elwyn/1.0 (+https://elwyn.app)',
      },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const data = (await res.json().catch(() => null)) as { customer_portal_link?: string } | null;
    if (!res.ok || !data?.customer_portal_link) return json({ error: 'portal_unavailable' }, 502);
    return json({ url: data.customer_portal_link });
  } catch {
    return json({ error: 'portal_unreachable' }, 503);
  } finally {
    clearTimeout(timer);
  }
}

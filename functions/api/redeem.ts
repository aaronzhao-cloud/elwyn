import { json, type PageContext } from '../_lib/http';
import { ensureCommerceTables, normalizeEmail, recordPurchase } from '../_lib/commerce';

interface SessionLite {
  id: string;
  paid: number;
  email?: string | null;
}

interface EntitlementRow {
  email: string;
  kind: string;
  credits: number;
  plan: string | null;
  status: string;
  current_period_end: string | null;
}

/**
 * POST /api/redeem — body: { token, email }.
 * Unlocks an unpaid report using an active All-Access subscription or a 3 Report Pack credit.
 */
export async function onRequestPost({ request, env }: PageContext): Promise<Response> {
  if (!env.DB) return json({ error: 'db_not_configured' }, 500);
  const body = (await request.json().catch(() => null)) as { token?: unknown; email?: unknown } | null;
  const token = typeof body?.token === 'string' ? body.token : '';
  const email = normalizeEmail(body?.email);
  if (!token) return json({ error: 'missing_token' }, 400);
  if (!email) return json({ error: 'invalid_email' }, 400);

  const row = await env.DB.prepare('SELECT id, paid, email FROM quiz_sessions WHERE id = ?')
    .bind(token)
    .first<SessionLite>();
  if (!row) return json({ error: 'not_found' }, 404);
  if (row.paid) return json({ paid: true });

  await ensureCommerceTables(env);
  const now = new Date().toISOString();
  const all = await env.DB.prepare(
    `SELECT email, kind, credits, plan, status, current_period_end FROM entitlements
      WHERE email = ? AND kind = 'all_access' AND status = 'active'`
  )
    .bind(email)
    .first<EntitlementRow>();
  if (all && (!all.current_period_end || new Date(all.current_period_end).getTime() > Date.now())) {
    await env.DB.prepare('UPDATE quiz_sessions SET paid = 1, paid_at = ?, email = COALESCE(email, ?) WHERE id = ?')
      .bind(now, email, token)
      .run();
    await recordPurchase(env, { token, plan: 'all_access', email });
    return json({ paid: true, plan: 'all_access', allAccess: { plan: all.plan, currentPeriodEnd: all.current_period_end } });
  }

  const pack = await env.DB.prepare(
    `SELECT email, kind, credits, plan, status, current_period_end FROM entitlements
      WHERE email = ? AND kind = 'pack3' AND status = 'active' AND credits > 0`
  )
    .bind(email)
    .first<EntitlementRow>();
  if (!pack) return json({ error: 'no_access' }, 404);

  const dec = await env.DB.prepare(
    `UPDATE entitlements SET credits = credits - 1, updated_at = ?
      WHERE email = ? AND kind = 'pack3' AND credits > 0`
  )
    .bind(now, email)
    .run();
  if (!Number(dec.meta?.changes ?? 0)) return json({ error: 'no_access' }, 404);

  await env.DB.prepare('UPDATE quiz_sessions SET paid = 1, paid_at = ?, email = COALESCE(email, ?) WHERE id = ?')
    .bind(now, email, token)
    .run();
  await recordPurchase(env, { token, plan: 'pack3', email });
  return json({ paid: true, plan: 'pack3', creditsLeft: Math.max(0, Number(pack.credits) - 1) });
}

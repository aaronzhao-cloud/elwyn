import { json, type PageContext } from '../../_lib/http';
import { ensureCommerceTables, getCouplePack } from '../../_lib/commerce';

/** GET /api/couple/status?token=<buyer token> — polled by the buyer's report page. */
export async function onRequestGet({ request, env }: PageContext): Promise<Response> {
  if (!env.DB) return json({ error: 'db_not_configured' }, 500);
  const token = new URL(request.url).searchParams.get('token') || '';
  if (!token) return json({ error: 'missing_token' }, 400);
  await ensureCommerceTables(env);
  const pack = await getCouplePack(env, token);
  if (!pack) return json({ error: 'couple_not_found' }, 404);
  return json({
    status: pack.status,
    partnerEmail: pack.partner_email,
    inviteToken: pack.invite_token,
    partnerToken: pack.status === 'completed' ? pack.partner_token : null,
    completedAt: pack.completed_at,
  });
}

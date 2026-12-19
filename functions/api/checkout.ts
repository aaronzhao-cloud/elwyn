import { json, type PageContext } from '../_lib/http';

interface SessionLite {
  id: string;
  paid: number;
}

/**
 * POST /api/checkout — body: { token }.
 * Creates a Creem one-time checkout for the full report and returns { checkout_url }.
 */
export async function onRequestPost({ request, env }: PageContext): Promise<Response> {
  if (!env.DB) return json({ error: 'db_not_configured' }, 500);

  let body: { token?: unknown } | null = null;
  try {
    body = (await request.json()) as { token?: unknown };
  } catch {
    return json({ error: 'bad_json' }, 400);
  }
  const token = typeof body?.token === 'string' ? body.token : '';
  if (!token) return json({ error: 'missing_token' }, 400);

  const row = await env.DB.prepare('SELECT id, paid FROM quiz_sessions WHERE id = ?').bind(token).first<SessionLite>();
  if (!row) return json({ error: 'not_found' }, 404);
  if (row.paid) return json({ paid: true });

  if (!env.CREEM_API_KEY || !env.CREEM_PRODUCT_ID) {
    return json({ error: 'payments_not_configured' }, 503);
  }

  const api = (env.CREEM_API_URL || 'https://api.creem.io').replace(/\/+$/, '');
  const site = (env.SITE_URL || 'https://elwyn.app').replace(/\/+$/, '');

  let res: Response;
  try {
    res = await fetch(`${api}/v1/checkouts`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': env.CREEM_API_KEY,
      },
      body: JSON.stringify({
        product_id: env.CREEM_PRODUCT_ID,
        request_id: token,
        success_url: `${site}/report/?token=${encodeURIComponent(token)}&paid=1`,
        metadata: { token },
      }),
    });
  } catch {
    return json({ error: 'checkout_unreachable' }, 502);
  }

  if (!res.ok) return json({ error: 'checkout_failed', status: res.status }, 502);

  let data: { checkout_url?: string } | null = null;
  try {
    data = (await res.json()) as { checkout_url?: string };
  } catch {
    data = null;
  }
  if (!data?.checkout_url) return json({ error: 'checkout_failed' }, 502);

  return json({ checkout_url: data.checkout_url });
}
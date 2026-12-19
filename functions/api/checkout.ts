import { json, type PageContext } from '../_lib/http';
import { productIdFor } from '../_lib/products';
import { getTest } from '../../src/data/tests/index';

interface SessionLite {
  id: string;
  paid: number;
  test?: string | null;
}

/**
 * POST /api/checkout — body: { token }.
 * Creates a Creem one-time checkout for the full report of the session's test and returns { checkout_url }.
 */
export async function onRequestPost({ request, env }: PageContext): Promise<Response> {
  if (!env.DB) return json({ error: 'db_not_configured' }, 500);

  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  if (!body) return json({ error: 'bad_json' }, 400);
  const token = typeof body.token === 'string' ? body.token : '';
  if (!token) return json({ error: 'missing_token' }, 400);

  const row = await env.DB.prepare('SELECT id, paid, test FROM quiz_sessions WHERE id = ?')
    .bind(token)
    .first<SessionLite>();
  if (!row) return json({ error: 'not_found' }, 404);
  if (row.paid) return json({ paid: true });

  const slug = row.test || 'career-fit';
  if (!getTest(slug)) return json({ error: 'not_found' }, 404);
  const productId = productIdFor(env, slug);

  if (!env.CREEM_API_KEY || !productId) {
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
        product_id: productId,
        request_id: token,
        success_url: `${site}/report/?token=${encodeURIComponent(token)}&paid=1`,
        metadata: { token, test: slug },
      }),
    });
  } catch {
    return json({ error: 'checkout_unreachable' }, 502);
  }

  if (!res.ok) return json({ error: 'checkout_failed', status: res.status }, 502);

  const data = (await res.json().catch(() => null)) as { checkout_url?: string } | null;
  if (!data?.checkout_url) return json({ error: 'checkout_failed' }, 502);

  return json({ checkout_url: data.checkout_url });
}

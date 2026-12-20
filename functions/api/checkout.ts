import { json, type PageContext } from '../_lib/http';
import { checkoutProductFor } from '../_lib/products';
import { getTest } from '../../src/data/tests/index';

interface SessionLite {
  id: string;
  paid: number;
  test?: string | null;
  lang?: string | null;
}

/**
 * POST /api/checkout — body: { token }.
 * Creates a Creem one-time checkout for the full report of the session's test and returns { checkout_url }.
 * The test's own price is sent as `custom_price` when the shared CREEM_PRODUCT_ID product is used.
 */
export async function onRequestPost(ctx: PageContext): Promise<Response> {
  try {
    return await handleCheckout(ctx);
  } catch (err) {
    const detail = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    return json({ error: 'checkout_exception', detail }, 500);
  }
}

async function handleCheckout({ request, env }: PageContext): Promise<Response> {
  if (!env.DB) return json({ error: 'db_not_configured' }, 500);

  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  if (!body) return json({ error: 'bad_json' }, 400);
  const token = typeof body.token === 'string' ? body.token : '';
  if (!token) return json({ error: 'missing_token' }, 400);

  const row = await env.DB.prepare('SELECT id, paid, test, lang FROM quiz_sessions WHERE id = ?')
    .bind(token)
    .first<SessionLite>();
  if (!row) return json({ error: 'not_found' }, 404);
  if (row.paid) return json({ paid: true });

  const slug = row.test || 'career-fit';
  const test = getTest(slug);
  if (!test) return json({ error: 'not_found' }, 404);
  const product = checkoutProductFor(env, slug, test.priceUsd);
  const apiKey = (env.CREEM_API_KEY || '').trim();

  if (!apiKey || !product) {
    return json({ error: 'payments_not_configured' }, 503);
  }

  const api = (env.CREEM_API_URL || 'https://api.creem.io').trim().replace(/\/+$/, '');
  const site = (env.SITE_URL || 'https://elwyn.app').trim().replace(/\/+$/, '');
  const lang = row.lang || 'en';
  const reportPath = lang && lang !== 'en' ? `/${encodeURIComponent(lang)}/report/` : '/report/';

  const payload: Record<string, unknown> = {
    product_id: product.productId,
    request_id: token,
    success_url: `${site}${reportPath}?token=${encodeURIComponent(token)}&paid=1`,
    metadata: { token, test: slug, lang },
  };
  if (product.customPrice !== undefined) payload.custom_price = product.customPrice;

  let res: Response;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    res = await fetch(`${api}/v1/checkouts`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'user-agent': 'Elwyn/1.0 (+https://elwyn.app)',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err) {
    const detail = err instanceof Error ? `${err.name}: ${err.message}` : 'unknown';
    return json({ error: 'checkout_unreachable', detail }, 503);
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    const error =
      res.status === 401 || res.status === 403
        ? 'creem_auth_failed'
        : res.status === 404
          ? 'creem_product_not_found'
          : 'checkout_failed';
    return json({ error, status: res.status }, 503);
  }

  const data = (await res.json().catch(() => null)) as { checkout_url?: string } | null;
  if (!data?.checkout_url) return json({ error: 'checkout_failed' }, 503);

  return json({ checkout_url: data.checkout_url });
}

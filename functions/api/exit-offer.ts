import { json, type PageContext } from '../_lib/http';
import { ensureCommerceTables, getExitOffer } from '../_lib/commerce';
import { EXIT_OFFER_MINUTES, EXIT_OFFER_USD } from '../../src/data/products';

interface SessionLite {
  id: string;
  paid: number;
}

/**
 * POST /api/exit-offer — body: { token }.
 * Creates (once) a 15-minute $4.90 offer for an unpaid report.
 * Returns { priceUsd, expiresAt } or 409 when the offer was already used/expired.
 */
export async function onRequestPost({ request, env }: PageContext): Promise<Response> {
  if (!env.DB) return json({ error: 'db_not_configured' }, 500);
  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  const token = typeof body?.token === 'string' ? body.token : '';
  if (!token) return json({ error: 'missing_token' }, 400);

  const row = await env.DB.prepare('SELECT id, paid FROM quiz_sessions WHERE id = ?').bind(token).first<SessionLite>();
  if (!row) return json({ error: 'not_found' }, 404);
  if (row.paid) return json({ error: 'already_paid' }, 409);

  await ensureCommerceTables(env);
  let offer = await getExitOffer(env, token);
  if (!offer) {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + EXIT_OFFER_MINUTES * 60_000).toISOString();
    const priceCents = Math.round(EXIT_OFFER_USD * 100);
    await env.DB.prepare(
      `INSERT OR IGNORE INTO exit_offers (token, price_cents, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?)`
    )
      .bind(token, priceCents, expiresAt, now.toISOString())
      .run();
    offer = await getExitOffer(env, token);
  }

  if (!offer || offer.used || new Date(offer.expires_at).getTime() <= Date.now()) {
    return json({ error: 'offer_expired' }, 409);
  }

  return json({
    priceUsd: offer.price_cents / 100,
    priceLabel: `$${(offer.price_cents / 100).toFixed(2)}`,
    expiresAt: offer.expires_at,
  });
}

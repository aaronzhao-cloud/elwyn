import type { Env } from './http';
import type { PlanKey } from './commerce';

function parseMap(raw?: string): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) out[k] = v.trim();
    }
    return out;
  } catch {
    return {};
  }
}

export interface CheckoutProduct {
  productId: string;
  /** Price in cents sent as Creem custom_price, or undefined to use the product's own price. */
  customPrice?: number;
}

/**
 * Creem product for a test slug.
 *
 * Default (zero config): every test reuses the single CREEM_PRODUCT_ID product, and the
 * test's own price (priceUsd) is passed as Creem `custom_price` (cents) at checkout.
 * Creem supports custom_price on one-time payment products, so no product per price is needed.
 *
 * Optional override: CREEM_PRODUCT_IDS (JSON map slug → product id). A slug listed there
 * uses its dedicated product and that product's own price (no custom_price).
 */
export function checkoutProductFor(env: Env, slug: string, priceUsd: number): CheckoutProduct | null {
  const map = parseMap(env.CREEM_PRODUCT_IDS);
  if (map[slug]) return { productId: map[slug] };
  const fallback = env.CREEM_PRODUCT_ID?.trim();
  if (!fallback) return null;
  const cents = Math.round(priceUsd * 100);
  return { productId: fallback, customPrice: Number.isFinite(cents) && cents >= 100 ? cents : undefined };
}

/** Product id for a test slug (empty string when nothing is configured). */
export function productIdFor(env: Env, slug: string, priceUsd = 0): string {
  return checkoutProductFor(env, slug, priceUsd)?.productId ?? '';
}

/**
 * Product for one of the five Elwyn plans.
 * Single Report keeps the shared CREEM_PRODUCT_ID + custom_price mechanism (including the
 * one-time $4.90 exit offer); the other four plans use dedicated Creem products configured
 * by the CREEM_PRODUCT_ID_* environment variables.
 */
export function checkoutPlanFor(
  env: Env,
  plan: PlanKey,
  slug: string,
  priceUsd: number,
  exitOfferCents?: number
): CheckoutProduct | null {
  if (plan === 'single') {
    if (exitOfferCents !== undefined) {
      const fallback = env.CREEM_PRODUCT_ID?.trim();
      if (!fallback) return null;
      return { productId: fallback, customPrice: exitOfferCents };
    }
    return checkoutProductFor(env, slug, priceUsd);
  }

  const ids: Record<Exclude<PlanKey, 'single'>, string | undefined> = {
    pack3: env.CREEM_PRODUCT_ID_PACK3,
    monthly: env.CREEM_PRODUCT_ID_MONTHLY,
    yearly: env.CREEM_PRODUCT_ID_YEARLY,
    couple: env.CREEM_PRODUCT_ID_COUPLE,
  };
  const productId = ids[plan]?.trim();
  if (!productId) return null;
  return { productId };
}

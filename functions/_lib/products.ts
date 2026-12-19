import type { Env } from './http';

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

/**
 * Creem product id for a test slug.
 * Reads CREEM_PRODUCT_IDS, e.g. {"career-fit":"prod_xxx","type-16":"prod_yyy"}.
 * career-fit falls back to the legacy single CREEM_PRODUCT_ID variable.
 */
export function productIdFor(env: Env, slug: string): string {
  const map = parseMap(env.CREEM_PRODUCT_IDS);
  if (map[slug]) return map[slug];
  if (slug === 'career-fit' && env.CREEM_PRODUCT_ID) return env.CREEM_PRODUCT_ID.trim();
  return '';
}

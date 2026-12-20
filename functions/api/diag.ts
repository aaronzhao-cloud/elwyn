import type { PageContext } from '../_lib/http';

/**
 * Temporary diagnostics endpoint (GET only, gated by a random key).
 * Reports presence/length/checksum of Creem env values and can probe connectivity to the Creem API.
 * Remove after the checkout issue is resolved.
 */
export async function onRequestGet(ctx: PageContext): Promise<Response> {
  const url = new URL(ctx.request.url);
  if (url.searchParams.get('k') !== 'elwyn-diag-k7q2x9') {
    return new Response('Not found', { status: 404 });
  }
  const out: Record<string, unknown> = {};
  try {
    const { env } = ctx;
    const rawKey = env.CREEM_API_KEY ?? '';
    const key = rawKey.trim();
    const rawPid = env.CREEM_PRODUCT_ID ?? '';
    const shaBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
    const shaHex = Array.from(new Uint8Array(shaBuf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    out.env = {
      hasKey: !!env.CREEM_API_KEY,
      keyLen: key.length,
      keyRawLen: rawKey.length,
      keySha16: shaHex.slice(0, 16),
      keyHead: key.slice(0, 6),
      keyTail: key.slice(-4),
      keyHasInnerSpace: /\s/.test(key),
      pid: rawPid.trim(),
      pidRawLen: rawPid.length,
      apiUrl: env.CREEM_API_URL ?? null,
      siteUrl: env.SITE_URL ?? null,
      productIdsSet: !!env.CREEM_PRODUCT_IDS,
      webhookSecretLen: (env.CREEM_WEBHOOK_SECRET ?? '').trim().length,
    };

    const step = url.searchParams.get('step');
    if (step === 'echo502') {
      return new Response(JSON.stringify({ hello: 'echo502' }), {
        status: 502,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
      });
    }
    if (step === 'creem') {
      const api = (env.CREEM_API_URL || 'https://api.creem.io').trim().replace(/\/+$/, '');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const res = await fetch(`${api}/v1/checkouts`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-api-key': key, 'user-agent': 'Elwyn/1.0 (+https://elwyn.app)' },
          body: JSON.stringify({
            product_id: rawPid.trim(),
            request_id: `diag-${Date.now()}`,
            success_url: 'https://elwyn.app/report/',
            metadata: { diag: '1' },
            custom_price: 990,
          }),
          signal: controller.signal,
        });
        const text = await res.text();
        out.creem = { ok: res.ok, status: res.status, body: text.slice(0, 400) };
      } catch (err) {
        out.creem = { error: err instanceof Error ? `${err.name}: ${err.message}` : String(err) };
      } finally {
        clearTimeout(timer);
      }
    }
    if (step === 'fetch') {
      const api = (env.CREEM_API_URL || 'https://api.creem.io').trim().replace(/\/+$/, '');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const res = await fetch(`${api}/v1/products/search?page_number=1&page_size=5`, {
          headers: { 'x-api-key': key, accept: 'application/json', 'user-agent': 'Elwyn/1.0 (+https://elwyn.app)' },
          signal: controller.signal,
        });
        const text = await res.text();
        out.fetch = { ok: res.ok, status: res.status, body: text.slice(0, 300) };
      } catch (err) {
        out.fetch = { error: err instanceof Error ? `${err.name}: ${err.message}` : String(err) };
      } finally {
        clearTimeout(timer);
      }
    }
  } catch (err) {
    out.exception = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  }
  return new Response(JSON.stringify(out), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}
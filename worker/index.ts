import { json, type Env } from './_lib/http';
import { onRequestPost as quizPost } from './api/quiz';
import { onRequestGet as reportGet } from './api/report/[token]';
import { onRequestPost as checkoutPost } from './api/checkout';
import { onRequestPost as creemWebhook } from './api/webhook/creem';

interface AssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

interface WorkerEnv extends Env {
  ASSETS: AssetsFetcher;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const base = { request, env, params: {} as Record<string, string | string[]> };

    try {
      if (path === '/api/quiz' && request.method === 'POST') return await quizPost(base);
      if (path === '/api/checkout' && request.method === 'POST') return await checkoutPost(base);
      if (path === '/api/webhook/creem' && request.method === 'POST') return await creemWebhook(base);

      const reportMatch = path.match(/^\/api\/report\/([^/]+)$/);
      if (reportMatch && request.method === 'GET') {
        return await reportGet({ ...base, params: { token: decodeURIComponent(reportMatch[1]) } });
      }

      if (path.startsWith('/api/')) return json({ error: 'not_found' }, 404);

      return await env.ASSETS.fetch(request);
    } catch {
      return json({ error: 'server_error' }, 500);
    }
  },
};
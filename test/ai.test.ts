import test from 'node:test';
import assert from 'node:assert/strict';
import { generateReport, generateGenericReport, buildFallbackReport, normalizeReportBlock } from '../functions/_lib/report';
import { GENERIC_REPORT_VERSION, buildGenericReport, type GenericScores } from '../functions/_lib/engine';
import { getTest } from '../src/data/tests';
import { rankRoles, type Scores } from '../functions/_lib/scoring';
import type { Env } from '../functions/_lib/http';

const SCORES: Scores = {
  bigfive: { O: 72, C: 58, E: 42, A: 68, N: 38 },
  riasec: { R: 28, I: 66, A: 72, S: 46, E: 40, C: 36 },
  answered: { bigfive: 20, career: 6, interest: 30 },
};
const RANKED = rankRoles(SCORES);
const FALLBACK = buildFallbackReport(SCORES, RANKED, 'en');

function aiJson(headline: string): string {
  return JSON.stringify({
    headline,
    summary: `AI summary for ${headline}`,
    roles: FALLBACK.roles.map((r) => ({
      title: r.title,
      fit: r.fit,
      why: 'AI why',
      strengths: ['AI s1', 'AI s2', 'AI s3'],
      gaps: ['AI g1', 'AI g2'],
      plan: [
        { month: 1, focus: 'AI p1' },
        { month: 2, focus: 'AI p2' },
        { month: 3, focus: 'AI p3' },
      ],
    })),
    blocks: [
      { title: 'Your AI Edge', paragraphs: ['AI edge paragraph'], bullets: ['Hand research to AI'] },
      { title: 'Your Personal AI Prompt Pack', bullets: ['Act as my interview coach', 'Act as my weekly planner'] },
      { title: 'Your 30-Day Kickstart Plan', bullets: ['Week 1: audit projects', 'Week 2: rebuild one project'] },
    ],
  });
}

function chatOk(content: string): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

function withFetch<T>(fake: typeof fetch, fn: () => Promise<T>): Promise<T> {
  const orig = globalThis.fetch;
  globalThis.fetch = fake;
  return fn().finally(() => {
    globalThis.fetch = orig;
  });
}

test('AI: not configured → rules-v1 and no network call', async () => {
  let called = 0;
  const fake = (async () => {
    called++;
    return chatOk('{}');
  }) as unknown as typeof fetch;
  const out = await withFetch(fake, () => generateReport({} as Env, SCORES, RANKED, 'en'));
  assert.equal(out.model, 'rules-v1');
  assert.equal(out.report.headline, FALLBACK.headline);
  assert.equal(called, 0);
});

test('AI: Aliyun-compatible endpoint → uses model output, disables thinking automatically', async () => {
  const seen: { url: string; auth: string; body: Record<string, unknown> }[] = [];
  const fake = (async (url: string | URL | Request, init?: RequestInit) => {
    seen.push({
      url: String(url),
      auth: String((init?.headers as Record<string, string>)?.authorization || ''),
      body: JSON.parse(String(init?.body)),
    });
    return chatOk(aiJson('AI headline 阿里'));
  }) as typeof fetch;
  const env = {
    AI_BASE_URL: 'https://ws-test.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/',
    AI_API_KEY: 'sk-test',
    AI_MODEL: 'qwen3.6-flash',
  } as Env;

  const out = await withFetch(fake, () => generateReport(env, SCORES, RANKED, 'en'));
  assert.equal(out.model, 'qwen3.6-flash');
  assert.equal(out.report.headline, 'AI headline 阿里');
  assert.equal(out.report.roles[0].why, 'AI why');
  assert.equal(out.report.blocks?.length, 3);
  assert.equal(out.report.blocks?.[1].bullets?.[0], 'Act as my interview coach');
  assert.ok(String(seen[0].body.messages && JSON.stringify(seen[0].body.messages)).includes('personal AI prompt pack'));
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, 'https://ws-test.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions');
  assert.equal(seen[0].auth, 'Bearer sk-test');
  assert.equal(seen[0].body.model, 'qwen3.6-flash');
  assert.equal(seen[0].body.enable_thinking, false);
  assert.ok(Array.isArray(seen[0].body.messages));
});

test('AI: Ark/Volces endpoint disables thinking with Ark-specific field; extra body can override', async () => {
  const bodies: Record<string, unknown>[] = [];
  const fake = (async (_url: string | URL | Request, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)));
    return chatOk(aiJson('AI headline 豆包'));
  }) as typeof fetch;
  const env = {
    AI_BASE_URL: 'https://ark.cn-beijing.volces.com/api/v3',
    AI_API_KEY: 'ark-test',
    AI_MODEL: 'doubao-seed-2-1-lite-260915',
    AI_EXTRA_BODY: '{"thinking":{"type":"enabled"},"max_tokens":1200}',
  } as Env;

  const out = await withFetch(fake, () => generateReport(env, SCORES, RANKED, 'en'));
  assert.equal(out.model, 'doubao-seed-2-1-lite-260915');
  assert.deepEqual(bodies[0].max_tokens, 1200);
  assert.deepEqual(bodies[0].thinking, { type: 'enabled' });

  const env2 = { ...env, AI_EXTRA_BODY: 'not json' } as Env;
  await withFetch(fake, () => generateReport(env2, SCORES, RANKED, 'en'));
  assert.deepEqual(bodies[1].thinking, { type: 'disabled' });
});

test('AI: primary fails (500) → fallback provider answers; both fail → rules-v1', async () => {
  const urls: string[] = [];
  const fake = (async (url: string | URL | Request) => {
    const u = String(url);
    urls.push(u);
    if (u.includes('primary')) return new Response('boom', { status: 500 });
    if (u.includes('secondary')) return chatOk(aiJson('AI from fallback'));
    return new Response('down', { status: 503 });
  }) as typeof fetch;
  const env = {
    AI_BASE_URL: 'https://primary.example.com/v1',
    AI_API_KEY: 'k1',
    AI_MODEL: 'model-1',
    AI_FALLBACK_BASE_URL: 'https://secondary.example.com/v1',
    AI_FALLBACK_API_KEY: 'k2',
    AI_FALLBACK_MODEL: 'model-2',
  } as Env;

  const out = await withFetch(fake, () => generateReport(env, SCORES, RANKED, 'en'));
  assert.equal(out.model, 'model-2');
  assert.equal(out.report.headline, 'AI from fallback');
  assert.equal(urls.length, 2);
  assert.ok(urls[0].includes('primary'));
  assert.ok(urls[1].includes('secondary'));

  // Fallback also fails → deterministic report, never throws.
  const envBad = { ...env, AI_FALLBACK_BASE_URL: 'https://broken.example.com/v1' } as Env;
  const out2 = await withFetch(fake, () => generateReport(envBad, SCORES, RANKED, 'en'));
  assert.equal(out2.model, 'rules-v1');
  assert.equal(out2.report.headline, FALLBACK.headline);
});

test('AI: invalid JSON content → rules-v1 fallback', async () => {
  const fake = (async () => chatOk('Sorry, I cannot write JSON today.')) as typeof fetch;
  const env = { AI_BASE_URL: 'https://x.example.com/v1', AI_API_KEY: 'k', AI_MODEL: 'm' } as Env;
  const out = await withFetch(fake, () => generateReport(env, SCORES, RANKED, 'en'));
  assert.equal(out.model, 'rules-v1');
  assert.equal(out.report.headline, FALLBACK.headline);
});

test('AI: slow provider is aborted after AI_TIMEOUT_MS and falls back', async () => {
  const fake = (async (_url: string | URL | Request, init?: RequestInit) => {
    return new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      if (!signal) return;
      if (signal.aborted) return reject(new Error('aborted'));
      signal.addEventListener('abort', () => reject(new Error('aborted')));
    });
  }) as typeof fetch;
  const env = {
    AI_BASE_URL: 'https://slow.example.com/v1',
    AI_API_KEY: 'k',
    AI_MODEL: 'slow-model',
    AI_TIMEOUT_MS: '1000',
  } as Env;
  const t0 = Date.now();
  const out = await withFetch(fake, () => generateReport(env, SCORES, RANKED, 'en'));
  const elapsed = Date.now() - t0;
  assert.equal(out.model, 'rules-v1');
  assert.ok(elapsed >= 900 && elapsed < 5000, `elapsed ${elapsed}ms`);
});


test('AI: generic report asks for AI-value blocks and keeps up to 10 normalized blocks', async () => {
  const test = getTest('money-personality') ?? getTest('type-16');
  assert.ok(test);
  const scores: GenericScores = { dims: { security: 70, growth: 40, freedom: 55, status: 30 }, answered: 20 };
  const fallback = buildGenericReport(test, scores, 'en');
  const blocks = Array.from({ length: 10 }, (_, i) => ({
    title: i === 5 ? 'Your AI Edge' : i === 6 ? 'Your Personal AI Prompt Pack' : `Block ${i + 1}`,
    paragraphs: [`Paragraph ${i + 1}`],
    bullets: [`Bullet ${i + 1}`],
  }));
  let prompt = '';
  const fake = (async (_url: string | URL | Request, init?: RequestInit) => {
    prompt = JSON.stringify(JSON.parse(String(init?.body)).messages);
    return chatOk(JSON.stringify({ headline: 'AI headline', summary: 'AI summary', blocks }));
  }) as typeof fetch;
  const env = { AI_BASE_URL: 'https://x.example.com/v1', AI_API_KEY: 'k', AI_MODEL: 'm' } as Env;
  const out = await withFetch(fake, () => generateGenericReport(env, test, scores, 'en'));
  assert.equal(out.model, 'm');
  assert.equal(out.report.version, GENERIC_REPORT_VERSION);
  assert.equal(out.report.blocks.length, 10);
  assert.ok(out.report.blocks.some((b) => b.title === 'Your Personal AI Prompt Pack'));
  assert.equal(out.report.disclaimer, fallback.disclaimer);
  assert.match(prompt, /AI edge/);
  assert.match(prompt, /personal AI prompt pack/);
  assert.match(prompt, /30-day action plan/);
  assert.match(prompt, /flexible content card/);
  assert.match(prompt, /kind/);
});

test('AI: major-fit gets a major-specific prompt (not the generic self-reflection one)', async () => {
  const test = getTest('major-fit');
  assert.ok(test);
  const scores: GenericScores = { dims: { tech: 80 }, answered: 32 };
  const blocks = [{ kind: 'text', title: 'What this field means for you', paragraphs: ['x'] }];
  let prompt = '';
  const fake = (async (_url: string | URL | Request, init?: RequestInit) => {
    prompt = JSON.stringify(JSON.parse(String(init?.body)).messages);
    return chatOk(JSON.stringify({ headline: 'h', summary: 's', blocks }));
  }) as typeof fetch;
  const env = { AI_BASE_URL: 'https://x.example.com/v1', AI_API_KEY: 'k', AI_MODEL: 'm' } as Env;
  await withFetch(fake, () => generateGenericReport(env, test, scores, 'en'));
  assert.match(prompt, /college-major fit report/);
  assert.match(prompt, /parents or a school counselor/);
  assert.match(prompt, /30-day plan to test this major/);
  assert.match(prompt, /personal AI prompt pack/);
});

test('report blocks: model can choose rich kinds and malformed ones degrade safely to text', () => {
  const table = normalizeReportBlock({
    kind: 'table',
    title: 'Compare the three roles',
    headers: ['Role', 'Daily work', 'Risk'],
    rows: [
      ['Data analyst', 'SQL and dashboards', 'Medium', 'extra cell dropped'],
      ['Product ops', 'Coordination'],
    ],
    note: 'Based on your top three matches.',
  });
  assert.equal(table?.kind, 'table');
  assert.deepEqual(table?.headers, ['Role', 'Daily work', 'Risk']);
  assert.deepEqual(table?.rows, [
    ['Data analyst', 'SQL and dashboards', 'Medium'],
    ['Product ops', 'Coordination', ''],
  ]);
  assert.equal(table?.note, 'Based on your top three matches.');

  const prompts = normalizeReportBlock({ kind: 'prompts', title: 'Prompts', bullets: ['Act as my coach'] });
  assert.equal(prompts?.kind, 'prompts');
  assert.deepEqual(prompts?.bullets, ['Act as my coach']);

  const checklist = normalizeReportBlock({ kind: 'checklist', title: 'Plan', bullets: ['Week 1: do a thing'] });
  assert.equal(checklist?.kind, 'checklist');

  const steps = normalizeReportBlock({ kind: 'steps', title: 'Steps', bullets: ['Step one'] });
  assert.equal(steps?.kind, 'steps');

  const script = normalizeReportBlock({ kind: 'script', title: 'What to say', paragraphs: ['"Can we talk about my path?"'] });
  assert.equal(script?.kind, 'script');

  const quote = normalizeReportBlock({ kind: 'quote', title: 'Remember', paragraphs: ['Small steps count.'] });
  assert.equal(quote?.kind, 'quote');

  // Unknown kind degrades to plain text instead of leaking an unsupported layout.
  const unknown = normalizeReportBlock({ kind: 'carousel', title: 'Odd', paragraphs: ['Still readable'] });
  assert.equal(unknown?.kind, 'text');
  assert.deepEqual(unknown?.paragraphs, ['Still readable']);

  // Broken table with no usable rows falls back to text when text exists, otherwise is dropped.
  const brokenTable = normalizeReportBlock({ kind: 'table', title: 'Broken', headers: ['A'], paragraphs: ['Fallback paragraph'] });
  assert.equal(brokenTable?.kind, 'text');
  assert.deepEqual(brokenTable?.paragraphs, ['Fallback paragraph']);
  assert.equal(normalizeReportBlock({ kind: 'table', title: 'Empty', headers: ['A', 'B'], rows: [] }), null);
  assert.equal(normalizeReportBlock({ kind: 'prompts', title: 'No bullets', bullets: [] }), null);
  assert.equal(normalizeReportBlock({ kind: 'text', title: '' }), null);
});

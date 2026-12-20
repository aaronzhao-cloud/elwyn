import { TRAITS, type RankedRole, type Scores, type Trait } from './scoring.ts';
import type { Env } from './http.ts';
import { getLocalizedJobs } from '../../src/data/tests/localized.ts';
import type { TestDef } from '../../src/data/tests/types.ts';
import {
  buildGenericReport,
  resolveResult,
  type GenericReport,
  type GenericScores,
  type ReportBlock,
} from './engine.ts';
import { ENGLISH_NAME, type SiteLang } from '../../src/i18n/config.ts';
import { getMessages } from '../../src/i18n/messages/index.ts';

/** Tiny {placeholder} filler (same syntax as the UI dictionary). */
function fill(tpl: string, vars: Record<string, string | number>): string {
  return tpl.replace(/\{(\w+)\}/g, (_, key: string) => (key in vars ? String(vars[key]) : `{${key}}`));
}

export interface ReportRole {
  title: string;
  fit: number;
  why: string;
  strengths: string[];
  gaps: string[];
  plan: Array<{ month: number; focus: string }>;
}

export interface Report {
  /** Bump when the fallback wording/scoring rules change so stored reports get rebuilt. */
  version?: number;
  headline: string;
  summary: string;
  roles: ReportRole[];
  disclaimer: string;
}

export const REPORT_VERSION = 3;

const DISCLAIMER =
  'This report is a self-reflection tool built from your own answers. It is not a psychological diagnosis, and a match score is not a promise of job success.';

/** Higher is better for these traits; for Emotional reactivity (N) lower is calmer. */
const GOOD_DIR: Record<Trait, 1 | -1> = { O: 1, C: 1, E: 1, A: 1, N: -1 };
/** Scores this close to the middle are treated as "balanced" — no high/low claim. */
const NEUTRAL_BAND = 8;

function capitalize(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

function traitPhrase(t: Trait, score: number, lang: SiteLang): string | null {
  const info = getMessages(lang).server.traitInfo[t];
  if (score >= 50 + NEUTRAL_BAND) return info.high;
  if (score <= 50 - NEUTRAL_BAND) return info.low;
  return null;
}

export function buildFallbackReport(scores: Scores, ranked: RankedRole[], lang: SiteLang = 'en'): Report {
  const srv = getMessages(lang).server;
  const cf = srv.careerFallback;
  const traitName = (t: Trait) => srv.traits[t] ?? t;
  const traitTip = (t: Trait) => srv.traitInfo[t].tip;
  const top = ranked.slice(0, 3);

  const roles: ReportRole[] = top.map((role) => {
    // Advantage over what the role's typical profile looks like: positive = a strength.
    const margins = TRAITS.map((t) => {
      const need = role.bigfive[t];
      const you = scores.bigfive[t];
      const margin = GOOD_DIR[t] === 1 ? you - need : need - you;
      return { t, need, you, margin, phrase: traitPhrase(t, you, lang) };
    });
    const strengths = margins
      .filter((m) => m.phrase && m.margin >= -8)
      .sort((a, b) => b.margin - a.margin)
      .slice(0, 2)
      .map((m) =>
        fill(cf.strengthLine, {
          name: traitName(m.t),
          score: m.you,
          phrase: m.phrase || '',
          suffix: m.margin >= 0 ? (m.t === 'N' ? cf.strengthBelow : cf.strengthAbove) : cf.strengthClose,
        })
      );
    if (!strengths.length) strengths.push(cf.noStrengths);

    const gapCandidates = margins.filter((m) => m.margin < -NEUTRAL_BAND).sort((a, b) => a.margin - b.margin);
    const gaps = gapCandidates.slice(0, 2).map((g) =>
      fill(cf.gapLine, {
        name: traitName(g.t),
        need: g.need,
        you: g.you,
        tip: traitTip(g.t),
      })
    );
    if (!gaps.length) gaps.push(cf.noGaps);

    const firstGap = gapCandidates[0];

    return {
      title: role.title,
      fit: role.fit,
      why: fill(cf.why, { work: role.work, riasecFit: role.riasecFit, traitFit: role.traitFit }),
      strengths,
      gaps,
      plan: [
        { month: 1, focus: fill(cf.plan1, { watchOut: role.watchOut }) },
        {
          month: 2,
          focus: firstGap
            ? fill(cf.plan2Gap, {
                name: traitName(firstGap.t),
                you: firstGap.you,
                need: firstGap.need,
                tip: capitalize(traitTip(firstGap.t)),
              })
            : cf.plan2,
        },
        { month: 3, focus: cf.plan3 },
      ],
    };
  });

  // Only name a "clearest trait" when one trait actually stands out from the middle.
  const standing = [...TRAITS]
    .map((t) => ({ t, dev: Math.abs(scores.bigfive[t] - 50), phrase: traitPhrase(t, scores.bigfive[t], lang) }))
    .sort((a, b) => b.dev - a.dev);
  const topTrait = standing[0];

  const others = ranked
    .slice(3, 5)
    .map((r) => fill(cf.othersItem, { name: r.title, fit: r.fit }))
    .join(cf.othersJoin);
  const lead = {
    first: top[0].title,
    firstFit: top[0].fit,
    second: top[1].title,
    secondFit: top[1].fit,
    third: top[2].title,
    thirdFit: top[2].fit,
    others: others || '—',
  };

  return {
    version: REPORT_VERSION,
    headline: fill(cf.headline, { name: top[0].title }),
    summary: topTrait.phrase
      ? fill(cf.summary, { ...lead, trait: traitName(topTrait.t), phrase: topTrait.phrase })
      : fill(cf.summaryBalanced, lead),
    roles,
    disclaimer: cf.disclaimer || DISCLAIMER,
  };
}

function extractJson(text: string): unknown {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('no_json_in_ai_response');
  return JSON.parse(text.slice(start, end + 1));
}

function strArray(v: unknown, fallback: string[]): string[] {
  if (!Array.isArray(v)) return fallback;
  const out = v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 4);
  return out.length ? out : fallback;
}

function normalizeReport(input: unknown, fallback: Report): Report {
  const obj = input && typeof input === 'object' ? (input as Record<string, unknown>) : null;
  if (!obj) return fallback;

  const rawRoles = Array.isArray(obj.roles) ? obj.roles : [];
  const roles: ReportRole[] = (rawRoles.length ? rawRoles : fallback.roles).slice(0, 3).map((raw, i) => {
    const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const fb = fallback.roles[i] ?? fallback.roles[0];
    const fit = Number(r.fit);
    const planIn = Array.isArray(r.plan) ? r.plan : [];
    const plan = planIn
      .map((p, idx) => {
        const focus = p && typeof p === 'object' ? (p as Record<string, unknown>).focus : p;
        return typeof focus === 'string' && focus.trim() ? { month: idx + 1, focus: focus.trim() } : null;
      })
      .filter((p): p is { month: number; focus: string } => p !== null)
      .slice(0, 3);

    return {
      title: typeof r.title === 'string' && r.title.trim() ? r.title.trim() : fb.title,
      fit: Number.isFinite(fit) ? Math.round(fit) : fb.fit,
      why: typeof r.why === 'string' && r.why.trim() ? r.why.trim() : fb.why,
      strengths: strArray(r.strengths, fb.strengths).slice(0, 3),
      gaps: strArray(r.gaps, fb.gaps).slice(0, 2),
      plan: plan.length === 3 ? plan : fb.plan,
    };
  });

  return {
    version: REPORT_VERSION,
    headline: typeof obj.headline === 'string' && obj.headline.trim() ? obj.headline.trim() : fallback.headline,
    summary: typeof obj.summary === 'string' && obj.summary.trim() ? obj.summary.trim() : fallback.summary,
    roles,
    disclaimer: fallback.disclaimer,
  };
}

interface AiProvider {
  baseUrl: string;
  apiKey: string;
  model: string;
  extraBody?: string;
}

/** Providers configured for paid-report narration: primary, then optional fallback. */
function aiProviders(env: Env): AiProvider[] {
  const out: AiProvider[] = [];
  const add = (baseUrl?: string, apiKey?: string, model?: string, extraBody?: string) => {
    const b = (baseUrl || '').trim();
    const k = (apiKey || '').trim();
    const m = (model || '').trim();
    if (b && k && m) out.push({ baseUrl: b, apiKey: k, model: m, extraBody });
  };
  add(env.AI_BASE_URL, env.AI_API_KEY, env.AI_MODEL, env.AI_EXTRA_BODY);
  add(env.AI_FALLBACK_BASE_URL, env.AI_FALLBACK_API_KEY, env.AI_FALLBACK_MODEL);
  return out;
}

/** Builds an OpenAI-compatible chat body. Aliyun / Ark default to a slow thinking pass; turn it off for reports. */
function aiRequestBody(p: AiProvider, system: string, payload: unknown): Record<string, unknown> {
  const host = p.baseUrl.toLowerCase();
  const auto: Record<string, unknown> = host.includes('aliyuncs.com')
    ? { enable_thinking: false }
    : host.includes('volces.com')
      ? { thinking: { type: 'disabled' } }
      : {};
  let extra: Record<string, unknown> = auto;
  if (p.extraBody && p.extraBody.trim()) {
    try {
      const parsed = JSON.parse(p.extraBody) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        extra = { ...auto, ...(parsed as Record<string, unknown>) };
      }
    } catch {
      /* ignore malformed AI_EXTRA_BODY */
    }
  }
  return {
    ...extra,
    model: p.model,
    temperature: 0.6,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: JSON.stringify(payload) },
    ],
  };
}

async function callAi(env: Env, p: AiProvider, system: string, payload: unknown): Promise<string> {
  const rawTimeout = Number(env.AI_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(rawTimeout) && rawTimeout >= 1000 ? rawTimeout : 25000;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${p.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${p.apiKey}`,
      },
      body: JSON.stringify(aiRequestBody(p, system, payload)),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`ai_http_${res.status}`);
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data?.choices?.[0]?.message?.content ?? '';
    if (!content.trim()) throw new Error('ai_empty');
    return content;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Tries each configured provider in order; normalizes the first usable answer.
 * Falls back to the deterministic report when none work, so a paid report is never blocked.
 */
async function generateWithAi<T>(
  env: Env,
  system: string,
  payload: unknown,
  normalize: (content: string) => T,
  fallback: T
): Promise<{ value: T; model: string }> {
  for (const p of aiProviders(env)) {
    try {
      const content = await callAi(env, p, system, payload);
      return { value: normalize(content), model: p.model };
    } catch {
      /* try the next provider */
    }
  }
  return { value: fallback, model: 'rules-v1' };
}

/**
 * Writes the narrative for the paid report. Uses an OpenAI-compatible chat model when
 * AI_BASE_URL / AI_API_KEY / AI_MODEL are set; otherwise (or on any failure) falls back
 * to the deterministic builder, so the report page always has something to show.
 */
export async function generateReport(
  env: Env,
  scores: Scores,
  ranked: RankedRole[],
  lang: SiteLang = 'en'
): Promise<{ report: Report; model: string }> {
  const fallback = buildFallbackReport(scores, ranked, lang);
  if (!aiProviders(env).length) return { report: fallback, model: 'rules-v1' };

  const payload = {
    bigFive: scores.bigfive,
    interests: scores.riasec,
    interestLabels: getLocalizedJobs(lang).riasecLabels,
    topRoles: ranked.slice(0, 3).map((r) => ({
      title: r.title,
      fit: r.fit,
      interestFit: r.riasecFit,
      traitFit: r.traitFit,
      work: r.work,
      watchOut: r.watchOut,
      typicalTraits: r.bigfive,
    })),
  };

  const languageRule =
    lang === 'en'
      ? 'Write in plain English, second person ("you").'
      : `The input data is already in ${ENGLISH_NAME[lang]}. Write the entire report (every JSON string value) in ${ENGLISH_NAME[lang]}, second person, plain everyday language. Keep JSON keys in English. Keep role titles as given.`;
  const system = [
    `You write a concise, honest career-fit report. ${languageRule}`,
    'Use ONLY the data supplied. Never invent scores, statistics or test results.',
    'Do not give medical or psychological diagnoses. Be practical and specific.',
    'Return ONLY valid JSON with this exact shape:',
    '{"headline":string,"summary":string,"roles":[{"title":string,"fit":number,"why":string,"strengths":string[3],"gaps":string[2],"plan":[{"month":1,"focus":string},{"month":2,"focus":string},{"month":3,"focus":string}]}]}',
    'roles must list the 3 topRoles in the same order and keep each fit value unchanged.',
  ].join(' ');

  const { value: report, model } = await generateWithAi(
    env,
    system,
    payload,
    (content) => normalizeReport(extractJson(content), fallback),
    fallback
  );
  return { report, model };
}

function textList(v: unknown, max: number): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, max);
  return out.length ? out.map((x) => x.trim()) : undefined;
}

function normalizeGenericReport(input: unknown, fallback: GenericReport): GenericReport {
  const obj = input && typeof input === 'object' ? (input as Record<string, unknown>) : null;
  if (!obj) return fallback;
  const rawBlocks = Array.isArray(obj.blocks) ? obj.blocks : [];
  const blocks: ReportBlock[] = [];
  for (const raw of rawBlocks) {
    if (!raw || typeof raw !== 'object') continue;
    const b = raw as Record<string, unknown>;
    const title = typeof b.title === 'string' && b.title.trim() ? b.title.trim() : '';
    if (!title) continue;
    const paragraphs = textList(b.paragraphs, 4);
    const bullets = textList(b.bullets, 6);
    if (!paragraphs && !bullets) continue;
    blocks.push({ title, ...(paragraphs ? { paragraphs } : {}), ...(bullets ? { bullets } : {}) });
  }
  return {
    headline: typeof obj.headline === 'string' && obj.headline.trim() ? obj.headline.trim() : fallback.headline,
    summary: typeof obj.summary === 'string' && obj.summary.trim() ? obj.summary.trim() : fallback.summary,
    blocks: blocks.length ? blocks.slice(0, 6) : fallback.blocks,
    // Disclaimer always comes from the test template, never from the model.
    disclaimer: fallback.disclaimer,
  };
}

/**
 * Paid narrative for any non-career test. Uses the same OpenAI-compatible model settings as
 * the career report and falls back to the deterministic template report on any failure.
 */
export async function generateGenericReport(
  env: Env,
  test: TestDef,
  scores: GenericScores,
  lang: SiteLang = 'en'
): Promise<{ report: GenericReport; model: string }> {
  const fallback = buildGenericReport(test, scores, lang);
  if (!aiProviders(env).length) return { report: fallback, model: 'rules-v1' };

  const resolved = resolveResult(test, scores);
  const dims = (test.dimensions ?? []).map((d) => ({
    name: d.name,
    score: scores.dims[d.key] ?? 50,
  }));
  const payload = {
    test: test.title,
    result: resolved.profile.name,
    code: resolved.code,
    resultSummary: resolved.profile.summary,
    resultStrengths: resolved.profile.strengths ?? [],
    resultGrowth: resolved.profile.growth ?? [],
    resultWork: resolved.profile.work ?? '',
    resultRelationships: resolved.profile.relationships ?? '',
    dimensions: dims,
    disclaimerRequired: test.disclaimer ?? '',
  };

  const languageRule =
    lang === 'en'
      ? 'Write in plain English, second person ("you").'
      : `The input data is already in ${ENGLISH_NAME[lang]}. Write the entire report (every JSON string value) in ${ENGLISH_NAME[lang]}, second person, warm but direct everyday language. Keep JSON keys in English and keep disclaimerRequired as given.`;
  const system = [
    `You write a concise, honest, warm but direct self-reflection report. ${languageRule}`,
    'Use ONLY the data supplied. Never invent scores, statistics or test results.',
    'Do not diagnose medical or psychological conditions, and do not give medical, legal, financial or investment advice.',
    'Return ONLY valid JSON with this exact shape:',
    '{"headline":string,"summary":string,"blocks":[{"title":string,"paragraphs":string[],"bullets":string[]}]}',
    'Write 4 to 6 blocks covering: what this result means in plain words, strengths, where to grow, work/study or daily life, relationships (if relevant), and 2-4 practical next steps.',
    'Each block needs a title plus paragraphs, bullets, or both. Keep every block under 80 words.',
  ].join(' ');

  const { value: report, model } = await generateWithAi(
    env,
    system,
    payload,
    (content) => normalizeGenericReport(extractJson(content), fallback),
    fallback
  );
  return { report, model };
}

import { TRAITS, type RankedRole, type Scores, type Trait } from './scoring.ts';
import type { Env } from './http.ts';
import { getLocalizedJobs } from '../../src/data/tests/localized.ts';
import type { TestDef } from '../../src/data/tests/types.ts';
import {
  buildGenericReport,
  GENERIC_REPORT_VERSION,
  resolveResult,
  REPORT_BLOCK_KINDS,
  type GenericReport,
  type GenericScores,
  type ReportBlock,
  type ReportBlockKind,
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
  /** AI-value bonus sections (AI edge, personal prompt pack, 30-day kickstart). */
  blocks?: ReportBlock[];
  disclaimer: string;
}

export const REPORT_VERSION = 5;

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

const BLOCK_KINDS = new Set<string>(REPORT_BLOCK_KINDS);

/**
 * Normalizes one AI-written bonus block. The model may pick a rich layout via `kind`
 * (prompts / checklist / steps / table / script / quote); unsupported or malformed rich
 * blocks degrade to plain text so nothing broken ever reaches the page.
 */
export function normalizeReportBlock(raw: unknown): ReportBlock | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as Record<string, unknown>;
  const title = typeof b.title === 'string' && b.title.trim() ? b.title.trim().slice(0, 140) : '';
  if (!title) return null;
  const note = typeof b.note === 'string' && b.note.trim() ? b.note.trim().slice(0, 300) : undefined;
  const paragraphs = textList(b.paragraphs, 4);
  const bullets = textList(b.bullets, 8);
  const askedKind = typeof b.kind === 'string' ? b.kind.trim().toLowerCase() : 'text';
  let kind: ReportBlockKind = BLOCK_KINDS.has(askedKind) ? (askedKind as ReportBlockKind) : 'text';

  if (kind === 'table') {
    const rawHeaders = textList(b.headers, 5);
    const rawRows = Array.isArray(b.rows) ? b.rows.slice(0, 8) : [];
    if (rawHeaders && rawHeaders.length >= 2 && rawRows.length) {
      const width = rawHeaders.length;
      const rows = rawRows
        .map((row) => {
          if (!Array.isArray(row)) return null;
          const cells = row.filter((c) => typeof c === 'string' || typeof c === 'number').map((c) => String(c).trim());
          if (cells.length < 2) return null;
          const fixed = cells.slice(0, width);
          while (fixed.length < width) fixed.push('');
          return fixed.map((c) => c.slice(0, 120));
        })
        .filter((r): r is string[] => r !== null);
      if (rows.length) {
        return { title, kind, headers: rawHeaders, rows, ...(note ? { note } : {}) };
      }
    }
    kind = 'text';
  }

  if (kind === 'prompts' || kind === 'checklist' || kind === 'steps') {
    if (bullets?.length) return { title, kind, bullets, ...(note ? { note } : {}) };
    kind = 'text';
  }

  if (kind === 'script' || kind === 'quote') {
    if (paragraphs?.length) return { title, kind, paragraphs, ...(bullets ? { bullets } : {}), ...(note ? { note } : {}) };
    kind = 'text';
  }

  if (!paragraphs && !bullets) return null;
  return {
    title,
    ...(askedKind === 'text' ? {} : { kind: 'text' as const }),
    ...(paragraphs ? { paragraphs } : {}),
    ...(bullets ? { bullets } : {}),
    ...(note ? { note } : {}),
  };
}

/** Normalizes AI-written bonus sections (AI edge / prompt pack / action plan / custom blocks). Invalid items are dropped. */
function normalizeBlocks(raw: unknown, maxBlocks: number): ReportBlock[] {
  if (!Array.isArray(raw)) return [];
  const out: ReportBlock[] = [];
  for (const item of raw) {
    const block = normalizeReportBlock(item);
    if (block) out.push(block);
  }
  return out.slice(0, maxBlocks);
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

  const blocks = normalizeBlocks(obj.blocks, 5);
  return {
    version: REPORT_VERSION,
    headline: typeof obj.headline === 'string' && obj.headline.trim() ? obj.headline.trim() : fallback.headline,
    summary: typeof obj.summary === 'string' && obj.summary.trim() ? obj.summary.trim() : fallback.summary,
    roles,
    ...(blocks.length ? { blocks } : {}),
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
    '{"headline":string,"summary":string,"roles":[{"title":string,"fit":number,"why":string,"strengths":string[3],"gaps":string[2],"plan":[{"month":1,"focus":string},{"month":2,"focus":string},{"month":3,"focus":string}]}],"blocks":[{"kind":"text"|"prompts"|"checklist"|"steps"|"table"|"script"|"quote","title":string,"paragraphs":string[],"bullets":string[],"headers":string[],"rows":string[][],"note":string}]}',
    'roles must list the 3 topRoles in the same order and keep each fit value unchanged.',
    'Each block is a flexible content card: pick the kind that fits the content best. Fields by kind: text = paragraphs and/or bullets; prompts = bullets, each a ready-to-paste prompt; checklist = bullets, each a short checkable action; steps = bullets, each an ordered action; table = headers (2-4 labels) plus rows (2-8 rows, each with the same number of cells as headers); script = paragraphs of ready-to-say lines; quote = one short memorable paragraph. Optional note = one short caption under the block.',
    'Also write exactly 4 premium bonus blocks in "blocks", specific to this person (use the bigFive, interests and topRoles data):',
    '(1) An "AI edge" block: kind "text" or "table" — how AI tools change the day-to-day work of these roles, which tasks to hand to AI, which human strengths from this profile to double down on, and 2-3 pitfalls to avoid.',
    '(2) A "personal AI prompt pack" block: kind "prompts" — 5 ready-to-paste prompts for an AI assistant, each bullet a complete prompt starting with "Act as ...", tailored to this profile and top role (e.g. interview practice, portfolio feedback, outreach message, weekly plan, skill-gap plan).',
    '(3) A "30-day kickstart plan" block: kind "checklist" or "steps" — 4 bullets, one per week, each with one concrete action and a visible deliverable.',
    '(4) One custom block that you choose because it helps this person most: pick kind "table" (e.g. compare the 3 roles on day-to-day work, risk and next step), "steps" (e.g. how to test a role in one week), or "script" (e.g. what to say to a manager or mentor about moving toward this role). Make the custom block feel made for this result, not like a template.',
    'Keep blocks practical and personal, not generic filler. Never promise a job or invent experience.',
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
  const blocks = normalizeBlocks(obj.blocks, 10);
  return {
    version: GENERIC_REPORT_VERSION,
    headline: typeof obj.headline === 'string' && obj.headline.trim() ? obj.headline.trim() : fallback.headline,
    summary: typeof obj.summary === 'string' && obj.summary.trim() ? obj.summary.trim() : fallback.summary,
    blocks: blocks.length ? blocks.slice(0, 10) : fallback.blocks,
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

  const isMajor = test.slug === 'major-fit';
  const languageRule =
    lang === 'en'
      ? 'Write in plain English, second person ("you").'
      : `The input data is already in ${ENGLISH_NAME[lang]}. Write the entire report (every JSON string value) in ${ENGLISH_NAME[lang]}, second person, warm but direct everyday language. Keep JSON keys in English and keep disclaimerRequired as given.`;
  const system = isMajor
    ? [
        `You write a concise, honest, practical college-major fit report for a student (and the parent reading over their shoulder). ${languageRule}`,
        'Use ONLY the data supplied. Never invent scores, statistics, admission chances, salaries or test results.',
        'Do not promise admission, scholarships or a job. Be realistic about workload and drop-out risk.',
        'Return ONLY valid JSON with this exact shape:',
        '{"headline":string,"summary":string,"blocks":[{"kind":"text"|"prompts"|"checklist"|"steps"|"table"|"script"|"quote","title":string,"paragraphs":string[],"bullets":string[],"headers":string[],"rows":string[][],"note":string}]}',
        'Each block is a flexible content card: pick the kind that fits the content best. Fields by kind: text = paragraphs and/or bullets; prompts = bullets, each a ready-to-paste prompt; checklist = bullets, each a short checkable action; steps = bullets, each an ordered action; table = headers (2-4 labels) plus rows (2-8 rows, each with the same number of cells as headers); script = paragraphs of ready-to-say lines; quote = one short memorable paragraph. Optional note = one short caption under the block.',
        'Write 9 blocks in this order:',
        '1) what choosing this field means for you in plain words (kind "text"); 2) the strengths you already have that this field rewards (kind "text" or "checklist"); 3) watch-outs: where you may struggle or lose interest, and how to handle it (kind "text" or "table"); 4) what studying it is actually like day to day — classes, projects, math/writing load (kind "steps" or "text");',
        '5) what to say to parents or a school counselor who questions this choice (kind "script");',
        '6) an "AI edge" block: how AI tools change entry-level work in this field, what to learn first, what human skill to keep, and 2 pitfalls (kind "text" or "table");',
        '7) a "personal AI prompt pack" block: kind "prompts" — 4-5 ready-to-paste prompts as bullets, each a complete prompt starting with "Act as ...", tailored to this result (e.g. course planning, project portfolio, explaining the major to parents, internship search);',
        '8) a "30-day plan to test this major before you commit" block: kind "checklist" — 4 bullets, one per week, each a concrete action and a visible deliverable;',
        '9) one custom block you choose because it helps this person most: pick kind "table" (compare this field with 2 runner-up fields from the dimensions data on daily work, math/people load and first job) or "steps" (first-year roadmap). Make it feel made for this result, not a template.',
        'Use at least three different rich kinds across the whole report (not counting "text"). Keep ordinary blocks under 80 words; prompt bullets may be up to 45 words each. Make every block personal, specific and practical — never generic filler or empty hype.',
      ].join(' ')
    : [
    `You write a concise, honest, warm but direct self-reflection report. ${languageRule}`,
    'Use ONLY the data supplied. Never invent scores, statistics or test results.',
    'Do not diagnose medical or psychological conditions, and do not give medical, legal, financial or investment advice.',
    'Return ONLY valid JSON with this exact shape:',
    '{"headline":string,"summary":string,"blocks":[{"kind":"text"|"prompts"|"checklist"|"steps"|"table"|"script"|"quote","title":string,"paragraphs":string[],"bullets":string[],"headers":string[],"rows":string[][],"note":string}]}',
    'Each block is a flexible content card: pick the kind that fits the content best. Fields by kind: text = paragraphs and/or bullets; prompts = bullets, each a ready-to-paste prompt; checklist = bullets, each a short checkable action; steps = bullets, each an ordered action; table = headers (2-4 labels) plus rows (2-8 rows, each with the same number of cells as headers); script = paragraphs of ready-to-say lines; quote = one short memorable paragraph. Optional note = one short caption under the block.',
    'Write 9 blocks in this order (you may skip the relationships block if this test is not about people):',
    '1) what this result means in plain words (kind "text"); 2) strengths (kind "text" or "checklist"); 3) blind spots and where to grow (kind "text" or "table"); 4) work/study or daily life (kind "text" or "steps"); 5) relationships (kind "text" or "script", if relevant);',
    '6) an "AI edge" block: how AI tools help someone with this result, what to hand to AI, what human strength to keep, and 2 pitfalls to avoid (kind "text" or "table");',
    '7) a "personal AI prompt pack" block: kind "prompts" — 4-5 ready-to-paste prompts as bullets, each a complete prompt starting with "Act as ...", tailored to this result (e.g. coach, planner, difficult conversation rehearsal, learning tutor);',
    '8) a "30-day action plan" block: kind "checklist" — 4 bullets, one per week, each with one concrete action and a visible deliverable;',
    '9) one custom block you choose because it helps this person most: pick the best kind for this result (for example "table" to compare options or scores, "steps" for a routine or study plan, "script" for a conversation they need to have, "quote" for one memorable line to keep). Make it feel made for this result, not a template.',
    'Use at least three different rich kinds across the whole report (not counting "text"). Keep ordinary blocks under 80 words; prompt bullets may be up to 45 words each. Make every block personal, specific and practical — never generic filler or empty hype.',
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

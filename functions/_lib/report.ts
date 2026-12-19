import { TRAITS, TRAIT_INFO, type RankedRole, type Scores, type Trait } from './scoring';
import type { Env } from './http';
import jobs from '../../src/data/jobs.json' with { type: 'json' };
import type { TestDef } from '../../src/data/tests/types';
import { buildGenericReport, resolveResult, type GenericReport, type GenericScores, type ReportBlock } from './engine';

export interface ReportRole {
  title: string;
  fit: number;
  why: string;
  strengths: string[];
  gaps: string[];
  plan: Array<{ month: number; focus: string }>;
}

export interface Report {
  headline: string;
  summary: string;
  roles: ReportRole[];
  disclaimer: string;
}

const DISCLAIMER =
  'This report is a self-reflection tool built from your own answers. It is not a psychological diagnosis, and a match score is not a promise of job success.';

function traitPhrase(t: Trait, score: number): string {
  return score >= 50 ? TRAIT_INFO[t].high : TRAIT_INFO[t].low;
}

export function buildFallbackReport(scores: Scores, ranked: RankedRole[]): Report {
  const top = ranked.slice(0, 3);
  const topTrait = [...TRAITS].sort((a, b) => scores.bigfive[b] - scores.bigfive[a])[0];

  const roles: ReportRole[] = top.map((role) => {
    const diffs = TRAITS.map((t) => ({ t, diff: scores.bigfive[t] - role.bigfive[t] })).sort((a, b) => b.diff - a.diff);
    const strengths = diffs
      .slice(0, 2)
      .map(
        ({ t, diff }) =>
          `${TRAIT_INFO[t].name} (${scores.bigfive[t]}/100): you are ${traitPhrase(t, scores.bigfive[t])}${
            diff >= 0 ? ' — above what this role usually needs.' : ' — close to what this role usually needs.'
          }`
      );
    const gaps = diffs
      .filter((d) => d.diff < -8)
      .slice(-2)
      .map(
        ({ t }) =>
          `${TRAIT_INFO[t].name}: the role usually needs around ${role.bigfive[t]}, your answers suggest ${scores.bigfive[t]}. To close the gap: ${TRAIT_INFO[t].tip}`
      );
    if (!gaps.length) {
      gaps.push('No major blind spots on the traits this role cares about — keep proving it on real projects.');
    }

    return {
      title: role.title,
      fit: role.fit,
      why: `${role.work} Your interest profile lines up ${role.riasecFit}% with what people in this role enjoy doing, and your personality answers are ${role.traitFit}% close to the role's typical profile.`,
      strengths,
      gaps,
      plan: [
        {
          month: 1,
          focus: `Start with one small, real task in this field (3–4 hours a week) and finish something you can show. ${role.watchOut}`,
        },
        {
          month: 2,
          focus: `Work on the biggest gap first. ${gaps[0]} Ask someone already in the role for 20 minutes of feedback on your work.`,
        },
        {
          month: 3,
          focus:
            'Package your work into a short case study and put it on your CV or portfolio. Apply to 5 roles, or take on a related project in your current job.',
        },
      ],
    };
  });

  const others = ranked
    .slice(3, 5)
    .map((r) => `${r.title} (${r.fit}%)`)
    .join(', ');

  return {
    headline: `Your strongest match: ${top[0].title}`,
    summary: `Your answers point most strongly to ${top[0].title} (${top[0].fit}% match), followed by ${top[1].title} (${top[1].fit}%) and ${top[2].title} (${top[2].fit}%). Other close roles: ${others || '—'}. Your clearest trait is ${TRAIT_INFO[topTrait].name.toLowerCase()}: ${traitPhrase(topTrait, scores.bigfive[topTrait])}.`,
    roles,
    disclaimer: DISCLAIMER,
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
    headline: typeof obj.headline === 'string' && obj.headline.trim() ? obj.headline.trim() : fallback.headline,
    summary: typeof obj.summary === 'string' && obj.summary.trim() ? obj.summary.trim() : fallback.summary,
    roles,
    disclaimer: fallback.disclaimer,
  };
}

/**
 * Writes the narrative for the paid report. Uses an OpenAI-compatible chat model when
 * AI_BASE_URL / AI_API_KEY / AI_MODEL are set; otherwise (or on any failure) falls back
 * to the deterministic builder, so the report page always has something to show.
 */
export async function generateReport(
  env: Env,
  scores: Scores,
  ranked: RankedRole[]
): Promise<{ report: Report; model: string }> {
  const fallback = buildFallbackReport(scores, ranked);
  if (!env.AI_BASE_URL || !env.AI_API_KEY || !env.AI_MODEL) {
    return { report: fallback, model: 'rules-v1' };
  }

  try {
    const payload = {
      bigFive: scores.bigfive,
      interests: scores.riasec,
      interestLabels: jobs.riasecLabels,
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

    const system = [
      'You write a concise, honest career-fit report in plain English, second person ("you").',
      'Use ONLY the data supplied. Never invent scores, statistics or test results.',
      'Do not give medical or psychological diagnoses. Be practical and specific.',
      'Return ONLY valid JSON with this exact shape:',
      '{"headline":string,"summary":string,"roles":[{"title":string,"fit":number,"why":string,"strengths":string[3],"gaps":string[2],"plan":[{"month":1,"focus":string},{"month":2,"focus":string},{"month":3,"focus":string}]}]}',
      'roles must list the 3 topRoles in the same order and keep each fit value unchanged.',
    ].join(' ');

    const res = await fetch(`${env.AI_BASE_URL.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${env.AI_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.AI_MODEL,
        temperature: 0.6,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: JSON.stringify(payload) },
        ],
      }),
    });
    if (!res.ok) throw new Error(`ai_http_${res.status}`);
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data?.choices?.[0]?.message?.content ?? '';
    return { report: normalizeReport(extractJson(content), fallback), model: env.AI_MODEL };
  } catch {
    return { report: fallback, model: 'rules-v1' };
  }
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
  scores: GenericScores
): Promise<{ report: GenericReport; model: string }> {
  const fallback = buildGenericReport(test, scores);
  if (!env.AI_BASE_URL || !env.AI_API_KEY || !env.AI_MODEL) {
    return { report: fallback, model: 'rules-v1' };
  }

  try {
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

    const system = [
      'You write a concise, honest, warm but direct self-reflection report in plain English, second person ("you").',
      'Use ONLY the data supplied. Never invent scores, statistics or test results.',
      'Do not diagnose medical or psychological conditions, and do not give medical, legal, financial or investment advice.',
      'Return ONLY valid JSON with this exact shape:',
      '{"headline":string,"summary":string,"blocks":[{"title":string,"paragraphs":string[],"bullets":string[]}]}',
      'Write 4 to 6 blocks covering: what this result means in plain words, strengths, where to grow, work/study or daily life, relationships (if relevant), and 2-4 practical next steps.',
      'Each block needs a title plus paragraphs, bullets, or both. Keep every block under 80 words.',
    ].join(' ');

    const res = await fetch(`${env.AI_BASE_URL.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${env.AI_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.AI_MODEL,
        temperature: 0.6,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: JSON.stringify(payload) },
        ],
      }),
    });
    if (!res.ok) throw new Error(`ai_http_${res.status}`);
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data?.choices?.[0]?.message?.content ?? '';
    return { report: normalizeGenericReport(extractJson(content), fallback), model: env.AI_MODEL };
  } catch {
    return { report: fallback, model: 'rules-v1' };
  }
}

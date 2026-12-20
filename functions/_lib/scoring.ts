import questions from '../../src/data/questions.json';
import jobs from '../../src/data/jobs.json';

export type Trait = 'O' | 'C' | 'E' | 'A' | 'N';
export type RiasecCode = 'R' | 'I' | 'A' | 'S' | 'E' | 'C';

export const TRAITS: Trait[] = ['O', 'C', 'E', 'A', 'N'];
export const RIASEC_CODES: RiasecCode[] = ['R', 'I', 'A', 'S', 'E', 'C'];

export const TRAIT_INFO: Record<Trait, { name: string; high: string; low: string; tip: string }> = {
  O: {
    name: 'Openness',
    high: 'curious, imaginative and open to new ideas',
    low: 'practical, grounded and prefers proven ways',
    tip: 'pick one small side project in a new area and finish it.',
  },
  C: {
    name: 'Conscientiousness',
    high: 'organised, dependable and you follow through',
    low: 'flexible and spontaneous, less bound by routine',
    tip: 'use a simple weekly plan and track deadlines until follow-through becomes automatic.',
  },
  E: {
    name: 'Extraversion',
    high: 'energised by people and conversation',
    low: 'comfortable working quietly and independently',
    tip: 'speak up once in every meeting and give a short update to your team each week.',
  },
  A: {
    name: 'Agreeableness',
    high: 'cooperative, empathetic and team-oriented',
    low: 'direct, tough-minded and willing to challenge others',
    tip: 'practise active listening and ask a teammate for feedback on how you handle disagreement.',
  },
  N: {
    name: 'Emotional reactivity',
    high: 'quick to feel pressure and alert to risks',
    low: 'calm and steady under pressure',
    tip: 'protect sleep and exercise, and break big tasks into small steps to keep stress manageable.',
  },
};

export interface QuizAnswer {
  id: string;
  v: number;
}

export interface Scores {
  bigfive: Record<Trait, number>;
  riasec: Record<RiasecCode, number>;
  answered: { bigfive: number; career: number; interest: number };
}

export interface RankedRole {
  id: string;
  title: string;
  fit: number;
  riasecFit: number;
  traitFit: number;
  work: string;
  watchOut: string;
  bigfive: Record<Trait, number>;
  riasec: Record<RiasecCode, number>;
}

const bigfiveBank = questions.bigfive as Array<{ id: string; trait: Trait; reverse: boolean; text: string }>;
const careerBank = questions.career as Array<{
  id: string;
  text: string;
  options: Array<{ text: string; weights: Partial<Record<RiasecCode, number>> }>;
}>;
const interestBank = (questions.interests ?? []) as Array<{
  id: string;
  code: RiasecCode;
  reverse?: boolean;
  text: string;
}>;
const roles = jobs.roles as Array<{
  id: string;
  title: string;
  riasec: Record<RiasecCode, number>;
  bigfive: Record<Trait, number>;
  work: string;
  watchOut: string;
}>;

/** Keeps only answers whose id exists in the question bank and whose value is in range. */
export function cleanAnswers(input: unknown): QuizAnswer[] {
  if (!Array.isArray(input)) return [];
  const out: QuizAnswer[] = [];
  const seen = new Set<string>();
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const id = String((raw as { id?: unknown }).id ?? '');
    const v = Number((raw as { v?: unknown }).v);
    if (!id || seen.has(id) || !Number.isFinite(v)) continue;
    const bq = bigfiveBank.find((q) => q.id === id);
    if (bq) {
      if (Number.isInteger(v) && v >= 1 && v <= 5) {
        seen.add(id);
        out.push({ id, v });
      }
      continue;
    }
    const cq = careerBank.find((q) => q.id === id);
    if (cq) {
      if (Number.isInteger(v) && v >= 0 && v < cq.options.length) {
        seen.add(id);
        out.push({ id, v });
      }
      continue;
    }
    const iq = interestBank.find((q) => q.id === id);
    if (iq && Number.isInteger(v) && v >= 1 && v <= 5) {
      seen.add(id);
      out.push({ id, v });
    }
  }
  return out;
}

export function scoreAnswers(answers: QuizAnswer[]): Scores {
  const buckets: Record<Trait, number[]> = { O: [], C: [], E: [], A: [], N: [] };
  const ri: Record<RiasecCode, number> = { R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 };
  const riMax: Record<RiasecCode, number> = { R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 };
  let bigCount = 0;
  let careerCount = 0;
  let interestCount = 0;

  for (const ans of answers) {
    const bq = bigfiveBank.find((q) => q.id === ans.id);
    if (bq) {
      const adjusted = bq.reverse ? 6 - ans.v : ans.v;
      buckets[bq.trait].push(adjusted);
      bigCount++;
      continue;
    }
    const cq = careerBank.find((q) => q.id === ans.id);
    if (cq) {
      const opt = cq.options[ans.v];
      if (opt?.weights) {
        for (const [code, w] of Object.entries(opt.weights)) {
          ri[code as RiasecCode] += Number(w) || 0;
        }
      }
      // Max points this question could give each code, so normalization uses what was actually asked.
      for (const c of RIASEC_CODES) {
        let max = 0;
        for (const o of cq.options) {
          const w = Number(o.weights?.[c] ?? 0);
          if (w > max) max = w;
        }
        riMax[c] += max;
      }
      careerCount++;
      continue;
    }
    const iq = interestBank.find((q) => q.id === ans.id);
    if (iq) {
      const adjusted = iq.reverse ? 6 - ans.v : ans.v;
      ri[iq.code] += adjusted - 1;
      riMax[iq.code] += 4;
      interestCount++;
    }
  }

  const bigfive = {} as Record<Trait, number>;
  for (const t of TRAITS) {
    const vals = buckets[t];
    // Traits with no answers fall back to the neutral mid-point (50).
    if (!vals.length) {
      bigfive[t] = 50;
      continue;
    }
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    bigfive[t] = Math.round(((mean - 1) / 4) * 100);
  }

  const riasec = {} as Record<RiasecCode, number>;
  for (const c of RIASEC_CODES) {
    riasec[c] = riMax[c] ? Math.round(Math.min(100, (ri[c] / riMax[c]) * 100)) : 0;
  }

  return { bigfive, riasec, answered: { bigfive: bigCount, career: careerCount, interest: interestCount } };
}

/** Holland-style three-letter summary, e.g. "ISE". */
export function riasecCode(riasec: Record<RiasecCode, number>): string {
  return [...RIASEC_CODES]
    .sort((a, b) => riasec[b] - riasec[a])
    .slice(0, 3)
    .join('');
}

/**
 * Histogram overlap of two profiles: 1 = identical distribution, 0 = no overlap.
 * Unlike cosine similarity this stays honest for flat profiles (an all-50 answer
 * has zero lift over the baseline, not a 95% "match").
 */
function overlap(a: Record<string, number>, b: Record<string, number>, keys: string[]): number {
  let sa = 0;
  let sb = 0;
  for (const k of keys) {
    sa += Math.max(0, a[k] || 0);
    sb += Math.max(0, b[k] || 0);
  }
  if (!sa || !sb) return 0;
  let inter = 0;
  for (const k of keys) {
    inter += Math.min(Math.max(0, a[k] || 0) / sa, Math.max(0, b[k] || 0) / sb);
  }
  return inter;
}

const FLAT_INTEREST: Record<RiasecCode, number> = { R: 1, I: 1, A: 1, S: 1, E: 1, C: 1 };

const TRAIT_WEIGHT: Record<Trait, number> = { O: 0.15, C: 0.25, E: 0.15, A: 0.15, N: 0.3 };

/**
 * Ranks every role from 0-100: 55% interest alignment (RIASEC) + 45% trait closeness.
 * Interest alignment is measured above a flat-profile baseline, so answering "neutral"
 * everywhere no longer produces 90%+ matches for every role.
 */
export function rankRoles(scores: Scores): RankedRole[] {
  const ranked = roles.map((role) => {
    const raw = overlap(scores.riasec, role.riasec, RIASEC_CODES);
    const base = overlap(FLAT_INTEREST, role.riasec, RIASEC_CODES);
    const riasecFit = Math.max(0, Math.min(1, (raw - base) / Math.max(1e-6, 1 - base)));
    let traitFit = 0;
    for (const t of TRAITS) {
      const closeness = 1 - Math.abs(scores.bigfive[t] - role.bigfive[t]) / 100;
      traitFit += TRAIT_WEIGHT[t] * Math.max(0, closeness);
    }
    const fit = Math.round(100 * (0.55 * riasecFit + 0.45 * traitFit));
    return {
      ...role,
      fit,
      riasecFit: Math.round(riasecFit * 100),
      traitFit: Math.round(traitFit * 100),
    };
  });
  return ranked.sort((a, b) => b.fit - a.fit);
}

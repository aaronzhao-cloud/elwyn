import type { ProfileDef, TestDef } from '../../src/data/tests/types.ts';
import type { SiteLang } from '../../src/i18n/config.ts';
import { getMessages } from '../../src/i18n/messages/index.ts';

export interface Answer {
  id: string;
  v: number;
}

export interface GenericScores {
  dims: Record<string, number>;
  answered: number;
}

const DEFAULT_DISCLAIMER =
  'This report is a self-reflection tool built from your own answers. It is not a psychological or medical diagnosis.';

/** Keeps only answers whose id exists in the test and whose value is a valid 1-5 Likert response. */
export function cleanTestAnswers(test: TestDef, input: unknown): Answer[] {
  if (!Array.isArray(input)) return [];
  const bank = new Map((test.questions ?? []).map((q) => [q.id, q]));
  const out: Answer[] = [];
  const seen = new Set<string>();
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const id = String((raw as { id?: unknown }).id ?? '');
    const v = Number((raw as { v?: unknown }).v);
    if (!id || seen.has(id) || !bank.has(id)) continue;
    if (!Number.isInteger(v) || v < 1 || v > 5) continue;
    seen.add(id);
    out.push({ id, v });
  }
  return out;
}

/** Number of questions a session should ask (balanced sample per dimension). */
export function sessionSize(test: TestDef): number {
  const per = test.perDim ?? {};
  let n = 0;
  for (const d of test.dimensions ?? []) {
    const bankSize = (test.questions ?? []).filter((q) => q.dim === d.key).length;
    n += Math.min(bankSize, per[d.key] ?? bankSize);
  }
  return n;
}

export function minAnswersFor(test: TestDef): number {
  return Math.max(1, Math.ceil(sessionSize(test) * 0.8));
}

/** Scores each dimension 0-100. Reverse-keyed items are flipped before averaging. */
export function scoreTest(test: TestDef, answers: Answer[]): GenericScores {
  const bank = new Map((test.questions ?? []).map((q) => [q.id, q]));
  const buckets: Record<string, number[]> = {};
  let counted = 0;
  for (const a of answers) {
    const q = bank.get(a.id);
    if (!q) continue;
    buckets[q.dim] ||= [];
    buckets[q.dim].push(q.reverse ? 6 - a.v : a.v);
    counted++;
  }
  const dims: Record<string, number> = {};
  for (const d of test.dimensions ?? []) {
    const vals = buckets[d.key] ?? [];
    dims[d.key] = vals.length ? Math.round(((vals.reduce((s, x) => s + x, 0) / vals.length - 1) / 4) * 100) : 50;
  }
  return { dims, answered: counted };
}

export interface Resolved {
  key: string;
  code: string | null;
  profile: ProfileDef;
}

export function resolveResult(test: TestDef, scores: GenericScores): Resolved {
  const dims = scores.dims;
  const profiles = test.profiles ?? {};
  let key = '';
  let code: string | null = null;
  switch (test.engine) {
    case 'dichotomy': {
      code = (test.pairs ?? []).map(([a, b]) => ((dims[a] ?? 50) >= (dims[b] ?? 50) ? a : b)).join('');
      key = code;
      break;
    }
    case 'quadrant': {
      const x = dims[test.axes?.x ?? ''] ?? 50;
      const y = dims[test.axes?.y ?? ''] ?? 50;
      key = test.quadrants?.[`${x >= 50 ? 'high' : 'low'}-${y >= 50 ? 'high' : 'low'}`] ?? '';
      break;
    }
    case 'top': {
      const ranked = [...(test.dimensions ?? [])].sort((a, b) => (dims[b.key] ?? 0) - (dims[a.key] ?? 0));
      key = ranked[0]?.key ?? '';
      break;
    }
    case 'bands': {
      const keys = (test.dimensions ?? []).map((d) => d.key);
      const overall = keys.length ? Math.round(keys.reduce((s, k) => s + (dims[k] ?? 50), 0) / keys.length) : 50;
      const bands = test.bands ?? [];
      key = bands.find((b) => overall <= b.max)?.key ?? bands[bands.length - 1]?.key ?? '';
      break;
    }
    default:
      break;
  }
  const profile = profiles[key] ?? Object.values(profiles)[0] ?? { name: key || 'Result', summary: '' };
  return { key, code, profile };
}

export interface PreviewBar {
  key: string;
  label: string;
  value: number;
}

/** Free preview shared by every test type; paid-only fields never appear here. */
export interface TestPreview {
  resultLabel: string;
  resultCode: string | null;
  resultMeta: string;
  resultName: string;
  resultTagline: string;
  /** Free one-paragraph teaser of what the result means (paid sections stay locked). */
  resultSummary?: string;
  /** Optional numeric score shown next to the result (career match %). */
  resultScore?: number | null;
  /** Top 3 career matches shown free so the preview has real, personal value. */
  topRoles?: Array<{ name: string; fit: number }>;
  /** Short excerpt from the paid report (career): first role + its "why" paragraph. */
  teaser?: { heading: string; text: string };
  showBars: boolean;
  barsTitle: string;
  bars: PreviewBar[];
  extraBarsTitle?: string;
  extraBars?: PreviewBar[];
}

export function buildPreview(test: TestDef, scores: GenericScores): TestPreview {
  const resolved = resolveResult(test, scores);
  const bars = (test.dimensions ?? []).map((d) => ({
    key: d.key,
    label: d.name,
    value: scores.dims[d.key] ?? 0,
  }));
  return {
    resultLabel: test.resultLabel,
    resultCode: resolved.code,
    resultMeta: test.resultMeta ?? '',
    resultName: resolved.profile.name,
    resultTagline: resolved.profile.tagline ?? '',
    resultSummary: resolved.profile.summary ?? '',
    resultScore: null,
    showBars: test.showBars !== false,
    barsTitle: test.barsTitle || 'Your scores',
    bars,
  };
}

/**
 * A flexible paid-report block. The model can return plain text or pick a richer layout
 * ("kind") tailored to the content — the UI renders each kind natively and the PDF flattens it.
 */
export type ReportBlockKind = 'text' | 'prompts' | 'checklist' | 'steps' | 'table' | 'script' | 'quote';

export const REPORT_BLOCK_KINDS: ReportBlockKind[] = ['text', 'prompts', 'checklist', 'steps', 'table', 'script', 'quote'];

export interface ReportBlock {
  title: string;
  kind?: ReportBlockKind;
  paragraphs?: string[];
  bullets?: string[];
  /** Table layout (kind="table"): 2-5 header labels and rows with the same number of cells. */
  headers?: string[];
  rows?: string[][];
  /** Optional short footnote printed under the block. */
  note?: string;
}

export interface GenericReport {
  /** Bump when the report prompt/structure changes so stored reports get rebuilt with the new content. */
  version?: number;
  headline: string;
  summary: string;
  blocks: ReportBlock[];
  disclaimer: string;
}

/** Version of the paid generic report shape. Bump to regenerate reports stored under an older prompt. */
export const GENERIC_REPORT_VERSION = 3;

/** Deterministic report used when AI is not configured or fails. `test` should already be localised. */
export function buildGenericReport(test: TestDef, scores: GenericScores, lang: SiteLang = 'en'): GenericReport {
  const srv = getMessages(lang).server;
  const resolved = resolveResult(test, scores);
  const p = resolved.profile;
  const blocks: ReportBlock[] = [];
  if (p.strengths?.length) blocks.push({ title: srv.blockStrengths, bullets: p.strengths });
  if (p.growth?.length) blocks.push({ title: srv.blockGrowth, bullets: p.growth });
  if (p.work) blocks.push({ title: srv.blockWork, paragraphs: [p.work] });
  if (p.relationships) blocks.push({ title: srv.blockRelationships, paragraphs: [p.relationships] });
  if (p.tips?.length) blocks.push({ title: srv.blockTips, bullets: p.tips });

  const sorted = [...(test.dimensions ?? [])].sort((a, b) => (scores.dims[b.key] ?? 0) - (scores.dims[a.key] ?? 0));
  const top = sorted[0];
  let summary = p.summary ?? '';
  if (test.engine === 'top' && top) {
    summary += srv.highestScore.replace('{name}', top.name).replace('{score}', String(scores.dims[top.key]));
  }
  if (test.engine === 'bands' && sorted.length) {
    const lowest = sorted[sorted.length - 1];
    summary += srv.lowestScore.replace('{name}', lowest.name).replace('{score}', String(scores.dims[lowest.key]));
  }
  const headline = resolved.code ? `${p.name} (${resolved.code})` : p.name;
  return {
    version: GENERIC_REPORT_VERSION,
    headline,
    summary,
    blocks,
    disclaimer: test.disclaimer || srv.defaultDisclaimer || DEFAULT_DISCLAIMER,
  };
}

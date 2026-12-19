import type { TestDef } from '../../src/data/tests/types';
import type { PreviewBar, TestPreview } from './engine';
import { RIASEC_CODES, TRAITS, TRAIT_INFO, riasecCode, type RankedRole, type Scores } from './scoring';

export interface TestInfo {
  slug: string;
  title: string;
  priceUsd: number;
  minutes: number;
  locked: string[];
  resultLabel: string;
  resultMeta: string;
  tagline: string;
}

/** Public, non-secret test metadata sent to the report page. */
export function testInfo(test: TestDef): TestInfo {
  return {
    slug: test.slug,
    title: test.title,
    priceUsd: test.priceUsd,
    minutes: test.minutes,
    locked: test.locked ?? [],
    resultLabel: test.resultLabel,
    resultMeta: test.resultMeta ?? '',
    tagline: test.tagline,
  };
}

const RIASEC_NAMES: Record<string, string> = {
  R: 'Realistic',
  I: 'Investigative',
  A: 'Artistic',
  S: 'Social',
  E: 'Enterprising',
  C: 'Conventional',
};

/** Free preview for the career-fit test: top role, Holland code, Big Five bars and interest bars. */
export function buildCareerPreview(scores: Scores, ranked: RankedRole[]): TestPreview {
  const top = ranked[0];
  const traitBars: PreviewBar[] = TRAITS.map((t) => ({
    key: t,
    label: TRAIT_INFO[t].name,
    value: scores.bigfive[t],
  }));
  const interestBars: PreviewBar[] = RIASEC_CODES.map((c) => ({
    key: c,
    label: RIASEC_NAMES[c],
    value: scores.riasec[c],
  }));
  return {
    resultLabel: 'Your top career match',
    resultCode: riasecCode(scores.riasec),
    resultMeta: 'Holland code (interests)',
    resultName: top?.title ?? '',
    resultTagline: 'Match score 0–100, based on your interest and personality answers.',
    resultScore: top?.fit ?? 0,
    showBars: true,
    barsTitle: 'Your personality profile',
    bars: traitBars,
    extraBarsTitle: 'Your interest profile (RIASEC)',
    extraBars: interestBars,
  };
}

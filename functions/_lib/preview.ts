import type { TestDef } from '../../src/data/tests/types.ts';
import type { PreviewBar, TestPreview } from './engine.ts';
import { RIASEC_CODES, TRAITS, riasecCode, type RankedRole, type Scores } from './scoring.ts';
import { getLocalizedJobs } from '../../src/data/tests/localized.ts';
import type { SiteLang } from '../../src/i18n/config.ts';
import { getMessages } from '../../src/i18n/messages/index.ts';
import { buildFallbackReport } from './report.ts';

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

/** Replaces English role titles/work/watchOut with the session language (scores and order untouched). */
export function localizeRankedRoles(ranked: RankedRole[], lang: SiteLang = 'en'): RankedRole[] {
  if (lang === 'en') return ranked;
  const local = getLocalizedJobs(lang);
  const byId = new Map(local.roles.map((r) => [r.id, r]));
  return ranked.map((r) => {
    const l = byId.get(r.id);
    return l ? { ...r, title: l.title, work: l.work, watchOut: l.watchOut } : r;
  });
}

/** Free preview for the career-fit test: top role, Holland code, Big Five bars and interest bars. */
export function buildCareerPreview(scores: Scores, ranked: RankedRole[], lang: SiteLang = 'en'): TestPreview {
  const srv = getMessages(lang).server;
  const top = ranked[0];
  const fallback = buildFallbackReport(scores, ranked, lang);
  const traitBars: PreviewBar[] = TRAITS.map((t) => ({
    key: t,
    label: srv.traits[t] ?? t,
    value: scores.bigfive[t],
  }));
  const interestBars: PreviewBar[] = RIASEC_CODES.map((c) => ({
    key: c,
    label: srv.riasec[c] ?? c,
    value: scores.riasec[c],
  }));
  return {
    resultLabel: srv.careerResultLabel,
    resultCode: riasecCode(scores.riasec),
    resultMeta: srv.careerResultMeta,
    resultName: top?.title ?? '',
    resultTagline: srv.careerResultTagline,
    resultSummary: fallback.summary,
    resultScore: top?.fit ?? 0,
    topRoles: ranked.slice(0, 3).map((r) => ({ name: r.title, fit: r.fit })),
    teaser: fallback.roles[0]
      ? { heading: `${fallback.roles[0].title} · ${fallback.roles[0].fit}%`, text: fallback.roles[0].why }
      : undefined,
    showBars: true,
    barsTitle: srv.careerBarsTitle,
    bars: traitBars,
    extraBarsTitle: srv.careerExtraBarsTitle,
    extraBars: interestBars,
  };
}

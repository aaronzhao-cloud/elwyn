import analysts from './type-16/analysts.json';
import diplomats from './type-16/diplomats.json';
import sentinels from './type-16/sentinels.json';
import explorers from './type-16/explorers.json';
import loveLanguages from './love-languages.json';
import attachmentStyle from './attachment-style.json';
import { getTest } from '../index';
import type { ProfileDef, TestDef } from '../types';

export interface ResultFaq {
  q: string;
  a: string;
}

export interface ResultSection {
  heading: string;
  paragraphs: string[];
}

export interface ResultContent {
  /** Profile key in the test definition, e.g. "INFJ". */
  code: string;
  title: string;
  metaDescription: string;
  intro: string[];
  sections: ResultSection[];
  faq: ResultFaq[];
  /** Codes of neighbouring types to link to. */
  related?: string[];
}

export interface RelatedResult {
  code: string;
  slug: string;
  name: string;
  tagline: string;
  path: string;
}

export interface ResultPage {
  testSlug: string;
  code: string;
  slug: string;
  /** English path, e.g. "/tests/type-16/infj/". */
  path: string;
  content: ResultContent;
  test: TestDef;
  profile: ProfileDef;
  related: RelatedResult[];
}

/** Long-form result pages, keyed by test slug. Add a test here to publish its result pages. */
const CONTENT: Record<string, ResultContent[]> = {
  'type-16': [
    ...(analysts as ResultContent[]),
    ...(diplomats as ResultContent[]),
    ...(sentinels as ResultContent[]),
    ...(explorers as ResultContent[]),
  ],
  'love-languages': loveLanguages as ResultContent[],
  'attachment-style': attachmentStyle as ResultContent[],
};

function buildResultPages(): ResultPage[] {
  const pages: ResultPage[] = [];
  for (const [testSlug, entries] of Object.entries(CONTENT)) {
    const test = getTest(testSlug);
    if (!test?.profiles) continue;
    const byCode = new Map(entries.map((e) => [e.code, e]));
    for (const entry of entries) {
      const profile = test.profiles[entry.code];
      if (!profile) continue;
      const slug = entry.code.toLowerCase();
      const related = (entry.related ?? [])
        .map((code) => {
          const p = test.profiles?.[code];
          if (!p) return undefined;
          return {
            code,
            slug: code.toLowerCase(),
            name: p.name,
            tagline: p.tagline ?? '',
            path: `/tests/${testSlug}/${code.toLowerCase()}/`,
          };
        })
        .filter((r): r is RelatedResult => Boolean(r));
      // Only link to neighbours that actually have a page.
      for (const r of related) {
        if (!byCode.has(r.code)) r.path = `/tests/${testSlug}/`;
      }
      pages.push({
        testSlug,
        code: entry.code,
        slug,
        path: `/tests/${testSlug}/${slug}/`,
        content: entry,
        test,
        profile,
        related,
      });
    }
  }
  return pages;
}

/** Date the result-page content was last reviewed (shown on page + in structured data). */
export const RESULTS_UPDATED = '2026-12-20';

export const RESULT_PAGES: ResultPage[] = buildResultPages();

export function resultPagesFor(testSlug: string): ResultPage[] {
  return RESULT_PAGES.filter((p) => p.testSlug === testSlug);
}

export function getResultPage(testSlug: string, codeOrSlug: string): ResultPage | undefined {
  const key = codeOrSlug.toLowerCase();
  return RESULT_PAGES.find((p) => p.testSlug === testSlug && p.slug === key);
}

const wordTokens = (text: string) => text.split(/\s+/).filter((t) => /[A-Za-z0-9]/.test(t)).length;

/** Approximate number of visible English words on a result page (used by content tests). */
export function resultWordCount(page: ResultPage): number {
  const c = page.content;
  const p = page.profile;
  const parts: string[] = [
    c.title,
    ...c.intro,
    ...c.sections.flatMap((s) => [s.heading, ...s.paragraphs]),
    ...c.faq.flatMap((f) => [f.q, f.a]),
    p.name,
    p.tagline ?? '',
    p.summary,
    ...(p.strengths ?? []),
    ...(p.growth ?? []),
    ...(p.tips ?? []),
  ];
  return parts.reduce((n, s) => n + wordTokens(s), 0);
}

import { TESTS } from '~/data/tests/index';
import { getLocalizedTest } from '~/data/tests/localized';
import { resultPagesFor } from '~/data/tests/results';
import type { TestDef } from '~/data/tests/types';
import { localePath, type SiteLang } from '~/i18n/config';
import { getMessages } from '~/i18n/messages/index';
import { formatPrice, questionsPerSession, fmt } from '~/utils/quizBank';

/** Shared, read-only view data for the bespoke per-test detail templates. */
export function detailData(slug: string, lang: SiteLang) {
  const test = getLocalizedTest(slug, lang) as TestDef;
  const m = getMessages(lang);
  const p = (path: string) => localePath(lang, path);
  const perSession = questionsPerSession(test);
  const price = formatPrice(test.priceUsd);
  const others = TESTS.filter((t) => t.slug !== slug).map((t) => getLocalizedTest(t.slug, lang) ?? t);
  const faq = test.faq ?? [];
  const resultPages = resultPagesFor(slug);
  const resultPageByCode = new Map(resultPages.map((r) => [r.code.toLowerCase(), r.path]));
  const bands = test.bands ?? [];
  const profilesList = Object.entries(test.profiles ?? {}).map(([key, prof]) => {
    const bi = bands.findIndex((b) => b.key === key);
    const bandLabel = bi >= 0 ? `${bi === 0 ? 0 : bands[bi - 1].max}–${bands[bi].max}` : undefined;
    return { key, prof, guidePath: resultPageByCode.get(key.toLowerCase()), bandLabel };
  });
  const sampleProfile = profilesList[0]?.prof;
  const dims = test.dimensions ?? [];
  const freeItems = [
    test.resultLabel.charAt(0).toUpperCase() + test.resultLabel.slice(1),
    ...(test.showBars !== false ? [m.testDetail.barsFreeItem] : []),
  ];
  const answerLine = fmt(m.testDetail.questionsLine, { n: perSession, min: test.minutes });
  return {
    test,
    m,
    p,
    lang,
    perSession,
    price,
    others,
    faq,
    bands,
    dims,
    profilesList,
    sampleProfile,
    freeItems,
    answerLine,
    fmt,
  };
}

export type DetailData = ReturnType<typeof detailData>;

import type { TestDef } from '../data/tests/types.ts';
import { publicQuestions } from '../data/tests/index.ts';
import { getLocalizedQuestions } from '../data/tests/localized.ts';
import { getMessages } from '../i18n/messages/index.ts';
import { localePath, type SiteLang } from '../i18n/config.ts';
import questions from '../data/questions.json';

export const LIKERT_SCALE = [
  { value: 1, label: 'Strongly disagree' },
  { value: 2, label: 'Disagree' },
  { value: 3, label: 'Neutral' },
  { value: 4, label: 'Agree' },
  { value: 5, label: 'Strongly agree' },
];

/** Likert answer labels in `lang` (from the UI dictionary). */
export function likertScale(lang: SiteLang = 'en'): Array<{ value: number; label: string }> {
  return getMessages(lang).quiz.scale.map((label, i) => ({ value: i + 1, label }));
}

/**
 * Builds the public question bank embedded into the quiz page.
 * Scoring keys (reverse flags, weights, codes) are stripped on purpose.
 * `lang` localises question text, options, the answer scale and runner UI strings;
 * question ids stay identical so the server scores every language the same way.
 */
export function buildQuizBank(test: TestDef, lang: SiteLang = 'en'): Record<string, unknown> {
  const m = getMessages(lang);
  const bank = getLocalizedQuestions(lang);
  const shared = {
    slug: test.slug,
    lang,
    scale: likertScale(lang),
    reportPath: localePath(lang, '/report/'),
    labels: {
      questionOf: m.quiz.questionOf,
      likertHint: m.quiz.likertHint,
      choiceHint: m.quiz.choiceHint,
      back: m.quiz.back,
      startOver: m.quiz.startOver,
      scoringTitle: m.quiz.scoringTitle,
      scoringDesc: m.quiz.scoringDesc,
      saveError: m.quiz.saveError,
      networkError: m.report.networkError,
      coupleBanner: m.quiz.coupleBanner,
      coupleInvalid: m.quiz.coupleInvalid,
    },
  };
  if (test.engine === 'career') {
    return {
      ...shared,
      kind: 'career',
      bigFivePerTrait: questions.bigFivePerTrait,
      interestPerSession: questions.interestPerSession,
      careerPerSession: questions.careerPerSession,
      bigfive: bank.bigfive.map((q) => ({ id: q.id, trait: q.trait, text: q.text })),
      interests: bank.interests.map((q) => ({ id: q.id, code: q.code, text: q.text })),
      career: bank.career.map((q) => ({
        id: q.id,
        text: q.text,
        options: q.options.map((o) => ({ text: o.text })),
      })),
    };
  }
  return {
    ...shared,
    kind: 'generic',
    perDim: test.perDim ?? {},
    questions: publicQuestions(test),
  };
}

/** Number of questions one session of this test asks. */
export function questionsPerSession(test: TestDef): number {
  if (test.engine === 'career') {
    const codes = new Set(questions.interests.map((q) => q.code));
    const traits = new Set(questions.bigfive.map((q) => q.trait));
    return (
      traits.size * questions.bigFivePerTrait + codes.size * questions.interestPerSession + questions.careerPerSession
    );
  }
  let n = 0;
  for (const d of test.dimensions ?? []) {
    const bankSize = (test.questions ?? []).filter((q) => q.dim === d.key).length;
    n += Math.min(bankSize, test.perDim?.[d.key] ?? bankSize);
  }
  return n;
}

export function formatPrice(usd: number): string {
  return `$${usd.toFixed(2)}`;
}

/** Small {placeholder} formatter used across pages and the report view. */
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => (key in vars ? String(vars[key]) : `{${key}}`));
}

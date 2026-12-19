import type { TestDef } from '~/data/tests/types';
import { publicQuestions } from '~/data/tests/index';
import questions from '~/data/questions.json';

export const LIKERT_SCALE = [
  { value: 1, label: 'Strongly disagree' },
  { value: 2, label: 'Disagree' },
  { value: 3, label: 'Neutral' },
  { value: 4, label: 'Agree' },
  { value: 5, label: 'Strongly agree' },
];

/**
 * Builds the public question bank embedded into the quiz page.
 * Scoring keys (reverse flags, weights, codes) are stripped on purpose.
 */
export function buildQuizBank(test: TestDef): Record<string, unknown> {
  if (test.engine === 'career') {
    return {
      slug: test.slug,
      kind: 'career',
      scale: LIKERT_SCALE,
      bigFivePerTrait: questions.bigFivePerTrait,
      interestPerSession: questions.interestPerSession,
      careerPerSession: questions.careerPerSession,
      bigfive: questions.bigfive.map((q) => ({ id: q.id, trait: q.trait, text: q.text })),
      interests: questions.interests.map((q) => ({ id: q.id, code: q.code, text: q.text })),
      career: questions.career.map((q) => ({
        id: q.id,
        text: q.text,
        options: q.options.map((o) => ({ text: o.text })),
      })),
    };
  }
  return {
    slug: test.slug,
    kind: 'generic',
    scale: LIKERT_SCALE,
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

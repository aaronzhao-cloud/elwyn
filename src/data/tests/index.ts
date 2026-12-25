import type { TestDef } from './types';
import careerFit from './career-fit.json';
import type16 from './type-16.json';
import attachment from './attachment-style.json';
import love from './love-languages.json';
import communication from './communication-style.json';
import learning from './learning-style.json';
import overseas from './overseas-adjustment.json';
import burnout from './burnout-check.json';
import money from './money-personality.json';
import major from './major-fit.json';
import friendship from './friendship-style.json';
import studyHabits from './study-habits.json';
import toxicFriendship from './toxic-friendship.json';

/** All tests, in display order. Add a new test by adding its JSON here. */
export const TESTS: TestDef[] = (
  [careerFit, type16, attachment, love, communication, learning, overseas, burnout, money, major, friendship, studyHabits, toxicFriendship] as unknown as TestDef[]
).sort((a, b) => a.order - b.order);

export function getTest(slug: string): TestDef | undefined {
  return TESTS.find((t) => t.slug === slug);
}

/** Minimal question shape embedded into the quiz page (no reverse flags or scoring keys). */
export interface PublicQuestion {
  id: string;
  text: string;
  dim: string;
}

export function publicQuestions(test: TestDef): PublicQuestion[] {
  return (test.questions ?? []).map((q) => ({ id: q.id, text: q.text, dim: q.dim }));
}

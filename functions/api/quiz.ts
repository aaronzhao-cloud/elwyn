import { cleanAnswers, scoreAnswers } from '../_lib/scoring';
import { cleanTestAnswers, minAnswersFor, scoreTest } from '../_lib/engine';
import { json, randomToken, type PageContext } from '../_lib/http';
import { getTest } from '../../src/data/tests/index';
import { isSiteLang } from '../../src/i18n/config';

/** POST /api/quiz — body: { test?: string, answers: [{id, v}, ...] } → { token } */
export async function onRequestPost({ request, env }: PageContext): Promise<Response> {
  if (!env.DB) return json({ error: 'db_not_configured' }, 500);

  const body = (await request.json().catch(() => null)) as { test?: unknown; answers?: unknown; lang?: unknown } | null;
  if (!body) return json({ error: 'bad_json' }, 400);

  const slug = typeof body.test === 'string' && body.test.trim() ? body.test.trim() : 'career-fit';
  const test = getTest(slug);
  if (!test) return json({ error: 'unknown_test' }, 400);
  // Session language for the report; unknown values fall back to English.
  const lang = isSiteLang(body.lang) ? body.lang : 'en';

  let answers: Array<{ id: string; v: number }>;
  let scores: unknown;
  if (test.engine === 'career') {
    answers = cleanAnswers(body.answers);
    const careerScores = scoreAnswers(answers);
    if (careerScores.answered.bigfive < 10 || careerScores.answered.career < 4 || careerScores.answered.interest < 12) {
      return json({ error: 'not_enough_answers' }, 400);
    }
    scores = careerScores;
  } else {
    answers = cleanTestAnswers(test, body.answers);
    if (answers.length < minAnswersFor(test)) {
      return json({ error: 'not_enough_answers' }, 400);
    }
    scores = scoreTest(test, answers);
  }

  const token = randomToken();
  const now = new Date().toISOString();
  await env.DB.prepare(
    'INSERT INTO quiz_sessions (id, created_at, lang, test, answers, scores) VALUES (?, ?, ?, ?, ?, ?)'
  )
    .bind(token, now, lang, test.slug, JSON.stringify(answers), JSON.stringify(scores))
    .run();

  return json({ token });
}

import { cleanAnswers, scoreAnswers } from '../_lib/scoring';
import { json, randomToken, type PageContext } from '../_lib/http';

/** POST /api/quiz — body: { answers: [{id, v}, ...] } → { token } */
export async function onRequestPost({ request, env }: PageContext): Promise<Response> {
  if (!env.DB) return json({ error: 'db_not_configured' }, 500);

  let body: { answers?: unknown } | null = null;
  try {
    body = (await request.json()) as { answers?: unknown };
  } catch {
    return json({ error: 'bad_json' }, 400);
  }

  const answers = cleanAnswers(body?.answers);
  const scores = scoreAnswers(answers);
  if (scores.answered.bigfive < 10 || scores.answered.career < 4) {
    return json({ error: 'not_enough_answers' }, 400);
  }

  const token = randomToken();
  const now = new Date().toISOString();
  await env.DB.prepare(
    'INSERT INTO quiz_sessions (id, created_at, lang, answers, scores) VALUES (?, ?, ?, ?, ?)'
  )
    .bind(token, now, 'en', JSON.stringify(answers), JSON.stringify(scores))
    .run();

  return json({ token });
}
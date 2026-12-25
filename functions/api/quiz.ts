import { cleanAnswers, scoreAnswers } from '../_lib/scoring';
import { cleanTestAnswers, minAnswersFor, scoreTest } from '../_lib/engine';
import { json, randomToken, type PageContext } from '../_lib/http';
import { getTest } from '../../src/data/tests/index';
import { isSiteLang } from '../../src/i18n/config';
import { ensureCommerceTables, recordPurchase, type CoupleRow } from '../_lib/commerce';

/** POST /api/quiz — body: { test?: string, answers: [{id, v}, ...] } → { token } */
export async function onRequestPost({ request, env }: PageContext): Promise<Response> {
  if (!env.DB) return json({ error: 'db_not_configured' }, 500);

  const body = (await request.json().catch(() => null)) as { test?: unknown; answers?: unknown; lang?: unknown; couple?: unknown } | null;
  if (!body) return json({ error: 'bad_json' }, 400);

  const slug = typeof body.test === 'string' && body.test.trim() ? body.test.trim() : 'career-fit';
  const test = getTest(slug);
  if (!test) return json({ error: 'unknown_test' }, 400);
  // Session language for the report; unknown values fall back to English.
  const lang = isSiteLang(body.lang) ? body.lang : 'en';
  const coupleToken = typeof body.couple === 'string' ? body.couple.trim() : '';

  let couplePack: CoupleRow | null = null;
  if (coupleToken) {
    await ensureCommerceTables(env);
    couplePack = await env.DB.prepare("SELECT * FROM couple_packs WHERE invite_token = ? AND status = 'invited'")
      .bind(coupleToken)
      .first<CoupleRow>();
    if (!couplePack || couplePack.test !== test.slug) return json({ error: 'couple_invalid' }, 400);
  }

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
  // Visitor metadata: IP + basic client/geo info (used to distinguish real visitors from our own tests).
  const h = request.headers;
  const cf = (request as Request & { cf?: Record<string, unknown> }).cf || {};
  const str = (v: unknown, max = 300) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
  const asnRaw = Number(cf.asn);
  const meta = {
    ip: str(h.get('cf-connecting-ip') || h.get('x-forwarded-for')?.split(',')[0]?.trim(), 64),
    userAgent: str(h.get('user-agent'), 400),
    referer: str(h.get('referer'), 400),
    acceptLanguage: str(h.get('accept-language'), 200),
    country: str(cf.country, 8),
    region: str(cf.region, 100),
    city: str(cf.city, 100),
    timezone: str(cf.timezone, 60),
    colo: str(cf.colo, 16),
    asn: Number.isFinite(asnRaw) && asnRaw > 0 ? asnRaw : null,
  };
  await env.DB.prepare(
    `INSERT INTO quiz_sessions
       (id, created_at, lang, test, answers, scores, ip, user_agent, referer, accept_language, country, region, city, timezone, colo, asn)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      token, now, lang, test.slug, JSON.stringify(answers), JSON.stringify(scores),
      meta.ip, meta.userAgent, meta.referer, meta.acceptLanguage,
      meta.country, meta.region, meta.city, meta.timezone, meta.colo, meta.asn
    )
    .run();

  if (couplePack) {
    const partnerEmail = couplePack.partner_email || null;
    await env.DB.prepare('UPDATE quiz_sessions SET paid = 1, paid_at = ?, email = COALESCE(?, email) WHERE id = ?')
      .bind(now, partnerEmail, token)
      .run();
    const upd = await env.DB.prepare(
      "UPDATE couple_packs SET partner_token = ?, status = 'completed', completed_at = ? WHERE buyer_token = ? AND invite_token = ? AND status != 'completed'"
    )
      .bind(token, now, couplePack.buyer_token, coupleToken)
      .run();
    if (Number(upd.meta?.changes ?? 0)) {
      await recordPurchase(env, { token, plan: 'couple', email: partnerEmail });
    }
    return json({ token, paid: true, couple: true });
  }

  return json({ token });
}

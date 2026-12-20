import { json, type PageContext, type SessionRow } from '../../_lib/http';
import { rankRoles, type Scores } from '../../_lib/scoring';
import { generateGenericReport, generateReport, REPORT_VERSION, type Report } from '../../_lib/report';
import { buildPreview, type GenericReport, type GenericScores } from '../../_lib/engine';
import { buildCareerPreview, localizeRankedRoles, testInfo } from '../../_lib/preview';
import { getLocalizedTest } from '../../../src/data/tests/localized';
import { isSiteLang } from '../../../src/i18n/config';
import { getEmailDelivery, scheduleReportEmail } from '../../_lib/deliver';

/** GET /api/report/:token — free preview when unpaid, full report when paid (generated on first view). */
type WaitCtx = PageContext & { waitUntil?: (p: Promise<unknown>) => void };

export async function onRequestGet(ctx: WaitCtx): Promise<Response> {
  const { params, env } = ctx;
  if (!env.DB) return json({ error: 'db_not_configured' }, 500);

  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  if (!token || token.length < 8 || token.length > 64) return json({ error: 'not_found' }, 404);

  const row = await env.DB.prepare('SELECT * FROM quiz_sessions WHERE id = ?').bind(token).first<SessionRow>();
  if (!row) return json({ error: 'not_found' }, 404);

  const lang = isSiteLang(row.lang) ? row.lang : 'en';
  // Localised definition for display; scoring still uses the English ids/dimensions.
  const test = getLocalizedTest(row.test || 'career-fit', lang);
  if (!test) return json({ error: 'not_found' }, 404);
  const info = testInfo(test);

  if (test.engine === 'career') {
    let scores: Scores;
    try {
      scores = JSON.parse(row.scores) as Scores;
    } catch {
      return json({ error: 'not_found' }, 404);
    }
    const ranked = localizeRankedRoles(rankRoles(scores), lang);
    const preview = buildCareerPreview(scores, ranked, lang);

    if (!row.paid) {
      return json({ token, paid: false, lang, test: info, preview });
    }

    let report: Report | null = null;
    if (row.report) {
      try {
        report = JSON.parse(row.report) as Report;
      } catch {
        report = null;
      }
    }
    if (!report || report.version !== REPORT_VERSION) {
      const gen = await generateReport(env, scores, ranked, lang);
      report = gen.report;
      await env.DB.prepare('UPDATE quiz_sessions SET report = ?, report_model = ? WHERE id = ?')
        .bind(JSON.stringify(report), gen.model, token)
        .run();
    }

    // Fallback delivery: if the webhook email failed (or never reached us), retry here.
    // Already-sent sessions are skipped inside deliverReportEmail, and this never blocks the response.
    if (row.email) scheduleReportEmail(ctx, env, token);
    const emailDelivery = await getEmailDelivery(env, token, row.email);

    return json({
      token,
      paid: true,
      lang,
      test: info,
      preview,
      scores,
      report,
      emailDelivery,
      more: ranked.slice(3, 5).map((r) => ({ title: r.title, fit: r.fit })),
    });
  }

  let scores: GenericScores;
  try {
    const parsed = JSON.parse(row.scores) as GenericScores;
    if (!parsed || typeof parsed !== 'object' || !parsed.dims || typeof parsed.dims !== 'object') {
      return json({ error: 'not_found' }, 404);
    }
    scores = parsed;
  } catch {
    return json({ error: 'not_found' }, 404);
  }
  const preview = buildPreview(test, scores);

  if (!row.paid) {
    return json({ token, paid: false, lang, test: info, preview });
  }

  let report: GenericReport | null = null;
  if (row.report) {
    try {
      report = JSON.parse(row.report) as GenericReport;
    } catch {
      report = null;
    }
  }
  if (!report) {
    const gen = await generateGenericReport(env, test, scores, lang);
    report = gen.report;
    await env.DB.prepare('UPDATE quiz_sessions SET report = ?, report_model = ? WHERE id = ?')
      .bind(JSON.stringify(report), gen.model, token)
      .run();
  }

  if (row.email) scheduleReportEmail(ctx, env, token);
  const emailDelivery = await getEmailDelivery(env, token, row.email);

  return json({ token, paid: true, lang, test: info, preview, scores, report, emailDelivery });
}

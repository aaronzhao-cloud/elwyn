import { json, type PageContext, type SessionRow } from '../../_lib/http';
import { rankRoles, type Scores } from '../../_lib/scoring';
import { generateGenericReport, generateReport, type Report } from '../../_lib/report';
import { buildPreview, type GenericReport, type GenericScores } from '../../_lib/engine';
import { buildCareerPreview, testInfo } from '../../_lib/preview';
import { getTest } from '../../../src/data/tests/index';

/** GET /api/report/:token — free preview when unpaid, full report when paid (generated on first view). */
export async function onRequestGet({ params, env }: PageContext): Promise<Response> {
  if (!env.DB) return json({ error: 'db_not_configured' }, 500);

  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  if (!token || token.length < 8 || token.length > 64) return json({ error: 'not_found' }, 404);

  const row = await env.DB.prepare('SELECT * FROM quiz_sessions WHERE id = ?').bind(token).first<SessionRow>();
  if (!row) return json({ error: 'not_found' }, 404);

  const test = getTest(row.test || 'career-fit');
  if (!test) return json({ error: 'not_found' }, 404);
  const info = testInfo(test);

  if (test.engine === 'career') {
    let scores: Scores;
    try {
      scores = JSON.parse(row.scores) as Scores;
    } catch {
      return json({ error: 'not_found' }, 404);
    }
    const ranked = rankRoles(scores);
    const preview = buildCareerPreview(scores, ranked);

    if (!row.paid) {
      return json({ token, paid: false, test: info, preview });
    }

    let report: Report | null = null;
    if (row.report) {
      try {
        report = JSON.parse(row.report) as Report;
      } catch {
        report = null;
      }
    }
    if (!report) {
      const gen = await generateReport(env, scores, ranked);
      report = gen.report;
      await env.DB.prepare('UPDATE quiz_sessions SET report = ?, report_model = ? WHERE id = ?')
        .bind(JSON.stringify(report), gen.model, token)
        .run();
    }

    return json({
      token,
      paid: true,
      test: info,
      preview,
      scores,
      report,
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
    return json({ token, paid: false, test: info, preview });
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
    const gen = await generateGenericReport(env, test, scores);
    report = gen.report;
    await env.DB.prepare('UPDATE quiz_sessions SET report = ?, report_model = ? WHERE id = ?')
      .bind(JSON.stringify(report), gen.model, token)
      .run();
  }

  return json({ token, paid: true, test: info, preview, scores, report });
}

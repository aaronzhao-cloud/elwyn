import { json, type PageContext, type SessionRow } from '../../_lib/http';
import { rankRoles, type Scores } from '../../_lib/scoring';
import { generateReport, type Report } from '../../_lib/report';

/** GET /api/report/:token — free preview when unpaid, full report when paid (generated on first view). */
export async function onRequestGet({ params, env }: PageContext): Promise<Response> {
  if (!env.DB) return json({ error: 'db_not_configured' }, 500);

  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  if (!token || token.length < 8 || token.length > 64) return json({ error: 'not_found' }, 404);

  const row = await env.DB.prepare('SELECT * FROM quiz_sessions WHERE id = ?').bind(token).first<SessionRow>();
  if (!row) return json({ error: 'not_found' }, 404);

  let scores: Scores;
  try {
    scores = JSON.parse(row.scores) as Scores;
  } catch {
    return json({ error: 'not_found' }, 404);
  }
  const ranked = rankRoles(scores);

  const preview = {
    bigfive: scores.bigfive,
    riasec: scores.riasec,
    top: ranked.slice(0, 1).map((r) => ({ title: r.title, fit: r.fit })),
  };

  if (!row.paid) {
    return json({ token, paid: false, preview });
  }

  let report: Report | null = null;
  if (row.report) {
    try {
      report = JSON.parse(row.report) as Report;
    } catch {
      report = null;
    }
  }
  let model = row.report_model || 'rules-v1';
  if (!report) {
    const gen = await generateReport(env, scores, ranked);
    report = gen.report;
    model = gen.model;
    await env.DB.prepare('UPDATE quiz_sessions SET report = ?, report_model = ? WHERE id = ?')
      .bind(JSON.stringify(report), model, token)
      .run();
  }

  return json({
    token,
    paid: true,
    scores,
    report,
    more: ranked.slice(3, 5).map((r) => ({ title: r.title, fit: r.fit })),
  });
}
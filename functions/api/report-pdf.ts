import { json, type PageContext, type SessionRow } from '../_lib/http';
import { ensurePaidReport, reportUrlFor, siteBase } from '../_lib/deliver';
import { buildPdfModel } from '../_lib/reportPdf';
import { renderReportPdf, siteFontLoader } from '../_lib/pdf';

/**
 * GET /api/report-pdf?token=...
 * Streams the paid report as a clean, server-rendered PDF (same file that is emailed)
 * so the "Download PDF" button does not depend on the browser's print dialog
 * (which adds date/URL headers and washes out colours).
 */
export async function onRequestGet({ request, env }: PageContext): Promise<Response> {
  if (!env.DB) return json({ error: 'db_not_configured' }, 500);
  const url = new URL(request.url);
  const token = (url.searchParams.get('token') || '').trim();
  if (!token || token.length < 8 || token.length > 64) return json({ error: 'not_found' }, 404);

  const row = await env.DB.prepare('SELECT * FROM quiz_sessions WHERE id = ?').bind(token).first<SessionRow>();
  if (!row) return json({ error: 'not_found' }, 404);
  if (!row.paid) return json({ error: 'not_paid' }, 402);

  const data = await ensurePaidReport(env, row);
  if (!data) return json({ error: 'not_found' }, 404);

  try {
    const site = siteBase(env);
    const reportUrl = reportUrlFor(site, data.lang, token);
    const model = buildPdfModel({
      lang: data.lang,
      test: data.test,
      report: data.report,
      isCareer: data.isCareer,
      generatedAt: new Date(),
      reportUrl,
    });
    const bytes = await renderReportPdf(model, data.lang, { loadFont: siteFontLoader(site) });
    // Copy into a plain ArrayBuffer so the response body type is unambiguous.
    const body = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(body).set(bytes);
    const slug = (data.test.slug || row.test || 'report').toString().replace(/[^a-z0-9-]/gi, '') || 'report';
    return new Response(body, {
      status: 200,
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': `attachment; filename="elwyn-report-${slug}-${data.lang}.pdf"`,
        'cache-control': 'private, no-store',
      },
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return json({ error: 'pdf_failed', detail: detail.slice(0, 300) }, 500);
  }
}

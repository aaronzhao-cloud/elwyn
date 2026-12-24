import type { Env, SessionRow } from './http.ts';
import { rankRoles, type Scores } from './scoring.ts';
import { generateGenericReport, generateReport, REPORT_VERSION, type Report } from './report.ts';
import { GENERIC_REPORT_VERSION, resolveResult, type GenericReport, type GenericScores } from './engine.ts';
import { localizeRankedRoles } from './preview.ts';
import { getLocalizedTest } from '../../src/data/tests/localized.ts';
import { isSiteLang, type SiteLang } from '../../src/i18n/config.ts';
import type { TestDef } from '../../src/data/tests/types.ts';
import { renderReportPdf, siteFontLoader, type FontLoader } from './pdf.ts';
import { buildPdfModel } from './reportPdf.ts';
import { buildReportEmail, sendResendEmail } from './mail.ts';

export type EmailStatus = 'sent' | 'skipped' | 'failed' | 'not_configured' | 'not_paid' | 'no_email' | 'no_report';

export interface DeliveryResult {
  status: EmailStatus;
  providerId?: string;
  error?: string;
}

export interface PaidReportData {
  lang: SiteLang;
  test: TestDef;
  isCareer: boolean;
  report: Report | GenericReport;
  scores: Scores | GenericScores;
  model: string;
}

const CREATE_TABLE_SQL = `CREATE TABLE IF NOT EXISTS report_emails (
  session_id TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  email TEXT,
  provider_id TEXT,
  error TEXT,
  attempts INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`;

// Remember that we tried to create the table in this isolate so we do not run DDL on every send.
let tableReady = false;

export async function ensureReportEmailsTable(env: Env): Promise<void> {
  if (tableReady) return;
  await env.DB.prepare(CREATE_TABLE_SQL).run();
  tableReady = true;
}

async function recordEmail(
  env: Env,
  token: string,
  status: string,
  email: string | null,
  providerId: string | null,
  error: string | null
): Promise<void> {
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO report_emails (session_id, status, email, provider_id, error, attempts, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?)
     ON CONFLICT(session_id) DO UPDATE SET
       status = excluded.status,
       email = COALESCE(excluded.email, report_emails.email),
       provider_id = COALESCE(excluded.provider_id, report_emails.provider_id),
       error = excluded.error,
       updated_at = excluded.updated_at`
  )
    .bind(token, status, email, providerId, error ? error.slice(0, 300) : null, now, now)
    .run();
}

function changedRows(res: { meta?: { changes?: number } } | undefined): number {
  return Number(res?.meta?.changes ?? 0);
}

/**
 * Atomically claims the right to send this session's email.
 * The webhook and the report page can both try to deliver at the same moment
 * (the page polls every 3s right after payment), so without a claim the buyer
 * could receive two identical emails. Returns false when another attempt already
 * holds the claim, or the email was sent.
 */
async function claimDelivery(env: Env, token: string, email: string): Promise<boolean> {
  const now = new Date().toISOString();
  const staleBefore = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  const retryAfter = new Date(Date.now() - 15 * 1000).toISOString();
  const inserted = await env.DB.prepare(
    `INSERT OR IGNORE INTO report_emails (session_id, status, email, provider_id, error, attempts, created_at, updated_at)
     VALUES (?, 'sending', ?, NULL, NULL, 1, ?, ?)`
  )
    .bind(token, email, now, now)
    .run();
  if (changedRows(inserted) > 0) return true;

  const updated = await env.DB.prepare(
    `UPDATE report_emails
        SET status = 'sending',
            email = COALESCE(?, email),
            error = NULL,
            attempts = attempts + 1,
            updated_at = ?
      WHERE session_id = ?
        AND (status = 'not_configured'
             OR (status = 'failed' AND updated_at < ?)
             OR (status = 'sending' AND updated_at < ?))`
  )
    .bind(email, now, token, retryAfter, staleBefore)
    .run();
  return changedRows(updated) > 0;
}

/**
 * Returns the full paid report for a session, generating + storing it on first use.
 * Returns null when the session's test/scores are unusable.
 */
export async function ensurePaidReport(env: Env, row: SessionRow): Promise<PaidReportData | null> {
  const lang: SiteLang = isSiteLang(row.lang) ? row.lang : 'en';
  const test = getLocalizedTest(row.test || 'career-fit', lang);
  if (!test) return null;

  if (test.engine === 'career') {
    let scores: Scores;
    try {
      scores = JSON.parse(row.scores) as Scores;
    } catch {
      return null;
    }
    const ranked = localizeRankedRoles(rankRoles(scores), lang);
    let report: Report | null = null;
    if (row.report) {
      try {
        report = JSON.parse(row.report) as Report;
      } catch {
        report = null;
      }
    }
    let model = row.report_model || 'stored';
    if (!report || report.version !== REPORT_VERSION) {
      const gen = await generateReport(env, scores, ranked, lang);
      report = gen.report;
      model = gen.model;
      await env.DB.prepare('UPDATE quiz_sessions SET report = ?, report_model = ? WHERE id = ?')
        .bind(JSON.stringify(report), model, row.id)
        .run();
    }
    return { lang, test, isCareer: true, report, scores, model };
  }

  let scores: GenericScores;
  try {
    const parsed = JSON.parse(row.scores) as GenericScores;
    if (!parsed || typeof parsed !== 'object' || !parsed.dims || typeof parsed.dims !== 'object') return null;
    scores = parsed;
  } catch {
    return null;
  }
  let report: GenericReport | null = null;
  if (row.report) {
    try {
      report = JSON.parse(row.report) as GenericReport;
    } catch {
      report = null;
    }
  }
  let model = row.report_model || 'stored';
  if (!report || report.version !== GENERIC_REPORT_VERSION) {
    const gen = await generateGenericReport(env, test, scores, lang);
    report = gen.report;
    model = gen.model;
    await env.DB.prepare('UPDATE quiz_sessions SET report = ?, report_model = ? WHERE id = ?')
      .bind(JSON.stringify(report), model, row.id)
      .run();
  }
  return { lang, test, isCareer: false, report, scores, model };
}

export function siteBase(env: Env): string {
  return (env.SITE_URL || 'https://elwyn.app').trim().replace(/\/+$/, '');
}

/** Public link to the online report in the user's language. */
export function reportUrlFor(site: string, lang: SiteLang, token: string): string {
  const prefix = lang === 'en' ? '' : `/${lang}`;
  return `${site.replace(/\/+$/, '')}${prefix}/report/?token=${encodeURIComponent(token)}`;
}

export interface DeliverOptions {
  /** Test seam: override where PDF fonts are loaded from (default: `${SITE_URL}/fonts/noto/...`). */
  loadFont?: FontLoader;
}

/**
 * Sends the "report is ready" email with the PDF attached, at most once per session.
 * Safe to call from the webhook and from the report page: a session that already has a
 * `sent` row is skipped, and any failure is recorded for a later retry.
 */
export async function deliverReportEmail(env: Env, token: string, opts: DeliverOptions = {}): Promise<DeliveryResult> {
  const row = await env.DB.prepare('SELECT * FROM quiz_sessions WHERE id = ?').bind(token).first<SessionRow>();
  if (!row) return { status: 'no_report', error: 'session_not_found' };
  if (!row.paid) return { status: 'not_paid' };
  const to = (row.email || '').trim();
  if (!to) return { status: 'no_email' };

  try {
    await ensureReportEmailsTable(env);
    const prev = await env.DB.prepare('SELECT status FROM report_emails WHERE session_id = ?')
      .bind(token)
      .first<{ status: string }>();
    if (prev?.status === 'sent') return { status: 'skipped' };

    if (!(env.RESEND_API_KEY || '').trim()) {
      await recordEmail(env, token, 'not_configured', to, null, 'RESEND_API_KEY missing');
      return { status: 'not_configured' };
    }

    if (!(await claimDelivery(env, token, to))) return { status: 'skipped' };

    const data = await ensurePaidReport(env, row);
    if (!data) {
      await recordEmail(env, token, 'failed', to, null, 'report_data_unavailable');
      return { status: 'failed', error: 'report_data_unavailable' };
    }

    const site = siteBase(env);
    const reportUrl = reportUrlFor(site, data.lang, token);
    const report = data.report;
    const resultName = data.isCareer
      ? (report as Report).roles?.[0]?.title || report.headline
      : resolveResult(data.test, data.scores as GenericScores).profile.name;

    const pdfModel = buildPdfModel({
      lang: data.lang,
      test: data.test,
      report,
      isCareer: data.isCareer,
      generatedAt: new Date(),
      reportUrl,
    });
    const pdfBytes = await renderReportPdf(pdfModel, data.lang, {
      loadFont: opts.loadFont || siteFontLoader(site),
    });

    const mail = buildReportEmail(data.lang, {
      testTitle: data.test.title,
      resultName,
      headline: report.headline,
      summary: report.summary,
      reportUrl,
      siteUrl: site,
    });

    const slug = (data.test.slug || row.test || 'report').toString();
    const sent = await sendResendEmail(env, {
      ...mail,
      to,
      attachments: [{ filename: `elwyn-report-${slug}-${data.lang}.pdf`, content: pdfBytes }],
    });

    if (sent.ok) {
      await recordEmail(env, token, 'sent', to, sent.providerId ?? null, null);
      return { status: 'sent', providerId: sent.providerId };
    }
    await recordEmail(env, token, 'failed', to, null, sent.error || 'send_failed');
    return { status: 'failed', error: sent.error };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    try {
      await recordEmail(env, token, 'failed', to, null, msg);
    } catch {
      /* never let bookkeeping break the caller */
    }
    return { status: 'failed', error: msg };
  }
}

/**
 * Fire-and-forget helper for request handlers: uses `waitUntil` when the runtime provides it,
 * otherwise starts the delivery without awaiting it (failures are swallowed + recorded).
 */
export function scheduleReportEmail(
  ctx: { waitUntil?: (p: Promise<unknown>) => void } | undefined,
  env: Env,
  token: string
): void {
  const job = deliverReportEmail(env, token).catch(() => undefined);
  if (ctx?.waitUntil) ctx.waitUntil(job);
}

/** Test helper: clears the per-isolate "table created" flag. */
export function __resetEmailTableFlag(): void {
  tableReady = false;
}

/** Masks an email address for display, e.g. 596725659@qq.com -> 5***9@qq.com. */
export function maskEmail(email: string): string {
  const trimmed = (email || '').trim();
  const at = trimmed.indexOf('@');
  if (at <= 0) return '***';
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  const tail = local.length > 2 ? local.slice(-1) : '';
  return `${local.slice(0, 1)}***${tail}@${domain}`;
}

export interface EmailDeliveryInfo {
  status: 'sent' | 'sending' | 'failed' | 'none';
  email: string | null;
}

/** Read-only view of the delivery state for the paid report page. Never throws. */
export async function getEmailDelivery(
  env: Env,
  token: string,
  fallbackEmail?: string | null
): Promise<EmailDeliveryInfo> {
  const raw = (fallbackEmail || '').trim();
  try {
    const r = await env.DB.prepare('SELECT status, email FROM report_emails WHERE session_id = ?')
      .bind(token)
      .first<{ status?: string; email?: string | null }>();
    const email = (r?.email || raw || '').trim();
    if (!email) return { status: 'none', email: null };
    if (r?.status === 'sent') return { status: 'sent', email: maskEmail(email) };
    if (r?.status === 'failed' || r?.status === 'not_configured') return { status: 'failed', email: maskEmail(email) };
    return { status: 'sending', email: maskEmail(email) };
  } catch {
    return raw ? { status: 'sending', email: maskEmail(raw) } : { status: 'none', email: null };
  }
}

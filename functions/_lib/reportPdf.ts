import { HTML_LANG, type SiteLang } from '../../src/i18n/config.ts';
import { getMessages } from '../../src/i18n/messages/index.ts';
import type { TestDef } from '../../src/data/tests/types.ts';
import type { GenericReport } from './engine.ts';
import type { Report } from './report.ts';
import type { PdfReportModel } from './pdf.ts';

function fill(tpl: string, vars: Record<string, string | number>): string {
  return tpl.replace(/\{(\w+)\}/g, (_, key: string) => (key in vars ? String(vars[key]) : `{${key}}`));
}

/** Flattens a flexible AI block into the PDF section shape (table/prompts become readable lines). */
function pdfBlock(b: { title: string; kind?: string; paragraphs?: string[]; bullets?: string[]; headers?: string[]; rows?: string[][]; note?: string }) {
  if (b.kind === 'table' && b.headers?.length && b.rows?.length) {
    const lines = [b.headers.join(' · '), ...b.rows.map((r) => r.join(' · '))];
    return { title: b.title, note: b.note, bullets: lines };
  }
  return { title: b.title, note: b.note, paragraphs: b.paragraphs, bullets: b.bullets };
}

function formatDate(date: Date, lang: SiteLang): string {
  try {
    return new Intl.DateTimeFormat(HTML_LANG[lang], { dateStyle: 'long' }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export interface BuildPdfModelOptions {
  lang: SiteLang;
  test: TestDef;
  report: Report | GenericReport;
  isCareer: boolean;
  generatedAt?: Date;
  /** Public link to the online report (printed in the footer). */
  reportUrl?: string;
}

/** Turns a paid report into the neutral model the PDF writer lays out. */
export function buildPdfModel(opts: BuildPdfModelOptions): PdfReportModel {
  const { lang, test, report, isCareer } = opts;
  const ui = getMessages(lang).report;
  const date = formatDate(opts.generatedAt ?? new Date(), lang);
  const meta = `${test.title} · ${date}`;

  if (isCareer) {
    const r = report as Report;
    return {
      eyebrow: ui.paidEyebrow,
      title: r.headline,
      meta,
      summary: r.summary,
      sections: [
        ...(r.roles ?? []).map((role) => ({
          title: role.title,
          note: fill(ui.match, { fit: role.fit }),
          paragraphs: [role.why],
          children: [
            { label: ui.strengths, bullets: role.strengths ?? [] },
            { label: ui.gaps, bullets: role.gaps ?? [] },
            {
              label: ui.plan,
              bullets: (role.plan ?? []).map((p) => `${fill(ui.month, { n: p.month })}: ${p.focus}`),
            },
          ],
        })),
        ...(r.blocks ?? []).map(pdfBlock),
      ],
      disclaimer: r.disclaimer,
      footerLines: opts.reportUrl ? [opts.reportUrl] : undefined,
    };
  }

  const g = report as GenericReport;
  return {
    eyebrow: test.title,
    title: g.headline,
    meta,
    summary: g.summary,
    sections: (g.blocks ?? []).map(pdfBlock),
    disclaimer: g.disclaimer,
    footerLines: opts.reportUrl ? [opts.reportUrl] : undefined,
  };
}

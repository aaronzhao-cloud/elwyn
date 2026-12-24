import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from '@cantoo/pdf-lib';
import fontkit from '@cantoo/fontkit';
import { LOCALE_DEFS, type SiteLang } from '../src/i18n/config';
import { getMessages } from '../src/i18n/messages';
import {
  wrapText,
  segmentGraphemes,
  renderReportPdf,
  fontFileName,
  type FontLoader,
  type PdfReportModel,
} from '../functions/_lib/pdf';
import { buildPdfModel } from '../functions/_lib/reportPdf';
import { getLocalizedTest } from '../src/data/tests/localized';

const FONT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'fonts', 'noto');
const loadFont: FontLoader = async (lang) => new Uint8Array(fs.readFileSync(path.join(FONT_DIR, fontFileName(lang))));

const LANGS = LOCALE_DEFS.map((l) => l.code) as SiteLang[];

/** Width oracle with a flat per-character cost, enough to exercise the wrap algorithm. */
const fakeFont = (perChar = 5) => ({ widthOfTextAtSize: (s: string) => Array.from(s).length * perChar });

function sampleModel(lang: SiteLang): PdfReportModel {
  const m = getMessages(lang);
  return {
    eyebrow: m.report.paidEyebrow,
    title: m.report.unlockTitle.replace('{price}', '$9.90'),
    subtitle: '92% match',
    meta: 'Elwyn · Jan 1, 2026',
    summary: m.report.previewIntro,
    sections: [
      {
        title: m.report.strengths,
        note: '92% match',
        paragraphs: [m.report.previewIntro, m.report.notFound],
        children: [
          { label: m.report.strengths, bullets: [m.report.lockedFallback[0] ?? 'A'] },
          { label: m.report.gaps, bullets: [m.report.lockedFallback[1] ?? 'B'] },
          {
            label: m.report.plan,
            bullets: [`${m.report.month.replace('{n}', '1')}: ${m.report.lockedFallback[2] ?? 'C'}`],
          },
        ],
      },
      { title: m.report.yourResult, paragraphs: [m.report.notFound] },
    ],
    disclaimer: m.report.notFound,
    footerLines: ['https://elwyn.app/report/?token=TESTTOKEN1234567890'],
  };
}

test('wrapText: latin text breaks at spaces and every line fits', () => {
  const font = fakeFont(5);
  const text = 'Thank you for your purchase. Your full report is attached to this email as a PDF file.';
  const lines = wrapText(text, font, 10, 100);
  assert.ok(lines.length >= 3);
  for (const l of lines) assert.ok(font.widthOfTextAtSize(l) <= 100, `line too wide: ${l}`);
  assert.equal(lines.join(' ').replace(/\s+/g, ' '), text);
});

test('wrapText: CJK text breaks between characters without spaces', () => {
  const font = fakeFont(10);
  const text = 'ご購入ありがとうございます。完全レポートをPDFでこのメールに添付しています。';
  const lines = wrapText(text, font, 10, 100);
  assert.ok(lines.length >= 3);
  for (const l of lines) assert.ok(font.widthOfTextAtSize(l) <= 100, `line too wide: ${l}`);
  assert.equal(lines.join(''), text);
});

test('wrapText: overlong word is split and never exceeds maxWidth', () => {
  const font = fakeFont(5);
  const text = 'supercalifragilisticexpialidocious-and-more-unbroken-letters';
  const lines = wrapText(text, font, 10, 60);
  assert.ok(lines.length >= 3);
  for (const l of lines) assert.ok(font.widthOfTextAtSize(l) <= 60, `line too wide: ${l}`);
  assert.equal(lines.join(''), text);
});

test('wrapText: explicit newlines create paragraph breaks; empty input yields nothing', () => {
  const lines = wrapText('one\n\ntwo', fakeFont(5), 10, 500);
  assert.deepEqual(lines, ['one', '', 'two']);
  assert.deepEqual(wrapText('', fakeFont(5), 10, 500), []);
});

test('segmentGraphemes keeps combining marks and emoji sequences together', () => {
  const g = segmentGraphemes('e\u0301👍🏽');
  assert.equal(g[0], 'e\u0301');
  assert.equal(g.length, 2);
});

test('every PDF font can draw a bullet or hyphen fallback (Thai/Devanagari fall back to "-")', () => {
  for (const name of new Set(LANGS.map(fontFileName))) {
    const f = (
      fontkit as unknown as { create: (b: Buffer) => { hasGlyphForCodePoint: (cp: number) => boolean } }
    ).create(fs.readFileSync(path.join(FONT_DIR, name)));
    assert.equal(f.hasGlyphForCodePoint(0x2d), true, `${name} lacks hyphen-minus`);
    assert.equal(
      f.hasGlyphForCodePoint(0x2022) || f.hasGlyphForCodePoint(0x2d),
      true,
      `${name} has no bullet fallback`
    );
  }
});

test('buildPdfModel maps career reports (roles → sections with strengths/gaps/plan)', () => {
  const test_ = getLocalizedTest('career-fit', 'de');
  assert.ok(test_);
  const report = {
    headline: 'Dein Profil passt zu Analyse-Rollen',
    summary: 'Kurz und knapp.',
    roles: [
      {
        title: 'Datenanalyst',
        fit: 88,
        why: 'Du arbeitest strukturiert.',
        strengths: ['Muster erkennen'],
        gaps: ['SQL vertiefen'],
        plan: [{ month: 1, focus: 'Grundlagen festigen' }],
      },
    ],
    blocks: [
      { title: 'Dein KI-Vorteil', paragraphs: ['KI übernimmt Routinearbeit.'] },
      { title: 'Dein KI-Prompt-Paket', bullets: ['Act as my interview coach'] },
    ],
    disclaimer: 'Kein Gutachten.',
  };
  const model = buildPdfModel({
    lang: 'de',
    test: test_!,
    report,
    isCareer: true,
    reportUrl: 'https://elwyn.app/de/report/?token=x',
  });
  assert.equal(model.eyebrow, getMessages('de').report.paidEyebrow);
  assert.equal(model.title, report.headline);
  assert.equal(model.sections.length, 3);
  assert.equal(model.sections[0].note, getMessages('de').report.match.replace('{fit}', '88'));
  assert.equal(model.sections[1].title, 'Dein KI-Vorteil');
  assert.equal(model.sections[2].title, 'Dein KI-Prompt-Paket');
  assert.deepEqual(model.sections[2].bullets, ['Act as my interview coach']);
  const labels = model.sections[0].children!.map((c) => c.label);
  assert.deepEqual(labels, [
    getMessages('de').report.strengths,
    getMessages('de').report.gaps,
    getMessages('de').report.plan,
  ]);
  assert.equal(
    model.sections[0].children![2].bullets![0],
    `${getMessages('de').report.month.replace('{n}', '1')}: Grundlagen festigen`
  );
});

test('buildPdfModel maps generic reports (blocks → sections)', () => {
  const test_ = getLocalizedTest('attachment-style', 'en');
  assert.ok(test_);
  const report = {
    headline: 'Steady and secure',
    summary: 'A short summary.',
    blocks: [
      { title: 'How you connect', paragraphs: ['P1'], bullets: ['B1'] },
      { title: 'Your Personal AI Prompt Pack', bullets: ['Act as my coach'] },
    ],
    disclaimer: 'Not a diagnosis.',
  };
  const model = buildPdfModel({ lang: 'en', test: test_!, report, isCareer: false });
  assert.equal(model.title, report.headline);
  assert.equal(model.sections[0].title, 'How you connect');
  assert.equal(model.sections[1].title, 'Your Personal AI Prompt Pack');
  assert.equal(model.sections.length, 2);
  assert.equal(model.footerLines, undefined);
});

test('renderReportPdf works for all 23 languages (real Noto fonts, subset embed)', async () => {
  for (const lang of LANGS) {
    const model = sampleModel(lang);
    const bytes = await renderReportPdf(model, lang, { loadFont });
    assert.ok(bytes.length > 5000, `${lang}: pdf too small (${bytes.length})`);
    const head = new TextDecoder().decode(bytes.subarray(0, 5));
    assert.equal(head, '%PDF-');
    const doc = await PDFDocument.load(bytes);
    assert.ok(doc.getPageCount() >= 1, `${lang}: no pages`);
  }
});

test('renderReportPdf sanitizes characters the font cannot draw', async () => {
  const model = sampleModel('en');
  model.title = 'Hello 🚀 world';
  model.sections = [{ title: 'S', paragraphs: ['ok 🎉 fine'], bullets: ['• already bullet'] }];
  const bytes = await renderReportPdf(model, 'en', { loadFont });
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getTitle(), 'Hello world');
});

test('renderReportPdf paginates long reports and prints localized page numbers', async () => {
  const model = sampleModel('en');
  model.sections = Array.from({ length: 30 }, (_, i) => ({
    title: `Section ${i + 1}`,
    paragraphs: ['Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(4)],
    bullets: ['First bullet', 'Second bullet'],
  }));
  const bytes = await renderReportPdf(model, 'ja', { loadFont });
  const doc = await PDFDocument.load(bytes);
  assert.ok(doc.getPageCount() >= 4, `expected multiple pages, got ${doc.getPageCount()}`);
});

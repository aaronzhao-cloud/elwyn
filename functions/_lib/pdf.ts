import { PDFDocument, rgb, type PDFFont, type PDFPage } from '@cantoo/pdf-lib';
import fontkit from '@cantoo/fontkit';
import type { SiteLang } from '../../src/i18n/config.ts';
import { getMessages } from '../../src/i18n/messages/index.ts';

/** Font files live in public/fonts/noto/ (all SIL OFL 1.1) and are fetched at runtime. */
export const PDF_FONT_DIR = '/fonts/noto';

export function fontFileName(lang: SiteLang): string {
  switch (lang) {
    case 'ja':
      return 'NotoSansJP-Regular.ttf';
    case 'ko':
      return 'NotoSansKR-Regular.ttf';
    case 'th':
      return 'NotoSansThai-Regular.ttf';
    case 'hi':
      return 'NotoSansDevanagari-Regular.ttf';
    default:
      return 'NotoSans-Regular.ttf';
  }
}

export type FontLoader = (lang: SiteLang) => Promise<ArrayBuffer | Uint8Array>;

const fontCache = new Map<string, ArrayBuffer>();

/** Loads the Noto font for `lang` from the site's own static assets (cached per isolate). */
export function siteFontLoader(site: string): FontLoader {
  const base = site.trim().replace(/\/+$/, '');
  return async (lang) => {
    const url = `${base}${PDF_FONT_DIR}/${fontFileName(lang)}`;
    const hit = fontCache.get(url);
    if (hit) return hit;
    const res = await fetch(url, { headers: { 'user-agent': 'Elwyn/1.0 (+https://elwyn.app)' } });
    if (!res.ok) throw new Error(`font_fetch_failed_${res.status}`);
    const buf = await res.arrayBuffer();
    fontCache.set(url, buf);
    return buf;
  };
}

export interface PdfChildSection {
  label: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface PdfSection {
  title: string;
  /** Optional short line under the heading (e.g. "82% match"). */
  note?: string;
  paragraphs?: string[];
  bullets?: string[];
  children?: PdfChildSection[];
}

/** Everything the PDF writer needs; built from a paid report + localized test copy. */
export interface PdfReportModel {
  eyebrow: string;
  title: string;
  subtitle?: string;
  meta?: string;
  summary?: string;
  sections: PdfSection[];
  disclaimer?: string;
  footerLines?: string[];
}

interface TextWidth {
  widthOfTextAtSize(text: string, size: number): number;
}

const NO_SPACE_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u;
const CLOSING_PUNCT = /^[。、，．！？：；）】」』》〉・ー…]$/u;
const COMBINING_MARK = /^\p{M}$/u;

/** Splits text into user-perceived characters when Intl.Segmenter is available. */
export function segmentGraphemes(text: string): string[] {
  try {
    const Seg = (
      Intl as unknown as {
        Segmenter?: new (
          l: string,
          o: { granularity: string }
        ) => { segment(s: string): Iterable<{ segment: string }> };
      }
    ).Segmenter;
    if (Seg) return Array.from(new Seg('en', { granularity: 'grapheme' }).segment(text), (x) => x.segment);
  } catch {
    /* fall through to the simple fallback */
  }
  const out: string[] = [];
  for (const ch of Array.from(text)) {
    if (COMBINING_MARK.test(ch) && out.length) out[out.length - 1] += ch;
    else out.push(ch);
  }
  return out;
}

function tokenize(para: string): string[] {
  const out: string[] = [];
  let word = '';
  const flush = () => {
    if (word) {
      out.push(word);
      word = '';
    }
  };
  for (const g of segmentGraphemes(para)) {
    if (/^\s+$/u.test(g)) {
      flush();
      out.push(' ');
    } else if (NO_SPACE_SCRIPT.test(g)) {
      flush();
      out.push(g);
    } else if (CLOSING_PUNCT.test(g) && out.length && out[out.length - 1] !== ' ') {
      out[out.length - 1] += g;
    } else {
      word += g;
    }
  }
  flush();
  return out;
}

/**
 * Word-wraps `text` to `maxWidth`. Latin text breaks at spaces; CJK/Thai text may break
 * between characters; words longer than a whole line are split by grapheme.
 */
export function wrapText(text: string, width: TextWidth, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  const fits = (s: string) => width.widthOfTextAtSize(s, size) <= maxWidth;
  for (const para of String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')) {
    if (!para.trim()) {
      if (lines.length) lines.push('');
      continue;
    }
    let line = '';
    const flush = () => {
      lines.push(line.replace(/\s+$/u, ''));
      line = '';
    };
    for (const tok of tokenize(para)) {
      if (tok === ' ') {
        if (!line) continue;
        if (fits(line + ' ')) line += ' ';
        else flush();
        continue;
      }
      if (fits(line + tok)) {
        line += tok;
        continue;
      }
      if (line.trim()) flush();
      if (fits(tok)) {
        line = tok;
        continue;
      }
      let cur = '';
      for (const g of segmentGraphemes(tok)) {
        if (cur && !fits(cur + g)) {
          lines.push(cur);
          cur = '';
        }
        cur += g;
      }
      line = cur;
    }
    if (line.trim()) lines.push(line.replace(/\s+$/u, ''));
  }
  return lines;
}

/** Removes characters the embedded font cannot draw (emoji etc.) so the PDF has no blank boxes. */
function sanitize(text: string, hasGlyph: (cp: number) => boolean): string {
  let out = '';
  for (const ch of Array.from(String(text ?? ''))) {
    if (ch === '\n' || ch === '\t') {
      out += ch;
      continue;
    }
    if (/^\s$/u.test(ch)) {
      out += ' ';
      continue;
    }
    const cp = ch.codePointAt(0) ?? 0;
    if (cp < 32) continue;
    out += hasGlyph(cp) ? ch : '';
  }
  return out.replace(/[ \t]+/g, ' ');
}

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 50;
const BOTTOM = 64;
const CONTENT_W = PAGE_W - MARGIN * 2;

const INK = rgb(0.07, 0.09, 0.15);
const MUTED = rgb(0.42, 0.45, 0.5);
const ACCENT = rgb(0.145, 0.39, 0.92);
const RULE = rgb(0.88, 0.9, 0.93);
const SOFT = rgb(0.95, 0.97, 1);

export interface RenderPdfOptions {
  /** Where to get the font bytes (tests read from disk; production fetches from the site). */
  loadFont: FontLoader;
  generatedAt?: Date;
}

/** Renders a full paid report as an A4 PDF in the user's language. */
export async function renderReportPdf(
  model: PdfReportModel,
  lang: SiteLang,
  opts: RenderPdfOptions
): Promise<Uint8Array> {
  const fontBytes = await opts.loadFont(lang);
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font: PDFFont = await doc.embedFont(fontBytes as ArrayBuffer, { subset: true });
  const clean = (s: string | undefined) => sanitize(s ?? '', (cp) => fontHasGlyph(font, cp));

  doc.setTitle(clean(model.title) || 'Elwyn report');
  doc.setAuthor('Elwyn');
  doc.setSubject(clean(model.eyebrow));
  doc.setCreator('Elwyn');
  doc.setProducer('Elwyn');
  doc.setCreationDate(opts.generatedAt ?? new Date());

  let page: PDFPage = doc.addPage([PAGE_W, PAGE_H]);
  let y = 0;

  const draw = (text: string, x: number, baseline: number, size: number, color = INK, f: PDFFont = font) => {
    if (!text) return;
    page.drawText(text, { x, y: baseline, size, font: f, color });
  };

  const newPage = () => {
    page = doc.addPage([PAGE_W, PAGE_H]);
    draw('Elwyn', MARGIN, PAGE_H - MARGIN + 6, 9, ACCENT);
    page.drawLine({
      start: { x: MARGIN, y: PAGE_H - MARGIN - 2 },
      end: { x: PAGE_W - MARGIN, y: PAGE_H - MARGIN - 2 },
      thickness: 0.6,
      color: RULE,
    });
    y = PAGE_H - MARGIN - 22;
  };

  const ensure = (needed: number) => {
    if (y - needed < BOTTOM) newPage();
  };

  /** Draws wrapped text and advances y. Returns the number of lines drawn. */
  const paragraph = (
    text: string,
    size: number,
    leading: number,
    x: number,
    maxWidth: number,
    color = INK,
    gapAfter = 8
  ) => {
    const lines = wrapText(clean(text), font, size, maxWidth);
    for (const line of lines) {
      ensure(leading);
      if (line) draw(line, x, y, size, color);
      y -= leading;
    }
    y -= gapAfter;
    return lines.length;
  };

  const bullets = (items: string[], x: number, size = 10.5, leading = 15.5) => {
    const hasBullet = fontHasGlyph(font, 0x2022);
    const prefix = hasBullet ? '•  ' : '-  ';
    const indent = 13;
    for (const item of items ?? []) {
      const text = clean(item);
      if (!text) continue;
      const lines = wrapText(text, font, size, CONTENT_W - indent - (x - MARGIN));
      for (let i = 0; i < lines.length; i++) {
        ensure(leading);
        if (i === 0) draw(prefix, x, y, size, ACCENT);
        draw(lines[i], x + indent, y, size, INK);
        y -= leading;
      }
      y -= 3;
    }
    y -= 4;
  };

  const firstPageHeader = () => {
    draw('Elwyn', MARGIN, PAGE_H - MARGIN, 12, ACCENT);
    y = PAGE_H - MARGIN - 30;

    if (model.eyebrow) {
      for (const line of wrapText(clean(model.eyebrow), font, 9.5, CONTENT_W)) {
        draw(line, MARGIN, y, 9.5, MUTED);
        y -= 13;
      }
      y -= 4;
    }

    const titleLines = wrapText(clean(model.title), font, 21, CONTENT_W);
    for (const line of titleLines) {
      ensure(27);
      draw(line, MARGIN, y, 21, INK);
      y -= 26;
    }
    y -= 2;

    if (model.subtitle) {
      for (const line of wrapText(clean(model.subtitle), font, 12, CONTENT_W)) {
        ensure(17);
        draw(line, MARGIN, y, 12, ACCENT);
        y -= 16.5;
      }
    }
    if (model.meta) {
      y -= 2;
      for (const line of wrapText(clean(model.meta), font, 9, CONTENT_W)) {
        draw(line, MARGIN, y, 9, MUTED);
        y -= 12;
      }
    }
    y -= 6;
    page.drawLine({
      start: { x: MARGIN, y: y + 4 },
      end: { x: PAGE_W - MARGIN, y: y + 4 },
      thickness: 0.8,
      color: RULE,
    });
    y -= 14;
  };

  const sectionHeading = (text: string, size: number, color: typeof INK, x = MARGIN, maxWidth = CONTENT_W) => {
    const lines = wrapText(clean(text), font, size, maxWidth);
    for (const line of lines) {
      ensure(size + 6);
      draw(line, x, y, size, color);
      y -= size + 7;
    }
    return lines.length;
  };

  const renderSectionBody = (s: { paragraphs?: string[]; bullets?: string[] }, x = MARGIN) => {
    for (const p of s.paragraphs ?? []) paragraph(p, 10.5, 15.5, x, CONTENT_W - (x - MARGIN), INK, 6);
    if (s.bullets?.length) bullets(s.bullets, x);
    y -= 4;
  };

  firstPageHeader();

  if (model.summary) {
    const summaryText = clean(model.summary);
    const lines = wrapText(summaryText, font, 10.5, CONTENT_W - 24);
    const boxH = lines.length * 15.5 + 18;
    // Keep the summary box on one page when it fits on a page.
    if (boxH < PAGE_H - MARGIN - BOTTOM) ensure(boxH);
    const top = y + 10;
    page.drawRectangle({ x: MARGIN, y: top - boxH, width: CONTENT_W, height: boxH, color: SOFT });
    page.drawRectangle({ x: MARGIN, y: top - boxH, width: 3, height: boxH, color: ACCENT });
    const saved = y;
    y = top - 16;
    for (const line of lines) {
      draw(line, MARGIN + 14, y, 10.5, INK);
      y -= 15.5;
    }
    y = Math.min(saved, top - boxH - 16);
  }

  /** Minimum vertical space to keep a heading together with its opening lines. */
  const keepHeight = (text: string, size: number, leading: number, body?: string) => {
    const titleLines = Math.min(2, wrapText(clean(text), font, size, CONTENT_W).length);
    const bodyLines = body ? Math.min(2, wrapText(clean(body), font, 10.5, CONTENT_W - 13).length) : 0;
    return titleLines * leading + bodyLines * 15.5 + 10;
  };

  for (const section of model.sections) {
    const openPara = (section.paragraphs ?? [])[0] || (section.bullets ?? [])[0] || '';
    const minKeep = keepHeight(section.title, 14, 21, openPara) + (section.note ? 17 : 0);
    if (minKeep < PAGE_H - MARGIN - BOTTOM) ensure(minKeep);
    sectionHeading(section.title, 14, INK);
    if (section.note) {
      for (const line of wrapText(clean(section.note), font, 10, CONTENT_W)) {
        ensure(14);
        draw(line, MARGIN, y, 10, ACCENT);
        y -= 14;
      }
      y -= 3;
    }
    renderSectionBody(section);

    for (const child of section.children ?? []) {
      const first = (child.paragraphs ?? [])[0] || (child.bullets ?? [])[0] || '';
      const minChild = keepHeight(child.label, 11, 18, first);
      if (minChild < PAGE_H - MARGIN - BOTTOM) ensure(minChild);
      sectionHeading(child.label, 11, ACCENT, MARGIN);
      y -= 1;
      renderSectionBody(child);
    }
  }

  if (model.disclaimer) {
    ensure(40);
    page.drawLine({
      start: { x: MARGIN, y: y + 6 },
      end: { x: PAGE_W - MARGIN, y: y + 6 },
      thickness: 0.6,
      color: RULE,
    });
    y -= 8;
    paragraph(model.disclaimer, 8.5, 12, MARGIN, CONTENT_W, MUTED, 4);
  }

  // Footer on every page: report link (if any) + localized "Page n of total".
  const total = doc.getPageCount();
  const pageTpl = getMessages(lang).pdf.page;
  for (let i = 0; i < total; i++) {
    const p = doc.getPage(i);
    const footerY = 36;
    p.drawLine({
      start: { x: MARGIN, y: footerY + 14 },
      end: { x: PAGE_W - MARGIN, y: footerY + 14 },
      thickness: 0.6,
      color: RULE,
    });
    const label = pageTpl.replace('{n}', String(i + 1)).replace('{total}', String(total));
    const labelW = font.widthOfTextAtSize(label, 8);
    p.drawText(label, { x: PAGE_W - MARGIN - labelW, y: footerY, size: 8, font, color: MUTED });
    const left = clean(model.footerLines?.[0] || '');
    if (left) {
      const maxLeftW = CONTENT_W - labelW - 16;
      // Shrink long links by truncating rather than wrapping into the footer margin.
      let text = left;
      while (text.length > 1 && font.widthOfTextAtSize(text, 8) > maxLeftW) text = text.slice(0, -1);
      if (text !== left && text.length > 3) text = `${text.slice(0, -3)}...`;
      p.drawText(text, { x: MARGIN, y: footerY, size: 8, font, color: MUTED });
    }
  }

  return doc.save();
}

/** Reads glyph coverage from the fontkit font pdf-lib created internally. */
function fontHasGlyph(font: PDFFont, codePoint: number): boolean {
  try {
    const fk = (font as unknown as { embedder?: { font?: { hasGlyphForCodePoint?: (cp: number) => boolean } } })
      .embedder?.font;
    if (fk?.hasGlyphForCodePoint) return fk.hasGlyphForCodePoint(codePoint);
  } catch {
    /* fall back to assuming coverage */
  }
  return true;
}

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

test('analytics: GA4 measurement ID is configured in config.yaml', () => {
  const yaml = read('src/config.yaml');
  const m = /googleAnalytics:\s*\n\s*id:\s*['"]?([^'"\n#]+)['"]?/.exec(yaml);
  assert.ok(m, 'googleAnalytics.id should exist');
  assert.match(m![1].trim(), /^G-[A-Z0-9]{6,}$/, 'GA4 ID should look like G-XXXXXXX');
});

test('analytics: Analytics.astro prefers PUBLIC_GA_ID env and falls back to config (consent-gated v54)', () => {
  const src = read('src/components/common/Analytics.astro');
  assert.match(src, /import\.meta\.env\.PUBLIC_GA_ID/);
  // v54: 不直出 gtag.js；默认 denied，同意后由 /cookie-consent.js 动态加载并 config(content_group)
  assert.doesNotMatch(src, /<script[^>]+src=[^>]*googletagmanager\.com\/gtag\/js/);
  assert.match(src, /gtag\('consent',\s*'default'/);
  assert.match(src, /analytics_storage:\s*'denied'/);
  assert.ok(src.includes('window.__AV_GA4__ = d'));
  assert.ok(src.includes('window.__AV_GA_GROUP__ = type'));
  assert.match(src, /\/cookie-consent\.js\?v=\d+/);
  const consent = read('public/cookie-consent.js');
  assert.match(consent, /googletagmanager\.com\/gtag\/js\?id=/);
  assert.ok(consent.includes('content_group: group'));
  // Partytown runtime is off: tagging scripts text/partytown would stop Google Tag from ever loading.
  assert.doesNotMatch(src, /['"]text\/partytown['"]/);
});

test('analytics: key funnel events are wired in quiz and report pages', () => {
  const quiz = read('src/components/QuizRunner.astro');
  const report = read('src/components/pages/ReportView.astro');
  for (const ev of ['quiz_start', 'quiz_complete']) {
    assert.ok(quiz.includes(`track('${ev}'`), `QuizRunner.astro should track ${ev}`);
  }
  for (const ev of ['report_preview_view', 'report_paid_view', 'begin_checkout']) {
    assert.ok(report.includes(`track('${ev}'`), `report.astro should track ${ev}`);
  }
});

test('analytics: quiz funnel tracks view, resume, progress milestones, abandon, errors and language', () => {
  const quiz = read('src/components/QuizRunner.astro');
  for (const ev of [
    'quiz_view',
    'quiz_resume',
    'quiz_start',
    'quiz_progress',
    'quiz_abandon',
    'quiz_complete',
    'quiz_submit_error',
    'quiz_restart',
  ]) {
    assert.ok(quiz.includes(`'${ev}'`), `QuizRunner.astro should track ${ev}`);
  }
  assert.match(quiz, /const lang = bank\.lang \|\| 'en'/);
  assert.match(quiz, /lang,\s*$/m);
  assert.match(quiz, /visibilitychange/);
  assert.match(quiz, /pagehide/);
});

test('analytics: report funnel tracks checkout, purchase, errors, pdf and retake with lang', () => {
  const report = read('src/components/pages/ReportView.astro');
  for (const ev of [
    'report_preview_view',
    'report_paid_view',
    'begin_checkout',
    'checkout_redirect',
    'checkout_error',
    'checkout_already_paid',
    'purchase',
    'pdf_download_click',
    'retake_click',
    'report_load_error',
  ]) {
    assert.ok(report.includes(ev), `ReportView.astro should track ${ev}`);
  }
  assert.ok(report.includes('trackOnce('), 'purchase must be deduplicated per token');
  assert.match(report, /lang: UI\.lang/);
  assert.ok(report.includes("import { track, trackOnce } from '~/utils/track'"));
});

test('analytics: link clicks, CTA clicks and language switches are tracked globally with lang', () => {
  const layout = read('src/layouts/PageLayout.astro');
  for (const ev of ['test_start_click', 'test_detail_click', 'language_switch']) {
    assert.ok(layout.includes(`'${ev}'`), `PageLayout.astro should track ${ev}`);
  }
  assert.ok(layout.includes('data-track'));
  assert.ok(layout.includes('dataset.track'));
  const sample = read('src/components/pages/SampleReportView.astro');
  assert.ok(sample.includes('data-track="sample_cta_click"'));
  const helper = read('src/utils/track.ts');
  assert.ok(helper.includes('export function track('));
  assert.ok(helper.includes('export function trackOnce('));
  const ga = read('src/components/common/Analytics.astro');
  assert.ok(ga.includes('site_language'));
});

test('analytics: GA4 content_group is derived from the path (language prefix ignored)', () => {
  const ga = read('src/components/common/Analytics.astro');
  // v54: 初始分组经 __AV_GA_GROUP__ 交给 /cookie-consent.js 做 config；Spa 切换走 gtag('set', { content_group: next })
  assert.match(ga, /__AV_GA_GROUP__\s*=\s*type/);
  assert.match(ga, /content_group:\s*next/);
  for (const frag of [
    "return 'home'",
    "return 'tests'",
    "return 'test'",
    "return 'quiz'",
    "return 'report'",
    "return 'guide'",
    "return 'page'",
  ]) {
    assert.ok(ga.includes(frag), `Analytics.astro should classify ${frag}`);
  }
  assert.ok(ga.includes('window.__elPageType'));
  assert.ok(ga.includes('astro:page-load'));
});

test('analytics: errors and slow pages are reported (js_error / asset_error / page_slow)', () => {
  const ga = read('src/components/common/Analytics.astro');
  for (const ev of ['js_error', 'asset_error', 'page_slow', 'unhandledrejection']) {
    assert.ok(ga.includes(ev), `Analytics.astro should wire ${ev}`);
  }
  assert.ok(ga.includes('ga-errors'));
});

test('analytics: every link click sends generic link_click with section, and specific events still fire', () => {
  const layout = read('src/layouts/PageLayout.astro');
  assert.ok(layout.includes("track('link_click'"));
  for (const key of ['link_type:', 'to:', 'text,', 'section,', 'from,', 'lang']) {
    assert.ok(layout.includes(key), `link_click should carry ${key}`);
  }
  assert.ok(layout.includes("url.protocol === 'blob:'"));
  assert.ok(layout.includes("track('test_start_click'"));
  assert.ok(layout.includes("track('test_detail_click'"));
  assert.ok(layout.includes("track('language_switch'"));
});

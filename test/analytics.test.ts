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

test('analytics: Analytics.astro prefers PUBLIC_GA_ID env and falls back to config', () => {
  const src = read('src/components/common/Analytics.astro');
  assert.match(src, /import\.meta\.env\.PUBLIC_GA_ID/);
  assert.match(src, /googletagmanager\.com\/gtag\/js\?id=/);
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

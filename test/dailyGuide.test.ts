import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DAILY_GUIDE_CHECKED_AT,
  DAILY_GUIDE_DESCRIPTION,
  DAILY_GUIDE_FAQ,
  DAILY_GUIDE_PATH,
  DAILY_GUIDE_SOURCES,
  DAILY_GUIDE_TITLE,
  DAILY_GUIDE_URL,
  buildDailyGuideSchema,
} from '../src/utils/dailyGuide.ts';

const root = path.resolve(import.meta.dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

test('daily guide: title and meta description meet the SEO length window', () => {
  assert.ok(DAILY_GUIDE_TITLE.length >= 55 && DAILY_GUIDE_TITLE.length <= 60, `title length ${DAILY_GUIDE_TITLE.length}`);
  assert.ok(
    DAILY_GUIDE_DESCRIPTION.length >= 140 && DAILY_GUIDE_DESCRIPTION.length <= 160,
    `description length ${DAILY_GUIDE_DESCRIPTION.length}`
  );
  assert.equal(DAILY_GUIDE_PATH, '/daily/guide/');
  assert.equal(DAILY_GUIDE_URL, 'https://elwyn.app/daily/guide/');
  assert.equal(DAILY_GUIDE_CHECKED_AT, '2026-12-30');
  assert.ok(DAILY_GUIDE_FAQ.length >= 6);
  assert.ok(DAILY_GUIDE_SOURCES.length >= 5);
  for (const source of DAILY_GUIDE_SOURCES) {
    assert.match(source.href, /^https:\/\//);
    assert.ok(source.label && source.note);
  }
});

test('daily guide: schema includes Article, BreadcrumbList and FAQPage', () => {
  const schema = buildDailyGuideSchema();
  const types = schema.map((item) => item['@type']);
  assert.deepEqual(types, ['Article', 'BreadcrumbList', 'FAQPage']);
  const breadcrumb = schema[1].itemListElement as Array<Record<string, string | number>>;
  assert.equal(breadcrumb.length, 3);
  assert.equal(breadcrumb[1].item, 'https://elwyn.app/daily/');
  assert.equal(breadcrumb[2].item, DAILY_GUIDE_URL);
  const faq = schema[2].mainEntity as Array<Record<string, unknown>>;
  assert.equal(faq.length, DAILY_GUIDE_FAQ.length);
  assert.equal(faq[0]['@type'], 'Question');
});

test('daily guide: page is a standalone article with single H1, FAQ, sources and real internal links', () => {
  const page = read('src/pages/daily/guide.astro');
  assert.equal((page.match(/<h1\b/g) ?? []).length, 1);
  assert.match(page, /Daily Personality Quiz guide|DAILY_GUIDE_HEADLINE/);
  assert.match(page, /buildDailyGuideSchema/);
  assert.match(page, /StructuredData/);
  assert.match(page, /path="\/daily\/guide\/"/);
  assert.match(page, /canonical: DAILY_GUIDE_URL/);
  assert.match(page, /DAILY_GUIDE_FAQ\.map/);
  assert.match(page, /DAILY_GUIDE_SOURCES\.map/);
  assert.match(page, /Checked: \{DAILY_GUIDE_CHECKED_AT\}/);
  for (const href of ['/daily/', '/tests/type-16/', '/sample-report/', '/tests/', '/guides/']) {
    assert.ok(page.includes(`href="${href}"`), `guide missing internal link ${href}`);
  }
  assert.ok(!/href="#"|javascript:void\(0\)/i.test(page), 'guide has no dead links');
  // Raw text nodes inside the 2-column step grid collapse into the 1.7rem number column; wrap them in a grid item.
  assert.equal((page.match(/class="daily-guide-step"/g) ?? []).length, 4);
  assert.equal((page.match(/<p class="m-0">/g) ?? []).length, 4, 'each guide step description must be its own grid item');
});

test('daily quiz home: links to the guide lightly and keeps guide blocks off the main page', () => {
  const home = read('src/components/pages/DailyQuizView.astro');
  assert.match(home, /href="\/daily\/guide\/"/);
  assert.match(home, /data-daily-guide/);
  assert.match(home, /daily_guide_click/);
  assert.ok(!/How it works|FAQPage|Frequently Asked|What it checks/i.test(home), 'main page must not carry FAQ/guide blocks');
  const guidesIndex = read('src/pages/guides/index.astro');
  assert.ok(guidesIndex.includes("href: '/daily/guide/'"), 'guides hub should link to the daily guide');
});

test('daily quiz privacy: analytics does not send the written answer text', () => {
  const home = read('src/components/pages/DailyQuizView.astro');
  assert.ok(!/option:\s*option\.text/.test(home), 'daily_answer must not track the answer text');
  assert.match(home, /option_index:\s*index/);
});

test('daily guide: llms.txt and llms-full.txt include the quiz, guide and checked date', () => {
  for (const file of ['public/llms.txt', 'public/llms-full.txt']) {
    const text = read(file);
    assert.ok(text.includes('https://elwyn.app/daily/'), `${file}: missing daily quiz URL`);
    assert.ok(text.includes('https://elwyn.app/daily/guide/'), `${file}: missing guide URL`);
    assert.ok(text.includes('2026-12-30'), `${file}: missing updated/checked date`);
    assert.match(text, /15-question|15-question bank/);
    assert.match(text, /5 axes|5-axis/);
  }
});
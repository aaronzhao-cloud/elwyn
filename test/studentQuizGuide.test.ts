import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildGuideSchema } from '../src/utils/guide-schema.ts';
import {
  STUDENT_QUIZ_GUIDE_CHECKED_AT,
  STUDENT_QUIZ_GUIDE_DESCRIPTION,
  STUDENT_QUIZ_GUIDE_FAQ,
  STUDENT_QUIZ_GUIDE_HEADLINE,
  STUDENT_QUIZ_GUIDE_PATH,
  STUDENT_QUIZ_GUIDE_SAMPLE,
  STUDENT_QUIZ_GUIDE_SOURCES,
  STUDENT_QUIZ_GUIDE_TITLE,
  STUDENT_QUIZ_GUIDE_TYPES,
  STUDENT_QUIZ_GUIDE_URL,
} from '../src/utils/studentQuizGuide.ts';

const root = path.resolve(import.meta.dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

test('student quiz guide: title, meta description, path and facts are locked', () => {
  assert.ok(STUDENT_QUIZ_GUIDE_TITLE.length >= 55 && STUDENT_QUIZ_GUIDE_TITLE.length <= 60, `title length ${STUDENT_QUIZ_GUIDE_TITLE.length}`);
  assert.ok(STUDENT_QUIZ_GUIDE_HEADLINE.length <= 65, `headline length ${STUDENT_QUIZ_GUIDE_HEADLINE.length}`);
  assert.ok(
    STUDENT_QUIZ_GUIDE_DESCRIPTION.length >= 140 && STUDENT_QUIZ_GUIDE_DESCRIPTION.length <= 160,
    `description length ${STUDENT_QUIZ_GUIDE_DESCRIPTION.length}`,
  );
  assert.equal(STUDENT_QUIZ_GUIDE_PATH, '/guides/student-personality-quiz/');
  assert.equal(STUDENT_QUIZ_GUIDE_URL, 'https://elwyn.app/guides/student-personality-quiz/');
  assert.equal(STUDENT_QUIZ_GUIDE_CHECKED_AT, '2026-12-30');
  assert.equal(STUDENT_QUIZ_GUIDE_TYPES.length, 4);
  assert.equal(STUDENT_QUIZ_GUIDE_SAMPLE.length, 4);
  assert.equal(STUDENT_QUIZ_GUIDE_SAMPLE.reduce((sum, row) => sum + row.count, 0), 12);
  assert.equal(STUDENT_QUIZ_GUIDE_SAMPLE[0].key, 'planner');
  assert.equal(STUDENT_QUIZ_GUIDE_SAMPLE[0].count, 5);
  assert.ok(STUDENT_QUIZ_GUIDE_FAQ.length >= 8);
  assert.ok(STUDENT_QUIZ_GUIDE_SOURCES.length >= 6);
  for (const source of STUDENT_QUIZ_GUIDE_SOURCES) {
    assert.match(source.href, /^https:\/\//);
    assert.ok(source.label && source.note);
  }
});

test('student quiz guide: schema has Article, BreadcrumbList and FAQPage matching visible FAQ', () => {
  const schema = buildGuideSchema({
    title: STUDENT_QUIZ_GUIDE_TITLE,
    description: STUDENT_QUIZ_GUIDE_DESCRIPTION,
    path: STUDENT_QUIZ_GUIDE_PATH,
    faq: STUDENT_QUIZ_GUIDE_FAQ,
    datePublished: STUDENT_QUIZ_GUIDE_CHECKED_AT,
  });
  assert.deepEqual(
    schema.map((item) => item['@type']),
    ['Article', 'BreadcrumbList', 'FAQPage'],
  );
  const article = schema[0] as Record<string, unknown>;
  assert.equal(article.headline, STUDENT_QUIZ_GUIDE_TITLE);
  assert.equal(article.dateModified, STUDENT_QUIZ_GUIDE_CHECKED_AT);
  const breadcrumb = schema[1].itemListElement as Array<Record<string, string | number>>;
  assert.equal(breadcrumb.length, 3);
  assert.equal(breadcrumb[2].item, STUDENT_QUIZ_GUIDE_URL);
  const faq = schema[2].mainEntity as Array<Record<string, unknown>>;
  assert.equal(faq.length, STUDENT_QUIZ_GUIDE_FAQ.length);
  assert.equal(faq[0]['@type'], 'Question');
});

test('student quiz guide: standalone page has single H1, real sample, FAQ, sources and internal links', () => {
  const page = read('src/pages/guides/student-personality-quiz.astro');
  assert.equal((page.match(/<h1\b/g) ?? []).length, 1);
  assert.match(page, /STUDENT_QUIZ_GUIDE_HEADLINE/);
  assert.match(page, /buildGuideSchema/);
  assert.match(page, /StructuredData/);
  assert.match(page, /path="\/guides\/student-personality-quiz\/"/);
  assert.match(page, /canonical: STUDENT_QUIZ_GUIDE_URL/);
  assert.match(page, /ignoreTitleTemplate: true/);
  assert.match(page, /STUDENT_QUIZ_GUIDE_FAQ\.map/);
  assert.match(page, /STUDENT_QUIZ_GUIDE_SOURCES\.map/);
  assert.match(page, /STUDENT_QUIZ_GUIDE_SAMPLE/);
  assert.match(page, /Checked: \{STUDENT_QUIZ_GUIDE_CHECKED_AT\}/);
  assert.match(page, /data-track="student_quiz_guide_cta"/);
  assert.match(page, /id="guide-steps"/);
  assert.match(page, /id="guide-scoring"/);
  assert.match(page, /id="guide-types"/);
  assert.match(page, /id="guide-faq"/);
  for (const href of ['/tests/', '/tests/type-16/', '/tests/study-habits/', '/sample-report/', '/guides/']) {
    assert.ok(page.includes(`href="${href}"`), `guide missing internal link ${href}`);
  }
  assert.ok(!/href="#"|javascript:void\(0\)/i.test(page), 'guide has no dead links');
  assert.equal((page.match(/class="sqg-step"/g) ?? []).length, 4);
  assert.equal((page.match(/<p class="m-0">/g) ?? []).length, 4, 'each guide step description must be its own grid item');
});

test('student quiz guide: main quiz links to the guide lightly and keeps FAQPage off the tool page', () => {
  const hero = read('src/components/pages/StudentQuizHero.astro');
  const index = read('src/components/pages/TestsIndexView.astro');
  assert.match(hero, /href="\/guides\/student-personality-quiz\/"/);
  assert.match(hero, /data-sq-guide/);
  assert.match(hero, /data-track="student_quiz_guide_click"/);
  assert.ok(!/FAQPage|Frequently Asked|What it checks/i.test(hero), 'hero must not carry FAQ blocks');
  assert.ok(!/FAQPage/.test(index), 'main tests page must not emit FAQPage');
  const guidesIndex = read('src/pages/guides/index.astro');
  assert.ok(guidesIndex.includes("href: '/guides/student-personality-quiz/'"), 'guides hub should link to the student quiz guide');
});

test('student quiz guide: guide types and FAQ align with the live quiz copy', () => {
  const hero = read('src/components/pages/StudentQuizHero.astro');
  for (const type of STUDENT_QUIZ_GUIDE_TYPES) {
    assert.ok(hero.includes(type.name), `hero missing type ${type.name}`);
    assert.ok(hero.includes(type.tagline), `hero missing tagline for ${type.key}`);
  }
  assert.match(hero, /12/);
  assert.match(hero, /about 3 min|About 3 min/i);
  assert.match(STUDENT_QUIZ_GUIDE_FAQ[3].a, /Deep Focuser.*Project Connector.*Curious Maker.*Steady Planner/i);
  assert.match(STUDENT_QUIZ_GUIDE_FAQ[5].a, /not a clinical|not a diagnosis/i);
});

test('student quiz guide: llms.txt and llms-full.txt include the quiz, guide and checked date', () => {
  for (const file of ['public/llms.txt', 'public/llms-full.txt']) {
    const text = read(file);
    assert.ok(text.includes('https://elwyn.app/tests/'), `${file}: missing quiz URL`);
    assert.ok(text.includes('https://elwyn.app/guides/student-personality-quiz/'), `${file}: missing guide URL`);
    assert.ok(text.includes('2026-12-30'), `${file}: missing checked date`);
    assert.match(text, /12-question|12 questions/);
    assert.match(text, /4 student types|4 types/);
    assert.match(text, /Deep Focuser/);
    assert.match(text, /Steady Planner/);
  }
});

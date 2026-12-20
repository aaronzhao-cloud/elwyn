import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  LOCALES,
  ALL_LANGS,
  HTML_LANG,
  OG_LOCALE,
  LOCALE_LABELS,
  ENGLISH_NAME,
  localePath,
  languageAlternates,
  isSiteLang,
} from '../src/i18n/config.ts';
import { getMessages } from '../src/i18n/messages/index.ts';
import messagesEn from '../src/i18n/messages/en.json';
import { TESTS, getTest } from '../src/data/tests/index.ts';
import { getLocalizedTest, getLocalizedQuestions, getLocalizedJobs } from '../src/data/tests/localized.ts';
import questionsEn from '../src/data/questions.json';
import jobsEn from '../src/data/jobs.json';
import { buildQuizBank, likertScale, fmt } from '../src/utils/quizBank.ts';
import { buildGenericReport, buildPreview, scoreTest, type Answer } from '../functions/_lib/engine.ts';
import { buildFallbackReport } from '../functions/_lib/report.ts';
import { buildCareerPreview, localizeRankedRoles } from '../functions/_lib/preview.ts';
import { rankRoles, scoreAnswers } from '../functions/_lib/scoring.ts';

const root = path.resolve(import.meta.dirname, '..');

/** Walks two JSON shapes and asserts the translation has the same keys and string-array lengths. */
function sameShape(en: unknown, loc: unknown, where: string) {
  if (Array.isArray(en)) {
    assert.ok(Array.isArray(loc), `${where}: expected array`);
    assert.equal(loc.length, en.length, `${where}: array length`);
    en.forEach((x, i) => sameShape(x, loc[i], `${where}[${i}]`));
    return;
  }
  if (en && typeof en === 'object') {
    assert.ok(loc && typeof loc === 'object' && !Array.isArray(loc), `${where}: expected object`);
    for (const k of Object.keys(en))
      sameShape((en as Record<string, unknown>)[k], (loc as Record<string, unknown>)[k], `${where}.${k}`);
    return;
  }
  if (typeof en === 'string') assert.equal(typeof loc, 'string', `${where}: expected string`);
  else assert.equal(loc, en, `${where}: non-string value must be unchanged`);
}

test('i18n config: locales, labels, html lang and path helpers', () => {
  // Locales come from one table (LOCALE_DEFS); adding a language there is all it takes.
  for (const c of [
    'de',
    'fr',
    'es',
    'it',
    'pt',
    'nl',
    'pl',
    'sv',
    'ja',
    'ko',
    'da',
    'no',
    'fi',
    'cs',
    'hu',
    'ro',
    'el',
    'tr',
    'id',
    'vi',
    'th',
    'hi',
  ]) {
    assert.ok((LOCALES as string[]).includes(c), `${c} is configured`);
  }
  assert.ok(!(LOCALES as string[]).includes('en'));
  assert.equal(ALL_LANGS.length, LOCALES.length + 1);
  assert.equal(HTML_LANG.pt, 'pt-BR');
  assert.equal(HTML_LANG.no, 'nb');
  assert.equal(OG_LOCALE.de, 'de_DE');
  assert.equal(LOCALE_LABELS.ja, '日本語');
  assert.equal(ENGLISH_NAME.hi, 'Hindi');
  assert.equal(localePath('en', '/tests/'), '/tests/');
  assert.equal(localePath('de', '/'), '/de/');
  assert.equal(localePath('de', '/tests/career-fit/'), '/de/tests/career-fit/');
  assert.equal(localePath('ja', '/#faq'), '/ja/#faq');
  assert.ok(isSiteLang('ja') && isSiteLang('en') && !isSiteLang('zh') && !isSiteLang(null));
  const alts = languageAlternates('/tests/type-16/');
  assert.equal(alts.length, ALL_LANGS.length + 1);
  assert.ok(alts.some((a) => a.hreflang === 'x-default' && a.href === 'https://elwyn.app/tests/type-16/'));
  assert.ok(alts.some((a) => a.hreflang === 'ja' && a.href === 'https://elwyn.app/ja/tests/type-16/'));
  assert.ok(alts.some((a) => a.hreflang === 'pt-BR' && a.href === 'https://elwyn.app/pt/tests/type-16/'));
});

test('messages: every locale has a complete dictionary with translated UI strings', () => {
  for (const lang of LOCALES) {
    const m = getMessages(lang);
    sameShape(messagesEn, m, `messages.${lang}`);
    assert.notEqual(m.home.heroSubtitle, messagesEn.home.heroSubtitle, `${lang} home copy should be translated`);
    assert.notEqual(m.nav.cta, messagesEn.nav.cta, `${lang} nav CTA should be translated`);
    assert.equal(m.quiz.scale.length, 5);
    assert.ok(m.quiz.scale.every((s) => s.trim().length > 1));
    assert.ok(m.report.unlockBtn.includes('{price}'), `${lang} unlockBtn keeps {price}`);
    assert.ok(m.server.highestScore.includes('{name}') && m.server.highestScore.includes('{score}'));
    // Placeholder casing must match the English template exactly.
    for (const tpl of [
      m.quiz.questionOf,
      m.common.questionsLine,
      m.meta.testTitle,
      m.report.match,
      m.server.careerFallback.summary,
      m.server.careerFallback.why,
    ]) {
      assert.doesNotMatch(tpl, /%[sd]|\{\s/, `${lang}: odd placeholder in ${tpl}`);
    }
  }
});

test('tests: every locale has an override for all 9 tests with the same shape', () => {
  for (const lang of LOCALES) {
    let translatedTitles = 0;
    for (const t of TESTS) {
      const file = path.join(root, 'src/data/tests/i18n', lang, `${t.slug}.json`);
      assert.ok(fs.existsSync(file), `${lang}/${t.slug}.json exists`);
      const loc = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
      assert.equal(loc.slug, t.slug);
      const localized = getLocalizedTest(t.slug, lang)!;
      assert.equal(localized.slug, t.slug);
      assert.equal(localized.engine, t.engine);
      assert.equal(localized.priceUsd, t.priceUsd);
      if (localized.title !== t.title) translatedTitles += 1;
      assert.ok(localized.title.length > 2);
      // Same questions/ids/dimensions/profiles as English — scoring must never drift.
      assert.deepEqual(
        (localized.questions ?? []).map((q) => [q.id, q.dim, q.reverse ?? false]),
        (t.questions ?? []).map((q) => [q.id, q.dim, q.reverse ?? false])
      );
      assert.deepEqual(
        (localized.dimensions ?? []).map((d) => d.key),
        (t.dimensions ?? []).map((d) => d.key)
      );
      assert.deepEqual(Object.keys(localized.profiles ?? {}).sort(), Object.keys(t.profiles ?? {}).sort());
      assert.equal((localized.locked ?? []).length, (t.locked ?? []).length);
      assert.equal((localized.faq ?? []).length, (t.faq ?? []).length);
    }
    // Proper-noun-ish titles may legitimately stay English in some languages; require most to be translated.
    assert.ok(
      translatedTitles >= TESTS.length - 2,
      `${lang}: ${translatedTitles}/${TESTS.length} test titles translated`
    );
  }
});

test('career bank: questions, options, roles and RIASEC labels are localised; ids/weights unchanged', () => {
  for (const lang of LOCALES) {
    const q = getLocalizedQuestions(lang);
    assert.deepEqual(
      q.bigfive.map((x) => [x.id, x.trait, x.reverse]),
      questionsEn.bigfive.map((x) => [x.id, x.trait, x.reverse])
    );
    assert.deepEqual(
      q.interests.map((x) => [x.id, x.code, x.reverse ?? false]),
      questionsEn.interests.map((x) => [x.id, x.code, x.reverse ?? false])
    );
    assert.deepEqual(
      q.career.map((x) => [x.id, x.options.map((o) => o.weights)]),
      questionsEn.career.map((x) => [x.id, x.options.map((o) => o.weights)])
    );
    assert.notEqual(q.bigfive[0].text, questionsEn.bigfive[0].text);
    assert.notEqual(q.career[0].options[0].text, questionsEn.career[0].options[0].text);
    const j = getLocalizedJobs(lang);
    assert.deepEqual(
      j.roles.map((r) => [r.id, r.riasec, r.bigfive]),
      jobsEn.roles.map((r) => [r.id, r.riasec, r.bigfive])
    );
    // Job titles like "Backend Developer" sometimes stay English; require most role titles to be translated
    // and the description text to be localised.
    const translatedRoles = j.roles.filter((r, i) => r.title !== jobsEn.roles[i].title).length;
    assert.ok(
      translatedRoles >= Math.floor(jobsEn.roles.length * 0.6),
      `${lang}: ${translatedRoles}/${jobsEn.roles.length} role titles translated`
    );
    assert.notEqual(j.roles[0].work, jobsEn.roles[0].work);
    assert.notEqual(j.riasecLabels.R, jobsEn.riasecLabels.R);
    const m = getMessages(lang);
    assert.deepEqual(
      likertScale(lang).map((s) => s.label),
      m.quiz.scale
    );
  }
});

test('quiz bank: localised question text, labels, report path and no scoring keys', () => {
  for (const lang of LOCALES) {
    const test = getLocalizedTest('type-16', lang)!;
    const bank = buildQuizBank(test, lang) as Record<string, unknown>;
    assert.equal(bank.lang, lang);
    assert.equal(bank.reportPath, `/${lang}/report/`);
    const labels = bank.labels as Record<string, string>;
    const m = getMessages(lang);
    assert.equal(labels.questionOf, m.quiz.questionOf);
    assert.equal(labels.back, m.quiz.back);
    const scale = bank.scale as Array<{ label: string }>;
    assert.deepEqual(
      scale.map((s) => s.label),
      m.quiz.scale
    );
    const qs = bank.questions as Array<{ id: string; text: string; reverse?: boolean }>;
    assert.equal(qs.length, 40);
    assert.ok(
      qs.every((q) => q.reverse === undefined),
      'reverse flags must be stripped'
    );
    assert.notEqual(qs[0].text, testOfEn('type-16').questions![0].text);
    if (lang === 'de') assert.equal(buildQuizBank(test, 'en').reportPath, '/report/');
  }
});

function testOfEn(slug: string) {
  return getTest(slug)!;
}

test('format helper keeps unknown placeholders and fills known ones', () => {
  assert.equal(fmt('Question {n} of {total}', { n: 3, total: 32 }), 'Question 3 of 32');
  assert.equal(fmt('Hi {name} {missing}', { name: 'Ada' }), 'Hi Ada {missing}');
});

test('server reports: preview and fallback reports are localised and have no leftover placeholders', () => {
  const answers: Answer[] = [
    { id: 'e1', v: 5 },
    { id: 'e2', v: 5 },
    { id: 'i1', v: 5 },
    { id: 'i2', v: 5 },
    { id: 's1', v: 5 },
    { id: 's2', v: 5 },
    { id: 'n1', v: 1 },
    { id: 'n2', v: 1 },
    { id: 't1', v: 5 },
    { id: 't2', v: 5 },
    { id: 'f1', v: 1 },
    { id: 'f2', v: 1 },
    { id: 'j1', v: 5 },
    { id: 'j2', v: 5 },
    { id: 'p1', v: 1 },
    { id: 'p2', v: 1 },
  ];
  for (const lang of LOCALES) {
    const m = getMessages(lang);
    const test = getLocalizedTest('type-16', lang)!;
    const scores = scoreTest(test, answers);
    const preview = buildPreview(test, scores);
    assert.equal(preview.resultLabel, test.resultLabel);
    const resolvedName = preview.resultName;
    assert.ok(
      Object.values(test.profiles ?? {}).some((p) => p.name === resolvedName),
      `${lang}: profile name localised`
    );
    const report = buildGenericReport(test, scores, lang);
    assert.equal(report.blocks[0]?.title, m.server.blockStrengths);
    assert.equal(report.disclaimer, test.disclaimer);
    assert.ok(report.summary.length > 20);
    assert.doesNotMatch(JSON.stringify(report), /\{(name|score|n|total|price)\}/, `${lang}: placeholders filled`);
  }

  // Career: scoring identical, display localised, fallback report fully localised.
  const careerTest = getTest('career-fit')!;
  assert.ok(careerTest);
  const enAnswers = [
    ...questionsEn.bigfive.map((x) => ({ id: x.id, v: 4 })),
    ...questionsEn.interests.map((x) => ({ id: x.id, v: x.code === 'I' ? 5 : 2 })),
    ...questionsEn.career.map((x) => ({ id: x.id, v: 0 })),
  ];
  const scores = scoreAnswers(enAnswers);
  const enRanked = rankRoles(scores);
  const deRanked = localizeRankedRoles(enRanked, 'de');
  assert.deepEqual(
    deRanked.map((r) => [r.id, r.fit]),
    enRanked.map((r) => [r.id, r.fit])
  );
  assert.notEqual(deRanked[0].title, enRanked[0].title);
  const deMessages = getMessages('de');
  const dePreview = buildCareerPreview(scores, deRanked, 'de');
  assert.equal(dePreview.resultLabel, deMessages.server.careerResultLabel);
  assert.equal(dePreview.barsTitle, deMessages.server.careerBarsTitle);
  assert.equal(dePreview.resultName, deRanked[0].title);
  assert.equal(dePreview.bars.length, 5);
  assert.equal(dePreview.extraBars?.length, 6);
  // Paid-value preview: top 3 matches, a real summary and a readable excerpt of role #1.
  assert.equal(dePreview.topRoles?.length, 3);
  assert.deepEqual(
    dePreview.topRoles?.map((r) => r.name),
    deRanked.slice(0, 3).map((r) => r.title)
  );
  assert.ok(dePreview.resultSummary && dePreview.resultSummary.length > 40);
  assert.ok(dePreview.teaser && dePreview.teaser.text.length > 40);
  assert.ok(dePreview.teaser?.heading.includes(deRanked[0].title));
  const deReport = buildFallbackReport(scores, deRanked, 'de');
  assert.equal(dePreview.resultSummary, deReport.summary);
  assert.equal(dePreview.teaser?.text, deReport.roles[0].why);
  assert.ok(deReport.headline.includes(deRanked[0].title));
  assert.ok(deReport.roles.length === 3);
  assert.doesNotMatch(JSON.stringify(deReport), /\{(name|score|work|gap|watchOut|phrase|suffix|need|you|tip)\}/);
  assert.equal(deReport.disclaimer, deMessages.server.careerFallback.disclaimer);
  // English output stays identical to the original wording.
  const enReport = buildFallbackReport(scores, enRanked, 'en');
  assert.ok(enReport.headline.startsWith('Your strongest match: '));
  assert.ok(enReport.roles[0].title === enRanked[0].title);
});

test('routes: root English pages and [lang] directory pages exist for home/tests/quiz/report', () => {
  const files = [
    'src/pages/index.astro',
    'src/pages/tests/index.astro',
    'src/pages/tests/[slug].astro',
    'src/pages/quiz/[slug].astro',
    'src/pages/report.astro',
    'src/pages/[lang]/index.astro',
    'src/pages/[lang]/tests/index.astro',
    'src/pages/[lang]/tests/[slug].astro',
    'src/pages/[lang]/quiz/[slug].astro',
    'src/pages/[lang]/report.astro',
  ];
  for (const f of files) assert.ok(fs.existsSync(path.join(root, f)), `${f} exists`);
  const layout = fs.readFileSync(path.join(root, 'src/layouts/Layout.astro'), 'utf8');
  assert.match(layout, /HTML_LANG\[language\]/);
  assert.match(layout, /hreflang=/);
});

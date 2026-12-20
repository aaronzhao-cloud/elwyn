import test from 'node:test';
import assert from 'node:assert/strict';
import { getTest } from '../src/data/tests/index';
import { RESULT_PAGES, getResultPage, resultPagesFor, resultWordCount } from '../src/data/tests/results';

test('results: every published result page maps to a real profile', () => {
  assert.ok(RESULT_PAGES.length > 0);
  for (const p of RESULT_PAGES) {
    const t = getTest(p.testSlug);
    assert.ok(t, `unknown test "${p.testSlug}"`);
    assert.ok(t.profiles?.[p.code], `test "${p.testSlug}" has no profile "${p.code}"`);
  }
});

test('results: paths and slugs are unique per test', () => {
  const paths = RESULT_PAGES.map((p) => p.path);
  assert.equal(new Set(paths).size, paths.length);
  for (const p of RESULT_PAGES) {
    assert.equal(p.slug, p.code.toLowerCase());
    assert.equal(p.path, `/tests/${p.testSlug}/${p.slug}/`);
  }
});

test('results: the 16-type test has one page per profile', () => {
  const t = getTest('type-16');
  assert.ok(t?.profiles);
  const pages = resultPagesFor('type-16');
  assert.equal(pages.length, 16);
  const codes = new Set(pages.map((p) => p.code));
  for (const code of Object.keys(t.profiles)) {
    assert.ok(codes.has(code), `missing result page for ${code}`);
  }
});

test('results: every page has enough original content, FAQ and valid SEO fields', () => {
  for (const p of RESULT_PAGES) {
    assert.ok(p.content.title.length >= 30 && p.content.title.length <= 60, `${p.code} title length`);
    assert.ok(
      p.content.metaDescription.length >= 140 && p.content.metaDescription.length <= 160,
      `${p.code} meta description should be 140-160 chars, got ${p.content.metaDescription.length}`
    );
    assert.ok(p.content.intro.length >= 2, `${p.code} needs an intro`);
    assert.ok(p.content.sections.length >= 4, `${p.code} needs at least 4 sections`);
    assert.ok(p.content.faq.length >= 3, `${p.code} needs at least 3 FAQs`);
    for (const f of p.content.faq) {
      assert.ok(f.q.trim().length > 8 && f.a.trim().length > 40, `${p.code} FAQ too thin`);
    }
    assert.ok(resultWordCount(p) >= 600, `${p.code} has only ${resultWordCount(p)} words (need 600+)`);
  }
});

test('results: related links point to other published result pages', () => {
  for (const p of RESULT_PAGES) {
    for (const r of p.related) {
      assert.notEqual(r.code, p.code, `${p.code} should not relate to itself`);
      const target = getResultPage(p.testSlug, r.code);
      assert.ok(target, `${p.code} related type ${r.code} has no page`);
      assert.equal(r.path, target.path);
    }
  }
});

test('results: case-insensitive lookup works', () => {
  const p = getResultPage('type-16', 'INFJ');
  assert.ok(p);
  assert.equal(getResultPage('type-16', 'infj')?.path, p.path);
  assert.equal(getResultPage('type-16', 'nope'), undefined);
});

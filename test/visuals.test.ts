import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TESTS } from '../src/data/tests/index';
import { DEFAULT_TEST_VISUAL, TEST_VISUALS, testVisual } from '../src/data/tests/visuals';
import { ringMetrics, scoreRingHtml } from '../src/utils/scoreRing';

const root = path.resolve(import.meta.dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

test('visuals: every test slug has a visual config entry', () => {
  for (const t of TESTS) {
    assert.ok(TEST_VISUALS[t.slug], `missing visual config for test "${t.slug}"`);
  }
});

test('visuals: configured icons exist in the bundled tabler icon set', () => {
  const data = JSON.parse(read('node_modules/@iconify-json/tabler/icons.json')) as {
    icons: Record<string, unknown>;
    aliases?: Record<string, unknown>;
  };
  const names = new Set([...Object.keys(data.icons), ...Object.keys(data.aliases ?? {})]);
  for (const [slug, v] of Object.entries(TEST_VISUALS)) {
    assert.match(v.icon, /^tabler:/, `${slug} icon should be a tabler icon`);
    const name = v.icon.slice('tabler:'.length);
    assert.ok(names.has(name), `${slug} icon "${v.icon}" does not exist in @iconify-json/tabler`);
    assert.ok(v.tile.includes('from-') && v.tile.includes('to-'), `${slug} tile should define gradient stops`);
    assert.ok(v.glow.includes('from-') && v.glow.includes('to-'), `${slug} glow should define gradient stops`);
  }
  assert.ok(names.has(DEFAULT_TEST_VISUAL.icon.slice('tabler:'.length)));
});

test('visuals: unknown slug falls back to the default visual', () => {
  assert.deepEqual(testVisual('no-such-test'), DEFAULT_TEST_VISUAL);
  assert.deepEqual(testVisual('career-fit'), TEST_VISUALS['career-fit']);
});

test('visuals: illustration assets exist and are non-empty PNGs', () => {
  for (const f of ['hero-calm.png', 'report-calm.png', 'quiz-calm.png']) {
    const p = path.join(root, 'src/assets/images/elwyn', f);
    const buf = fs.readFileSync(p);
    assert.ok(buf.length > 10_000, `${f} looks empty`);
    assert.equal(buf.subarray(1, 4).toString('ascii'), 'PNG', `${f} should be a PNG`);
  }
});

test('score ring: metrics clamp between 0 and 100', () => {
  const zero = ringMetrics(0);
  assert.equal(zero.value, 0);
  assert.equal(zero.dash, 0);
  assert.ok(Math.abs(zero.offset - zero.circumference) < 1e-9);

  const hundred = ringMetrics(100);
  assert.equal(hundred.value, 100);
  assert.ok(Math.abs(hundred.dash - hundred.circumference) < 1e-9);
  assert.ok(Math.abs(hundred.offset) < 1e-9);

  assert.equal(ringMetrics(-20).value, 0);
  assert.equal(ringMetrics(180).value, 100);
  assert.equal(ringMetrics('89').value, 89);
  assert.equal(ringMetrics(89.6).value, 90);
  assert.equal(ringMetrics(null).value, 0);
  assert.equal(ringMetrics(undefined).value, 0);
  assert.equal(ringMetrics('abc').value, 0);
  assert.equal(ringMetrics(NaN).value, 0);
});

test('score ring: html contains the gradient arc and the rounded percentage', () => {
  const html = scoreRingHtml(89);
  assert.match(html, /<svg/);
  assert.match(html, /elwyn-score-grad/);
  assert.match(html, />89%</);
  assert.match(html, /score-ring-arc/);
  assert.match(html, /--ring-c:/);
  assert.match(html, /--ring-d:/);
  assert.match(html, /stroke-dasharray="\d+\.\d"/);
  // No raw NaN leaks into the markup for bad input.
  assert.ok(!scoreRingHtml('bad').includes('NaN'));
});

test('visuals: key pages use the shared visual components', () => {
  for (const f of [
    'src/components/pages/HomeView.astro',
    'src/components/pages/TestsIndexView.astro',
    'src/components/pages/ReportView.astro',
    'src/components/pages/SampleReportView.astro',
  ]) {
    assert.match(read(f), /AmbientBlobs/, `${f} should render AmbientBlobs`);
  }
  for (const f of [
    'src/components/pages/HomeView.astro',
    'src/components/pages/TestsIndexView.astro',
    'src/components/pages/TestDetailView.astro',
    'src/components/pages/QuizView.astro',
  ]) {
    assert.match(read(f), /TestIcon|TestCard/, `${f} should use TestIcon or TestCard`);
  }
  assert.match(read('src/components/pages/ReportView.astro'), /scoreRingHtml/);
  assert.match(read('src/components/pages/HomeView.astro'), /hero-calm\.png/);
  assert.match(read('src/components/pages/QuizView.astro'), /quiz-calm\.png/);
});

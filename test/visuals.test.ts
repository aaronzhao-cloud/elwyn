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
    'src/components/pages/TestsIndexView.astro',
    'src/components/pages/ReportView.astro',
    'src/components/pages/SampleReportView.astro',
  ]) {
    assert.match(read(f), /AmbientBlobs/, `${f} should render AmbientBlobs`);
  }
  for (const f of [
    'src/components/pages/HomeView.astro',
    'src/components/pages/TestsIndexView.astro',
    'src/components/pages/testDetails/CareerFitDetail.astro',
    'src/components/pages/QuizView.astro',
  ]) {
    assert.match(read(f), /TestIcon|TestCard/, `${f} should use TestIcon or TestCard`);
  }
  // Every test has its own bespoke detail template, dispatched by TestDetailView.
  const router = read('src/components/pages/TestDetailView.astro');
  const slugs = [
    'career-fit',
    'type-16',
    'attachment-style',
    'love-languages',
    'communication-style',
    'learning-style',
    'overseas-adjustment',
    'burnout-check',
    'money-personality',
    'major-fit',
    'friendship-style',
    'study-habits',
    'toxic-friendship',
  ];
  for (const slug of slugs) {
    assert.ok(router.includes(`'${slug}':`), `TestDetailView should dispatch ${slug} to its own template`);
  }
  assert.match(router, /<Detail slug=\{slug\} lang=\{lang\} \/>/);
  for (const f of [
    'src/components/pages/testDetails/CareerFitDetail.astro',
    'src/components/pages/testDetails/Type16Detail.astro',
    'src/components/pages/testDetails/AttachmentStyleDetail.astro',
    'src/components/pages/testDetails/LoveLanguagesDetail.astro',
    'src/components/pages/testDetails/CommunicationStyleDetail.astro',
    'src/components/pages/testDetails/LearningStyleDetail.astro',
    'src/components/pages/testDetails/OverseasAdjustmentDetail.astro',
    'src/components/pages/testDetails/BurnoutCheckDetail.astro',
    'src/components/pages/testDetails/MoneyPersonalityDetail.astro',
    'src/components/pages/testDetails/MajorFitDetail.astro',
    'src/components/pages/testDetails/FriendshipStyleDetail.astro',
    'src/components/pages/testDetails/StudyHabitsDetail.astro',
    'src/components/pages/testDetails/ToxicFriendshipDetail.astro',
  ]) {
    const src = read(f);
    for (const marker of ['id="hero-cta"', 'DetailBottom', 'detailData(slug, lang)']) {
      assert.ok(src.includes(marker), `${f} should include ${marker}`);
    }
  }
  const bottom = read('src/components/pages/testDetails/parts/DetailBottom.astro');
  for (const marker of ['sticky-cta', 'faq', 'otherTests', 'what-you-get']) {
    assert.ok(bottom.includes(marker), `DetailBottom should include ${marker}`);
  }
  assert.match(read('src/components/pages/ReportView.astro'), /scoreRingHtml/);
  assert.match(read('src/components/pages/QuizView.astro'), /quiz-calm\.png/);
});

test('home (monday-style): hero preview uses real, localized test data', () => {
  const home = read('src/components/pages/HomeView.astro');
  // No cartoon hero illustration or neon gradient headline any more.
  assert.doesNotMatch(home, /hero-calm\.png/);
  assert.doesNotMatch(home, /heroBadge/);
  // Preview collage reads localized profiles + localized career role titles.
  assert.match(home, /getLocalizedJobs\(lang\)/);
  assert.match(home, /profiles\?\.INFJ/);
  assert.match(home, /profiles\?\.secure/);
  assert.match(home, /topRoles/);
  // FAQ and How-it-works live on their own inner pages now.
  assert.doesNotMatch(home, /'@type': 'FAQPage'/);
  assert.ok(!home.includes('id="how-it-works"'), 'homepage should not embed how-it-works');
  assert.ok(!home.includes('id="faq"'), 'homepage should not embed FAQ');
  // Every section still carries a tracking bucket for link_click.
  for (const id of ['tests', 'what-you-get']) {
    assert.ok(home.includes(`id="${id}"`), `homepage section #${id} missing`);
  }
});

test('inner pages: FAQ and How it works are standalone, localized pages', () => {
  const faq = read('src/components/pages/FaqView.astro');
  assert.ok(faq.includes('id="faq"'), 'FAQ page should carry the #faq anchor');
  assert.match(faq, /'@type': 'FAQPage'/);
  assert.match(faq, /m\.home\.faq/);
  assert.match(faq, /data-faq-tabs/);

  const how = read('src/components/pages/HowItWorksView.astro');
  assert.ok(how.includes('id={`step-${i + 1}`}'), 'How it works page should have step anchors');
  assert.match(how, /m\.home\.steps/);
  assert.match(how, /'@type': 'HowTo'/);
  assert.match(how, /quiz-preview-opt/);

  for (const f of ['src/pages/faq.astro', 'src/pages/how-it-works.astro', 'src/pages/[lang]/faq.astro', 'src/pages/[lang]/how-it-works.astro']) {
    assert.ok(fs.existsSync(path.join(root, f)), `${f} missing`);
  }
  const nav = read('src/navigation.ts');
  assert.doesNotMatch(nav, /#how-it-works|#faq/);
  assert.match(nav, /'\/how-it-works\/'/);
  assert.match(nav, /'\/faq\/'/);
});

test('theme (monday-style): Poppins font, violet #6161FF primary and surface tokens', () => {
  const config = read('astro.config.ts');
  assert.match(config, /name: 'Poppins'/);
  assert.match(config, /cssVariable: '--font-poppins'/);
  assert.match(read('src/layouts/Layout.astro'), /cssVariable="--font-poppins"/);
  const styles = read('src/components/CustomStyles.astro');
  assert.match(styles, /--aw-font-sans: var\(--font-poppins\)/);
  assert.match(styles, /--aw-color-primary: rgb\(97 97 255\)/);
  assert.match(styles, /--aw-color-secondary: rgb\(69 42 234\)/);
  for (const token of ['surface', 'line', 'tint-purple', 'tint-yellow', 'tint-green', 'tint-pink']) {
    assert.ok(styles.includes(`--aw-color-${token}:`), `missing light token ${token}`);
    assert.ok(styles.split('.dark {')[1].includes(`--aw-color-${token}:`), `missing dark token ${token}`);
    assert.ok(read('src/assets/styles/tailwind.css').includes(`--color-${token}: var(--aw-color-${token})`));
  }
});

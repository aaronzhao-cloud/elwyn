import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  GIFT_BUDGETS,
  GIFT_CATEGORIES,
  GIFT_RECIPIENTS,
  GIFT_VIBES,
  buildAnswersQuery,
  parseAnswersFromParams,
  recommendGifts,
  type GiftFinderAnswers,
} from '../src/utils/giftFinder.ts';
import { ALL_LANGS } from '../src/i18n/config.ts';
import { getMessages } from '../src/i18n/messages/index.ts';

const root = path.resolve(import.meta.dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

test('gift finder: catalog has 6 styles × 4 budgets × 3 vibes with unique ideas', () => {
  assert.equal(GIFT_CATEGORIES.length, 6);
  assert.equal(GIFT_BUDGETS.length, 4);
  assert.equal(GIFT_VIBES.length, 3);
  assert.equal(new Set(GIFT_CATEGORIES.map((c) => c.key)).size, 6);
  assert.equal(new Set(GIFT_RECIPIENTS.map((r) => r.key)).size, GIFT_RECIPIENTS.length);
  assert.ok(GIFT_RECIPIENTS.every((r) => r.label.length > 2 && r.tip.length > 10));

  const names = new Set<string>();
  for (const c of GIFT_CATEGORIES) {
    assert.ok(c.name && c.tagline && c.option, `${c.key} needs copy`);
    assert.ok(GIFT_CATEGORIES.some((x) => x.key === c.backup) && c.backup !== c.key, `${c.key} backup style`);
    for (const b of GIFT_BUDGETS) {
      const ideas = c.ideas[b.key];
      assert.equal(ideas.length, 3, `${c.key}/${b.key} should have 3 ideas`);
      assert.deepEqual(
        ideas.map((i) => i.vibe).sort(),
        GIFT_VIBES.map((v) => v.key).sort(),
        `${c.key}/${b.key} should have one idea per vibe`
      );
      for (const i of ideas) {
        assert.ok(i.name.length > 5 && i.why.length > 10, `${c.key}/${b.key}: incomplete idea`);
        assert.ok(!names.has(i.name), `duplicate gift name: ${i.name}`);
        names.add(i.name);
      }
    }
  }
  assert.equal(names.size, 72);
});

test('gift finder: every answer combination resolves to a complete recommendation', () => {
  for (const recipient of GIFT_RECIPIENTS) {
    for (const category of GIFT_CATEGORIES) {
      for (const budget of GIFT_BUDGETS) {
        for (const vibe of GIFT_VIBES) {
          const answers: GiftFinderAnswers = {
            recipient: recipient.key,
            category: category.key,
            budget: budget.key,
            vibe: vibe.key,
          };
          const rec = recommendGifts(answers);
          assert.equal(rec.category.key, category.key);
          assert.equal(rec.recipient.key, recipient.key);
          assert.equal(rec.budget.key, budget.key);
          assert.equal(rec.vibe.key, vibe.key);
          assert.equal(rec.top.vibe, vibe.key, 'top pick should match the chosen vibe');
          assert.equal(rec.others.length, 2);
          assert.equal(new Set([rec.top.name, ...rec.others.map((o) => o.name)]).size, 3);
          assert.ok(
            [rec.top, ...rec.others].every((i) => category.ideas[budget.key].includes(i)),
            'picks must come from the chosen style + budget'
          );
          assert.notEqual(rec.backup.category.key, category.key, 'backup comes from another style');
          assert.equal(rec.backup.idea.vibe, vibe.key);
          assert.equal(rec.tip, recipient.tip);
        }
      }
    }
  }
});

test('gift finder: shareable query round-trips and rejects bad input', () => {
  const a: GiftFinderAnswers = { recipient: 'partner', category: 'cozy', budget: '25to50', vibe: 'playful' };
  const params = new URLSearchParams(buildAnswersQuery(a));
  assert.deepEqual(parseAnswersFromParams(params), a);

  assert.equal(parseAnswersFromParams(new URLSearchParams('')), null);
  assert.equal(parseAnswersFromParams(new URLSearchParams('for=partner&style=cozy&budget=free&vibe=playful')), null);
  assert.equal(parseAnswersFromParams(new URLSearchParams('for=alien&style=cozy&budget=under25&vibe=playful')), null);
});

test('gift finder: page is wired with SEO schema, quiz component and test links', () => {
  const page = read('src/pages/christmas-gift-finder.astro');
  assert.match(page, /<h1[^>]*>Christmas Gift Finder<\/h1>/);
  assert.match(page, /'@type': 'FAQPage'/);
  assert.match(page, /'@type': 'WebApplication'/);
  assert.match(page, /'@type': 'BreadcrumbList'/);
  assert.match(page, /href="\/tests\/"/);
  assert.match(page, /<GiftFinderQuiz \/>/);

  const quiz = read('src/components/GiftFinderQuiz.astro');
  for (const id of ['gift-finder', 'gf-progress', 'gf-question', 'gf-options', 'gf-back', 'gf-result']) {
    assert.ok(quiz.includes(`id="${id}"`), `quiz should render #${id}`);
  }
  for (const ev of ['gift_finder_start', 'gift_finder_complete', 'gift_finder_copy_link', 'gift_finder_restart']) {
    assert.ok(quiz.includes(`track('${ev}'`), `quiz should track ${ev}`);
  }
});

test('tests list: search input, script and localized strings exist for every locale', () => {
  const view = read('src/components/pages/TestsIndexView.astro');
  assert.ok(view.includes('id="tests-search"'));
  assert.ok(view.includes('id="tests-search-empty"'));
  assert.ok(view.includes('[data-test-item]'));
  assert.ok(view.includes("input.addEventListener('input'"));
  assert.ok(view.includes('astro:page-load'));

  const card = read('src/components/common/TestCard.astro');
  assert.ok(card.includes('data-test-item'));
  assert.ok(card.includes('data-search='));

  for (const lang of ALL_LANGS) {
    const m = getMessages(lang);
    assert.ok(m.tests.searchPlaceholder.trim().length > 2, `${lang}: searchPlaceholder`);
    assert.ok(m.tests.searchEmpty.trim().length > 2, `${lang}: searchEmpty`);
  }
});

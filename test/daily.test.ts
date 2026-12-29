import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DAILY_ARCHETYPES,
  DAILY_AXES,
  DAILY_AXIS_ORDER,
  DAILY_QUESTIONS,
  buildResult,
  dailyQuestionIndex,
  dayOfYear,
  getDailyQuestion,
  parseDateKey,
  reachableArchetypePairs,
  resultFromOption,
  toDateKey,
} from '../src/utils/daily.ts';

const root = path.resolve(import.meta.dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

test('daily quiz: question bank has at least 15 complete daily questions', () => {
  assert.ok(DAILY_QUESTIONS.length >= 15);
  assert.equal(new Set(DAILY_QUESTIONS.map((q) => q.id)).size, DAILY_QUESTIONS.length);
  assert.equal(DAILY_AXES.length, 5);
  assert.deepEqual(DAILY_AXIS_ORDER, DAILY_AXES.map((a) => a.key));

  for (const q of DAILY_QUESTIONS) {
    assert.ok(q.scene.length > 15, `${q.id}: scene too short`);
    assert.ok(q.prompt.length > 5, `${q.id}: prompt too short`);
    assert.equal(q.options.length, 3, `${q.id}: needs 3 options`);
    assert.equal(new Set(q.options.map((o) => o.text)).size, 3, `${q.id}: duplicate options`);
    for (const option of q.options) {
      assert.ok(option.text.length > 8, `${q.id}: option text too short`);
      assert.ok(option.insight.length > 20, `${q.id}: insight too short`);
      for (const key of DAILY_AXIS_ORDER) {
        const v = option.weights[key];
        assert.ok(Number.isInteger(v) && v >= -3 && v <= 3, `${q.id}/${option.text}: ${key} weight out of range`);
      }
      assert.ok(
        DAILY_AXIS_ORDER.some((key) => option.weights[key] !== 0),
        `${q.id}/${option.text}: needs at least one non-zero axis`
      );
    }
  }
});

test('daily quiz: every option resolves to a valid 5-axis profile and archetype', () => {
  for (const q of DAILY_QUESTIONS) {
    for (const option of q.options) {
      const result = resultFromOption(option);
      assert.equal(result.axes.length, 5);
      assert.equal(result.top.length, 2);
      assert.notEqual(result.top[0], result.top[1]);
      assert.ok(result.archetype.name && result.archetype.tagline && result.archetype.summary);
      for (const axis of result.axes) {
        assert.ok(axis.value >= 12 && axis.value <= 96, `${q.id}: score bounds`);
        assert.ok(axis.label.length > 2);
      }
    }
  }
});

test('daily quiz: all 10 two-axis archetypes are reachable', () => {
  const pairs = reachableArchetypePairs();
  assert.equal(pairs.length, 10);
  assert.deepEqual(pairs, Object.keys(DAILY_ARCHETYPES).sort());
});

test('daily quiz: date rotation is deterministic and covers the whole bank', () => {
  assert.equal(parseDateKey('2026-02-30'), null);
  assert.equal(parseDateKey('not-a-date'), null);
  assert.equal(dayOfYear('2026-01-01'), 1);
  assert.equal(dayOfYear('2026-12-31'), 365);
  assert.equal(toDateKey(new Date(2026, 11, 30)), '2026-12-30');

  const first = getDailyQuestion('2026-12-30');
  const again = getDailyQuestion('2026-12-30');
  assert.equal(first.question.id, again.question.id);
  assert.equal(first.number, dayOfYear('2026-12-30'));

  const seen = new Set<string>();
  for (let i = 0; i < DAILY_QUESTIONS.length; i++) {
    const date = new Date(Date.UTC(2026, 0, 1 + i));
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
    seen.add(getDailyQuestion(key).question.id);
  }
  assert.equal(seen.size, DAILY_QUESTIONS.length);
  assert.equal(dailyQuestionIndex('2026-12-30'), dailyQuestionIndex('2026-12-30'));
});

test('daily quiz: cumulative profile averages answers and clamps values', () => {
  const high = { curiosity: 3, drive: 3, warmth: 3, structure: 3, play: 3 };
  const low = { curiosity: -3, drive: -3, warmth: -3, structure: -3, play: -3 };
  const balanced = buildResult([high, low]);
  assert.ok(balanced.axes.every((a) => a.value === 50));

  const maxed = buildResult([high]);
  assert.ok(maxed.axes.every((a) => a.value === 92));
  const minned = buildResult([low]);
  assert.ok(minned.axes.every((a) => a.value === 12));

  const weights = [3, 3, 3, 3, 3];
  const single = buildResult([{ curiosity: weights[0], drive: weights[1], warmth: weights[2], structure: weights[3], play: weights[4] }]);
  assert.ok(single.axes.every((a) => a.value === 92));
});

test('daily quiz: page layout is wired for SEO, interaction, storage and tracking', () => {
  const page = read('src/pages/daily/index.astro');
  assert.match(page, /DailyQuizView/);

  const view = read('src/components/pages/DailyQuizView.astro');
  assert.equal((view.match(/<h1\b/g) ?? []).length, 1);
  assert.match(view, />\s*Daily Personality Quiz\s*</);
  assert.match(view, /data-daily-root/);
  assert.match(view, /id="daily-options"/);
  assert.match(view, /id="daily-result-card"/);
  assert.match(view, /data-axis-bar=/);
  assert.match(view, /localStorage/);
  assert.match(view, /daily_view/);
  assert.match(view, /daily_answer/);
  assert.match(view, /daily_result_view/);
  assert.match(view, /'@type': 'WebApplication'/);
  assert.match(view, /'@type': 'BreadcrumbList'/);
  assert.ok(!/How it works|FAQPage|Frequently Asked|What it checks/i.test(view), 'main page must not carry guide/FAQ blocks');
});
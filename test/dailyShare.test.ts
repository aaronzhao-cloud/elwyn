import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DAILY_QUESTIONS, resultFromOption } from '../src/utils/daily.ts';
import {
  DAILY_PAGE_URL,
  buildShareFilename,
  buildShareText,
  dailyShareKicker,
} from '../src/utils/dailyShare.ts';

const result = resultFromOption(DAILY_QUESTIONS[11].options[0]);

test('daily share: builder includes archetype, 5 axes, day count and page URL', () => {
  const text = buildShareText({
    result,
    mode: 'user',
    dayLabel: 'Day 2',
    dayCount: 2,
    dateKey: '2026-12-30',
  });
  assert.match(text, /The Thoughtful Architect/);
  assert.match(text, /Curiosity \d+ · Drive \d+ · Warmth \d+ · Structure \d+ · Play \d+/);
  assert.match(text, /2 days answered/);
  assert.match(text, /elwyn\.app\/daily\//);
  assert.ok(text.includes(DAILY_PAGE_URL));
});

test('daily share: sample shares the quiz without pretending it is a personal result', () => {
  const text = buildShareText({ result, mode: 'sample', dayLabel: 'Sample', dayCount: 0, dateKey: '2026-12-30' });
  assert.match(text, /Daily Personality Quiz on Elwyn/);
  assert.ok(!/My Daily Personality Quiz result/.test(text));
  assert.ok(!/My daily personality profile/.test(text));
  assert.equal(dailyShareKicker('sample'), 'Example result');
  assert.equal(dailyShareKicker('returning'), 'Your profile so far');
  assert.equal(dailyShareKicker('user'), 'Your result');
});

test('daily share: share text can omit the URL for native share sheets', () => {
  const withUrl = buildShareText({ result, mode: 'returning', dayLabel: 'Day 1', dayCount: 1, dateKey: '2026-12-30' });
  const withoutUrl = buildShareText(
    { result, mode: 'returning', dayLabel: 'Day 1', dayCount: 1, dateKey: '2026-12-30' },
    { includeUrl: false }
  );
  assert.ok(withUrl.includes(DAILY_PAGE_URL));
  assert.ok(!withoutUrl.includes(DAILY_PAGE_URL));
  assert.match(withoutUrl, /The Thoughtful Architect/);
});

test('daily share: download filename is safe and date-stamped', () => {
  assert.equal(buildShareFilename({ result, dateKey: '2026-12-30' }), 'elwyn-daily-2026-12-30-thoughtful-architect.png');
});

test('daily quiz: S3 result actions and site CTAs are wired without dead buttons', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const view = fs.readFileSync(path.join(root, 'src/components/pages/DailyQuizView.astro'), 'utf8');

  for (const id of ['daily-copy', 'daily-download', 'daily-share', 'daily-reset']) {
    assert.match(view, new RegExp(`id="${id}"`), `${id} button missing`);
  }
  for (const event of ['daily_copy', 'daily_download', 'daily_share', 'daily_reset', 'daily_cta_click']) {
    assert.match(view, new RegExp(`'${event}'`), `${event} tracking missing`);
  }
  assert.match(view, /navigator\.clipboard/);
  assert.match(view, /canvas\.toBlob|toBlob/);
  assert.match(view, /download = filename|link\.download/);
  assert.match(view, /navigator\.share/);
  assert.match(view, /href="\/tests\/type-16\/"/);
  assert.match(view, /href="\/tests\/"/);
  assert.match(view, /href="\/sample-report\/"/);
  assert.ok(!/href="#"|javascript:void\(0\)/i.test(view), 'no dead links/buttons');
});
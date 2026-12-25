import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TESTS, getTest } from '../src/data/tests/index.ts';
import {
  buildGenericReport,
  buildPreview,
  cleanTestAnswers,
  minAnswersFor,
  resolveResult,
  scoreTest,
  sessionSize,
  type Answer,
  type GenericScores,
} from '../functions/_lib/engine.ts';
import { cleanAnswers, rankRoles, riasecCode, scoreAnswers, RIASEC_CODES } from '../functions/_lib/scoring.ts';
import { checkoutProductFor, productIdFor } from '../functions/_lib/products.ts';
import type { TestDef } from '../src/data/tests/types.ts';
import type { Env } from '../functions/_lib/http.ts';
import questions from '../src/data/questions.json';
import jobs from '../src/data/jobs.json';

const root = path.resolve(import.meta.dirname, '..');

/** Answers every question so its dimension lands on `target` (1-5), respecting reverse flags. */
function answerAll(test: TestDef, target: (q: { dim: string }) => number): Answer[] {
  return (test.questions ?? []).map((q) => {
    const t = target(q);
    return { id: q.id, v: q.reverse ? 6 - t : t };
  });
}

function testOf(slug: string): TestDef {
  const t = getTest(slug);
  assert.ok(t, `test ${slug} should exist`);
  return t;
}

test('registry: thirteen tests, unique slugs, sorted by order, every JSON file registered', () => {
  assert.equal(TESTS.length, 13);
  const slugs = TESTS.map((t) => t.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  const orders = TESTS.map((t) => t.order);
  assert.deepEqual(
    orders,
    [...orders].sort((a, b) => a - b)
  );

  const dir = path.join(root, 'src/data/tests');
  const jsonFiles = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  assert.equal(jsonFiles.length, TESTS.length, 'every JSON in src/data/tests should be registered in index.ts');

  for (const t of TESTS) {
    assert.ok(t.title && t.tagline && t.metaDescription, `${t.slug} needs copy`);
    assert.ok(t.priceUsd >= 5 && t.priceUsd <= 20, `${t.slug} price looks wrong`);
    assert.ok((t.locked ?? []).length >= 3, `${t.slug} needs locked bullets`);
    assert.ok((t.faq ?? []).length >= 3, `${t.slug} needs FAQ`);
  }
});

test('generic tests: question banks are valid and sessions are balanced', () => {
  const expected: Record<string, number> = {
    'type-16': 32,
    'attachment-style': 30,
    'love-languages': 30,
    'communication-style': 24,
    'learning-style': 20,
    'overseas-adjustment': 30,
    'burnout-check': 24,
    'money-personality': 20,
    'major-fit': 32,
    'friendship-style': 24,
    'study-habits': 24,
    'toxic-friendship': 20,
  };
  for (const t of TESTS.filter((x) => x.engine !== 'career')) {
    const dims = (t.dimensions ?? []).map((d) => d.key);
    assert.ok(dims.length >= 2, `${t.slug} needs dimensions`);
    const qs = t.questions ?? [];
    const ids = qs.map((q) => q.id);
    assert.equal(new Set(ids).size, ids.length, `${t.slug} has duplicate question ids`);
    for (const q of qs) {
      assert.ok(dims.includes(q.dim), `${t.slug}: question ${q.id} uses unknown dim ${q.dim}`);
      assert.ok(q.text.trim().length > 10, `${t.slug}: question ${q.id} text too short`);
    }
    for (const d of dims) {
      const bankSize = qs.filter((q) => q.dim === d).length;
      const want = t.perDim?.[d];
      assert.ok(bankSize > 0, `${t.slug}: dim ${d} has no questions`);
      if (want !== undefined) assert.ok(want <= bankSize, `${t.slug}: perDim ${d}=${want} > bank ${bankSize}`);
    }
    assert.equal(sessionSize(t), expected[t.slug], `${t.slug} session size`);
    assert.ok(minAnswersFor(t) < sessionSize(t), `${t.slug} min answers should be below session size`);
  }
});

test('every profile of every generic test is reachable by some score combination', () => {
  for (const t of TESTS.filter((x) => x.engine !== 'career')) {
    const profiles = t.profiles ?? {};
    const keys = Object.keys(profiles);
    assert.ok(keys.length >= 3, `${t.slug} needs profiles`);
    for (const key of keys) {
      const dims: Record<string, number> = {};
      for (const d of t.dimensions ?? []) dims[d.key] = 0;
      if (t.engine === 'dichotomy') {
        for (const [a, b] of t.pairs ?? []) dims[key.includes(a) ? a : b] = 90;
      } else if (t.engine === 'quadrant') {
        const entry = Object.entries(t.quadrants ?? {}).find(([, v]) => v === key);
        assert.ok(entry, `${t.slug}: no quadrant maps to ${key}`);
        const [x, y] = entry[0].split('-');
        dims[t.axes!.x] = x === 'high' ? 80 : 20;
        dims[t.axes!.y] = y === 'high' ? 80 : 20;
      } else if (t.engine === 'top') {
        dims[key] = 90;
      } else if (t.engine === 'bands') {
        const idx = (t.bands ?? []).findIndex((b) => b.key === key);
        assert.ok(idx >= 0, `${t.slug}: no band for ${key}`);
        const bands = t.bands ?? [];
        const lo = idx === 0 ? 0 : bands[idx - 1]!.max;
        const value = Math.round((lo + bands[idx]!.max) / 2);
        for (const d of Object.keys(dims)) dims[d] = value;
      }
      const scores: GenericScores = { dims, answered: sessionSize(t) };
      const resolved = resolveResult(t, scores);
      assert.equal(resolved.key, key, `${t.slug}: expected ${key}`);
      assert.equal(resolved.profile.name, profiles[key].name);

      const report = buildGenericReport(t, scores);
      assert.ok(report.headline && report.summary, `${t.slug}/${key} report has headline + summary`);
      assert.ok(report.blocks.length >= 2, `${t.slug}/${key} report has blocks`);
      assert.ok(report.disclaimer.includes(t.disclaimer ? t.disclaimer.slice(0, 20) : 'self-reflection'));
    }
  }
});

test('dichotomy: 16 types, pairs and reverse-keyed items', () => {
  const t = testOf('type-16');
  // All "strongly agree" → first letter of each pair (E, S, T, J).
  const all5 = scoreTest(
    t,
    answerAll(t, () => 5)
  );
  assert.equal(resolveResult(t, all5).code, 'ESTJ');
  assert.equal(resolveResult(t, all5).profile.name, t.profiles!.ESTJ.name);

  // Target each second letter → INFP.
  const second = answerAll(t, (q) => (['I', 'N', 'F', 'P'].includes(q.dim) ? 5 : 1));
  assert.equal(resolveResult(t, scoreTest(t, second)).code, 'INFP');

  // All neutral → first letters, still a valid profile.
  const neutral = resolveResult(
    t,
    scoreTest(
      t,
      answerAll(t, () => 3)
    )
  );
  assert.ok(t.profiles![neutral.code!], 'neutral answers should still map to a profile');

  // Reverse item: answering 1 on a reverse-keyed item scores 100 on that dimension.
  const rev = t.questions!.find((q) => q.reverse)!;
  const scores = scoreTest(t, [{ id: rev.id, v: 1 }]);
  assert.equal(scores.dims[rev.dim], 100);
  // Non-reverse item: answering 1 scores 0.
  const fwd = t.questions!.find((q) => !q.reverse && q.dim === rev.dim)!;
  assert.equal(scoreTest(t, [{ id: fwd.id, v: 1 }]).dims[rev.dim], 0);
});

test('quadrant: attachment axes map anxiety/avoidance to the right style', () => {
  const t = testOf('attachment-style');
  const style = (anxiety: number, avoidance: number) => {
    const scores = scoreTest(
      t,
      answerAll(t, (q) => (q.dim === 'anxiety' ? anxiety : avoidance))
    );
    return resolveResult(t, scores);
  };
  assert.equal(style(1, 1).key, t.quadrants!['low-low']);
  assert.equal(style(5, 1).key, t.quadrants!['low-high']);
  assert.equal(style(1, 5).key, t.quadrants!['high-low']);
  assert.equal(style(5, 5).key, t.quadrants!['high-high']);
  // Neutral sits on the high side of each axis (>= 50) consistently.
  const neutral = style(3, 3);
  assert.ok(t.profiles![neutral.key]);
});

test('top: highest-scoring dimension becomes the primary result', () => {
  const love = testOf('love-languages');
  const scores = scoreTest(
    love,
    answerAll(love, (q) => (q.dim === 'time' ? 5 : 2))
  );
  const res = resolveResult(love, scores);
  assert.equal(res.key, 'time');
  assert.equal(res.code, null);
  const preview = buildPreview(love, scores);
  assert.equal(preview.resultName, love.profiles!.time.name);
  assert.equal(preview.resultCode, null);
  assert.equal(preview.showBars, true);

  const money = testOf('money-personality');
  const mScores = scoreTest(
    money,
    answerAll(money, (q) => (q.dim === 'giver' ? 4 : 2))
  );
  assert.equal(resolveResult(money, mScores).key, 'giver');
});

test('bands: burnout and overseas tests map overall score to low / moderate / high', () => {
  const burnout = testOf('burnout-check');
  const level = (v: number) =>
    resolveResult(
      burnout,
      scoreTest(
        burnout,
        answerAll(burnout, () => v)
      )
    ).key;
  assert.equal(level(1), 'low');
  assert.equal(level(2), 'low'); // 25
  assert.equal(level(3), 'moderate'); // 50
  assert.equal(level(4), 'high'); // 75
  assert.equal(level(5), 'high');

  const overseas = testOf('overseas-adjustment');
  const oLevel = (v: number) =>
    resolveResult(
      overseas,
      scoreTest(
        overseas,
        answerAll(overseas, () => v)
      )
    ).key;
  assert.equal(oLevel(1), 'low');
  assert.equal(oLevel(3), 'moderate');
  assert.equal(oLevel(5), 'high');
});

test('cleanTestAnswers drops unknown, duplicate, out-of-range and malformed answers', () => {
  const t = testOf('learning-style');
  const id = t.questions![0].id;
  const cleaned = cleanTestAnswers(t, [
    { id, v: 5 },
    { id, v: 2 }, // duplicate
    { id: 'nope', v: 3 },
    { id: t.questions![1].id, v: 0 },
    { id: t.questions![2].id, v: 6 },
    { id: t.questions![3].id, v: 2.5 },
    { id: t.questions![4].id, v: '4' },
    null,
    'x',
  ]);
  assert.deepEqual(cleaned, [
    { id, v: 5 },
    { id: t.questions![4].id, v: 4 },
  ]);
  assert.deepEqual(cleanTestAnswers(t, 'not-an-array'), []);
});

test('preview never leaks paid profile fields', () => {
  for (const t of TESTS.filter((x) => x.engine !== 'career')) {
    const scores = scoreTest(
      t,
      answerAll(t, () => 3)
    );
    const preview = buildPreview(t, scores);
    const resolved = resolveResult(t, scores);
    const json = JSON.stringify(preview);
    assert.equal(preview.resultSummary, resolved.profile.summary, `${t.slug} preview shows result summary teaser`);
    for (const field of ['strengths', 'growth', 'work', 'relationships', 'tips', 'profile', 'summary']) {
      assert.ok(!(field in preview), `${t.slug} preview leaks ${field}`);
    }
    for (const secret of [
      ...(resolved.profile.strengths ?? []),
      ...(resolved.profile.growth ?? []),
      ...(resolved.profile.tips ?? []),
      ...(resolved.profile.work ? [resolved.profile.work] : []),
      ...(resolved.profile.relationships ? [resolved.profile.relationships] : []),
    ]) {
      assert.ok(!json.includes(secret), `${t.slug} preview leaks paid profile copy`);
    }
    assert.ok(preview.bars.length === (t.dimensions ?? []).length);
    assert.equal(preview.showBars, t.showBars !== false);
  }
});

test('career bank has interests, 26 roles, and interest items drive RIASEC scores', () => {
  assert.equal(jobs.roles.length, 26);
  const codes = new Set(questions.interests.map((q) => q.code));
  assert.equal(questions.interests.length, 36);
  assert.equal(codes.size, 6);
  assert.equal(questions.career.length, 6);

  // Interests only: high on Investigative, low on everything else.
  const interestAnswers = questions.interests.map((q) => {
    const target = q.code === 'I' ? 5 : 1;
    return { id: q.id, v: q.reverse ? 6 - target : target };
  });
  const scores = scoreAnswers(interestAnswers);
  assert.equal(scores.answered.interest, 36);
  assert.equal(scores.answered.career, 0);
  assert.equal(scores.riasec.I, 100);
  for (const c of RIASEC_CODES.filter((x) => x !== 'I')) assert.equal(scores.riasec[c], 0);
  assert.equal(riasecCode(scores.riasec).length, 3);
  assert.ok(riasecCode(scores.riasec).startsWith('I'));

  // Big Five reverse flags still work.
  const o5 = questions.bigfive.find((q) => q.trait === 'O' && !q.reverse)!;
  const oRev = questions.bigfive.find((q) => q.trait === 'O' && q.reverse)!;
  assert.equal(scoreAnswers([{ id: o5.id, v: 5 }]).bigfive.O, 100);
  assert.equal(scoreAnswers([{ id: oRev.id, v: 1 }]).bigfive.O, 100);

  // Career choices still add weight and rankRoles returns all 26 roles sorted by fit.
  const careerAnswers = questions.career.map((q) => {
    let best = 0;
    let bestW = -1;
    q.options.forEach((o, i) => {
      const w = Number(o.weights.I ?? 0);
      if (w > bestW) {
        bestW = w;
        best = i;
      }
    });
    return { id: q.id, v: best };
  });
  assert.equal(cleanAnswers(careerAnswers).length, 6);
  assert.equal(cleanAnswers([{ id: questions.interests[0].id, v: 6 }]).length, 0);

  const all = scoreAnswers([...interestAnswers, ...careerAnswers]);
  assert.equal(all.answered.career, 6);
  assert.ok(all.riasec.I >= 90);
  const ranked = rankRoles(all);
  assert.equal(ranked.length, 26);
  for (let i = 1; i < ranked.length; i++) assert.ok(ranked[i - 1].fit >= ranked[i].fit);
  assert.ok(ranked[0].fit >= 0 && ranked[0].fit <= 100);
});

test('checkoutProductFor: shared product + custom_price by default, slug map optional', () => {
  const env = (vars: Record<string, string>) => vars as unknown as Env;
  // Zero-config default: every test reuses CREEM_PRODUCT_ID and passes its own price in cents.
  assert.deepEqual(checkoutProductFor(env({ CREEM_PRODUCT_ID: 'prod_main' }), 'type-16', 9.9), {
    productId: 'prod_main',
    customPrice: 990,
  });
  assert.deepEqual(checkoutProductFor(env({ CREEM_PRODUCT_ID: 'prod_main' }), 'money-personality', 5.9), {
    productId: 'prod_main',
    customPrice: 590,
  });
  assert.deepEqual(checkoutProductFor(env({ CREEM_PRODUCT_ID: 'prod_main' }), 'attachment-style', 6.99), {
    productId: 'prod_main',
    customPrice: 699,
  });
  // Optional override: a slug mapped in CREEM_PRODUCT_IDS uses its own product price.
  assert.deepEqual(
    checkoutProductFor(
      env({ CREEM_PRODUCT_IDS: '{"type-16":"prod_16"}', CREEM_PRODUCT_ID: 'prod_main' }),
      'type-16',
      9.9
    ),
    { productId: 'prod_16' }
  );
  // Nothing configured → null.
  assert.equal(checkoutProductFor(env({}), 'type-16', 9.9), null);
  assert.equal(productIdFor(env({ CREEM_PRODUCT_ID: 'prod_main' }), 'type-16'), 'prod_main');
  assert.equal(productIdFor(env({ CREEM_PRODUCT_IDS: 'not json' }), 'money-personality'), '');
  assert.equal(productIdFor(env({ CREEM_PRODUCT_IDS: '{"money-personality": 12}' }), 'money-personality'), '');
  assert.equal(productIdFor(env({}), 'type-16'), '');
});

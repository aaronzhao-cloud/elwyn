import test from 'node:test';
import assert from 'node:assert/strict';
import { rankRoles, type Scores } from '../functions/_lib/scoring';
import { buildFallbackReport, REPORT_VERSION } from '../functions/_lib/report';

function scores(
  bigfive: Partial<Record<'O' | 'C' | 'E' | 'A' | 'N', number>>,
  riasec?: Partial<Record<'R' | 'I' | 'A' | 'S' | 'E' | 'C', number>>
): Scores {
  return {
    bigfive: { O: 50, C: 50, E: 50, A: 50, N: 50, ...bigfive },
    riasec: { R: 31, I: 32, A: 56, S: 38, E: 38, C: 31, ...riasec },
    answered: { bigfive: 20, career: 6, interest: 30 },
  };
}

test('report: all-neutral answers do not claim a clearest trait or inflated 90%+ matches', () => {
  const s = scores({});
  const ranked = rankRoles(s);
  const report = buildFallbackReport(s, ranked, 'en');
  assert.equal(report.version, REPORT_VERSION);
  assert.doesNotMatch(report.summary, /clearest trait/i);
  assert.match(report.summary, /balanced/i);
  assert.ok(ranked[0].fit <= 70, `flat profile should not score ${ranked[0].fit}%`);
  for (const r of report.roles) {
    assert.doesNotMatch(r.strengths.join(' '), /Emotional reactivity/);
    assert.ok(
      r.strengths.every((line) => !line.includes('{')),
      'placeholders filled'
    );
  }
});

test('report: high emotional reactivity is a gap, never a strength', () => {
  const s = scores({ N: 82, O: 60 }, { A: 70, S: 60 });
  const ranked = rankRoles(s);
  const report = buildFallbackReport(s, ranked, 'en');
  for (const r of report.roles) {
    assert.doesNotMatch(r.strengths.join(' '), /Emotional reactivity/);
  }
  assert.ok(report.roles.some((r) => r.gaps.join(' ').includes('Emotional reactivity')));
});

test('report: no leftover template placeholders in any locale', () => {
  const s = scores({ O: 70, C: 60, E: 40, A: 55, N: 35 }, { I: 70, A: 65, S: 55 });
  const ranked = rankRoles(s);
  for (const lang of ['en', 'de', 'ja', 'ko', 'th'] as const) {
    const report = buildFallbackReport(s, ranked, lang);
    assert.doesNotMatch(
      JSON.stringify(report),
      /\{(name|score|need|you|tip|first|second|third|others|trait|phrase|gap|watchOut)\}/
    );
  }
});

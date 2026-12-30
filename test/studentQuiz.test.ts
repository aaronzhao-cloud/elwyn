import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  STUDENT_QUIZ_URL,
  buildStudentResultFilename,
  buildStudentShareUrl,
  decodeStudentAnswers,
  encodeStudentAnswers,
} from '../src/utils/studentQuiz.ts';

const sample = [
  'planner',
  'focuser',
  'planner',
  'planner',
  'planner',
  'focuser',
  'focuser',
  'planner',
  'focuser',
  'connector',
  'connector',
  'maker',
];

test('student quiz: 12 answers round-trip through the short deep-link token', () => {
  const code = encodeStudentAnswers(sample);
  assert.equal(code, 'p.f.p.p.p.f.f.p.f.c.c.m');
  assert.deepEqual(decodeStudentAnswers(code, 12), sample);
  assert.equal(buildStudentShareUrl(sample), `${STUDENT_QUIZ_URL}?a=${code}`);
});

test('student quiz: malformed or wrong-length deep links are rejected instead of guessing', () => {
  assert.equal(decodeStudentAnswers(null), null);
  assert.equal(decodeStudentAnswers(''), null);
  assert.equal(decodeStudentAnswers('p.f.p'), null);
  assert.equal(decodeStudentAnswers('p.f.p.p.p.f.f.p.f.c.c.x'), null);
  assert.equal(decodeStudentAnswers('p.f.p.p.p.f.f.p.f.c.c'), null);
  assert.ok((decodeStudentAnswers(sample.join('.'), 12) ?? []).every(Boolean));
  assert.equal(buildStudentShareUrl(['not-a-type']), STUDENT_QUIZ_URL);
});

test('student quiz: downloaded card filenames stay safe and type-specific', () => {
  assert.equal(buildStudentResultFilename('planner'), 'elwyn-student-personality-planner.png');
  assert.equal(buildStudentResultFilename('focuser'), 'elwyn-student-personality-focuser.png');
  assert.equal(buildStudentResultFilename('whatever'), 'elwyn-student-personality-result.png');
});

test('student quiz: S3 result actions, deep links, CTAs and analytics are wired', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const view = fs.readFileSync(path.join(root, 'src/components/pages/StudentQuizHero.astro'), 'utf8');
  const index = fs.readFileSync(path.join(root, 'src/components/pages/TestsIndexView.astro'), 'utf8');

  for (const id of ['sq-copy', 'sq-download', 'sq-share', 'sq-retake', 'sq-toast', 'sq-result-actions']) {
    assert.match(view, new RegExp(`id="${id}"`), `${id} missing`);
  }
  for (const event of [
    'student_quiz_view',
    'student_quiz_start',
    'student_quiz_complete',
    'student_quiz_copy',
    'student_quiz_download',
    'student_quiz_share',
    'student_quiz_share_open',
    'student_quiz_restore_invalid',
    'student_quiz_retake',
    'student_quiz_cta_click',
  ]) {
    assert.match(view, new RegExp(`'${event}'`), `${event} tracking missing`);
  }
  assert.match(view, /navigator\.clipboard/);
  assert.match(view, /canvas\.toBlob/);
  assert.match(view, /link\.download\s*=/);
  assert.match(view, /navigator\.share/);
  assert.match(view, /href="\/tests\/type-16\/"/);
  assert.match(view, /href="\/tests\/study-habits\/"/);
  assert.match(view, /href="\/sample-report\/"/);
  assert.match(view, /href="#all-tests"/);
  assert.match(index, /id="all-tests"/);
  assert.ok(!/href="#"|javascript:void\(0\)/i.test(view), 'no dead links/buttons');
});

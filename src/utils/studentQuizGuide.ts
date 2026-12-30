export type StudentQuizGuideFaq = { q: string; a: string };

export const STUDENT_QUIZ_GUIDE_PATH = '/guides/student-personality-quiz/';
export const STUDENT_QUIZ_GUIDE_URL = 'https://elwyn.app/guides/student-personality-quiz/';
export const STUDENT_QUIZ_GUIDE_TITLE = 'Student Personality Quiz Guide: Types, Scoring & FAQ | Elwyn';
export const STUDENT_QUIZ_GUIDE_HEADLINE = 'Student personality quiz guide: types, scoring & FAQ';
export const STUDENT_QUIZ_GUIDE_DESCRIPTION =
  'How the Elwyn student personality quiz works: 4 student types, 12 scenario questions, exact scoring rules, free result, FAQ and checked comparisons.';
export const STUDENT_QUIZ_GUIDE_CHECKED_AT = '2026-12-30';

export type StudentQuizGuideType = {
  key: 'focuser' | 'connector' | 'maker' | 'planner';
  name: string;
  emoji: string;
  color: string;
  soft: string;
  tagline: string;
  summary: string;
  study: string;
  group: string;
  watchOut: string;
};

/** Mirrors the four result types used by the live 12-question quiz on /tests/. */
export const STUDENT_QUIZ_GUIDE_TYPES: StudentQuizGuideType[] = [
  {
    key: 'focuser',
    name: 'The Deep Focuser',
    emoji: '🌙',
    color: '#6161FF',
    soft: '#EDEDFF',
    tagline: 'You focus best when you can go all in.',
    summary:
      'You like to understand things properly, not just get them done. A quiet space and a clear target help you do your best work.',
    study: 'One quiet session with a single goal beats a crowded group chat.',
    group: 'You check the facts and finish the hard part the group is avoiding.',
    watchOut: "Tell your group what you're working on early — don't wait until it's finished.",
  },
  {
    key: 'connector',
    name: 'The Project Connector',
    emoji: '🤝',
    color: '#DB2777',
    soft: '#FCE7F3',
    tagline: 'You make the group work — and make it feel easy.',
    summary:
      'You notice how everyone is doing, not just what the task says. You learn by talking things through and keeping people connected.',
    study: "Explain a topic out loud to a friend and you'll remember it faster.",
    group: 'You keep the group talking and make sure nobody gets left out.',
    watchOut: 'Not everyone needs a check-in — give quiet classmates a little space.',
  },
  {
    key: 'maker',
    name: 'The Curious Maker',
    emoji: '✨',
    color: '#D97706',
    soft: '#FEF3C7',
    tagline: 'You learn by trying, testing and asking why.',
    summary:
      "You get curious fast and like to try things your own way. Projects feel best when there's room to experiment and make something new.",
    study: "Try practice questions first; your mistakes show you what's worth learning.",
    group: "You're the one who throws in a fresh idea when the group is stuck.",
    watchOut: 'Pick one idea and finish it before chasing the next one.',
  },
  {
    key: 'planner',
    name: 'The Steady Planner',
    emoji: '🗂️',
    color: '#0D9488',
    soft: '#CCFBF1',
    tagline: 'You feel calm when you know the next step.',
    summary:
      "You like clear deadlines, a sensible plan and a bit of headroom. Friends and group mates trust you because you don't forget the details.",
    study: 'Break revision into short daily lists and tick them off as you go.',
    group: 'You turn a vague project into a simple plan with real deadlines.',
    watchOut: 'A plan is a guide, not a rule — leave room for surprises.',
  },
];

/** Real sample calculated from the 12 demo answers shown on /tests/. */
export const STUDENT_QUIZ_GUIDE_SAMPLE = [
  { key: 'planner' as const, count: 5, pct: 42 },
  { key: 'focuser' as const, count: 4, pct: 33 },
  { key: 'connector' as const, count: 2, pct: 17 },
  { key: 'maker' as const, count: 1, pct: 8 },
];

export const STUDENT_QUIZ_GUIDE_FAQ: StudentQuizGuideFaq[] = [
  {
    q: 'Is the student personality quiz free?',
    a: 'Yes. The Elwyn Student Personality Quiz is free: answer 12 scenario questions, see your student type, your four scores and three practical tips, then copy the summary, download a share card or share a result link. No account or email is needed, and this 12-question quiz has no paid tier.',
  },
  {
    q: 'How many questions are there and how long does it take?',
    a: 'There are 12 scenario questions about school, studying, group projects and free time. Each question has four options and the whole quiz takes about 3 minutes on a phone or computer.',
  },
  {
    q: 'How is my student type calculated?',
    a: 'Each option is mapped to one of four student types. Elwyn counts how many of your 12 answers point to each type, and the type with the highest count becomes your top result. The other three counts are shown as score bars out of 12. The scoring is deterministic and runs in your browser — no model writes your type.',
  },
  {
    q: 'What happens if two types have the same score?',
    a: 'Ties are broken by a fixed order: The Deep Focuser, The Project Connector, The Curious Maker, then The Steady Planner. The type listed first wins the tie.',
  },
  {
    q: 'What are the four student types?',
    a: 'The Deep Focuser learns best in quiet, focused sessions; The Project Connector learns by talking things through and keeping a group connected; The Curious Maker learns by experimenting and asking why; The Steady Planner feels calm with clear deadlines and a simple plan. All four are descriptions for reflection, not fixed labels.',
  },
  {
    q: 'Is this a real psychological test or a diagnosis?',
    a: 'No. It is a short self-reflection quiz built around everyday student scenarios. It is not a clinical assessment, diagnosis, medical advice, Big Five test or MBTI test, and your study habits can change over time.',
  },
  {
    q: 'Can I share my result without asking someone to retake the quiz?',
    a: 'Yes. When you finish, Share result encodes your 12 answers into a short link using the letters f, c, m and p. Anyone who opens that link sees the same result and scores on elwyn.app/tests/, and you can also copy a text summary or download a 1080×1350 PNG result card.',
  },
  {
    q: 'Can teachers use it as a classroom ice-breaker?',
    a: 'Yes. It is a free 3-minute ice-breaker or study-skills warm-up for students, with no sign-up or app install. It is a light self-reflection exercise rather than a graded assessment, so let students keep their result private if they prefer.',
  },
  {
    q: 'Does the quiz work on a phone?',
    a: 'Yes. The quiz runs in the browser on phones and computers, with no app download. On a 390px-wide phone screen the first question and all four answer options fit in the first screen.',
  },
  {
    q: 'Where are my answers stored?',
    a: 'Your answers stay in your browser and are encoded into the result link when you finish, so no account is created. Elwyn does not ask for your name or email. Analytics records anonymous usage events such as quiz started, completed or shared, and does not send your answer text.',
  },
];

export const STUDENT_QUIZ_GUIDE_SOURCES = [
  {
    label: 'Elwyn — Student Personality Quiz',
    href: 'https://elwyn.app/tests/',
    note: 'The live 12-question quiz this guide explains; checked 2026-12-30.',
  },
  {
    label: 'Elwyn — 16 Personality Types Test',
    href: 'https://elwyn.app/tests/type-16/',
    note: 'A longer 32-question Elwyn personality test, linked after the student result.',
  },
  {
    label: 'Elwyn — Study Habits Quiz',
    href: 'https://elwyn.app/tests/study-habits/',
    note: 'A 24-question Elwyn quiz focused on study habits.',
  },
  {
    label: 'Elwyn — Sample full report',
    href: 'https://elwyn.app/sample-report/',
    note: 'Preview of the optional detailed reports offered on other Elwyn tests.',
  },
  {
    label: 'MyPeeps for Teachers',
    href: 'https://mypeeps.ai/for-teachers',
    note: 'Comparison reference: 12 questions, about 3 minutes, 16 team roles, free for teachers; checked 2026-12-30.',
  },
  {
    label: 'Big Five for Teachers',
    href: 'https://bigfivepersonality.me/for-teachers',
    note: 'Comparison reference: IPIP-50, 50 questions, about 7 minutes, classroom use; checked 2026-12-30.',
  },
  {
    label: 'Big Five Test for Educators',
    href: 'https://bigfive-test.com/educators',
    note: 'Comparison reference: 120 questions, about 10 minutes, up to 100 participants, 40+ languages; checked 2026-12-30.',
  },
  {
    label: 'How Well Do You Really Know — Personality Test',
    href: 'https://howwelldoyoureallyknow.com/personality-test/',
    note: 'Comparison reference: 12 questions, about 2 minutes, 4 types, student ice-breaker; checked 2026-12-30.',
  },
];

export type DailyGuideFaq = { q: string; a: string };

export const DAILY_GUIDE_PATH = '/daily/guide/';
export const DAILY_GUIDE_URL = 'https://elwyn.app/daily/guide/';
export const DAILY_GUIDE_TITLE = 'Daily Personality Quiz Guide: Scoring, 5 Axes & FAQ | Elwyn';
export const DAILY_GUIDE_HEADLINE = 'Daily Personality Quiz guide';
export const DAILY_GUIDE_DESCRIPTION =
  'How the Elwyn daily personality quiz works: 5 axes, scoring formula, 10 archetypes, FAQ and a checked comparison with other daily personality tests.';
export const DAILY_GUIDE_CHECKED_AT = '2026-12-30';

export const DAILY_GUIDE_FAQ: DailyGuideFaq[] = [
  {
    q: 'Is the daily personality quiz free?',
    a: "Yes. Every daily question and result is free, with no account, email or app download. Elwyn's optional 16-type test also gives a free result; its full report is a separate one-time purchase.",
  },
  {
    q: 'Do I need an account or app?',
    a: 'No. It runs in your browser at elwyn.app/daily/. Your answer history is stored in this browser with localStorage, not in an account.',
  },
  {
    q: 'How often does a new question appear?',
    a: 'One question rotates in each local calendar day from a bank of 15 scenarios. The bank repeats after 15 days, while your 5-axis profile keeps averaging every day you answered.',
  },
  {
    q: 'How is my 5-axis score calculated?',
    a: 'Each option gives each axis a weight from -3 to +3. Across all answered days, Elwyn averages those weights and converts each axis with 50 + (average weight × 14), rounded and limited to 12–96. Values 68 and above get the high label; 32 and below get the low label; the rest use the middle label.',
  },
  {
    q: 'How is my archetype chosen?',
    a: 'Elwyn takes your two highest axes and maps that pair to one of 10 two-axis archetypes. Ties are broken by the fixed axis order: Curiosity, Drive, Warmth, Structure, Play.',
  },
  {
    q: 'Is this a clinical personality test?',
    a: "No. The Daily Personality Quiz is a short self-reflection exercise built on Elwyn's own 5-axis model. It is not a clinical assessment, diagnosis, or medical advice. The 16-type test is a separate Elwyn test.",
  },
  {
    q: "Can I change today's answer or skip a day?",
    a: "Yes. Use Reset today to clear only today's answer; earlier days stay in your profile. Skipping a day does not reset your profile, because Elwyn averages the days you actually answered.",
  },
  {
    q: 'Where is my data stored?',
    a: 'Your daily answers and progress are stored in this browser under elwyn_daily_profile_v1. Clearing site data removes them. Elwyn does not ask for your name or email, and analytics records anonymous usage events such as question answered and result shown.',
  },
];

export const DAILY_GUIDE_SOURCES = [
  {
    label: 'Elwyn — Daily Personality Quiz',
    href: 'https://elwyn.app/daily/',
    note: 'The live quiz this guide explains.',
  },
  {
    label: 'Elwyn — 16 Personality Types Test',
    href: 'https://elwyn.app/tests/type-16/',
    note: 'The optional full test linked from the result page.',
  },
  {
    label: 'Elwyn — Sample full report',
    href: 'https://elwyn.app/sample-report/',
    note: 'What a paid Elwyn report looks like.',
  },
  {
    label: 'AmIThis: Personality Quiz — App Store',
    href: 'https://apps.apple.com/cn/app/amithis-personality-quiz/id6761609399',
    note: 'Comparison reference: daily dilemma app with 5 axes and 16 archetypes.',
  },
  {
    label: 'TrueYou Daily Personality Test — App Store',
    href: 'https://apps.apple.com/us/app/trueyou-daily-personality-test/id1637712857',
    note: 'Comparison reference: daily quiz, mood check-in and AI coach app.',
  },
  {
    label: 'Soulwisp',
    href: 'https://soulwisp.com/',
    note: 'Comparison reference: free personality quizzes and friend challenges.',
  },
  {
    label: 'FermatMind tests',
    href: 'https://fermatmind.com/en/tests',
    note: 'Comparison reference: large test directory.',
  },
];

export function buildDailyGuideSchema() {
  const organization = { '@type': 'Organization', name: 'Elwyn', url: 'https://elwyn.app' };
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: DAILY_GUIDE_HEADLINE,
      description: DAILY_GUIDE_DESCRIPTION,
      mainEntityOfPage: { '@type': 'WebPage', '@id': DAILY_GUIDE_URL },
      datePublished: DAILY_GUIDE_CHECKED_AT,
      dateModified: DAILY_GUIDE_CHECKED_AT,
      author: organization,
      publisher: organization,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Elwyn', item: 'https://elwyn.app/' },
        { '@type': 'ListItem', position: 2, name: 'Daily Personality Quiz', item: 'https://elwyn.app/daily/' },
        { '@type': 'ListItem', position: 3, name: 'Guide', item: DAILY_GUIDE_URL },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: DAILY_GUIDE_FAQ.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    },
  ];
}
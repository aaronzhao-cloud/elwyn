/**
 * Daily personality quiz model.
 *
 * Pure functions only — imported by both the static Astro page (server build)
 * and the browser script, so the same date key always produces the same
 * question and the same answer always produces the same 5-axis profile.
 */

export type AxisKey = 'curiosity' | 'drive' | 'warmth' | 'structure' | 'play';
export type AxisWeights = Record<AxisKey, number>;

export interface DailyAxis {
  key: AxisKey;
  name: string;
  short: string;
  color: string;
  high: string;
  mid: string;
  low: string;
}

export interface DailyOption {
  text: string;
  insight: string;
  weights: AxisWeights;
}

export interface DailyQuestion {
  id: string;
  scene: string;
  prompt: string;
  options: DailyOption[];
}

export interface DailyArchetype {
  name: string;
  tagline: string;
  summary: string;
}

export interface DailyResultAxis {
  key: AxisKey;
  name: string;
  short: string;
  color: string;
  value: number;
  weight: number;
  label: string;
}

export interface DailyResult {
  axes: DailyResultAxis[];
  top: [AxisKey, AxisKey];
  archetype: DailyArchetype;
}

const w = (
  curiosity: number,
  drive: number,
  warmth: number,
  structure: number,
  play: number
): AxisWeights => ({ curiosity, drive, warmth, structure, play });

export const DAILY_AXES: DailyAxis[] = [
  {
    key: 'curiosity',
    name: 'Curiosity',
    short: 'Explorer',
    color: '#8B8BFF',
    high: 'Explorer',
    mid: 'Open-minded',
    low: 'Grounded',
  },
  {
    key: 'drive',
    name: 'Drive',
    short: 'Achiever',
    color: '#FFB15C',
    high: 'Achiever',
    mid: 'Steady',
    low: 'Easygoing',
  },
  {
    key: 'warmth',
    name: 'Warmth',
    short: 'Big-hearted',
    color: '#FF7DB8',
    high: 'Big-hearted',
    mid: 'Kind',
    low: 'Independent',
  },
  {
    key: 'structure',
    name: 'Structure',
    short: 'Planner',
    color: '#5FD6C8',
    high: 'Planner',
    mid: 'Balanced',
    low: 'Flexible',
  },
  {
    key: 'play',
    name: 'Play',
    short: 'Spark',
    color: '#F8D45A',
    high: 'Playful',
    mid: 'Lighthearted',
    low: 'Serious',
  },
];

export const DAILY_AXIS_ORDER: AxisKey[] = DAILY_AXES.map((a) => a.key);

export const DAILY_QUESTIONS: DailyQuestion[] = [
  {
    id: 'q01-free-saturday',
    scene: 'A free Saturday opens up with nothing on the calendar.',
    prompt: 'What is your first move?',
    options: [
      {
        text: 'Follow a random idea wherever it goes',
        insight: 'You let curiosity set the agenda before the day has a chance to get ordinary.',
        weights: w(3, 0, 0, -2, 2),
      },
      {
        text: 'Get a head start on a personal goal',
        insight: 'You feel best when the day has a direction and you are already moving.',
        weights: w(0, 3, 0, 2, -1),
      },
      {
        text: 'Text someone you miss and make a day of it',
        insight: 'Your first instinct is connection — and you like to turn it into an occasion.',
        weights: w(0, 0, 3, 0, 2),
      },
    ],
  },
  {
    id: 'q02-friend-plan',
    scene: 'A friend pitches a plan that is exciting and slightly chaotic.',
    prompt: 'What do you say?',
    options: [
      {
        text: 'Say yes before overthinking it',
        insight: 'You trust momentum and fun more than a long risk assessment.',
        weights: w(2, 1, 1, -3, 3),
      },
      {
        text: 'Ask for the details and build a quick plan',
        insight: 'You want the adventure to work — so you turn excitement into steps.',
        weights: w(0, 2, 0, 3, -1),
      },
      {
        text: 'Join only if your close friends are in',
        insight: 'The people matter more than the plan; a familiar crew makes the risk worth it.',
        weights: w(0, 0, 3, 1, 1),
      },
    ],
  },
  {
    id: 'q03-new-place',
    scene: 'You arrive somewhere new for the first time.',
    prompt: 'What catches your eye first?',
    options: [
      {
        text: 'The hidden side street nobody found',
        insight: 'You are pulled toward the part of the map that has not been explained yet.',
        weights: w(3, 0, 0, -1, 2),
      },
      {
        text: 'How the space is organized and what to do first',
        insight: 'You orient yourself by making the place legible and useful.',
        weights: w(0, 1, 0, 3, -2),
      },
      {
        text: 'Who looks like they could use a friendly conversation',
        insight: 'You read a room through its people, not its floor plan.',
        weights: w(0, 0, 3, 0, 1),
      },
    ],
  },
  {
    id: 'q04-project-sideways',
    scene: 'A project goes sideways halfway through.',
    prompt: 'What is your instinct?',
    options: [
      {
        text: 'Pivot and test a brand-new angle',
        insight: 'Setbacks look like clues to you — a reason to explore a better route.',
        weights: w(3, 2, 0, -3, 1),
      },
      {
        text: 'Make a checklist and work through the blockers',
        insight: 'You steady the ship with a clear list and one deliberate move at a time.',
        weights: w(0, 2, 0, 3, -2),
      },
      {
        text: 'Check on the team and keep everyone calm',
        insight: 'You protect the people first; the plan can be rebuilt after the dust settles.',
        weights: w(0, 0, 3, 1, 0),
      },
    ],
  },
  {
    id: 'q05-sunday-reset',
    scene: 'You get a full Sunday to reset.',
    prompt: 'What does the day look like?',
    options: [
      {
        text: 'A museum, a new podcast, or a long walk with questions',
        insight: 'Rest, for you, still includes feeding your mind something interesting.',
        weights: w(3, 0, 0, -1, 1),
      },
      {
        text: 'A clean desk, a proper plan, and an early start',
        insight: 'A fresh week feels best when the surface is clear and the first step is decided.',
        weights: w(0, 2, 0, 3, -2),
      },
      {
        text: 'A long lazy lunch with your favorite people',
        insight: 'You recharge through warmth and unhurried time with people you love.',
        weights: w(0, 0, 3, 0, 2),
      },
    ],
  },
  {
    id: 'q06-unexpected-bonus',
    scene: 'A small unexpected bonus lands in your account.',
    prompt: 'What is your first instinct?',
    options: [
      {
        text: 'Book a spontaneous weekend trip',
        insight: 'You convert good news into a new experience while the feeling is still hot.',
        weights: w(2, 0, 0, -3, 3),
      },
      {
        text: 'Move it straight into savings and a clear plan',
        insight: 'You like money to mean future freedom, not a fleeting treat.',
        weights: w(0, 3, 0, 3, -2),
      },
      {
        text: 'Treat the people who helped you lately',
        insight: 'Good fortune feels bigger when it gets shared with the people around you.',
        weights: w(0, 0, 3, 0, 1),
      },
    ],
  },
  {
    id: 'q07-group-chat',
    scene: 'In a busy group chat, you are usually the one who...',
    prompt: 'Pick the role that fits you best.',
    options: [
      {
        text: 'Drops a weird question or a fresh idea',
        insight: 'You loosen the room up and give people something new to think about.',
        weights: w(3, 0, 0, -1, 3),
      },
      {
        text: 'Turns the chat into a plan with dates',
        insight: 'You are the one who makes a conversation actually happen in real life.',
        weights: w(0, 3, 0, 2, -2),
      },
      {
        text: 'Notices who got left out and checks in',
        insight: 'You pay attention to the quiet corners, not just the loudest message.',
        weights: w(0, 0, 3, 1, 0),
      },
    ],
  },
  {
    id: 'q08-big-decision',
    scene: 'You have an hour before a big decision.',
    prompt: 'What helps you most?',
    options: [
      {
        text: 'Explore all the possibilities out loud',
        insight: 'You think by expanding — talking it through opens doors you could not see alone.',
        weights: w(3, 1, 0, -2, 1),
      },
      {
        text: 'Write the pros and cons and pick a target',
        insight: 'You trust a clear frame: write it down, choose, and commit.',
        weights: w(0, 3, 0, 3, -1),
      },
      {
        text: 'Talk it through with someone you trust',
        insight: 'You find clarity through connection and a familiar voice.',
        weights: w(1, 0, 3, 0, 1),
      },
    ],
  },
  {
    id: 'q09-new-trend',
    scene: 'A new trend seems to be everywhere.',
    prompt: 'What do you do?',
    options: [
      {
        text: 'Dig in and see what makes it tick',
        insight: 'You want the mechanics behind the hype before you form an opinion.',
        weights: w(3, 0, 0, -1, 1),
      },
      {
        text: 'Decide if it is worth adding to your routine',
        insight: 'You judge a trend by whether it earns a place in your routine.',
        weights: w(0, 2, 0, 2, -2),
      },
      {
        text: 'Share it with a friend and joke about it',
        insight: 'You turn the buzz into a shared moment — and make it fun rather than serious.',
        weights: w(0, 0, 2, 0, 3),
      },
    ],
  },
  {
    id: 'q10-dinner-party',
    scene: 'You are planning dinner for friends.',
    prompt: 'Where does your energy go?',
    options: [
      {
        text: 'Try a bold recipe no one has made before',
        insight: 'You want the evening to taste new — a little experiment adds the spark.',
        weights: w(3, 1, 1, -2, 2),
      },
      {
        text: 'Set a timeline and make a flawless checklist',
        insight: 'Your care shows up as being ready: good food, good timing, no chaos.',
        weights: w(0, 2, 0, 3, -2),
      },
      {
        text: 'Make it all about what everyone else loves',
        insight: 'You read the room like a menu and build the night around their favorites.',
        weights: w(0, 0, 3, 1, 1),
      },
    ],
  },
  {
    id: 'q11-neighbor-hard-time',
    scene: 'A neighbor is going through a hard week.',
    prompt: 'What do you do first?',
    options: [
      {
        text: 'Bring dinner and ask what they are curious about next',
        insight: 'You combine presence with a nudge forward: care first, then a new thought.',
        weights: w(2, 0, 3, 0, 1),
      },
      {
        text: 'Send a practical list of ways you can help',
        insight: 'You show love through useful structure, not just kind words.',
        weights: w(0, 1, 2, 3, 0),
      },
      {
        text: 'Rally the street to make a plan together',
        insight: 'You organize people around a shared problem and make support feel collective.',
        weights: w(0, 3, 2, 1, 0),
      },
    ],
  },
  {
    id: 'q12-messy-problem',
    scene: 'You are handed a messy problem with no instructions.',
    prompt: 'How do you begin?',
    options: [
      {
        text: 'Research it deeply and build a careful map',
        insight: 'You trust understanding first: gather the threads, then lay them out clearly.',
        weights: w(3, 1, 0, 2, -1),
      },
      {
        text: 'Pick a direction and start testing immediately',
        insight: 'You learn by moving and let the real world sort the good ideas from the bad.',
        weights: w(0, 3, 0, -1, 2),
      },
      {
        text: 'Ask who has solved something like this before',
        insight: 'You look for shared wisdom before turning people into sources and allies.',
        weights: w(1, 0, 3, 1, 0),
      },
    ],
  },
  {
    id: 'q13-team-behind',
    scene: 'A teammate is falling behind on a shared goal.',
    prompt: 'What is your move?',
    options: [
      {
        text: 'Jump in, rally them, and own the deadline together',
        insight: 'You combine momentum with loyalty: the goal matters, and so does the person.',
        weights: w(0, 3, 2, 1, 0),
      },
      {
        text: 'Quietly take the hardest piece yourself',
        insight: 'You protect the outcome by carrying weight without making a speech about it.',
        weights: w(0, 3, 0, 1, 0),
      },
      {
        text: 'Check what support they need before pushing',
        insight: 'You ask before you drive — progress is worth nothing if people are left behind.',
        weights: w(0, 0, 3, 1, 0),
      },
    ],
  },
  {
    id: 'q14-fun-competition',
    scene: 'A friendly competition with a fun prize is announced.',
    prompt: 'How do you play?',
    options: [
      {
        text: 'Go all in to win, and make it playful',
        insight: 'You bring ambition with a grin — the game is better when it is both serious and fun.',
        weights: w(1, 3, 0, -1, 2),
      },
      {
        text: 'Read the rules carefully and build a solid plan',
        insight: 'You win by preparing better, not by making the most noise.',
        weights: w(0, 2, 0, 3, -1),
      },
      {
        text: 'Play for the fun of it and cheer everyone on',
        insight: 'For you, the best part of the game is the energy it creates in the room.',
        weights: w(0, 0, 2, 0, 3),
      },
    ],
  },
  {
    id: 'q15-themed-party',
    scene: 'You are hosting a themed party.',
    prompt: 'What is your approach?',
    options: [
      {
        text: 'Plan a crisp schedule with playful surprises',
        insight: 'You make joy dependable: a clear plan, plus a few carefully placed surprises.',
        weights: w(0, 1, 1, 3, 2),
      },
      {
        text: 'Leave the details loose and improvise',
        insight: 'You trust the room to become what it needs to be once everyone is together.',
        weights: w(1, 0, 0, -2, 3),
      },
      {
        text: 'Build the whole night around one delightful surprise',
        insight: 'You design around curiosity — a single hook everyone will remember.',
        weights: w(3, 0, 1, -1, 2),
      },
    ],
  },
];

export const DAILY_ARCHETYPES: Record<string, DailyArchetype> = {
  'curiosity+drive': {
    name: 'The Trailblazer',
    tagline: 'Bold ideas, followed by motion.',
    summary: 'You are pulled toward what is new and then pushed to turn it into something real.',
  },
  'curiosity+warmth': {
    name: 'The Curious Heart',
    tagline: 'You ask questions and make people feel seen.',
    summary: 'Your attention goes outward: you want to understand the world and the people in it.',
  },
  'curiosity+structure': {
    name: 'The Thoughtful Architect',
    tagline: 'You explore widely, then build a map.',
    summary: 'You like fresh questions, but you trust a careful system to make sense of them.',
  },
  'curiosity+play': {
    name: 'The Daydreamer',
    tagline: 'A head full of sparks.',
    summary: 'You follow wonder for its own sake and bring lightness to the people around you.',
  },
  'drive+warmth': {
    name: 'The Quiet Captain',
    tagline: 'You lead by looking out for people.',
    summary: 'You want to move things forward, but you measure success by who comes with you.',
  },
  'drive+structure': {
    name: 'The Strategist',
    tagline: 'Calm, clear, and already three steps ahead.',
    summary: 'You turn big goals into tidy plans and keep moving when the path gets messy.',
  },
  'drive+play': {
    name: 'The Spark',
    tagline: 'Ambitious, but allergic to boring.',
    summary: 'You chase wins and make the chase fun — momentum is your natural state.',
  },
  'warmth+structure': {
    name: 'The Anchor',
    tagline: 'The person who makes things feel steady.',
    summary: 'You care deeply and show it through reliability: plans, follow-through, and quiet support.',
  },
  'warmth+play': {
    name: 'The Sunshine',
    tagline: 'Easy warmth, quick laughter.',
    summary: 'You brighten the room by noticing people and turning small moments into shared ones.',
  },
  'structure+play': {
    name: 'The Balancer',
    tagline: 'Serious enough to plan, light enough to improvise.',
    summary: 'You like a clean plan, but you leave room for delight — and you know when to bend the rules.',
  },
};

const AXIS_BY_KEY = Object.fromEntries(DAILY_AXES.map((a) => [a.key, a])) as Record<AxisKey, DailyAxis>;

export function axisLabel(axis: DailyAxis, value: number): string {
  if (value >= 68) return axis.high;
  if (value <= 32) return axis.low;
  return axis.mid;
}

/** Local calendar date key (YYYY-MM-DD). Use the viewer's calendar, not UTC. */
export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(dateKey: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return { year, month, day };
}

export function dayOfYear(dateKey: string): number {
  const parsed = parseDateKey(dateKey);
  if (!parsed) return 1;
  const start = Date.UTC(parsed.year, 0, 1);
  const current = Date.UTC(parsed.year, parsed.month - 1, parsed.day);
  return Math.floor((current - start) / 86_400_000) + 1;
}

/** Deterministic daily rotation: advances one question every local calendar day. */
export function dailyQuestionIndex(dateKey: string, total = DAILY_QUESTIONS.length): number {
  const parsed = parseDateKey(dateKey) ?? { year: 2026, month: 1, day: 1 };
  const utcDays = Math.floor(Date.UTC(parsed.year, parsed.month - 1, parsed.day) / 86_400_000);
  return ((utcDays % total) + total) % total;
}

export function getDailyQuestion(dateKey: string): { question: DailyQuestion; index: number; number: number } {
  const index = dailyQuestionIndex(dateKey);
  return { question: DAILY_QUESTIONS[index], index, number: dayOfYear(dateKey) };
}

export function normalizeWeights(weights: Partial<AxisWeights> | undefined): AxisWeights {
  return {
    curiosity: Number(weights?.curiosity) || 0,
    drive: Number(weights?.drive) || 0,
    warmth: Number(weights?.warmth) || 0,
    structure: Number(weights?.structure) || 0,
    play: Number(weights?.play) || 0,
  };
}

/** Average several daily answers (or a single one) into a 0–100 profile on each axis. */
export function buildResult(weightsList: Array<Partial<AxisWeights> | undefined>): DailyResult {
  const valid = weightsList.map(normalizeWeights);
  const count = valid.length;
  const avg = (key: AxisKey) => (count ? valid.reduce((sum, item) => sum + item[key], 0) / count : 0);

  const axes: DailyResultAxis[] = DAILY_AXES.map((axis) => {
    const weight = avg(axis.key);
    const value = Math.max(12, Math.min(96, Math.round(50 + weight * 14)));
    return {
      key: axis.key,
      name: axis.name,
      short: axis.short,
      color: axis.color,
      value,
      weight,
      label: axisLabel(axis, value),
    };
  });

  const sorted = [...axes].sort((a, b) => {
    if (b.value !== a.value) return b.value - a.value;
    const order = DAILY_AXIS_ORDER.indexOf(a.key) - DAILY_AXIS_ORDER.indexOf(b.key);
    return order;
  });
  const topKeys = [sorted[0].key, sorted[1].key] as [AxisKey, AxisKey];
  const pair = [...topKeys].sort((a, b) => DAILY_AXIS_ORDER.indexOf(a) - DAILY_AXIS_ORDER.indexOf(b)).join('+');
  const archetype = DAILY_ARCHETYPES[pair] ?? DAILY_ARCHETYPES['curiosity+play'];

  return { axes, top: topKeys, archetype };
}

export function resultFromOption(option: DailyOption): DailyResult {
  return buildResult([option.weights]);
}

/** Every pair of top axes we can produce — used by tests to keep content coverage honest. */
export function reachableArchetypePairs(): string[] {
  const pairs = new Set<string>();
  for (const question of DAILY_QUESTIONS) {
    for (const option of question.options) {
      const result = resultFromOption(option);
      pairs.add([...result.top].sort((a, b) => DAILY_AXIS_ORDER.indexOf(a) - DAILY_AXIS_ORDER.indexOf(b)).join('+'));
    }
  }
  return [...pairs].sort();
}

export function getAxis(key: AxisKey): DailyAxis {
  return AXIS_BY_KEY[key];
}
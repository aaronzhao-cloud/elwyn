/**
 * Per-test visuals (icon tile colour + card glow). Config-driven: adding a new test only needs
 * one line here; unknown slugs fall back to a neutral style so a missing entry never breaks a page.
 *
 * Images/graphics carry no text, so they work for every locale without translation.
 */
export interface TestVisual {
  /** Tabler icon name (must exist in @iconify-json/tabler). */
  icon: string;
  /** Tailwind gradient stops for the icon tile background (used with bg-gradient-to-br). */
  tile: string;
  /** Tailwind text colour classes for the icon glyph. */
  iconColor: string;
  /** Tailwind gradient stops for the soft corner glow on cards (used with bg-gradient-to-br). */
  glow: string;
}

export const DEFAULT_TEST_VISUAL: TestVisual = {
  icon: 'tabler:sparkles',
  tile: 'from-primary/15 to-violet-400/15',
  iconColor: 'text-primary dark:text-blue-300',
  glow: 'from-primary/25 to-violet-400/10',
};

export const TEST_VISUALS: Record<string, TestVisual> = {
  'career-fit': {
    icon: 'tabler:compass',
    tile: 'from-indigo-100 to-sky-100 dark:from-indigo-500/30 dark:to-sky-500/20',
    iconColor: 'text-indigo-600 dark:text-indigo-300',
    glow: 'from-indigo-400/30 to-sky-400/10',
  },
  'type-16': {
    icon: 'tabler:masks-theater',
    tile: 'from-violet-100 to-fuchsia-100 dark:from-violet-500/30 dark:to-fuchsia-500/20',
    iconColor: 'text-violet-600 dark:text-violet-300',
    glow: 'from-violet-400/30 to-fuchsia-400/10',
  },
  'attachment-style': {
    icon: 'tabler:heart-handshake',
    tile: 'from-rose-100 to-red-100 dark:from-rose-500/30 dark:to-red-500/20',
    iconColor: 'text-rose-600 dark:text-rose-300',
    glow: 'from-rose-400/30 to-red-400/10',
  },
  'love-languages': {
    icon: 'tabler:hearts',
    tile: 'from-pink-100 to-amber-100 dark:from-pink-500/30 dark:to-amber-500/20',
    iconColor: 'text-pink-600 dark:text-pink-300',
    glow: 'from-pink-400/30 to-amber-400/10',
  },
  'communication-style': {
    icon: 'tabler:messages',
    tile: 'from-sky-100 to-cyan-100 dark:from-sky-500/30 dark:to-cyan-500/20',
    iconColor: 'text-sky-600 dark:text-sky-300',
    glow: 'from-sky-400/30 to-cyan-400/10',
  },
  'learning-style': {
    icon: 'tabler:bulb',
    tile: 'from-emerald-100 to-lime-100 dark:from-emerald-500/30 dark:to-lime-500/20',
    iconColor: 'text-emerald-600 dark:text-emerald-300',
    glow: 'from-emerald-400/30 to-lime-400/10',
  },
  'overseas-adjustment': {
    icon: 'tabler:plane',
    tile: 'from-teal-100 to-cyan-100 dark:from-teal-500/30 dark:to-cyan-500/20',
    iconColor: 'text-teal-600 dark:text-teal-300',
    glow: 'from-teal-400/30 to-cyan-400/10',
  },
  'burnout-check': {
    icon: 'tabler:battery-charging',
    tile: 'from-amber-100 to-orange-100 dark:from-amber-500/30 dark:to-orange-500/20',
    iconColor: 'text-amber-600 dark:text-amber-300',
    glow: 'from-amber-400/30 to-orange-400/10',
  },
  'major-fit': {
    icon: 'tabler:school',
    tile: 'from-blue-100 to-indigo-100 dark:from-blue-500/30 dark:to-indigo-500/20',
    iconColor: 'text-blue-600 dark:text-blue-300',
    glow: 'from-blue-400/30 to-indigo-400/10',
  },
  'friendship-style': {
    icon: 'tabler:users-group',
    tile: 'from-rose-100 to-pink-100 dark:from-rose-500/30 dark:to-pink-500/20',
    iconColor: 'text-rose-600 dark:text-rose-300',
    glow: 'from-rose-400/30 to-pink-400/10',
  },
  'study-habits': {
    icon: 'tabler:notebook',
    tile: 'from-lime-100 to-emerald-100 dark:from-lime-500/30 dark:to-emerald-500/20',
    iconColor: 'text-emerald-700 dark:text-emerald-300',
    glow: 'from-lime-400/30 to-emerald-400/10',
  },
  'toxic-friendship': {
    icon: 'tabler:alert-triangle',
    tile: 'from-rose-100 to-orange-100 dark:from-rose-500/30 dark:to-orange-500/20',
    iconColor: 'text-rose-700 dark:text-rose-300',
    glow: 'from-rose-400/30 to-orange-400/10',
  },
  'money-personality': {
    icon: 'tabler:coin',
    tile: 'from-yellow-100 to-amber-100 dark:from-yellow-500/25 dark:to-amber-500/20',
    iconColor: 'text-yellow-700 dark:text-yellow-300',
    glow: 'from-yellow-400/30 to-amber-400/10',
  },
};

export function testVisual(slug: string): TestVisual {
  return TEST_VISUALS[slug] ?? DEFAULT_TEST_VISUAL;
}

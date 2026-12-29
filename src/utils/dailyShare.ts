import type { DailyResult } from './daily';

export type DailyShareMode = 'sample' | 'returning' | 'user';

export interface DailyShareState {
  result: DailyResult;
  mode: DailyShareMode;
  dayLabel: string;
  dayCount: number;
  dateKey: string;
  insight?: string;
}

export interface DailyShareTextOptions {
  includeUrl?: boolean;
}

export const DAILY_PAGE_URL = 'https://elwyn.app/daily/';

export function dailyShareKicker(mode: DailyShareMode): string {
  if (mode === 'user') return 'Your result';
  if (mode === 'returning') return 'Your profile so far';
  return 'Example result';
}

export function buildShareText(state: DailyShareState, options: DailyShareTextOptions = {}): string {
  const includeUrl = options.includeUrl !== false;
  const { result, mode, dayCount, dateKey } = state;
  const name = result.archetype.name;
  const tagline = result.archetype.tagline;
  const axisLine = result.axes.map((axis) => `${axis.name} ${axis.value}`).join(' · ');

  let text: string;
  if (mode === 'sample') {
    text = `Daily Personality Quiz on Elwyn: one quick scenario, a 5-axis profile, and a new question every day.`;
  } else if (mode === 'returning') {
    text = `My daily personality profile so far on Elwyn: ${name} — ${tagline}\n5-axis profile: ${axisLine}.\n${dayCount} day${dayCount === 1 ? '' : 's'} answered.`;
  } else {
    text = `My Daily Personality Quiz result on Elwyn: ${name} — ${tagline}\n5-axis profile: ${axisLine}.\n${dayCount} day${dayCount === 1 ? '' : 's'} answered.`;
  }

  if (mode !== 'sample') {
    text += `\n${result.archetype.summary}`;
  }
  if (includeUrl) text += `\nTake today's question: ${DAILY_PAGE_URL}`;
  return text;
}

export function buildShareFilename(state: Pick<DailyShareState, 'dateKey' | 'result'>): string {
  const slug = state.result.archetype.name
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `elwyn-daily-${state.dateKey}-${slug || 'personality'}.png`;
}
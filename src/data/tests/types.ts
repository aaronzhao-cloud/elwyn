export type TestEngine = 'career' | 'dichotomy' | 'quadrant' | 'top' | 'bands';

export interface DimensionDef {
  key: string;
  name: string;
}

export interface QuestionDef {
  id: string;
  text: string;
  dim: string;
  reverse?: boolean;
}

export interface ProfileDef {
  name: string;
  tagline?: string;
  summary: string;
  strengths?: string[];
  growth?: string[];
  work?: string;
  relationships?: string;
  tips?: string[];
}

export interface FaqDef {
  q: string;
  a: string;
}

export interface TestDef {
  slug: string;
  order: number;
  title: string;
  navTitle: string;
  tagline: string;
  metaDescription: string;
  priceUsd: number;
  minutes: number;
  engine: TestEngine;
  /** Label above the result, e.g. "Your type" or "Your top match". */
  resultLabel: string;
  /** Small descriptor shown next to the result code, e.g. "Holland code". */
  resultMeta?: string;
  barsTitle?: string;
  /** Whether the free preview shows the dimension bars. */
  showBars?: boolean;
  /** Bullet list of what the paid report includes. */
  locked?: string[];
  disclaimer?: string;
  /** Landing page intro paragraphs. */
  intro?: string[];
  /** "What this test looks at" bullets. */
  highlights?: string[];
  faq?: FaqDef[];
  // generic likert tests
  dimensions?: DimensionDef[];
  perDim?: Record<string, number>;
  questions?: QuestionDef[];
  // engine-specific result config
  pairs?: Array<[string, string]>;
  axes?: { x: string; y: string };
  quadrants?: Record<string, string>;
  count?: number;
  bands?: Array<{ max: number; key: string }>;
  profiles?: Record<string, ProfileDef>;
}

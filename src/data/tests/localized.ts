import type { SiteLang } from '../../i18n/config.ts';
import { LOCALE_BUNDLES } from './i18n/index.ts';
import { getTest } from './index.ts';
import type { ProfileDef, TestDef } from './types.ts';
import questionsEn from '../questions.json' with { type: 'json' };
import jobsEn from '../jobs.json' with { type: 'json' };

type ProfileOverride = Partial<ProfileDef>;

interface TestOverride {
  title?: string;
  navTitle?: string;
  tagline?: string;
  metaDescription?: string;
  resultLabel?: string;
  resultMeta?: string;
  barsTitle?: string;
  disclaimer?: string;
  locked?: string[];
  intro?: string[];
  highlights?: string[];
  faq?: Array<{ q?: string; a?: string }>;
  dimensions?: Array<{ key: string; name?: string }>;
  questions?: Array<{ id: string; text?: string }>;
  profiles?: Record<string, ProfileOverride>;
}

function sameLength<T>(a: T[] | undefined, base: T[] | undefined): a is T[] {
  return Array.isArray(a) && Array.isArray(base) && a.length === base.length;
}

/** English test definition overlaid with the translation for `lang` (falls back to English field by field). */
export function getLocalizedTest(slug: string, lang: SiteLang = 'en'): TestDef | undefined {
  const base = getTest(slug);
  if (!base) return undefined;
  if (lang === 'en') return base;
  const override = LOCALE_BUNDLES[lang]?.tests?.[slug] as unknown as TestOverride | undefined;
  if (!override) return base;

  const dimNames = new Map((override.dimensions ?? []).map((d) => [d.key, d.name]));
  const qText = new Map((override.questions ?? []).map((q) => [q.id, q.text]));

  const profiles = base.profiles
    ? Object.fromEntries(
        Object.entries(base.profiles).map(([key, p]) => {
          const o = override.profiles?.[key];
          if (!o) return [key, p];
          const merged: ProfileDef = {
            ...p,
            name: o.name ?? p.name,
            summary: o.summary ?? p.summary,
            ...(p.tagline !== undefined || o.tagline !== undefined ? { tagline: o.tagline ?? p.tagline } : {}),
            ...(sameLength(o.strengths, p.strengths) ? { strengths: o.strengths } : {}),
            ...(sameLength(o.growth, p.growth) ? { growth: o.growth } : {}),
            ...(o.work !== undefined ? { work: o.work } : {}),
            ...(o.relationships !== undefined ? { relationships: o.relationships } : {}),
            ...(sameLength(o.tips, p.tips) ? { tips: o.tips } : {}),
          };
          return [key, merged];
        })
      )
    : undefined;

  return {
    ...base,
    title: override.title ?? base.title,
    navTitle: override.navTitle ?? base.navTitle,
    tagline: override.tagline ?? base.tagline,
    metaDescription: override.metaDescription ?? base.metaDescription,
    resultLabel: override.resultLabel ?? base.resultLabel,
    ...(base.resultMeta !== undefined || override.resultMeta !== undefined
      ? { resultMeta: override.resultMeta ?? base.resultMeta }
      : {}),
    ...(base.barsTitle !== undefined || override.barsTitle !== undefined
      ? { barsTitle: override.barsTitle ?? base.barsTitle }
      : {}),
    ...(base.disclaimer !== undefined || override.disclaimer !== undefined
      ? { disclaimer: override.disclaimer ?? base.disclaimer }
      : {}),
    ...(sameLength(override.locked, base.locked) ? { locked: override.locked } : {}),
    ...(sameLength(override.intro, base.intro) ? { intro: override.intro } : {}),
    ...(sameLength(override.highlights, base.highlights) ? { highlights: override.highlights } : {}),
    ...(base.faq && override.faq && override.faq.length === base.faq.length
      ? { faq: base.faq.map((f, i) => ({ q: override.faq![i]?.q ?? f.q, a: override.faq![i]?.a ?? f.a })) }
      : {}),
    ...(base.dimensions
      ? { dimensions: base.dimensions.map((d) => ({ key: d.key, name: dimNames.get(d.key) ?? d.name })) }
      : {}),
    ...(base.questions ? { questions: base.questions.map((q) => ({ ...q, text: qText.get(q.id) ?? q.text })) } : {}),
    ...(profiles ? { profiles } : {}),
  };
}

type QuestionsBank = typeof questionsEn;
type JobsBank = typeof jobsEn;

interface QuestionsOverride {
  bigfive?: Array<{ id: string; text?: string }>;
  interests?: Array<{ id: string; text?: string }>;
  career?: Array<{ id: string; text?: string; options?: Array<{ text?: string }> }>;
}

interface JobsOverride {
  riasecLabels?: Record<string, string>;
  roles?: Record<string, { title?: string; work?: string; watchOut?: string }>;
}

/** Career question bank (Big Five + interests + workday choices) in `lang`. */
export function getLocalizedQuestions(lang: SiteLang): QuestionsBank {
  if (lang === 'en') return questionsEn;
  const o = LOCALE_BUNDLES[lang]?.questions as unknown as QuestionsOverride | undefined;
  if (!o) return questionsEn;
  const b = new Map((o.bigfive ?? []).map((q) => [q.id, q.text]));
  const i = new Map((o.interests ?? []).map((q) => [q.id, q.text]));
  const c = new Map((o.career ?? []).map((q) => [q.id, q]));
  return {
    ...questionsEn,
    bigfive: questionsEn.bigfive.map((q) => ({ ...q, text: b.get(q.id) ?? q.text })),
    interests: questionsEn.interests.map((q) => ({ ...q, text: i.get(q.id) ?? q.text })),
    career: questionsEn.career.map((q) => {
      const t = c.get(q.id);
      if (!t) return q;
      return {
        ...q,
        text: t.text ?? q.text,
        options: q.options.map((opt, idx) => ({ ...opt, text: t.options?.[idx]?.text ?? opt.text })),
      };
    }) as QuestionsBank['career'],
  };
}

/** Career roles + RIASEC labels in `lang` (scores/weights stay identical to English). */
export function getLocalizedJobs(lang: SiteLang): JobsBank {
  if (lang === 'en') return jobsEn;
  const o = LOCALE_BUNDLES[lang]?.jobs as unknown as JobsOverride | undefined;
  if (!o) return jobsEn;
  return {
    ...jobsEn,
    riasecLabels: { ...jobsEn.riasecLabels, ...(o.riasecLabels ?? {}) },
    roles: jobsEn.roles.map((r) => {
      const t = o.roles?.[r.id];
      if (!t) return r;
      return { ...r, title: t.title ?? r.title, work: t.work ?? r.work, watchOut: t.watchOut ?? r.watchOut };
    }),
  };
}

/**
 * Locale configuration for the multilingual Elwyn site.
 *
 * English lives at the site root (no prefix); every other language lives in its own
 * directory, e.g. /de/, /de/tests/career-fit/, /de/quiz/career-fit/, /de/report/.
 *
 * Languages were picked for high card-payment usage (Creem checkout): Western/Northern
 * Europe + Japan + Korea. Add a language by adding its code here and running
 * `python3 scripts/translate_i18n.py <code>`.
 */
export const LOCALES = ['de', 'fr', 'es', 'it', 'pt', 'nl', 'pl', 'sv', 'ja', 'ko'] as const;
export type Locale = (typeof LOCALES)[number];
export type SiteLang = 'en' | Locale;

export const DEFAULT_LANG: SiteLang = 'en';

/** BCP 47 tag used for <html lang> and hreflang. */
export const HTML_LANG: Record<SiteLang, string> = {
  en: 'en',
  de: 'de',
  fr: 'fr',
  es: 'es',
  it: 'it',
  pt: 'pt-BR',
  nl: 'nl',
  pl: 'pl',
  sv: 'sv',
  ja: 'ja',
  ko: 'ko',
};

/** Open Graph locale (language_TERRITORY). */
export const OG_LOCALE: Record<SiteLang, string> = {
  en: 'en_US',
  de: 'de_DE',
  fr: 'fr_FR',
  es: 'es_ES',
  it: 'it_IT',
  pt: 'pt_BR',
  nl: 'nl_NL',
  pl: 'pl_PL',
  sv: 'sv_SE',
  ja: 'ja_JP',
  ko: 'ko_KR',
};

/** Native language name shown in the language switcher. */
export const LOCALE_LABELS: Record<SiteLang, string> = {
  en: 'English',
  de: 'Deutsch',
  fr: 'Français',
  es: 'Español',
  it: 'Italiano',
  pt: 'Português',
  nl: 'Nederlands',
  pl: 'Polski',
  sv: 'Svenska',
  ja: '日本語',
  ko: '한국어',
};

/** Short code shown on the compact switcher button. */
export const LOCALE_SHORT: Record<SiteLang, string> = {
  en: 'EN',
  de: 'DE',
  fr: 'FR',
  es: 'ES',
  it: 'IT',
  pt: 'PT',
  nl: 'NL',
  pl: 'PL',
  sv: 'SV',
  ja: 'JA',
  ko: 'KO',
};

/** English name passed to the AI report prompt ("Write in German"). */
export const ENGLISH_NAME: Record<SiteLang, string> = {
  en: 'English',
  de: 'German',
  fr: 'French',
  es: 'Spanish',
  it: 'Italian',
  pt: 'Brazilian Portuguese',
  nl: 'Dutch',
  pl: 'Polish',
  sv: 'Swedish',
  ja: 'Japanese',
  ko: 'Korean',
};

export const ALL_LANGS: SiteLang[] = ['en', ...LOCALES];

export function isLocale(v: unknown): v is Locale {
  return typeof v === 'string' && (LOCALES as readonly string[]).includes(v);
}

export function isSiteLang(v: unknown): v is SiteLang {
  return v === 'en' || isLocale(v);
}

/** Prefix a root-relative path (always starting with "/") with the locale directory. */
export function localePath(lang: SiteLang, path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  if (lang === 'en') return clean;
  if (clean === '/') return `/${lang}/`;
  if (clean.startsWith('/#')) return `/${lang}/${clean.slice(1)}`;
  return `/${lang}${clean}`;
}

/** All language versions of a page whose English path is `path` (e.g. "/tests/career-fit/"). */
export function languageAlternates(
  path: string,
  site = 'https://elwyn.app'
): Array<{ hreflang: string; href: string }> {
  const base = site.replace(/\/+$/, '');
  const out = ALL_LANGS.map((lang) => ({
    hreflang: HTML_LANG[lang],
    href: `${base}${localePath(lang, path)}`,
  }));
  out.push({ hreflang: 'x-default', href: `${base}${path}` });
  return out;
}

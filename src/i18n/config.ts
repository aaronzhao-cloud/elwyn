/**
 * Locale configuration for the multilingual Elwyn site — single source of truth.
 *
 * English lives at the site root (no prefix); every other language lives in its own
 * directory, e.g. /de/, /de/tests/career-fit/, /de/quiz/career-fit/, /de/report/.
 *
 * TO ADD A LANGUAGE: add one object to LOCALE_DEFS below, then run
 *   python3 scripts/translate_i18n.py <code>
 * and commit. Nothing else is per-language: routes, hreflang, sitemap, language
 * switcher, quiz bank, reports and tests all read from this table.
 *
 * `htmlLang` / `ogLocale` are BCP 47 / Open Graph tags; `englishName` is what we tell
 * the AI report writer to write in. Languages were picked for card-payment usage
 * (Creem checkout) and purchasing power.
 */
export const LOCALE_DEFS = [
  { code: 'en', label: 'English', short: 'EN', htmlLang: 'en', ogLocale: 'en_US', englishName: 'English' },
  { code: 'de', label: 'Deutsch', short: 'DE', htmlLang: 'de', ogLocale: 'de_DE', englishName: 'German' },
  { code: 'fr', label: 'Français', short: 'FR', htmlLang: 'fr', ogLocale: 'fr_FR', englishName: 'French' },
  { code: 'es', label: 'Español', short: 'ES', htmlLang: 'es', ogLocale: 'es_ES', englishName: 'Spanish' },
  { code: 'it', label: 'Italiano', short: 'IT', htmlLang: 'it', ogLocale: 'it_IT', englishName: 'Italian' },
  {
    code: 'pt',
    label: 'Português',
    short: 'PT',
    htmlLang: 'pt-BR',
    ogLocale: 'pt_BR',
    englishName: 'Brazilian Portuguese',
  },
  { code: 'nl', label: 'Nederlands', short: 'NL', htmlLang: 'nl', ogLocale: 'nl_NL', englishName: 'Dutch' },
  { code: 'pl', label: 'Polski', short: 'PL', htmlLang: 'pl', ogLocale: 'pl_PL', englishName: 'Polish' },
  { code: 'sv', label: 'Svenska', short: 'SV', htmlLang: 'sv', ogLocale: 'sv_SE', englishName: 'Swedish' },
  { code: 'da', label: 'Dansk', short: 'DA', htmlLang: 'da', ogLocale: 'da_DK', englishName: 'Danish' },
  { code: 'no', label: 'Norsk', short: 'NO', htmlLang: 'nb', ogLocale: 'nb_NO', englishName: 'Norwegian' },
  { code: 'fi', label: 'Suomi', short: 'FI', htmlLang: 'fi', ogLocale: 'fi_FI', englishName: 'Finnish' },
  { code: 'cs', label: 'Čeština', short: 'CS', htmlLang: 'cs', ogLocale: 'cs_CZ', englishName: 'Czech' },
  { code: 'hu', label: 'Magyar', short: 'HU', htmlLang: 'hu', ogLocale: 'hu_HU', englishName: 'Hungarian' },
  { code: 'ro', label: 'Română', short: 'RO', htmlLang: 'ro', ogLocale: 'ro_RO', englishName: 'Romanian' },
  { code: 'el', label: 'Ελληνικά', short: 'EL', htmlLang: 'el', ogLocale: 'el_GR', englishName: 'Greek' },
  { code: 'tr', label: 'Türkçe', short: 'TR', htmlLang: 'tr', ogLocale: 'tr_TR', englishName: 'Turkish' },
  { code: 'ja', label: '日本語', short: 'JA', htmlLang: 'ja', ogLocale: 'ja_JP', englishName: 'Japanese' },
  { code: 'ko', label: '한국어', short: 'KO', htmlLang: 'ko', ogLocale: 'ko_KR', englishName: 'Korean' },
  { code: 'id', label: 'Bahasa Indonesia', short: 'ID', htmlLang: 'id', ogLocale: 'id_ID', englishName: 'Indonesian' },
  { code: 'vi', label: 'Tiếng Việt', short: 'VI', htmlLang: 'vi', ogLocale: 'vi_VN', englishName: 'Vietnamese' },
  { code: 'th', label: 'ไทย', short: 'TH', htmlLang: 'th', ogLocale: 'th_TH', englishName: 'Thai' },
  { code: 'hi', label: 'हिन्दी', short: 'HI', htmlLang: 'hi', ogLocale: 'hi_IN', englishName: 'Hindi' },
] as const;

export type SiteLang = (typeof LOCALE_DEFS)[number]['code'];
export type Locale = Exclude<SiteLang, 'en'>;

export const DEFAULT_LANG: SiteLang = 'en';

/** All non-English locales (= directories generated under /<code>/). */
export const LOCALES = LOCALE_DEFS.filter((d) => d.code !== 'en').map((d) => d.code) as Locale[];

function pick(field: 'htmlLang' | 'ogLocale' | 'label' | 'short' | 'englishName'): Record<SiteLang, string> {
  return Object.fromEntries(LOCALE_DEFS.map((d) => [d.code, d[field]])) as Record<SiteLang, string>;
}

/** BCP 47 tag used for <html lang> and hreflang. */
export const HTML_LANG = pick('htmlLang');

/** Open Graph locale (language_TERRITORY). */
export const OG_LOCALE = pick('ogLocale');

/** Native language name shown in the language switcher. */
export const LOCALE_LABELS = pick('label');

/** Short code shown on the compact switcher button. */
export const LOCALE_SHORT = pick('short');

/** English name passed to the AI report prompt ("Write in German"). */
export const ENGLISH_NAME = pick('englishName');

export const ALL_LANGS: SiteLang[] = LOCALE_DEFS.map((d) => d.code);

export function isLocale(v: unknown): v is Locale {
  return typeof v === 'string' && v !== 'en' && LOCALE_DEFS.some((d) => d.code === v);
}

export function isSiteLang(v: unknown): v is SiteLang {
  return typeof v === 'string' && LOCALE_DEFS.some((d) => d.code === v);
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

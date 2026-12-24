import type { SiteLang } from './i18n/config';
import { LOCALES, ALL_LANGS, HTML_LANG, LOCALE_LABELS, LOCALE_SHORT, localePath } from './i18n/config';
import { getMessages } from './i18n/messages/index';
import { getPermalink } from './utils/permalinks';

export interface LanguageLink {
  code: string;
  short: string;
  label: string;
  href: string;
  current: boolean;
}

export function getLanguageLinks(lang: SiteLang, path = '/'): LanguageLink[] {
  return ALL_LANGS.map((l) => ({
    code: HTML_LANG[l],
    short: LOCALE_SHORT[l],
    label: LOCALE_LABELS[l],
    href: localePath(l, path),
    current: l === lang,
  }));
}

export function getHeaderData(lang: SiteLang = 'en') {
  const m = getMessages(lang);
  return {
    links: [
      { text: m.nav.home, href: localePath(lang, '/') },
      { text: m.nav.tests, href: localePath(lang, '/tests/') },
      { text: m.nav.howItWorks, href: localePath(lang, '/how-it-works/') },
      { text: m.nav.faq, href: localePath(lang, '/faq/') },
    ],
    actions: [{ variant: 'primary' as const, text: m.nav.cta, href: localePath(lang, '/tests/') }],
  };
}

export function getFooterData(lang: SiteLang = 'en') {
  const m = getMessages(lang);
  const p = (path: string) => localePath(lang, path);
  // Legal / guide pages exist in English only for now.
  const en = (path: string) => getPermalink(path);
  return {
    links: [
      {
        title: m.footer.tests,
        links: [
          { text: m.footer.allTests, href: p('/tests/') },
          { text: m.footer.careerFit, href: p('/tests/career-fit/') },
          { text: m.footer.type16, href: p('/tests/type-16/') },
          { text: m.footer.attachment, href: p('/tests/attachment-style/') },
          { text: m.footer.money, href: p('/tests/money-personality/') },
        ],
      },
      {
        title: m.footer.elwyn,
        links: [
          { text: m.footer.howItWorks, href: p('/how-it-works/') },
          { text: m.footer.faq, href: p('/faq/') },
          { text: m.footer.guides, href: en('/guides') },
          { text: m.footer.shouldIChangeJobs, href: en('/guides/should-i-change-jobs') },
          { text: m.footer.whatCareerFitsMe, href: en('/guides/what-career-fits-me') },
        ],
      },
      {
        title: m.footer.company,
        links: [
          { text: m.footer.about, href: en('/about') },
          { text: m.footer.privacy, href: en('/privacy') },
          { text: m.footer.terms, href: en('/terms') },
        ],
      },
    ],
    secondaryLinks: [
      { text: m.footer.terms, href: en('/terms') },
      { text: m.footer.privacy, href: en('/privacy') },
    ],
    socialLinks: [],
    footNote: m.footer.rights.replace('{year}', String(new Date().getFullYear())),
  };
}

/** English header/footer (kept for backwards compatibility). */
export const headerData = getHeaderData('en');
export const footerData = getFooterData('en');

export { LOCALES };

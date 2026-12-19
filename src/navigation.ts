import { getPermalink } from './utils/permalinks';

export const headerData = {
  links: [
    { text: 'Home', href: getPermalink('/') },
    { text: 'How it works', href: getPermalink('/#how-it-works') },
    { text: 'FAQ', href: getPermalink('/#faq') },
  ],
  actions: [{ text: 'Take the free test', href: getPermalink('/quiz') }],
};

export const footerData = {
  links: [
    {
      title: 'Elwyn',
      links: [
        { text: 'Take the free test', href: getPermalink('/quiz') },
        { text: 'How it works', href: getPermalink('/#how-it-works') },
        { text: 'FAQ', href: getPermalink('/#faq') },
        { text: 'Guides', href: getPermalink('/guides') },
        { text: 'Should I change jobs?', href: getPermalink('/guides/should-i-change-jobs') },
        { text: 'What career fits me?', href: getPermalink('/guides/what-career-fits-me') },
      ],
    },
    {
      title: 'Company',
      links: [
        { text: 'About', href: getPermalink('/about') },
        { text: 'Privacy Policy', href: getPermalink('/privacy') },
        { text: 'Terms of Service', href: getPermalink('/terms') },
      ],
    },
  ],
  secondaryLinks: [
    { text: 'Terms', href: getPermalink('/terms') },
    { text: 'Privacy Policy', href: getPermalink('/privacy') },
  ],
  socialLinks: [],
  footNote: `
    &copy; ${new Date().getFullYear()} Elwyn. All rights reserved.
  `,
};

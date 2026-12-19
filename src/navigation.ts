import { getPermalink } from './utils/permalinks';

export const headerData = {
  links: [
    { text: 'Home', href: getPermalink('/') },
    { text: 'Tests', href: getPermalink('/tests') },
    { text: 'How it works', href: getPermalink('/#how-it-works') },
    { text: 'FAQ', href: getPermalink('/#faq') },
  ],
  actions: [{ text: 'Take a free test', href: getPermalink('/tests') }],
};

export const footerData = {
  links: [
    {
      title: 'Tests',
      links: [
        { text: 'All tests', href: getPermalink('/tests') },
        { text: 'Career fit test', href: getPermalink('/tests/career-fit') },
        { text: '16 personality types', href: getPermalink('/tests/type-16') },
        { text: 'Attachment style', href: getPermalink('/tests/attachment-style') },
        { text: 'Money personality', href: getPermalink('/tests/money-personality') },
      ],
    },
    {
      title: 'Elwyn',
      links: [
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

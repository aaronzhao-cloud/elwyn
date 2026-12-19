// JSON-LD for guide/article pages: Article + BreadcrumbList + FAQPage
export type GuideFaq = { q: string; a: string };

export function buildGuideSchema(opts: {
  title: string;
  description: string;
  path: string;
  faq: GuideFaq[];
  datePublished?: string;
}) {
  const url = `https://elwyn.app${opts.path}`;
  const datePublished = opts.datePublished || '2026-12-20';
  const organization = { '@type': 'Organization', name: 'Elwyn', url: 'https://elwyn.app' };
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: opts.title,
      description: opts.description,
      mainEntityOfPage: { '@type': 'WebPage', '@id': url },
      datePublished,
      dateModified: datePublished,
      author: organization,
      publisher: organization,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Elwyn', item: 'https://elwyn.app/' },
        { '@type': 'ListItem', position: 2, name: 'Guides', item: 'https://elwyn.app/guides' },
        { '@type': 'ListItem', position: 3, name: opts.title, item: url },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: opts.faq.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    },
  ];
}

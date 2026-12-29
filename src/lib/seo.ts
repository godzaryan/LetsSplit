import type { Metadata } from 'next';

export const origin = 'https://letssplit.kraftd.in';
export const siteDescription = 'Split a bill equally with a free calculator. Use LetsSplit to track group expenses, see who owes whom and settle up with friends or flatmates.';

export const privatePage: Metadata = {
  robots: { index: false, follow: false, nocache: true, nosnippet: true },
};

export function publicPage(path: string, title: string, description: string): Metadata {
  const url = new URL(path, origin).href;
  const fullTitle = `${title} | LetsSplit`;
  const image = { url: origin + '/letssplit-social.png', width: 1200, height: 630,
    alt: 'LetsSplit bill splitter and group expense tracker' };
  return {
    title: { absolute: fullTitle }, description,
    alternates: { canonical: url },
    openGraph: { type: 'website', siteName: 'LetsSplit', url, title: fullTitle, description, images: [image] },
    twitter: { card: 'summary_large_image', title: fullTitle, description, images: [image] },
  };
}

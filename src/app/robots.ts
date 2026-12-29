import type { MetadataRoute } from 'next';
import { origin } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  // Private routes send noindex so crawlers can see the exclusion even on shared links.
  return { rules: { userAgent: '*', allow: '/' }, sitemap: origin + '/sitemap.xml' };
}

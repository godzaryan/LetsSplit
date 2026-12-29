import type { MetadataRoute } from 'next';
import { origin } from '@/lib/seo';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['/', '/privacy', '/terms'].map(path => ({ url: origin + path }));
}

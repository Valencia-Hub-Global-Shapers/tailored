import type { MetadataRoute } from 'next';
import { LOCALES } from '@/lib/domain';
import { siteUrl } from '@/lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return LOCALES.flatMap((l) => [
    { url: `${base}/${l}`, changeFrequency: 'weekly' as const, priority: 1 },
    { url: `${base}/${l}/guide`, changeFrequency: 'monthly' as const, priority: 0.8 },
    { url: `${base}/${l}/standing`, changeFrequency: 'daily' as const, priority: 0.6 },
    { url: `${base}/${l}/privacy`, changeFrequency: 'yearly' as const, priority: 0.2 },
  ]);
}

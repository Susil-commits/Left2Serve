import type { MetadataRoute } from 'next';
import { fetchListings } from '@/lib/api';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://left2serve.com';
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, changeFrequency: 'hourly', priority: 1.0 },
    { url: `${baseUrl}/listings`, changeFrequency: 'always', priority: 0.9 },
    { url: `${baseUrl}/browse`, changeFrequency: 'hourly', priority: 0.85 },
    { url: `${baseUrl}/impact`, changeFrequency: 'daily', priority: 0.7 },
    { url: `${baseUrl}/forum`, changeFrequency: 'daily', priority: 0.6 },
  ];

  const data = await fetchListings({ limit: 48 });
  const listingRoutes: MetadataRoute.Sitemap = data.listings.map((item) => ({
    url: `${baseUrl}/listings/${item.id}`,
    lastModified: new Date(item.created_at),
    changeFrequency: 'hourly',
    priority: 0.8,
  }));

  return [...staticRoutes, ...listingRoutes];
}

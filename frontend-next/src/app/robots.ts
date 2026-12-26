import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://left2serve.com';
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/listings', '/browse', '/impact', '/login', '/register'],
        disallow: ['/admin', '/settings', '/reservations', '/watchlists', '/donor/create', '/reset-password'],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}

import type { MetadataRoute } from 'next';
import { publicEnv } from '@/lib/env';

const baseUrl = publicEnv.siteUrl.replace(/\/$/, '');

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin/', '/api/', '/payments/', '/responder/', '/track/']
    },
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl
  };
}

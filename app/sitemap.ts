import type { MetadataRoute } from 'next';
import { publicEnv } from '@/lib/env';

const baseUrl = publicEnv.siteUrl.replace(/\/$/, '');

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  return [
    { url: `${baseUrl}/`, lastModified, changeFrequency: 'weekly', priority: 1 },
    { url: `${baseUrl}/book`, lastModified, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/book/track`, lastModified, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/login`, lastModified, changeFrequency: 'monthly', priority: 0.3 }
  ];
}

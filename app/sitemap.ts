import type { MetadataRoute } from 'next';
import { publicEnv } from '@/lib/env';

const baseUrl = publicEnv.siteUrl.replace(/\/$/, '');

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  return [
    { url: `${baseUrl}/`, lastModified, changeFrequency: 'weekly', priority: 1 },
    { url: `${baseUrl}/book`, lastModified, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/how-it-works`, lastModified, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${baseUrl}/ambulances`, lastModified, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${baseUrl}/hospitals`, lastModified, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/about`, lastModified, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/contact`, lastModified, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/login`, lastModified, changeFrequency: 'monthly', priority: 0.3 }
  ];
}

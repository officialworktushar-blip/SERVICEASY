import type { Metadata } from 'next';
import {
  AmbulanceTypes,
  EmergencyGuidance,
  Faq,
  FinalCta,
  HomeHero,
  HospitalsPreview,
  HowItWorks,
  LiveMapPreview,
  QuickStats,
  ServiceAreas,
  Testimonials,
  WhyChoose
} from '@/components/home';
import { FALLBACK_CATEGORIES, type HomeCategory, type HomeHospital } from '@/components/home/home-data';
import { SITE_CONFIG } from '@/lib/config';
import { publicEnv } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';

export const revalidate = 300;

export const metadata: Metadata = {
  title: '24/7 Ambulance Booking & Live Tracking',
  description:
    'Book an ambulance in minutes with SERVICEASY. 24/7 dispatch, live GPS tracking, verified drivers, transparent pricing, and fast hospital transfers across Mumbai and nearby areas.',
  openGraph: {
    title: 'SERVICEASY – 24/7 Ambulance Booking & Live Tracking',
    description:
      'Fast, reliable ambulance support with live GPS tracking, verified responders, and transparent pricing.',
    url: '/',
    siteName: 'SERVICEASY',
    type: 'website',
    images: [{ url: '/logo.webp', width: 512, height: 512, alt: 'SERVICEASY logo' }]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SERVICEASY – 24/7 Ambulance Booking & Live Tracking',
    description: 'Book an ambulance in minutes with live GPS tracking and verified responders.',
    images: ['/logo.webp']
  }
};

async function loadCategories(): Promise<HomeCategory[]> {
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('ambulance_categories')
      .select('id, name, slug, description, icon, base_price, per_km_price, is_enquiry_only')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });
    if (error) {
      console.error('Home categories load failed', error);
      return FALLBACK_CATEGORIES;
    }
    if (!data || data.length === 0) return FALLBACK_CATEGORIES;
    return data.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      description: row.description,
      icon: row.icon,
      base_price: Number(row.base_price ?? 0),
      per_km_price: Number(row.per_km_price ?? 0),
      is_enquiry_only: Boolean(row.is_enquiry_only)
    }));
  } catch (error) {
    console.error('Home categories load failed', error);
    return FALLBACK_CATEGORIES;
  }
}

async function loadHospitals(): Promise<HomeHospital[]> {
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('hospitals')
      .select('id, name, type, emergency_available, lat, lng, address')
      .eq('is_active', true)
      .order('name', { ascending: true })
      .limit(6);
    if (error) {
      console.error('Home hospitals load failed', error);
      return [];
    }
    return (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      type: row.type,
      emergency_available: Boolean(row.emergency_available),
      lat: Number(row.lat),
      lng: Number(row.lng),
      address: row.address
    }));
  } catch (error) {
    console.error('Home hospitals load failed', error);
    return [];
  }
}

export default async function HomePage() {
  const [categories, hospitals] = await Promise.all([loadCategories(), loadHospitals()]);
  const supportPhone = publicEnv.supportPhone || SITE_CONFIG.supportPhone;

  return (
    <>
      <HomeHero />
      <QuickStats />
      <AmbulanceTypes categories={categories} />
      <LiveMapPreview hospitals={hospitals} />
      <HowItWorks />
      <WhyChoose />
      <HospitalsPreview hospitals={hospitals} />
      <EmergencyGuidance />
      <Testimonials />
      <Faq />
      <ServiceAreas />
      <FinalCta />
      <span className="sr-only">Support phone: {supportPhone}</span>
    </>
  );
}

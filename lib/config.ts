export type LatLng = { lat: number; lng: number };

export const SITE_CONFIG: {
  supportPhone: string;
  defaultCity: string;
  defaultCenter: LatLng;
  serviceAreas: string[];
} = {
  supportPhone: process.env.NEXT_PUBLIC_SUPPORT_PHONE || '+910000000000',
  defaultCity: 'Delhi NCR',
  defaultCenter: { lat: 28.6139, lng: 77.209 },
  serviceAreas: ['Delhi', 'Noida', 'Gurugram', 'Ghaziabad', 'Faridabad']
};

export type ServiceArea = string;

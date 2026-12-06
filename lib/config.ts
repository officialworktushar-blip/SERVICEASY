export type LatLng = { lat: number; lng: number };

export const SITE_CONFIG: {
  supportPhone: string;
  defaultCity: string;
  defaultCenter: LatLng;
  serviceAreas: string[];
} = {
  supportPhone: process.env.NEXT_PUBLIC_SUPPORT_PHONE || '+910000000000',
  defaultCity: 'Mumbai',
  defaultCenter: { lat: 19.076, lng: 72.8777 },
  serviceAreas: ['Mumbai', 'Navi Mumbai', 'Thane', 'Kalyan', 'Dombivli']
};

export type ServiceArea = string;

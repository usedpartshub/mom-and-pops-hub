import { User, UserRole, ForumTier, NicheType } from '../types';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface RegionalTown {
  name: string;
  lat: number;
  lng: number;
  major?: boolean;
}

export interface RegionalHighway {
  name: string;
  points: GeoPoint[];
}

export const REGIONAL_TOWNS: RegionalTown[] = [
  { name: 'Boissevain', lat: 49.2312, lng: -100.0558, major: true },
  { name: 'Brandon', lat: 49.8485, lng: -99.9501, major: true },
  { name: 'Winnipeg', lat: 49.8951, lng: -97.1384, major: true },
  { name: 'Killarney', lat: 49.1833, lng: -99.6636 },
  { name: 'Deloraine', lat: 49.1903, lng: -100.4947 },
  { name: 'Souris', lat: 49.6172, lng: -100.2614 },
  { name: 'Melita', lat: 49.2683, lng: -100.9967 },
  { name: 'Morden', lat: 49.1919, lng: -98.1014 },
  { name: 'Winkler', lat: 49.1817, lng: -97.9397 },
  { name: 'Portage la Prairie', lat: 49.9728, lng: -98.2926 },
  { name: 'Virden', lat: 49.8508, lng: -100.9317 },
  { name: 'Minnedosa', lat: 50.2469, lng: -99.8436 },
  { name: 'Dauphin', lat: 51.1494, lng: -100.0502 },
  { name: 'Cartwright', lat: 49.1031, lng: -99.3358 },
  { name: 'Pilot Mound', lat: 49.2008, lng: -98.8942 },
  { name: 'Carberry', lat: 49.8692, lng: -99.3592 },
  { name: 'Waskada', lat: 49.0972, lng: -100.7994 },
  { name: 'Hartney', lat: 49.4792, lng: -100.5206 },
  { name: 'Regina', lat: 50.4452, lng: -104.6189, major: true },
  { name: 'Saskatoon', lat: 52.1579, lng: -106.6702, major: true },
  { name: 'Calgary', lat: 51.0447, lng: -114.0719, major: true },
  { name: 'Edmonton', lat: 53.5461, lng: -113.4938, major: true },
  { name: 'Minot', lat: 48.2325, lng: -101.2963 },
  { name: 'Bottineau', lat: 48.8272, lng: -100.4457 },
  { name: 'Rugby', lat: 48.3689, lng: -99.9962 },
];

// In-house regional highway corridors for visual orientation (zero external map service needed)
export const REGIONAL_HIGHWAYS: RegionalHighway[] = [
  {
    name: 'Hwy 10',
    points: [
      { lat: 48.999, lng: -100.0558 },
      { lat: 49.2312, lng: -100.0558 },
      { lat: 49.55, lng: -99.99 },
      { lat: 49.8485, lng: -99.9501 },
      { lat: 50.2469, lng: -99.8436 },
      { lat: 51.1494, lng: -100.0502 },
    ],
  },
  {
    name: 'Hwy 3',
    points: [
      { lat: 49.2683, lng: -100.9967 },
      { lat: 49.1903, lng: -100.4947 },
      { lat: 49.2312, lng: -100.0558 },
      { lat: 49.1833, lng: -99.6636 },
      { lat: 49.1031, lng: -99.3358 },
      { lat: 49.2008, lng: -98.8942 },
      { lat: 49.1919, lng: -98.1014 },
      { lat: 49.8951, lng: -97.1384 },
    ],
  },
  {
    name: 'Hwy 1 (Trans-Canada)',
    points: [
      { lat: 50.4452, lng: -104.6189 },
      { lat: 49.8508, lng: -100.9317 },
      { lat: 49.8485, lng: -99.9501 },
      { lat: 49.8692, lng: -99.3592 },
      { lat: 49.9728, lng: -98.2926 },
      { lat: 49.8951, lng: -97.1384 },
    ],
  },
  {
    name: 'Hwy 2 / 21',
    points: [
      { lat: 49.1903, lng: -100.4947 },
      { lat: 49.4792, lng: -100.5206 },
      { lat: 49.6172, lng: -100.2614 },
      { lat: 49.8485, lng: -99.9501 },
    ],
  },
];

const KNOWN_REGIONS: Record<string, GeoPoint> = REGIONAL_TOWNS.reduce((acc, t) => {
  acc[t.name.toLowerCase()] = { lat: t.lat, lng: t.lng };
  return acc;
}, {} as Record<string, GeoPoint>);

// Deterministic small offset (~0.4km to 1.5km) from an ID or name so nearby home businesses don't stack on top of each other
export function getDeterministicJitter(seed: string): { dLat: number; dLng: number } {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const angle = ((Math.abs(hash) % 360) * Math.PI) / 180;
  const radius = 0.004 + ((Math.abs(hash >> 4) % 100) / 100) * 0.012;
  return {
    dLat: Math.sin(angle) * radius,
    dLng: Math.cos(angle) * radius * 1.4,
  };
}

export function resolveRegionCoordinates(regionText: string, seed = ''): { lat: number; lng: number } {
  const normalized = (regionText || '').toLowerCase();
  const jitter = seed ? getDeterministicJitter(seed) : { dLat: 0, dLng: 0 };

  for (const [key, coords] of Object.entries(KNOWN_REGIONS)) {
    if (normalized.includes(key)) {
      return {
        lat: Number((coords.lat + jitter.dLat).toFixed(5)),
        lng: Number((coords.lng + jitter.dLng).toFixed(5)),
      };
    }
  }

  // Default anchor: Boissevain / Westman hub area
  return {
    lat: Number((49.2312 + jitter.dLat).toFixed(5)),
    lng: Number((-100.0558 + jitter.dLng).toFixed(5)),
  };
}

// 100% In-house region coordinate resolver (no external paid/trial APIs required)
export async function geocodeRegionFree(regionQuery: string, seed = ''): Promise<{ lat: number; lng: number }> {
  return resolveRegionCoordinates(regionQuery, seed);
}

// Sample community members who have opted in to share their home businesses on the map
export const SAMPLE_MAP_MEMBERS: User[] = [
  {
    id: 'sample-pool-1',
    name: 'Mike Vance',
    email: 'mike@clearwaterpools.momandpopshub.com',
    role: UserRole.BUSINESS,
    reputation: 420,
    tier: ForumTier.SHOP_LEAD,
    niche: NicheType.LABOR,
    region: 'Boissevain, MB',
    businessName: 'Clearwater Pool & Spa Care',
    subdomain: 'boissevain-clearwater-pools.momandpopshub.com',
    serviceOffering: 'Pool maintenance, openings/closings, pump & heater repairs',
    bio: 'Home-based pool & hot tub service. Happy to check water chemistry or swap a pump if you need a hand.',
    showOnMap: true,
    location: { lat: 49.2368, lng: -100.0625, label: 'North Boissevain' },
  },
  {
    id: 'sample-diesel-2',
    name: 'Dan Kowalski',
    email: 'dan@prairiediesel.momandpopshub.com',
    role: UserRole.PROFESSIONAL,
    reputation: 680,
    tier: ForumTier.MASTER_TECH,
    niche: NicheType.MECHANICAL,
    region: 'Boissevain, MB',
    businessName: 'Backyard Diesel & Ag Wrench',
    subdomain: 'boissevain-backyard-diesel.momandpopshub.com',
    serviceOffering: '7.3/6.7 diesel diagnostics, tractor hydraulics & salvaged parts',
    bio: '3-bay home shop off Hwy 10. Scanner diagnostics, injector swaps, and barter-friendly.',
    showOnMap: true,
    location: { lat: 49.2245, lng: -100.0442, label: 'South End Shop' },
  },
  {
    id: 'sample-bakery-3',
    name: 'Elena Friesen',
    email: 'elena@hearthstone.momandpopshub.com',
    role: UserRole.HOBBYIST,
    reputation: 310,
    tier: ForumTier.GREASE_MONKEY,
    niche: NicheType.BAKERY,
    region: 'Killarney, MB',
    businessName: 'Hearthstone Porch Bakery',
    subdomain: 'killarney-hearthstone-bakery.momandpopshub.com',
    serviceOffering: 'Fresh sourdough loaves, cinnamon buns & weekend porch pickup',
    bio: 'Baking out of my certified home kitchen Thu–Sat. Open to bartering loaves for firewood or garden produce.',
    showOnMap: true,
    location: { lat: 49.1858, lng: -99.6592, label: 'East Killarney' },
  },
  {
    id: 'sample-reno-4',
    name: 'Greg Penner',
    email: 'greg@timberline.momandpopshub.com',
    role: UserRole.BUSINESS,
    reputation: 515,
    tier: ForumTier.HUB_MAGNATE,
    niche: NicheType.RENOVATION,
    region: 'Brandon, MB',
    businessName: 'Timberline Custom Decks & Sheds',
    subdomain: 'brandon-timberline.momandpopshub.com',
    serviceOffering: 'Custom backyard sheds, deck repairs & winter framing',
    bio: 'Small two-person carpentry crew serving Westman farms and residential yards.',
    showOnMap: true,
    location: { lat: 49.8432, lng: -99.9615, label: 'West Brandon' },
  },
  {
    id: 'sample-pets-5',
    name: 'Carla Jenkins',
    email: 'carla@pawsbarn.momandpopshub.com',
    role: UserRole.PROFESSIONAL,
    reputation: 290,
    tier: ForumTier.SHOP_LEAD,
    niche: NicheType.PETS,
    region: 'Deloraine, MB',
    businessName: 'Quiet Paws Home Grooming',
    subdomain: 'deloraine-quiet-paws.momandpopshub.com',
    serviceOffering: 'One-on-one dog grooming, nail trims & farm-dog deshedding',
    bio: 'Stress-free home studio for anxious dogs and working farm dogs.',
    showOnMap: true,
    location: { lat: 49.1931, lng: -100.4912, label: 'Deloraine Townsite' },
  },
  {
    id: 'sample-wellness-6',
    name: 'Marcus Reid',
    email: 'marcus@northstar.momandpopshub.com',
    role: UserRole.PROFESSIONAL,
    reputation: 375,
    tier: ForumTier.MASTER_TECH,
    niche: NicheType.HEALTH,
    region: 'Souris, MB',
    businessName: 'Northstar Recovery & Mobility',
    subdomain: 'souris-northstar-recovery.momandpopshub.com',
    serviceOffering: 'Sports massage, back mobility coaching & home gym setups',
    bio: 'Helping tradespeople and farmers stay pain-free. Evening appointments available.',
    showOnMap: true,
    location: { lat: 49.6194, lng: -100.2561, label: 'Souris Valley' },
  },
];

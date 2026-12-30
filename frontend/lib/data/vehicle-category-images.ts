export interface VehicleCategoryOption {
  id: string;
  label: string;
  sub: string;
  image: string;
}

export const VEHICLE_CATEGORY_OPTIONS: VehicleCategoryOption[] = [
  { id: 'Hatchback', label: 'Hatchback', sub: 'WagonR / Celerio', image: '/fleet-brand/Hatchback.webp' },
  { id: 'Sedan', label: 'Sedan', sub: 'Dzire / Aura / Etios', image: '/fleet-brand/dzire-transparent.webp' },
  { id: 'SUV', label: 'SUV (6+1)', sub: 'Ertiga / Rumion', image: '/fleet-brand/Ertiga.webp' },
  { id: 'Innova Crysta', label: 'Innova Crysta', sub: '7 Seater Premium', image: '/fleet-brand/crysta-transparent.webp' },
  { id: 'Innova Hycross', label: 'Innova Hycross', sub: 'Hybrid Luxury', image: '/fleet-brand/Innova Hycross.webp' },
  { id: 'Tempo Traveller', label: 'Tempo Traveller', sub: '12–26 Seater', image: '/fleet-brand/Tempo Traveller.webp' },
  { id: 'Urbania', label: 'Force Urbania', sub: 'Luxury Van', image: '/fleet-brand/Urbania.webp' },
  { id: 'Bus', label: 'Bus / Coach', sub: 'AC Luxury Coach', image: '/fleet-brand/Bus.webp' },
];

export function inferVehicleCategory(
  brand?: string | null,
  model?: string | null,
  variant?: string | null,
  fallback?: string | null
): string {
  const txt = [brand, model, variant].filter(Boolean).join(' ').toLowerCase();
  if (txt.includes('hycross')) return 'Innova Hycross';
  if (txt.includes('crysta') || txt.includes('innova')) return 'Innova Crysta';
  if (txt.includes('urbania')) return 'Urbania';
  if (txt.includes('tempo') || txt.includes('traveller') || txt.includes('winger')) return 'Tempo Traveller';
  if (txt.includes('volvo') || txt.includes('bus') || txt.includes('coach')) return 'Bus';
  if (
    txt.includes('ertiga') ||
    txt.includes('rumion') ||
    txt.includes('carens') ||
    txt.includes('marazzo') ||
    txt.includes('xl6') ||
    txt.includes('triber') ||
    txt.includes('xpander') ||
    txt.includes('bolero') ||
    txt.includes('scorpio') ||
    txt.includes('xuv') ||
    txt.includes('fortuner') ||
    txt.includes('suv') ||
    txt.includes('tavera') ||
    txt.includes('enjoy') ||
    txt.includes('lodgy') ||
    txt.includes('alcazar') ||
    txt.includes('hector') ||
    txt.includes('safari')
  ) {
    return 'SUV';
  }
  if (
    txt.includes('wagon') ||
    txt.includes('celerio') ||
    txt.includes('swift') ||
    txt.includes('alto') ||
    txt.includes('i10') ||
    txt.includes('i20') ||
    txt.includes('tiago') ||
    txt.includes('ignis') ||
    txt.includes('baleno') ||
    txt.includes('glanza') ||
    txt.includes('indica') ||
    txt.includes('santro') ||
    txt.includes('kwid') ||
    txt.includes('espresso') ||
    txt.includes('hatch')
  ) {
    return 'Hatchback';
  }
  if (
    txt.includes('dzire') ||
    txt.includes('aura') ||
    txt.includes('etios') ||
    txt.includes('amaze') ||
    txt.includes('ciaz') ||
    txt.includes('city') ||
    txt.includes('verna') ||
    txt.includes('xcent') ||
    txt.includes('tigor') ||
    txt.includes('sunny') ||
    txt.includes('indigo') ||
    txt.includes('sedan')
  ) {
    return 'Sedan';
  }
  return String(fallback || 'Sedan').trim() || 'Sedan';
}

export function resolveVehicleCategoryImage(raw?: string | null): { label: string; image: string } {
  const txt = String(raw || '').trim();
  const inferred = inferVehicleCategory(txt, '', '', txt || 'Sedan');
  const low = inferred.toLowerCase();
  if (low.includes('hycross')) return { label: txt || 'Innova Hycross', image: '/fleet-brand/Innova Hycross.webp' };
  if (low.includes('crysta') || low.includes('innova')) return { label: txt || 'Innova Crysta', image: '/fleet-brand/crysta-transparent.webp' };
  if (low.includes('urbania')) return { label: txt || 'Force Urbania', image: '/fleet-brand/Urbania.webp' };
  if (low.includes('tempo') || low.includes('traveller')) return { label: txt || 'Tempo Traveller', image: '/fleet-brand/Tempo Traveller.webp' };
  if (low.includes('bus') || low.includes('coach')) return { label: txt || 'Bus', image: '/fleet-brand/Bus.webp' };
  if (low.includes('suv')) return { label: txt || 'SUV', image: '/fleet-brand/Ertiga.webp' };
  if (low.includes('hatch')) return { label: txt || 'Hatchback', image: '/fleet-brand/Hatchback.webp' };
  return { label: txt || 'Sedan', image: '/fleet-brand/dzire-transparent.webp' };
}

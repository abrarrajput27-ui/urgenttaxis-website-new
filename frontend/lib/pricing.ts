/**
 * URGENT TAXIS — MASTER PRICING ENGINE
 * Single Source of Truth for all fare calculations across the platform:
 * Homepage, Routes Directory, Route Pages, Locality Pages, Airport Pages,
 * Fleet Pages, Checkout, and APIs.
 * 
 * Strict Commercial Rules:
 * 1. ONE-WAY & AIRPORT: Resolves the exact fixed fare stored in route/airport data.
 *    If unseeded, shows distance/time with "Get exact fare on WhatsApp" (NEVER "Price on request").
 * 2. ROUND-TRIP: billable_km = max(total_km, 250 km/day × days). Fare = billable_km × per_km_rate + driver allowance.
 * 3. LOCAL RENTAL: Fixed base rates for 8h/80km and 12h/120km across all fleet categories.
 * 4. ADVANCE TOKEN: Exactly 30% rounded to the nearest Rs 10. Remaining 70% paid to driver.
 * 5. TOLLS & STATE TAXES: Always quoted separately as "estimated, paid at actuals", never mixed into fixed cab rental.
 */

import masterRoutesData from './data/master-routes-lite.json';
import routeVerificationLedger from './data/route-verification-ledger-lite.json';
import { AIRPORT_ROUTES_DATA } from './data/airport-routes-data';
import { SITE_CONFIG } from './seo';
import { resolveAccurateRoute } from './distance-resolver';
import { isDelhiNcrTransit, calculateRouteTolls } from './tolls';
import { formatTime12Hour, formatDateReadable, calculateReturnTimeline, ReturnTimelineResult, getLocalTodayStr } from './date-utils';
import {
  CentralFareConfig,
  DEFAULT_CENTRAL_FARE_CONFIG,
  evaluateDemandSurge,
} from './pricing/demand-surge';

let runtimeCentralConfig: CentralFareConfig = DEFAULT_CENTRAL_FARE_CONFIG;

export function getActiveCentralConfig(): CentralFareConfig {
  return runtimeCentralConfig;
}

export function setActiveCentralConfig(cfg: CentralFareConfig | null | undefined): void {
  if (cfg && typeof cfg === 'object' && Array.isArray(cfg.vehicleRates)) {
    runtimeCentralConfig = cfg;
  }
}

export function getVehicleRateFromCentralConfig(
  category: string,
  cfg: CentralFareConfig = runtimeCentralConfig
): number {
  const key = (category || 'sedan').toLowerCase().trim();
  const findRate = (catKey: string): number | undefined =>
    cfg.vehicleRates?.find((v) => v.categoryKey === catKey && v.active !== false)?.perKmRate;

  if (key.includes('hatch')) return findRate('hatchback') ?? 12;
  if (key.includes('ertiga') || key.includes('suv-muv') || key.includes('suv_mpv') || key === 'suv') {
    return findRate('ertiga') ?? 16;
  }
  if (key.includes('crysta') || key.includes('exec') || key.includes('hycross')) {
    return findRate('innova_crysta') ?? 24;
  }
  if (key === 'innova') return findRate('innova') ?? 20;
  if (key.includes('tempo')) return findRate('tempo_traveller') ?? ROUND_TRIP_PER_KM_RATES[key] ?? 26;
  if (key === 'sedan') return findRate('sedan') ?? 14;
  return ROUND_TRIP_PER_KM_RATES[key] || findRate('sedan') || 14;
}

// -----------------------------------------------------------------------------
// 1. RATE CONSTANTS (Owner Confirmed Values)
// -----------------------------------------------------------------------------

export const ADVANCE_PERCENT = 30;
export const ROUND_TRIP_MIN_KM_PER_DAY = 250;

/** Extra KM Rate per vehicle class */
export const EXTRA_KM_RATES: Record<string, number> = {
  hatchback: 12,
  sedan: 14,
  'suv-muv': 16,
  suv_mpv: 16,
  suv: 16,
  ertiga: 16,
  innova: 20,
  'executive-suv': 24,
  innova_crysta: 24,
  crysta: 24,
  hycross: 24,
  tempo12: 24,
  tempo16: 26,
  tempo20: 28,
  tempo26: 32,
  urbania12: 30,
  urbania16: 34,
  bus27: 45,
  bus45: 55,
};

/** Round Trip Per KM rate uses confirmed EXTRA_KM_RATES (Flagged in OWNER-TODO for optional custom rates) */
export const ROUND_TRIP_PER_KM_RATES: Record<string, number> = {
  ...EXTRA_KM_RATES,
};

/** Driver daily allowance for outstation */
export const DRIVER_ALLOWANCE_PER_DAY: Record<string, number> = {
  hatchback: 400,
  sedan: 400,
  'suv-muv': 400,
  suv_mpv: 400,
  suv: 400,
  'executive-suv': 500,
  innova: 500,
  tempo12: 600,
  tempo16: 600,
  tempo20: 700,
  tempo26: 700,
  urbania12: 700,
  urbania16: 700,
  bus27: 1000,
  bus45: 1200,
};

/** Local Hourly Rental Rates (Confirmed from live fleet cards + derived formula) */
export interface LocalRentalPackageConfig {
  hours: number;
  km: number;
  basePrice: number;
  extraKmRate: number;
  extraHourRate: number;
}

export const LOCAL_RENTAL_CONFIG: Record<string, Record<HourlyRentalPackageId, LocalRentalPackageConfig>> = {
  hatchback: {
    '4h40km': { hours: 4, km: 40, basePrice: 1299, extraKmRate: 12, extraHourRate: 180 },
    '6h60km': { hours: 6, km: 60, basePrice: 1699, extraKmRate: 12, extraHourRate: 180 },
    '8h80km': { hours: 8, km: 80, basePrice: 1999, extraKmRate: 12, extraHourRate: 180 },
    '10h100km': { hours: 10, km: 100, basePrice: 2499, extraKmRate: 12, extraHourRate: 180 },
    '12h120km': { hours: 12, km: 120, basePrice: 2999, extraKmRate: 12, extraHourRate: 180 },
  },
  sedan: {
    '4h40km': { hours: 4, km: 40, basePrice: 1499, extraKmRate: 13, extraHourRate: 200 },
    '6h60km': { hours: 6, km: 60, basePrice: 1899, extraKmRate: 13, extraHourRate: 200 },
    '8h80km': { hours: 8, km: 80, basePrice: 2299, extraKmRate: 13, extraHourRate: 200 },
    '10h100km': { hours: 10, km: 100, basePrice: 2899, extraKmRate: 13, extraHourRate: 200 },
    '12h120km': { hours: 12, km: 120, basePrice: 3399, extraKmRate: 13, extraHourRate: 200 },
  },
  'suv-muv': {
    '4h40km': { hours: 4, km: 40, basePrice: 1799, extraKmRate: 17, extraHourRate: 250 },
    '6h60km': { hours: 6, km: 60, basePrice: 2399, extraKmRate: 17, extraHourRate: 250 },
    '8h80km': { hours: 8, km: 80, basePrice: 2999, extraKmRate: 17, extraHourRate: 250 },
    '10h100km': { hours: 10, km: 100, basePrice: 3699, extraKmRate: 17, extraHourRate: 250 },
    '12h120km': { hours: 12, km: 120, basePrice: 4399, extraKmRate: 17, extraHourRate: 250 },
  },
  suv_mpv: {
    '4h40km': { hours: 4, km: 40, basePrice: 1799, extraKmRate: 17, extraHourRate: 250 },
    '6h60km': { hours: 6, km: 60, basePrice: 2399, extraKmRate: 17, extraHourRate: 250 },
    '8h80km': { hours: 8, km: 80, basePrice: 2999, extraKmRate: 17, extraHourRate: 250 },
    '10h100km': { hours: 10, km: 100, basePrice: 3699, extraKmRate: 17, extraHourRate: 250 },
    '12h120km': { hours: 12, km: 120, basePrice: 4399, extraKmRate: 17, extraHourRate: 250 },
  },
  'executive-suv': {
    '4h40km': { hours: 4, km: 40, basePrice: 2499, extraKmRate: 22, extraHourRate: 350 },
    '6h60km': { hours: 6, km: 60, basePrice: 3299, extraKmRate: 22, extraHourRate: 350 },
    '8h80km': { hours: 8, km: 80, basePrice: 3999, extraKmRate: 22, extraHourRate: 350 },
    '10h100km': { hours: 10, km: 100, basePrice: 4899, extraKmRate: 22, extraHourRate: 350 },
    '12h120km': { hours: 12, km: 120, basePrice: 5799, extraKmRate: 22, extraHourRate: 350 },
  },
  innova: {
    '4h40km': { hours: 4, km: 40, basePrice: 2499, extraKmRate: 22, extraHourRate: 350 },
    '6h60km': { hours: 6, km: 60, basePrice: 3299, extraKmRate: 22, extraHourRate: 350 },
    '8h80km': { hours: 8, km: 80, basePrice: 3999, extraKmRate: 22, extraHourRate: 350 },
    '10h100km': { hours: 10, km: 100, basePrice: 4899, extraKmRate: 22, extraHourRate: 350 },
    '12h120km': { hours: 12, km: 120, basePrice: 5799, extraKmRate: 22, extraHourRate: 350 },
  },
  tempo12: {
    '4h40km': { hours: 4, km: 40, basePrice: 2400, extraKmRate: 24, extraHourRate: 350 },
    '6h60km': { hours: 6, km: 60, basePrice: 2950, extraKmRate: 24, extraHourRate: 350 },
    '8h80km': { hours: 8, km: 80, basePrice: 3500, extraKmRate: 24, extraHourRate: 350 },
    '10h100km': { hours: 10, km: 100, basePrice: 4680, extraKmRate: 24, extraHourRate: 350 },
    '12h120km': { hours: 12, km: 120, basePrice: 5860, extraKmRate: 24, extraHourRate: 350 },
  },
  tempo16: {
    '4h40km': { hours: 4, km: 40, basePrice: 3100, extraKmRate: 26, extraHourRate: 400 },
    '6h60km': { hours: 6, km: 60, basePrice: 3800, extraKmRate: 26, extraHourRate: 400 },
    '8h80km': { hours: 8, km: 80, basePrice: 4500, extraKmRate: 26, extraHourRate: 400 },
    '10h100km': { hours: 10, km: 100, basePrice: 5820, extraKmRate: 26, extraHourRate: 400 },
    '12h120km': { hours: 12, km: 120, basePrice: 7140, extraKmRate: 26, extraHourRate: 400 },
  },
  tempo20: {
    '4h40km': { hours: 4, km: 40, basePrice: 3800, extraKmRate: 28, extraHourRate: 450 },
    '6h60km': { hours: 6, km: 60, basePrice: 4650, extraKmRate: 28, extraHourRate: 450 },
    '8h80km': { hours: 8, km: 80, basePrice: 5500, extraKmRate: 28, extraHourRate: 450 },
    '10h100km': { hours: 10, km: 100, basePrice: 6960, extraKmRate: 28, extraHourRate: 450 },
    '12h120km': { hours: 12, km: 120, basePrice: 8420, extraKmRate: 28, extraHourRate: 450 },
  },
  tempo26: {
    '4h40km': { hours: 4, km: 40, basePrice: 4500, extraKmRate: 32, extraHourRate: 500 },
    '6h60km': { hours: 6, km: 60, basePrice: 5500, extraKmRate: 32, extraHourRate: 500 },
    '8h80km': { hours: 8, km: 80, basePrice: 6500, extraKmRate: 32, extraHourRate: 500 },
    '10h100km': { hours: 10, km: 100, basePrice: 8140, extraKmRate: 32, extraHourRate: 500 },
    '12h120km': { hours: 12, km: 120, basePrice: 9780, extraKmRate: 32, extraHourRate: 500 },
  },
  urbania12: {
    '4h40km': { hours: 4, km: 40, basePrice: 3500, extraKmRate: 30, extraHourRate: 400 },
    '6h60km': { hours: 6, km: 60, basePrice: 4250, extraKmRate: 30, extraHourRate: 400 },
    '8h80km': { hours: 8, km: 80, basePrice: 5000, extraKmRate: 30, extraHourRate: 400 },
    '10h100km': { hours: 10, km: 100, basePrice: 6400, extraKmRate: 30, extraHourRate: 400 },
    '12h120km': { hours: 12, km: 120, basePrice: 7800, extraKmRate: 30, extraHourRate: 400 },
  },
  urbania16: {
    '4h40km': { hours: 4, km: 40, basePrice: 4200, extraKmRate: 34, extraHourRate: 450 },
    '6h60km': { hours: 6, km: 60, basePrice: 5100, extraKmRate: 34, extraHourRate: 450 },
    '8h80km': { hours: 8, km: 80, basePrice: 6000, extraKmRate: 34, extraHourRate: 450 },
    '10h100km': { hours: 10, km: 100, basePrice: 7580, extraKmRate: 34, extraHourRate: 450 },
    '12h120km': { hours: 12, km: 120, basePrice: 9160, extraKmRate: 34, extraHourRate: 450 },
  },
  bus27: {
    '4h40km': { hours: 4, km: 40, basePrice: 5500, extraKmRate: 45, extraHourRate: 600 },
    '6h60km': { hours: 6, km: 60, basePrice: 6750, extraKmRate: 45, extraHourRate: 600 },
    '8h80km': { hours: 8, km: 80, basePrice: 8000, extraKmRate: 45, extraHourRate: 600 },
    '10h100km': { hours: 10, km: 100, basePrice: 10100, extraKmRate: 45, extraHourRate: 600 },
    '12h120km': { hours: 12, km: 120, basePrice: 12200, extraKmRate: 45, extraHourRate: 600 },
  },
  bus45: {
    '4h40km': { hours: 4, km: 40, basePrice: 7000, extraKmRate: 55, extraHourRate: 800 },
    '6h60km': { hours: 6, km: 60, basePrice: 8500, extraKmRate: 55, extraHourRate: 800 },
    '8h80km': { hours: 8, km: 80, basePrice: 10000, extraKmRate: 55, extraHourRate: 800 },
    '10h100km': { hours: 10, km: 100, basePrice: 12700, extraKmRate: 55, extraHourRate: 800 },
    '12h120km': { hours: 12, km: 120, basePrice: 15400, extraKmRate: 55, extraHourRate: 800 },
  },
};

// -----------------------------------------------------------------------------
// 2. HELPER CALCULATIONS
// -----------------------------------------------------------------------------

/**
 * Calculates 30% advance token rounded to nearest Rs 10
 * Example: 3499 * 0.30 = 1049.7 -> 1050
 */
export function calculateAdvanceToken(totalFare: number, advancePercent: number = ADVANCE_PERCENT): number {
  if (totalFare <= 0) return 0;
  const exactToken = totalFare * (advancePercent / 100);
  return Math.round(exactToken / 10) * 10;
}

/**
 * Normalizes city names for robust lookup (case-insensitive, trims whitespace & suffixes)
 */
export function normalizeCityName(city: string): string {
  if (!city) return '';
  return city
    .toLowerCase()
    .replace(/\b(airport|railway station|junction|cantt|city|ncr|t3|t1|t2)\b/gi, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

/**
 * Generates canonical slug from origin and destination names
 */
export function generateRouteSlug(originName: string, destName: string): string {
  const o = originName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const d = destName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  return `${o}-to-${d}-taxi`;
}

// -----------------------------------------------------------------------------
// 3. MASTER ROUTE LOOKUP & FARE RESOLUTION
// -----------------------------------------------------------------------------

export interface RouteFareQuote {
  slug: string;
  originName: string;
  destName: string;
  distanceKm: number;
  durationText: string;
  hatchbackFare?: number;
  sedanFare: number;
  ertigaFare: number;
  innovaFare?: number;
  crystaFare: number;
  startsAt: number;
  estimatedToll: number;
  isFixed: boolean;
  requiresWhatsAppQuote?: boolean;
  isExactDirection?: boolean;
  isRoadDistanceVerified?: boolean;
  routeVerificationStatus?: 'VERIFIED' | 'PENDING' | 'CORRECTION_REQUIRED' | 'UNRESOLVED';
  distanceSource?: string | null;
  distanceVerifiedAt?: string | null;
  verifiedDistanceKm?: number | null;
}

const verificationLedgerMap = new Map<
  string,
  {
    status: 'VERIFIED' | 'PENDING' | 'CORRECTION_REQUIRED';
    distanceSource: string | null;
    distanceVerifiedAt: string | null;
    verifiedDistanceKm: number | null;
  }
>(
  (routeVerificationLedger as Array<any>).map((entry) => [
    entry.slug,
    {
      status: entry.status,
      distanceSource: entry.distanceSource ?? null,
      distanceVerifiedAt: entry.distanceVerifiedAt ?? null,
      verifiedDistanceKm: entry.verifiedDistanceKm ?? null,
    },
  ])
);

/**
 * Resolves One-Way Outstation Fare.
 * Hierarchy:
 * 1. Exact stored fixed fare in master-routes dataset.
 * 2. If unmapped, distance & time returned with requiresWhatsAppQuote: true (NEVER "Price on request").
 */
export function resolveOneWayFare(
  origin: string,
  destination: string,
  knownDistanceKm?: number,
  destStateContext?: string
): RouteFareQuote | null {
  if (!origin || !destination) return null;

  const normOrigin = normalizeCityName(origin);
  const normDest = normalizeCityName(destination);

  const rawSlug = (s: string) =>
    (s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const rawOrigin = rawSlug(origin);
  const rawDest = rawSlug(destination);

  // 1. Check EXACT unstripped origin -> destination first (prevents Noida Airport colliding with Noida), then normalized exact
  const match =
    (masterRoutesData as any[]).find(
      (r) => rawSlug(r.originName) === rawOrigin && rawSlug(r.destName) === rawDest
    ) ||
    (masterRoutesData as any[]).find((r) => {
      const o = normalizeCityName(r.originName);
      const d = normalizeCityName(r.destName);
      return o === normOrigin && d === normDest;
    });

  if (match) {
    const distanceKm = match.estimated_distance_km || knownDistanceKm || 200;
    const sedanFare = match.sedanFare || 3499;
    const hatchbackFare = match.hatchbackFare || Math.max(1500, Math.round(distanceKm * 12));
    const ertigaFare = match.ertigaFare || Math.round(sedanFare * 1.35);
    const innovaFare = match.innovaFare || Math.max(2800, Math.round(distanceKm * 20));
    const crystaFare = match.crystaFare || Math.round(sedanFare * 2.2);
    const startsAt = Math.min(sedanFare, ertigaFare, crystaFare);
    const estimatedToll = Math.round(distanceKm * 1.6);

    const ledger = verificationLedgerMap.get(match.slug);
    const verificationStatus: 'VERIFIED' | 'PENDING' | 'CORRECTION_REQUIRED' = ledger?.status || 'PENDING';
    const isRoadVerified = verificationStatus === 'VERIFIED';

    return {
      slug: match.slug,
      originName: match.originName,
      destName: match.destName,
      distanceKm,
      durationText: match.durationText || `${Math.round(distanceKm / 55)} hours`,
      hatchbackFare,
      sedanFare,
      ertigaFare,
      innovaFare,
      crystaFare,
      startsAt,
      estimatedToll,
      isFixed: isRoadVerified,
      requiresWhatsAppQuote: !isRoadVerified,
      isExactDirection: true,
      isRoadDistanceVerified: isRoadVerified,
      routeVerificationStatus: verificationStatus,
      distanceSource: ledger?.distanceSource ?? null,
      distanceVerifiedAt: ledger?.distanceVerifiedAt ?? null,
      verifiedDistanceKm: ledger?.verifiedDistanceKm ?? null,
    };
  }

  // 2. Universal Dynamic Calculation for all addresses, cities & unmapped locations (never mark unverified/reverse-only as fixed)
  const accurate = resolveAccurateRoute(origin, destination, knownDistanceKm || 0, destStateContext);
  const distanceKm = accurate.distanceKm;
  const isNcrTransit = isDelhiNcrTransit(origin, destination);

  // For intra-NCR local drops, apply point-to-point city fare (min ₹599 Hatchback, ₹699 Sedan, ₹999 Ertiga, ₹1499 Innova, ₹1699 Crysta)
  // For long-distance intercity outstation routes, maintain the standard outstation booking floor (min ₹1500 Hatchback, ₹1800 Sedan, ₹2400 Ertiga, ₹2800 Innova, ₹3600 Crysta)
  const minHatchFare = isNcrTransit ? 599 : 1500;
  const minSedanFare = isNcrTransit ? 699 : 1800;
  const minErtigaFare = isNcrTransit ? 999 : 2400;
  const minInnovaFare = isNcrTransit ? 1499 : 2800;
  const minCrystaFare = isNcrTransit ? 1699 : 3600;

  const hatchRate = getVehicleRateFromCentralConfig('hatchback');
  const sedanRate = getVehicleRateFromCentralConfig('sedan');
  const ertigaRate = getVehicleRateFromCentralConfig('ertiga');
  const innovaRate = getVehicleRateFromCentralConfig('innova');
  const crystaRate = getVehicleRateFromCentralConfig('innova_crysta');

  const hatchbackFare = Math.max(minHatchFare, Math.round(distanceKm * hatchRate));
  const sedanFare = Math.max(minSedanFare, Math.round(distanceKm * sedanRate));
  const ertigaFare = Math.max(minErtigaFare, Math.round(distanceKm * ertigaRate));
  const innovaFare = Math.max(minInnovaFare, Math.round(distanceKm * innovaRate));
  const crystaFare = Math.max(minCrystaFare, Math.round(distanceKm * crystaRate));
  const startsAt = Math.min(sedanFare, ertigaFare, crystaFare);
  const estimatedToll = isNcrTransit ? 0 : Math.round(distanceKm * 1.6);

  return {
    slug: generateRouteSlug(origin, destination),
    originName: origin,
    destName: destination,
    distanceKm,
    durationText: accurate.durationText,
    hatchbackFare,
    sedanFare,
    ertigaFare,
    innovaFare,
    crystaFare,
    startsAt,
    estimatedToll,
    isFixed: false,
    requiresWhatsAppQuote: true,
    isExactDirection: false,
    isRoadDistanceVerified: false,
    routeVerificationStatus: 'UNRESOLVED',
    distanceSource: null,
    distanceVerifiedAt: null,
    verifiedDistanceKm: null,
  };
}

export interface MultiStopFareQuote {
  origin: string;
  stops: string[];
  destination: string;
  sequence: string[];
  totalDistanceKm: number;
  durationText: string;
  isReliablyCalculated: boolean;
  requiresWhatsAppQuote: boolean;
  explanation: string;
  sedanFare: number;
  ertigaFare: number;
  crystaFare: number;
  startsAt: number;
  estimatedToll: number;
}

export function resolveMultiStopRoute(
  origin: string,
  stops: string[] = [],
  destination: string
): MultiStopFareQuote | null {
  if (!origin || !destination) return null;
  const validStops = stops.map((s) => s.trim()).filter(Boolean);
  const sequence = [origin, ...validStops, destination];

  if (validStops.length === 0) {
    const direct = resolveOneWayFare(origin, destination);
    if (!direct) return null;
    return {
      origin,
      stops: [],
      destination,
      sequence,
      totalDistanceKm: direct.distanceKm,
      durationText: direct.durationText,
      isReliablyCalculated: direct.isFixed,
      requiresWhatsAppQuote: !direct.isFixed,
      explanation: `${origin} ➔ ${destination} direct route (${direct.distanceKm} KM)`,
      sedanFare: direct.sedanFare,
      ertigaFare: direct.ertigaFare,
      crystaFare: direct.crystaFare,
      startsAt: direct.startsAt,
      estimatedToll: direct.estimatedToll,
    };
  }

  // Calculate leg-by-leg
  let totalDistance = 0;
  let allLegsFound = true;
  const legDescriptions: string[] = [];

  for (let i = 0; i < sequence.length - 1; i++) {
    const legFrom = sequence[i];
    const legTo = sequence[i + 1];
    const directLeg = resolveOneWayFare(legFrom, legTo);
    if (directLeg && directLeg.distanceKm > 0) {
      totalDistance += directLeg.distanceKm;
      legDescriptions.push(`${legFrom}➔${legTo} (${directLeg.distanceKm} km)`);
    } else {
      allLegsFound = false;
      legDescriptions.push(`${legFrom}➔${legTo}`);
    }
  }

  const estHours = Math.max(1, Math.round(totalDistance / 50));
  const durationText = totalDistance > 0 ? `~${estHours} hrs` : 'Custom duration';
  const explanation = `Multi-stop sequence: ${sequence.join(' ➔ ')}`;

  // If intermediate legs cannot all be reliably calculated from database, do NOT display misleading fare
  if (!allLegsFound || totalDistance === 0) {
    return {
      origin,
      stops: validStops,
      destination,
      sequence,
      totalDistanceKm: totalDistance,
      durationText,
      isReliablyCalculated: false,
      requiresWhatsAppQuote: true,
      explanation: `${explanation}. Custom intermediate stop distance confirmed via WhatsApp.`,
      sedanFare: 0,
      ertigaFare: 0,
      crystaFare: 0,
      startsAt: 0,
      estimatedToll: 0,
    };
  }

  // Standard transparent multi-stop rate based on verified leg distances
  const sedanFare = Math.round((totalDistance * 13.5) / 50) * 50;
  const ertigaFare = Math.round((totalDistance * 17.5) / 50) * 50;
  const crystaFare = Math.round((totalDistance * 26) / 50) * 50;
  const startsAt = Math.min(sedanFare, ertigaFare, crystaFare);
  const estimatedToll = Math.round(totalDistance * 1.6);

  return {
    origin,
    stops: validStops,
    destination,
    sequence,
    totalDistanceKm: totalDistance,
    durationText,
    isReliablyCalculated: true,
    requiresWhatsAppQuote: false,
    explanation: `${explanation} (Total: ${totalDistance} KM)`,
    sedanFare,
    ertigaFare,
    crystaFare,
    startsAt,
    estimatedToll,
  };
}

// -----------------------------------------------------------------------------
// 4. AIRPORT TRANSFER FARE RESOLUTION
// -----------------------------------------------------------------------------

export interface AirportFareQuote {
  slug: string;
  origin: string;
  destination: string;
  distanceKm: number;
  sedanFare: number;
  ertigaFare: number;
  crystaFare: number;
  startsAt: number;
  estimatedToll: number;
  isFixed: boolean;
}

export function resolveAirportFare(slugOrOrigin: string, destination?: string): AirportFareQuote | null {
  // Check slug lookup in AIRPORT_ROUTES_DATA
  const data = (AIRPORT_ROUTES_DATA as Record<string, any>)[slugOrOrigin];
  if (data) {
    return {
      slug: data.slug,
      origin: data.origin,
      destination: data.destination,
      distanceKm: data.distanceKm,
      sedanFare: data.sedanFare,
      ertigaFare: data.ertigaFare,
      crystaFare: data.crystaFare,
      startsAt: Math.min(data.sedanFare, data.ertigaFare, data.crystaFare),
      estimatedToll: 0, // airport toll / parking paid at actuals
      isFixed: true,
    };
  }

  // Check matching by origin/destination
  if (destination) {
    const normO = normalizeCityName(slugOrOrigin);
    const normD = normalizeCityName(destination);
    const found = Object.values(AIRPORT_ROUTES_DATA).find((ar: any) => {
      const o = normalizeCityName(ar.origin);
      const d = normalizeCityName(ar.destination);
      return (o === normO && d === normD) || (o === normD && d === normO);
    });

    if (found) {
      return {
        slug: found.slug,
        origin: found.origin,
        destination: found.destination,
        distanceKm: found.distanceKm,
        sedanFare: found.sedanFare,
        ertigaFare: found.ertigaFare,
        crystaFare: found.crystaFare,
        startsAt: Math.min(found.sedanFare, found.ertigaFare, found.crystaFare),
        estimatedToll: 0,
        isFixed: true,
      };
    }
  }

  // Fallback airport transfer rates
  return {
    slug: 'delhi-airport-transfer',
    origin: slugOrOrigin,
    destination: destination || 'IGI Airport Delhi',
    distanceKm: 45,
    sedanFare: 1300,
    ertigaFare: 1800,
    crystaFare: 2500,
    startsAt: 1300,
    estimatedToll: 0,
    isFixed: true,
  };
}

// -----------------------------------------------------------------------------
// 5. ROUND-TRIP FARE CALCULATION ENGINE (CENTRAL AUTHORITATIVE UTILITY)
// -----------------------------------------------------------------------------

export interface RoundTripFareInput {
  pickupDate?: string;
  pickupTime?: string;
  pickupLocation?: string;
  destinationLocation?: string;
  returnDate?: string;
  returnTime?: string;
  finalDropLocation?: string;
  outboundDistanceKm?: number;
  returnDistanceKm?: number;
  actualTotalDistanceKm?: number;
  vehicleCategory?: string;
  vehicleId?: string;
  vehicleRate?: number;
  numberOfDays?: number;
  numberOfNights?: number;
}

export interface RoundTripFareQuote {
  // Calendar & Timeline
  tripDays: number;
  totalNights: number;
  pickupDate: string;
  pickupTime: string;
  returnDate: string;
  returnTime: string;
  pickupLocation: string;
  destinationLocation: string;
  finalDropLocation: string;
  
  // Distance Math
  outboundDistanceKm: number;
  returnDistanceKm: number;
  actualTotalDistanceKm: number;
  dailyKmAllowance: number;
  totalMinimumKm: number;
  billableKm: number;

  // Financial Breakdown
  vehicleRate: number;
  ratePerKm: number;
  distanceFare: number;
  driverAllowancePerDay: number;
  totalDriverAllowance: number;
  nightCharges: number;
  isNightPickup: boolean;
  additionalCharges: number;
  estimatedGst: number;
  baseFare: number;
  preSurgeBaseFare?: number;
  surgePercent?: number;
  surgeAmount?: number;
  surgeLabel?: string;
  totalFare: number;
  tokenAmount: number;
  balanceAmount: number;

  // Arrival Timeline
  estimatedFinalArrival: {
    arrivalDate: string;
    arrivalTime: string;
    readableDateTime: string;
  };
  calculationStatus: 'success' | 'estimated';
  workingExplanation: string;

  // Backward-compatibility aliases
  actualDistanceKm: number;
  totalRoundTripKm: number;
  numberOfDays: number;
  guaranteedMinKm: number;
}

/**
 * Universal Master Round-Trip Calculation Engine.
 * Single source of truth for:
 * 1. Customer Booking Form
 * 2. Route Search & Search Drawer
 * 3. Vehicle Selection Page (/cabs)
 * 4. Checkout Page (/checkout)
 * 5. Booking Confirmation (/booking-confirmation/[reference])
 * 6. Admin Booking Dashboard (/admin/bookings/[id])
 * 7. Final Invoice PDF (/booking-confirmation/[reference]/invoice)
 * 8. WhatsApp Quotations & Confirmations
 * 
 * Supports both modern object parameter and legacy numeric signature.
 */
export function calculateRoundTripFare(
  inputOrDistance: number | RoundTripFareInput,
  maybeDays: number = 1,
  maybeCategory: string = 'sedan'
): RoundTripFareQuote {
  // 1. Normalize input arguments
  let input: RoundTripFareInput;
  if (typeof inputOrDistance === 'number') {
    input = {
      outboundDistanceKm: inputOrDistance,
      returnDistanceKm: inputOrDistance,
      actualTotalDistanceKm: inputOrDistance * 2,
      numberOfDays: maybeDays,
      vehicleCategory: maybeCategory,
    };
  } else {
    input = inputOrDistance || {};
  }

  const normCategory = (input.vehicleCategory || 'sedan').toLowerCase();
  const pickupLoc = input.pickupLocation || 'Origin';
  const destLoc = input.destinationLocation || 'Destination';
  const finalDropLoc = input.finalDropLocation || input.pickupLocation || pickupLoc;

  // 2. Resolve Outbound and Return Distances
  let outboundDist = Number(input.outboundDistanceKm) || 0;
  if (outboundDist <= 0 && input.pickupLocation && input.destinationLocation) {
    const resolvedOut = resolveAccurateRoute(input.pickupLocation, input.destinationLocation);
    outboundDist = resolvedOut.distanceKm;
  }
  if (outboundDist <= 0) outboundDist = 200;

  let returnDist = Number(input.returnDistanceKm) || 0;
  if (returnDist <= 0) {
    // If final drop is specified and differs from original pickup, resolve actual return road distance
    if (
      input.destinationLocation &&
      input.finalDropLocation &&
      input.finalDropLocation.trim().toLowerCase() !== input.pickupLocation?.trim().toLowerCase()
    ) {
      const resolvedRet = resolveAccurateRoute(input.destinationLocation, input.finalDropLocation);
      returnDist = resolvedRet.distanceKm;
    } else {
      returnDist = outboundDist;
    }
  }
  if (returnDist <= 0) returnDist = outboundDist;

  const actualTotalDistanceKm = input.actualTotalDistanceKm && input.actualTotalDistanceKm > 0
    ? input.actualTotalDistanceKm
    : outboundDist + returnDist;

  // 3. Compute Timeline, Return Travel Duration, Final Arrival and Calendar Days
  const timeline: ReturnTimelineResult = calculateReturnTimeline({
    pickupDate: input.pickupDate,
    pickupTime: input.pickupTime,
    returnDate: input.returnDate,
    returnTime: input.returnTime,
    returnDistanceKm: returnDist,
  });

  const tripDays = input.numberOfDays && input.numberOfDays > 0
    ? Math.max(1, input.numberOfDays)
    : timeline.tripDays;
  const totalNights = input.numberOfNights ?? Math.max(0, tripDays - 1);

  // 4. Daily KM Allowance & 250 KM/day Master Fare Formula
  // Formula: Billable KM = MAX(Actual Total Round-Trip KM, Total Trip Days × 250)
  const dailyKmAllowance = ROUND_TRIP_MIN_KM_PER_DAY; // 250 KM
  const totalMinimumKm = dailyKmAllowance * tripDays;
  const billableKm = Math.max(actualTotalDistanceKm, totalMinimumKm);

  // Rate per KM resolution from active Central Fare Config
  const activeCfg = getActiveCentralConfig();
  const configuredRate = getVehicleRateFromCentralConfig(normCategory, activeCfg);
  const vehicleRate = input.vehicleRate && input.vehicleRate > 0 ? input.vehicleRate : configuredRate;

  // Distance Fare calculation (Base Fare)
  const distanceFare = billableKm * vehicleRate;

  // Driver Allowance (Standard commercial daily allowance for outstation round-trip)
  const driverAllowancePerDay = DRIVER_ALLOWANCE_PER_DAY[normCategory] || 400;
  const totalDriverAllowance = driverAllowancePerDay * tripDays;

  // Night Pickup / Travel Allowance (10:00 PM to 06:00 AM)
  let isNightPickup = false;
  let nightCharges = 0;
  // Only evaluate night charges if explicit pickupTime or returnTime was provided
  const explicitPickupTime = input.pickupTime;
  const explicitReturnTime = input.returnTime;
  if (explicitPickupTime || explicitReturnTime) {
    try {
      const [pH] = (explicitPickupTime || '09:00').split(':').map(Number);
      const [rH] = (explicitReturnTime || '12:00').split(':').map(Number);
      if ((explicitPickupTime && (pH >= 22 || pH < 6)) || (explicitReturnTime && (rH >= 22 || rH < 6))) {
        isNightPickup = true;
        const nightRate = normCategory.includes('tempo') || normCategory.includes('urbania') || normCategory.includes('bus')
          ? 400
          : normCategory.includes('suv') || normCategory.includes('innova') || normCategory.includes('crysta') || normCategory.includes('ertiga')
          ? 300
          : 250;
        nightCharges = nightRate;
      }
    } catch {
      // fallback
    }
  }

  // 4b. Authoritative Central Fare Engine Demand Surge (non-stacking, IST date)
  const demandSurge = evaluateDemandSurge({
    baseFare: distanceFare,
    pickupLocation: pickupLoc,
    dropLocation: destLoc,
    pickupDateTime: timeline.pickupDate,
    config: activeCfg,
  });
  const surgeAmount = demandSurge.surgeAmount;
  const adjustedDistanceFare = distanceFare + surgeAmount;
  const adjustedBaseFare = adjustedDistanceFare;

  // Confirmed total round-trip fare (tolls & state taxes excluded)
  const totalFare = adjustedDistanceFare + totalDriverAllowance + nightCharges;
  // Statutory GST itemization from Central Fare Config (default 5%)
  const gstPercent = activeCfg.taxAndPayment?.gstPercent ?? 5;
  const advancePercent = activeCfg.taxAndPayment?.advancePercent ?? ADVANCE_PERCENT;
  const estimatedGst = Math.round(totalFare * (gstPercent / 100));

  // 30% Advance Token & 70% Driver Balance
  const tokenAmount = calculateAdvanceToken(totalFare, advancePercent);
  const balanceAmount = Math.max(0, totalFare - tokenAmount);

  const workingExplanation = `Round-trip includes 250 KM/day allowance: MAX(${actualTotalDistanceKm} actual KM, ${totalMinimumKm} minimum KM for ${tripDays} days) = ${billableKm} billable KM × ₹${vehicleRate}/km + Driver Allowance ₹${totalDriverAllowance}`;

  return {
    tripDays,
    totalNights,
    pickupDate: timeline.pickupDate,
    pickupTime: timeline.pickupTime,
    returnDate: timeline.returnDate,
    returnTime: timeline.returnTime,
    pickupLocation: pickupLoc,
    destinationLocation: destLoc,
    finalDropLocation: finalDropLoc,
    outboundDistanceKm: outboundDist,
    returnDistanceKm: returnDist,
    actualTotalDistanceKm,
    dailyKmAllowance,
    totalMinimumKm,
    billableKm,
    vehicleRate,
    ratePerKm: vehicleRate,
    distanceFare: adjustedDistanceFare,
    driverAllowancePerDay,
    totalDriverAllowance,
    nightCharges,
    isNightPickup,
    additionalCharges: nightCharges,
    estimatedGst,
    baseFare: adjustedBaseFare,
    preSurgeBaseFare: distanceFare,
    surgePercent: demandSurge.adjustmentPercent,
    surgeAmount,
    surgeLabel: demandSurge.matchedFestivalName ? `${demandSurge.tierLabel} (${demandSurge.matchedFestivalName})` : demandSurge.tierLabel,
    totalFare,
    tokenAmount,
    balanceAmount,
    estimatedFinalArrival: {
      arrivalDate: timeline.finalArrivalDate,
      arrivalTime: timeline.finalArrivalTime,
      readableDateTime: timeline.readableFinalArrival,
    },
    calculationStatus: 'success',
    workingExplanation,

    // Backward-compatibility aliases
    actualDistanceKm: outboundDist,
    totalRoundTripKm: actualTotalDistanceKm,
    numberOfDays: tripDays,
    guaranteedMinKm: totalMinimumKm,
  };
}

// -----------------------------------------------------------------------------
// 6. LOCAL HOURLY RENTAL CALCULATION
// -----------------------------------------------------------------------------

export type HourlyRentalPackageId = '4h40km' | '6h60km' | '8h80km' | '10h100km' | '12h120km';

export const HOURLY_RENTAL_PACKAGES = [
  { id: '4h40km' as const, name: '4 Hours / 40 KM', hours: 4, km: 40, hasApprovedRate: true },
  { id: '6h60km' as const, name: '6 Hours / 60 KM', hours: 6, km: 60, hasApprovedRate: true },
  { id: '8h80km' as const, name: '8 Hours / 80 KM', hours: 8, km: 80, hasApprovedRate: true },
  { id: '10h100km' as const, name: '10 Hours / 100 KM', hours: 10, km: 100, hasApprovedRate: true },
  { id: '12h120km' as const, name: '12 Hours / 120 KM', hours: 12, km: 120, hasApprovedRate: true },
] as const;

export interface LocalRentalQuote {
  category: string;
  packageId: HourlyRentalPackageId;
  packageName: string;
  hours: number;
  km: number;
  basePrice: number;
  extraKmRate: number;
  extraHourRate: number;
  tokenAmount: number;
  balanceAmount: number;
  isFixed: boolean;
  requiresConfirmation?: boolean;
  confirmationMessage?: string;
}

export function calculateLocalRentalFare(
  packageId: HourlyRentalPackageId = '8h80km',
  vehicleCategory: string = 'sedan',
  options?: { pickup?: string; travelDate?: string }
): LocalRentalQuote {
  const normCategory = vehicleCategory.toLowerCase();
  const aliasMap: Record<string, string> = {
    ertiga: 'suv-muv',
    suv: 'suv-muv',
    crysta: 'executive-suv',
    innova_crysta: 'executive-suv',
    'innova-crysta': 'executive-suv',
  };
  const resolvedCategory = aliasMap[normCategory] || normCategory;
  const pkgMeta = HOURLY_RENTAL_PACKAGES.find((p) => p.id === packageId) || HOURLY_RENTAL_PACKAGES[2];

  const catConfig = LOCAL_RENTAL_CONFIG[resolvedCategory] || LOCAL_RENTAL_CONFIG['sedan'];
  const pkg = catConfig[packageId] || catConfig['8h80km'];

  const activeCfg = getActiveCentralConfig();
  const demandSurge = evaluateDemandSurge({
    baseFare: pkg.basePrice,
    pickupLocation: options?.pickup || 'Delhi NCR',
    dropLocation: options?.pickup || 'Delhi NCR',
    pickupDateTime: options?.travelDate || getLocalTodayStr(),
    serviceType: 'local_rental',
    config: activeCfg,
  });
  const surgeAmount = demandSurge.surgeAmount;
  const effectiveBasePrice = pkg.basePrice + surgeAmount;

  const tokenAmount = calculateAdvanceToken(effectiveBasePrice, activeCfg.taxAndPayment?.advancePercent ?? ADVANCE_PERCENT);
  const balanceAmount = effectiveBasePrice - tokenAmount;

  return {
    category: normCategory,
    packageId,
    packageName: pkgMeta.name,
    hours: pkg.hours,
    km: pkg.km,
    basePrice: effectiveBasePrice,
    extraKmRate: pkg.extraKmRate,
    extraHourRate: pkg.extraHourRate,
    tokenAmount,
    balanceAmount,
    isFixed: true,
  };
}

// -----------------------------------------------------------------------------
// 7. CLEAN WHATSAPP LINK GENERATOR
// -----------------------------------------------------------------------------

export interface WhatsAppBookingParams {
  serviceType: 'One-way' | 'Round-trip' | 'Local rental' | 'Airport transfer' | string;
  vehicleName: string;
  origin: string;
  destination: string;
  travelDate?: string;
  travelTime?: string;
  returnDate?: string;
  returnTime?: string;
  numberOfDays?: number;
  distanceKm?: number;
  estimatedFare?: number;
  pageUrl?: string;
  customNote?: string;
}

/**
 * Builds one clean, professional WhatsApp link matching exact specification
 */
export function buildWhatsAppBookingLink(params: WhatsAppBookingParams): string {
  const rawPhone = SITE_CONFIG.whatsappRaw || '918595066033';
  const phone = rawPhone.replace(/\D/g, '') || '918595066033';

  const token = params.estimatedFare && params.estimatedFare > 0
    ? calculateAdvanceToken(params.estimatedFare)
    : 0;
  const balance = params.estimatedFare && params.estimatedFare > 0
    ? params.estimatedFare - token
    : 0;

  const rawService = String(params.serviceType || '').toLowerCase();
  const isRoundTrip = rawService.includes('round') || Boolean(params.returnDate);

  const tripLines: string[] = [];
  if (isRoundTrip) {
    tripLines.push('• 🚗 *Service:* Round-trip');
    tripLines.push(`• 📍 *Pickup:* ${params.origin}`);
    tripLines.push(`• 🏁 *Destination:* ${params.destination}`);
    if (params.distanceKm && params.distanceKm > 0) {
      tripLines.push(`• 🛣️ *Total Distance:* ~${params.distanceKm} km (Round-trip)`);
    }
    const depDate = params.travelDate ? formatDateReadable(params.travelDate) : 'Immediate / Flexible';
    const depTime = params.travelTime ? ` at ${formatTime12Hour(params.travelTime)}` : '';
    tripLines.push(`• 📅 *Departure Date:* ${depDate}${depTime}`);

    if (params.returnDate) {
      const retDate = formatDateReadable(params.returnDate);
      const retTime = params.returnTime ? ` at ${formatTime12Hour(params.returnTime)}` : '';
      const daysText = params.numberOfDays
        ? ` (${params.numberOfDays} ${params.numberOfDays === 1 ? 'Day' : 'Days'})`
        : '';
      tripLines.push(`• 🔄 *Return Date / Duration:* ${retDate}${retTime}${daysText}`);
    } else if (params.numberOfDays) {
      tripLines.push(`• ⏱️ *Trip Duration:* ${params.numberOfDays} ${params.numberOfDays === 1 ? 'Day' : 'Days'}`);
    }
  } else {
    tripLines.push(`• 🚗 *Service:* ${params.serviceType}`);
    tripLines.push(`• 📍 *Pickup:* ${params.origin}`);
    tripLines.push(`• 🏁 *Drop:* ${params.destination}`);
    if (params.distanceKm && params.distanceKm > 0) {
      tripLines.push(`• 🛣️ *Distance:* ~${params.distanceKm} km`);
    }
    const travelDate = params.travelDate ? formatDateReadable(params.travelDate) : 'Immediate / Flexible';
    const travelTime = params.travelTime ? ` at ${formatTime12Hour(params.travelTime)}` : '';
    tripLines.push(`• 📅 *Date:* ${travelDate}${travelTime}`);
  }

  const lines = [
    '🚖 *URGENT TAXIS — CAB BOOKING INQUIRY*',
    '━━━━━━━━━━━━━━━━━━━━',
    '✨ *Fast To Your Destination – Your Quick Ride Solution!*',
    '',
    '📋 *TRIP DETAILS*',
    ...tripLines,
    '',
    '🚘 *VEHICLE SELECTION*',
    `• 🚗 *Vehicle:* *${params.vehicleName}*`,
    '',
    '💰 *FARE & PAYMENT BREAKDOWN*',
    params.estimatedFare && params.estimatedFare > 0
      ? [
          `• 💳 *Estimated Total Fare:* *₹${params.estimatedFare.toLocaleString('en-IN')}*`,
          `• 🟢 *30% Advance Token:* *₹${token.toLocaleString('en-IN')}* (To Confirm)`,
          `• ⚪ *70% Driver Balance:* *₹${balance.toLocaleString('en-IN')}* (At Pickup)`,
        ].join('\n')
      : '• 💳 *Fare:* Instant online estimate requested',
    '',
    params.customNote ? `📝 *Note:* ${params.customNote}\n` : '',
    `🌐 *Website:* ${params.pageUrl || 'https://urgenttaxis.com'}`,
    '📞 *24x7 Helpline:* +91 7310651940 | Masuri, Ghaziabad',
    '💬 *WhatsApp Desk:* +91 8595066033',
    '',
    'Please confirm cab availability & driver assignment! ✨',
  ].filter(Boolean);

  const message = lines.join('\n');
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export interface SeasonalWeekendSurgeResult {
  peakPercent: number;
  weekendFestivalPercent: number;
  totalSurgePercent: number;
  isNcrOrigin: boolean;
  isNcrOutboundWeekend: boolean;
  isReturnSunMon: boolean;
  isFestivalPeak: boolean;
  dayOfWeek: number;
  label: string;
}

const NCR_KEYWORDS = [
  'delhi',
  'new delhi',
  'noida',
  'greater noida',
  'ghaziabad',
  'gurgaon',
  'gurugram',
  'faridabad',
  'igi',
  'jewar',
  'indira gandhi',
  'ncr',
];

export function isNcrLocation(location?: string): boolean {
  const norm = (location || '').toLowerCase().trim();
  if (!norm) return false;
  return NCR_KEYWORDS.some((kw) => norm.includes(kw));
}

// Major festival & long-weekend dates (MM-DD for annual fixed, YYYY-MM-DD for lunar/calendar festivals 2026-2027)
const FESTIVAL_EXACT_DATES = new Set<string>([
  // 2026 major Indian festivals & long weekends
  '2026-03-03', '2026-03-04', // Holi
  '2026-03-20', '2026-03-21', // Eid-ul-Fitr
  '2026-04-03', '2026-04-04', '2026-04-05', // Good Friday weekend
  '2026-05-27', '2026-05-28', // Bakrid
  '2026-08-28', '2026-08-29', '2026-08-30', // Raksha Bandhan weekend
  '2026-09-04', '2026-09-05', '2026-09-06', // Janmashtami weekend
  '2026-10-19', '2026-10-20', '2026-10-21', // Dussehra
  '2026-11-06', '2026-11-07', '2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11', // Diwali - Bhai Dooj
  '2026-11-24', // Guru Nanak Jayanti
  // 2027 major Indian festivals & long weekends
  '2027-03-20', '2027-03-21', '2027-03-22', // Holi
  '2027-03-26', '2027-03-27', '2027-03-28', // Good Friday weekend
  '2027-08-15', '2027-08-16', '2027-08-17', // Independence Day / Rakhi
  '2027-10-09', '2027-10-10', '2027-10-11', // Dussehra
  '2027-10-28', '2027-10-29', '2027-10-30', '2027-10-31', // Diwali
]);

export function isFestivalPeakDate(year: number, month: number, day: number): boolean {
  // Christmas & New Year Peak Window (Dec 20 - Jan 5 every year)
  if ((month === 12 && day >= 20) || (month === 1 && day <= 5)) {
    return true;
  }
  // Republic Day weekend (Jan 24 - Jan 27)
  if (month === 1 && day >= 24 && day <= 27) {
    return true;
  }
  // Independence Day weekend (Aug 13 - Aug 17)
  if (month === 8 && day >= 13 && day <= 17) {
    return true;
  }
  // Gandhi Jayanti weekend (Oct 1 - Oct 4)
  if (month === 10 && day >= 1 && day <= 4) {
    return true;
  }
  const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return FESTIVAL_EXACT_DATES.has(key);
}

/**
 * Calculates Peak Season (+5%) + NCR Outbound Weekend (Thu/Fri/Sat +12%)
 * + Return Sun/Mon (+12%) + Christmas/New Year/Festival Weekend (+15%).
 */
export function calculateSeasonalWeekendSurge(params: {
  pickup?: string;
  drop?: string;
  travelDate?: string;
  serviceType?: string;
}): SeasonalWeekendSurgeResult {
  const dateStr = (params.travelDate || getLocalTodayStr()).trim();
  const match = dateStr.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  let year: number;
  let month: number;
  let day: number;
  if (match) {
    year = Number(match[1]);
    month = Number(match[2]);
    day = Number(match[3]);
  } else {
    const fallback = getLocalTodayStr().split('-').map(Number);
    year = fallback[0];
    month = fallback[1];
    day = fallback[2];
  }

  const dayOfWeek = new Date(year, month - 1, day).getDay(); // 0=Sun..6=Sat
  const isNcrOrigin = isNcrLocation(params.pickup);
  const isNcrOutboundWeekend = isNcrOrigin && (dayOfWeek === 4 || dayOfWeek === 5 || dayOfWeek === 6);
  const isReturnSunMon = !isNcrOrigin && (dayOfWeek === 0 || dayOfWeek === 1);
  const isFestivalPeak = isFestivalPeakDate(year, month, day);

  const demand = evaluateDemandSurge({
    baseFare: 1000,
    pickupLocation: params.pickup || '',
    dropLocation: params.drop || '',
    pickupDateTime: dateStr,
    config: getActiveCentralConfig(),
  });
  const peakPercent = 0;
  const weekendFestivalPercent = demand.adjustmentPercent;
  const totalSurgePercent = demand.adjustmentPercent;
  const label = demand.tierLabel;

  return {
    peakPercent,
    weekendFestivalPercent,
    totalSurgePercent,
    isNcrOrigin,
    isNcrOutboundWeekend,
    isReturnSunMon,
    isFestivalPeak,
    dayOfWeek,
    label,
  };
}

export interface OneWayFareBreakdown {
  baseFare: number;
  preSurgeBaseFare?: number;
  surgePercent?: number;
  surgeAmount?: number;
  surgeLabel?: string;
  tollAmount: number;
  stateTaxAmount: number;
  nightCharge: number;
  gstAmount: number;
  totalFare: number;
}

/**
 * Single Source of Truth for One-Way All-Inclusive Fare & Breakdown.
 * Used identically by /cabs (after search) and /checkout (details page).
 */
export function calculateOneWayAllInclusiveFare(params: {
  categoryId: string;
  distanceKm: number;
  pickup: string;
  drop: string;
  pickupTime?: string;
  travelDate?: string;
  masterSedanFare?: number;
  masterErtigaFare?: number;
  masterCrystaFare?: number;
}): OneWayFareBreakdown {
  const key = (params.categoryId || 'sedan').toLowerCase().trim();
  const dist = Math.max(0, Number(params.distanceKm) || 0);
  const masterSedan = Number(params.masterSedanFare) || 0;
  const masterErtiga = Number(params.masterErtigaFare) || 0;
  const masterCrysta = Number(params.masterCrystaFare) || 0;

  let rawBaseFare = 0;
  if (masterSedan > 0) {
    if (key.includes('hatch')) {
      rawBaseFare = Math.round(masterSedan * 0.88);
    } else if (key.includes('ertiga') || key.includes('suv-muv') || key.includes('suv_mpv')) {
      rawBaseFare = masterErtiga || Math.round(masterSedan * 1.35);
    } else if (key.includes('crysta') || key.includes('exec')) {
      rawBaseFare = masterCrysta || Math.round(masterSedan * 2.05);
    } else if (key.includes('innova')) {
      rawBaseFare = Math.round(masterSedan * 1.6);
    } else if (key.includes('tempo')) {
      rawBaseFare = Math.round(masterSedan * 2.5);
    } else if (key.includes('urbania')) {
      rawBaseFare = Math.round(masterSedan * 3.3);
    } else if (key.includes('bus')) {
      rawBaseFare = Math.round(masterSedan * 4.8);
    } else {
      rawBaseFare = masterSedan;
    }
  } else {
    const cfg = getActiveCentralConfig();
    if (key.includes('hatch')) {
      rawBaseFare = Math.max(1500, Math.round(dist * getVehicleRateFromCentralConfig('hatchback', cfg)));
    } else if (key.includes('ertiga') || key.includes('suv-muv') || key.includes('suv_mpv')) {
      rawBaseFare = Math.max(2400, Math.round(dist * getVehicleRateFromCentralConfig('ertiga', cfg)));
    } else if (key.includes('crysta') || key.includes('exec')) {
      rawBaseFare = Math.max(3600, Math.round(dist * getVehicleRateFromCentralConfig('innova_crysta', cfg)));
    } else if (key.includes('innova')) {
      rawBaseFare = Math.max(3000, Math.round(dist * getVehicleRateFromCentralConfig('innova', cfg)));
    } else if (key.includes('tempo')) {
      rawBaseFare = Math.max(5000, Math.round(dist * 26));
    } else if (key.includes('urbania')) {
      rawBaseFare = Math.max(7000, Math.round(dist * 32));
    } else if (key.includes('bus')) {
      rawBaseFare = Math.max(11000, Math.round(dist * 48));
    } else {
      rawBaseFare = Math.max(1800, Math.round(dist * getVehicleRateFromCentralConfig('sedan', cfg)));
    }
  }

  // Apply Authoritative Central Fare Engine Demand Surge (non-stacking, IST date)
  const activeCfg = getActiveCentralConfig();
  const demandSurge = evaluateDemandSurge({
    baseFare: rawBaseFare,
    pickupLocation: params.pickup,
    dropLocation: params.drop,
    pickupDateTime: params.travelDate,
    config: activeCfg,
  });
  const surgeAmount = demandSurge.surgeAmount;
  const baseFare = rawBaseFare + surgeAmount;

  const tollInfo = calculateRouteTolls(params.pickup, params.drop, key, false, dist);
  const tollAmount = tollInfo.totalToll;
  const stateTaxAmount = tollInfo.totalStateTax;

  let nightCharge = 0;
  if (params.pickupTime) {
    const hour = Number(String(params.pickupTime).split(':')[0]);
    if (!Number.isNaN(hour) && (hour >= 22 || hour < 6)) {
      if (key.includes('tempo') || key.includes('urbania') || key.includes('bus')) {
        nightCharge = 400;
      } else if (key.includes('suv') || key.includes('innova') || key.includes('crysta') || key.includes('ertiga')) {
        nightCharge = 300;
      } else {
        nightCharge = 250;
      }
    }
  }

  const gstPercent = activeCfg.taxAndPayment?.gstPercent ?? 5;
  const gstAmount = Math.round(baseFare * (gstPercent / 100));
  const totalFare = baseFare + tollAmount + stateTaxAmount + nightCharge + gstAmount;

  return {
    baseFare,
    preSurgeBaseFare: rawBaseFare,
    surgePercent: demandSurge.adjustmentPercent,
    surgeAmount,
    surgeLabel: demandSurge.matchedFestivalName ? `${demandSurge.tierLabel} (${demandSurge.matchedFestivalName})` : demandSurge.tierLabel,
    tollAmount,
    stateTaxAmount,
    nightCharge,
    gstAmount,
    totalFare,
  };
}

/** Minimum one-way fare used by both the customer quote and server fallback. */
export function getOneWayMinimumFare(categoryId: string, pickup: string, drop: string): number {
  const key = (categoryId || 'sedan').toLowerCase().trim();
  const isNcrTransit = isDelhiNcrTransit(pickup || '', drop || '');
  if (key.includes('hatch')) return isNcrTransit ? 599 : 1500;
  if (key.includes('ertiga') || key.includes('suv-muv') || key.includes('suv_mpv') || key === 'suv') return isNcrTransit ? 999 : 2400;
  if (key.includes('crysta') || key.includes('exec')) return isNcrTransit ? 1699 : 3600;
  if (key.includes('innova')) return isNcrTransit ? 1499 : 2800;
  if (key.includes('tempo')) return 5000;
  if (key.includes('urbania')) return 7000;
  if (key.includes('bus')) return 11000;
  return isNcrTransit ? 699 : 1800;
}

/**
 * Compatibility wrapper used by route/[slug] pages.
 */
export function calculateOneWayFareBreakdown(params: {
  origin: string;
  destination: string;
  distanceKm: number;
  vehicleCategory: string;
  masterFares?: { sedan?: number; ertiga?: number; crysta?: number };
}): OneWayFareBreakdown {
  return calculateOneWayAllInclusiveFare({
    categoryId: params.vehicleCategory,
    distanceKm: params.distanceKm,
    pickup: params.origin,
    drop: params.destination,
    masterSedanFare: params.masterFares?.sedan,
    masterErtigaFare: params.masterFares?.ertiga,
    masterCrystaFare: params.masterFares?.crysta,
  });
}

// -----------------------------------------------------------------------------
// 8. RE-EXPORT CHARGEABLE VEHICLE ADD-ONS (PHASE 3)
// -----------------------------------------------------------------------------
export * from './pricing/add-ons';
export * from './pricing/routes';

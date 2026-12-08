/**
 * URGENT TAXIS — CENTRALIZED DEMAND-BASED SURGE & FARE BREAKDOWN ENGINE
 * Single Source of Truth shared by Website, Fare Simulator, Booking API, and Invoices.
 *
 * Approved Total Adjustment Tiers (never stacked/multiplied sequentially):
 *   STANDARD ROUTES:
 *     - Normal day:         +15%
 *     - Normal weekend:     +37%
 *     - Festival:           +40%
 *     - Festival + Weekend: +50%
 *   LOW-DEMAND ROUTES (both outbound and return directions):
 *     - Normal day:         +60%
 *     - Normal weekend:     +80%
 *     - Festival:           +85%
 *     - Festival + Weekend: +95%
 */

export type DemandClassification = 'STANDARD' | 'LOW_DEMAND' | 'REMOTE';

export type JourneyDirection =
  | 'NCR_OUTBOUND'
  | 'NCR_RETURN'
  | 'INTRACITY_NCR'
  | 'NON_NCR_POINT_TO_POINT';

export type PricingTierKey =
  | 'STANDARD_NORMAL'
  | 'STANDARD_WEEKEND'
  | 'STANDARD_FESTIVAL'
  | 'STANDARD_FESTIVAL_WEEKEND'
  | 'LOW_DEMAND_NORMAL'
  | 'LOW_DEMAND_WEEKEND'
  | 'LOW_DEMAND_FESTIVAL'
  | 'LOW_DEMAND_FESTIVAL_WEEKEND';

export interface LowDemandDestinationEntry {
  id: string;
  canonicalName: string;
  state: string;
  aliases: string[];
  classification: DemandClassification;
  normalPercent: number;
  weekendPercent: number;
  festivalPercent: number;
  festivalWeekendPercent: number;
  outboundApplicable: boolean;
  returnApplicable: boolean;
  active: boolean;
  notes?: string;
}

export interface FestivalCalendarEntry {
  id: string;
  name: string;
  category: string;
  startDate: string; // YYYY-MM-DD (Asia/Kolkata)
  endDate: string; // YYYY-MM-DD (Asia/Kolkata)
  standardPercent: number;
  standardWeekendPercent: number;
  lowDemandPercent: number;
  lowDemandWeekendPercent: number;
  applicableCities: string[]; // empty = all routes
  priority: number;
  active: boolean;
  recurringDec20Jan5?: boolean;
  notes?: string;
}

export interface DayWiseRuleEntry {
  dayIndex: number; // 0=Sun..6=Sat
  dayName: string;
  ncrOutboundWeekendEligible: boolean;
  ncrReturnWeekendEligible: boolean;
  standardNormalPercent: number;
  standardWeekendPercent: number;
  lowDemandNormalPercent: number;
  lowDemandWeekendPercent: number;
  active: boolean;
}

export interface VehicleRateMasterEntry {
  categoryKey: string;
  label: string;
  modelExamples: string;
  perKmRate: number;
  minFare: number;
  minBillingKm: number;
  extraKmRate: number;
  roundTripMinKmPerDay: number;
  active: boolean;
  effectiveFrom: string;
  notes?: string;
}

export interface TaxAndPaymentConfig {
  gstPercent: number; // default 5
  advancePercent: number; // default 30
  balancePercent: number; // default 70
  maxDiscountPercent: number;
  repositioningPremiumMax: number;
}

export interface CentralFareConfig {
  version: string;
  status: 'draft' | 'approved' | 'scheduled' | 'active';
  updatedAt: string;
  updatedBy: string;
  standardApproved: boolean;
  standardMatrix: {
    normal: number;
    weekend: number;
    festival: number;
    festivalWeekend: number;
  };
  lowDemandMatrix: {
    normal: number;
    weekend: number;
    festival: number;
    festivalWeekend: number;
  };
  taxAndPayment: TaxAndPaymentConfig;
  vehicleRates: VehicleRateMasterEntry[];
  lowDemandDestinations: LowDemandDestinationEntry[];
  festivals: FestivalCalendarEntry[];
  dayRules: DayWiseRuleEntry[];
}

export interface DemandSurgeInput {
  baseFare: number;
  pickupLocation: string;
  dropLocation: string;
  pickupDateTime?: string | Date;
  serviceType?: 'one_way' | 'round_trip' | 'local_rental' | 'airport_transfer' | 'railway_transfer' | 'tempo_traveller';
  repositioningPremium?: number;
  config?: CentralFareConfig;
}

export interface DemandSurgeResult {
  originalBaseFare: number;
  demandCategory: DemandClassification;
  matchedDestination: string | null;
  journeyDirection: JourneyDirection;
  travelDateIST: string;
  weekdayName: string;
  isWeekendEligible: boolean;
  isFestivalEligible: boolean;
  matchedFestivalName: string | null;
  selectedTier: PricingTierKey;
  tierLabel: string;
  adjustmentPercent: number;
  surgeAmount: number;
  repositioningPremium: number;
  regularFare: number;
  configVersion: string;
}

export interface TaxAndPaymentBreakdownInput {
  regularFare: number;
  discountAmount?: number;
  gstPercent?: number;
  advancePercent?: number;
}

export interface TaxAndPaymentBreakdown {
  regularFare: number;
  specialDiscount: number;
  discountedBaseFare: number;
  gstPercent: number;
  gstAmount: number;
  finalPayable: number;
  advancePercent: number;
  advancePayable: number;
  balancePercent: number;
  balancePayable: number;
}

const NCR_TOKENS = [
  'delhi',
  'new delhi',
  'noida',
  'greater noida',
  'ghaziabad',
  'indirapuram',
  'vaishali',
  'vasundhara',
  'gurgaon',
  'gurugram',
  'faridabad',
  'igi airport',
  'indira gandhi international airport',
  'delhi airport',
  'jewar',
  'hindon',
  'ncr',
];

export const DEFAULT_LOW_DEMAND_DESTINATIONS: LowDemandDestinationEntry[] = [
  { id: 'ld-chakrata', canonicalName: 'Chakrata', state: 'Uttarakhand', aliases: ['chakrata', 'chakrata hill station'], classification: 'LOW_DEMAND', normalPercent: 60, weekendPercent: 80, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
  { id: 'ld-munsiyari', canonicalName: 'Munsiyari', state: 'Uttarakhand', aliases: ['munsiyari', 'munsyari'], classification: 'LOW_DEMAND', normalPercent: 60, weekendPercent: 80, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
  { id: 'ld-binsar', canonicalName: 'Binsar', state: 'Uttarakhand', aliases: ['binsar', 'binsar wildlife sanctuary'], classification: 'LOW_DEMAND', normalPercent: 60, weekendPercent: 80, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
  { id: 'ld-chaukori', canonicalName: 'Chaukori', state: 'Uttarakhand', aliases: ['chaukori'], classification: 'LOW_DEMAND', normalPercent: 60, weekendPercent: 80, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
  { id: 'ld-mukteshwar', canonicalName: 'Mukteshwar', state: 'Uttarakhand', aliases: ['mukteshwar'], classification: 'LOW_DEMAND', normalPercent: 60, weekendPercent: 80, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
  { id: 'ld-auli', canonicalName: 'Auli', state: 'Uttarakhand', aliases: ['auli', 'joshimath auli'], classification: 'LOW_DEMAND', normalPercent: 60, weekendPercent: 80, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
  { id: 'ld-lansdowne', canonicalName: 'Lansdowne', state: 'Uttarakhand', aliases: ['lansdowne'], classification: 'LOW_DEMAND', normalPercent: 60, weekendPercent: 80, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
  { id: 'ld-kanatal', canonicalName: 'Kanatal', state: 'Uttarakhand', aliases: ['kanatal'], classification: 'LOW_DEMAND', normalPercent: 60, weekendPercent: 80, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
  { id: 'ld-chopta', canonicalName: 'Chopta', state: 'Uttarakhand', aliases: ['chopta', 'tungnath chopta'], classification: 'LOW_DEMAND', normalPercent: 60, weekendPercent: 80, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
  { id: 'ld-sankri', canonicalName: 'Sankri', state: 'Uttarakhand', aliases: ['sankri', 'sankri base camp'], classification: 'LOW_DEMAND', normalPercent: 60, weekendPercent: 80, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
];

export const DEFAULT_FESTIVALS: FestivalCalendarEntry[] = [
  {
    id: 'fest-xmas-ny',
    name: 'Christmas & New Year Peak Season',
    category: 'Christmas / New Year',
    startDate: '2026-12-20',
    endDate: '2027-01-05',
    standardPercent: 40,
    standardWeekendPercent: 50,
    lowDemandPercent: 85,
    lowDemandWeekendPercent: 95,
    applicableCities: [],
    priority: 100,
    active: true,
    recurringDec20Jan5: true,
    notes: 'Recurring Dec 20 through Jan 5 inclusive.',
  },
  {
    id: 'fest-republic-day',
    name: 'Republic Day',
    category: 'Republic Day',
    startDate: '2026-01-26',
    endDate: '2026-01-26',
    standardPercent: 40,
    standardWeekendPercent: 50,
    lowDemandPercent: 85,
    lowDemandWeekendPercent: 95,
    applicableCities: [],
    priority: 50,
    active: true,
  },
  {
    id: 'fest-independence-day',
    name: 'Independence Day',
    category: 'Independence Day',
    startDate: '2026-08-15',
    endDate: '2026-08-15',
    standardPercent: 40,
    standardWeekendPercent: 50,
    lowDemandPercent: 85,
    lowDemandWeekendPercent: 95,
    applicableCities: [],
    priority: 50,
    active: true,
  },
  {
    id: 'fest-gandhi-jayanti',
    name: 'Gandhi Jayanti',
    category: 'Gandhi Jayanti',
    startDate: '2026-10-02',
    endDate: '2026-10-02',
    standardPercent: 40,
    standardWeekendPercent: 50,
    lowDemandPercent: 85,
    lowDemandWeekendPercent: 95,
    applicableCities: [],
    priority: 50,
    active: true,
  },
];

export const DEFAULT_DAY_RULES: DayWiseRuleEntry[] = [
  { dayIndex: 0, dayName: 'Sunday', ncrOutboundWeekendEligible: false, ncrReturnWeekendEligible: true, standardNormalPercent: 15, standardWeekendPercent: 37, lowDemandNormalPercent: 60, lowDemandWeekendPercent: 80, active: true },
  { dayIndex: 1, dayName: 'Monday', ncrOutboundWeekendEligible: false, ncrReturnWeekendEligible: true, standardNormalPercent: 15, standardWeekendPercent: 37, lowDemandNormalPercent: 60, lowDemandWeekendPercent: 80, active: true },
  { dayIndex: 2, dayName: 'Tuesday', ncrOutboundWeekendEligible: false, ncrReturnWeekendEligible: false, standardNormalPercent: 15, standardWeekendPercent: 37, lowDemandNormalPercent: 60, lowDemandWeekendPercent: 80, active: true },
  { dayIndex: 3, dayName: 'Wednesday', ncrOutboundWeekendEligible: false, ncrReturnWeekendEligible: false, standardNormalPercent: 15, standardWeekendPercent: 37, lowDemandNormalPercent: 60, lowDemandWeekendPercent: 80, active: true },
  { dayIndex: 4, dayName: 'Thursday', ncrOutboundWeekendEligible: true, ncrReturnWeekendEligible: false, standardNormalPercent: 15, standardWeekendPercent: 37, lowDemandNormalPercent: 60, lowDemandWeekendPercent: 80, active: true },
  { dayIndex: 5, dayName: 'Friday', ncrOutboundWeekendEligible: true, ncrReturnWeekendEligible: false, standardNormalPercent: 15, standardWeekendPercent: 37, lowDemandNormalPercent: 60, lowDemandWeekendPercent: 80, active: true },
  { dayIndex: 6, dayName: 'Saturday', ncrOutboundWeekendEligible: true, ncrReturnWeekendEligible: false, standardNormalPercent: 15, standardWeekendPercent: 37, lowDemandNormalPercent: 60, lowDemandWeekendPercent: 80, active: true },
];

export const DEFAULT_VEHICLE_RATES: VehicleRateMasterEntry[] = [
  { categoryKey: 'hatchback', label: 'Hatchback', modelExamples: 'WagonR, Swift, Celerio', perKmRate: 12, minFare: 1800, minBillingKm: 150, extraKmRate: 12, roundTripMinKmPerDay: 250, active: true, effectiveFrom: '2026-01-01' },
  { categoryKey: 'sedan', label: 'Sedan', modelExamples: 'Dzire, Etios, Aura', perKmRate: 14, minFare: 2100, minBillingKm: 150, extraKmRate: 14, roundTripMinKmPerDay: 250, active: true, effectiveFrom: '2026-01-01' },
  { categoryKey: 'ertiga', label: 'Ertiga / SUV-MUV', modelExamples: 'Maruti Ertiga, XL6', perKmRate: 16, minFare: 2600, minBillingKm: 150, extraKmRate: 16, roundTripMinKmPerDay: 250, active: true, effectiveFrom: '2026-01-01' },
  { categoryKey: 'innova_crysta', label: 'Innova Crysta', modelExamples: 'Toyota Innova Crysta', perKmRate: 24, minFare: 3600, minBillingKm: 150, extraKmRate: 24, roundTripMinKmPerDay: 250, active: true, effectiveFrom: '2026-01-01' },
];

export const DEFAULT_CENTRAL_FARE_CONFIG: CentralFareConfig = {
  version: '2026.12.1',
  status: 'approved',
  updatedAt: '2026-12-08T00:00:00.000Z',
  updatedBy: 'System Baseline',
  standardApproved: false,
  standardMatrix: { normal: 15, weekend: 37, festival: 40, festivalWeekend: 50 },
  lowDemandMatrix: { normal: 60, weekend: 80, festival: 85, festivalWeekend: 95 },
  taxAndPayment: {
    gstPercent: 5,
    advancePercent: 30,
    balancePercent: 70,
    maxDiscountPercent: 50,
    repositioningPremiumMax: 2500,
  },
  vehicleRates: DEFAULT_VEHICLE_RATES,
  lowDemandDestinations: DEFAULT_LOW_DEMAND_DESTINATIONS,
  festivals: DEFAULT_FESTIVALS,
  dayRules: DEFAULT_DAY_RULES,
};

function normalizePlace(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isNcrLocation(location: string): boolean {
  const norm = normalizePlace(location);
  if (!norm) return false;
  return NCR_TOKENS.some((token) => norm.includes(token));
}

export function toAsiaKolkataDateParts(input?: string | Date): {
  dateStr: string;
  month: number;
  day: number;
  dayIndex: number;
  dayName: string;
} {
  const dt = input ? new Date(input) : new Date();
  const safe = Number.isNaN(dt.getTime()) ? new Date() : dt;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'long',
  }).formatToParts(safe);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
  const year = get('year');
  const monthStr = get('month');
  const dayStr = get('day');
  const dayName = get('weekday');
  const dayMap: Record<string, number> = {
    Sunday: 0,
    Monday: 1,
    Tuesday: 2,
    Wednesday: 3,
    Thursday: 4,
    Friday: 5,
    Saturday: 6,
  };
  return {
    dateStr: `${year}-${monthStr}-${dayStr}`,
    month: Number(monthStr),
    day: Number(dayStr),
    dayIndex: dayMap[dayName] ?? 0,
    dayName: dayName || 'Sunday',
  };
}

export function isChristmasNewYearSeason(month: number, day: number): boolean {
  return (month === 12 && day >= 20) || (month === 1 && day <= 5);
}

export function determineJourneyDirection(pickup: string, drop: string): JourneyDirection {
  const pickupIsNcr = isNcrLocation(pickup);
  const dropIsNcr = isNcrLocation(drop);
  if (pickupIsNcr && !dropIsNcr) return 'NCR_OUTBOUND';
  if (!pickupIsNcr && dropIsNcr) return 'NCR_RETURN';
  if (pickupIsNcr && dropIsNcr) return 'INTRACITY_NCR';
  return 'NON_NCR_POINT_TO_POINT';
}

export function matchLowDemandDestination(
  pickup: string,
  drop: string,
  direction: JourneyDirection,
  registry: LowDemandDestinationEntry[],
): LowDemandDestinationEntry | null {
  const normPickup = normalizePlace(pickup);
  const normDrop = normalizePlace(drop);
  for (const entry of registry) {
    if (!entry.active || entry.classification === 'STANDARD') continue;
    const matchTarget = (norm: string) =>
      norm &&
      (norm.includes(normalizePlace(entry.canonicalName)) ||
        entry.aliases.some((a) => norm.includes(normalizePlace(a))));
    const dropMatches = matchTarget(normDrop);
    const pickupMatches = matchTarget(normPickup);
    if (dropMatches && entry.outboundApplicable) return entry;
    if (pickupMatches && entry.returnApplicable) return entry;
    if ((dropMatches || pickupMatches) && direction === 'NON_NCR_POINT_TO_POINT') {
      return entry;
    }
  }
  return null;
}

export function matchActiveFestival(
  dateStr: string,
  month: number,
  day: number,
  pickup: string,
  drop: string,
  festivals: FestivalCalendarEntry[],
): FestivalCalendarEntry | null {
  const normRoute = `${normalizePlace(pickup)} ${normalizePlace(drop)}`;
  const activeMatches = festivals
    .filter((f) => {
      if (!f.active) return false;
      const inRange =
        (f.recurringDec20Jan5 && isChristmasNewYearSeason(month, day)) ||
        (dateStr >= f.startDate && dateStr <= f.endDate);
      if (!inRange) return false;
      if (f.applicableCities.length === 0) return true;
      return f.applicableCities.some((c) => normRoute.includes(normalizePlace(c)));
    })
    .sort((a, b) => b.priority - a.priority);
  return activeMatches[0] ?? null;
}

export function evaluateDemandSurge(input: DemandSurgeInput): DemandSurgeResult {
  const cfg = input.config ?? DEFAULT_CENTRAL_FARE_CONFIG;
  const base = Math.max(0, Math.round(input.baseFare));
  const direction = determineJourneyDirection(input.pickupLocation, input.dropLocation);
  const ist = toAsiaKolkataDateParts(input.pickupDateTime);

  const lowDemandEntry = matchLowDemandDestination(
    input.pickupLocation,
    input.dropLocation,
    direction,
    cfg.lowDemandDestinations,
  );
  const demandCategory: DemandClassification = lowDemandEntry
    ? lowDemandEntry.classification
    : 'STANDARD';

  const dayRule = cfg.dayRules.find((r) => r.dayIndex === ist.dayIndex && r.active);
  const isWeekendEligible = Boolean(
    dayRule &&
      ((direction === 'NCR_OUTBOUND' && dayRule.ncrOutboundWeekendEligible) ||
        (direction === 'NCR_RETURN' && dayRule.ncrReturnWeekendEligible)),
  );

  const matchedFestival = matchActiveFestival(
    ist.dateStr,
    ist.month,
    ist.day,
    input.pickupLocation,
    input.dropLocation,
    cfg.festivals,
  );
  const isFestivalEligible = Boolean(matchedFestival);

  let selectedTier: PricingTierKey;
  let tierLabel: string;
  let adjustmentPercent: number;

  if (demandCategory !== 'STANDARD' && lowDemandEntry) {
    if (isFestivalEligible && isWeekendEligible) {
      selectedTier = 'LOW_DEMAND_FESTIVAL_WEEKEND';
      tierLabel = 'Low-Demand Festival + Weekend';
      adjustmentPercent = matchedFestival?.lowDemandWeekendPercent ?? lowDemandEntry.festivalWeekendPercent ?? cfg.lowDemandMatrix.festivalWeekend;
    } else if (isFestivalEligible) {
      selectedTier = 'LOW_DEMAND_FESTIVAL';
      tierLabel = 'Low-Demand Festival';
      adjustmentPercent = matchedFestival?.lowDemandPercent ?? lowDemandEntry.festivalPercent ?? cfg.lowDemandMatrix.festival;
    } else if (isWeekendEligible) {
      selectedTier = 'LOW_DEMAND_WEEKEND';
      tierLabel = 'Low-Demand Weekend';
      adjustmentPercent = dayRule?.lowDemandWeekendPercent ?? lowDemandEntry.weekendPercent ?? cfg.lowDemandMatrix.weekend;
    } else {
      selectedTier = 'LOW_DEMAND_NORMAL';
      tierLabel = 'Low-Demand Normal Day';
      adjustmentPercent = lowDemandEntry.normalPercent ?? cfg.lowDemandMatrix.normal;
    }
  } else {
    if (!cfg.standardApproved) {
      selectedTier = 'STANDARD_NORMAL';
      tierLabel = 'Standard (Pending Owner Approval)';
      adjustmentPercent = 0;
    } else if (isFestivalEligible && isWeekendEligible) {
      selectedTier = 'STANDARD_FESTIVAL_WEEKEND';
      tierLabel = 'Standard Festival + Weekend';
      adjustmentPercent = matchedFestival?.standardWeekendPercent ?? cfg.standardMatrix.festivalWeekend;
    } else if (isFestivalEligible) {
      selectedTier = 'STANDARD_FESTIVAL';
      tierLabel = 'Standard Festival';
      adjustmentPercent = matchedFestival?.standardPercent ?? cfg.standardMatrix.festival;
    } else if (isWeekendEligible) {
      selectedTier = 'STANDARD_WEEKEND';
      tierLabel = 'Standard Weekend';
      adjustmentPercent = dayRule?.standardWeekendPercent ?? cfg.standardMatrix.weekend;
    } else {
      selectedTier = 'STANDARD_NORMAL';
      tierLabel = 'Standard Normal Day';
      adjustmentPercent = dayRule?.standardNormalPercent ?? cfg.standardMatrix.normal;
    }
  }

  const surgeAmount = Math.round((base * adjustmentPercent) / 100);
  const repoCap = cfg.taxAndPayment.repositioningPremiumMax ?? 2500;
  const repositioningPremium = Math.min(
    repoCap,
    Math.max(0, Math.round(input.repositioningPremium ?? 0)),
  );
  const regularFare = base + surgeAmount + repositioningPremium;

  return {
    originalBaseFare: base,
    demandCategory,
    matchedDestination: lowDemandEntry?.canonicalName ?? null,
    journeyDirection: direction,
    travelDateIST: ist.dateStr,
    weekdayName: ist.dayName,
    isWeekendEligible,
    isFestivalEligible,
    matchedFestivalName: matchedFestival?.name ?? null,
    selectedTier,
    tierLabel,
    adjustmentPercent,
    surgeAmount,
    repositioningPremium,
    regularFare,
    configVersion: cfg.version,
  };
}

/**
 * Approved Sequence:
 *   Regular Fare - Special Discount = Discounted Base Fare
 *   GST = round(Discounted Base Fare * gstPercent / 100)
 *   Final Payable = Discounted Base Fare + GST
 *   Advance = round(Final Payable * advancePercent / 100)
 *   Balance = Final Payable - Advance
 */
export function calculateTaxAndPaymentBreakdown(
  input: TaxAndPaymentBreakdownInput,
): TaxAndPaymentBreakdown {
  const regularFare = Math.max(0, Math.round(input.regularFare));
  const specialDiscount = Math.min(regularFare, Math.max(0, Math.round(input.discountAmount ?? 0)));
  const discountedBaseFare = Math.max(0, regularFare - specialDiscount);
  const gstPercent = input.gstPercent ?? 5;
  const gstAmount = Math.round((discountedBaseFare * gstPercent) / 100);
  const finalPayable = discountedBaseFare + gstAmount;
  const advancePercent = input.advancePercent ?? 30;
  const balancePercent = 100 - advancePercent;
  const advancePayable = Math.round((finalPayable * advancePercent) / 100);
  const balancePayable = finalPayable - advancePayable;

  return {
    regularFare,
    specialDiscount,
    discountedBaseFare,
    gstPercent,
    gstAmount,
    finalPayable,
    advancePercent,
    advancePayable,
    balancePercent,
    balancePayable,
  };
}

export interface AuthoritativeFareResult {
  baseVehicleFare: number;
  addOnTotal: number;
  customerPayable: number;
  tokenAmount: number;
  balanceAmount: number;
  configVersion: string;
  demandSurge: DemandSurgeResult;
  taxBreakdown: TaxAndPaymentBreakdown;
}

/**
 * Authoritative central fare computation shared by calculate-fare and book APIs.
 */
export function computeAuthoritativeCentralFare(params: {
  baseVehicleFare: number;
  addOnTotal?: number;
  pickupLocation: string;
  dropLocation: string;
  pickupDateTime?: string | Date;
  discountAmount?: number;
  repositioningPremium?: number;
  config?: CentralFareConfig;
}): AuthoritativeFareResult {
  const cfg = params.config ?? DEFAULT_CENTRAL_FARE_CONFIG;
  const baseVehicleFare = Math.max(0, Math.round(params.baseVehicleFare));
  const addOnTotal = Math.max(0, Math.round(params.addOnTotal ?? 0));

  const demandSurge = evaluateDemandSurge({
    baseFare: baseVehicleFare,
    pickupLocation: params.pickupLocation,
    dropLocation: params.dropLocation,
    pickupDateTime: params.pickupDateTime,
    repositioningPremium: params.repositioningPremium,
    config: cfg,
  });

  const taxBreakdown = calculateTaxAndPaymentBreakdown({
    regularFare: demandSurge.regularFare + addOnTotal,
    discountAmount: params.discountAmount,
    gstPercent: cfg.taxAndPayment.gstPercent,
    advancePercent: cfg.taxAndPayment.advancePercent,
  });

  return {
    baseVehicleFare,
    addOnTotal,
    customerPayable: taxBreakdown.finalPayable,
    tokenAmount: taxBreakdown.advancePayable,
    balanceAmount: taxBreakdown.balancePayable,
    configVersion: cfg.version,
    demandSurge,
    taxBreakdown,
  };
}

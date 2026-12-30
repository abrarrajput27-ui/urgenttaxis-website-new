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
 *     - Normal day:         +30%
 *     - Normal weekend:     +40%
 *     - Festival:           +85%
 *     - Festival + Weekend: +95%
 */

export type DemandClassification = 'STANDARD' | 'LOW_DEMAND' | 'REMOTE';
export type PlaceType = 'HILL_STATION' | 'CITY';
export type ClassificationPrecedence =
  | 'EXPLICIT_ROUTE_OVERRIDE'
  | 'HILL_TO_HILL_POLICY'
  | 'LOW_DEMAND_REGISTRY'
  | 'STANDARD_DEFAULT';

export interface HillStationEntry {
  id: string;
  canonicalName: string;
  state: string;
  aliases: string[];
  active: boolean;
}

export interface RouteClassificationResult {
  originCanonical: string;
  destinationCanonical: string;
  originType: PlaceType;
  destinationType: PlaceType;
  routeCategory: DemandClassification;
  routeDirection: JourneyDirection;
  selectedMatrix: 'STANDARD' | 'LOW_DEMAND';
  classificationReason: string;
  ruleOrRegistryId: string | null;
  precedenceMatched: ClassificationPrecedence;
}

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
  unit?: 'per_km' | 'fixed_package' | 'per_day';
  perKmRate: number;
  minFare: number;
  minBillingKm: number;
  extraKmRate: number;
  roundTripMinKmPerDay: number;
  active: boolean;
  effectiveFrom: string;
  effectiveTo?: string;
  notes?: string;
}

export interface RoutePricingOverrideEntry {
  id: string;
  pickupPattern: string;
  dropPattern: string;
  direction: 'outbound' | 'return' | 'both';
  serviceType: ServiceCategoryKey | 'all';
  categoryKey: string; // 'all' or specific vehicle key
  overrideMode: 'fixed_fare' | 'per_km' | 'discount_percent';
  value: number;
  effectiveFrom?: string;
  effectiveTo?: string;
  active: boolean;
  notes?: string;
}

export interface TaxAndPaymentConfig {
  gstPercent: number; // default 5
  advancePercent: number; // default 30
  balancePercent: number; // default 70
  maxDiscountPercent: number;
  repositioningPremiumMax: number;
}

export type ServiceCategoryKey =
  | 'one_way'
  | 'round_trip'
  | 'airport_transfer'
  | 'railway_transfer'
  | 'local_rental';

export interface ServiceIncludedOptions {
  fuel: boolean;
  driverAllowance: boolean;
  tolls: boolean;
  stateTax: boolean;
  nightCharge: boolean;
  gst: boolean;
}

export interface ServiceCategorySetting {
  active: boolean;
  includedOptions: ServiceIncludedOptions;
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
  localRentalSurge?: {
    enabled: boolean;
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
  serviceCategorySettings?: Record<ServiceCategoryKey, ServiceCategorySetting>;
  routeOverrides?: RoutePricingOverrideEntry[];
  hillToHillEnabled?: boolean;
  hillStationRegistry?: HillStationEntry[];
}

export interface DemandSurgeInput {
  baseFare: number;
  pickupLocation: string;
  dropLocation: string;
  pickupDateTime?: string | Date;
  serviceType?: 'one_way' | 'round_trip' | 'local_rental' | 'airport_transfer' | 'railway_transfer' | 'tempo_traveller';
  repositioningPremium?: number;
  config?: CentralFareConfig;
  explicitOverrideId?: string | null;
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
  precedenceReason?: string;
  originCanonical?: string;
  destinationCanonical?: string;
  originType?: PlaceType;
  destinationType?: PlaceType;
  selectedMatrix?: 'STANDARD' | 'LOW_DEMAND';
  classificationReason?: string;
  ruleOrRegistryId?: string | null;
  precedenceMatched?: ClassificationPrecedence;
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
  'noida extension',
  'ghaziabad',
  'indirapuram',
  'vaishali',
  'vasundhara',
  'sahibabad',
  'kaushambi',
  'crossing republik',
  'raj nagar',
  'masuri',
  'dasna',
  'modinagar',
  'muradnagar',
  'loni',
  'hapur',
  'pilkhuwa',
  'dadri',
  'sikandrabad',
  'gurgaon',
  'gurugram',
  'manesar',
  'sohna',
  'faridabad',
  'ballabhgarh',
  'bahadurgarh',
  'sonipat',
  'kundli',
  'igi airport',
  'indira gandhi international airport',
  'delhi airport',
  'jewar',
  'noida airport',
  'hindon',
  'ncr',
];

export const DEFAULT_HILL_STATIONS: HillStationEntry[] = [
  { id: 'hs-nainital', canonicalName: 'Nainital', state: 'Uttarakhand', aliases: ['nainital', 'tallital', 'mallital', 'naini lake'], active: true },
  { id: 'hs-bhimtal', canonicalName: 'Bhimtal', state: 'Uttarakhand', aliases: ['bhimtal'], active: true },
  { id: 'hs-sattal', canonicalName: 'Sattal', state: 'Uttarakhand', aliases: ['sattal'], active: true },
  { id: 'hs-naukuchiatal', canonicalName: 'Naukuchiatal', state: 'Uttarakhand', aliases: ['naukuchiatal'], active: true },
  { id: 'hs-kainchi-dham', canonicalName: 'Kainchi Dham', state: 'Uttarakhand', aliases: ['kainchi dham', 'kainchi'], active: true },
  { id: 'hs-ranikhet', canonicalName: 'Ranikhet', state: 'Uttarakhand', aliases: ['ranikhet'], active: true },
  { id: 'hs-almora', canonicalName: 'Almora', state: 'Uttarakhand', aliases: ['almora'], active: true },
  { id: 'hs-mukteshwar', canonicalName: 'Mukteshwar', state: 'Uttarakhand', aliases: ['mukteshwar'], active: true },
  { id: 'hs-binsar', canonicalName: 'Binsar', state: 'Uttarakhand', aliases: ['binsar', 'binsar wildlife sanctuary'], active: true },
  { id: 'hs-kausani', canonicalName: 'Kausani', state: 'Uttarakhand', aliases: ['kausani'], active: true },
  { id: 'hs-chaukori', canonicalName: 'Chaukori', state: 'Uttarakhand', aliases: ['chaukori'], active: true },
  { id: 'hs-munsiyari', canonicalName: 'Munsiyari', state: 'Uttarakhand', aliases: ['munsiyari', 'munsyari'], active: true },
  { id: 'hs-mussoorie', canonicalName: 'Mussoorie', state: 'Uttarakhand', aliases: ['mussoorie', 'landour', 'kempty falls'], active: true },
  { id: 'hs-dhanaulti', canonicalName: 'Dhanaulti', state: 'Uttarakhand', aliases: ['dhanaulti'], active: true },
  { id: 'hs-kanatal', canonicalName: 'Kanatal', state: 'Uttarakhand', aliases: ['kanatal'], active: true },
  { id: 'hs-lansdowne', canonicalName: 'Lansdowne', state: 'Uttarakhand', aliases: ['lansdowne'], active: true },
  { id: 'hs-chakrata', canonicalName: 'Chakrata', state: 'Uttarakhand', aliases: ['chakrata', 'chakrata hill station'], active: true },
  { id: 'hs-chopta', canonicalName: 'Chopta', state: 'Uttarakhand', aliases: ['chopta', 'tungnath chopta'], active: true },
  { id: 'hs-auli', canonicalName: 'Auli', state: 'Uttarakhand', aliases: ['auli', 'joshimath auli'], active: true },
  { id: 'hs-sankri', canonicalName: 'Sankri', state: 'Uttarakhand', aliases: ['sankri', 'sankri base camp'], active: true },
  { id: 'hs-tehri', canonicalName: 'New Tehri', state: 'Uttarakhand', aliases: ['new tehri', 'tehri dam'], active: true },
  { id: 'hs-shimla', canonicalName: 'Shimla', state: 'Himachal Pradesh', aliases: ['shimla', 'kufri', 'mashobra'], active: true },
  { id: 'hs-manali', canonicalName: 'Manali', state: 'Himachal Pradesh', aliases: ['manali', 'solang valley', 'rohtang', 'kullu manali'], active: true },
  { id: 'hs-kasauli', canonicalName: 'Kasauli', state: 'Himachal Pradesh', aliases: ['kasauli'], active: true },
  { id: 'hs-dalhousie', canonicalName: 'Dalhousie', state: 'Himachal Pradesh', aliases: ['dalhousie', 'khajjiar'], active: true },
  { id: 'hs-dharamshala', canonicalName: 'Dharamshala', state: 'Himachal Pradesh', aliases: ['dharamshala', 'mcleodganj', 'mcleod ganj'], active: true },
  { id: 'hs-kasol', canonicalName: 'Kasol', state: 'Himachal Pradesh', aliases: ['kasol', 'parvati valley'], active: true },
  { id: 'hs-spiti', canonicalName: 'Spiti', state: 'Himachal Pradesh', aliases: ['spiti', 'kaza'], active: true },
  { id: 'hs-mount-abu', canonicalName: 'Mount Abu', state: 'Rajasthan', aliases: ['mount abu'], active: true },
  { id: 'hs-darjeeling', canonicalName: 'Darjeeling', state: 'West Bengal', aliases: ['darjeeling'], active: true },
  { id: 'hs-gangtok', canonicalName: 'Gangtok', state: 'Sikkim', aliases: ['gangtok'], active: true },
  { id: 'hs-ooty', canonicalName: 'Ooty', state: 'Tamil Nadu', aliases: ['ooty', 'udhagamandalam'], active: true },
  { id: 'hs-munnar', canonicalName: 'Munnar', state: 'Kerala', aliases: ['munnar'], active: true },
  { id: 'hs-pahalgam', canonicalName: 'Pahalgam', state: 'Jammu & Kashmir', aliases: ['pahalgam'], active: true },
  { id: 'hs-gulmarg', canonicalName: 'Gulmarg', state: 'Jammu & Kashmir', aliases: ['gulmarg'], active: true },
];

export const DEFAULT_LOW_DEMAND_DESTINATIONS: LowDemandDestinationEntry[] = [
  { id: 'ld-chakrata', canonicalName: 'Chakrata', state: 'Uttarakhand', aliases: ['chakrata', 'chakrata hill station'], classification: 'LOW_DEMAND', normalPercent: 30, weekendPercent: 40, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
  { id: 'ld-munsiyari', canonicalName: 'Munsiyari', state: 'Uttarakhand', aliases: ['munsiyari', 'munsyari'], classification: 'LOW_DEMAND', normalPercent: 30, weekendPercent: 40, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
  { id: 'ld-binsar', canonicalName: 'Binsar', state: 'Uttarakhand', aliases: ['binsar', 'binsar wildlife sanctuary'], classification: 'LOW_DEMAND', normalPercent: 30, weekendPercent: 40, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
  { id: 'ld-chaukori', canonicalName: 'Chaukori', state: 'Uttarakhand', aliases: ['chaukori'], classification: 'LOW_DEMAND', normalPercent: 30, weekendPercent: 40, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
  { id: 'ld-mukteshwar', canonicalName: 'Mukteshwar', state: 'Uttarakhand', aliases: ['mukteshwar'], classification: 'LOW_DEMAND', normalPercent: 30, weekendPercent: 40, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
  { id: 'ld-auli', canonicalName: 'Auli', state: 'Uttarakhand', aliases: ['auli', 'joshimath auli'], classification: 'LOW_DEMAND', normalPercent: 30, weekendPercent: 40, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
  { id: 'ld-lansdowne', canonicalName: 'Lansdowne', state: 'Uttarakhand', aliases: ['lansdowne'], classification: 'LOW_DEMAND', normalPercent: 30, weekendPercent: 40, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
  { id: 'ld-kanatal', canonicalName: 'Kanatal', state: 'Uttarakhand', aliases: ['kanatal'], classification: 'LOW_DEMAND', normalPercent: 30, weekendPercent: 40, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
  { id: 'ld-chopta', canonicalName: 'Chopta', state: 'Uttarakhand', aliases: ['chopta', 'tungnath chopta'], classification: 'LOW_DEMAND', normalPercent: 30, weekendPercent: 40, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
  { id: 'ld-sankri', canonicalName: 'Sankri', state: 'Uttarakhand', aliases: ['sankri', 'sankri base camp'], classification: 'LOW_DEMAND', normalPercent: 30, weekendPercent: 40, festivalPercent: 85, festivalWeekendPercent: 95, outboundApplicable: true, returnApplicable: true, active: true },
];

export const DEFAULT_FESTIVALS: FestivalCalendarEntry[] = [
  {
    id: 'fest-xmas-ny',
    name: 'Christmas & New Year Peak Season',
    category: 'Christmas / New Year',
    startDate: '2026-12-20',
    endDate: '2027-01-05',
    standardPercent: 40,
    standardWeekendPercent: 40,
    lowDemandPercent: 40,
    lowDemandWeekendPercent: 40,
    applicableCities: [],
    priority: 100,
    active: false,
    recurringDec20Jan5: true,
    notes: 'Dec 20–Jan 5 double surge disabled; capped at 1.4x (+40%) max for Delhi/Noida/NCR.',
  },
  {
    id: 'fest-republic-day',
    name: 'Republic Day',
    category: 'Republic Day',
    startDate: '2026-01-26',
    endDate: '2026-01-26',
    standardPercent: 85,
    standardWeekendPercent: 95,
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
    standardPercent: 85,
    standardWeekendPercent: 95,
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
    standardPercent: 85,
    standardWeekendPercent: 95,
    lowDemandPercent: 85,
    lowDemandWeekendPercent: 95,
    applicableCities: [],
    priority: 50,
    active: true,
  },
];

export const DEFAULT_DAY_RULES: DayWiseRuleEntry[] = [
  { dayIndex: 0, dayName: 'Sunday', ncrOutboundWeekendEligible: false, ncrReturnWeekendEligible: true, standardNormalPercent: 30, standardWeekendPercent: 40, lowDemandNormalPercent: 30, lowDemandWeekendPercent: 40, active: true },
  { dayIndex: 1, dayName: 'Monday', ncrOutboundWeekendEligible: false, ncrReturnWeekendEligible: true, standardNormalPercent: 30, standardWeekendPercent: 40, lowDemandNormalPercent: 30, lowDemandWeekendPercent: 40, active: true },
  { dayIndex: 2, dayName: 'Tuesday', ncrOutboundWeekendEligible: false, ncrReturnWeekendEligible: false, standardNormalPercent: 30, standardWeekendPercent: 40, lowDemandNormalPercent: 30, lowDemandWeekendPercent: 40, active: true },
  { dayIndex: 3, dayName: 'Wednesday', ncrOutboundWeekendEligible: false, ncrReturnWeekendEligible: false, standardNormalPercent: 30, standardWeekendPercent: 40, lowDemandNormalPercent: 30, lowDemandWeekendPercent: 40, active: true },
  { dayIndex: 4, dayName: 'Thursday', ncrOutboundWeekendEligible: true, ncrReturnWeekendEligible: false, standardNormalPercent: 30, standardWeekendPercent: 40, lowDemandNormalPercent: 30, lowDemandWeekendPercent: 40, active: true },
  { dayIndex: 5, dayName: 'Friday', ncrOutboundWeekendEligible: true, ncrReturnWeekendEligible: false, standardNormalPercent: 30, standardWeekendPercent: 40, lowDemandNormalPercent: 30, lowDemandWeekendPercent: 40, active: true },
  { dayIndex: 6, dayName: 'Saturday', ncrOutboundWeekendEligible: true, ncrReturnWeekendEligible: false, standardNormalPercent: 30, standardWeekendPercent: 40, lowDemandNormalPercent: 30, lowDemandWeekendPercent: 40, active: true },
];

export const DEFAULT_VEHICLE_RATES: VehicleRateMasterEntry[] = [
  { categoryKey: 'hatchback', label: 'Hatchback', modelExamples: 'WagonR, Swift, Celerio', unit: 'per_km', perKmRate: 12, minFare: 1800, minBillingKm: 150, extraKmRate: 12, roundTripMinKmPerDay: 250, active: true, effectiveFrom: '2026-01-01' },
  { categoryKey: 'sedan', label: 'Sedan', modelExamples: 'Dzire, Etios, Aura', unit: 'per_km', perKmRate: 14, minFare: 2100, minBillingKm: 150, extraKmRate: 14, roundTripMinKmPerDay: 250, active: true, effectiveFrom: '2026-01-01' },
  { categoryKey: 'ertiga', label: 'Ertiga / SUV-MUV', modelExamples: 'Maruti Ertiga, XL6', unit: 'per_km', perKmRate: 16, minFare: 2600, minBillingKm: 150, extraKmRate: 16, roundTripMinKmPerDay: 250, active: true, effectiveFrom: '2026-01-01' },
  { categoryKey: 'innova', label: 'Innova', modelExamples: 'Toyota Innova', unit: 'per_km', perKmRate: 20, minFare: 3000, minBillingKm: 150, extraKmRate: 20, roundTripMinKmPerDay: 250, active: true, effectiveFrom: '2026-01-01' },
  { categoryKey: 'innova_crysta', label: 'Innova Crysta', modelExamples: 'Toyota Innova Crysta', unit: 'per_km', perKmRate: 24, minFare: 3600, minBillingKm: 150, extraKmRate: 24, roundTripMinKmPerDay: 250, active: true, effectiveFrom: '2026-01-01' },
  { categoryKey: 'tempo_traveller', label: 'Tempo Traveller', modelExamples: 'Force Tempo Traveller 12-26 Seater', unit: 'per_km', perKmRate: 26, minFare: 5000, minBillingKm: 250, extraKmRate: 26, roundTripMinKmPerDay: 250, active: true, effectiveFrom: '2026-01-01', notes: 'Group vehicle: online quote request required on public booking.' },
];

export const DEFAULT_SERVICE_CATEGORY_SETTINGS: Record<ServiceCategoryKey, ServiceCategorySetting> = {
  one_way: { active: true, includedOptions: { fuel: true, driverAllowance: true, tolls: true, stateTax: true, nightCharge: false, gst: true } },
  round_trip: { active: true, includedOptions: { fuel: true, driverAllowance: true, tolls: false, stateTax: false, nightCharge: false, gst: true } },
  airport_transfer: { active: true, includedOptions: { fuel: true, driverAllowance: true, tolls: true, stateTax: true, nightCharge: false, gst: true } },
  railway_transfer: { active: true, includedOptions: { fuel: true, driverAllowance: true, tolls: true, stateTax: true, nightCharge: false, gst: true } },
  local_rental: { active: true, includedOptions: { fuel: true, driverAllowance: true, tolls: false, stateTax: false, nightCharge: false, gst: true } },
};

export const DEFAULT_CENTRAL_FARE_CONFIG: CentralFareConfig = {
  version: '2026.12.1',
  status: 'approved',
  updatedAt: '2026-12-08T00:00:00.000Z',
  updatedBy: 'System Baseline',
  standardApproved: true,
  standardMatrix: { normal: 30, weekend: 40, festival: 40, festivalWeekend: 40 },
  lowDemandMatrix: { normal: 30, weekend: 40, festival: 40, festivalWeekend: 40 },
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
  serviceCategorySettings: DEFAULT_SERVICE_CATEGORY_SETTINGS,
  hillToHillEnabled: true,
  hillStationRegistry: DEFAULT_HILL_STATIONS,
};

/**
 * Intended draft configuration (+60%, +80%, +85%, +95%) prepared for Admin review.
 * Draft-only: never active or published automatically.
 */
export const INTENDED_DRAFT_FARE_CONFIG: CentralFareConfig = {
  ...DEFAULT_CENTRAL_FARE_CONFIG,
  version: 'draft-2026.12-60-80-85-95',
  status: 'draft',
  updatedBy: 'Prepared Draft',
  standardMatrix: { normal: 60, weekend: 80, festival: 85, festivalWeekend: 95 },
  lowDemandMatrix: { normal: 60, weekend: 80, festival: 85, festivalWeekend: 95 },
  dayRules: DEFAULT_DAY_RULES.map((r) => ({
    ...r,
    standardNormalPercent: 60,
    standardWeekendPercent: 80,
    lowDemandNormalPercent: 60,
    lowDemandWeekendPercent: 80,
  })),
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

function matchWholeTerm(normPlace: string, rawTerm: string): boolean {
  const term = normalizePlace(rawTerm);
  if (!normPlace || !term) return false;
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`).test(normPlace);
}

export function matchHillStation(
  location: string,
  registry: HillStationEntry[] = DEFAULT_HILL_STATIONS,
): HillStationEntry | null {
  const norm = normalizePlace(location);
  if (!norm) return null;
  for (const entry of registry) {
    if (!entry.active) continue;
    if (matchWholeTerm(norm, entry.canonicalName)) return entry;
    if (entry.aliases.some((alias) => alias.trim().length > 0 && matchWholeTerm(norm, alias))) {
      return entry;
    }
  }
  return null;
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
    const matchTarget = (norm: string) => {
      if (!norm) return false;
      if (matchWholeTerm(norm, entry.canonicalName)) return true;
      return entry.aliases.some((a) => a.trim().length > 0 && matchWholeTerm(norm, a));
    };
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

/**
 * Single Authoritative Route Classification Engine.
 * Precedence:
 *   1. Explicit approved route override (explicitOverrideId)
 *   2. Hill-to-Hill rule (Hill Station -> Hill Station => LOW_DEMAND for outbound & return)
 *   3. Explicit Low-Demand Registry rule
 *   4. Standard route default
 */
export function classifyRouteDemand(params: {
  pickupLocation: string;
  dropLocation: string;
  config?: CentralFareConfig;
  explicitOverrideId?: string | null;
}): RouteClassificationResult {
  const cfg = params.config ?? DEFAULT_CENTRAL_FARE_CONFIG;
  const hillRegistry =
    cfg.hillStationRegistry && cfg.hillStationRegistry.length > 0
      ? cfg.hillStationRegistry
      : DEFAULT_HILL_STATIONS;
  const hillToHillEnabled = cfg.hillToHillEnabled !== false;

  const direction = determineJourneyDirection(params.pickupLocation, params.dropLocation);
  const originHill = matchHillStation(params.pickupLocation, hillRegistry);
  const destHill = matchHillStation(params.dropLocation, hillRegistry);
  const originType: PlaceType = originHill ? 'HILL_STATION' : 'CITY';
  const destinationType: PlaceType = destHill ? 'HILL_STATION' : 'CITY';
  const originCanonical = originHill?.canonicalName || (params.pickupLocation || '').split(',')[0].trim() || params.pickupLocation;
  const destinationCanonical = destHill?.canonicalName || (params.dropLocation || '').split(',')[0].trim() || params.dropLocation;

  const lowDemandEntry = matchLowDemandDestination(
    params.pickupLocation,
    params.dropLocation,
    direction,
    cfg.lowDemandDestinations,
  );

  // Precedence 1: Explicit approved route override (still records Hill/Low-Demand metadata if applicable, or marks override)
  if (params.explicitOverrideId) {
    const isHillToHill = hillToHillEnabled && originType === 'HILL_STATION' && destinationType === 'HILL_STATION';
    const routeCategory: DemandClassification = isHillToHill
      ? 'LOW_DEMAND'
      : lowDemandEntry
        ? lowDemandEntry.classification
        : 'STANDARD';
    return {
      originCanonical,
      destinationCanonical,
      originType,
      destinationType,
      routeCategory,
      routeDirection: direction,
      selectedMatrix: routeCategory === 'STANDARD' ? 'STANDARD' : 'LOW_DEMAND',
      classificationReason: `Explicit approved route override (${params.explicitOverrideId}) applied over ${routeCategory} classification`,
      ruleOrRegistryId: params.explicitOverrideId,
      precedenceMatched: 'EXPLICIT_ROUTE_OVERRIDE',
    };
  }

  // Precedence 2: Hill-to-Hill Policy (Outbound & Return)
  if (hillToHillEnabled && originType === 'HILL_STATION' && destinationType === 'HILL_STATION') {
    return {
      originCanonical,
      destinationCanonical,
      originType,
      destinationType,
      routeCategory: 'LOW_DEMAND',
      routeDirection: direction,
      selectedMatrix: 'LOW_DEMAND',
      classificationReason: `Hill-to-Hill policy: ${originCanonical} (${originHill?.state}) -> ${destinationCanonical} (${destHill?.state}) uses LOW_DEMAND matrix for both outbound and return`,
      ruleOrRegistryId: `hill-to-hill:${originHill?.id}->${destHill?.id}`,
      precedenceMatched: 'HILL_TO_HILL_POLICY',
    };
  }

  // Precedence 3: Explicit Low-Demand Registry rule
  if (lowDemandEntry) {
    return {
      originCanonical,
      destinationCanonical,
      originType,
      destinationType,
      routeCategory: lowDemandEntry.classification,
      routeDirection: direction,
      selectedMatrix: 'LOW_DEMAND',
      classificationReason: `Low-Demand Registry match: ${lowDemandEntry.canonicalName} (${lowDemandEntry.state}) on ${direction}`,
      ruleOrRegistryId: lowDemandEntry.id,
      precedenceMatched: 'LOW_DEMAND_REGISTRY',
    };
  }

  // Precedence 4: Standard route default
  return {
    originCanonical,
    destinationCanonical,
    originType,
    destinationType,
    routeCategory: 'STANDARD',
    routeDirection: direction,
    selectedMatrix: 'STANDARD',
    classificationReason: `Standard route default (${originType} -> ${destinationType}, ${direction})`,
    ruleOrRegistryId: null,
    precedenceMatched: 'STANDARD_DEFAULT',
  };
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
  const ist = toAsiaKolkataDateParts(input.pickupDateTime);

  const routeClass = classifyRouteDemand({
    pickupLocation: input.pickupLocation,
    dropLocation: input.dropLocation,
    config: cfg,
    explicitOverrideId: input.explicitOverrideId,
  });
  const direction = routeClass.routeDirection;
  const demandCategory: DemandClassification = routeClass.routeCategory;
  const lowDemandEntry =
    routeClass.precedenceMatched === 'LOW_DEMAND_REGISTRY'
      ? matchLowDemandDestination(input.pickupLocation, input.dropLocation, direction, cfg.lowDemandDestinations)
      : null;
  const matchedDestLabel =
    routeClass.precedenceMatched === 'HILL_TO_HILL_POLICY'
      ? `${routeClass.originCanonical} -> ${routeClass.destinationCanonical}`
      : lowDemandEntry?.canonicalName ?? (demandCategory !== 'STANDARD' ? routeClass.destinationCanonical : null);

  const dayRule = cfg.dayRules.find((r) => r.dayIndex === ist.dayIndex && r.active);
  const isWeekendEligible = Boolean(
    dayRule &&
      ((direction === 'NCR_OUTBOUND' && dayRule.ncrOutboundWeekendEligible) ||
        (direction === 'NCR_RETURN' && dayRule.ncrReturnWeekendEligible) ||
        (direction === 'NON_NCR_POINT_TO_POINT' && (ist.dayIndex === 0 || ist.dayIndex === 6))),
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

  if (demandCategory !== 'STANDARD') {
    if (isFestivalEligible && isWeekendEligible) {
      selectedTier = 'LOW_DEMAND_FESTIVAL_WEEKEND';
      tierLabel = 'Low-Demand Festival + Weekend';
      adjustmentPercent = cfg.lowDemandMatrix.festivalWeekend ?? matchedFestival?.lowDemandWeekendPercent ?? lowDemandEntry?.festivalWeekendPercent ?? cfg.lowDemandMatrix.normal;
    } else if (isFestivalEligible) {
      selectedTier = 'LOW_DEMAND_FESTIVAL';
      tierLabel = 'Low-Demand Festival';
      adjustmentPercent = cfg.lowDemandMatrix.festival ?? matchedFestival?.lowDemandPercent ?? lowDemandEntry?.festivalPercent ?? cfg.lowDemandMatrix.normal;
    } else if (isWeekendEligible) {
      selectedTier = 'LOW_DEMAND_WEEKEND';
      tierLabel = 'Low-Demand Weekend';
      adjustmentPercent = cfg.lowDemandMatrix.weekend ?? dayRule?.lowDemandWeekendPercent ?? lowDemandEntry?.weekendPercent ?? cfg.lowDemandMatrix.normal;
    } else {
      selectedTier = 'LOW_DEMAND_NORMAL';
      tierLabel = 'Low-Demand Normal Day';
      adjustmentPercent = cfg.lowDemandMatrix.normal ?? lowDemandEntry?.normalPercent ?? 30;
    }
  } else {
    if (!cfg.standardApproved) {
      selectedTier = 'STANDARD_NORMAL';
      tierLabel = 'Standard (Pending Owner Approval)';
      adjustmentPercent = 0;
    } else if (isFestivalEligible && isWeekendEligible) {
      selectedTier = 'STANDARD_FESTIVAL_WEEKEND';
      tierLabel = 'Standard Festival + Weekend';
      adjustmentPercent = cfg.standardMatrix.festivalWeekend ?? matchedFestival?.standardWeekendPercent;
    } else if (isFestivalEligible) {
      selectedTier = 'STANDARD_FESTIVAL';
      tierLabel = 'Standard Festival';
      adjustmentPercent = cfg.standardMatrix.festival ?? matchedFestival?.standardPercent;
    } else if (isWeekendEligible) {
      selectedTier = 'STANDARD_WEEKEND';
      tierLabel = 'Standard Weekend';
      adjustmentPercent = cfg.standardMatrix.weekend ?? dayRule?.standardWeekendPercent;
    } else {
      selectedTier = 'STANDARD_NORMAL';
      tierLabel = 'Standard Normal Day';
      adjustmentPercent = cfg.standardMatrix.normal ?? dayRule?.standardNormalPercent;
    }
  }

  // PERMANENT FARE LOCK: Always apply the EXACT surge % configured & published in Admin Fare Management.
  // Do NOT apply any silent hardcoded cap that overrides the Admin setting.

  const surgeAmount = Math.round((base * adjustmentPercent) / 100);
  const repoCap = cfg.taxAndPayment.repositioningPremiumMax ?? 2500;
  const repositioningPremium = Math.min(
    repoCap,
    Math.max(0, Math.round(input.repositioningPremium ?? 0)),
  );
  const regularFare = base + surgeAmount + repositioningPremium;

  const precedenceReason =
    demandCategory !== 'STANDARD'
      ? isFestivalEligible && isWeekendEligible
        ? `Low-Demand (${matchedDestLabel}, ${direction}) + Festival (${matchedFestival?.name}) + Weekend (${ist.dayName}) -> ${adjustmentPercent}% (non-stacking)`
        : isFestivalEligible
          ? `Low-Demand (${matchedDestLabel}, ${direction}) + Festival (${matchedFestival?.name}) -> ${adjustmentPercent}%`
          : isWeekendEligible
            ? `Low-Demand (${matchedDestLabel}, ${direction}) + Weekend (${ist.dayName}) -> ${adjustmentPercent}%`
            : `Low-Demand (${matchedDestLabel}, ${direction}) Normal Day -> ${adjustmentPercent}%`
      : isFestivalEligible && isWeekendEligible
        ? `Standard + Festival (${matchedFestival?.name}) + Weekend (${ist.dayName}) -> ${adjustmentPercent}% (non-stacking)`
        : isFestivalEligible
          ? `Standard + Festival (${matchedFestival?.name}) -> ${adjustmentPercent}%`
          : isWeekendEligible
            ? `Standard + Weekend (${ist.dayName}) -> ${adjustmentPercent}%`
            : `Standard Normal Day (${ist.dayName}) -> ${adjustmentPercent}%`;

  return {
    originalBaseFare: base,
    demandCategory,
    matchedDestination: matchedDestLabel,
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
    precedenceReason,
    originCanonical: routeClass.originCanonical,
    destinationCanonical: routeClass.destinationCanonical,
    originType: routeClass.originType,
    destinationType: routeClass.destinationType,
    selectedMatrix: routeClass.selectedMatrix,
    classificationReason: routeClass.classificationReason,
    ruleOrRegistryId: routeClass.ruleOrRegistryId,
    precedenceMatched: routeClass.precedenceMatched,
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
  explicitOverrideId?: string | null;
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
    explicitOverrideId: params.explicitOverrideId,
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

/**
 * Cross-category Round-Trip fare calculation: evaluates outbound and return legs
 * independently against their respective Asia/Kolkata travel dates.
 */
export function computeRoundTripCentralFare(params: {
  outboundBaseFare: number;
  returnBaseFare: number;
  addOnTotal?: number;
  pickupLocation: string;
  dropLocation: string;
  finalDropLocation?: string;
  outboundDateTime: string | Date;
  returnDateTime: string | Date;
  discountAmount?: number;
  config?: CentralFareConfig;
}) {
  const cfg = params.config ?? DEFAULT_CENTRAL_FARE_CONFIG;
  const addOnTotal = Math.max(0, Math.round(params.addOnTotal ?? 0));
  const finalDrop = params.finalDropLocation || params.pickupLocation;

  const outboundSurge = evaluateDemandSurge({
    baseFare: Math.max(0, Math.round(params.outboundBaseFare)),
    pickupLocation: params.pickupLocation,
    dropLocation: params.dropLocation,
    pickupDateTime: params.outboundDateTime,
    config: cfg,
  });

  const returnSurge = evaluateDemandSurge({
    baseFare: Math.max(0, Math.round(params.returnBaseFare)),
    pickupLocation: params.dropLocation,
    dropLocation: finalDrop,
    pickupDateTime: params.returnDateTime,
    config: cfg,
  });

  const combinedRegularFare = outboundSurge.regularFare + returnSurge.regularFare + addOnTotal;
  const taxBreakdown = calculateTaxAndPaymentBreakdown({
    regularFare: combinedRegularFare,
    discountAmount: params.discountAmount,
    gstPercent: cfg.taxAndPayment.gstPercent,
    advancePercent: cfg.taxAndPayment.advancePercent,
  });

  return {
    outboundSurge,
    returnSurge,
    addOnTotal,
    customerPayable: taxBreakdown.finalPayable,
    tokenAmount: taxBreakdown.advancePayable,
    balanceAmount: taxBreakdown.balancePayable,
    configVersion: cfg.version,
    taxBreakdown,
  };
}

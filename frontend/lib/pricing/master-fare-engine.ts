/**
 * URGENT TAXIS — AUTHORITATIVE MASTER FARE ENGINE
 * Single Source of Truth for Website Search, APIs, Booking Creation,
 * Quotations, Invoices, CRM, and Admin Fare Simulator.
 */

import {
  calculateMasterOneWayFare,
  calculateMasterRoundTripFare,
  calculateMasterLocalRentalFare,
  calculateMasterAirportTransferFare,
  MasterFareInput,
  MasterFareResult,
} from './engine';
import {
  CentralFareConfig,
  DemandSurgeResult,
  RoutePricingOverrideEntry,
  TaxAndPaymentBreakdown,
  computeAuthoritativeCentralFare,
  determineJourneyDirection,
  toAsiaKolkataDateParts,
} from './demand-surge';
import {
  findVerifiedMasterRoute,
  getVerifiedRouteCorridorFare,
  getVehicleRateFromCentralConfig,
  getOneWayMinimumFare,
  validateAndNormalizeVehicleCategory,
} from '../pricing';
import { resolveAccurateRoute } from '../distance-resolver';
import { calculateRouteTolls } from '../tolls';
import type {
  PricingOneWay,
  PricingRoundTrip,
  PricingLocalPackage,
  PricingAirportTransfer,
  DynamicPricingRule,
} from '@/types/database';

export interface AuthoritativeFareRequest {
  serviceType: 'one_way' | 'round_trip' | 'local_rental' | 'airport_transfer' | 'railway_transfer';
  categoryId: string;
  variantId?: string;
  routeId?: string;
  airportLocationId?: string;
  cityZoneLocationId?: string;
  packageId?: string;
  actualDistanceKm?: number;
  durationHours?: number;
  numberOfDays?: number;
  numberOfNights?: number;
  pickupDateTime?: string;
  fuelTypePreference?: string;
  origin?: string;
  destination?: string;
  pickupAddress?: string;
  dropAddress?: string;
  addOnTotal?: number;
  discountAmount?: number;
  repositioningPremium?: number;
  isManualOverride?: boolean;
  manualOverrideFare?: number;
  overrideReason?: string;
  overrideByUserId?: string;
  centralConfig: CentralFareConfig;
  dbRules?: {
    oneWayRules?: PricingOneWay[];
    roundTripRules?: PricingRoundTrip[];
    localPackages?: PricingLocalPackage[];
    airportTransfers?: PricingAirportTransfer[];
    dynamicRules?: DynamicPricingRule[];
  };
}

export interface AuthoritativeFareResponse {
  ok: boolean;
  error?: string;
  code?: string;
  route: {
    origin: string;
    destination: string;
    distanceKm: number;
    routeId?: string;
  };
  serviceType: string;
  vehicleType: {
    categoryId: string;
    normalizedCategory: string;
  };
  applicableBaseRate: number;
  applicablePricingRule: {
    ruleId: string;
    tier: string;
    precedenceReason: string;
    appliedOverrideId?: string;
  };
  tollAmount: number;
  stateTaxAmount: number;
  baseVehicleFare: number;
  addOnTotal: number;
  finalFare: number;
  tokenAmount: number;
  balanceAmount: number;
  configVersion: string;
  demandSurge: DemandSurgeResult;
  taxBreakdown: TaxAndPaymentBreakdown;
  calcResult: MasterFareResult;
  includedCharges: string[];
  excludedCharges: string[];
}

function matchRouteOverride(
  overrides: RoutePricingOverrideEntry[] | undefined,
  pickup: string,
  drop: string,
  serviceType: string,
  categoryKey: string,
  travelDateStr: string,
): RoutePricingOverrideEntry | null {
  if (!overrides || overrides.length === 0) return null;
  const normP = (pickup || '').toLowerCase();
  const normD = (drop || '').toLowerCase();
  const direction = determineJourneyDirection(pickup, drop);

  for (const ov of overrides) {
    if (!ov.active) continue;
    if (ov.serviceType !== 'all' && ov.serviceType !== serviceType) continue;
    if (ov.categoryKey !== 'all' && ov.categoryKey !== categoryKey) continue;
    if (ov.effectiveFrom && travelDateStr < ov.effectiveFrom) continue;
    if (ov.effectiveTo && travelDateStr > ov.effectiveTo) continue;
    if (ov.direction === 'outbound' && direction === 'NCR_RETURN') continue;
    if (ov.direction === 'return' && direction === 'NCR_OUTBOUND') continue;

    const pMatch = !ov.pickupPattern || normP.includes(ov.pickupPattern.toLowerCase());
    const dMatch = !ov.dropPattern || normD.includes(ov.dropPattern.toLowerCase());
    if (pMatch && dMatch) return ov;
  }
  return null;
}

function applyIncludedOverrides(
  baseInc: string[],
  baseExc: string[],
  centralConfig: CentralFareConfig,
  serviceType: string,
): { included: string[]; excluded: string[] } {
  const catSetting =
    centralConfig.serviceCategorySettings?.[
      serviceType as keyof typeof centralConfig.serviceCategorySettings
    ];
  if (!catSetting?.includedOptions) {
    return { included: baseInc, excluded: baseExc };
  }
  const opts = catSetting.includedOptions;
  const pairs: Array<[boolean, string]> = [
    [opts.fuel, 'Fuel'],
    [opts.driverAllowance, 'Driver Allowance'],
    [opts.tolls, 'Toll Tax'],
    [opts.stateTax, 'State Tax'],
    [opts.nightCharge, 'Night Charge'],
    [opts.gst, 'GST (5%)'],
  ];
  const inc = new Set(baseInc.filter((c) => !pairs.some(([, label]) => label === c)));
  const exc = new Set(baseExc.filter((c) => !pairs.some(([, label]) => label === c)));
  for (const [isOn, label] of pairs) {
    if (isOn) inc.add(label);
    else exc.add(label);
  }
  return { included: Array.from(inc), excluded: Array.from(exc) };
}

export function calculateAuthoritativeFare(
  req: AuthoritativeFareRequest,
): AuthoritativeFareResponse {
  const cfg = req.centralConfig;
  const activeCatSetting =
    cfg.serviceCategorySettings?.[
      req.serviceType as keyof typeof cfg.serviceCategorySettings
    ];
  if (activeCatSetting && activeCatSetting.active === false) {
    return {
      ok: false,
      code: 'SERVICE_INACTIVE',
      error: `${req.serviceType.replace('_', ' ')} is currently inactive in Admin Fare Management.`,
    } as AuthoritativeFareResponse;
  }

  const vehicleValidation = validateAndNormalizeVehicleCategory(req.categoryId);
  if (!vehicleValidation.isValid || !vehicleValidation.normalizedCategory) {
    return {
      ok: false,
      code: 'INVALID_VEHICLE',
      error: vehicleValidation.error || 'Invalid vehicle category.',
    } as AuthoritativeFareResponse;
  }

  const normCat = vehicleValidation.normalizedCategory;
  const isHatch = normCat === 'hatchback';
  const isSuv = normCat === 'suv-muv';
  const isInnova = normCat === 'innova';
  const isExec = normCat === 'executive-suv';
  const isTempo = normCat === 'tempo';
  const isUrbania = normCat === 'urbania';
  const isBus = normCat === 'bus';

  const pickupLabel = req.pickupAddress || req.origin || '';
  const dropLabel = req.dropAddress || req.destination || '';
  const ist = toAsiaKolkataDateParts(req.pickupDateTime);

  const canonicalKey = isHatch
    ? 'hatchback'
    : isSuv
      ? 'ertiga'
      : isInnova
        ? 'innova'
        : isExec
          ? 'innova_crysta'
          : isTempo
            ? 'tempo_traveller'
            : 'sedan';

  const vehicleEntry = cfg.vehicleRates?.find((v) => v.categoryKey === canonicalKey);
  if (vehicleEntry && vehicleEntry.active === false) {
    return {
      ok: false,
      code: 'VEHICLE_INACTIVE',
      error: `${vehicleEntry.label} is currently inactive in Admin Fare Management.`,
    } as AuthoritativeFareResponse;
  }

  let baseRatePerKm = getVehicleRateFromCentralConfig(req.categoryId, cfg) || vehicleValidation.perKmRate || 14;
  if (isTempo) baseRatePerKm = getVehicleRateFromCentralConfig('tempo_traveller', cfg) || 26;
  else if (isUrbania) baseRatePerKm = 32;
  else if (isBus) baseRatePerKm = 48;

  const matchedOverride = matchRouteOverride(
    cfg.routeOverrides,
    pickupLabel,
    dropLabel,
    req.serviceType,
    canonicalKey,
    ist.dateStr,
  );
  if (matchedOverride?.overrideMode === 'per_km' && matchedOverride.value > 0) {
    baseRatePerKm = matchedOverride.value;
  }

  let resolvedDistanceKm = Number(req.actualDistanceKm) || 0;
  if (resolvedDistanceKm <= 0 && pickupLabel && dropLabel && req.serviceType !== 'local_rental') {
    const resolved = resolveAccurateRoute(pickupLabel, dropLabel);
    resolvedDistanceKm = resolved.distanceKm || 0;
  }

  const calcInput: MasterFareInput = {
    serviceType: req.serviceType as MasterFareInput['serviceType'],
    categoryId: req.categoryId,
    variantId: req.variantId,
    routeId: req.routeId,
    airportLocationId: req.airportLocationId,
    cityZoneLocationId: req.cityZoneLocationId,
    packageId: req.packageId,
    actualDistanceKm: resolvedDistanceKm,
    durationHours: Number(req.durationHours) || 0,
    numberOfDays: Number(req.numberOfDays) || 1,
    numberOfNights: Number(req.numberOfNights) || 0,
    pickupDateTime: req.pickupDateTime,
    isManualOverride: req.isManualOverride,
    manualOverrideFare: req.manualOverrideFare,
    overrideReason: req.overrideReason,
    overrideByUserId: req.overrideByUserId,
  };

  const dynamicRules = req.dbRules?.dynamicRules || [];
  let calcResult: MasterFareResult | null = null;
  let tollAmount = 0;
  let stateTaxAmount = 0;

  if (req.serviceType === 'one_way') {
    let rule = (req.dbRules?.oneWayRules || []).find(
      (r) => r.route_id === req.routeId && r.category_id === req.categoryId,
    );
    if (!rule) {
      const verifiedRoute = findVerifiedMasterRoute(req.routeId, pickupLabel, dropLabel);
      if (verifiedRoute) {
        resolvedDistanceKm = Math.max(verifiedRoute.estimated_distance_km || 0, resolvedDistanceKm);
        const verifiedFare = getVerifiedRouteCorridorFare(verifiedRoute, req.categoryId, resolvedDistanceKm);
        const authoritativeFloor = Math.max(
          getOneWayMinimumFare(req.categoryId, pickupLabel, dropLabel),
          Math.round(resolvedDistanceKm * baseRatePerKm),
        );
        const corridorFare = verifiedFare.fare > 0 ? Math.max(verifiedFare.fare, authoritativeFloor) : authoritativeFloor;
        rule = {
          id: `master-ow-${verifiedRoute.id}-${req.categoryId}`,
          route_id: verifiedRoute.id,
          category_id: req.categoryId,
          base_fare: corridorFare,
          included_km: resolvedDistanceKm,
          extra_km_rate: baseRatePerKm,
          driver_allowance: 0,
          default_included_charges: ['Fuel', 'Driver Allowance', 'Toll Tax', 'State Tax'],
          default_excluded_charges: ['Parking'],
          is_active: true,
          created_at: new Date().toISOString(),
        };
      } else {
        if (resolvedDistanceKm <= 0) {
          return {
            ok: false,
            code: 'DISTANCE_REQUIRED',
            error: 'Valid travel distance is required for custom outstation route calculation.',
          } as AuthoritativeFareResponse;
        }
        const customRouteFare = Math.max(
          getOneWayMinimumFare(req.categoryId, pickupLabel, dropLabel),
          Math.round(resolvedDistanceKm * baseRatePerKm),
        );
        rule = {
          id: `standard-ow-${req.categoryId}`,
          route_id: req.routeId || '',
          category_id: req.categoryId,
          base_fare: customRouteFare,
          included_km: resolvedDistanceKm,
          extra_km_rate: baseRatePerKm,
          driver_allowance: 0,
          default_included_charges: ['Fuel', 'Driver Allowance', 'Toll Tax', 'State Tax'],
          default_excluded_charges: ['Parking'],
          is_active: true,
          created_at: new Date().toISOString(),
        };
      }
    }
    if (matchedOverride?.overrideMode === 'fixed_fare' && matchedOverride.value > 0) {
      rule = { ...rule, base_fare: matchedOverride.value };
    }
    const tollInfo = calculateRouteTolls(pickupLabel, dropLabel, normCat, false, resolvedDistanceKm);
    tollAmount = tollInfo.totalToll;
    stateTaxAmount = tollInfo.totalStateTax;
    calcResult = calculateMasterOneWayFare({ ...calcInput, actualDistanceKm: resolvedDistanceKm }, rule, dynamicRules);
  } else if (req.serviceType === 'round_trip') {
    let rule = (req.dbRules?.roundTripRules || []).find((r) => r.category_id === req.categoryId);
    if (!rule) {
      const minKm = vehicleEntry?.roundTripMinKmPerDay ?? 250;
      const driverAllowance = isInnova || isExec ? 500 : isTempo ? 600 : isUrbania ? 700 : isBus ? 1000 : 400;
      rule = {
        id: `standard-rt-${req.categoryId}`,
        category_id: req.categoryId,
        min_km_per_day: minKm,
        per_km_rate: baseRatePerKm,
        driver_allowance_per_day: driverAllowance,
        night_halt_charge: 300,
        default_included_charges: ['Fuel', 'Vehicle Rent', 'Driver Allowance'],
        default_excluded_charges: ['Toll Tax', 'State Tax', 'Parking', 'Driver Night Allowance'],
        is_active: true,
        created_at: new Date().toISOString(),
      };
    } else {
      rule = { ...rule, per_km_rate: baseRatePerKm };
    }
    calcResult = calculateMasterRoundTripFare({ ...calcInput, actualDistanceKm: resolvedDistanceKm }, rule, dynamicRules);
  } else if (req.serviceType === 'local_rental') {
    let pkg = (req.dbRules?.localPackages || []).find(
      (p) => p.id === req.packageId && p.category_id === req.categoryId,
    );
    if (!pkg) {
      const pkgKey = String(req.packageId || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const is4h = pkgKey.includes('4h') || pkgKey.includes('40') || Number(req.durationHours) === 4;
      const is6h = pkgKey.includes('6h') || pkgKey.includes('60') || Number(req.durationHours) === 6;
      const is10h = pkgKey.includes('10h') || pkgKey.includes('100') || Number(req.durationHours) === 10;
      const is12h = pkgKey.includes('12h') || pkgKey.includes('120') || Number(req.durationHours) === 12;

      let hours = 8;
      let km = 80;
      let name = '8 Hours / 80 KM';
      let price = isExec || isInnova ? 3999 : isSuv ? 2999 : isHatch ? 1999 : 2299;
      const extraHr = isExec || isInnova ? 350 : isSuv ? 250 : isHatch ? 180 : 200;
      const extraKm = baseRatePerKm;

      if (is4h) {
        hours = 4; km = 40; name = '4 Hours / 40 KM';
        price = isExec || isInnova ? 2499 : isSuv ? 1799 : isHatch ? 1299 : 1499;
      } else if (is6h) {
        hours = 6; km = 60; name = '6 Hours / 60 KM';
        price = isExec || isInnova ? 3299 : isSuv ? 2399 : isHatch ? 1699 : 1899;
      } else if (is10h) {
        hours = 10; km = 100; name = '10 Hours / 100 KM';
        price = isExec || isInnova ? 4899 : isSuv ? 3699 : isHatch ? 2499 : 2899;
      } else if (is12h) {
        hours = 12; km = 120; name = '12 Hours / 120 KM';
        price = isExec || isInnova ? 5799 : isSuv ? 4399 : isHatch ? 2999 : 3399;
      }

      pkg = {
        id: `pkg-${hours}hr${km}km-${req.categoryId}`,
        category_id: req.categoryId,
        package_name: name,
        included_hours: hours,
        included_km: km,
        package_price: price,
        extra_hour_rate: extraHr,
        extra_km_rate: extraKm,
        default_included_charges: ['Fuel', 'Driver Allowance'],
        default_excluded_charges: ['Toll Tax', 'State Tax', 'Parking'],
        is_active: true,
        created_at: new Date().toISOString(),
      };
    }
    const localSurgeCfg = (req.dbRules as { localRentalSurge?: { enabled?: boolean; normal?: number; weekend?: number; festival?: number; festivalWeekend?: number } } | undefined)?.localRentalSurge;
    const localDynamicRules = localSurgeCfg
      ? {
          ...dynamicRules,
          standardMatrix: localSurgeCfg.enabled
            ? {
                normal: localSurgeCfg.normal ?? 0,
                weekend: localSurgeCfg.weekend ?? 0,
                festival: localSurgeCfg.festival ?? 0,
                festivalWeekend: localSurgeCfg.festivalWeekend ?? 0,
              }
            : { normal: 0, weekend: 0, festival: 0, festivalWeekend: 0 },
          lowDemandMatrix: localSurgeCfg.enabled
            ? {
                normal: localSurgeCfg.normal ?? 0,
                weekend: localSurgeCfg.weekend ?? 0,
                festival: localSurgeCfg.festival ?? 0,
                festivalWeekend: localSurgeCfg.festivalWeekend ?? 0,
              }
            : { normal: 0, weekend: 0, festival: 0, festivalWeekend: 0 },
        }
      : dynamicRules;
    calcResult = calculateMasterLocalRentalFare(calcInput, pkg, localDynamicRules);
  } else if (req.serviceType === 'airport_transfer' || req.serviceType === 'railway_transfer') {
    const dbRule = (req.dbRules?.airportTransfers || []).find(
      (r) =>
        r.airport_location_id === req.airportLocationId &&
        r.city_zone_location_id === req.cityZoneLocationId &&
        r.category_id === req.categoryId,
    );
    const airportBase = isSuv ? 1800 : isInnova ? 2200 : isExec ? 2500 : isHatch ? 1200 : 1400;
    const airportRule: PricingAirportTransfer = dbRule || {
      id: `standard-${req.serviceType}-${req.categoryId}`,
      airport_location_id: req.airportLocationId || '',
      city_zone_location_id: req.cityZoneLocationId || '',
      category_id: req.categoryId,
      base_fare: matchedOverride?.overrideMode === 'fixed_fare' && matchedOverride.value > 0 ? matchedOverride.value : airportBase,
      included_km: 40,
      extra_km_rate: baseRatePerKm,
      default_included_charges: [
        'Fuel',
        'Driver Allowance',
        'Toll Tax',
        'State Tax',
        req.serviceType === 'railway_transfer' ? 'Railway Station Drop' : 'Terminal Drop',
      ],
      default_excluded_charges: ['Parking Fee'],
      is_active: true,
      created_at: new Date().toISOString(),
    };
    const tollInfo = calculateRouteTolls(pickupLabel, dropLabel, normCat, false, Math.max(resolvedDistanceKm, 30));
    tollAmount = tollInfo.totalToll;
    stateTaxAmount = tollInfo.totalStateTax;
    calcResult = calculateMasterAirportTransferFare(
      { ...calcInput, actualDistanceKm: resolvedDistanceKm },
      airportRule,
      dynamicRules,
    );
  }

  if (!calcResult) {
    return {
      ok: false,
      code: 'UNSUPPORTED_SERVICE',
      error: 'Unsupported service type or rule combination.',
    } as AuthoritativeFareResponse;
  }

  const baseVehicleFare = calcResult.customerPayable;
  const computedDiscount =
    matchedOverride?.overrideMode === 'discount_percent'
      ? Math.round((baseVehicleFare * Math.min(100, Math.max(0, matchedOverride.value))) / 100)
      : 0;
  const totalDiscount = (req.discountAmount ?? 0) + computedDiscount;

  const centralFare = computeAuthoritativeCentralFare({
    baseVehicleFare,
    addOnTotal: req.addOnTotal ?? 0,
    pickupLocation: pickupLabel,
    dropLocation: dropLabel,
    pickupDateTime: req.pickupDateTime,
    discountAmount: totalDiscount,
    repositioningPremium: req.repositioningPremium,
    config: cfg,
    explicitOverrideId: matchedOverride?.id ?? null,
  });

  // Include itemized Toll & State/Border Tax in final customerPayable for One-Way, Airport & Railway Transfers
  // (Round-Trip & Local Rentals keep tollAmount = 0 and stateTaxAmount = 0).
  const tollAndStateTax = tollAmount + stateTaxAmount;
  const finalFare = centralFare.customerPayable + tollAndStateTax;
  const advancePercent = cfg.taxAndPayment?.advancePercent ?? 30;
  const tokenAmount = Math.round((finalFare * advancePercent) / 100);
  const balanceAmount = Math.max(0, finalFare - tokenAmount);
  const syncedTaxBreakdown: TaxAndPaymentBreakdown = {
    ...centralFare.taxBreakdown,
    finalPayable: finalFare,
    advancePayable: tokenAmount,
    balancePayable: balanceAmount,
  };

  const syncedCharges = applyIncludedOverrides(
    calcResult.includedCharges || [],
    calcResult.excludedCharges || [],
    cfg,
    req.serviceType,
  );

  return {
    ok: true,
    route: {
      origin: req.origin || pickupLabel,
      destination: req.destination || dropLabel,
      distanceKm: calcResult.actualKm,
      routeId: req.routeId,
    },
    serviceType: req.serviceType,
    vehicleType: {
      categoryId: req.categoryId,
      normalizedCategory: normCat,
    },
    applicableBaseRate: baseRatePerKm,
    applicablePricingRule: {
      ruleId: calcResult.pricingRuleId || 'central-master',
      tier: centralFare.demandSurge.selectedTier,
      precedenceReason: centralFare.demandSurge.precedenceReason || centralFare.demandSurge.tierLabel,
      appliedOverrideId: matchedOverride?.id,
    },
    tollAmount,
    stateTaxAmount,
    baseVehicleFare,
    addOnTotal: req.addOnTotal ?? 0,
    finalFare,
    tokenAmount,
    balanceAmount,
    configVersion: centralFare.configVersion,
    demandSurge: centralFare.demandSurge,
    taxBreakdown: syncedTaxBreakdown,
    calcResult,
    includedCharges: syncedCharges.included,
    excludedCharges: syncedCharges.excluded,
  };
}

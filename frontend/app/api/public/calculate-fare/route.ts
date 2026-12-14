import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { MasterFareInput } from '@/lib/pricing/engine';
import { validateAndNormalizeVehicleCategory } from '@/lib/pricing';
import { validateAndComputeAddOns } from '@/lib/pricing/add-ons';
import { loadCentralFareState } from '@/lib/pricing/config-store';
import { calculateAuthoritativeFare } from '@/lib/pricing/master-fare-engine';
import type { DemandSurgeResult, TaxAndPaymentBreakdown } from '@/lib/pricing/demand-surge';

export interface PublicQuotationDTO {
  success: boolean;
  isFareOnRequest: boolean;
  message?: string;
  fare?: {
    serviceType: string;
    categoryId: string;
    actualKm: number;
    guaranteedMinKm: number;
    billableKm: number;
    includedKm: number;
    extraKm: number;
    numberOfDays: number;
    numberOfNights: number;
    baseFare: number;
    distanceCharge: number;
    driverAllowance: number;
    nightCharge: number;
    dynamicSurgeAmount: number;
    automaticFare: number;
    customerPayable: number;
    tokenAmount: number;
    balanceAmount: number;
    pricingMode: string;
    includedCharges: string[];
    excludedCharges: string[];
    calculatedAt: string;
    baseVehicleFare?: number;
    addOns?: Array<{ id: string; name: string; price: number; disclaimer: string }>;
    addOnTotal?: number;
    configVersion?: string;
    demandSurge?: DemandSurgeResult;
    taxBreakdown?: TaxAndPaymentBreakdown;
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      serviceType,
      categoryId,
      variantId,
      routeId,
      airportLocationId,
      cityZoneLocationId,
      packageId,
      stops = [],
      actualDistanceKm = 0,
      durationHours = 0,
      numberOfDays = 1,
      numberOfNights = 0,
      pickupDateTime,
      fuelTypePreference,
      selectedAddOns = [],
      origin,
      destination,
      pickupAddress,
      dropAddress,
    } = body as Partial<MasterFareInput> & {
      stops?: string[];
      selectedAddOns?: string[];
      origin?: string;
      destination?: string;
      pickupAddress?: string;
      dropAddress?: string;
    };

    // 1. Basic input validation
    if (!serviceType || !categoryId) {
      return NextResponse.json(
        { success: false, isFareOnRequest: true, message: 'Missing required parameters (serviceType, categoryId).' },
        { status: 400 }
      );
    }

    // Strict vehicle category validation
    const vehicleValidation = validateAndNormalizeVehicleCategory(categoryId);
    if (!vehicleValidation.isValid || !vehicleValidation.normalizedCategory) {
      return NextResponse.json(
        { success: false, isFareOnRequest: true, message: vehicleValidation.error || 'Invalid vehicle category.' },
        { status: 400 }
      );
    }

    // Strict group vehicle online quotation block (Requires manual quotation)
    if (vehicleValidation.requiresManualQuote || !vehicleValidation.isOnlineBookingPermitted) {
      return NextResponse.json(
        {
          success: false,
          code: 'GROUP_VEHICLE_QUOTE_REQUIRED',
          isFareOnRequest: true,
          message:
            vehicleValidation.quoteRequiredMessage ||
            'Group vehicles (Tempo Traveller, Force Urbania, and Luxury Buses) require manual quotation and dispatch confirmation. Please contact our 24x7 desk via Call (+91 7310651940) or WhatsApp (+91 8595066033).',
          contact: {
            phone: '7310651940',
            phoneDisplay: '+91 7310651940',
            whatsapp: '8595066033',
            whatsappUrl: 'https://wa.me/918595066033',
          },
        },
        { status: 400 }
      );
    }
    const normalizedCategory = vehicleValidation.normalizedCategory;

    // Server-side validation of chargeable add-ons
    const addOnValidation = validateAndComputeAddOns(selectedAddOns, categoryId);
    if (addOnValidation.errors.length > 0) {
      return NextResponse.json(
        {
          success: false,
          isFareOnRequest: true,
          message: addOnValidation.errors.join(' '),
        },
        { status: 400 }
      );
    }

    // Validate serviceType
    const validServiceTypes = ['one_way', 'round_trip', 'local_rental', 'airport_transfer', 'railway_transfer'];
    if (!validServiceTypes.includes(serviceType)) {
      return NextResponse.json(
        { success: false, isFareOnRequest: true, message: `Invalid serviceType '${serviceType}'. Must be one of: ${validServiceTypes.join(', ')}.` },
        { status: 400 }
      );
    }

    // Validate dates if provided
    if (pickupDateTime && isNaN(Date.parse(pickupDateTime))) {
      return NextResponse.json(
        { success: false, isFareOnRequest: true, message: 'Invalid pickupDateTime format.' },
        { status: 400 }
      );
    }

    const supabase = await supabaseServer();
    const fareState = await loadCentralFareState();
    if (!fareState.dbPersistent && process.env.ALLOW_MEMORY_FARE_FALLBACK !== 'true') {
      return NextResponse.json(
        {
          success: false,
          code: 'FARE_CONFIG_UNAVAILABLE',
          isFareOnRequest: true,
          message: fareState.persistenceBlocker || 'Authoritative fare configuration is unavailable.',
        },
        { status: 503 }
      );
    }
    const centralConfig = fareState.activeConfig;

    // 2. Fetch active rules from database
    const [
      { data: oneWayRules },
      { data: roundTripRules },
      { data: localPackages },
      { data: airportTransfers },
      { data: dynamicRules },
    ] = await Promise.all([
      supabase.from('pricing_one_way').select('*').eq('is_active', true),
      supabase.from('pricing_round_trip').select('*').eq('is_active', true),
      supabase.from('pricing_local_packages').select('*').eq('is_active', true),
      supabase.from('pricing_airport_transfers').select('*').eq('is_active', true),
      supabase.from('dynamic_pricing_rules').select('*').eq('is_active', true).order('priority', { ascending: false }),
    ]);

    // 3. Calculate fare using ONE authoritative master engine
    const authFare = calculateAuthoritativeFare({
      serviceType: serviceType as 'one_way' | 'round_trip' | 'local_rental' | 'airport_transfer' | 'railway_transfer',
      categoryId,
      variantId,
      routeId,
      airportLocationId,
      cityZoneLocationId,
      packageId,
      actualDistanceKm: Number(actualDistanceKm) || 0,
      durationHours: Number(durationHours) || 0,
      numberOfDays: Number(numberOfDays) || 1,
      numberOfNights: Number(numberOfNights) || 0,
      pickupDateTime,
      fuelTypePreference,
      origin,
      destination,
      pickupAddress,
      dropAddress,
      addOnTotal: addOnValidation.addOnTotal,
      centralConfig,
      dbRules: {
        localRentalSurge: centralConfig.localRentalSurge,
        oneWayRules: oneWayRules || [],
        roundTripRules: roundTripRules || [],
        localPackages: localPackages || [],
        airportTransfers: airportTransfers || [],
        dynamicRules: dynamicRules || [],
      },
    });

    if (!authFare.ok) {
      return NextResponse.json(
        {
          success: false,
          code: authFare.code,
          isFareOnRequest: true,
          message: authFare.error || 'Fare calculation unavailable.',
        },
        { status: 400 }
      );
    }

    const { calcResult, demandSurge, taxBreakdown } = authFare;

    const quotation: PublicQuotationDTO = {
      success: true,
      isFareOnRequest: false,
      fare: {
        serviceType: calcResult.serviceType,
        categoryId: calcResult.categoryId,
        actualKm: calcResult.actualKm,
        guaranteedMinKm: calcResult.guaranteedMinKm,
        billableKm: calcResult.billableKm,
        includedKm: calcResult.includedKm,
        extraKm: calcResult.extraKm,
        numberOfDays: calcResult.numberOfDays,
        numberOfNights: calcResult.numberOfNights,
        baseFare: calcResult.baseFare,
        distanceCharge: calcResult.distanceCharge,
        driverAllowance: calcResult.driverAllowance,
        nightCharge: calcResult.nightCharge,
        dynamicSurgeAmount: calcResult.dynamicSurgeAmount + demandSurge.surgeAmount,
        automaticFare: calcResult.automaticFare + addOnValidation.addOnTotal,
        customerPayable: authFare.finalFare,
        tokenAmount: authFare.tokenAmount,
        balanceAmount: authFare.balanceAmount,
        pricingMode: calcResult.pricingMode,
        includedCharges: authFare.includedCharges,
        excludedCharges: authFare.excludedCharges,
        calculatedAt: calcResult.calculationTimestamp,
        baseVehicleFare: authFare.baseVehicleFare,
        addOns: addOnValidation.validAddOns.map((a) => ({
          id: a.id,
          name: a.name,
          price: a.price,
          disclaimer: a.disclaimer,
        })),
        addOnTotal: addOnValidation.addOnTotal,
        configVersion: authFare.configVersion,
        demandSurge,
        taxBreakdown,
      },
    };

    return NextResponse.json(quotation, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (error: unknown) {
    console.error('Calculate Fare API Error:', error);
    return NextResponse.json(
      { success: false, isFareOnRequest: true, message: 'Internal server error while calculating fare.' },
      { status: 500 }
    );
  }
}

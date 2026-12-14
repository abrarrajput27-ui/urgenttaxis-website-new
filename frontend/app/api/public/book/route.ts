import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { validateAndNormalizeVehicleCategory } from '@/lib/pricing';
import { validateAndComputeAddOns } from '@/lib/pricing/add-ons';
import { loadCentralFareState } from '@/lib/pricing/config-store';
import { calculateAuthoritativeFare } from '@/lib/pricing/master-fare-engine';
import { sendBookingConfirmationEmail } from '@/lib/email/booking-mailer';
import { cancelPendingRecoveryForVisitor } from '@/lib/visitor-intelligence/server';
import { randomBytes } from 'crypto';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      serviceType,
      categoryId,
      routeId,
      airportLocationId,
      cityZoneLocationId,
      packageId,
      pickupAddress,
      dropAddress,
      travelDateTime,
      returnDateTime,
      returnDate,
      returnTime,
      finalDropAddress,
      outboundDistanceKm,
      returnDistanceKm,
      actualDistanceKm = 0,
      actualTotalDistanceKm,
      billableKm,
      estimatedFinalArrival,
      calculatedBaseFare,
      durationHours = 0,
      numberOfDays = 1,
      numberOfNights = 0,
      passengerCount = 1,
      luggageCount = 0,
      specialInstructions,
      stops = [],
      selectedAddOns = [],
      
      // Customer Details
      customerFullName,
      customerPhone,
      customerEmail,
    } = body;

    // 1. Basic validation
    if (!serviceType || !categoryId || !pickupAddress || !travelDateTime || !customerFullName || !customerPhone) {
      return NextResponse.json({ success: false, message: 'Missing required fields' }, { status: 400 });
    }

    // Strict vehicle category validation
    const vehicleValidation = validateAndNormalizeVehicleCategory(categoryId);
    if (!vehicleValidation.isValid || !vehicleValidation.normalizedCategory) {
      return NextResponse.json(
        { success: false, message: vehicleValidation.error || 'Invalid vehicle category.' },
        { status: 400 }
      );
    }

    // Strict group vehicle online booking restriction (Requires manual quotation)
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
      return NextResponse.json({ success: false, message: addOnValidation.errors.join(' ') }, { status: 400 });
    }

    const numericPassengerCount = Number(passengerCount);
    if (isNaN(numericPassengerCount) || numericPassengerCount < 1) {
      return NextResponse.json({ success: false, message: 'Invalid passenger count' }, { status: 400 });
    }

    const numericDistance = Number(actualTotalDistanceKm) || Number(actualDistanceKm) || 0;
    if (isNaN(numericDistance) || numericDistance < 0) {
      return NextResponse.json({ success: false, message: 'Invalid distance' }, { status: 400 });
    }

    let adminClient: any;
    try {
      adminClient = supabaseAdmin();
    } catch (err: any) {
      console.warn('[BOOKING_API] Supabase admin client initialization failed:', err?.message || err);
      return NextResponse.json(
        {
          success: false,
          code: 'DATABASE_UNAVAILABLE',
          message: 'Booking database service is currently unavailable. Please contact our 24/7 dispatch desk or retry in a moment.',
        },
        { status: 503 }
      );
    }

    // 2. Load authoritative CentralFareConfig & active DB rules
    const fareState = await loadCentralFareState();
    if (!fareState.dbPersistent && process.env.ALLOW_MEMORY_FARE_FALLBACK !== 'true') {
      return NextResponse.json(
        {
          success: false,
          code: 'FARE_CONFIG_UNAVAILABLE',
          message: fareState.persistenceBlocker || 'Authoritative fare configuration is unavailable.',
        },
        { status: 503 }
      );
    }

    const [
      { data: oneWayRules },
      { data: roundTripRules },
      { data: localPackages },
      { data: airportTransfers },
      { data: dynamicRulesData },
    ] = await Promise.all([
      adminClient.from('pricing_one_way').select('*').eq('is_active', true),
      adminClient.from('pricing_round_trip').select('*').eq('is_active', true),
      adminClient.from('pricing_local_packages').select('*').eq('is_active', true),
      adminClient.from('pricing_airport_transfers').select('*').eq('is_active', true),
      adminClient.from('dynamic_pricing_rules').select('*').eq('is_active', true).order('priority', { ascending: false }),
    ]);

    const authFare = calculateAuthoritativeFare({
      serviceType,
      categoryId,
      routeId,
      airportLocationId,
      cityZoneLocationId,
      packageId,
      actualDistanceKm: numericDistance,
      durationHours: Number(durationHours) || 0,
      numberOfDays: Number(numberOfDays) || 1,
      numberOfNights: Number(numberOfNights) || 0,
      pickupDateTime: travelDateTime,
      pickupAddress,
      dropAddress,
      addOnTotal: addOnValidation.addOnTotal,
      centralConfig: fareState.activeConfig,
      dbRules: {
        oneWayRules: oneWayRules || [],
        roundTripRules: roundTripRules || [],
        localPackages: localPackages || [],
        airportTransfers: airportTransfers || [],
        dynamicRules: dynamicRulesData || [],
      },
    });

    if (!authFare.ok) {
      return NextResponse.json({ success: false, code: authFare.code, message: authFare.error || 'Fare calculation failed.' }, { status: 400 });
    }

    const calcResult = authFare.calcResult;
    const reqBaseFare = Number(calculatedBaseFare);
    if (reqBaseFare > 0 && Math.abs(reqBaseFare - calcResult.customerPayable) > 50) {
      console.warn(
        `[Pricing Guard] Client base fare (₹${reqBaseFare}) differs from authoritative server fare (₹${calcResult.customerPayable}) for route ${routeId || 'generic'} (${categoryId}). Enforcing server fare.`
      );
    }
    const baseVehicleFare = authFare.baseVehicleFare;
    const centralConfig = fareState.activeConfig;
    const centralFare = {
      demandSurge: authFare.demandSurge,
      taxBreakdown: authFare.taxBreakdown,
      customerPayable: authFare.finalFare,
      tokenAmount: authFare.tokenAmount,
      balanceAmount: authFare.balanceAmount,
    };
    const finalCustomerPayable = authFare.finalFare;
    const finalTokenAmount = authFare.tokenAmount;
    const finalBalanceAmount = authFare.balanceAmount;

    // 5. Handle Customer Record (Upsert using phone)
    let customerId = '';
    const { data: existingCustomer } = await adminClient.from('customers').select('id').eq('phone', customerPhone).maybeSingle();
    if (existingCustomer) {
      customerId = existingCustomer.id;
    } else {
      const { data: newCustomer, error: custError } = await adminClient.from('customers').insert({
        full_name: customerFullName,
        phone: customerPhone,
        email: customerEmail || null,
      }).select('id').single();
      if (custError || !newCustomer) return NextResponse.json({ success: false, message: 'Failed to create customer.' }, { status: 500 });
      customerId = newCustomer.id;
    }

    // 6. Generate Reference (12 hex chars for higher entropy)
    const istNow = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    const ddmmyyyy = `${String(istNow.getUTCDate()).padStart(2, '0')}${String(istNow.getUTCMonth() + 1).padStart(2, '0')}${istNow.getUTCFullYear()}`;
    const tripTagMap: Record<string, string> = {
      one_way: 'OW',
      round_trip: 'RT',
      airport_transfer: 'AT',
      railway_transfer: 'RL',
      local_rental: 'HR',
    };
    const tripTag = tripTagMap[serviceType] || 'OW';
    const { count: todayCount } = await supabase
      .from('bookings')
      .select('id', { count: 'exact', head: true })
      .like('booking_reference', `UT-%-${ddmmyyyy}`);
    const nextSeq = String((todayCount ?? 0) + 1).padStart(3, '0');
    const bookingReference = `UT-${tripTag}-${nextSeq}-${ddmmyyyy}`;

    // Resolve Category ID to valid UUID if slug or non-UUID passed
    let resolvedCategoryUuid = categoryId;
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!UUID_REGEX.test(categoryId)) {
      const { data: catData } = await adminClient
        .from('vehicle_categories')
        .select('id')
        .or(`slug.eq.${categoryId},name.ilike.%${categoryId}%`)
        .maybeSingle();
      if (catData?.id) {
        resolvedCategoryUuid = catData.id;
      } else {
        const SLUG_TO_UUID: Record<string, string> = {
          'sedan': 'b8f8e608-491d-4c7c-847d-14456fb41696',
          'cat-sedan': 'b8f8e608-491d-4c7c-847d-14456fb41696',
          'dzire': 'b8f8e608-491d-4c7c-847d-14456fb41696',
          'etios': 'b8f8e608-491d-4c7c-847d-14456fb41696',
          'suv-muv': '1550e012-7d85-4829-b912-1f0e2cf99d84',
          'cat-suv': '1550e012-7d85-4829-b912-1f0e2cf99d84',
          'suv': '1550e012-7d85-4829-b912-1f0e2cf99d84',
          'muv': '1550e012-7d85-4829-b912-1f0e2cf99d84',
          'mpv': '1550e012-7d85-4829-b912-1f0e2cf99d84',
          'ertiga': '1550e012-7d85-4829-b912-1f0e2cf99d84',
          'carens': '1550e012-7d85-4829-b912-1f0e2cf99d84',
          'innova': '1550e012-7d85-4829-b912-1f0e2cf99d84',
          'cat-innova': '1550e012-7d85-4829-b912-1f0e2cf99d84',
          'toyota-innova': '1550e012-7d85-4829-b912-1f0e2cf99d84',
          'executive-suv': '833d9fb3-65b6-4846-8a9d-44ba6ace6942',
          'cat-exec-suv': '833d9fb3-65b6-4846-8a9d-44ba6ace6942',
          'crysta': '833d9fb3-65b6-4846-8a9d-44ba6ace6942',
          'innova-crysta': '833d9fb3-65b6-4846-8a9d-44ba6ace6942',
          'innova_crysta': '833d9fb3-65b6-4846-8a9d-44ba6ace6942',
          'hatchback': '9e1014d2-71de-43cf-9b73-128773002872',
          'cat-hatchback': '9e1014d2-71de-43cf-9b73-128773002872',
          'wagonr': '9e1014d2-71de-43cf-9b73-128773002872',
          'swift': '9e1014d2-71de-43cf-9b73-128773002872',
          'tempo': '1550e012-7d85-4829-b912-1f0e2cf99d84',
          'urbania': '833d9fb3-65b6-4846-8a9d-44ba6ace6942',
          'bus': '1550e012-7d85-4829-b912-1f0e2cf99d84',
        };
        const mappedUuid = SLUG_TO_UUID[categoryId.toLowerCase().trim()] || SLUG_TO_UUID[normalizedCategory];
        if (!mappedUuid) {
          return NextResponse.json(
            { success: false, message: `Vehicle category '${categoryId}' could not be resolved to a valid fleet record.` },
            { status: 400 }
          );
        }
        resolvedCategoryUuid = mappedUuid;
      }
    }

    // 7. Insert Booking
    // Format special instructions including intermediate stops and add-ons
    const stopDetails = Array.isArray(stops) && stops.length > 0 ? `Stops: ${stops.join(' ➔ ')}` : '';
    const addOnDetails = addOnValidation.validAddOns.length > 0
      ? `[ADD-ONS: ${addOnValidation.validAddOns.map(a => `${a.name} (₹${a.price})`).join(', ')}]`
      : '';
    const instructionParts = [specialInstructions?.trim(), stopDetails, addOnDetails].filter(Boolean);
    const finalInstructions = instructionParts.length > 0 ? instructionParts.join(' | ') : null;

    // Map serviceType to valid database trip_type_enum ('one_way', 'round_trip', 'local', 'airport')
    const dbTripType =
      serviceType === 'local_rental' || serviceType === 'local' ? 'local' :
      serviceType === 'airport_transfer' || serviceType === 'airport' ? 'airport' :
      serviceType === 'round_trip' ? 'round_trip' : 'one_way';

    const { data: booking, error: bookingError } = await adminClient.from('bookings').insert({
      booking_reference: bookingReference,
      customer_id: customerId,
      category_id: resolvedCategoryUuid,
      trip_type: dbTripType,
      pickup_address: pickupAddress,
      drop_address: (serviceType === 'local_rental' || serviceType === 'local') ? null : (dropAddress || null),
      pickup_datetime: travelDateTime,
      return_datetime: returnDateTime || null,
      passenger_count: numericPassengerCount,
      luggage_count: luggageCount ? Number(luggageCount) : 0,
      special_instructions: finalInstructions,
      status: 'pending',
      payment_status: 'unpaid',
      booking_source: 'public_website',
    }).select('id').single();

    if (bookingError || !booking) {
      console.error('Failed to create booking in DB:', bookingError);
      return NextResponse.json({ success: false, message: 'Failed to create booking record.' }, { status: 500 });
    }

    // 8. Freeze Fare Snapshot with Authoritative Financial Calculations
    const snapshotPayload = {
      booking_id: booking.id,
      automatic_fare: calcResult.automaticFare + addOnValidation.addOnTotal,
      manual_override_fare: null,
      final_fare: finalCustomerPayable,
      base_fare: calcResult.baseFare,
      included_km: calcResult.includedKm,
      extra_km_rate: calcResult.extraKmRate,
      toll_tax: calcResult.charges?.find((c: any) => c.id === 'toll_tax')?.amount || 0,
      state_tax: calcResult.charges?.find((c: any) => c.id === 'state_tax')?.amount || 0,
      customer_payable: finalCustomerPayable,
      token_amount: finalTokenAmount,
      balance_amount: finalBalanceAmount,
      breakdown_json: {
        ...calcResult,
        baseVehicleFare,
        serviceType,
        pickupAddress,
        dropAddress,
        returnDate: returnDate || (returnDateTime ? returnDateTime.split('T')[0] : null),
        returnTime: returnTime || (returnDateTime ? returnDateTime.split('T')[1]?.slice(0, 5) : null),
        finalDropAddress: finalDropAddress || pickupAddress,
        outboundDistanceKm: Number(outboundDistanceKm) || Math.round(numericDistance / 2),
        returnDistanceKm: Number(returnDistanceKm) || Math.round(numericDistance / 2),
        actualTotalDistanceKm: Number(actualTotalDistanceKm) || numericDistance,
        actualDistanceKm: Number(actualDistanceKm) || numericDistance,
        billableKm: Number(billableKm) || calcResult.billableKm || Math.max(numericDistance, Number(numberOfDays) * 250),
        tripDays: Number(numberOfDays) || 1,
        vehicleRate: calcResult.ratePerKm || calcResult.extraKmRate || authFare.applicableBaseRate || 12,
        distanceFare: (Number(billableKm) || calcResult.billableKm || Math.max(numericDistance, Number(numberOfDays) * 250)) * (calcResult.ratePerKm || calcResult.extraKmRate || authFare.applicableBaseRate || 12),
        driverAllowance: calcResult.driverAllowance || 0,
        estimatedFinalArrival: estimatedFinalArrival || null,
        customerFullName,
        customerPhone,
        customerEmail,
        addOns: addOnValidation.validAddOns.map((a) => ({
          id: a.id,
          name: a.name,
          price: a.price,
          disclaimer: a.disclaimer,
        })),
        addOnTotal: addOnValidation.addOnTotal,
        customerPayable: finalCustomerPayable,
        tokenAmount: finalTokenAmount,
        balanceAmount: finalBalanceAmount,
        configVersion: centralFare.configVersion,
        demandSurge: centralFare.demandSurge,
        taxBreakdown: centralFare.taxBreakdown,
        intermediateStops: Array.isArray(stops) ? stops : [],
      } as any,
    };

    const { error: snapError } = await adminClient.from('fare_snapshots').insert(snapshotPayload);
    if (snapError) {
      console.error('Failed to save snapshot:', snapError);
      // Rollback booking if snapshot fails to ensure atomicity
      await adminClient.from('bookings').delete().eq('id', booking.id);
      return NextResponse.json({ success: false, message: 'Failed to freeze fare snapshot. Booking aborted to ensure consistency.' }, { status: 500 });
    }

    // 9. Dispatch Transactional Confirmation Email (Non-blocking, never fails booking)
    const categoryName = vehicleValidation.displayName || 'Commercial AC Cab';
    sendBookingConfirmationEmail(bookingReference, {
      bookingId: booking.id,
      customerId: customerId,
      customerName: customerFullName,
      customerEmail: customerEmail || null,
      customerPhone: customerPhone,
      serviceType,
      pickupAddress,
      dropAddress,
      intermediateStops: Array.isArray(stops) ? stops : [],
      travelDateTime,
      returnDateTime,
      vehicleName: categoryName,
      baseFare: baseVehicleFare,
      addOns: addOnValidation.validAddOns.map((a) => ({ name: a.name, price: a.price })),
      addOnTotal: addOnValidation.addOnTotal,
      customerPayable: finalCustomerPayable,
      tokenAmount: finalTokenAmount,
      balanceAmount: finalBalanceAmount,
      bookingStatus: 'pending',
      paymentStatus: 'unpaid',
    }).catch((emailErr) => {
      console.warn('[BOOKING_EMAIL_ERROR] Asynchronous email failure (non-blocking):', emailErr);
    });

    // Non-blocking: cancel any pending abandoned-booking recovery for this customer
    cancelPendingRecoveryForVisitor({
      customerId,
      reason: 'cancelled_converted',
      detail: `Booking ${bookingReference} completed`,
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      bookingReference,
      bookingId: booking.id,
      payable: finalCustomerPayable,
      token: finalTokenAmount,
    });

  } catch (error: unknown) {
    console.error('Booking API Error:', error);
    const errMsg = error instanceof Error ? error.message : String(error);
    const isDbUnavailable =
      errMsg.includes('fetch failed') ||
      errMsg.includes('Database') ||
      errMsg.includes('Supabase') ||
      errMsg.includes('ECONNREFUSED') ||
      errMsg.includes('ETIMEDOUT') ||
      errMsg.includes('network') ||
      (error instanceof Error && error.name === 'AbortError');

    if (isDbUnavailable) {
      return NextResponse.json(
        {
          success: false,
          code: 'DATABASE_UNAVAILABLE',
          message: 'Booking database service is currently unavailable. Please contact our 24/7 dispatch desk or retry in a moment.',
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ success: false, message: 'Internal Server Error' }, { status: 500 });
  }
}

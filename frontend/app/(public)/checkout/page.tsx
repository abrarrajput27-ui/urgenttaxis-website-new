'use client';

/**
 * Authentic MakeMyTrip (MMT) Style Trip & Passenger Details Page
 * 
 * OWNER & USER MANDATES:
 * 1. "TRIP AND PASSENGER DETAILS PAGE KO SAME MMT STYLE ME BANAO"
 * 2. "AUR HEADER AUR USKE BICH BANE HUE GAP KO KHATAM KARO" (Eliminate the awkward header gap)
 * 3. "AUR USME HO RAHE ERRORS KO KHATAM KARO BILKUL ACCURATE INFORMATION AANI CHAHIYE" (Zero errors, accurate data)
 */

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { trackVisitorEvent } from '@/lib/visitor-intelligence/client';
import Link from 'next/link';
import Image from 'next/image';
import {
  FaMapMarkerAlt,
  FaCalendarAlt,
  FaClock,
  FaRoad,
  FaShieldAlt,
  FaCheckCircle,
  FaUser,
  FaPhoneAlt,
  FaEnvelope,
  FaSuitcase,
  FaSnowflake,
  FaUserFriends,
  FaArrowRight,
  FaWhatsapp,
  FaLock,
  FaCarSide,
  FaInfoCircle,
  FaChevronRight,
} from 'react-icons/fa';
import { SITE_CONFIG } from '@/lib/seo';
import { generateWhatsAppLink } from '@/lib/whatsapp';
import { BOOKING_ADDONS, isAddOnSupported } from '@/lib/pricing/add-ons';
import { resolveAccurateRoute } from '@/lib/distance-resolver';
import { calculateAdvanceToken, isGroupVehicleCategory, calculateLocalRentalFare, LOCAL_RENTAL_CONFIG, HourlyRentalPackageId, calculateRoundTripFare, calculateOneWayAllInclusiveFare, getActiveCentralConfig } from '@/lib/pricing';
import { evaluateDemandSurge } from '@/lib/pricing/demand-surge';
import { trackBookingCompleted } from '@/lib/analytics';
import { formatTime12Hour, formatDateReadable, calculateRoundTripDays, calculateReturnTimeline, getAvailableTimeSlots } from '@/lib/date-utils';

// Vehicle Display Profiles
const VEHICLE_INFO: Record<string, { name: string; models: string; seats: string; bags: string; image: string; perKm: string; baseRate: number }> = {
  hatchback: { name: 'Hatchback', models: 'Maruti WagonR, Swift, Celerio', seats: '4 Seats', bags: '2 Bags', image: '/fleet-brand/Hatchback.webp', perKm: '₹12/km', baseRate: 12 },
  sedan: { name: 'Sedan', models: 'Maruti Dzire, Toyota Etios, Honda Amaze', seats: '4 Seats', bags: '3 Bags', image: '/fleet-brand/dzire.webp', perKm: '₹14/km', baseRate: 14 },
  ertiga: { name: 'Maruti Ertiga', models: 'Maruti Ertiga 6-Seater AC', seats: '6 Seats', bags: '4 Bags', image: '/fleet-brand/Ertiga.webp', perKm: '₹16/km', baseRate: 16 },
  'suv-muv': { name: 'SUV / MUV', models: 'Renault Triber, Kia Carens, Bolero (SUV / MPV)', seats: '6/7 Seats', bags: '4 Bags', image: '/fleet-brand/Ertiga.webp', perKm: '₹16/km', baseRate: 16 },
  innova: { name: 'Toyota Innova', models: 'Toyota Innova 7-Seater Classic', seats: '7 Seats', bags: '5 Bags', image: '/fleet-brand/Innova Crysta.webp', perKm: '₹20/km', baseRate: 20 },
  'executive-suv': { name: 'Innova Crysta', models: 'Toyota Innova Crysta, Hycross', seats: '7 Seats', bags: '5 Bags', image: '/fleet-brand/Innova Crysta.webp', perKm: '₹24/km', baseRate: 24 },
  tempo: { name: 'Tempo Traveller', models: 'Force Traveller 12-26 Seater', seats: '12-26 Seats', bags: '15 Bags', image: '/fleet-brand/Tempo Traveller.webp', perKm: '₹26/km', baseRate: 26 },
  urbania: { name: 'Force Urbania', models: 'Force Urbania Luxury (12 / 16 Seater)', seats: '12-16 Seats', bags: '14 Bags', image: '/fleet-brand/Urbania.webp', perKm: '₹32/km', baseRate: 32 },
  bus: { name: 'Luxury Bus / Coach', models: '27 Seater Minibus / 45 Seater Volvo', seats: '27-45 Seats', bags: '45 Bags', image: '/fleet-brand/volvo bus.webp', perKm: '₹48/km', baseRate: 48 },
};

function CheckoutContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  // Read URL query parameters
  const serviceType = searchParams.get('serviceType') || 'one_way';
  const categoryId = searchParams.get('categoryId') || 'sedan';
  const routeId = searchParams.get('routeId') || '';
  const isRental = serviceType === 'local_rental';
  const pickupCity = searchParams.get('pickup') || searchParams.get('origin') || searchParams.get('city') || 'Ghaziabad, Uttar Pradesh';
  const rawDrop = searchParams.get('drop') || searchParams.get('destination') || '';
  const dropCity = isRental ? '' : (rawDrop || 'Nainital, Uttarakhand');
  const packageId = (searchParams.get('packageId') as HourlyRentalPackageId) || '8h80km';
  const passedFare = Number(searchParams.get('fare') || searchParams.get('estimatedFare') || 0);
  const rawDate = searchParams.get('date') || searchParams.get('pickupDate') || '';
  const rawTime = searchParams.get('time') || searchParams.get('pickupTime') || '09:00';
  const rawReturnDate = searchParams.get('returnDate') || searchParams.get('return_date') || '';
  const rawReturnTime = searchParams.get('returnTime') || '23:59';
  const rawFinalDrop = searchParams.get('finalDrop') || pickupCity;
  const rawOutboundKm = Number(searchParams.get('outboundKm') || 0);
  const rawReturnKm = Number(searchParams.get('returnKm') || 0);
  const initialKm = Number(searchParams.get('km') || searchParams.get('distanceKm') || 0);

  const rawStops = searchParams.get('stops') || '';
  const stops = rawStops ? rawStops.split('|').map((s) => s.trim()).filter(Boolean) : [];
  const rawAddOns = searchParams.get('addOns') || '';
  const initialAddOns = rawAddOns.split(',').map((s) => s.trim()).filter(Boolean);

  // Form State
  const [customerTitle, setCustomerTitle] = useState('Mr.');
  const [customerFullName, setCustomerFullName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [pickupAddressDetail, setPickupAddressDetail] = useState('');
  const [dropAddressDetail, setDropAddressDetail] = useState('');
  const [returnTime, setReturnTime] = useState(rawReturnTime);
  const [finalDropAddressDetail, setFinalDropAddressDetail] = useState('');
  const [isCustomReturnDrop, setIsCustomReturnDrop] = useState(rawFinalDrop.trim().toLowerCase() !== pickupCity.trim().toLowerCase());
  const [finalDropCity, setFinalDropCity] = useState(rawFinalDrop);
  const [passengerCount, setPassengerCount] = useState(1);
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [selectedAddOns, setSelectedAddOns] = useState<string[]>(initialAddOns);
  const [kycDocType, setKycDocType] = useState('AADHAAR');
  const [kycFile, setKycFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Server fare verification state
  const [serverFare, setServerFare] = useState<any>(null);
  const [isVerifyingServer, setIsVerifyingServer] = useState(true);

  // Vehicle Profile
  const vehicle = useMemo(() => {
    const key = categoryId.toLowerCase();
    if (VEHICLE_INFO[key]) return VEHICLE_INFO[key];
    if (key.includes('crysta') || key.includes('exec')) return VEHICLE_INFO['executive-suv'];
    if (key.includes('ertiga')) return VEHICLE_INFO['ertiga'];
    if (key.includes('suv') || key.includes('muv')) return VEHICLE_INFO['suv-muv'];
    if (key.includes('innova')) return VEHICLE_INFO['innova'];
    if (key.includes('tempo')) return VEHICLE_INFO['tempo'];
    if (key.includes('urbania')) return VEHICLE_INFO['urbania'];
    if (key.includes('bus')) return VEHICLE_INFO['bus'];
    if (key.includes('hatch')) return VEHICLE_INFO['hatchback'];
    return VEHICLE_INFO['sedan'];
  }, [categoryId]);

  // Group vehicle detection (Blocks automated online booking and requires manual quotation)
  const isGroupVehicle = useMemo(() => {
    return isGroupVehicleCategory(categoryId);
  }, [categoryId]);

  // Effective Doorstep Pickup & Drop Address Resolution (Dynamic Real-time Recalculation)
  const effectivePickup = useMemo(() => {
    const detail = pickupAddressDetail.trim();
    if (!detail) return pickupCity;
    const cleanCity = pickupCity.split(',')[0].trim();
    return detail.toLowerCase().includes(cleanCity.toLowerCase())
      ? detail
      : `${detail}, ${pickupCity}`;
  }, [pickupAddressDetail, pickupCity]);

  const effectiveDrop = useMemo(() => {
    if (isRental) return '';
    const detail = dropAddressDetail.trim();
    if (!detail) return dropCity;
    const cleanCity = dropCity.split(',')[0].trim();
    return detail.toLowerCase().includes(cleanCity.toLowerCase())
      ? detail
      : `${detail}, ${dropCity}`;
  }, [dropAddressDetail, dropCity, isRental]);

  const effectiveFinalDrop = useMemo(() => {
    if (serviceType !== 'round_trip') return '';
    const baseCity = isCustomReturnDrop ? (finalDropCity || pickupCity) : pickupCity;
    const detail = finalDropAddressDetail.trim();
    if (!detail) return baseCity;
    const cleanCity = baseCity.split(',')[0].trim();
    return detail.toLowerCase().includes(cleanCity.toLowerCase())
      ? detail
      : `${detail}, ${baseCity}`;
  }, [finalDropAddressDetail, finalDropCity, isCustomReturnDrop, pickupCity, serviceType]);

  // Accurate Highway Distance & Travel Duration (Auto updates when specific address is entered)
  const routeData = useMemo(() => {
    if (isRental) {
      const pkg = LOCAL_RENTAL_CONFIG.sedan[packageId] || LOCAL_RENTAL_CONFIG.sedan['8h80km'];
      return {
        origin: effectivePickup,
        destination: `${pkg.hours} Hours / ${pkg.km} KM Local City Package`,
        distanceKm: pkg.km,
        durationMinutes: pkg.hours * 60,
        durationText: `${pkg.hours} Hours Package`,
        isHillRoute: false,
        isFromMasterData: true,
      };
    }
    return resolveAccurateRoute(
      effectivePickup,
      effectiveDrop,
      serviceType === 'round_trip' ? rawOutboundKm : initialKm
    );
  }, [effectivePickup, effectiveDrop, initialKm, rawOutboundKm, serviceType, isRental, packageId]);

  // Outbound and Return Road Distances
  const outboundDistanceKm = useMemo(() => {
    if (rawOutboundKm > 0 && !pickupAddressDetail && !dropAddressDetail) return rawOutboundKm;
    return routeData.distanceKm;
  }, [rawOutboundKm, routeData.distanceKm, pickupAddressDetail, dropAddressDetail]);

  const returnDistanceKm = useMemo(() => {
    if (serviceType !== 'round_trip') return outboundDistanceKm;
    if (rawReturnKm > 0 && !dropAddressDetail && !finalDropAddressDetail && !isCustomReturnDrop) {
      return rawReturnKm;
    }
    if (effectiveFinalDrop && effectiveFinalDrop.trim().toLowerCase() !== effectivePickup.trim().toLowerCase()) {
      return resolveAccurateRoute(effectiveDrop, effectiveFinalDrop).distanceKm;
    }
    return outboundDistanceKm;
  }, [serviceType, rawReturnKm, dropAddressDetail, finalDropAddressDetail, isCustomReturnDrop, effectiveFinalDrop, effectivePickup, effectiveDrop, outboundDistanceKm]);

  const actualRoundTripKm = useMemo(() => {
    return outboundDistanceKm + returnDistanceKm;
  }, [outboundDistanceKm, returnDistanceKm]);

  // Formatted Date & Time (Accurate string representation without timezone skew)
  const formattedDate = useMemo(() => {
    return formatDateReadable(rawDate);
  }, [rawDate]);

  const formattedReturnDate = useMemo(() => {
    return rawReturnDate ? formatDateReadable(rawReturnDate) : '';
  }, [rawReturnDate]);

  const formattedTime = useMemo(() => {
    return formatTime12Hour(rawTime);
  }, [rawTime]);

  const formattedReturnTime = useMemo(() => {
    return formatTime12Hour(returnTime);
  }, [returnTime]);

  // Return timeline and calendar days
  const roundTripTimeline = useMemo(() => {
    if (serviceType !== 'round_trip' || !rawDate || !rawReturnDate) return null;
    return calculateReturnTimeline({
      pickupDate: rawDate,
      pickupTime: rawTime,
      returnDate: rawReturnDate,
      returnTime,
      returnDistanceKm,
    });
  }, [serviceType, rawDate, rawTime, rawReturnDate, returnTime, returnDistanceKm]);

  const tripDays = useMemo(() => {
    const urlDays = Number(searchParams.get('days') || 0);
    if (urlDays > 0) return urlDays;
    if (serviceType !== 'round_trip') return 1;
    return roundTripTimeline?.tripDays || 1;
  }, [serviceType, searchParams, roundTripTimeline]);

  // Guaranteed Authoritative Base Fare & Breakdown Calculation
  const calculatedFare = useMemo(() => {
    const dist = routeData.distanceKm;
    let base = 0;
    let preSurgeBaseFare = 0;
    let surgePercent = 0;
    let surgeAmount = 0;
    let surgeLabel = '';
    let preAddOnTotal = 0;
    let tollAmount = 0;
    let stateTaxAmount = 0;
    let nightCharge = 0;
    let gstAmount = 0;
    let taxableBaseFare = 0;

    if (serviceType === 'local_rental') {
      const rentalQuote = calculateLocalRentalFare(packageId, categoryId, {
        pickup: effectivePickup,
        travelDate: rawDate,
      });
      base = rentalQuote.basePrice;
      preAddOnTotal = base;
      taxableBaseFare = base;
    } else if (serviceType === 'one_way') {
      const ow = calculateOneWayAllInclusiveFare({
        categoryId,
        distanceKm: dist,
        pickup: effectivePickup,
        drop: effectiveDrop,
        pickupTime: rawTime,
        travelDate: rawDate,
        masterSedanFare: routeData.sedanFare,
        masterErtigaFare: routeData.ertigaFare,
        masterCrystaFare: routeData.crystaFare,
      });
      base = ow.baseFare;
      preSurgeBaseFare = ow.preSurgeBaseFare ?? ow.baseFare;
      surgePercent = ow.surgePercent ?? 0;
      surgeAmount = ow.surgeAmount ?? 0;
      surgeLabel = ow.surgeLabel ?? '';
      tollAmount = ow.tollAmount;
      stateTaxAmount = ow.stateTaxAmount;
      nightCharge = ow.nightCharge;
      gstAmount = ow.gstAmount;
      preAddOnTotal = ow.totalFare;
      taxableBaseFare = ow.baseFare;
    } else if (serviceType === 'round_trip') {
      const rt = calculateRoundTripFare({
        pickupDate: rawDate,
        pickupTime: rawTime,
        pickupLocation: effectivePickup,
        destinationLocation: effectiveDrop,
        returnDate: rawReturnDate,
        returnTime,
        finalDropLocation: effectiveFinalDrop,
        outboundDistanceKm,
        returnDistanceKm,
        actualTotalDistanceKm: actualRoundTripKm,
        numberOfDays: tripDays,
        vehicleCategory: categoryId,
        vehicleRate: vehicle.baseRate,
      });
      base = rt.baseFare;
      preSurgeBaseFare = rt.preSurgeBaseFare ?? rt.baseFare;
      surgePercent = rt.surgePercent ?? 0;
      surgeAmount = rt.surgeAmount ?? 0;
      surgeLabel = rt.surgeLabel ?? '';
      nightCharge = rt.nightCharges;
      preAddOnTotal = rt.totalFare;
      taxableBaseFare = base;
    } else if (serviceType === 'airport_transfer') {
      const catLower = (categoryId || '').toLowerCase();
      const rawAirportBase = catLower.includes('hatch')
        ? 1200
        : catLower.includes('ertiga') || catLower.includes('suv')
          ? 1800
          : catLower.includes('crysta') || catLower.includes('exec')
            ? 2500
            : catLower.includes('innova')
              ? 2200
              : 1400;
      const airSurge = evaluateDemandSurge({
        baseFare: rawAirportBase,
        pickupLocation: effectivePickup,
        dropLocation: effectiveDrop,
        pickupDateTime: rawDate,
        serviceType: 'airport_transfer',
        config: getActiveCentralConfig(),
      });
      base = passedFare > 0 && !pickupAddressDetail && !dropAddressDetail
        ? passedFare
        : airSurge.regularFare;
      preSurgeBaseFare = rawAirportBase;
      surgePercent = airSurge.adjustmentPercent;
      surgeAmount = airSurge.surgeAmount;
      surgeLabel = airSurge.tierLabel;
      preAddOnTotal = base;
      gstAmount = Math.round((base * 0.05) / 1.05);
      taxableBaseFare = base - gstAmount;
    }

    // Add-ons total & list
    const validAddOnIds = selectedAddOns.filter((id) => isAddOnSupported(id as any, categoryId));
    const selectedAddOnsList = validAddOnIds.map((id) => BOOKING_ADDONS[id]).filter(Boolean);
    const addOnTotal = selectedAddOnsList.reduce((sum, item) => sum + (item.price || 300), 0);

    // Prefer authoritative server fare when returned by /api/public/calculate-fare
    if (serverFare && typeof serverFare.customerPayable === 'number' && serverFare.customerPayable > 0) {
      const srvTotal = serverFare.customerPayable;
      const srvToken = serverFare.tokenAmount ?? calculateAdvanceToken(srvTotal);
      const srvBalance = serverFare.balanceAmount ?? Math.max(0, srvTotal - srvToken);
      const srvSurge = serverFare.demandSurge;
      const srvGst = serverFare.taxBreakdown?.gstAmount ?? gstAmount;
      return {
        baseFare: serverFare.baseVehicleFare ?? base,
        preSurgeBaseFare: srvSurge?.originalBaseFare ?? (preSurgeBaseFare || base),
        surgePercent: srvSurge?.adjustmentPercent ?? surgePercent,
        surgeAmount: srvSurge?.surgeAmount ?? surgeAmount,
        surgeLabel: srvSurge?.tierLabel ?? surgeLabel,
        taxableBaseFare: serverFare.taxBreakdown?.discountedBaseFare ?? taxableBaseFare,
        tollAmount,
        stateTaxAmount,
        nightCharge: serverFare.nightCharge ?? nightCharge,
        gstAmount: srvGst,
        addOnTotal: serverFare.addOnTotal ?? addOnTotal,
        selectedAddOnsList,
        grandTotal: srvTotal,
        tokenAmount: srvToken,
        balanceAmount: srvBalance,
      };
    }

    const grandTotal = preAddOnTotal + addOnTotal;

    const token = calculateAdvanceToken(grandTotal);
    const balance = Math.max(0, grandTotal - token);

    return {
      baseFare: base,
      preSurgeBaseFare: preSurgeBaseFare || base,
      surgePercent,
      surgeAmount,
      surgeLabel,
      taxableBaseFare,
      tollAmount,
      stateTaxAmount,
      nightCharge,
      gstAmount,
      addOnTotal,
      selectedAddOnsList,
      grandTotal,
      tokenAmount: token,
      balanceAmount: balance,
    };
  }, [routeData, vehicle, serviceType, selectedAddOns, categoryId, packageId, effectivePickup, effectiveDrop, effectiveFinalDrop, rawDate, rawTime, rawReturnDate, returnTime, outboundDistanceKm, returnDistanceKm, actualRoundTripKm, tripDays, passedFare, pickupAddressDetail, dropAddressDetail, serverFare]);

  // Background server fare verification
  useEffect(() => {
    if (isGroupVehicle) {
      return;
    }
    let isCancelled = false;
    const travelDateTime = rawDate ? `${rawDate}T${rawTime}:00` : new Date().toISOString();

    fetch('/api/public/calculate-fare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        serviceType,
        categoryId,
        routeId,
        origin: effectivePickup,
        destination: effectiveDrop,
        pickupAddress: pickupAddressDetail.trim() ? `${pickupAddressDetail.trim()}, ${pickupCity}` : effectivePickup,
        dropAddress: dropAddressDetail.trim() ? `${dropAddressDetail.trim()}, ${dropCity}` : effectiveDrop,
        pickupDateTime: travelDateTime,
        actualDistanceKm: routeData.distanceKm,
        selectedAddOns,
      }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (!isCancelled && data.success && data.fare) {
          setServerFare(data.fare);
        }
      })
      .catch(() => {
        // Fallback calculation is 100% active and accurate
      })
      .finally(() => {
        if (!isCancelled) setIsVerifyingServer(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [serviceType, categoryId, routeId, rawDate, rawTime, routeData.distanceKm, selectedAddOns, isGroupVehicle]);

  // Form submission handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!customerFullName.trim()) {
      setError('Please enter passenger full name (as per Govt ID).');
      return;
    }

    const cleanPhone = customerPhone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }

    if (customerEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) {
      setError('Please enter a valid email address or leave it blank.');
      return;
    }

    if (kycFile) {
      const allowedTypes = ['image/jpeg', 'image/png', 'application/pdf'];
      if (!allowedTypes.includes(kycFile.type)) {
        setError('KYC file must be JPG, PNG, or PDF.');
        return;
      }
      if (kycFile.size > 5 * 1024 * 1024) {
        setError('KYC document file size must be under 5MB.');
        return;
      }
    }

    setIsSubmitting(true);

    const fullPickup = pickupAddressDetail.trim()
      ? `${pickupAddressDetail.trim()}, ${pickupCity}`
      : pickupCity;
    const fullDrop = isRental
      ? ''
      : dropAddressDetail.trim()
      ? `${dropAddressDetail.trim()}, ${dropCity}`
      : dropCity;

    const travelDateTime = rawDate ? `${rawDate}T${rawTime}:00` : new Date().toISOString();
    const returnDateTime = (serviceType === 'round_trip' && rawReturnDate) ? `${rawReturnDate}T${returnTime}:00` : null;

    try {
      const response = await fetch('/api/public/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceType,
          categoryId,
          routeId,
          packageId: isRental ? packageId : undefined,
          pickupAddress: fullPickup,
          dropAddress: fullDrop,
          travelDateTime,
          returnDateTime,
          returnDate: rawReturnDate,
          returnTime,
          finalDropAddress: effectiveFinalDrop,
          numberOfDays: tripDays,
          outboundDistanceKm,
          returnDistanceKm,
          actualDistanceKm: serviceType === 'round_trip' ? actualRoundTripKm : routeData.distanceKm,
          actualTotalDistanceKm: serviceType === 'round_trip' ? actualRoundTripKm : routeData.distanceKm,
          billableKm: serviceType === 'round_trip' ? Math.max(actualRoundTripKm, tripDays * 250) : routeData.distanceKm,
          estimatedFinalArrival: roundTripTimeline?.estimatedFinalArrival,
          calculatedBaseFare: calculatedFare.baseFare,
          passengerCount,
          specialInstructions: (
            specialInstructions.trim() +
            (serviceType === 'round_trip' && effectiveFinalDrop && effectiveFinalDrop !== fullPickup
              ? ` | Return Drop: ${effectiveFinalDrop}`
              : '')
          ).trim(),
          stops,
          selectedAddOns,
          customerFullName: `${customerTitle} ${customerFullName.trim()}`.trim(),
          customerPhone: customerPhone.trim(),
          customerEmail: customerEmail.trim(),
        }),
      });

      let data: any = null;
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        try {
          data = await response.json();
        } catch {
          data = null;
        }
      } else {
        try {
          const text = await response.text();
          if (text) {
            try {
              data = JSON.parse(text);
            } catch {
              data = null;
            }
          }
        } catch {
          data = null;
        }
      }

      if (response.ok && data && data.success && data.bookingReference) {
        // Upload optional KYC document if attached on details page
        if (kycFile) {
          try {
            const kycFormData = new FormData();
            kycFormData.append('file', kycFile);
            kycFormData.append('documentType', kycDocType);
            kycFormData.append('bookingReference', data.bookingReference);
            await fetch('/api/public/upload-document', {
              method: 'POST',
              body: kycFormData,
            });
          } catch (kycErr) {
            console.warn('Non-fatal KYC upload error during checkout:', kycErr);
          }
        }
        if (typeof window !== 'undefined') {
          sessionStorage.setItem(`ga4_tracked_${data.bookingReference}`, 'true');
        }
        try {
          trackVisitorEvent({
            eventName: 'booking_completed',
            pagePath: '/checkout',
            tripType: serviceType,
            originCity: routeData.origin || null,
            destinationCity: routeData.destination || null,
            quotedFare: calculatedFare.baseFare,
            idempotencyKey: `booking_completed:${data.bookingReference}`,
          });
          if (typeof trackBookingCompleted === 'function') {
            trackBookingCompleted(
              vehicle.name,
              calculatedFare.baseFare,
              serviceType,
              routeData.origin || 'Delhi NCR',
              routeData.destination || 'Outstation',
              data.bookingReference
            );
          }
        } catch (analyticsErr) {
          console.warn('Analytics tracking non-fatal error:', analyticsErr);
        }
        router.push(`/booking-confirmation/${data.bookingReference}`);
      } else {
        const errorMessage =
          data?.message ||
          (response.status >= 500
            ? 'Booking service is temporarily unavailable. Please retry in a moment, or contact our 24/7 desk.'
            : 'Unable to confirm booking. Please review your details and try again.');
        setError(errorMessage);
      }
    } catch {
      setError(
        'Connection interrupted or network timeout. Your booking details are preserved. Please click Confirm & Book Ride again to retry.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Group Vehicle Manual Quotation WhatsApp Link (Unified Format)
  const whatsappGroupEnquiryUrl = useMemo(() => {
    return generateWhatsAppLink({
      tripType: 'Group Charter (Tempo Traveller / Force Urbania / Bus)',
      pickup: effectivePickup,
      drop: effectiveDrop,
      stops: stops.length > 0 ? stops : undefined,
      journeyDate: formattedDate,
      pickupTime: formattedTime,
      distance: serviceType === 'round_trip' ? Math.max(routeData.distanceKm * 2, tripDays * 250) : routeData.distanceKm,
      vehicleCategory: vehicle.name,
      vehicleModel: vehicle.models,
      capacity: `${vehicle.seats} • ${vehicle.bags}`,
      pageUrl: `https://urgenttaxis.com/cabs?${new URLSearchParams({ pickup: pickupCity, drop: dropCity, serviceType }).toString()}`,
      customMessage: 'Need luxury group vehicle quotation and route clearance',
    });
  }, [vehicle, effectivePickup, effectiveDrop, routeData, formattedDate, formattedTime, pickupCity, dropCity, serviceType, stops, tripDays]);

  // WhatsApp quick booking link (Unified Strict Format)
  const whatsappBookingUrl = useMemo(() => {
    const serviceTitle =
      serviceType === 'one_way'
        ? 'One-way'
        : serviceType === 'round_trip'
        ? 'Round-trip'
        : serviceType === 'local_rental'
        ? 'Local Rental'
        : 'Airport Transfer';
    const pageUrl = `https://urgenttaxis.com/cabs?${new URLSearchParams({
      pickup: pickupCity,
      drop: dropCity,
      serviceType,
      ...(stops.length > 0 ? { stops: stops.join('|') } : {}),
      ...(serviceType === 'round_trip' && rawReturnDate ? { returnDate: rawReturnDate } : {}),
    }).toString()}`;

    const tripDistance = serviceType === 'round_trip'
      ? Math.max(routeData.distanceKm * 2, tripDays * 250)
      : routeData.distanceKm;

    return generateWhatsAppLink({
      tripType: serviceTitle,
      pickup: effectivePickup,
      drop: effectiveDrop,
      stops: stops.length > 0 ? stops : undefined,
      journeyDate: formattedDate,
      pickupTime: formattedTime,
      returnDate: serviceType === 'round_trip' ? formattedReturnDate : undefined,
      durationDays: serviceType === 'round_trip' ? tripDays : undefined,
      distance: tripDistance,
      customerName: customerFullName ? `${customerTitle} ${customerFullName.trim()}` : undefined,
      customerPhone: customerPhone ? customerPhone.trim() : undefined,
      passengerCount,
      vehicleCategory: vehicle.name,
      vehicleModel: vehicle.models,
      capacity: `${vehicle.seats} • ${vehicle.bags}`,
      totalFare: calculatedFare.grandTotal,
      tokenAmount: calculatedFare.tokenAmount,
      balanceAmount: calculatedFare.balanceAmount,
      pageUrl,
    });
  }, [
    vehicle,
    serviceType,
    pickupCity,
    dropCity,
    routeData,
    formattedDate,
    formattedTime,
    formattedReturnDate,
    tripDays,
    calculatedFare,
    effectivePickup,
    effectiveDrop,
    customerTitle,
    customerFullName,
    customerPhone,
    passengerCount,
    stops,
    rawReturnDate,
  ]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-28 sm:pb-20 font-sans">
      
      {/* ── 1. MMT TRIP HEADER BANNER (FLUSH WITH STICKY NAVBAR - ZERO GAP) ── */}
      <section className="relative overflow-hidden bg-[#0a1128] text-white pt-3 sm:pt-4 pb-6 sm:pb-8 px-4 sm:px-6 lg:px-8 shadow-md border-b border-white/10">
        {/* Authentic Dotted Pattern matching Footer & Master Theme */}
        <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#38bdf8_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />
        <div className="relative z-10 max-w-7xl mx-auto space-y-3">
          
          {/* Breadcrumb Navigation */}
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-slate-400 flex-wrap">
            <Link href="/" className="hover:text-white transition-colors">
              Home
            </Link>
            <FaChevronRight className="w-2.5 h-2.5 text-slate-500" />
            <Link href={`/cabs?pickup=${encodeURIComponent(pickupCity)}&drop=${encodeURIComponent(dropCity)}&serviceType=${serviceType}`} className="hover:text-white transition-colors">
              Available Cabs
            </Link>
            <FaChevronRight className="w-2.5 h-2.5 text-slate-500" />
            <span className="text-emerald-400 font-semibold">Trip &amp; Passenger Details</span>
          </nav>

          {/* Desktop & Tablet 4-Step Progress Tracker (sm and above) */}
          <div className="hidden sm:flex items-center gap-2 sm:gap-3 overflow-x-auto py-2 text-xs font-bold border-b border-white/10 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pr-4">
            <div className="flex items-center gap-1.5 text-emerald-400 shrink-0">
              <span className="w-5 h-5 rounded-full bg-emerald-500/20 border border-emerald-400 flex items-center justify-center text-[10px]">
                ✓
              </span>
              <span>1. Search Route</span>
            </div>
            <span className="text-white/30 shrink-0">➔</span>
            <div className="flex items-center gap-1.5 text-emerald-400 shrink-0">
              <span className="w-5 h-5 rounded-full bg-emerald-500/20 border border-emerald-400 flex items-center justify-center text-[10px]">
                ✓
              </span>
              <span>2. Select Vehicle</span>
            </div>
            <span className="text-white/30 shrink-0">➔</span>
            <div className="flex items-center gap-1.5 text-white bg-emerald-600/30 border border-emerald-400 px-3 py-1 rounded-full shrink-0 shadow-xs">
              <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[10px]">
                3
              </span>
              <span>3. Trip &amp; Passenger Details</span>
            </div>
            <span className="text-white/30 shrink-0">➔</span>
            <div className="flex items-center gap-1.5 text-slate-400 shrink-0">
              <span className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center text-[10px]">
                4
              </span>
              <span>4. Booking Confirmed</span>
            </div>
          </div>

          {/* Mobile 4-Step Compact Progress Tracker (fits full width without cutoff) */}
          <div className="flex sm:hidden items-center justify-between py-2 border-b border-white/10 text-[11px] font-bold">
            <div className="flex items-center gap-1 text-emerald-400">
              <span className="w-4 h-4 rounded-full bg-emerald-500/20 border border-emerald-400 flex items-center justify-center text-[9px]">
                ✓
              </span>
              <span>Route</span>
            </div>
            <span className="text-white/30 text-[10px]">➔</span>
            <div className="flex items-center gap-1 text-emerald-400">
              <span className="w-4 h-4 rounded-full bg-emerald-500/20 border border-emerald-400 flex items-center justify-center text-[9px]">
                ✓
              </span>
              <span>Vehicle</span>
            </div>
            <span className="text-white/30 text-[10px]">➔</span>
            <div className="flex items-center gap-1 text-white bg-emerald-600/40 border border-emerald-400 px-2 py-0.5 rounded-full shadow-xs">
              <span className="w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[9px]">
                3
              </span>
              <span>Details</span>
            </div>
            <span className="text-white/30 text-[10px]">➔</span>
            <div className="flex items-center gap-1 text-slate-400">
              <span className="w-4 h-4 rounded-full bg-white/10 flex items-center justify-center text-[9px]">
                4
              </span>
              <span>Confirm</span>
            </div>
          </div>

          {/* Trip Corridor Snapshot */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 bg-brand-green text-white rounded-full text-[10px] font-black uppercase tracking-wider">
                  {isGroupVehicle
                    ? 'Group Fleet Enquiry'
                    : serviceType === 'one_way'
                    ? 'One-Way Outstation'
                    : serviceType === 'round_trip'
                    ? 'Round-Trip'
                    : isRental
                    ? 'Hourly Rental'
                    : 'Cab Booking'}
                </span>
                <span className="text-xs text-slate-300 font-semibold">
                  {isGroupVehicle ? 'Customized Quotation & Manual Dispatch' : 'Step 3 of 4: Enter Passenger & Pickup Address'}
                </span>
              </div>
              <h1 className="text-base sm:text-2xl font-black text-white tracking-tight leading-snug flex items-center gap-2 flex-wrap break-words">
                {isRental ? (
                  <>
                    <span>{pickupCity} Hourly Rental</span>
                    <span className="text-xs sm:text-sm text-emerald-300 font-bold block sm:inline">
                      ({routeData.destination})
                    </span>
                  </>
                ) : (
                  <>
                    <span>{pickupCity}</span>
                    <span className="text-emerald-400">➔</span>
                    <span>{dropCity}</span>
                  </>
                )}
              </h1>
            </div>

            {/* Quick Metrics */}
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-300 shrink-0">
              <div className="bg-white/10 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl flex items-center gap-1.5">
                <FaRoad className="text-emerald-400 w-3 h-3" />
                <span className="text-white font-bold text-xs">{routeData.distanceKm} km</span>
                {isRental && <span className="text-slate-400 text-[10px]">Limit</span>}
              </div>
              <div className="bg-white/10 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl flex items-center gap-1.5">
                <FaClock className="text-emerald-400 w-3 h-3" />
                <span className="text-white font-bold text-xs">{routeData.durationText}</span>
              </div>
              <div className="bg-white/10 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl flex items-center gap-1.5">
                <FaCalendarAlt className="text-emerald-400 w-3 h-3" />
                <span className="text-white font-bold text-xs">{formattedDate}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 2. MAIN CHECKOUT GRID (MMT 2-COLUMN LAYOUT) ── */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-5 sm:mt-6">
        
        {/* Error notification banner if any */}
        {error && (
          <div className="mb-6 bg-red-50 text-red-700 p-4 rounded-2xl border border-red-200 flex items-center gap-3 text-xs font-bold animate-in fade-in duration-200">
            <FaInfoCircle className="w-4 h-4 text-red-500 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isGroupVehicle ? (
          <div className="max-w-3xl mx-auto bg-white rounded-3xl p-6 sm:p-10 shadow-xl border border-slate-200 text-center space-y-6 my-4">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-xs font-black uppercase tracking-wider">
              <span>⚠️</span> Manual Quotation Required
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                {vehicle.name}
              </h2>
              <p className="text-sm font-semibold text-slate-600">
                {vehicle.models} • {vehicle.seats} • {vehicle.bags}
              </p>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4 sm:p-6 border border-slate-200/80 text-left space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Trip Summary</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-slate-500 text-xs block">Pickup Location</span>
                  <strong className="text-slate-800">{pickupCity}</strong>
                </div>
                <div>
                  <span className="text-slate-500 text-xs block">Drop Location</span>
                  <strong className="text-slate-800">{dropCity}</strong>
                </div>
                <div>
                  <span className="text-slate-500 text-xs block">Estimated Distance</span>
                  <strong className="text-slate-800">~{routeData.distanceKm} km ({routeData.durationText})</strong>
                </div>
                <div>
                  <span className="text-slate-500 text-xs block">Travel Schedule</span>
                  <strong className="text-slate-800">{formattedDate} at {formattedTime}</strong>
                </div>
              </div>
            </div>

            <div className="bg-blue-50/70 border border-blue-200/60 rounded-2xl p-4 sm:p-5 text-left text-xs text-slate-700 space-y-2">
              <div className="font-bold text-brand-blue flex items-center gap-1.5 text-sm">
                <FaInfoCircle className="w-4 h-4 text-brand-blue" />
                Why is automated online booking unavailable for this vehicle?
              </div>
              <p className="leading-relaxed text-slate-600">
                Group travel vehicles (Tempo Travellers, Force Urbanias, and Luxury Buses) require route-specific commercial permits, state passenger manifests, seating layout alignment, and driver route scheduling. Instant online automated booking is not permitted for this fleet class.
              </p>
              <p className="leading-relaxed text-slate-600 font-semibold">
                Please contact our 24x7 commercial reservations desk directly for an instant customized tariff quote, vehicle availability check, and immediate dispatch reservation.
              </p>
            </div>

            {/* Direct Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <a
                href={`tel:${SITE_CONFIG.phoneRaw}`}
                className="flex items-center justify-center gap-2 py-3.5 px-6 rounded-2xl bg-brand-blue text-white font-black text-sm hover:bg-brand-blue-hover transition-all shadow-md hover:shadow-lg"
              >
                <span>📞</span> Call Now (+91 7310651940)
              </a>
              <a
                href={whatsappGroupEnquiryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 py-3.5 px-6 rounded-2xl bg-brand-green text-white font-black text-sm hover:bg-brand-green-hover transition-all shadow-md hover:shadow-lg"
              >
                <span>💬</span> WhatsApp Enquiry (+91 8595066033)
              </a>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between flex-wrap gap-3 text-xs text-slate-500">
              <span>Need instant online booking?</span>
              <Link
                href={`/cabs?serviceType=${serviceType}&pickup=${encodeURIComponent(pickupCity)}&drop=${encodeURIComponent(dropCity)}&km=${routeData.distanceKm}`}
                className="font-bold text-brand-blue hover:underline inline-flex items-center gap-1"
              >
                Choose Sedan / Ertiga / Innova Crysta ➔
              </Link>
            </div>
          </div>
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5">
          
          {/* ── LEFT COLUMN: MMT TRIP & PASSENGER FORMS (8 COLS) ── */}
          <div className="lg:col-span-8 space-y-4">

            {/* Mobile Quick Fare Strip (Visible only on mobile / lg:hidden) */}
            <div className="lg:hidden bg-gradient-to-r from-[#1e1b4b] to-[#161b33] text-white rounded-2xl p-4 shadow-sm border border-slate-700/50 flex items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold uppercase text-emerald-400 tracking-wider block">
                  Total Fare ({routeData.distanceKm} km)
                </span>
                <div className="text-xl font-black text-white leading-tight">
                  ₹{calculatedFare.grandTotal.toLocaleString('en-IN')}
                </div>
                <span className="text-[11px] font-medium text-slate-300">
                  Token: <strong className="text-emerald-400 font-bold">₹{calculatedFare.tokenAmount.toLocaleString('en-IN')}</strong> (30%)
                </span>
              </div>
              <a
                href="#fare-summary-card"
                className="bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white text-xs font-bold px-3 py-2 rounded-xl shrink-0 flex items-center gap-1 shadow-sm transition-all"
              >
                <span>Fare Breakdown</span>
                <FaChevronRight className="w-2.5 h-2.5" />
              </a>
            </div>
            
            {/* Card 1: Selected Cab Review Card (MakeMyTrip Style) */}
            <div className="bg-white rounded-2xl p-3.5 sm:p-5 shadow-sm border border-slate-200">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 mb-3">
                <div className="flex items-center gap-2">
                  <FaCarSide className="text-brand-blue w-4 h-4" />
                  <h2 className="text-base sm:text-lg font-black text-slate-900">
                    Selected Cab: {vehicle.name}
                  </h2>
                </div>
                <Link
                  href={`/cabs?pickup=${encodeURIComponent(pickupCity)}&drop=${encodeURIComponent(dropCity)}&serviceType=${serviceType}`}
                  className="text-xs font-bold text-brand-blue hover:text-emerald-700 underline flex items-center gap-1"
                >
                  Change Cab
                </Link>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-5 sm:gap-6">
                <div className="relative w-full aspect-[16/10] sm:w-64 md:w-72 rounded-2xl overflow-hidden bg-gradient-to-br from-slate-50 to-slate-100/80 border border-slate-200/80 shrink-0 flex items-center justify-center">
                  <Image
                    src={vehicle.image}
                    alt={vehicle.name}
                    fill
                    className="object-contain p-2"
                    sizes="(max-width: 640px) 100vw, 288px"
                    priority
                  />
                </div>

                <div className="space-y-2 text-center sm:text-left flex-1 w-full">
                  <div>
                    <h3 className="text-base font-black text-slate-900">{vehicle.name}</h3>
                    <p className="text-xs text-slate-500">{vehicle.models}</p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] font-bold text-slate-700">
                    <span className="bg-slate-100 px-2.5 py-1 rounded-md flex items-center gap-1">
                      <FaUserFriends className="text-brand-blue" /> {vehicle.seats}
                    </span>
                    <span className="bg-slate-100 px-2.5 py-1 rounded-md flex items-center gap-1">
                      <FaSuitcase className="text-brand-green" /> {vehicle.bags}
                    </span>
                    <span className="bg-slate-100 px-2.5 py-1 rounded-md flex items-center gap-1">
                      <FaSnowflake className="text-sky-500" /> Chilled AC
                    </span>
                    {(serviceType === 'one_way' || serviceType === 'airport_transfer') && (
                      <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-md flex items-center gap-1">
                        <FaCheckCircle className="text-emerald-600" /> Highway Tolls &amp; Permits Included
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Card 2: Doorstep Pickup & Drop Address Details */}
            <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-slate-200 space-y-3.5">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                  <FaMapMarkerAlt className="text-emerald-600 w-4 h-4" />
                  <span>Exact Doorstep Address Details</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Our chauffeur will arrive directly at your doorstep for pickup.
                </p>
              </div>

              <div className="space-y-4">
                {/* Pickup Address */}
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200">
                  <div className="flex items-center justify-between mb-1.5 flex-wrap gap-1">
                    <label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0"></span>
                      <span>Pickup Address in {pickupCity}</span>
                    </label>
                    <span className="text-[10px] sm:text-[11px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 shrink-0">Doorstep Pickup</span>
                  </div>
                  <input
                    type="text"
                    value={pickupAddressDetail}
                    onChange={(e) => setPickupAddressDetail(e.target.value)}
                    placeholder="Enter House/Flat No., Society/Building, Landmark, Colony"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:border-brand-blue focus:ring-1 focus:ring-brand-blue transition-all"
                  />
                  <span className="text-[11px] text-slate-500 block mt-1 flex items-center justify-between">
                    <span>City: {pickupCity}</span>
                    <span className="text-emerald-600 font-semibold text-[10px]">✓ Live Distance Tracking Active</span>
                  </span>
                </div>

                {/* Drop Address (Hidden for Local Hourly Rentals) */}
                {isRental ? (
                  <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                      <FaCheckCircle className="text-emerald-600 w-4 h-4 shrink-0" />
                      <span>Local City Hourly Rental Package</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      This cab is reserved for local city usage in <strong>{pickupCity}</strong> ({routeData.destination}). Your chauffeur will report directly at your doorstep pickup address and remain at your disposal throughout the package duration.
                    </p>
                  </div>
                ) : (
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200">
                    <div className="flex items-center justify-between mb-1.5 flex-wrap gap-1">
                      <label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-600 shrink-0"></span>
                        <span>Drop Address / Hotel / Landmark in {dropCity}</span>
                      </label>
                      <span className="text-[10px] sm:text-[11px] text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200 shrink-0">Direct Drop</span>
                    </div>
                    <input
                      type="text"
                      value={dropAddressDetail}
                      onChange={(e) => setDropAddressDetail(e.target.value)}
                      placeholder="Enter Destination Hotel, Resort, Mall Road or Street Landmark"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:border-brand-blue focus:ring-1 focus:ring-brand-blue transition-all"
                    />
                    <span className="text-[11px] text-slate-400 block mt-1">
                      City: {dropCity}
                    </span>
                  </div>
                )}

                {/* Round-Trip Return Leg Details (Return Time & Final Drop Location) */}
                {serviceType === 'round_trip' && (
                  <div className="bg-blue-50/70 p-4 rounded-2xl border border-blue-200 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-1">
                      <label className="text-xs font-black uppercase tracking-wider text-blue-950 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-600 shrink-0"></span>
                        <span>Return Journey Specifications</span>
                      </label>
                      <span className="text-[10px] sm:text-[11px] text-blue-800 font-bold bg-white px-2 py-0.5 rounded-md border border-blue-200 shrink-0">
                        Leg 2: {dropCity} ➔ {isCustomReturnDrop ? finalDropCity : pickupCity}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                          Return Departure Time
                        </label>
                        <select
                          value={returnTime}
                          onChange={(e) => setReturnTime(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:border-brand-blue cursor-pointer"
                        >
                          {getAvailableTimeSlots(
                            rawReturnDate || rawDate,
                            rawReturnDate === rawDate ? rawTime : undefined,
                            true
                          ).map((slot) => (
                            <option key={slot.value} value={slot.value}>
                              {slot.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-[10px] font-bold text-slate-600 uppercase">
                            Final Drop City / Location
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              const next = !isCustomReturnDrop;
                              setIsCustomReturnDrop(next);
                              if (!next) setFinalDropCity(pickupCity);
                            }}
                            className="text-[10px] font-bold text-brand-blue hover:underline cursor-pointer"
                          >
                            {isCustomReturnDrop ? 'Reset to Pickup' : 'Different Drop'}
                          </button>
                        </div>
                        {isCustomReturnDrop ? (
                          <input
                            type="text"
                            value={finalDropCity}
                            onChange={(e) => setFinalDropCity(e.target.value)}
                            placeholder="Enter return drop city..."
                            className="w-full bg-white border border-blue-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:border-brand-blue"
                          />
                        ) : (
                          <div className="bg-slate-100 border border-slate-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700">
                            Same as Pickup ({pickupCity})
                          </div>
                        )}
                      </div>
                    </div>

                    {isCustomReturnDrop && (
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                          Doorstep Drop Address in {finalDropCity}
                        </label>
                        <input
                          type="text"
                          value={finalDropAddressDetail}
                          onChange={(e) => setFinalDropAddressDetail(e.target.value)}
                          placeholder="House/Building, Landmark, Colony for final return drop"
                          className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:border-brand-blue"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Via Intermediate Stops Corridor (if any stops selected) */}
                {stops.length > 0 && (
                  <div className="bg-amber-50/70 p-4 rounded-2xl border border-amber-200">
                    <div className="flex items-center justify-between mb-1.5 flex-wrap gap-1">
                      <label className="text-xs font-black uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0"></span>
                        <span>Via Intermediate Stops ({stops.length})</span>
                      </label>
                      <span className="text-[10px] text-amber-800 font-bold bg-amber-100/70 px-2 py-0.5 rounded-md border border-amber-300 shrink-0">
                        Route Corridor
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {stops.map((stop, sIdx) => (
                        <span
                          key={sIdx}
                          className="bg-white border border-amber-300 text-amber-950 font-bold px-3 py-1 rounded-xl text-xs flex items-center gap-1.5 shadow-xs"
                        >
                          <span className="text-amber-600 font-extrabold">{sIdx + 1}.</span>
                          <span>{stop}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Card 3: Passenger Contact Details (MakeMyTrip Style) */}
            <form id="passenger-form" noValidate onSubmit={handleSubmit} className="bg-white rounded-3xl p-4 sm:p-6 shadow-sm border border-slate-200 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                  <FaUser className="text-brand-blue w-4 h-4" />
                  <span>Passenger &amp; Contact Details</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Driver details and vehicle registration will be dispatched to this mobile number.
                </p>
              </div>

              {/* Title & Name Row */}
              <div className="grid grid-cols-12 gap-3">
                <div className="col-span-4 sm:col-span-3">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                    Title
                  </label>
                  <select
                    value={customerTitle}
                    onChange={(e) => setCustomerTitle(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 sm:px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:border-brand-blue cursor-pointer"
                  >
                    <option value="Mr.">Mr.</option>
                    <option value="Ms.">Ms.</option>
                    <option value="Mrs.">Mrs.</option>
                  </select>
                </div>

                <div className="col-span-8 sm:col-span-9">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                    Full Name (as per Govt ID) *
                  </label>
                  <input
                    type="text"
                    required
                    value={customerFullName}
                    onChange={(e) => setCustomerFullName(e.target.value)}
                    placeholder="Enter full name"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:border-brand-blue focus:ring-1 focus:ring-brand-blue transition-all"
                  />
                </div>
              </div>

              {/* Phone & Email Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5 flex items-center justify-between">
                    <span>Mobile Number *</span>
                    <span className="text-[10px] text-emerald-600 font-bold">SMS / WhatsApp OTP</span>
                  </label>
                  <div className="flex items-center">
                    <span className="bg-slate-200 border border-slate-300 border-r-0 rounded-l-xl px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-700">
                      +91
                    </span>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="10-digit mobile number"
                      maxLength={10}
                      className="w-full bg-slate-50 border border-slate-300 rounded-r-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:border-brand-blue focus:ring-1 focus:ring-brand-blue transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                    Email Address (Optional)
                  </label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="name@example.com (for tax invoice)"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:border-brand-blue focus:ring-1 focus:ring-brand-blue transition-all"
                  />
                </div>
              </div>

              {/* Passengers & Special Instructions */}
              <div className="grid grid-cols-12 gap-3 pt-1">
                <div className="col-span-4 sm:col-span-3">
                  <label htmlFor="passenger-count-select" className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                    Passengers
                  </label>
                  <select
                    id="passenger-count-select"
                    value={passengerCount}
                    onChange={(e) => setPassengerCount(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:border-brand-blue cursor-pointer"
                  >
                    {Array.from(
                      {
                        length: (() => {
                          const k = categoryId.toLowerCase();
                          if (k.includes('hatch') || k === 'sedan') return 4;
                          if (k.includes('ertiga')) return 6;
                          if (k.includes('suv') || k.includes('muv') || k.includes('innova') || k.includes('crysta') || k.includes('exec')) return 7;
                          if (k.includes('urbania')) return 16;
                          if (k.includes('tempo')) return 26;
                          if (k.includes('bus')) return 45;
                          return 7;
                        })(),
                      },
                      (_, i) => i + 1
                    ).map((num) => (
                      <option key={num} value={num}>
                        {num} {num === 1 ? 'Passenger' : 'Passengers'}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-span-8 sm:col-span-9">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                    Special Instructions for Chauffeur
                  </label>
                  <input
                    type="text"
                    value={specialInstructions}
                    onChange={(e) => setSpecialInstructions(e.target.value)}
                    placeholder="E.g., Senior citizen traveling, infant seat"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:border-brand-blue"
                  />
                </div>

                {/* Customer Identity Verification (KYC) Field */}
                <div className="col-span-12 pt-3 border-t border-slate-100">
                  <div className="bg-slate-50/90 border border-slate-200 rounded-2xl p-3.5 sm:p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-black uppercase tracking-wider text-slate-800 block">
                          🪪 Customer KYC Verification (Optional Now)
                        </span>
                        <span className="text-[11px] text-slate-500 block">
                          Upload Aadhaar, PAN, Passport, Driving License, or Voter ID (JPG, PNG, PDF up to 5MB).
                        </span>
                      </div>
                      <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                        Encrypted &amp; Private
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="checkout-kyc-type" className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                          Document Type
                        </label>
                        <select
                          id="checkout-kyc-type"
                          value={kycDocType}
                          onChange={(e) => setKycDocType(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:border-brand-blue cursor-pointer"
                        >
                          <option value="AADHAAR">Aadhaar Card</option>
                          <option value="PAN">PAN Card</option>
                          <option value="PASSPORT">Passport</option>
                          <option value="DRIVING_LICENSE">Driving License</option>
                          <option value="VOTER_ID">Voter ID</option>
                        </select>
                      </div>

                      <div>
                        <label htmlFor="checkout-kyc-file" className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                          Upload Document
                        </label>
                        <input
                          id="checkout-kyc-file"
                          type="file"
                          accept="image/jpeg, image/png, application/pdf"
                          onChange={(e) => setKycFile(e.target.files?.[0] || null)}
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-brand-blue file:mr-2.5 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-blue-50 file:text-brand-blue hover:file:bg-blue-100 cursor-pointer"
                        />
                        {kycFile && (
                          <div className="mt-1.5 flex items-center justify-between text-[11px] text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1">
                            <span className="truncate pr-2">✓ {kycFile.name}</span>
                            <button
                              type="button"
                              onClick={() => setKycFile(null)}
                              className="text-rose-600 hover:underline shrink-0 cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Mobile Direct Action Button (Visible directly inside Passenger form on mobile) */}
                <div className="lg:hidden col-span-12 pt-3 border-t border-slate-100 space-y-2">
                  {error && (
                    <div className="bg-red-50 text-red-700 p-3 rounded-xl border border-red-200 text-xs font-bold flex items-center gap-2">
                      <FaInfoCircle className="w-4 h-4 text-red-500 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3.5 px-4 bg-[#059669] hover:bg-[#047857] active:scale-98 text-white font-black text-sm uppercase tracking-wider rounded-xl shadow-lg shadow-emerald-700/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <span>{isSubmitting ? 'Confirming Ride...' : `Confirm & Book Ride (₹${calculatedFare.tokenAmount.toLocaleString('en-IN')} Token)`}</span>
                    <FaArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <a
                    href="#fare-summary-card"
                    className="block text-center text-xs font-bold text-brand-blue hover:underline py-1"
                  >
                    Review full fare breakdown &amp; payment options below ↓
                  </a>
                </div>
              </div>
            </form>

            {/* Card 5: Safety & Dispatch Policy */}
            <div className="bg-slate-50 rounded-3xl p-5 border border-slate-200 text-xs text-slate-600 space-y-2">
              <div className="flex items-center gap-2 text-slate-900 font-bold">
                <FaLock className="text-emerald-600 w-3.5 h-3.5" />
                <span>Urgent Taxis 100% Booking Guarantee</span>
              </div>
              <p>
                • Your chauffeur and sanitized cab registration number will be dispatched 2 hours prior to scheduled departure.
              </p>
              <p>
                • 100% Refundable token if cancelled up to 24 hours prior to travel.
              </p>
            </div>
          </div>

          {/* ── RIGHT COLUMN: MMT STICKY FARE & PAYMENT CARD (4 COLS) ── */}
          <div className="lg:col-span-4">
            <div id="fare-summary-card" className="bg-white rounded-2xl p-4 sm:p-5 shadow-lg border border-slate-200 sticky top-20 space-y-4 scroll-mt-20">
              
              <div className="border-b border-slate-100 pb-3">
                <span className="text-[10px] font-black uppercase text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full tracking-wider">
                  Price Breakdown
                </span>
                <h3 className="text-lg font-black text-slate-900 mt-1">
                  Fare &amp; Payment Summary
                </h3>
              </div>

              {/* Trip Details Checklist */}
              <div className="space-y-2.5 text-xs text-slate-600 pb-4 border-b border-slate-100">
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-slate-500">
                    {isRental ? 'Package Quota:' : 'Route Distance:'}
                  </span>
                  <strong className="text-slate-900">
                    {serviceType === 'round_trip'
                      ? `${Math.max(actualRoundTripKm, tripDays * 250)} km Billable (${tripDays} Days)`
                      : isRental
                      ? `${routeData.distanceKm} km (${routeData.durationText})`
                      : `${routeData.distanceKm} km Highway`}
                  </strong>
                </div>
                {serviceType === 'round_trip' && (
                  <>
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="text-slate-500">Outbound Leg:</span>
                      <strong className="text-slate-800">{outboundDistanceKm} km</strong>
                    </div>
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="text-slate-500">Return Leg:</span>
                      <strong className="text-slate-800">{returnDistanceKm} km</strong>
                    </div>
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="text-slate-500">Actual Road Total:</span>
                      <strong className="text-slate-800">{actualRoundTripKm} km</strong>
                    </div>
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="text-slate-500">Daily Quota (250 km/day):</span>
                      <strong className="text-blue-700">{tripDays * 250} km</strong>
                    </div>
                  </>
                )}
                {stops.length > 0 && (
                  <div className="flex justify-between items-center text-amber-800 bg-amber-50/70 px-2.5 py-1.5 rounded-lg border border-amber-200/60">
                    <span className="font-semibold text-xs">Via Stops ({stops.length}):</span>
                    <span className="font-bold text-xs truncate max-w-[160px]">{stops.join(' ➔ ')}</span>
                  </div>
                )}
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-slate-500">Departure:</span>
                  <strong className="text-slate-900">{formattedDate} at {formattedTime}</strong>
                </div>
                {serviceType === 'round_trip' && (
                  <>
                    <div className="flex justify-between items-center">
                      <span className="font-semibold text-slate-500">Return Departure:</span>
                      <strong className="text-slate-900">{formattedReturnDate} at {formattedReturnTime}</strong>
                    </div>
                    {roundTripTimeline?.estimatedFinalArrival && (
                      <div className="flex justify-between items-center text-[11px] bg-emerald-50/70 p-1 rounded text-emerald-800">
                        <span className="font-semibold">Est. Final Arrival:</span>
                        <strong className="text-emerald-950 font-bold">{roundTripTimeline.estimatedFinalArrival.readableDateTime}</strong>
                      </div>
                    )}
                    <div className="flex justify-between items-center">
                      <span className="font-semibold text-slate-500">Trip Duration:</span>
                      <strong className="text-emerald-800 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        {tripDays} {tripDays === 1 ? 'Day' : 'Days'}
                      </strong>
                    </div>
                  </>
                )}
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-slate-500">Selected Vehicle:</span>
                  <strong className="text-brand-blue">{vehicle.name}</strong>
                </div>
              </div>

              {/* Price Line Items (MakeMyTrip Style Dynamic Breakdown) */}
              <div className="space-y-2.5 text-xs">
                {/* Dynamic Distance / Package Badge */}
                <div className="p-2.5 bg-blue-50/70 border border-blue-200/80 rounded-xl flex items-center justify-between text-xs mb-1">
                  <div>
                    <span className="font-bold text-slate-900 block">
                      {serviceType === 'local_rental'
                        ? 'Hourly Package Limit'
                        : serviceType === 'round_trip'
                        ? 'Round-Trip Billable Distance'
                        : 'Doorstep Highway Distance'}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {serviceType === 'local_rental'
                        ? `Extra usage: ₹${calculateLocalRentalFare(packageId, categoryId).extraKmRate}/km • ₹${calculateLocalRentalFare(packageId, categoryId).extraHourRate}/hr`
                        : serviceType === 'round_trip'
                        ? `Higher of actual (${actualRoundTripKm} km) or ${tripDays * 250} km quota`
                        : pickupAddressDetail || dropAddressDetail
                        ? 'Auto-calculated for your exact address'
                        : 'Standard city center corridor'}
                    </span>
                  </div>
                  <span className="font-black text-brand-blue tabular-nums bg-white px-2.5 py-1 rounded-lg border border-blue-200 shadow-2xs">
                    {serviceType === 'local_rental'
                      ? `${calculateLocalRentalFare(packageId, categoryId).hours}H / ${calculateLocalRentalFare(packageId, categoryId).km}KM`
                      : serviceType === 'round_trip'
                      ? `${Math.max(actualRoundTripKm, tripDays * 250)} km`
                      : `${routeData.distanceKm} km`}
                  </span>
                </div>

                {/* Base Vehicle Fare (Matches Total Line-by-Line) */}
                <div className="flex justify-between items-center text-slate-700">
                  <span className="font-medium">
                    {serviceType === 'local_rental'
                      ? `Local Rental Package (${calculateLocalRentalFare(packageId, categoryId).hours}H / ${calculateLocalRentalFare(packageId, categoryId).km}KM)`
                      : serviceType === 'airport_transfer'
                      ? 'Taxable Airport Transfer Base'
                      : serviceType === 'round_trip'
                      ? `Round-Trip Cab & Driver Fare (${Math.max(actualRoundTripKm, tripDays * 250)} km)`
                      : `Base Vehicle Hire (${routeData.distanceKm} km)`}
                  </span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    ₹{(serviceType === 'airport_transfer' ? calculatedFare.taxableBaseFare : calculatedFare.baseFare).toLocaleString('en-IN')}
                  </span>
                </div>

                {/* Direct Operator Zero Convenience Fee */}
                <div className="flex justify-between items-center text-slate-700">
                  <span className="font-medium text-slate-800">Platform / Convenience Fee</span>
                  <span className="font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded text-[11px] border border-emerald-200/60">
                    ₹0 (Direct Operator)
                  </span>
                </div>

                {/* 1. Highway FASTag Tolls */}
                <div className="flex justify-between items-center text-slate-700">
                  <div>
                    <span className="font-medium text-slate-800 block">Highway FASTag Tolls</span>
                    <span className="text-[10px] text-slate-400">Electronic toll plaza charges</span>
                  </div>
                  {serviceType === 'one_way' ? (
                    <span className="font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded text-[11px] border border-emerald-200/60 tabular-nums">
                      ₹{calculatedFare.tollAmount.toLocaleString('en-IN')} (Included)
                    </span>
                  ) : serviceType === 'round_trip' ? (
                    <span className="font-bold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded text-[11px] border border-amber-200">
                      Payable at toll plazas
                    </span>
                  ) : (
                    <span className="font-bold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded text-[11px]">
                      At actuals
                    </span>
                  )}
                </div>

                {/* 2. State Border Entry Taxes */}
                <div className="flex justify-between items-center text-slate-700">
                  <div>
                    <span className="font-medium text-slate-800 block">State Border Entry Taxes</span>
                    <span className="text-[10px] text-slate-400">Interstate passenger transport permits</span>
                  </div>
                  {serviceType === 'one_way' ? (
                    <span className="font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded text-[11px] border border-emerald-200/60 tabular-nums">
                      ₹{calculatedFare.stateTaxAmount.toLocaleString('en-IN')} (Included)
                    </span>
                  ) : serviceType === 'round_trip' ? (
                    <span className="font-bold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded text-[11px] border border-amber-200">
                      Payable at state borders
                    </span>
                  ) : (
                    <span className="font-bold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded text-[11px]">
                      At actuals
                    </span>
                  )}
                </div>

                {/* Explicit Demand Surge Breakdown (when active) */}
                {calculatedFare.surgeAmount > 0 && (
                  <div className="flex justify-between items-center text-amber-900 bg-amber-50/80 px-2.5 py-1.5 rounded-lg border border-amber-200/70">
                    <div>
                      <span className="font-bold block">Demand Surge (+{calculatedFare.surgePercent}%)</span>
                      <span className="text-[10px] text-amber-700">
                        Base ₹{calculatedFare.preSurgeBaseFare.toLocaleString('en-IN')} • {calculatedFare.surgeLabel || 'Active Demand Rule'}
                      </span>
                    </div>
                    <span className="font-black tabular-nums text-xs">
                      +₹{calculatedFare.surgeAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}

                {/* Night Allowance (if applicable) */}
                {calculatedFare.nightCharge > 0 && (
                  <div className="flex justify-between items-center text-indigo-800 bg-indigo-50/70 px-2 py-1 rounded-lg">
                    <span className="font-semibold">Driver Night Allowance (10 PM – 6 AM)</span>
                    <span className="font-black tabular-nums">
                      ₹{calculatedFare.nightCharge.toLocaleString('en-IN')} {serviceType === 'one_way' ? '(Included)' : ''}
                    </span>
                  </div>
                )}

                {/* 3. Driver Allowance & Fuel */}
                <div className="flex justify-between items-center text-slate-700">
                  <span className="font-medium text-slate-800">Chauffeur Daily Allowance &amp; Fuel</span>
                  <span className="font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded text-[11px] border border-emerald-200/60">
                    ✓ Included
                  </span>
                </div>

                {/* Explicit Goods & Services Tax (GST 5%) Itemization (Only for One-Way & Airport) */}
                {(serviceType === 'one_way' || serviceType === 'airport_transfer') && (
                  <div className="flex justify-between items-center text-slate-700 pt-1">
                    <div>
                      <span className="font-bold text-slate-900 block">Goods &amp; Services Tax (GST 5%)</span>
                      <span className="text-[10px] text-slate-400">Statutory transport levy (CGST + SGST)</span>
                    </div>
                    <span className="font-black text-emerald-800 tabular-nums bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200/70 text-xs">
                      ₹{calculatedFare.gstAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}

                {/* Itemized Selected Add-ons (MMT Dynamic Line Items) */}
                {calculatedFare.selectedAddOnsList && calculatedFare.selectedAddOnsList.length > 0 && (
                  <div className="pt-2.5 border-t border-slate-100 space-y-1.5">
                    <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">
                      Added Services ({calculatedFare.selectedAddOnsList.length})
                    </span>
                    {calculatedFare.selectedAddOnsList.map((addon) => (
                      <div key={addon.id} className="flex justify-between items-center text-slate-800 text-xs">
                        <span className="flex items-center gap-1.5 font-medium truncate pr-2">
                          <span>{addon.icon || '✨'}</span>
                          <span className="truncate">{addon.name}</span>
                        </span>
                        <span className="font-bold text-brand-blue tabular-nums shrink-0">
                          +₹{addon.price.toLocaleString('en-IN')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Total Fare Card */}
              <div className="pt-3 border-t border-slate-200">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Total Amount
                  </span>
                  <span className="text-2xl font-black text-slate-900 tracking-tight">
                    ₹{calculatedFare.grandTotal.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {/* MakeMyTrip 30% Token & 70% Driver Balance Card */}
              <div className="bg-emerald-50/80 rounded-2xl p-4 border border-emerald-200 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-black text-emerald-950 block text-xs">
                      Pay Now (30% Online Token)
                    </span>
                    <span className="text-[10px] text-emerald-800">
                      To confirm cab reservation
                    </span>
                  </div>
                  <strong className="text-base font-black text-emerald-700">
                    ₹{calculatedFare.tokenAmount.toLocaleString('en-IN')}
                  </strong>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-emerald-200/60 text-[11px]">
                  <div>
                    <span className="text-slate-600 font-medium block">
                      To Driver at Pickup (70% Balance)
                    </span>
                    <span className="text-[10px] text-slate-500">Pay via Cash / UPI directly</span>
                  </div>
                  <strong className="text-slate-800 font-bold">
                    ₹{calculatedFare.balanceAmount.toLocaleString('en-IN')}
                  </strong>
                </div>
              </div>

              {/* Booking CTA Buttons */}
              <div className="space-y-2 pt-2">
                {error && (
                  <div className="bg-red-50 text-red-700 p-3 rounded-xl border border-red-200 text-xs font-bold flex items-center gap-2">
                    <FaInfoCircle className="w-4 h-4 text-red-500 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
                <button
                  type="submit"
                  form="passenger-form"
                  disabled={isSubmitting}
                  className="w-full py-3.5 px-4 bg-[#059669] hover:bg-[#047857] active:scale-98 text-white font-black text-sm uppercase tracking-wider rounded-xl shadow-lg shadow-emerald-700/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <span>{isSubmitting ? 'Confirming Ride...' : 'Confirm & Book Ride (30% Token)'}</span>
                  <FaArrowRight className="w-3.5 h-3.5" />
                </button>

                <a
                  href={whatsappBookingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 bg-[#25D366]/10 hover:bg-[#25D366]/20 border border-[#25D366]/40 text-[#128C7E] hover:text-[#075E54] font-black text-xs uppercase tracking-wider rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer text-center"
                >
                  <FaWhatsapp className="w-4 h-4 text-[#25D366]" />
                  <span>Book via WhatsApp with Token</span>
                </a>
              </div>

              {/* Call Support Helper */}
              <div className="text-center pt-1 border-t border-slate-100 text-[11px] text-slate-500">
                <span>Need immediate assistance? Call </span>
                <a href={`tel:${SITE_CONFIG.phoneRaw}`} className="font-bold text-brand-blue hover:underline">
                  {SITE_CONFIG.phone}
                </a>
              </div>

            </div>
          </div>

        </div>
        )}
      </main>

    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="animate-pulse bg-white p-8 rounded-3xl border border-slate-200 w-full max-w-xl text-center">
            <div className="h-6 bg-slate-200 rounded w-1/2 mx-auto mb-4"></div>
            <div className="h-4 bg-slate-100 rounded w-3/4 mx-auto"></div>
          </div>
        </div>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}

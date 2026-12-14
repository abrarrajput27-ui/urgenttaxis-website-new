'use client';

/**
 * CabsClient — Authentic MakeMyTrip (MMT) Style Vehicle Selection Page
 *
 * OWNER & USER MANDATES:
 * 1. "hum address field me jo bhi location daalein pickup me aur drop me us location aur us address se bhi fare show hona chahiye"
 * 2. "duniya ki har location se fare search hone par fare show hona chahiye iske liye perfect scenerio apply karo"
 * 3. "jaise hi koi search kare to us baad select vehicle wale page par jaise mmt show karta hai inlcude exclude jis trip type section me wo jo show karta hai sab kuch same show hona chahiye"
 * 4. "fleet ki type ke hisaab se dikhana hai har jagah fleet ko like as HATCHBAK, SEDAN, ERTIGA, SUV/MUV, INNOVA, INNOVA CRYSTA, TEMPO AND OTHER AFTER THESE LIKE SHOW AS FLLEET PAGE PAS JAISE HAI SAME WAISE HI SHOW HONE CHAHIYE SERIES ME"
 */

import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
  FaMapMarkerAlt,
  FaCalendarAlt,
  FaClock,
  FaRoad,
  FaEdit,
  FaCheckCircle,
  FaTimesCircle,
  FaWhatsapp,
  FaShieldAlt,
  FaUserFriends,
  FaSuitcase,
  FaSnowflake,
  FaStar,
  FaTimes,
  FaArrowRight,
  FaInfoCircle,
} from 'react-icons/fa';
import { SITE_CONFIG } from '@/lib/seo';
import { generateWhatsAppLink } from '@/lib/whatsapp';
import { resolveAccurateRoute } from '@/lib/distance-resolver';
import { formatTime12Hour, formatDateReadable, calculateRoundTripDays, calculateReturnTimeline, getAvailableTimeSlots, clampTimeToAvailable, getLocalTodayStr } from '@/lib/date-utils';
import { calculateRouteTolls } from '@/lib/tolls';
import { formatLocationWithState } from '@/lib/location-authority';
import { BOOKING_ADDONS, isAddOnSupported } from '@/lib/pricing/add-ons';
import {
  calculateAdvanceToken,
  HourlyRentalPackageId,
  LOCAL_RENTAL_CONFIG,
  HOURLY_RENTAL_PACKAGES,
} from '@/lib/pricing';

export type BookingServiceType = 'one_way' | 'round_trip' | 'local_rental' | 'airport_transfer';
export type VehicleFilterKey =
  | 'all'
  | 'hatchback'
  | 'sedan'
  | 'ertiga'
  | 'suv-muv'
  | 'innova'
  | 'executive-suv'
  | 'tempo'
  | 'urbania'
  | 'bus';

interface AuthoritativeQuote {
  customerPayable: number;
  tokenAmount: number;
  balanceAmount: number;
  baseFare: number;
  preSurgeBaseFare: number;
  surgeAmount: number;
  surgePercent: number;
  surgeLabel: string;
  demandCategory: string;
  configVersion: string;
  gstAmount: number;
  nightCharge: number;
  driverAllowance: number;
  actualKm: number;
  billableKm: number;
}

interface VehicleCardData {
  key: string;
  filterKey: VehicleFilterKey;
  name: string;
  models: string;
  seats: string;
  bags: string;
  image: string;
  badge: string;
  badgeColor: string;
  baseFare: number;
  preSurgeBaseFare: number;
  surgePercent: number;
  surgeAmount: number;
  surgeLabel: string;
  demandCategory?: string;
  configVersion?: string;
  isUnavailable?: boolean;
  unavailableReason?: string;
  tollAmount: number;
  stateTaxAmount: number;
  gstAmount: number;
  nightCharge: number;
  isNightPickup: boolean;
  totalFare: number;
  originalPrice: number;
  discountText: string;
  tokenAmount: number;
  balanceAmount: number;
  perKmRate: string;
  inclusions: string[];
  exclusions: string[];
  // Round-trip detailed financial & distance specs
  outboundKm?: number;
  returnKm?: number;
  actualTotalKm?: number;
  billableKm?: number;
  minDailyKm?: number;
  distanceFare?: number;
  driverAllowance?: number;
  finalDropLocation?: string;
  finalArrivalText?: string;
  tripDays?: number;
}

export default function CabsClient() {
  const searchParams = useSearchParams();
  const router = useRouter();

  // Read URL query params (accepts arbitrary addresses, locations, pincodes)
  const initialServiceType = (searchParams.get('serviceType') as BookingServiceType) || 'one_way';
  const initialPickup = searchParams.get('pickup') || searchParams.get('origin') || searchParams.get('city') || 'Ghaziabad, Uttar Pradesh';
  const initialDrop = initialServiceType === 'local_rental'
    ? ''
    : (searchParams.get('drop') || searchParams.get('destination') || 'Nainital, Uttarakhand');
  const initialDate = searchParams.get('date') || searchParams.get('pickupDate') || '';
  const initialTime = searchParams.get('time') || searchParams.get('pickupTime') || '09:00';
  const initialReturnDate = searchParams.get('returnDate') || searchParams.get('return_date') || '';
  const initialReturnTime = searchParams.get('returnTime') || '23:59';
  const initialFinalDrop = searchParams.get('finalDrop') || initialPickup;
  const initialDistanceKm = Number(searchParams.get('distanceKm') || searchParams.get('km') || 0);
  const initialOutboundKm = Number(searchParams.get('outboundKm') || 0);
  const initialPackageId = (searchParams.get('packageId') as HourlyRentalPackageId) || '8h80km';
  const rawStops = searchParams.get('stops') || '';
  const initialStops = useMemo(
    () => (rawStops ? rawStops.split('|').map((s) => s.trim()).filter(Boolean) : []),
    [rawStops]
  );

  // State
  const [serviceType, setServiceType] = useState<BookingServiceType>(initialServiceType);
  const [pickup, setPickup] = useState(initialPickup);
  const [drop, setDrop] = useState(initialDrop);
  const [journeyDate, setJourneyDate] = useState(initialDate);
  const [journeyTime, setJourneyTime] = useState(initialTime);
  const [returnDate, setReturnDate] = useState(initialReturnDate);
  const [returnTime, setReturnTime] = useState(initialReturnTime);
  const [finalDrop, setFinalDrop] = useState(initialFinalDrop);
  const [packageId, setPackageId] = useState<HourlyRentalPackageId>(initialPackageId);
  const [isModifyOpen, setIsModifyOpen] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState<VehicleFilterKey>('all');
  const [activeTabMap, setActiveTabMap] = useState<Record<string, 'inclusions' | 'exclusions' | 'tolls'>>({});
  const [selectedAddOnsMap, setSelectedAddOnsMap] = useState<Record<string, string[]>>({});
  const [stops, setStops] = useState<string[]>(initialStops);
  const [authoritativeQuotes, setAuthoritativeQuotes] = useState<Record<string, AuthoritativeQuote>>({});
  const [fareErrors, setFareErrors] = useState<Record<string, string>>({});
  const [globalFareError, setGlobalFareError] = useState<string | null>(null);
  const [loadedFareKey, setLoadedFareKey] = useState<string>('');



  const toggleVehicleAddOn = (vehicleKey: string, addonId: string) => {
    setSelectedAddOnsMap((prev) => {
      const current = prev[vehicleKey] || [];
      const next = current.includes(addonId)
        ? current.filter((id) => id !== addonId)
        : [...current, addonId];
      return { ...prev, [vehicleKey]: next };
    });
  };

  // Form draft state for modify drawer
  const [editPickup, setEditPickup] = useState(initialPickup);
  const [editDrop, setEditDrop] = useState(initialDrop);
  const [editDate, setEditDate] = useState(initialDate);
  const [editTime, setEditTime] = useState(initialTime);
  const [editReturnDate, setEditReturnDate] = useState(initialReturnDate);
  const [editReturnTime, setEditReturnTime] = useState(initialReturnTime);
  const [editFinalDrop, setEditFinalDrop] = useState(initialFinalDrop);
  const [editServiceType, setEditServiceType] = useState<BookingServiceType>(initialServiceType);
  const [editPackageId, setEditPackageId] = useState<HourlyRentalPackageId>(initialPackageId);

  // Sync when searchParams change
  useEffect(() => {
    if (initialPickup) {
      setPickup(initialPickup);
      setEditPickup(initialPickup);
    }
    if (initialServiceType === 'local_rental') {
      setDrop('');
      setEditDrop('');
    } else if (initialDrop) {
      setDrop(initialDrop);
      setEditDrop(initialDrop);
    }
    if (initialFinalDrop) {
      setFinalDrop(initialFinalDrop);
      setEditFinalDrop(initialFinalDrop);
    }
    if (initialDate) {
      setJourneyDate(initialDate);
      setEditDate(initialDate);
    }
    if (initialTime) {
      setJourneyTime(initialTime);
      setEditTime(initialTime);
    }
    if (initialReturnDate) {
      setReturnDate(initialReturnDate);
      setEditReturnDate(initialReturnDate);
    }
    if (initialReturnTime) {
      setReturnTime(initialReturnTime);
      setEditReturnTime(initialReturnTime);
    }
    if (initialPackageId) {
      setPackageId(initialPackageId);
      setEditPackageId(initialPackageId);
    }
    if (initialServiceType) {
      setServiceType(initialServiceType);
      setEditServiceType(initialServiceType);
    }
    if (rawStops) {
      setStops(rawStops.split('|').map((s) => s.trim()).filter(Boolean));
    }
  }, [initialPickup, initialDrop, initialDate, initialTime, initialReturnDate, initialReturnTime, initialFinalDrop, initialPackageId, initialServiceType, rawStops]);

  const isOneWayOrAirport = serviceType === 'one_way' || serviceType === 'airport_transfer';

  const todayStr = useMemo(() => getLocalTodayStr(), []);

  // Compute minimum booking time (current time + 45 mins buffer to prevent past/expired bookings)
  const getMinTimeForToday = () => {
    const now = new Date();
    now.setMinutes(now.getMinutes() + 45);
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  };

  const minTimeForToday = useMemo(() => getMinTimeForToday(), [editDate]);

  // Set default date if blank
  useEffect(() => {
    if (!journeyDate) {
      setJourneyDate(todayStr);
      setEditDate(todayStr);
    }
  }, [journeyDate, todayStr]);

  // Calculate Accurate Highway Distance & Driving Duration for ANY address or location
  const routeData = useMemo(() => {
    if (serviceType === 'local_rental') {
      const pkg = LOCAL_RENTAL_CONFIG.sedan[packageId] || LOCAL_RENTAL_CONFIG.sedan['8h80km'];
      return {
        origin: pickup,
        destination: `${pkg.hours} Hours / ${pkg.km} KM Local City Package`,
        distanceKm: pkg.km,
        durationMinutes: pkg.hours * 60,
        durationText: `${pkg.hours} Hours Package`,
        isHillRoute: false,
        isFromMasterData: true,
      };
    }

    if (serviceType === 'airport_transfer') {
      const safePickup = pickup || 'Ghaziabad';
      const safeDrop = drop || 'Delhi IGI Airport (T1, T2, T3)';
      const accurate = resolveAccurateRoute(safePickup, safeDrop, initialDistanceKm);
      return {
        origin: safePickup,
        destination: safeDrop,
        distanceKm: accurate.distanceKm || 45,
        durationMinutes: accurate.durationMinutes || 75,
        durationText: accurate.durationText || '1 hr 15 mins',
        isHillRoute: false,
        isFromMasterData: accurate.isFromMasterData,
      };
    }

    return resolveAccurateRoute(
      pickup,
      drop,
      serviceType === 'round_trip' ? initialOutboundKm : initialDistanceKm
    );
  }, [pickup, drop, serviceType, initialDistanceKm, initialOutboundKm, packageId]);

  // Format readable display date (e.g. "Sun, 8 Nov 2026")
  const formattedDate = useMemo(() => {
    return formatDateReadable(journeyDate);
  }, [journeyDate]);

  // Format readable return date
  const formattedReturnDate = useMemo(() => {
    return returnDate ? formatDateReadable(returnDate) : '';
  }, [returnDate]);

  // Format readable time (e.g. "09:00 AM")
  const formattedTime = useMemo(() => {
    return formatTime12Hour(journeyTime);
  }, [journeyTime]);

  // Format readable return time (e.g. "11:59 PM")
  const formattedReturnTime = useMemo(() => {
    return formatTime12Hour(returnTime);
  }, [returnTime]);

  // Formatted display locations with verified Indian State
  const displayPickup = useMemo(() => formatLocationWithState(pickup), [pickup]);
  const displayDrop = useMemo(() => formatLocationWithState(drop), [drop]);
  const displayFinalDrop = useMemo(() => formatLocationWithState(finalDrop || pickup), [finalDrop, pickup]);

  // Outbound distance (pickup -> drop)
  const outboundDistanceKm = useMemo(() => {
    return routeData.distanceKm;
  }, [routeData.distanceKm]);

  // Return distance (drop -> finalDrop)
  const returnDistanceKm = useMemo(() => {
    if (serviceType !== 'round_trip') return outboundDistanceKm;
    if (finalDrop && finalDrop.trim().toLowerCase() !== pickup.trim().toLowerCase()) {
      const accurateRet = resolveAccurateRoute(drop, finalDrop);
      return accurateRet.distanceKm;
    }
    return outboundDistanceKm;
  }, [serviceType, drop, finalDrop, pickup, outboundDistanceKm]);

  // Total Actual Round-Trip KM
  const actualRoundTripKm = useMemo(() => {
    return outboundDistanceKm + returnDistanceKm;
  }, [outboundDistanceKm, returnDistanceKm]);

  // Calculated round-trip timeline and calendar days (Inclusive counting using final arrival date)
  const roundTripTimeline = useMemo(() => {
    if (serviceType !== 'round_trip' || !journeyDate || !returnDate) return null;
    return calculateReturnTimeline({
      pickupDate: journeyDate,
      pickupTime: journeyTime,
      returnDate,
      returnTime,
      returnDistanceKm,
    });
  }, [serviceType, journeyDate, journeyTime, returnDate, returnTime, returnDistanceKm]);

  // Calculated round-trip calendar days (e.g. 1 day, 2 days, 3 days)
  const tripDays = useMemo(() => {
    if (serviceType !== 'round_trip') return 1;
    return roundTripTimeline?.tripDays || 1;
  }, [serviceType, roundTripTimeline]);

  const currentFareQueryKey = useMemo(
    () =>
      JSON.stringify({
        serviceType,
        pickup: pickup || 'Ghaziabad',
        drop:
          serviceType === 'local_rental'
            ? ''
            : drop || (serviceType === 'airport_transfer' ? 'Delhi IGI Airport (T1, T2, T3)' : 'Nainital'),
        packageId: serviceType === 'local_rental' ? packageId : '',
        journeyDate,
        journeyTime,
        actualDist: serviceType === 'round_trip' ? actualRoundTripKm : routeData.distanceKm,
        tripDays: serviceType === 'round_trip' ? tripDays : 1,
      }),
    [serviceType, pickup, drop, packageId, journeyDate, journeyTime, actualRoundTripKm, routeData.distanceKm, tripDays]
  );
  const isLoadingFares = loadedFareKey !== currentFareQueryKey;

  // Fetch authoritative fares for ALL service types & vehicle categories from /api/public/calculate-fare
  useEffect(() => {
    let cancelled = false;
    const categories = ['hatchback', 'sedan', 'ertiga', 'suv-muv', 'innova', 'executive-suv'] as const;
    const safeOrigin = pickup || 'Ghaziabad';
    const safeDest =
      serviceType === 'local_rental'
        ? undefined
        : drop || (serviceType === 'airport_transfer' ? 'Delhi IGI Airport (T1, T2, T3)' : 'Nainital');
    const actualDist = serviceType === 'round_trip' ? actualRoundTripKm : routeData.distanceKm;

    Promise.all(
      categories.map(async (cat) => {
        const res = await fetch('/api/public/calculate-fare', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            serviceType,
            categoryId: cat,
            origin: safeOrigin,
            destination: safeDest,
            pickupAddress: safeOrigin,
            dropAddress: safeDest,
            packageId: serviceType === 'local_rental' ? packageId : undefined,
            actualDistanceKm: actualDist,
            numberOfDays: serviceType === 'round_trip' ? tripDays : 1,
            numberOfNights: serviceType === 'round_trip' ? Math.max(0, tripDays - 1) : 0,
            pickupDateTime: journeyDate ? `${journeyDate}T${journeyTime || '09:00'}:00` : undefined,
          }),
        });
        const data = await res.json();
        return { cat, ok: res.ok && data?.success && data?.fare, data };
      })
    )
      .then((results) => {
        if (cancelled) return;
        const next: Record<string, AuthoritativeQuote> = {};
        const nextErrors: Record<string, string> = {};
        let firstError: string | null = null;
        for (const r of results) {
          if (r.ok) {
            const f = r.data.fare;
            next[r.cat] = {
              customerPayable: f.customerPayable,
              tokenAmount: f.tokenAmount,
              balanceAmount: f.balanceAmount,
              baseFare: f.baseVehicleFare ?? f.baseFare ?? 0,
              preSurgeBaseFare: f.demandSurge?.originalBaseFare ?? f.baseVehicleFare ?? f.baseFare ?? 0,
              surgeAmount: f.demandSurge?.surgeAmount ?? 0,
              surgePercent: f.demandSurge?.adjustmentPercent ?? 0,
              surgeLabel: f.demandSurge?.tierLabel ?? '',
              demandCategory: f.demandSurge?.demandCategory ?? 'STANDARD',
              configVersion: f.configVersion ?? '',
              gstAmount: f.taxBreakdown?.gstAmount ?? 0,
              nightCharge: f.nightCharge ?? 0,
              driverAllowance: f.driverAllowance ?? 0,
              actualKm: f.actualKm ?? actualDist,
              billableKm: f.billableKm ?? actualDist,
            };
          } else {
            const msg = r.data?.message || 'Authoritative fare is currently unavailable for this vehicle.';
            nextErrors[r.cat] = msg;
            if (!firstError) firstError = msg;
          }
        }
        setAuthoritativeQuotes(next);
        setFareErrors(nextErrors);
        setGlobalFareError(Object.keys(next).length === 0 ? firstError : null);
        setLoadedFareKey(currentFareQueryKey);
      })
      .catch(() => {
        if (!cancelled) {
          setAuthoritativeQuotes({});
          setFareErrors({});
          setGlobalFareError('Unable to load authoritative fares from the pricing engine. Please contact dispatch.');
          setLoadedFareKey(currentFareQueryKey);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [currentFareQueryKey, serviceType, pickup, drop, packageId, journeyDate, journeyTime, actualRoundTripKm, routeData.distanceKm, tripDays]);

  // Handle Modify Form Submit
  const handleModifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editDate < todayStr) {
      alert('Departure date cannot be in the past.');
      return;
    }
    let safeTime = editTime;
    if (editDate === todayStr) {
      const minT = getMinTimeForToday();
      if (editTime < minT) {
        safeTime = minT;
        setEditTime(minT);
      }
    }
    if (editServiceType === 'round_trip') {
      if (editReturnDate && editReturnDate < editDate) {
        alert('Return date cannot be earlier than departure date.');
        return;
      }
      if (editReturnDate === editDate && editReturnTime <= safeTime) {
        alert('For same-day round trips, return departure time must be later than pickup time.');
        return;
      }
    }

    const nextDrop = editServiceType === 'local_rental' ? '' : editDrop;
    const nextFinalDrop = editServiceType === 'round_trip' ? (editFinalDrop || editPickup) : editPickup;
    setPickup(editPickup);
    setDrop(nextDrop);
    setFinalDrop(nextFinalDrop);
    setJourneyDate(editDate);
    setJourneyTime(safeTime);
    setReturnDate(editReturnDate);
    setReturnTime(editReturnTime);
    setServiceType(editServiceType);
    setPackageId(editPackageId);
    setIsModifyOpen(false);

    // Update URL shallowly
    const p = new URLSearchParams();
    p.set('serviceType', editServiceType);
    p.set('pickup', editPickup);
    if (editServiceType === 'local_rental') {
      p.set('packageId', editPackageId);
      p.set('city', editPickup);
    } else {
      p.set('drop', nextDrop);
    }
    p.set('date', editDate);
    p.set('time', safeTime);
    if (editServiceType === 'round_trip') {
      if (editReturnDate) p.set('returnDate', editReturnDate);
      if (editReturnTime) p.set('returnTime', editReturnTime);
      p.set('finalDrop', nextFinalDrop);
      p.set('outboundKm', String(outboundDistanceKm));
      p.set('returnKm', String(returnDistanceKm));
      p.set('distanceKm', String(outboundDistanceKm + returnDistanceKm));
      p.set('km', String(outboundDistanceKm + returnDistanceKm));
      p.set('days', String(roundTripTimeline?.tripDays || 1));
    }
    router.replace(`/cabs?${p.toString()}`);
  };

  // ---------------------------------------------------------------------------
  // BUILD COMPLETE 9-VEHICLE FLEET SERIES (MATCHING /fleet PAGE ORDER)
  // Series: 1. HATCHBACK -> 2. SEDAN -> 3. ERTIGA -> 4. SUV/MUV -> 5. INNOVA
  //         -> 6. INNOVA CRYSTA -> 7. TEMPO TRAVELLER -> 8. URBANIA -> 9. BUS
  // ---------------------------------------------------------------------------
  const vehiclesList = useMemo<VehicleCardData[]>(() => {
    const isOneWayOrAirport = serviceType === 'one_way' || serviceType === 'airport_transfer';
    const isNightPickup = (() => {
      if (!journeyTime) return false;
      try {
        const [h] = journeyTime.split(':').map(Number);
        return h >= 22 || h < 6;
      } catch {
        return false;
      }
    })();

    // Helper: Dynamic MakeMyTrip Inclusions according to trip type
    const getTripInclusions = (
      vehicleName: string,
      rateStr: string,
      tollAmt: number,
      taxAmt: number,
      nightAmt: number
    ): string[] => {
      const base = [
        `Doorstep pickup at your address in ${pickup}`,
        `Direct drop at exact destination in ${drop}`,
        `Clean, commercial ${vehicleName} with chauffeur`,
        'Driver Allowance & Fuel charges included',
        '24x7 Roadside Assistance & Live GPS Tracking',
        'Free Cancellation up to 24 hours before pickup',
      ];

      if (serviceType === 'one_way') {
        return [
          `All Highway Toll Taxes Included (${tollAmt > 0 ? `₹${tollAmt} via FASTag` : 'Included'})`,
          `Inter-State Border Entry Permits Included (${taxAmt > 0 ? `₹${taxAmt}` : 'Included'})`,
          'GST (5%) & Commercial Taxes Included',
          ...(nightAmt > 0 ? [`Driver Night Allowance Included (₹${nightAmt})`] : []),
          ...base,
        ];
      }
      if (serviceType === 'round_trip') {
        return [
          `Driver daily allowance included for full trip (${tripDays} days)`,
          `Minimum 250 km/day daily travel quota (${tripDays * 250} km total)`,
          ...(nightAmt > 0 ? [`Driver Night Allowance Included (₹${nightAmt})`] : []),
          ...base,
        ];
      }
      if (serviceType === 'local_rental') {
        return [
          'Full city package hours and kilometers included',
          'Unlimited local city stops within package',
          ...base,
        ];
      }
      return [
        'Airport terminal entry & toll charges included',
        '60 minutes complimentary flight arrival waiting time',
        'GST (5%) included',
        ...(nightAmt > 0 ? [`Night Arrival Allowance Included (₹${nightAmt})`] : []),
        ...base,
      ];
    };

    // Helper: Dynamic MakeMyTrip Exclusions according to trip type
    const getTripExclusions = (extraKmRate: string, isNight: boolean): string[] => {
      if (serviceType === 'one_way') {
        return [
          'Airport / Railway station parking charges (payable at actuals if incurred)',
          `Extra kilometers beyond primary destination route charged at ${extraKmRate}`,
          'Waiting charges beyond scheduled highway halts (₹150/hr after first 30 mins)',
          'Multiple pickup or drop deviations outside main corridor route',
        ];
      }
      if (serviceType === 'round_trip') {
        return [
          'Highway Toll Taxes & State Border Permits paid at actual toll booths during journey',
          'Airport / Monument / Hotel parking charges payable directly at actuals',
          `Kilometers driven beyond daily minimum quota charged at ${extraKmRate}`,
          ...(isNight ? [] : ['Driver night allowance (₹300/night if travel between 10:00 PM and 06:00 AM)']),
          'Multiple deviations outside designated route path',
        ];
      }
      if (serviceType === 'local_rental') {
        return [
          `Extra distance beyond package limit charged at ${extraKmRate}`,
          'Extra hours beyond package duration charged at ₹180 - ₹350/hour',
          'Parking tickets and toll plaza fees payable at actuals',
        ];
      }
      return [
        'Parking charges beyond complimentary 60 minutes paid at actuals to airport operator',
        `Extra local stops or route extensions charged at ${extraKmRate}`,
      ];
    };

    const buildCard = (
      key: string,
      filterKey: VehicleFilterKey,
      name: string,
      models: string,
      seats: string,
      bags: string,
      image: string,
      badge: string,
      badgeColor: string,
      perKmRate: string
    ): VehicleCardData => {
      // Calculate Tolls & State Border Passenger Taxes for this specific vehicle category
      const tollInfo = calculateRouteTolls(pickup, drop, key, serviceType === 'round_trip', routeData.distanceKm);
      const tollAmount = isOneWayOrAirport ? tollInfo.totalToll : 0;
      const stateTaxAmount = isOneWayOrAirport ? tollInfo.totalStateTax : 0;

      const authQuote = authoritativeQuotes[key];
      const finalBaseFare = authQuote ? authQuote.baseFare : 0;
      const preSurgeBaseFare = authQuote ? authQuote.preSurgeBaseFare : 0;
      const surgePercent = authQuote ? authQuote.surgePercent : 0;
      const surgeAmount = authQuote ? authQuote.surgeAmount : 0;
      const surgeLabel = authQuote ? authQuote.surgeLabel : '';
      const demandCategory = authQuote?.demandCategory;
      const configVersion = authQuote?.configVersion;
      const nightCharge = authQuote ? authQuote.nightCharge : 0;
      const gstAmount = authQuote ? authQuote.gstAmount : 0;
      const totalFare = authQuote ? authQuote.customerPayable : 0;
      const token = authQuote ? authQuote.tokenAmount : 0;
      const balance = authQuote ? authQuote.balanceAmount : 0;
      const isUnavailable = !isLoadingFares && (!authQuote || totalFare <= 0);
      const unavailableReason = isUnavailable
        ? (fareErrors[key] || globalFareError || 'Authoritative fare is currently unavailable for this route.')
        : undefined;

      const original = totalFare > 0 ? Math.round(totalFare * 1.12) : 0;
      const discountPercent = original > 0 ? Math.round(((original - totalFare) / original) * 100) : 0;

      return {
        key,
        filterKey,
        name,
        models,
        seats,
        bags,
        image,
        badge,
        badgeColor,
        baseFare: finalBaseFare,
        preSurgeBaseFare,
        surgePercent,
        surgeAmount,
        surgeLabel,
        demandCategory,
        configVersion,
        isUnavailable,
        unavailableReason,
        tollAmount,
        stateTaxAmount,
        nightCharge,
        isNightPickup,
        gstAmount,
        totalFare,
        originalPrice: original,
        discountText: discountPercent > 0 ? `${discountPercent}% OFF` : 'AUTHORITATIVE',
        tokenAmount: token,
        balanceAmount: balance,
        perKmRate,
        inclusions: getTripInclusions(name, perKmRate, tollAmount, stateTaxAmount, nightCharge),
        exclusions: getTripExclusions(perKmRate, isNightPickup),
        outboundKm: outboundDistanceKm,
        returnKm: returnDistanceKm,
        actualTotalKm: authQuote?.actualKm || actualRoundTripKm,
        billableKm: authQuote?.billableKm || Math.max(actualRoundTripKm, tripDays * 250),
        minDailyKm: tripDays * 250,
        distanceFare: finalBaseFare,
        driverAllowance: authQuote?.driverAllowance || 0,
        finalDropLocation: finalDrop || pickup,
        finalArrivalText: roundTripTimeline?.readableFinalArrival,
        tripDays,
      };
    };

    // Series ordered strictly as requested:
    // 1. HATCHBACK -> 2. SEDAN -> 3. ERTIGA -> 4. SUV/MUV -> 5. INNOVA
    // -> 6. INNOVA CRYSTA -> 7. TEMPO TRAVELLER -> 8. URBANIA -> 9. LUXURY BUS
    return [
      buildCard(
        'hatchback',
        'hatchback',
        'Hatchback',
        'Maruti WagonR, Swift, Celerio',
        '4 Seats',
        '2 Bags',
        '/fleet-brand/Hatchback.webp',
        'BUDGET VALUE',
        'bg-amber-600',
        '₹12/km'
      ),
      buildCard(
        'sedan',
        'sedan',
        'Sedan',
        'Maruti Dzire, Toyota Etios, Honda Amaze',
        '4 Seats',
        '3 Bags',
        '/fleet-brand/dzire.webp',
        'MOST POPULAR',
        'bg-emerald-600',
        '₹14/km'
      ),
      buildCard(
        'ertiga',
        'ertiga',
        'Maruti Ertiga',
        'Maruti Ertiga 6-Seater AC',
        '6 Seats',
        '4 Bags',
        '/fleet-brand/Ertiga.webp',
        'FAMILY CHOICE',
        'bg-blue-600',
        '₹16/km'
      ),
      buildCard(
        'suv-muv',
        'suv-muv',
        'SUV / MUV',
        'Renault Triber, Kia Carens, Mahindra Bolero (SUV / MPV)',
        '6/7 Seats',
        '4 Bags',
        '/fleet-brand/Ertiga.webp',
        'EXTRA SPACE',
        'bg-teal-700',
        '₹16/km'
      ),
      buildCard(
        'innova',
        'innova',
        'Toyota Innova',
        'Toyota Innova 7-Seater Classic',
        '7 Seats',
        '5 Bags',
        '/fleet-brand/Innova Crysta.webp',
        'COMFORT RIDE',
        'bg-indigo-700',
        '₹20/km'
      ),
      buildCard(
        'executive-suv',
        'executive-suv',
        'Innova Crysta',
        'Toyota Innova Crysta, Innova Hycross',
        '7 Seats',
        '5 Bags',
        '/fleet-brand/Innova Crysta.webp',
        'PREMIUM LUXURY',
        'bg-slate-900',
        '₹24/km'
      ),
    ];
  }, [
    routeData,
    serviceType,
    pickup,
    drop,
    packageId,
    tripDays,
    journeyTime,
    journeyDate,
    roundTripTimeline,
    finalDrop,
    outboundDistanceKm,
    returnDistanceKm,
    actualRoundTripKm,
    authoritativeQuotes,
    fareErrors,
    globalFareError,
    isLoadingFares,
  ]);

  // Filter vehicles by category tab
  const filteredVehicles = useMemo(() => {
    if (selectedFilter === 'all') return vehiclesList;
    return vehiclesList.filter((v) => v.filterKey === selectedFilter);
  }, [vehiclesList, selectedFilter]);

  // Build WhatsApp booking link (Unified Strict Urgent Taxis Format)
  const getWhatsAppLink = (v: VehicleCardData) => {
    const isRental = serviceType === 'local_rental';
    const serviceTitle =
      serviceType === 'one_way'
        ? 'One-way'
        : serviceType === 'round_trip'
        ? 'Round-trip'
        : isRental
        ? 'Local Rental'
        : 'Airport Transfer';
    const pageUrl = `https://urgenttaxis.com/cabs?${new URLSearchParams({
      pickup,
      ...(isRental ? { packageId } : { drop }),
      serviceType,
      ...(stops.length > 0 ? { stops: stops.join('|') } : {}),
      ...(serviceType === 'round_trip' && returnDate ? { returnDate, returnTime, finalDrop } : {}),
    }).toString()}`;

    const tripDistance = serviceType === 'round_trip'
      ? (v.billableKm || Math.max(actualRoundTripKm, tripDays * 250))
      : routeData.distanceKm;

    return generateWhatsAppLink({
      tripType: serviceTitle,
      pickup,
      drop: isRental ? undefined : drop,
      destination: isRental ? routeData.destination : undefined,
      stops: stops.length > 0 ? stops : undefined,
      journeyDate: formattedDate,
      pickupTime: formattedTime,
      returnDate: serviceType === 'round_trip' ? formattedReturnDate : undefined,
      returnTime: serviceType === 'round_trip' ? formattedReturnTime : undefined,
      durationDays: serviceType === 'round_trip' ? (v.tripDays || tripDays) : undefined,
      distance: isRental ? `${routeData.distanceKm} KM (Package Limit)` : tripDistance,
      vehicleCategory: v.name,
      vehicleModel: v.models,
      capacity: `${v.seats} • ${v.bags}`,
      baseFare: v.baseFare,
      estimatedToll: v.tollAmount,
      estimatedStateTax: v.stateTaxAmount,
      nightCharges: v.nightCharge,
      gst: v.gstAmount,
      totalFare: v.totalFare,
      tokenAmount: v.tokenAmount,
      balanceAmount: v.balanceAmount,
      pageUrl,
    });
  };

  // Build Checkout link leading directly to Step 3
  const getCheckoutLink = (v: VehicleCardData) => {
    const isRental = serviceType === 'local_rental';
    const vehicleAddOns = (selectedAddOnsMap[v.key] || []).filter((id) => isAddOnSupported(id, v.key));
    const addOnTotal = vehicleAddOns.reduce((sum, id) => sum + (BOOKING_ADDONS[id]?.price || 300), 0);
    const effectiveFare = v.totalFare + addOnTotal;
    const p = new URLSearchParams({
      serviceType,
      categoryId: v.key,
      pickup,
      origin: pickup,
      date: journeyDate,
      time: journeyTime,
      fare: String(effectiveFare),
      estimatedFare: String(effectiveFare),
      km: String(serviceType === 'round_trip' ? (v.billableKm || Math.max(actualRoundTripKm, tripDays * 250)) : routeData.distanceKm),
    });
    if (vehicleAddOns.length > 0) {
      p.set('addOns', vehicleAddOns.join(','));
    }
    if (isRental) {
      p.set('packageId', packageId);
      p.set('city', pickup);
    } else {
      p.set('drop', drop);
      p.set('destination', drop);
    }
    if (stops.length > 0) {
      p.set('stops', stops.join('|'));
    }
    if (serviceType === 'round_trip') {
      if (returnDate) p.set('returnDate', returnDate);
      if (returnTime) p.set('returnTime', returnTime);
      if (finalDrop) p.set('finalDrop', finalDrop);
      p.set('outboundKm', String(v.outboundKm || outboundDistanceKm));
      p.set('returnKm', String(v.returnKm || returnDistanceKm));
      p.set('actualKm', String(v.actualTotalKm || actualRoundTripKm));
      p.set('billableKm', String(v.billableKm || Math.max(actualRoundTripKm, tripDays * 250)));
      p.set('days', String(v.tripDays || tripDays));
      if (v.finalArrivalText) p.set('finalArrival', v.finalArrivalText);
    }
    return `/checkout?${p.toString()}`;
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16 font-sans">
      
      {/* ── 1. MMT TRIP SUMMARY HEADER BAR ── */}
      <section className="relative overflow-hidden bg-[#0a1128] text-white pt-6 pb-12 px-4 sm:px-6 lg:px-8 shadow-xl border-b border-white/10">
        {/* Authentic Dotted Pattern matching Footer & Master Theme */}
        <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#38bdf8_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />
        <div className="relative z-10 max-w-7xl mx-auto space-y-4">
          
          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400">
            <Link href="/" className="hover:text-white transition-colors">
              Home
            </Link>
            <span>/</span>
            <span className="text-emerald-400 font-semibold">Available Cabs</span>
          </nav>

          {/* 4-Step Booking Progress Tracker (MakeMyTrip Style) */}
          <div className="flex items-center gap-2 sm:gap-3 overflow-x-auto py-2 text-xs font-bold border-b border-white/10 scrollbar-hide">
            <div className="flex items-center gap-1.5 text-emerald-400 shrink-0">
              <span className="w-5 h-5 rounded-full bg-emerald-500/20 border border-emerald-400 flex items-center justify-center text-[10px]">
                ✓
              </span>
              <span>1. Search Route</span>
            </div>
            <span className="text-white/30 shrink-0">➔</span>
            <div className="flex items-center gap-1.5 text-white bg-emerald-600/30 border border-emerald-400 px-3 py-1 rounded-full shrink-0 shadow-xs">
              <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[10px]">
                2
              </span>
              <span>2. Select Vehicle</span>
            </div>
            <span className="text-white/30 shrink-0">➔</span>
            <div className="flex items-center gap-1.5 text-slate-400 shrink-0">
              <span className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center text-[10px]">
                3
              </span>
              <span>3. Trip Details</span>
            </div>
            <span className="text-white/30 shrink-0">➔</span>
            <div className="flex items-center gap-1.5 text-slate-400 shrink-0">
              <span className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center text-[10px]">
                4
              </span>
              <span>4. Booking Confirmed</span>
            </div>
          </div>

          {/* Active Search Summary Card */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 bg-brand-green text-white rounded-full text-[10px] font-black uppercase tracking-wider">
                  {serviceType === 'one_way'
                    ? 'One-Way Outstation'
                    : serviceType === 'round_trip'
                    ? 'Round-Trip Outstation'
                    : serviceType === 'local_rental'
                    ? 'Hourly Rental'
                    : 'Airport Transfer'}
                </span>
                {routeData.isHillRoute && (
                  <span className="px-2.5 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-400/30 rounded-full text-[11px] font-bold">
                    Scenic Hill Route
                  </span>
                )}
              </div>

              {/* Origin ➔ Destination */}
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-white tracking-tight flex items-center gap-2 flex-wrap">
                {serviceType === 'local_rental' ? (
                  <span>{displayPickup} Hourly Cab Rentals</span>
                ) : (
                  <span>{pickup && drop ? `${displayPickup} to ${displayDrop} Cabs` : 'Available Cabs'}</span>
                )}
              </h1>
              {serviceType === 'local_rental' && (
                <p className="text-xs sm:text-sm text-emerald-300 font-bold">
                  Package: {routeData.destination || '8 Hours / 80 KM Local City Package'}
                </p>
              )}
              {stops.length > 0 && serviceType !== 'local_rental' && (
                <div className="flex items-center gap-1.5 text-xs text-amber-300 font-semibold bg-amber-950/40 border border-amber-500/30 px-3 py-1 rounded-lg w-fit">
                  <span>🚩 Via Stops:</span>
                  <span className="font-bold text-white">{stops.join(' ➔ ')}</span>
                </div>
              )}

              {/* Accurate Highway Distance & Driving Duration (Zero Fake Data) */}
              <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs font-semibold text-slate-300 pt-1">
                <div className="flex items-center gap-1.5 bg-white/10 px-3 py-1 rounded-lg">
                  <FaRoad className="text-emerald-400" />
                  <span className="text-white font-bold">
                    {serviceType === 'round_trip' ? Math.max(routeData.distanceKm * 2, tripDays * 250) : routeData.distanceKm} km
                  </span>
                  <span className="text-slate-400 text-[11px]">
                    {serviceType === 'round_trip' ? 'Round-Trip Total' : serviceType === 'local_rental' ? 'Package Limit' : 'Highway'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 bg-white/10 px-3 py-1 rounded-lg">
                  <FaClock className="text-emerald-400" />
                  <span className="text-white font-bold">~{routeData.durationText}</span>
                  <span className="text-slate-400 text-[11px]">
                    {serviceType === 'local_rental' ? 'Usage Window' : 'Duration'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 bg-white/10 px-3 py-1 rounded-lg">
                  <FaCalendarAlt className="text-emerald-400" />
                  <span className="text-white font-bold">{formattedDate}</span>
                  <span className="text-slate-400 text-[11px]">at {formattedTime}</span>
                </div>
                {serviceType === 'round_trip' && (
                  <div className="flex items-center gap-1.5 bg-emerald-500/20 border border-emerald-400/30 px-3 py-1 rounded-lg">
                    <span className="text-emerald-300 font-bold">🔄 Return:</span>
                    <span className="text-white font-bold">{formattedReturnDate || 'Flexible'}</span>
                    <span className="text-emerald-300 text-[11px] font-bold">({tripDays} {tripDays === 1 ? 'Day' : 'Days'})</span>
                  </div>
                )}
              </div>
            </div>

            {/* Modify Search Button */}
            <div className="shrink-0 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsModifyOpen(!isModifyOpen)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-emerald-50 hover:text-emerald-800 font-black text-xs uppercase tracking-wider transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer border border-white"
              >
                {isModifyOpen ? (
                  <>
                    <FaTimes className="w-3.5 h-3.5 text-red-500" />
                    <span>Close</span>
                  </>
                ) : (
                  <>
                    <FaEdit className="w-3.5 h-3.5 text-brand-green" />
                    <span>Modify Search</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* ── Collapsible MMT Modify Search Drawer ── */}
          {isModifyOpen && (
            <form
              onSubmit={handleModifySubmit}
              className="bg-white rounded-2xl p-4 sm:p-5 text-slate-900 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in slide-in-from-top-3 duration-200"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-black uppercase text-slate-700 tracking-wider">
                  Update Trip Details
                </span>
                <span className="text-[11px] text-slate-500">Universal distance &amp; fare calculated for any address</span>
              </div>

              {/* Trip Type Selector Pills (MakeMyTrip Style) */}
              <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-slate-100">
                {[
                  { id: 'one_way', label: 'One-Way Outstation', icon: '➔' },
                  { id: 'round_trip', label: 'Round-Trip Outstation', icon: '⇄' },
                  { id: 'local_rental', label: 'Hourly Local Rental', icon: '⏱️' },
                  { id: 'airport_transfer', label: 'Airport Transfer', icon: '✈️' },
                ].map((tab) => {
                  const isCurrent = editServiceType === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        const newType = tab.id as BookingServiceType;
                        setEditServiceType(newType);
                        if (newType === 'local_rental') {
                          setEditDrop('');
                        } else if (!editDrop) {
                          setEditDrop('Nainital, Uttarakhand');
                        }
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                        isCurrent
                          ? 'bg-[#1a419c] text-white shadow-xs ring-2 ring-[#1a419c]/20'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold'
                      }`}
                    >
                      <span>{tab.icon}</span>
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Dynamic Form Fields based on Trip Type */}
              {editServiceType === 'local_rental' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {/* City for Rental */}
                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      City for Rental
                    </label>
                    <input
                      type="text"
                      value={editPickup}
                      onChange={(e) => setEditPickup(e.target.value)}
                      placeholder="Enter city (e.g. Ghaziabad, Delhi, Noida)"
                      className="w-full bg-transparent font-bold text-sm text-slate-900 focus:outline-none mt-1"
                      required
                    />
                  </div>

                  {/* Select Rental Package */}
                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Select Rental Package
                    </label>
                    <select
                      value={editPackageId}
                      onChange={(e) => setEditPackageId(e.target.value as HourlyRentalPackageId)}
                      className="w-full bg-transparent font-bold text-sm text-slate-900 focus:outline-none mt-1 cursor-pointer"
                    >
                      {HOURLY_RENTAL_PACKAGES.map((pkg) => (
                        <option key={pkg.id} value={pkg.id}>
                          {pkg.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Departure Date */}
                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Pickup Date
                    </label>
                    <input
                      type="date"
                      min={todayStr}
                      value={editDate}
                      onChange={(e) => {
                        let newD = e.target.value;
                        if (!newD || newD < todayStr) newD = todayStr;
                        setEditDate(newD);
                        setEditTime((prev) => clampTimeToAvailable(prev, newD));
                      }}
                      className="w-full bg-transparent font-bold text-sm text-slate-900 focus:outline-none mt-1 cursor-pointer"
                      required
                    />
                  </div>

                  {/* Time */}
                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Pickup Time
                    </label>
                    <select
                      value={clampTimeToAvailable(editTime, editDate)}
                      onChange={(e) => setEditTime(clampTimeToAvailable(e.target.value, editDate))}
                      className="w-full bg-transparent font-bold text-sm text-slate-900 focus:outline-none mt-1 cursor-pointer"
                      required
                    >
                      {getAvailableTimeSlots(editDate).map((slot) => (
                        <option key={slot.value} value={slot.value}>
                          {slot.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className={`grid grid-cols-1 sm:grid-cols-2 ${editServiceType === 'round_trip' ? 'lg:grid-cols-4' : 'lg:grid-cols-4'} gap-3`}>
                    {/* Pickup City */}
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        Pickup Location / Address
                      </label>
                      <input
                        type="text"
                        value={editPickup}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditPickup(val);
                          if (!editFinalDrop || editFinalDrop === editPickup) {
                            setEditFinalDrop(val);
                          }
                        }}
                        placeholder="Enter pickup address or city"
                        className="w-full bg-transparent font-bold text-sm text-slate-900 focus:outline-none mt-1"
                        required
                      />
                    </div>

                    {/* Drop City */}
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        Drop Destination / Address
                      </label>
                      <input
                        type="text"
                        value={editDrop}
                        onChange={(e) => setEditDrop(e.target.value)}
                        placeholder="Enter drop address or city"
                        className="w-full bg-transparent font-bold text-sm text-slate-900 focus:outline-none mt-1"
                        required
                      />
                    </div>

                    {/* Departure Date */}
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        Departure Date
                      </label>
                      <input
                        type="date"
                        min={todayStr}
                        value={editDate}
                        onChange={(e) => {
                          let newD = e.target.value;
                          if (!newD || newD < todayStr) newD = todayStr;
                          setEditDate(newD);
                          const validPickupT = clampTimeToAvailable(editTime, newD);
                          if (validPickupT !== editTime) setEditTime(validPickupT);
                          if (editReturnDate && editReturnDate < newD) {
                            setEditReturnDate(newD);
                            setEditReturnTime((prev) => clampTimeToAvailable(prev, newD, validPickupT, true));
                          } else if (editReturnDate === newD) {
                            setEditReturnTime((prev) => clampTimeToAvailable(prev, newD, validPickupT, true));
                          }
                        }}
                        className="w-full bg-transparent font-bold text-sm text-slate-900 focus:outline-none mt-1 cursor-pointer"
                        required
                      />
                    </div>

                    {/* Pickup Time */}
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        Pickup Time
                      </label>
                      <select
                        value={clampTimeToAvailable(editTime, editDate)}
                        onChange={(e) => {
                          const validT = clampTimeToAvailable(e.target.value, editDate);
                          setEditTime(validT);
                          if (editReturnDate === editDate && editReturnTime < validT) {
                            setEditReturnTime(clampTimeToAvailable(editReturnTime, editReturnDate, validT, true));
                          }
                        }}
                        className="w-full bg-transparent font-bold text-sm text-slate-900 focus:outline-none mt-1 cursor-pointer"
                        required
                      >
                        {getAvailableTimeSlots(editDate).map((slot) => (
                          <option key={slot.value} value={slot.value}>
                            {slot.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Return Journey Row (Round-Trip Only) */}
                  {editServiceType === 'round_trip' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-blue-50/60 rounded-xl border border-blue-200/80">
                      {/* Return Date */}
                      <div className="bg-white p-2.5 rounded-lg border border-blue-200">
                        <label className="block text-[10px] font-bold text-blue-900 uppercase tracking-wider">
                          Return Journey Date
                        </label>
                        <input
                          type="date"
                          min={editDate || todayStr}
                          value={editReturnDate}
                          onChange={(e) => {
                            const minR = editDate || todayStr;
                            let newR = e.target.value;
                            if (!newR || newR < minR) newR = minR;
                            setEditReturnDate(newR);
                            setEditReturnTime((prev) =>
                              clampTimeToAvailable(prev, newR, newR === editDate ? editTime : undefined, true)
                            );
                          }}
                          className="w-full bg-transparent font-bold text-sm text-slate-900 focus:outline-none mt-1 cursor-pointer"
                          required
                        />
                      </div>

                      {/* Return Departure Time */}
                      <div className="bg-white p-2.5 rounded-lg border border-blue-200">
                        <label className="block text-[10px] font-bold text-blue-900 uppercase tracking-wider">
                          Return Departure Time
                        </label>
                        <select
                          value={clampTimeToAvailable(
                            editReturnTime,
                            editReturnDate || editDate,
                            (editReturnDate || editDate) === editDate ? editTime : undefined,
                            true
                          )}
                          onChange={(e) => setEditReturnTime(e.target.value)}
                          className="w-full bg-transparent font-bold text-sm text-slate-900 focus:outline-none mt-1 cursor-pointer"
                          required
                        >
                          {getAvailableTimeSlots(
                            editReturnDate || editDate,
                            (editReturnDate || editDate) === editDate ? editTime : undefined,
                            true
                          ).map((slot) => (
                            <option key={slot.value} value={slot.value}>
                              {slot.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Final Return Drop Location */}
                      <div className="bg-white p-2.5 rounded-lg border border-blue-200">
                        <label className="block text-[10px] font-bold text-blue-900 uppercase tracking-wider">
                          Final Return Drop Address
                        </label>
                        <input
                          type="text"
                          value={editFinalDrop}
                          onChange={(e) => setEditFinalDrop(e.target.value)}
                          placeholder="Defaults to pickup address"
                          className="w-full bg-transparent font-bold text-sm text-slate-900 focus:outline-none mt-1"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModifyOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-[#059669] hover:bg-[#047857] text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-md transition-all cursor-pointer"
                >
                  Update Cabs
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* ── 2. MAIN VEHICLE SELECTION CONTAINER ── */}
      <main className="max-w-7xl mx-auto px-3 sm:px-5 lg:px-6 -mt-4 space-y-4">
        
        {/* MMT Category Filter Pills (Strictly Ordered Fleet Series) */}
        <div className="bg-white rounded-2xl p-3 shadow-md border border-slate-200/90 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto hide-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedFilter('all')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                selectedFilter === 'all'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold'
              }`}
            >
              All Vehicles ({vehiclesList.length})
            </button>
            <button
              type="button"
              onClick={() => setSelectedFilter('hatchback')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                selectedFilter === 'hatchback'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold'
              }`}
            >
              🚕 Hatchback
            </button>
            <button
              type="button"
              onClick={() => setSelectedFilter('sedan')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                selectedFilter === 'sedan'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold'
              }`}
            >
              🚗 Sedan
            </button>
            <button
              type="button"
              onClick={() => setSelectedFilter('ertiga')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                selectedFilter === 'ertiga'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold'
              }`}
            >
              🚙 Maruti Ertiga
            </button>
            <button
              type="button"
              onClick={() => setSelectedFilter('suv-muv')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                selectedFilter === 'suv-muv'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold'
              }`}
            >
              🚙 SUV / MUV
            </button>
            <button
              type="button"
              onClick={() => setSelectedFilter('innova')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                selectedFilter === 'innova'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold'
              }`}
            >
              ⭐ Toyota Innova
            </button>
            <button
              type="button"
              onClick={() => setSelectedFilter('executive-suv')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                selectedFilter === 'executive-suv'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold'
              }`}
            >
              ✨ Innova Crysta
            </button>

          </div>

          <div className="text-xs text-slate-500 font-bold hidden xl:flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>All Fares 100% Guaranteed</span>
          </div>
        </div>

        {/* MMT Assurance Badges */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 text-xs">
          <div className="bg-emerald-50/80 border border-emerald-200/80 p-2.5 rounded-xl flex items-center gap-2">
            <FaShieldAlt className="text-emerald-700 text-base shrink-0" />
            <div>
              <span className="font-black text-emerald-950 block text-[11px] leading-tight">30% Online Token</span>
              <span className="text-[10px] text-emerald-800 leading-none">100% Refundable up to 24 hrs</span>
            </div>
          </div>
          <div className="bg-blue-50/80 border border-blue-200/80 p-2.5 rounded-xl flex items-center gap-2">
            <FaCheckCircle className="text-blue-700 text-base shrink-0" />
            <div>
              <span className="font-black text-blue-950 block text-[11px] leading-tight">70% Driver Balance</span>
              <span className="text-[10px] text-blue-800 leading-none">Paid at start of your trip</span>
            </div>
          </div>
          <div className="bg-slate-100 border border-slate-200/90 p-2.5 rounded-xl flex items-center gap-2">
            <FaRoad className="text-slate-700 text-base shrink-0" />
            <div>
              <span className="font-black text-slate-900 block text-[11px] leading-tight">Zero Hidden Costs</span>
              <span className="text-[10px] text-slate-600 leading-none">Fuel, Driver &amp; Taxes Included</span>
            </div>
          </div>
          <div className="bg-slate-100 border border-slate-200 p-2.5 rounded-xl flex items-center gap-2">
            <FaSnowflake className="text-slate-700 text-base shrink-0" />
            <div>
              <span className="font-black text-slate-900 block text-[11px] leading-tight">AC &amp; GPS Fleet</span>
              <span className="text-[10px] text-slate-600 leading-none">Verified Highway Chauffeur</span>
            </div>
          </div>
        </div>

        {/* ── 3. VEHICLE LISTING CARDS (MMT Inclusions & Exclusions) ── */}
        <div id="cab-selection-panel" className="space-y-4">
          {globalFareError && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs font-semibold text-amber-900">
              ⚠️ {globalFareError}
            </div>
          )}
          {filteredVehicles.map((vehicle) => {
            const activeTab = activeTabMap[vehicle.key] || 'inclusions';
            const vehicleAddOns = (selectedAddOnsMap[vehicle.key] || []).filter((id) =>
              isAddOnSupported(id, vehicle.key)
            );
            const addOnTotal = vehicleAddOns.reduce(
              (sum, id) => sum + (BOOKING_ADDONS[id]?.price || 300),
              0
            );
            const effectiveTotalFare = vehicle.totalFare + addOnTotal;
            const effectiveTokenAmount =
              addOnTotal === 0 && vehicle.tokenAmount > 0
                ? vehicle.tokenAmount
                : Math.round(effectiveTotalFare * 0.3);
            const effectiveBalanceAmount = Math.max(0, effectiveTotalFare - effectiveTokenAmount);

            return (
              <div
                key={vehicle.key}
                className="bg-white rounded-3xl border border-slate-200 shadow-md hover:shadow-xl transition-all overflow-hidden flex flex-col"
              >
                <div className="flex flex-col lg:flex-row">
                {/* Col 1: Vehicle Photo & Specs */}
                <div className="lg:w-72 p-5 bg-gradient-to-br from-slate-50 to-slate-100 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-200">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span
                        className={`px-2.5 py-0.5 text-white rounded-full text-[10px] font-black uppercase tracking-wider ${vehicle.badgeColor}`}
                      >
                        {vehicle.badge}
                      </span>
                      <span className="flex items-center gap-1 text-[11px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200/60">
                        <FaStar className="w-2.5 h-2.5" /> 4.9 / 5
                      </span>
                    </div>

                    <div className="relative aspect-[16/10] lg:aspect-auto lg:h-36 w-full rounded-2xl overflow-hidden my-2 bg-white/60">
                      <Image
                        src={vehicle.image}
                        alt={`${vehicle.name} cab for ${displayPickup} to ${displayDrop}`}
                        fill
                        className="object-contain p-1 hover:scale-105 transition-transform duration-300"
                        sizes="(max-width: 1024px) 100vw, 300px"
                        priority={vehicle.key === 'sedan'}
                      />
                    </div>

                    <h3 className="text-lg font-black text-slate-900">{vehicle.name}</h3>
                    <p className="text-xs text-slate-500 font-medium">{vehicle.models}</p>
                  </div>

                  {/* Specs Chips */}
                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200/80 text-[11px] font-bold text-slate-700 mt-2">
                    <span className="flex items-center gap-1 bg-white px-2 py-1 rounded-md border border-slate-200">
                      <FaUserFriends className="text-brand-blue" />
                      <span>{vehicle.seats}</span>
                    </span>
                    <span className="flex items-center gap-1 bg-white px-2 py-1 rounded-md border border-slate-200">
                      <FaSuitcase className="text-brand-green" />
                      <span>{vehicle.bags}</span>
                    </span>
                    <span className="flex items-center gap-1 bg-white px-2 py-1 rounded-md border border-slate-200">
                      <FaSnowflake className="text-sky-500" />
                      <span>Chilled AC</span>
                    </span>
                  </div>
                </div>

                {/* Col 2: MakeMyTrip Authentic Inclusions & Exclusions */}
                <div className="flex-1 min-w-0 p-3.5 sm:p-4 flex flex-col justify-between space-y-3">
                  <div>
                    {/* MakeMyTrip Inclusions vs Exclusions Toggle Buttons */}
                    <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2 mb-3">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveTabMap((prev) => ({ ...prev, [vehicle.key]: 'inclusions' }))
                        }
                        className={`text-xs font-black uppercase tracking-wider pb-1 transition-all flex items-center gap-1.5 cursor-pointer ${
                          activeTab === 'inclusions'
                            ? 'text-emerald-700 border-b-2 border-emerald-600'
                            : 'text-slate-400 hover:text-slate-600'
                        }`}
                      >
                        <FaCheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Included in Fare ({vehicle.inclusions.length})</span>
                      </button>

                      <span className="text-slate-300">|</span>

                      <button
                        type="button"
                        onClick={() =>
                          setActiveTabMap((prev) => ({ ...prev, [vehicle.key]: 'exclusions' }))
                        }
                        className={`text-xs font-black uppercase tracking-wider pb-1 transition-all flex items-center gap-1.5 cursor-pointer ${
                          activeTab === 'exclusions'
                            ? 'text-slate-900 border-b-2 border-slate-900'
                            : 'text-slate-400 hover:text-slate-600'
                        }`}
                      >
                        <FaInfoCircle className="w-3.5 h-3.5 text-amber-600" />
                        <span>Excluded / Extra Charges ({vehicle.exclusions.length})</span>
                      </button>

                      <span className="text-slate-300">|</span>

                      <button
                        type="button"
                        onClick={() =>
                          setActiveTabMap((prev) => ({ ...prev, [vehicle.key]: 'tolls' }))
                        }
                        className={`text-xs font-black uppercase tracking-wider pb-1 transition-all flex items-center gap-1.5 cursor-pointer ${
                          activeTab === 'tolls'
                            ? 'text-brand-blue border-b-2 border-brand-blue'
                            : 'text-slate-400 hover:text-slate-600'
                        }`}
                      >
                        <FaRoad className="w-3.5 h-3.5 text-brand-blue" />
                        <span>Fare Breakup &amp; Tolls</span>
                      </button>
                    </div>

                    {/* Tab 1: Inclusions List */}
                    {activeTab === 'inclusions' && (
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-medium text-slate-700 animate-in fade-in duration-150">
                        {vehicle.inclusions.map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <FaCheckCircle className="text-emerald-600 w-3.5 h-3.5 mt-0.5 shrink-0" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Tab 2: Exclusions List */}
                    {activeTab === 'exclusions' && (
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-medium text-slate-700 animate-in fade-in duration-150">
                        {vehicle.exclusions.map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2 text-slate-600">
                            <FaTimesCircle className="text-amber-500 w-3.5 h-3.5 mt-0.5 shrink-0" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Tab 3: Detailed Fare Breakup, Highway Tolls & State Tax */}
                    {activeTab === 'tolls' && (() => {
                      const tollInfo = calculateRouteTolls(
                        pickup,
                        drop,
                        vehicle.key,
                        serviceType === 'round_trip',
                        routeData.distanceKm
                      );

                      return (
                        <div className="space-y-3 animate-in fade-in duration-150 text-xs">
                          {/* Itemized Fare Summary Table */}
                          <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                            <div className="p-2.5 bg-slate-50 border-b border-slate-200 font-bold text-slate-800 flex items-center justify-between text-[11px] uppercase tracking-wider">
                              <span>Transparent Fare Breakup</span>
                              <span className="text-brand-green font-black">
                                {isOneWayOrAirport ? 'All-Inclusive' : 'Tolls Excluded'}
                              </span>
                            </div>
                            <div className="p-3 space-y-1.5 text-xs">
                              {serviceType === 'round_trip' ? (
                                <>
                                  <div className="flex items-center justify-between text-slate-700">
                                    <span>Outbound Leg ({displayPickup} ➔ {displayDrop}):</span>
                                    <span className="font-bold text-slate-900">{vehicle.outboundKm || routeData.distanceKm} km</span>
                                  </div>
                                  <div className="flex items-center justify-between text-slate-700">
                                    <span>Return Leg ({displayDrop} ➔ {vehicle.finalDropLocation || displayPickup}):</span>
                                    <span className="font-bold text-slate-900">{vehicle.returnKm || routeData.distanceKm} km</span>
                                  </div>
                                  <div className="flex items-center justify-between text-slate-700">
                                    <span>Total Actual Road Distance:</span>
                                    <span className="font-bold text-slate-900">{vehicle.actualTotalKm || (routeData.distanceKm * 2)} km</span>
                                  </div>
                                  <div className="flex items-center justify-between text-slate-700">
                                    <span>Minimum Daily Quota ({vehicle.tripDays || tripDays} Days × 250 km):</span>
                                    <span className="font-bold text-blue-700">{vehicle.minDailyKm || ((vehicle.tripDays || tripDays) * 250)} km</span>
                                  </div>
                                  <div className="flex items-center justify-between text-slate-700 bg-blue-50/70 p-1 rounded">
                                    <span className="font-semibold text-blue-950">Billable Kilometres:</span>
                                    <span className="font-black text-blue-950">{vehicle.billableKm || Math.max(actualRoundTripKm, tripDays * 250)} km</span>
                                  </div>
                                  <div className="flex items-center justify-between text-slate-700">
                                    <span>Base Distance Fare ({vehicle.billableKm || Math.max(actualRoundTripKm, tripDays * 250)} km × {vehicle.perKmRate}):</span>
                                    <span className="font-bold text-slate-900">₹{(vehicle.distanceFare || vehicle.baseFare).toLocaleString('en-IN')}</span>
                                  </div>
                                  {(vehicle.driverAllowance || 0) > 0 && (
                                    <div className="flex items-center justify-between text-slate-700">
                                      <span>Driver Daily Allowance ({vehicle.tripDays || tripDays} Days):</span>
                                      <span className="font-bold text-slate-900">₹{(vehicle.driverAllowance || 0).toLocaleString('en-IN')}</span>
                                    </div>
                                  )}
                                  {vehicle.finalArrivalText && (
                                    <div className="flex items-center justify-between text-[11px] text-emerald-800 bg-emerald-50/70 p-1 rounded">
                                      <span>Est. Final Arrival:</span>
                                      <span className="font-bold text-emerald-950">{vehicle.finalArrivalText}</span>
                                    </div>
                                  )}
                                </>
                              ) : (
                                <div className="space-y-1 text-slate-700">
                                  <div className="flex items-center justify-between">
                                    <span>Base Distance Fare ({routeData.distanceKm} km):</span>
                                    <span className="font-bold text-slate-900">
                                      ₹{(vehicle.surgeAmount > 0 ? vehicle.preSurgeBaseFare : vehicle.baseFare).toLocaleString('en-IN')}
                                    </span>
                                  </div>
                                  {vehicle.surgeAmount > 0 && (
                                    <div className="flex items-center justify-between text-amber-800 bg-amber-50/70 px-1.5 py-0.5 rounded font-semibold">
                                      <span>Demand Surge (+{vehicle.surgePercent}% • {vehicle.surgeLabel}):</span>
                                      <span className="font-bold">+₹{vehicle.surgeAmount.toLocaleString('en-IN')}</span>
                                    </div>
                                  )}
                                </div>
                              )}
                              {isOneWayOrAirport ? (
                                <>
                                  <div className="flex items-center justify-between text-slate-700">
                                    <span>Highway Toll Taxes ({tollInfo.tollPlazas.length} Plazas):</span>
                                    <span className="font-bold text-emerald-700">
                                      ₹{vehicle.tollAmount} (Included via FASTag)
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between text-slate-700">
                                    <span>State Border Passenger Taxes:</span>
                                    <span className="font-bold text-emerald-700">
                                      ₹{vehicle.stateTaxAmount} (Included)
                                    </span>
                                  </div>
                                  {vehicle.nightCharge > 0 && (
                                    <div className="flex items-center justify-between text-indigo-800 bg-indigo-50/70 p-1 rounded font-semibold">
                                      <span>Driver Night Allowance (10:00 PM – 06:00 AM):</span>
                                      <span className="font-black text-indigo-900">₹{vehicle.nightCharge} (Included)</span>
                                    </div>
                                  )}
                                  <div className="flex items-center justify-between text-slate-700">
                                    <span>Statutory GST (5%):</span>
                                    <span className="font-bold text-slate-900">₹{vehicle.gstAmount.toLocaleString('en-IN')} (Included)</span>
                                  </div>
                                </>
                              ) : (
                                <>
                                  <div className="flex items-center justify-between text-slate-700">
                                    <span>Tolls, State Taxes &amp; Parking:</span>
                                    <span className="font-bold text-slate-600">Extra at actuals</span>
                                  </div>
                                  {vehicle.nightCharge > 0 && (
                                    <div className="flex items-center justify-between text-indigo-800 bg-indigo-50/70 p-1 rounded font-semibold">
                                      <span>Driver Night Allowance (10:00 PM – 06:00 AM):</span>
                                      <span className="font-black text-indigo-900">₹{vehicle.nightCharge}</span>
                                    </div>
                                  )}
                                </>
                              )}
                              <div className="pt-2 border-t border-slate-200 flex items-center justify-between font-black text-sm text-[#0a1128]">
                                <span>Total Booking Fare:</span>
                                <span className="text-emerald-700">₹{vehicle.totalFare.toLocaleString('en-IN')}</span>
                              </div>
                            </div>
                          </div>

                          {/* Highway Toll Plazas Sub-breakdown (Only for One-Way & Airport where tolls are included) */}
                          {isOneWayOrAirport && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                              <span>Highway Toll Plazas ({tollInfo.tollPlazas.length})</span>
                              <span>One-Way</span>
                            </div>
                            {tollInfo.tollPlazas.length > 0 ? (
                              <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                                {tollInfo.tollPlazas.map((p) => (
                                  <div
                                    key={p.id}
                                    className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-200/60"
                                  >
                                    <div>
                                      <div className="font-bold text-slate-800 text-[11px]">{p.name}</div>
                                      <div className="text-[10px] text-slate-400">{p.highway}</div>
                                    </div>
                                    <span className="font-black text-slate-900 tabular-nums text-xs">
                                      ₹{p.appliedRate}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/60 text-slate-600 text-[11px]">
                                No NHAI highway toll plazas on this direct route corridor (₹0 Toll).
                              </div>
                            )}
                          </div>
                          )}

                          {/* State Commercial Border Taxes & Municipal Permits Breakdown (Only for One-Way & Airport) */}
                          {isOneWayOrAirport && tollInfo.stateTaxes.length > 0 && (
                            <div className="space-y-1.5 pt-1">
                              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                <span>State Border Taxes & Municipal Permits ({tollInfo.stateTaxes.length})</span>
                                <span className="text-emerald-700 font-bold">Total: ₹{tollInfo.totalStateTax}</span>
                              </div>
                              <div className="space-y-1">
                                {tollInfo.stateTaxes.map((st, sidx) => (
                                  <div
                                    key={sidx}
                                    className="flex items-center justify-between p-2 rounded-lg bg-emerald-50/70 border border-emerald-200/70 text-xs"
                                  >
                                    <div>
                                      <div className="font-bold text-emerald-950 text-[11px]">{st.name} ({st.state})</div>
                                      <div className="text-[10px] text-slate-500">{st.description}</div>
                                    </div>
                                    <span className="font-black text-emerald-900 tabular-nums text-xs">
                                      ₹{st.rate}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Route Highlights Footer */}
                  <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-slate-600 font-bold min-w-0 flex-1">
                      <FaRoad className="text-brand-green shrink-0" />
                      <span className="truncate">
                        {serviceType === 'local_rental'
                          ? `Local Rental in ${displayPickup} (${routeData.distanceKm} KM / ${routeData.durationText})`
                          : `Route: ${displayPickup} ➔ ${displayDrop} (${routeData.distanceKm} km)`}
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full shrink-0">
                      Standard Rate: {vehicle.perKmRate}
                    </span>
                  </div>
                </div>

                {/* Col 3: Recommended Add-On Upgrades (Above Fare) + Pricing Breakdown & CTAs */}
                <div className="lg:w-96 p-4 sm:p-5 bg-gradient-to-br from-emerald-50/40 via-white to-blue-50/30 border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col justify-between space-y-3.5 shrink-0">
                  <div className="space-y-3">
                    {/* Add-On Services Shown Above Fare (2 Side-by-Side Per Line) */}
                    <div className="rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50/70 via-white to-blue-50/40 p-2.5 shadow-2xs space-y-2">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] font-black uppercase tracking-wider text-slate-900 flex items-center gap-1">
                          <span>⚡</span> Recommended Upgrades
                        </span>
                        {addOnTotal > 0 ? (
                          <span className="text-[10px] font-black bg-brand-blue text-white px-2 py-0.5 rounded-full">
                            {vehicleAddOns.length} Added (+₹{addOnTotal.toLocaleString('en-IN')})
                          </span>
                        ) : (
                          <span className="text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300/70 px-2 py-0.5 rounded-full">
                            Most Travelers Add
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        {Object.values(BOOKING_ADDONS).map((addon, idx, arr) => {
                          const isCompatible = isAddOnSupported(addon.id, vehicle.key);
                          const isChecked = vehicleAddOns.includes(addon.id);
                          const isLastOdd = arr.length % 2 === 1 && idx === arr.length - 1;
                          const shortLabelMap: Record<string, { title: string; tag: string }> = {
                            new_vehicle: { title: 'New Car (2023+)', tag: 'Assured Model' },
                            english_driver: { title: 'English Driver', tag: 'Pro Chauffeur' },
                            rooftop_carrier: { title: 'Luggage Carrier', tag: 'Extra Space' },
                            pet_friendly: { title: 'Pet Friendly', tag: 'Seat Covers' },
                            airport_entry_toll: { title: 'Airport Entry & Parking', tag: 'Prepaid Clearance' },
                          };
                          const meta = shortLabelMap[addon.id] || { title: addon.name, tag: 'Verified' };

                          return (
                            <button
                              key={addon.id}
                              type="button"
                              disabled={!isCompatible}
                              onClick={() => isCompatible && toggleVehicleAddOn(vehicle.key, addon.id)}
                              title={addon.shortDescription}
                              className={`${isLastOdd ? 'col-span-2' : ''} text-left p-2 rounded-xl border transition-all flex items-start gap-1.5 ${
                                !isCompatible
                                  ? 'bg-slate-100 border-slate-200 opacity-50 cursor-not-allowed'
                                  : isChecked
                                  ? 'bg-blue-50 border-brand-blue ring-1 ring-brand-blue/30 cursor-pointer shadow-2xs'
                                  : 'bg-white border-slate-200 hover:border-amber-300 hover:bg-amber-50/30 cursor-pointer'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked && isCompatible}
                                disabled={!isCompatible}
                                readOnly
                                className="w-3.5 h-3.5 mt-0.5 text-brand-blue rounded border-slate-300 pointer-events-none shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="font-bold text-[11px] text-slate-900 leading-tight truncate">
                                  {addon.icon ? `${addon.icon} ` : ''}{meta.title}
                                </div>
                                <div className="flex items-center justify-between gap-1 mt-0.5">
                                  <span className="text-[9px] font-semibold text-slate-500 truncate">{meta.tag}</span>
                                  <span className="text-[10px] font-black text-emerald-700 shrink-0">+₹{addon.price}</span>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="border-t border-slate-200/80 pt-2.5">
                    {isLoadingFares && vehicle.totalFare <= 0 ? (
                      <div className="py-4 text-center space-y-1.5">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-500 animate-pulse">
                          Fetching Authoritative Fare...
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Syncing central fare rules &amp; route corridor
                        </div>
                      </div>
                    ) : vehicle.isUnavailable || vehicle.totalFare <= 0 ? (
                      <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-900 space-y-1">
                        <div>⚠️ Fare Unavailable</div>
                        <p className="text-[11px] font-medium text-amber-800">
                          {vehicle.unavailableReason || 'Authoritative fare is currently unavailable. Please contact dispatch.'}
                        </p>
                      </div>
                    ) : (
                      <>
                    <div className="flex items-baseline justify-between">
                      <span className="text-[11px] font-bold uppercase text-slate-500 tracking-wider">
                        {isOneWayOrAirport ? 'All-Inclusive Fare' : serviceType === 'local_rental' ? 'Package Fare' : 'Authoritative Trip Fare'}
                      </span>
                      <span className="text-[11px] font-black text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                        {vehicle.discountText}
                      </span>
                    </div>

                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                        ₹{effectiveTotalFare.toLocaleString('en-IN')}
                      </span>
                      <span className="text-xs font-bold text-slate-400 line-through">
                        ₹{(vehicle.originalPrice + addOnTotal).toLocaleString('en-IN')}
                      </span>
                    </div>
                    {vehicle.configVersion && (
                      <div className="mt-1 text-[10px] font-semibold text-slate-500">
                        Verified Engine v{vehicle.configVersion} • {vehicle.demandCategory || 'STANDARD'}
                      </div>
                    )}
                    {addOnTotal > 0 && (
                      <div className="mt-1 text-[11px] font-bold text-brand-blue bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200 inline-block">
                        Includes +₹{addOnTotal.toLocaleString('en-IN')} ({vehicleAddOns.length} Add-on{vehicleAddOns.length > 1 ? 's' : ''})
                      </div>
                    )}

                    {/* Direct Operator Deal & Billing Clarity */}
                    {(serviceType === 'one_way' || serviceType === 'airport_transfer') ? (
                      <div className="mt-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 inline-block leading-tight">
                        Base ₹{vehicle.baseFare.toLocaleString('en-IN')} + ₹{(vehicle.tollAmount + vehicle.stateTaxAmount + vehicle.gstAmount + vehicle.nightCharge + vehicle.surgeAmount).toLocaleString('en-IN')} (Surge, Tolls, State Tax &amp; GST)
                      </div>
                    ) : (
                      <div className="mt-1 space-y-1">
                        <div className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200 inline-block leading-tight">
                          Tolls, State Taxes &amp; Parking extra at actuals
                        </div>
                        <div className="text-[10px] font-bold text-emerald-700">
                          ✓ ₹0 Convenience Fee • Direct Operator Deal
                        </div>
                      </div>
                    )}

                    {/* 30% Token & 70% Driver Balance breakdown */}
                    <div className="mt-2.5 p-3 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600 font-bold">Pay Now (30% Token):</span>
                        <strong className="text-emerald-700 font-black">
                          ₹{effectiveTokenAmount.toLocaleString('en-IN')}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[11px]">
                        <span className="text-slate-500 font-medium">To Driver at start (70%):</span>
                        <span className="text-slate-800 font-bold">
                          ₹{effectiveBalanceAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                      </>
                    )}
                    </div>
                  </div>

                  {/* Booking CTA Buttons */}
                  <div className="space-y-2 pt-1">
                    {!isLoadingFares && !vehicle.isUnavailable && vehicle.totalFare > 0 && (
                    <button
                      type="button"
                      onClick={() => router.push(getCheckoutLink(vehicle))}
                      className="w-full py-3 px-4 bg-[#059669] hover:bg-[#047857] active:scale-98 text-white font-black text-xs sm:text-sm uppercase tracking-wider rounded-xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer group text-center"
                    >
                      <span>Book Online (30% Token)</span>
                      <FaArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
                    </button>
                    )}

                    <a
                      href={getWhatsAppLink(vehicle)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-4 bg-[#25D366]/10 hover:bg-[#25D366]/20 border border-[#25D366]/40 text-[#128C7E] hover:text-[#075E54] font-black text-xs uppercase tracking-wider rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer text-center"
                    >
                      <FaWhatsapp className="w-4 h-4 text-[#25D366]" />
                      <span>Book via WhatsApp</span>
                    </a>
                  </div>
                </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* ── 4. TEMPO TRAVELLER & GROUP TRAVEL BANNER ── */}
        <div className="bg-gradient-to-r from-[#1e1b4b] to-[#0f172a] text-white rounded-3xl p-6 sm:p-8 shadow-xl flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2 text-center md:text-left">
            <span className="px-3 py-1 bg-amber-400 text-slate-950 font-black rounded-full text-[10px] uppercase tracking-wider">
              Group Travel Desk
            </span>
            <h3 className="text-xl sm:text-2xl font-black text-white">
              Need a 12, 16, 20 or 26 Seater Tempo Traveller or Luxury Bus?
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 max-w-xl font-medium">
              We provide luxury Maharaja Tempo Travellers, Force Urbania and 27-45 seater AC luxury coaches with pushback seats, individual AC vents, and large luggage capacity for family tours &amp; corporate outings.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href={generateWhatsAppLink({
                tripType: 'Group Charter (Tempo Traveller / Force Urbania / Bus)',
                pickup,
                drop,
                stops: stops.length > 0 ? stops : undefined,
                journeyDate: formattedDate,
                pickupTime: formattedTime,
                vehicleCategory: 'Tempo Traveller / Force Urbania / Luxury Bus',
                vehicleModel: '12/16/20/26 Seater Maharaja Tempo Traveller or 27-45 Seater Coach',
                pageUrl: `https://urgenttaxis.com/cabs?${new URLSearchParams({ pickup, drop, serviceType }).toString()}`,
                customMessage: 'Need luxury group vehicle with pushback seats and luggage space',
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-3 bg-[#25D366] hover:bg-[#1ebc59] text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
            >
              <FaWhatsapp className="w-4 h-4" />
              <span>Inquire for Group</span>
            </a>
          </div>
        </div>
      </main>

      <style dangerouslySetInnerHTML={{ __html: `
        .hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
      `}} />
    </div>
  );
}

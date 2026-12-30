import { notFound, permanentRedirect } from 'next/navigation';
import { getPublicSupabaseClient } from '@/lib/supabase/static-public';
import { constructMetadata, SITE_CONFIG } from '@/lib/seo';
import PublicBreadcrumbs from '@/components/public/Breadcrumbs';
import Image from 'next/image';
import Link from 'next/link';
import masterRoutesData from '@/lib/data/processed-master-routes.json';
import verifiedRoutesData from '@/lib/data/verified-routes.json';
import { getRouteCorridorDetails } from '@/lib/data/route-corridor-details';
import RouteMapCard from '@/components/public/RouteMapCard';
import RouteHighlights from '@/components/public/RouteHighlights';
import MmtBookingWidget from '@/components/public/MmtBookingWidget';
import RoutePlacesSection from '@/components/public/RoutePlacesSection';
import RouteMilestonesWeatherTips from '@/components/public/RouteMilestonesWeatherTips';
import RouteTollBreakdownCard from '@/components/public/RouteTollBreakdownCard';
import RouteGallerySection from '@/components/public/RouteGallerySection';
import RouteSimilarRoutes, { SimilarRouteItem } from '@/components/public/RouteSimilarRoutes';
import DestinationConnectingRoutes, { ConnectingRouteItem } from '@/components/public/DestinationConnectingRoutes';
import InterconnectedRouteNetwork from '@/components/public/InterconnectedRouteNetwork';
import PageFAQSection from '@/components/public/PageFAQSection';
import { getRouteSpecificFAQs, getCommonBookingFAQs } from '@/lib/faqs/faq-generator';
import { getDestinationImage } from '@/lib/destination-images';
import { getLocationState, formatLocationWithState } from '@/lib/location-authority';
import { resolveAccurateRoute } from '@/lib/distance-resolver';
import { loadCentralFareState } from '@/lib/pricing/config-store';
import { calculateAuthoritativeFare } from '@/lib/pricing/master-fare-engine';
import { FaRoad, FaArrowRight, FaShieldAlt, FaUserCheck, FaHeadset, FaCheckCircle, FaCar } from 'react-icons/fa';
import TrackedAnchor from '@/components/public/TrackedAnchor';

export const revalidate = 300; // 5m ISR cache (prevents CF Error 1102; live fare hydrates via CentralFareHydrator)

interface DynamicRoutePageProps {
  params: Promise<{
    slug: string;
  }>;
}

function generateSlug(originName: string, destName: string): string {
  const o = originName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const d = destName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `${o}-to-${d}-taxi`;
}

async function resolveRouteBySlug(slug: string) {
  // 1. Check local master routes first for zero-latency resolution
  const masterMatch = masterRoutesData.find((mr) => mr.slug === slug);
  if (masterMatch) {
    return {
      id: masterMatch.id,
      slug: masterMatch.slug,
      is_active: true,
      estimated_distance_km: masterMatch.estimated_distance_km,
      estimated_duration_minutes: masterMatch.estimated_duration_minutes,
      durationText: masterMatch.durationText,
      origin: { name: masterMatch.originName },
      destination: { name: masterMatch.destName },
      sedanFare: masterMatch.sedanFare,
      ertigaFare: masterMatch.ertigaFare,
      crystaFare: masterMatch.crystaFare,
      about: masterMatch.about || '',
      faqs: masterMatch.faqs || [],
    };
  }

  // 2. Fallback to Supabase with safe error handling
  try {
    const supabase = getPublicSupabaseClient();
    const { data: routes } = await supabase
      .from('routes')
      .select('*, origin:locations!routes_origin_location_id_fkey(*), destination:locations!routes_destination_location_id_fkey(*)')
      .eq('is_active', true);

    if (routes) {
      const dbMatch = routes.find((r) => {
        const originName = r.origin?.name || '';
        const destName = r.destination?.name || '';
        return generateSlug(originName, destName) === slug;
      });

      if (dbMatch) return dbMatch;
    }
  } catch (err) {
    console.warn('Supabase query failed in resolveRouteBySlug:', err);
  }

  // 3. Universal dynamic route resolver for ANY town/village/city corridor in India
  const cleanSlug = slug.replace(/-taxi$/, '');
  const parts = cleanSlug.split('-to-');
  if (parts.length === 2 && parts[0] && parts[1]) {
    const originName = parts[0]
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
    const destName = parts[1]
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');

    const accurate = resolveAccurateRoute(originName, destName);
    const distance = accurate.distanceKm;
    const durationText = accurate.durationText || `${Math.round(distance / 50)} - ${Math.round(distance / 45)} Hours`;
    const sedanFare = Math.max(1800, Math.round(distance * 14));
    const ertigaFare = Math.max(2400, Math.round(distance * 16));
    const crystaFare = Math.max(3600, Math.round(distance * 24));

    return {
      id: `dynamic-${slug}`,
      slug: slug.endsWith('-taxi') ? slug : `${slug}-taxi`,
      is_active: true,
      estimated_distance_km: distance,
      estimated_duration_minutes: Math.round((distance / 50) * 60),
      durationText,
      origin: { name: originName },
      destination: { name: destName },
      sedanFare,
      ertigaFare,
      crystaFare,
      about: `${originName} to ${destName} trusted outstation taxi cab service by Urgent Taxis. Verified commercial drivers, clean AC cabs, and transparent per-KM fares.`,
      faqs: [],
    };
  }

  return null;
}

export async function generateMetadata({ params }: DynamicRoutePageProps) {
  const resolvedParams = await params;

  // 301 Permanent redirect for deprecated Gurugram Airport routes
  if (resolvedParams.slug?.startsWith('gurugram-airport-to-')) {
    const canonicalSlug = resolvedParams.slug.replace('gurugram-airport-to-', 'delhi-airport-to-');
    permanentRedirect(`/routes/${canonicalSlug}`);
  }

  // 301 Permanent redirect for non-suffix routes
  if (resolvedParams.slug && !resolvedParams.slug.endsWith('-taxi')) {
    permanentRedirect(`/routes/${resolvedParams.slug}-taxi`);
  }

  const route = await resolveRouteBySlug(resolvedParams.slug);

  if (!route) {
    return constructMetadata({ title: 'Route Not Found', noIndex: true });
  }

  const originName = route.origin?.name || 'Origin';
  const destName = route.destination?.name || 'Destination';

  const isVerified = (verifiedRoutesData as string[]).includes(resolvedParams.slug);

  const originState = getLocationState(originName);
  const destState = getLocationState(destName);
  const dist = route.estimated_distance_km || 250;
  const fareState = await loadCentralFareState();
  const authSedanMeta = calculateAuthoritativeFare({
    serviceType: 'one_way',
    categoryId: 'sedan',
    origin: originName,
    destination: destName,
    actualDistanceKm: dist,
    centralConfig: fareState.activeConfig,
  });
  const sedanStart = authSedanMeta.ok
    ? authSedanMeta.finalFare
    : (route.sedanFare || Math.max(1800, Math.round(dist * 14)));

  const keywords = [
    `${originName} to ${destName} taxi service`,
    `${originName} to ${destName} cab fare`,
    `${originName} to ${destName} cab booking`,
    `one way cab ${originName} to ${destName}`,
    `round trip taxi ${originName} to ${destName}`,
    `outstation taxi service ${destName}`,
    `cheapest taxi ${originName} to ${destName}`,
    `${originName} to ${destName} car rental with driver`,
    `urgent taxi ${destName}`,
    `${destName} taxi booking ${destState}`,
    `FASTag toll charges ${originName} to ${destName}`,
    `navgati cng gas station on ${originName} to ${destName} highway`,
    `${originState} to ${destState} taxi route`,
  ];

  const featuredMetaMap: Record<string, { title: string; description: string; keywords: string[] }> = {
    'ghaziabad-to-nainital-taxi': {
      title: 'Ghaziabad to Nainital Distance & Taxi Booking | Urgent Taxis',
      description: 'Planning a trip to Nainital? Check Ghaziabad to Nainital distance, driving route, travel time & taxi booking options with Urgent Taxis. Get a quote today!',
      keywords: [
        'ghaziabad to nainital distance',
        'nainital distance from ghaziabad',
        'nainital to ghaziabad distance',
        'distance between ghaziabad to nainital',
        'distance from ghaziabad to nainital',
      ],
    },
    'ghaziabad-to-haldwani-taxi': {
      title: 'Ghaziabad to Haldwani Distance & Taxi Booking | Urgent Taxis',
      description: 'Check Ghaziabad to Haldwani distance (246–260 km), NH-9 route, travel time & fixed one-way cab fares. 24/7 doorstep AC taxi with Urgent Taxis.',
      keywords: [
        'ghaziabad to haldwani distance',
        'ghaziabad to haldwani taxi',
        'haldwani to ghaziabad distance',
        'ghaziabad to haldwani cab fare',
      ],
    },
    'ghaziabad-to-haridwar-taxi': {
      title: 'Ghaziabad to Haridwar Distance & Taxi Booking | Urgent Taxis',
      description: 'Check Ghaziabad to Haridwar distance (195–200 km), Delhi-Meerut Expressway route, travel time & one-way cab fares. 24/7 AC taxi with Urgent Taxis.',
      keywords: [
        'ghaziabad to haridwar distance',
        'ghaziabad to haridwar taxi',
        'haridwar to ghaziabad distance',
        'ghaziabad to haridwar cab fare',
      ],
    },
    'delhi-to-manali-taxi': {
      title: 'Delhi to Manali Distance & Taxi Booking | Urgent Taxis',
      description: 'Check Delhi to Manali distance (530–540 km), NH-44 & NH-3 route, travel time & one-way cab fares. 24/7 AC Sedan, Ertiga & Crysta with Urgent Taxis.',
      keywords: [
        'delhi to manali distance',
        'delhi to manali taxi',
        'manali to delhi distance',
        'delhi to manali cab fare',
      ],
    },
    'delhi-to-shimla-taxi': {
      title: 'Delhi to Shimla Distance & Taxi Booking | Urgent Taxis',
      description: 'Check Delhi to Shimla distance (340–385 km), NH-44 & Kalka route, travel time & one-way cab fares. 24/7 AC Sedan, Ertiga & Crysta with Urgent Taxis.',
      keywords: [
        'delhi to shimla distance',
        'delhi to shimla taxi',
        'shimla to delhi distance',
        'delhi to shimla cab fare',
      ],
    },
    'delhi-to-agra-taxi': {
      title: 'Delhi to Agra Distance & Taxi Booking | Urgent Taxis',
      description: 'Check Delhi to Agra distance (203–220 km), Yamuna Expressway route, travel time & same-day/one-way cab fares. 24/7 AC taxi with Urgent Taxis.',
      keywords: [
        'delhi to agra distance',
        'delhi to agra taxi',
        'agra to delhi distance',
        'delhi to agra cab fare',
      ],
    },
    'ghaziabad-to-jim-corbett-taxi': {
      title: 'Ghaziabad to Jim Corbett Distance & Taxi Booking | Urgent Taxis',
      description: 'Check Ghaziabad to Jim Corbett distance (203–240 km), NH-9 Ramnagar route, travel time & one-way cab fares. 24/7 AC taxi with Urgent Taxis.',
      keywords: [
        'ghaziabad to jim corbett distance',
        'ghaziabad to jim corbett taxi',
        'jim corbett to ghaziabad distance',
        'ghaziabad to ramnagar cab fare',
      ],
    },
    'ghaziabad-to-kainchi-dham-taxi': {
      title: 'Ghaziabad to Kainchi Dham Distance & Taxi Booking | Urgent Taxis',
      description: 'Check Ghaziabad to Kainchi Dham distance (288–305 km), NH-9 Kathgodam route, travel time & cab fares for Neem Karoli Baba Ashram. Book 24/7!',
      keywords: [
        'ghaziabad to kainchi dham distance',
        'ghaziabad to kainchi dham taxi',
        'kainchi dham to ghaziabad distance',
        'neem karoli baba ashram taxi',
      ],
    },
    'ghaziabad-to-jaipur-taxi': {
      title: 'Ghaziabad to Jaipur Distance & Taxi Booking | Urgent Taxis',
      description: 'Check Ghaziabad to Jaipur distance (295–332 km), NE-4 & NH-48 routes, travel time & one-way cab fares. 24/7 AC Sedan, Ertiga & Crysta.',
      keywords: [
        'ghaziabad to jaipur distance',
        'ghaziabad to jaipur taxi',
        'jaipur to ghaziabad distance',
        'ghaziabad to jaipur cab fare',
      ],
    },
  };
  const featuredMeta = featuredMetaMap[resolvedParams.slug];
  if (featuredMeta) {
    const baseMeta = constructMetadata({
      title: featuredMeta.title,
      description: featuredMeta.description,
      canonicalPath: `/routes/${resolvedParams.slug}`,
      ogImage: getDestinationImage(destName),
      keywords: [...featuredMeta.keywords, ...keywords],
      noIndex: false,
    });
    return {
      ...baseMeta,
      title: {
        absolute: featuredMeta.title,
      },
    };
  }

  return constructMetadata({
    title: `${originName} to ${destName} One-Way Taxi | Fare ₹${sedanStart.toLocaleString('en-IN')}`,
    description: `${originName} to ${destName} AC cab (${dist} km) from ₹${sedanStart.toLocaleString('en-IN')}. One-way & round trip, No Surge, 24/7 dispatch. Call +91 7310651940.`,
    canonicalPath: `/routes/${resolvedParams.slug}`,
    ogImage: getDestinationImage(destName),
    keywords,
    noIndex: false,
  });
}

export async function generateStaticParams() {
  const supabase = getPublicSupabaseClient();
  const { data: routes } = await supabase
    .from('routes')
    .select('*, origin:locations!routes_origin_location_id_fkey(*), destination:locations!routes_destination_location_id_fkey(*)')
    .eq('is_active', true);

  const slugsSet = new Set<string>();

  if (routes) {
    routes.forEach((r) => {
      slugsSet.add(generateSlug(r.origin?.name || '', r.destination?.name || ''));
    });
  }

  masterRoutesData.forEach((mr) => {
    slugsSet.add(mr.slug);
  });

  return Array.from(slugsSet).map((slug) => ({ slug }));
}

export default async function DynamicRoutePage({ params }: DynamicRoutePageProps) {
  const resolvedParams = await params;

  // 301 Permanent redirect for non-suffix routes
  if (resolvedParams.slug && !resolvedParams.slug.endsWith('-taxi')) {
    permanentRedirect(`/routes/${resolvedParams.slug}-taxi`);
  }

  // 301 Permanent redirect for deprecated Gurugram Airport routes
  if (resolvedParams.slug?.startsWith('gurugram-airport-to-')) {
    const canonicalSlug = resolvedParams.slug.replace('gurugram-airport-to-', 'delhi-airport-to-');
    permanentRedirect(`/routes/${canonicalSlug}`);
  }

  const route = await resolveRouteBySlug(resolvedParams.slug);

  if (!route) {
    notFound();
  }

  const originName = route.origin?.name || 'Origin';
  const destName = route.destination?.name || 'Destination';
  const originState = getLocationState(originName);
  const destState = getLocationState(destName);
  const distance = route.estimated_distance_km || 300;
  const hrs = Math.floor((route.estimated_duration_minutes || 360) / 60);
  const durationText = hrs === 0 ? `${route.estimated_duration_minutes || 45} Mins` : `${hrs} - ${hrs + 1} Hours`;

  // Corridor details (milestones, weather, tips, places, highway)
  const corridor = getRouteCorridorDetails(originName, destName, distance);

  const fareState = await loadCentralFareState();
  const getAuthRouteFare = (catId: string, fallbackFare: number) => {
    const res = calculateAuthoritativeFare({
      serviceType: 'one_way',
      categoryId: catId,
      origin: originName,
      destination: destName,
      actualDistanceKm: distance,
      centralConfig: fareState.activeConfig,
    });
    return res.ok ? res.finalFare : fallbackFare;
  };

  // Unified transparent pricing logic backed by Authoritative Master Fare Engine
  const parseFare = (val: unknown, fallbackRate: number) => {
    if (typeof val === 'number' && val > 0) return val;
    if (typeof val === 'string') {
      const parsed = parseInt(val.replace(/[^0-9]/g, ''), 10);
      if (!isNaN(parsed) && parsed > 0) return parsed;
    }
    return Math.round(distance * fallbackRate);
  };

  const baseSedanFallback = parseFare(route.sedanFare, 14);
  const sedanFareTotal = getAuthRouteFare('sedan', baseSedanFallback);
  const hatchbackFareTotal = getAuthRouteFare('hatchback', Math.round(baseSedanFallback * 0.88));
  const ertigaFareTotal = getAuthRouteFare('ertiga', route.ertigaFare || Math.max(2400, Math.round(distance * 16)));
  const innovaFareTotal = getAuthRouteFare('innova', Math.round(baseSedanFallback * 1.6));
  const crystaFareTotal = getAuthRouteFare('executive-suv', route.crystaFare || Math.max(3600, Math.round(distance * 24)));
  const tempoFareTotal = Math.round(baseSedanFallback * 2.5);

  const breadcrumbItems = [
    { label: 'Home', href: '/' },
    { label: 'Outstation Taxi', href: '/routes' },
    { label: `${originName} to ${destName} Taxi` },
  ];


  // 1. Curate 5 similar routes from originName
  const similarRoutesMatches = masterRoutesData
    .filter((mr) => mr.slug !== resolvedParams.slug && mr.originName.toLowerCase() === originName.toLowerCase())
    .slice(0, 5);

  const similarRoutesList: SimilarRouteItem[] = similarRoutesMatches.length > 0
    ? similarRoutesMatches.map((mr) => ({
        slug: mr.slug,
        originName: mr.originName,
        destName: mr.destName,
        distanceKm: mr.estimated_distance_km,
        startingFare: typeof mr.sedanFare === 'number' ? mr.sedanFare : parseInt(String(mr.sedanFare || '').replace(/[^0-9]/g, '') || '2899', 10),
        image: getDestinationImage(mr.destName),
      }))
    : [
        { slug: 'delhi-to-mussoorie-taxi', originName: 'Delhi', destName: 'Mussoorie', distanceKm: 290, startingFare: 3499, image: '/destinations/mussoorie.webp' },
        { slug: 'delhi-to-dehradun-taxi', originName: 'Delhi', destName: 'Dehradun', distanceKm: 245, startingFare: 3199, image: '/destinations/dehradun.webp' },
        { slug: 'delhi-to-haridwar-taxi', originName: 'Delhi', destName: 'Haridwar', distanceKm: 215, startingFare: 2899, image: '/destinations/haridwar.webp' },
        { slug: 'delhi-to-rishikesh-taxi', originName: 'Delhi', destName: 'Rishikesh', distanceKm: 240, startingFare: 3299, image: '/destinations/rishikesh.webp' },
        { slug: 'delhi-to-jim-corbett-taxi', originName: 'Delhi', destName: 'Jim Corbett', distanceKm: 260, startingFare: 3699, image: '/destinations/jim-corbett.webp' },
      ];

  // 2. Curate smart local and regional interconnected routes originating from destName
  const directConnectingFromDest = masterRoutesData
    .filter((mr) => mr.originName.toLowerCase() === destName.toLowerCase())
    .map((mr) => ({
      title: `${mr.originName} to ${mr.destName} Taxi`,
      fromCity: mr.originName,
      toCity: mr.destName,
      distanceKm: mr.estimated_distance_km,
      durationText: mr.durationText || `${Math.round(mr.estimated_distance_km / 50)} Hours`,
      startingFare: typeof mr.sedanFare === 'number' ? mr.sedanFare : 3499,
      image: getDestinationImage(mr.destName),
      href: `/routes/${mr.slug}`,
      isDirectRoutePage: true,
    }));

  const connectingRoutesList: ConnectingRouteItem[] = [...directConnectingFromDest];

  // Add return cab to origin if not already in list
  const hasReturnToOrigin = connectingRoutesList.some((r) => r.toCity.toLowerCase() === originName.toLowerCase());
  if (!hasReturnToOrigin) {
    connectingRoutesList.unshift({
      title: `${destName} to ${originName} Return Cab`,
      fromCity: destName,
      toCity: originName,
      distanceKm: distance,
      durationText: durationText,
      startingFare: sedanFareTotal,
      image: getDestinationImage(originName),
      href: `/routes/${generateSlug(destName, originName)}`,
      isDirectRoutePage: true,
    });
  }

  // Interconnect with nearby regional cities and major transport hubs
  const regionalHubsByState: Record<string, string[]> = {
    'Bihar': ['Patna', 'Gaya', 'Bodh Gaya', 'Muzaffarpur', 'Bhagalpur', 'Darbhanga', 'Delhi Airport (IGI T3)'],
    'Delhi NCR': ['Ghaziabad', 'Noida', 'Gurugram', 'Faridabad', 'Delhi Airport (IGI T3)', 'Greater Noida'],
    'Goa': ['Panaji', 'Madgaon (Margao)', 'Vasco da Gama', 'Mapusa', 'Calangute', 'Goa Airport (Mopa)'],
    'Gujarat': ['Ahmedabad', 'Surat', 'Vadodara', 'Rajkot', 'Gandhinagar', 'Delhi Airport (IGI T3)'],
    'Haryana': ['Gurugram', 'Faridabad', 'Panipat', 'Karnal', 'Ambala', 'Rohtak', 'Delhi Airport (IGI T3)'],
    'Himachal Pradesh': ['Shimla', 'Manali', 'Dharamshala', 'Kullu', 'Kasauli', 'Chandigarh', 'Delhi Airport (IGI T3)'],
    'Jammu & Kashmir': ['Srinagar', 'Jammu', 'Katra', 'Gulmarg', 'Pahalgam', 'Delhi Airport (IGI T3)'],
    'Madhya Pradesh': ['Bhopal', 'Indore', 'Gwalior', 'Ujjain', 'Jabalpur', 'Delhi Airport (IGI T3)'],
    'Maharashtra': ['Mumbai', 'Pune', 'Nagpur', 'Nashik', 'Thane', 'Navi Mumbai', 'Mumbai Airport (BOM)'],
    'Punjab': ['Amritsar', 'Chandigarh', 'Ludhiana', 'Jalandhar', 'Patiala', 'Delhi Airport (IGI T3)'],
    'Rajasthan': ['Jaipur', 'Udaipur', 'Jodhpur', 'Ajmer', 'Pushkar', 'Bikaner', 'Delhi Airport (IGI T3)'],
    'Uttar Pradesh': ['Agra', 'Mathura', 'Lucknow', 'Meerut', 'Ayodhya', 'Prayagraj', 'Varanasi', 'Delhi Airport (IGI T3)'],
    'Uttarakhand': ['Dehradun', 'Haridwar', 'Rishikesh', 'Nainital', 'Haldwani', 'Mussoorie', 'Delhi Airport (IGI T3)'],
    'West Bengal': ['Kolkata', 'Howrah', 'Siliguri', 'Durgapur', 'Asansol', 'Kolkata Airport (CCU)'],
  };

  const detectedState = getLocationState(destName);
  const targetHubs = regionalHubsByState[detectedState] || ['Delhi Airport (IGI T3)', 'Noida International Airport', 'Gurugram', 'Ghaziabad', 'Delhi'];

  for (const hub of targetHubs) {
    if (connectingRoutesList.length >= 8) break;
    if (hub.toLowerCase() === destName.toLowerCase()) continue;
    if (!connectingRoutesList.some((r) => r.toCity.toLowerCase() === hub.toLowerCase())) {
      const accurate = resolveAccurateRoute(destName, hub);
      const hubDist = accurate.distanceKm;
      const hubDuration = accurate.durationText || `${Math.round(hubDist / 50)} Hours`;
      const hubFare = Math.max(1800, Math.round(hubDist * 12));

      connectingRoutesList.push({
        title: `${destName} to ${hub} Cab`,
        fromCity: destName,
        toCity: hub,
        distanceKm: hubDist,
        durationText: hubDuration,
        startingFare: hubFare,
        image: getDestinationImage(hub),
        href: `/routes/${generateSlug(destName, hub)}`,
        isDirectRoutePage: true,
      });
    }
  }

  // Route-specific FAQs
  const routeSpecificFaqs = getRouteSpecificFAQs(originName, destName, distance, sedanFareTotal, ertigaFareTotal);
  const commonFaqs = getCommonBookingFAQs().filter(
    (f) => f.question.includes('30% advance') || f.question.includes('payment options') || f.question.includes('cancellation')
  );
  const customFaqs = (route.faqs || []).filter(
    (cf: any) => !routeSpecificFaqs.some((rf) => rf.question.toLowerCase() === cf.question.toLowerCase())
  );
  const isFeaturedDistanceRoute = [
    'ghaziabad-to-nainital-taxi',
    'ghaziabad-to-haldwani-taxi',
    'ghaziabad-to-haridwar-taxi',
    'delhi-to-manali-taxi',
    'delhi-to-shimla-taxi',
    'delhi-to-agra-taxi',
    'ghaziabad-to-jim-corbett-taxi',
    'ghaziabad-to-kainchi-dham-taxi',
    'ghaziabad-to-jaipur-taxi',
  ].includes(resolvedParams.slug);
  const featuredRouteInfo = {
    'ghaziabad-to-nainital-taxi': {
      range: '250–295 km',
      via: 'NH-9 (Hapur → Moradabad → Rampur → Kathgodam → Nainital)',
      altNote: 'Alternate routes through Kaladhungi or starting from Indirapuram, Vasundhara, or Crossings Republik may shift total road distance slightly.',
      returnSlug: 'nainital-to-ghaziabad-taxi',
      returnLabel: 'Nainital to Ghaziabad return cab',
      returnRange: '250–290 km',
      durationNote: 'combining smooth NH-9 expressway stretches with the scenic climb from Haldwani/Kathgodam. Weekend rush, monsoon rain, or winter fog can add 45–90 minutes.',
    },
    'ghaziabad-to-haldwani-taxi': {
      range: '246–260 km',
      via: 'NH-9 (Hapur → Moradabad → Rampur → Rudrapur → Haldwani)',
      altNote: 'Exact road distance depends on your pickup locality (Indirapuram, Vasundhara, Raj Nagar Extension, or Crossings Republik) and drop point in Haldwani/Kathgodam.',
      returnSlug: 'haldwani-to-ghaziabad-taxi',
      returnLabel: 'Haldwani to Ghaziabad return cab',
      returnRange: '246–260 km',
      durationNote: 'mostly along the 4-to-6-lane NH-9 highway via Moradabad and Rampur bypasses. Early-morning fog or weekend rush may add 30–60 minutes.',
    },
    'ghaziabad-to-haridwar-taxi': {
      range: '195–200 km',
      via: 'Delhi-Meerut Expressway (NE-3) & NH-334 (Meerut → Muzaffarnagar → Roorkee → Haridwar)',
      altNote: 'Pickup from Hindon Elevated Road / Raj Nagar Extension or Masuri offers direct expressway access with minimal city traffic.',
      returnSlug: 'haridwar-to-ghaziabad-taxi',
      returnLabel: 'Haridwar to Ghaziabad return cab',
      returnRange: '195–200 km',
      durationNote: 'via the smooth Delhi-Meerut Expressway and Roorkee corridor. Festival dates, Kanwar Yatra, or weekend Ganga Aarti rush may add travel time.',
    },
    'delhi-to-manali-taxi': {
      range: '530–540 km',
      via: 'NH-44 & NH-3 (Panipat → Ambala → Chandigarh → Mandi → Kullu → Manali)',
      altNote: 'Distance varies slightly depending on your Delhi/NCR pickup point (IGI Airport, Noida, or Ghaziabad) and hotel location in Manali.',
      returnSlug: 'manali-to-delhi-taxi',
      returnLabel: 'Manali to Delhi return cab',
      returnRange: '530–540 km',
      durationNote: 'including plains cruising on NH-44 and mountain driving past Mandi and Kullu. Winter snowfall or landslide advisories can affect travel time.',
    },
    'delhi-to-shimla-taxi': {
      range: '340–385 km',
      via: 'NH-44 & NH-5 (Panipat → Ambala → Chandigarh → Kalka → Solan → Shimla)',
      altNote: 'Exact road distance depends on whether you depart from Central Delhi, IGI Airport, Noida, or Ghaziabad and your drop area in Shimla.',
      returnSlug: 'shimla-to-delhi-taxi',
      returnLabel: 'Shimla to Delhi return cab',
      returnRange: '340–385 km',
      durationNote: 'via the 4-lane Chandigarh highway and Kalka–Shimla Himalayan climb. Peak holiday traffic near Solan and Shimla Mall Road may add time.',
    },
    'delhi-to-agra-taxi': {
      range: '203–220 km',
      via: 'Yamuna Expressway (Noida → Greater Noida → Mathura → Agra)',
      altNote: 'Travelling from Noida, Greater Noida, or Ghaziabad via the Yamuna Expressway keeps the trip fast and signal-free; NH-19 via Faridabad is an alternate.',
      returnSlug: 'agra-to-delhi-taxi',
      returnLabel: 'Agra to Delhi return cab',
      returnRange: '203–220 km',
      durationNote: 'along the 6-lane Yamuna Expressway, making same-day Taj Mahal return trips and one-way airport drops comfortable and predictable.',
    },
    'ghaziabad-to-jim-corbett-taxi': {
      range: '203–240 km',
      via: 'NH-9 (Hapur → Gajraula → Moradabad/Kashipur → Ramnagar / Jim Corbett)',
      altNote: 'Exact road distance depends on your pickup locality in Ghaziabad and which safari gate or resort zone (Dhikala, Bijrani, Jhirna) you stay near.',
      returnSlug: 'jim-corbett-to-ghaziabad-taxi',
      returnLabel: 'Jim Corbett to Ghaziabad return cab',
      returnRange: '203–240 km',
      durationNote: 'mostly along the NH-9 plains corridor before turning north toward Ramnagar. Early-morning departures help reach safari check-in comfortably.',
    },
    'ghaziabad-to-kainchi-dham-taxi': {
      range: '288–305 km',
      via: 'NH-9 (Hapur → Moradabad → Rampur → Haldwani/Kathgodam → Bhowali → Kainchi Dham)',
      altNote: 'Many pilgrims combine Neem Karoli Baba Ashram (Kainchi Dham) with Nainital or Bhimtal in a single round-trip booking.',
      returnSlug: 'kainchi-dham-to-ghaziabad-taxi',
      returnLabel: 'Kainchi Dham to Ghaziabad return cab',
      returnRange: '288–305 km',
      durationNote: 'combining NH-9 highway driving with the hill stretch past Kathgodam and Bhowali. Starting around 5 AM avoids morning fog and darshan rush.',
    },
    'ghaziabad-to-jaipur-taxi': {
      range: '295–332 km',
      via: 'Delhi-Mumbai Expressway (NE-4) or NH-48 (Gurugram → Neemrana → Kotputli → Jaipur)',
      altNote: 'Distance varies depending on whether your driver takes the faster NE-4 expressway via Dausa or the classic NH-48 corridor via Neemrana.',
      returnSlug: 'jaipur-to-ghaziabad-taxi',
      returnLabel: 'Jaipur to Ghaziabad return cab',
      returnRange: '295–332 km',
      durationNote: 'on multi-lane expressways, making both one-way drops and weekend Pink City family tours comfortable year-round.',
    },
  }[resolvedParams.slug];
  const allRouteFaqs = isFeaturedDistanceRoute && featuredRouteInfo
    ? [
        {
          question: `What is the distance from ${originName} to ${destName}?`,
          answer: `By road, the ${originName} to ${destName} distance is typically ${featuredRouteInfo.range} via ${featuredRouteInfo.via}, depending on your exact pickup and drop locations.`,
        },
        {
          question: `How far is ${destName} from ${originName} by road?`,
          answer: `${destName} is approximately ${featuredRouteInfo.range} from ${originName}. ${featuredRouteInfo.altNote}`,
        },
        {
          question: `What is the ${destName} to ${originName} distance?`,
          answer: `The return ${destName} to ${originName} distance is similar (${featuredRouteInfo.returnRange}) depending on your drop point in ${originName} and live road conditions. You can book a return cab directly with Urgent Taxis.`,
        },
        {
          question: `How much time does it take to travel from ${originName} to ${destName}?`,
          answer: `The drive usually takes around ${durationText} by car in normal conditions, ${featuredRouteInfo.durationNote}`,
        },
        {
          question: `Which route is best from ${originName} to ${destName}?`,
          answer: `The most popular route is ${featuredRouteInfo.via}. Your driver checks live traffic and road conditions before departure.`,
        },
        {
          question: `Can I book a one-way taxi from ${originName} to ${destName}?`,
          answer: `Yes, Urgent Taxis offers one-way AC cabs from ${originName} to ${destName} starting from ₹${sedanFareTotal.toLocaleString('en-IN')} for a Sedan, with transparent fares and doorstep pickup.`,
        },
        {
          question: `Can I book a round-trip taxi from ${originName} to ${destName}?`,
          answer: `Yes. Share your travel dates, passenger count, and preferred vehicle to get a customized round-trip quotation covering ${destName} and nearby stops.`,
        },
        {
          question: `Which vehicle is suitable for a ${originName} to ${destName} trip?`,
          answer: 'Sedans (Dzire/Etios) suit couples and small families of up to 4. Ertiga SUVs are ideal for 5–6 travellers with luggage, and Toyota Innova Crysta offers extra comfort for long-distance travel.',
        },
      ]
    : [...routeSpecificFaqs, ...customFaqs, ...commonFaqs].slice(0, 6);

  // Cab options cards definition
  const cabOptions = [
    {
      category: 'Hatchback',
      models: 'WagonR, Swift or similar',
      seats: 4,
      bags: 2,
      ratePerKm: 12,
      totalFare: hatchbackFareTotal,
      image: '/fleet-brand/Hatchback.webp',
      checkoutCat: 'hatchback',
    },
    {
      category: 'Sedan',
      models: 'Dzire, Etios or similar',
      seats: 4,
      bags: 3,
      ratePerKm: 14,
      totalFare: sedanFareTotal,
      image: '/fleet-brand/dzire.webp',
      checkoutCat: 'sedan',
    },
    {
      category: 'SUV / Ertiga',
      models: 'Ertiga, Carens or similar',
      seats: 6,
      bags: 4,
      ratePerKm: 16,
      totalFare: ertigaFareTotal,
      image: '/fleet-brand/Ertiga.webp',
      checkoutCat: 'suv-muv',
    },
    {
      category: 'Toyota Innova',
      models: 'Innova 2.5V, Marazzo or similar',
      seats: 7,
      bags: 4,
      ratePerKm: 20,
      totalFare: innovaFareTotal,
      image: '/fleet-brand/Innova Crysta.webp',
      checkoutCat: 'innova',
    },
    {
      category: 'Innova Crysta / Hycross',
      models: 'Toyota Innova Crysta / Hycross',
      seats: 7,
      bags: 4,
      ratePerKm: 24,
      totalFare: crystaFareTotal,
      image: '/fleet-brand/Innova Crysta.webp',
      checkoutCat: 'executive-suv',
    },
    {
      category: 'Tempo Traveller',
      models: 'Force Tempo Traveller 12-16 Seater',
      seats: '12+',
      bags: 10,
      ratePerKm: 26,
      totalFare: tempoFareTotal,
      image: '/fleet-brand/Tempo Traveller.webp',
      checkoutCat: 'tempo12',
    },
  ];

  return (
    <div className="bg-slate-50 min-h-screen text-slate-900 font-sans pb-16">
      {/* Breadcrumbs Navigation - Schema preserved, visible row removed */}
      <PublicBreadcrumbs items={breadcrumbItems} />

      {/* State & Location Definitions */}
      {(() => null)()}
      {/* 1. ROUTE HERO SECTION: Scenic Destination Visual + Transparent Clean Car + State Corridor Badges */}
      <section className="relative text-white pt-8 pb-12 sm:pb-16 px-4 sm:px-6 lg:px-8 overflow-hidden bg-[#0a1128]">
        {/* Authentic Scenic Destination Background with Dark Gradient Overlay */}
        <div className="absolute inset-0 z-0">
          <Image
            src={getDestinationImage(destName)}
            alt={`${destName} Scenic Landmark`}
            fill
            priority
            className="object-cover object-center brightness-[0.20] scale-105"
            sizes="100vw"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0a1128] via-[#0a1128]/85 to-[#0a1128]/70" />
          <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#38bdf8_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />
        </div>

        <div className="max-w-7xl mx-auto relative z-10 space-y-6">
          {/* Top Hero Grid: Title + Badges + Transparent Car Graphic */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Left Content */}
            <div className="lg:col-span-7 space-y-4 text-center lg:text-left">
              {/* State Corridor Pill */}
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-xs font-bold tracking-wide shadow-xs">
                <span>{originState}</span>
                <span className="text-white/60">➔</span>
                <span className="text-white font-extrabold">{destState} Highway Corridor</span>
              </div>

              <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-white drop-shadow-md">
                {isFeaturedDistanceRoute ? (
                  <>{originName} to <span className="text-brand-green">{destName}</span> Taxi – Distance, Travel Time &amp; Cab Booking</>
                ) : (
                  <>{originName} to <span className="text-brand-green">{destName}</span> Taxi</>
                )}
              </h1>

              <p className="text-xs sm:text-sm text-slate-200 font-medium max-w-xl mx-auto lg:mx-0">
                Doorstep AC Taxi Service from <strong>{originName} ({originState})</strong> to <strong>{destName} ({destState})</strong>. Verified commercial chauffeurs, guaranteed transparent fares &amp; 24/7 on-call dispatch.
              </p>

              {/* Subtitle Badges */}
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 text-xs sm:text-sm font-bold text-blue-100">
                <span className="bg-white/10 backdrop-blur-xs px-3 py-1 rounded-full border border-white/20">
                  Comfortable AC
                </span>
                <span>•</span>
                <span className="bg-white/10 backdrop-blur-xs px-3 py-1 rounded-full border border-white/20">
                  Doorstep Pickup
                </span>
                <span>•</span>
                <span className="bg-white/10 backdrop-blur-xs px-3 py-1 rounded-full border border-white/20">
                  Toll Transparency
                </span>
                <span>•</span>
                <span className="bg-white/10 backdrop-blur-xs px-3 py-1 rounded-full border border-white/20">
                  One-way &amp; Round Trip
                </span>
              </div>

              {/* Trip Details Strip (Horizontal Icons) */}
              <div className="pt-2 flex flex-wrap items-center justify-center lg:justify-start gap-4 sm:gap-6 text-xs sm:text-sm text-slate-200 font-semibold">
                <div className="flex items-center gap-2">
                  <span className="text-brand-green text-base">📏</span>
                  <span>
                    Distance: <strong className="text-white font-black">{distance} km</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-brand-green text-base">⏱️</span>
                  <span>
                    Travel Time: <strong className="text-white font-black">{durationText}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-brand-green text-base">🛣️</span>
                  <span>
                    Highway: <strong className="text-white font-black">{corridor.highway}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-brand-green text-base">📍</span>
                  <span>
                    Destination State: <strong className="text-emerald-300 font-black">{destState}</strong>
                  </span>
                </div>
              </div>

              {/* Above-the-Fold Call & WhatsApp Conversion CTAs */}
              <div className="pt-3 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-2.5">
                <TrackedAnchor
                  href="tel:+917310651940"
                  kind="call"
                  pageType="route_page"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white text-brand-blue hover:bg-blue-50 font-black text-sm shadow-lg transition-colors"
                >
                  <span>📞</span>
                  <span>Call +91 7310651940</span>
                </TrackedAnchor>
                <TrackedAnchor
                  href={`https://wa.me/918595066033?text=${encodeURIComponent(
                    `Hi Urgent Taxis, I need a ${originName} to ${destName} (${distance} km) AC cab. Please share your best No-Surge fare & availability.`
                  )}`}
                  kind="whatsapp"
                  pageType="route_page"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm shadow-lg transition-colors"
                >
                  <span>💬</span>
                  <span>WhatsApp Best Fare</span>
                </TrackedAnchor>
              </div>
            </div>

            {/* Right Hero Image (Clean Solid Cutout Vehicle grounded over Scenic Backdrop) */}
            <div className="lg:col-span-5 relative h-56 sm:h-68 lg:h-84 w-full flex items-end justify-center lg:justify-end">
              <div className="relative w-full max-w-lg h-full flex items-end justify-center">
                <div className="absolute bottom-2 inset-x-8 h-8 bg-black/60 blur-xl rounded-full pointer-events-none" />
                <Image
                  src="/fleet-brand/hero-transparent.webp"
                  alt={`${originName} to ${destName} Taxi Cab Fleet`}
                  fill
                  priority
                  className="object-contain object-bottom drop-shadow-[0_15px_30px_rgba(0,0,0,0.85)] z-10"
                  sizes="(max-width: 1024px) 100vw, 45vw"
                />
              </div>
            </div>
          </div>

          {/* Embedded Hero Booking Bar — MMT Style Fare Calculator */}
          <div className="pt-2">
            <MmtBookingWidget
              defaultOrigin={originName}
              defaultDestination={destName}
              defaultDistanceKm={distance}
              routeMode={true}
            />
          </div>
        </div>
      </section>

      {/* MAIN CONTAINER */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-12">
        {isFeaturedDistanceRoute && featuredRouteInfo && (
          <section className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-xs space-y-6">
            <div className="space-y-2 border-b border-slate-100 pb-4">
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                {originName} to {destName} Distance and Travel Time
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-medium">
                Planning a trip from {originName} to {destName}? The road distance typically ranges from{' '}
                <strong>{featuredRouteInfo.range}</strong> depending on your exact pickup locality and chosen highway approach
                (our standard route via {featuredRouteInfo.via} is <strong>{distance} km</strong>).
                Actual travel time averages around <strong>{durationText}</strong> depending on traffic, weather, road
                conditions, and rest stops.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                <h3 className="text-sm font-black text-slate-900">What Is the Distance from {originName} to {destName}?</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  From central {originName} via {featuredRouteInfo.via}, the driving distance is approximately{' '}
                  <strong>{distance} km</strong>. {featuredRouteInfo.altNote}
                </p>
              </div>
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                <h3 className="text-sm font-black text-slate-900">How Much Time Does It Take to Reach {destName}?</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  In normal traffic, the drive takes roughly <strong>{durationText}</strong>, {featuredRouteInfo.durationNote}
                </p>
              </div>
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                <h3 className="text-sm font-black text-slate-900">{destName} to {originName} Distance (Return Trip)</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  The return <strong>{destName} to {originName} distance</strong> is similar ({featuredRouteInfo.returnRange}). Check our{' '}
                  <Link href={`/routes/${featuredRouteInfo.returnSlug}`} className="text-blue-600 font-semibold hover:underline">
                    {featuredRouteInfo.returnLabel}
                  </Link>{' '}
                  or request a round-trip quote with Urgent Taxis before departure.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                    <th className="py-2.5 px-3 font-bold">Travel Option</th>
                    <th className="py-2.5 px-3 font-bold">Suitable For</th>
                    <th className="py-2.5 px-3 font-bold">Starting One-Way Fare</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-600">
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">One-way taxi (Sedan)</td>
                    <td className="py-2.5 px-3">Travellers, couples &amp; small families needing a direct {destName} drop</td>
                    <td className="py-2.5 px-3 font-bold text-brand-green">₹{sedanFareTotal.toLocaleString('en-IN')}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">Round-trip taxi</td>
                    <td className="py-2.5 px-3">Families planning sightseeing &amp; a return journey to {originName}</td>
                    <td className="py-2.5 px-3 font-semibold">Custom quote</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">Ertiga (SUV)</td>
                    <td className="py-2.5 px-3">Larger families (5–6 passengers) with extra luggage</td>
                    <td className="py-2.5 px-3 font-bold text-brand-green">₹{ertigaFareTotal.toLocaleString('en-IN')}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">Toyota Innova Crysta</td>
                    <td className="py-2.5 px-3">Premium long-distance comfort for groups &amp; corporate trips</td>
                    <td className="py-2.5 px-3 font-bold text-brand-green">₹{crystaFareTotal.toLocaleString('en-IN')}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs font-semibold">
              <Link href="/taxi-service" className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
                Ghaziabad Taxi Service →
              </Link>
              <Link href="/routes" className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
                All Outstation Routes →
              </Link>
              <Link href={`/routes/${featuredRouteInfo.returnSlug}`} className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
                {destName} to {originName} Taxi →
              </Link>
            </div>
          </section>
        )}
        {/* 2. TOP ROW: Route Overview (6 cols) & Cab Options & Fare (6 cols) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Card 1: Route Overview (6 cols) */}
          <div className="lg:col-span-6 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-xs flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
                <h2 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                  <span>📖</span> Route Overview
                </h2>
                <span className="text-xs font-bold text-brand-green bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                  Verified Corridor
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-medium">
                {route.about && route.about.trim().length > 20
                  ? route.about
                  : `${originName} (${originState}) to ${destName} (${destState}) is a primary travel corridor covering ${distance} km via ${corridor.highway}. Urgent Taxis provides dedicated doorstep AC cab service, verified commercial chauffeurs, guaranteed on-time pickup, and transparent fares with no hidden surcharges.`}
              </p>

              {/* 2 Stat Boxes */}
              <div className="grid grid-cols-2 gap-4 pt-1">
                <div className="bg-slate-50 border border-slate-200/80 p-3.5 rounded-2xl shadow-2xs">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Highway Distance</span>
                  <span className="text-xl font-black text-slate-900">{distance} km</span>
                </div>
                <div className="bg-slate-50 border border-slate-200/80 p-3.5 rounded-2xl shadow-2xs">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Drive Duration</span>
                  <span className="text-xl font-black text-slate-900">{durationText}</span>
                </div>
              </div>

              {/* Best Route Chain */}
              <div className="space-y-1.5 pt-1">
                <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                  <FaRoad className="text-brand-blue" />
                  <span>Best Highway Route: <strong className="text-brand-blue">{corridor.highway}</strong></span>
                </span>
                <p className="text-xs text-slate-600 font-medium leading-relaxed bg-slate-50 p-3 rounded-2xl border border-slate-100">
                  {corridor.routeChain}
                </p>
              </div>

              {/* Road Type */}
              <div className="pt-1">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Corridor Condition & Road Type
                </span>
                <span className="inline-block text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 rounded-xl">
                  {corridor.roadType}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 font-medium flex items-center gap-2">
              <span>🛡️</span>
              <span>24/7 Doorstep Pickup with verified commercial yellow-plate chauffeurs.</span>
            </div>
          </div>

          {/* Card 2: Cab Options & Fare (6 cols) */}
          <div id="cab-options" className="lg:col-span-6 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-xs flex flex-col justify-between space-y-4">
            <div>
              <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
                <h2 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                  <span>🚕</span> Cab Options & Fare
                </h2>
                <Link
                  href="/fleet"
                  className="text-xs font-black text-brand-blue hover:text-brand-green transition-colors"
                >
                  View All →
                </Link>
              </div>

              {/* Stack of 5 Vehicles */}
              <div className="divide-y divide-slate-100 space-y-3 pt-2">
                {cabOptions.map((cab, idx) => (
                  <div key={idx} className="pt-3 first:pt-0 flex items-center justify-between gap-3 group">
                    <div className="relative w-14 h-11 shrink-0 bg-slate-50 rounded-lg p-1 border border-slate-100">
                      <Image
                        src={cab.image}
                        alt={`${cab.category} Cab`}
                        fill
                        className="object-contain"
                        sizes="60px"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="font-black text-xs sm:text-sm text-slate-900 group-hover:text-brand-blue transition-colors truncate">
                        {cab.category}
                      </h3>
                      <p className="text-[11px] text-slate-500 font-medium">
                        👤 {cab.seats} Seats • 💼 {cab.bags} Bags
                      </p>
                      <div className="text-[11px] font-black text-brand-blue">
                        From ₹{cab.ratePerKm}/km <span className="text-slate-400 font-medium">(₹{cab.totalFare.toLocaleString('en-IN')})</span>
                      </div>
                    </div>

                    <div className="shrink-0">
                      <Link
                        href={`/checkout?serviceType=one_way&categoryId=${cab.checkoutCat}&routeId=${route.id || ''}&pickup=${encodeURIComponent(originName)}&drop=${encodeURIComponent(destName)}&km=${distance}`}
                        className="px-3.5 py-1.5 rounded-xl bg-brand-green hover:bg-brand-green-hover text-white font-black text-xs transition-all shadow-xs inline-block"
                      >
                        Book Now
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 font-medium text-center">
              * Fares exclude toll taxes, payable at actuals. 30% advance token.
            </div>
          </div>
        </section>

        {/* Dedicated Full-Container Highway Route Map with Alternative Routes Selector */}
        <section className="w-full">
          <RouteMapCard
            originName={originName}
            destName={destName}
            distanceKm={distance}
            durationText={durationText}
            highwayName={corridor.highway}
            alternativeRoutes={corridor.alternativeRoutes}
          />
        </section>

        {/* 3. QUICK ROUTE HIGHLIGHTS (5 Cards) */}
        <section>
          <RouteHighlights
            originName={originName}
            destName={destName}
            highwayName={corridor.highway}
          />
        </section>

        {/* 4. PLACES ON THIS ROUTE (Highway Stops, Hotels, Famous Foods & Hidden Gems) */}
        <section>
          <RoutePlacesSection
            originName={originName}
            destName={destName}
            places={corridor.places}
            hotelGroups={corridor.hotelGroups}
            famousFoods={corridor.famousFoods}
            hiddenGems={corridor.hiddenGems}
          />
        </section>

        {/* 4B. SMART ROUTE-BASED TOLL & STATE BORDER ENTRY TAX BREAKDOWN */}
        <section>
          <RouteTollBreakdownCard
            origin={originName}
            destination={destName}
            initialVehicle="sedan"
            distanceKm={distance}
          />
        </section>

        {/* 5. ROUTE GALLERY (5 Cards Carousel with Location-Specific Photos) */}
        <section>
          <RouteGallerySection
            originName={originName}
            destName={destName}
            galleryItems={corridor.gallery}
          />
        </section>

        {/* 6. DISTANCE & ROUTE DETAILS (Milestones) + WEATHER IN DESTINATION + TRAVEL TIPS (2-Column Grid) */}
        <section>
          <RouteMilestonesWeatherTips
            originName={originName}
            destName={destName}
            milestones={corridor.milestones}
            weather={corridor.weather}
            travelTips={corridor.travelTips}
          />
        </section>

        {/* 7. POPULAR CABS & CONNECTING ROUTES FROM DESTINATION (New Section for destination routes) */}
        <section>
          <DestinationConnectingRoutes
            destName={destName}
            originName={originName}
            routes={connectingRoutesList}
          />
        </section>

        {/* 7B. ALL-INDIA INTERCONNECTED ROUTE NETWORK (14 States, Cities, Villages & Hubs) */}
        <section>
          <InterconnectedRouteNetwork
            originName={originName}
            originState={originState}
            destName={destName}
            destState={destState}
            distanceKm={distance}
          />
        </section>

        {/* 8. FREQUENTLY ASKED QUESTIONS (2-Column Layout matching concept) */}
        <section>
          <PageFAQSection
            faqs={allRouteFaqs}
            title={`Frequently Asked Questions (${originName} to ${destName} Cab)`}
            subtitle={`Quick answers to help you plan your ${originName} to ${destName} trip with Urgent Taxis.`}
            twoColumnLayout={true}
            includeSchema={false}
          />
        </section>

        {/* 9. SIMILAR ROUTES FROM ORIGIN (Real photos and calculated fares - no "on demand") */}
        <section>
          <RouteSimilarRoutes
            originName={originName}
            similarRoutes={similarRoutesList}
          />
        </section>

        {/* 9B. LOCATION SEO AUTHORITY & CORRIDOR TRAVEL GUIDE */}
        <section className="bg-white rounded-3xl p-6 sm:p-10 border border-slate-200/90 shadow-xs space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-brand-green text-xs font-bold mb-2">
              <span>🌟</span>
              <span>Official Outstation Highway Travel Guide</span>
            </div>
            <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
              {originName} to {destName} Outstation Taxi Service Guide
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 font-medium mt-1">
              Complete guide for booking doorstep outstation cabs from {originName} ({originState}) to {destName} ({destState}) with live pricing, FASTag toll information, Navgati CNG stops &amp; 24/7 support.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-2 p-4 rounded-2xl bg-slate-50 border border-slate-100">
              <h3 className="font-black text-slate-900 text-sm flex items-center gap-2">
                <span>🚕</span>
                <span>Transparent Cab Categories &amp; Fares</span>
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed font-medium">
                Choose from compact Hatchbacks (₹12/km), comfortable Sedans like Dzire/Etios (₹14/km), family SUVs like Ertiga (₹16/km), Toyota Innova (₹20/km), luxury Innova Crysta / Hycross (₹24/km), and 12–16 seater Tempo Travellers (₹26/km). Guaranteed sanitized cabs with verified commercial yellow-plate chauffeurs.
              </p>
            </div>

            <div className="space-y-2 p-4 rounded-2xl bg-slate-50 border border-slate-100">
              <h3 className="font-black text-slate-900 text-sm flex items-center gap-2">
                <span>🛣️</span>
                <span>Tolls &amp; State Passenger Taxes</span>
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed font-medium">
                For one-way and airport transfers, highway toll plazas and commercial state border taxes are calculated with itemized transparency. Round-trip and hourly rentals exclude tolls/parking, payable at actuals. Night driving allowance applies from 10:00 PM to 06:00 AM.
              </p>
            </div>

            <div className="space-y-2 p-4 rounded-2xl bg-slate-50 border border-slate-100">
              <h3 className="font-black text-slate-900 text-sm flex items-center gap-2">
                <span>⛽</span>
                <span>Navgati App Calibrated Fuel Stops</span>
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed font-medium">
                Travel with confidence with verified CNG stations operating at high pressure (200–210 Bar), 24x7 dispensers, clean family dhabas, and modern wayside amenities along {corridor.highway}.
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs font-bold text-slate-600">
            <div className="flex items-center gap-2">
              <span className="text-brand-green">✓</span>
              <span>Doorstep Pickup across all {originName} sectors, hotels &amp; railway stations</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-brand-green">✓</span>
              <span>Direct drop to any village, tehsil or hotel in {destName}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-brand-green">✓</span>
              <span>Commercial Yellow-Plate Verified Chauffeurs</span>
            </div>
          </div>
        </section>

        {/* 10. BOTTOM CALL-TO-ACTION BANNER */}
        <section className="bg-gradient-to-r from-[#0f172a] via-[#1e1b4b] to-[#0f172a] rounded-3xl p-6 sm:p-10 text-white shadow-xl border border-blue-900/40 relative overflow-hidden">
          <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#38bdf8_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <span className="text-xs font-black uppercase tracking-wider text-brand-green bg-brand-green/10 border border-brand-green/20 px-3 py-1 rounded-full">
                Instant Online Booking
              </span>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                Plan Your Next Journey with <span className="text-brand-green">Urgent Taxis</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 font-medium">
                Comfortable rides. Transparent pricing. Professional service across all major North India corridors.
              </p>

              {/* Badges */}
              <div className="flex flex-wrap items-center gap-4 sm:gap-6 pt-2 text-xs font-bold text-slate-200">
                <div className="flex items-center gap-1.5">
                  <FaShieldAlt className="text-brand-green" />
                  <span>Best Price Guaranteed</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <FaUserCheck className="text-emerald-400" />
                  <span>Verified Drivers</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <FaHeadset className="text-blue-400" />
                  <span>24/7 Support</span>
                </div>
              </div>
            </div>

            <div className="shrink-0 flex flex-col sm:flex-row gap-3">
              <Link
                href={`/checkout?serviceType=one_way&pickup=${encodeURIComponent(originName)}&drop=${encodeURIComponent(destName)}&km=${distance}`}
                className="py-3.5 px-6 rounded-2xl bg-brand-green hover:bg-brand-green-hover text-white font-black text-sm text-center shadow-lg transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-2"
              >
                <span>Book Your Ride</span>
                <FaArrowRight className="w-3.5 h-3.5" />
              </Link>
              <a
                href={`tel:${SITE_CONFIG.phoneRaw}`}
                className="py-3.5 px-6 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm text-center border border-white/20 backdrop-blur-xs transition-colors"
              >
                📞 {SITE_CONFIG.phone}
              </a>
            </div>
          </div>
        </section>
      </div>
      {/* Schema.org JSON-LD Structured Data for On-Page SEO */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'FAQPage',
                mainEntity: allRouteFaqs.map((faq) => ({
                  '@type': 'Question',
                  name: faq.question,
                  acceptedAnswer: {
                    '@type': 'Answer',
                    text: faq.answer,
                  },
                })),
              },
              {
                '@type': 'TaxiService',
                name: `Urgent Taxis - ${originName} to ${destName} Cab Service`,
                provider: {
                  '@type': 'LocalBusiness',
                  name: 'Urgent Taxis',
                  telephone: '+917310651940',
                  url: SITE_CONFIG.domain,
                  priceRange: '₹₹',
                },
                areaServed: [
                  { '@type': 'City', name: `${originName}, ${originState}` },
                  { '@type': 'City', name: `${destName}, ${destState}` },
                ],
              },
              {
                '@type': 'TouristTrip',
                name: `${originName} to ${destName} Road Journey`,
                touristType: ['Family', 'Pilgrim', 'Business', 'Tourist'],
                itinerary: {
                  '@type': 'ItemList',
                  itemListElement: [
                    { '@type': 'ListItem', position: 1, name: `${originName} (${originState})` },
                    { '@type': 'ListItem', position: 2, name: `${destName} (${destState})` },
                  ],
                },
                provider: {
                  '@type': 'TravelAgency',
                  name: 'Urgent Taxis',
                  url: SITE_CONFIG.domain,
                  telephone: '+917310651940',
                },
              },
            ],
          }),
        }}
      />
    </div>
  );
}

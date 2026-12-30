import { test, expect } from '@playwright/test';
import { getDestinationImage } from '../lib/destination-images';
import { getRouteCorridorDetails, KNOWN_CORRIDORS } from '../lib/data/route-corridor-details';
import fs from 'fs';

test.describe('Route Directory, Strict A-to-Z Sorting, Image Isolation & Haridwar Origin Audit', () => {

  test('Test 1: RoutesTabWidget State Order & Strict A-to-Z Alphabetical Sorting', () => {
    const allStatesData = require('../lib/data/all-states-destinations.json');
    const stateDestinations: Record<string, string[]> = allStatesData;

    expect(Object.keys(stateDestinations).length).toBe(35);
    expect(stateDestinations['Bihar']).toBeDefined();
    expect(stateDestinations['Delhi NCR']).toBeDefined();
    expect(stateDestinations['Goa']).toBeDefined();
    expect(stateDestinations['Karnataka']).toBeDefined();
    expect(stateDestinations['Tamil Nadu']).toBeDefined();
    expect(stateDestinations['Uttar Pradesh']).toBeDefined();
    expect(stateDestinations['Uttarakhand']).toBeDefined();

    let totalDestinations = 0;
    for (const [state, list] of Object.entries(stateDestinations)) {
      expect(list.length).toBeGreaterThanOrEqual(30);
      totalDestinations += list.length;

      // Verify strict A-to-Z alphabetical sorting
      for (let i = 0; i < list.length - 1; i++) {
        const comparison = list[i].localeCompare(list[i + 1], 'en', { sensitivity: 'base' });
        expect(
          comparison,
          `State "${state}" item "${list[i]}" should precede "${list[i + 1]}"`
        ).toBeLessThanOrEqual(0);
      }
    }

    // User asked for extensive village and city coverage (minimum 15,000+ total)
    expect(totalDestinations).toBeGreaterThanOrEqual(15000);
  });

  test('Test 2: Interconnected Departure Origins & Haridwar Hub in Chips', () => {
    const content = fs.readFileSync('frontend/components/public/RoutesTabWidget.tsx', 'utf8');
    expect(content).toContain('"Haridwar"');
    expect(content).toContain('"Rishikesh"');
    expect(content).toContain('"Dehradun"');
    expect(content).toContain('"Nainital"');
    expect(content).toContain('"Agra"');
    expect(content).toContain('"Chandigarh"');
  });

  test('Test 3: Image Isolation & Adjacent Location Diversity', () => {
    const haridwarImg = getDestinationImage('Haridwar');
    const rishikeshImg = getDestinationImage('Rishikesh');
    const nainitalImg = getDestinationImage('Nainital');
    const haldwaniImg = getDestinationImage('Haldwani');
    const agraImg = getDestinationImage('Agra');

    expect(haridwarImg).toBe('/destinations/haridwar.webp');
    expect(rishikeshImg).toBe('/destinations/rishikesh.webp');
    expect(nainitalImg).toBe('/destinations/nainital.webp');
    expect(haldwaniImg).toBe('/destinations/haldwani.webp');
    expect(agraImg).toBe('/destinations/agra.webp');

    // Strict inequality: Haridwar != Rishikesh, Nainital != Haldwani
    expect(haridwarImg).not.toEqual(rishikeshImg);
    expect(nainitalImg).not.toEqual(haldwaniImg);
    expect(haridwarImg).not.toEqual(agraImg);
    expect(rishikeshImg).not.toEqual(agraImg);

    // Verify adjacent villages receive different images
    const v1 = getDestinationImage('Adampur', 'Haryana');
    const v2 = getDestinationImage('Agroha', 'Haryana');
    const v3 = getDestinationImage('Assandh', 'Haryana');
    expect(v1).not.toEqual(v2);
  });

  test('Test 4: Dedicated Route Corridors Exist Without Image Contamination', () => {
    const haridwarCorridor = getRouteCorridorDetails('Delhi', 'Haridwar', 220);
    const rishikeshCorridor = getRouteCorridorDetails('Delhi', 'Rishikesh', 238);
    const haldwaniCorridor = getRouteCorridorDetails('Delhi', 'Haldwani', 270);
    const nainitalCorridor = getRouteCorridorDetails('Delhi', 'Nainital', 298);

    // Haridwar gallery must NOT contain Rishikesh or Dehradun
    const haridwarGallerySrcs = haridwarCorridor.gallery.map(g => g.src);
    expect(haridwarGallerySrcs).not.toContain('/destinations/rishikesh.webp');
    expect(haridwarGallerySrcs).not.toContain('/destinations/dehradun.webp');
    expect(haridwarGallerySrcs).toContain('/destinations/haridwar.webp');

    // Rishikesh corridor must feature Rishikesh landmarks
    const rishikeshAttractions = rishikeshCorridor.places.attractions.map(a => a.name);
    expect(rishikeshAttractions.some(a => a.includes('Ram Jhula') || a.includes('Laxman Jhula'))).toBe(true);
    expect(rishikeshCorridor.gallery.some(g => g.src === '/destinations/rishikesh.webp')).toBe(true);

    // Haldwani corridor must feature Haldwani landmarks (Gaula Barrage / Kathgodam)
    const haldwaniAttractions = haldwaniCorridor.places.attractions.map(a => a.name);
    expect(haldwaniAttractions.some(a => a.includes('Gaula Barrage') || a.includes('Kathgodam'))).toBe(true);
    expect(haldwaniCorridor.gallery.some(g => g.src === '/destinations/haldwani.webp')).toBe(true);
  });

  test('Test 5: Haridwar Departure Origin Route Generator with Navgati CNG & Fuel Points', () => {
    const haridwarToDelhi = getRouteCorridorDetails('Haridwar', 'Delhi', 220);
    expect(haridwarToDelhi.routeChain).toContain('Haridwar');
    expect(haridwarToDelhi.weather.temp).toBeTruthy();

    // Verify Navgati verified CNG stations
    const cngNames = haridwarToDelhi.places.cngPumps.map(p => p.name);
    expect(cngNames.some(c => c.includes('Navgati Verified'))).toBe(true);
    expect(cngNames.some(c => c.includes('Haridwar'))).toBe(true);

    // Verify Petrol pumps on route
    expect(haridwarToDelhi.places.petrolPumps.length).toBeGreaterThanOrEqual(3);
  });

  test('Test 6: Bihar Coverage & Dedicated Landmark Images', () => {
    const patnaImg = getDestinationImage('Patna');
    const bodhGayaImg = getDestinationImage('Bodh Gaya');
    const gayaImg = getDestinationImage('Gaya');
    const muzaffarpurImg = getDestinationImage('Muzaffarpur');
    const bhagalpurImg = getDestinationImage('Bhagalpur');
    const darbhangaImg = getDestinationImage('Darbhanga');

    expect(patnaImg).toBe('/destinations/patna.webp');
    expect(bodhGayaImg).toBe('/destinations/bodh-gaya.webp');
    expect(gayaImg).toBe('/destinations/gaya.webp');
    expect(muzaffarpurImg).toBe('/destinations/muzaffarpur.webp');
    expect(bhagalpurImg).toBe('/destinations/bhagalpur.webp');
    expect(darbhangaImg).toBe('/destinations/darbhanga.webp');

    // Strict inequality
    expect(patnaImg).not.toEqual(bodhGayaImg);
    expect(gayaImg).not.toEqual(darbhangaImg);
  });

  test('Test 7: Autocomplete State Disambiguation', () => {
    const content = fs.readFileSync('frontend/lib/location-authority.ts', 'utf8');
    expect(content).toContain("name: 'Rampur', state: 'Uttar Pradesh'");
    expect(content).toContain("name: 'Rampur', state: 'Bihar'");
    expect(content).toContain("name: 'Bilaspur', state: 'Haryana'");
    expect(content).toContain("name: 'Bilaspur', state: 'Himachal Pradesh'");
  });

  test('Test 8: Master Expressways & Navgati CNG Verification across States', () => {
    // Delhi to Chandigarh master corridor
    const chdCorridor = getRouteCorridorDetails('Delhi', 'Chandigarh', 245);
    expect(chdCorridor.highway).toContain('NH-44');
    expect(chdCorridor.places.cngPumps.some(p => p.highlight?.includes('Navgati App Verified'))).toBe(true);

    // Delhi to Amritsar master corridor
    const asrCorridor = getRouteCorridorDetails('Delhi', 'Amritsar', 450);
    expect(asrCorridor.highway).toContain('NH-44');
    expect(asrCorridor.places.attractions.some(a => a.name.includes('Golden Temple'))).toBe(true);
    expect(asrCorridor.places.cngPumps.some(p => p.highlight?.includes('Navgati App Verified'))).toBe(true);

    // Delhi to Shimla master corridor
    const shmCorridor = getRouteCorridorDetails('Delhi', 'Shimla', 345);
    expect(shmCorridor.highway).toContain('Himalayan Expressway');
    expect(shmCorridor.famousFoods?.some(f => f.dish.includes('Siddu'))).toBe(true);

    // Delhi to Lucknow master corridor
    const lkoCorridor = getRouteCorridorDetails('Delhi', 'Lucknow', 555);
    expect(lkoCorridor.highway).toContain('Agra-Lucknow Expressway');
    expect(lkoCorridor.places.cngPumps.some(p => p.name.includes('Green Gas'))).toBe(true);

    // Delhi to Patna master corridor
    const patnaCorridor = getRouteCorridorDetails('Delhi', 'Patna', 995);
    expect(patnaCorridor.highway).toContain('Purvanchal Exp');
    expect(patnaCorridor.famousFoods?.some(f => f.dish.includes('Litti Chokha'))).toBe(true);
  });

  test('Test 9: State-Calibrated Dynamic Corridors with Navgati CNG for Bihar, Punjab, HP, Rajasthan', () => {
    // Dynamic Bihar corridor (e.g. Gaya)
    const gayaCorridor = getRouteCorridorDetails('Delhi', 'Gaya', 1050);
    expect(gayaCorridor.highway).toContain('NH-19');
    expect(gayaCorridor.famousFoods?.[0].dish).toContain('Litti Chokha');
    expect(gayaCorridor.places.cngPumps.some(p => p.name.includes('GAIL Gas'))).toBe(true);

    // Dynamic Punjab corridor (e.g. Ludhiana)
    const ldhCorridor = getRouteCorridorDetails('Delhi', 'Ludhiana', 315);
    expect(ldhCorridor.highway).toContain('NH-44');
    expect(ldhCorridor.famousFoods?.[0].dish).toContain('Amritsari Kulcha');
    expect(ldhCorridor.places.cngPumps.some(p => p.name.includes('Gujarat Gas'))).toBe(true);

    // Dynamic Himachal corridor (e.g. Dharamshala)
    const dhmCorridor = getRouteCorridorDetails('Delhi', 'Dharamshala', 485);
    expect(dhmCorridor.highway).toContain('Mountain Highway');
    expect(dhmCorridor.famousFoods?.[0].dish).toContain('Siddu');

    // Dynamic Rajasthan corridor (e.g. Bikaner)
    const bknCorridor = getRouteCorridorDetails('Delhi', 'Bikaner', 460);
    expect(bknCorridor.highway).toContain('NE4');
    expect(bknCorridor.famousFoods?.[0].dish).toContain('Dal Baati');
  });

  test('Test 10: Distinct Landmark WebP Images for Major Regional Hubs', () => {
    const suratImg = getDestinationImage('Surat');
    const vadodaraImg = getDestinationImage('Vadodara');
    const shirdiImg = getDestinationImage('Shirdi');
    const nashikImg = getDestinationImage('Nashik');
    const darjeelingImg = getDestinationImage('Darjeeling');
    const siliguriImg = getDestinationImage('Siliguri');
    const durgapurImg = getDestinationImage('Durgapur');
    const asansolImg = getDestinationImage('Asansol');

    expect(suratImg).toBe('/destinations/surat.webp');
    expect(vadodaraImg).toBe('/destinations/vadodara.webp');
    expect(shirdiImg).toBe('/destinations/shirdi.webp');
    expect(nashikImg).toBe('/destinations/nashik.webp');
    expect(darjeelingImg).toBe('/destinations/darjeeling.webp');
    expect(siliguriImg).toBe('/destinations/siliguri.webp');
    expect(durgapurImg).toBe('/destinations/durgapur.webp');
    expect(asansolImg).toBe('/destinations/asansol.webp');

    // Verify strict isolation across neighboring cities
    expect(suratImg).not.toEqual(vadodaraImg);
    expect(shirdiImg).not.toEqual(nashikImg);
    expect(darjeelingImg).not.toEqual(siliguriImg);
    expect(durgapurImg).not.toEqual(asansolImg);
  });

  test('Test 11: Interconnected Route Network, High-Rank SEO Keywords, Schemas & Designer Credit', () => {
    // 1. Verify InterconnectedRouteNetwork component
    const interconnectContent = fs.readFileSync('frontend/components/public/InterconnectedRouteNetwork.tsx', 'utf8');
    expect(interconnectContent).toContain('All-India Interconnected Route Network');
    expect(interconnectContent).toContain('STATE_INTERCONNECT_HUBS');

    const expectedStateOrder = [
      'Bihar',
      'Delhi NCR',
      'Goa',
      'Gujarat',
      'Haryana',
      'Himachal Pradesh',
      'Jammu & Kashmir',
      'Madhya Pradesh',
      'Maharashtra',
      'Punjab',
      'Rajasthan',
      'Uttar Pradesh',
      'Uttarakhand',
      'West Bengal'
    ];

    for (const state of expectedStateOrder) {
      expect(interconnectContent).toContain(`'${state}'`);
    }

    // 2. Verify Dynamic Route Page SEO keywords and Schema.org
    const routePageContent = fs.readFileSync('frontend/app/(public)/routes/[slug]/page.tsx', 'utf8');
    expect(routePageContent).toContain('InterconnectedRouteNetwork');
    expect(routePageContent).toContain('keywords');
    expect(routePageContent).toContain('taxi service');
    expect(routePageContent).toContain('cab fare');
    expect(routePageContent).toContain('FASTag toll charges');
    expect(routePageContent).toContain('navgati cng gas station');
    expect(routePageContent).toContain('Official Outstation Highway Travel Guide');
    expect(routePageContent).toContain("'@type': 'BreadcrumbList'");
    expect(routePageContent).toContain("'@type': 'FAQPage'");
    expect(routePageContent).toContain("'@type': 'TaxiService'");

    // 3. Verify Permanent Designer Credit
    const footerContent = fs.readFileSync('frontend/components/public/Footer.tsx', 'utf8');
    expect(footerContent).toContain('footer-designer-credit');
    expect(footerContent).toContain('Designed by');
    expect(footerContent).toContain('Mantsha Khan');
  });

  test('Test 12: Complete Sitemap Coverage (1,000+ URLs) & Google Search Console Verification', () => {
    // 1. Verify sitemap.ts includes all master routes without restrictive filtering
    const sitemapContent = fs.readFileSync('frontend/app/sitemap.ts', 'utf8');
    expect(sitemapContent).not.toContain('verifiedSet.has');
    expect(sitemapContent).toContain('masterRoutesData.map');

    // 2. Verify robots.ts specifies sitemap.xml
    const robotsContent = fs.readFileSync('frontend/app/robots.ts', 'utf8');
    expect(robotsContent).toContain('sitemap.xml');
    expect(robotsContent).toContain("allow: '/'");

    // 3. Verify Google Search Console verification files
    const htmlVerification = fs.readFileSync('frontend/public/googled9fc2f68a802d19f.html', 'utf8');
    expect(htmlVerification).toContain('googled9fc2f68a802d19f.html');

    const layoutContent = fs.readFileSync('frontend/app/layout.tsx', 'utf8');
    expect(layoutContent).toContain('verification');
    expect(layoutContent).toContain('google:');
  });

  test('Test 13: Instant Image Modal Lightbox, Zero-Error Time Auto-Refresh & Speed Optimizations', () => {
    // 1. Verify RouteGallerySection has interactive Lightbox Modal
    const galleryContent = fs.readFileSync('frontend/components/public/RouteGallerySection.tsx', 'utf8');
    expect(galleryContent).toContain('activeModalIndex');
    expect(galleryContent).toContain('handleOpenModal');
    expect(galleryContent).toContain('handleCloseModal');
    expect(galleryContent).toContain('handlePrevImage');
    expect(galleryContent).toContain('handleNextImage');
    expect(galleryContent).toContain('priority');

    // 2. Verify RoutePlacesSection has instant photo preview modal
    const placesContent = fs.readFileSync('frontend/components/public/RoutePlacesSection.tsx', 'utf8');
    expect(placesContent).toContain('previewItem');
    expect(placesContent).toContain('setPreviewItem');
    expect(placesContent).toContain('Fast Interactive Image Preview Modal');

    // 3. Verify Zero-Error Auto-Refresh in both UnifiedBookingWidget and MmtBookingWidget
    const unifiedContent = fs.readFileSync('frontend/components/public/UnifiedBookingWidget.tsx', 'utf8');
    expect(unifiedContent).toContain('setInterval');
    expect(unifiedContent).toContain('30000');

    const mmtContent = fs.readFileSync('frontend/components/public/MmtBookingWidget.tsx', 'utf8');
    expect(mmtContent).toContain('setInterval');
    expect(mmtContent).toContain('30000');

    // 4. Verify Permanent Designer Credit strictly preserved
    const footerContent = fs.readFileSync('frontend/components/public/Footer.tsx', 'utf8');
    expect(footerContent).toContain('footer-designer-credit');
    expect(footerContent).toContain('Designed by');
    expect(footerContent).toContain('Mantsha Khan');
  });

  test('Test 14: Accurate Route Toll Plazas, Vehicle Rates, State Tax Engine & Designer Credit', () => {
    const { calculateRouteTolls } = require('../lib/tolls');

    // 1. Delhi to Haridwar Corridor Tolls
    const dliHwr = calculateRouteTolls('Delhi', 'Haridwar', 'sedan', false, 215);
    expect(dliHwr.totalToll).toBe(285);
    expect(dliHwr.tollPlazas.length).toBe(3);
    expect(dliHwr.tollPlazas[0].name).toContain('Bhojpur');
    expect(dliHwr.tollPlazas[1].name).toContain('Siwaya');
    expect(dliHwr.tollPlazas[2].name).toContain('Rohana');
    expect(dliHwr.stateTaxes.some((st: any) => st.state === 'Uttarakhand' && st.rate === 150)).toBe(true);

    // SUV Rate check on Delhi to Haridwar (Bhojpur 170 + Siwaya 170 + Rohana 120 = 460)
    const dliHwrSuv = calculateRouteTolls('Delhi', 'Haridwar', 'suv', false, 215);
    expect(dliHwrSuv.totalToll).toBe(460);

    // 2. Delhi to Amritsar Corridor Tolls (NH-44 5 Plazas: Murthal 75 + Bastara 175 + Shambhu 110 + Ladowal 165 + Dhilwan 85 = 610)
    const dliAsr = calculateRouteTolls('Delhi', 'Amritsar', 'sedan', false, 450);
    expect(dliAsr.totalToll).toBe(610);
    expect(dliAsr.tollPlazas.length).toBe(5);
    expect(dliAsr.tollPlazas.map((p: any) => p.id)).toEqual([
      'murthal-nh44', 'bastara-nh44', 'shambhu-nh44', 'ladowal-nh44', 'dhilwan-nh44'
    ]);
    expect(dliAsr.stateTaxes.some((st: any) => st.state === 'Punjab' && st.rate === 150)).toBe(true);

    // 3. Mumbai to Pune Expressway Tolls (Intra-state Maharashtra)
    const mumPune = calculateRouteTolls('Mumbai', 'Pune', 'sedan', false, 150);
    expect(mumPune.totalToll).toBe(440);
    expect(mumPune.tollPlazas[0].id).toBe('khalapur-mpe');
    expect(mumPune.tollPlazas[1].id).toBe('talegaon-mpe');
    expect(mumPune.totalStateTax).toBe(0); // Same state -> ZERO border entry tax

    // 4. Verify RouteTollBreakdownCard has interactive vehicle category selection
    const cardContent = fs.readFileSync('frontend/components/public/RouteTollBreakdownCard.tsx', 'utf8');
    expect(cardContent).toContain('selectedVehicle');
    expect(cardContent).toContain('VEHICLE_OPTIONS');
    expect(cardContent).toContain('Sedan (Dzire/Etios)');
    expect(cardContent).toContain('SUV (Ertiga/Carens)');

    // 5. Verify Permanent Protected Designer Credit
    const footerContent = fs.readFileSync('frontend/components/public/Footer.tsx', 'utf8');
    expect(footerContent).toContain('footer-designer-credit');
    expect(footerContent).toContain('Designed by');
    expect(footerContent).toContain('Mantsha Khan');
  });

  test('Test 15: Ghaziabad to Abul Fazal Enclave Delhi NCR Local Transit, Accurate KM, Zero Highway Tolls, MCD Toll & Chhajrasi Revised Rate', () => {
    const { resolveAccurateRoute } = require('../lib/distance-resolver');
    const { calculateRouteTolls } = require('../lib/tolls');
    const { TOLL_PLAZAS } = require('../lib/data/tolls-data');
    const { getLocationState, formatLocationWithState } = require('../lib/location-authority');

    // 1. Location state identification & disambiguation
    expect(getLocationState('Abul Fazal Enclave')).toBe('Delhi');
    expect(formatLocationWithState('Abul Fazal Enclave')).toBe('Abul Fazal Enclave, Delhi');
    expect(formatLocationWithState('Ghaziabad')).toBe('Ghaziabad, Uttar Pradesh');

    // 2. Realistic road distance between Ghaziabad and Abul Fazal Enclave (South Delhi)
    const route = resolveAccurateRoute('Ghaziabad', 'Abul Fazal Enclave');
    expect(route.distanceKm).toBeGreaterThanOrEqual(20);
    expect(route.distanceKm).toBeLessThanOrEqual(35);
    expect(route.durationMinutes).toBeGreaterThanOrEqual(25);
    expect(route.durationMinutes).toBeLessThanOrEqual(60);

    // 3. Toll Calculation for Ghaziabad to Abul Fazal Enclave (ZERO Highway Toll, Only MCD Toll ₹100)
    const tollInfo = calculateRouteTolls('Ghaziabad', 'Abul Fazal Enclave', 'sedan', false, route.distanceKm);
    expect(tollInfo.totalToll).toBe(0);
    expect(tollInfo.tollPlazas.length).toBe(0);
    expect(tollInfo.stateTaxes.some((st: any) => st.state === 'Delhi' && st.rate === 100)).toBe(true);
    expect(tollInfo.totalStateTax).toBe(100);

    // 4. Chhajrasi Toll Plaza NH-9 verified revised rate (₹175 Sedan, ₹285 SUV)
    const chhajrasi = TOLL_PLAZAS.find((p: any) => p.id === 'chhajrasi-nh9');
    expect(chhajrasi).toBeDefined();
    expect(chhajrasi.sedanRate).toBe(175);
    expect(chhajrasi.sedanReturn).toBe(265);
    expect(chhajrasi.suvRate).toBe(285);

    // 5. Permanent protected footer designer credit
    const footerContent = fs.readFileSync('frontend/components/public/Footer.tsx', 'utf8');
    expect(footerContent).toContain('footer-designer-credit');
    expect(footerContent).toContain('Designed by');
    expect(footerContent).toContain('Mantsha Khan');
  });

  test('Test 16: Master Fare Rate Updates (Hatchback 12, Sedan 14, Ertiga 16, Innova 20, Crysta 24) & Corridor Toll Plaza Accuracy', () => {
    const { validateAndNormalizeVehicleCategory, EXTRA_KM_RATES, ROUND_TRIP_PER_KM_RATES } = require('../lib/pricing');
    const { SUPPORTED_VEHICLE_CATEGORIES } = require('../lib/pricing/routes');
    const { getRouteCorridorDetails } = require('../lib/data/route-corridor-details');

    // 1. Per Km Rates in pricing.ts
    expect(EXTRA_KM_RATES.hatchback).toBe(12);
    expect(EXTRA_KM_RATES.sedan).toBe(14);
    expect(EXTRA_KM_RATES['suv-muv']).toBe(16);
    expect(EXTRA_KM_RATES.ertiga).toBe(16);
    expect(EXTRA_KM_RATES.innova).toBe(20);
    expect(EXTRA_KM_RATES['executive-suv']).toBe(24);
    expect(EXTRA_KM_RATES.crysta).toBe(24);
    expect(EXTRA_KM_RATES.hycross).toBe(24);

    expect(ROUND_TRIP_PER_KM_RATES.hatchback).toBe(12);
    expect(ROUND_TRIP_PER_KM_RATES.sedan).toBe(14);
    expect(ROUND_TRIP_PER_KM_RATES['suv-muv']).toBe(16);
    expect(ROUND_TRIP_PER_KM_RATES.ertiga).toBe(16);
    expect(ROUND_TRIP_PER_KM_RATES.innova).toBe(20);
    expect(ROUND_TRIP_PER_KM_RATES['executive-suv']).toBe(24);

    // 2. Per Km Rates in pricing/routes.ts
    expect(SUPPORTED_VEHICLE_CATEGORIES.hatchback.perKmRate).toBe(12);
    expect(SUPPORTED_VEHICLE_CATEGORIES.sedan.perKmRate).toBe(14);
    expect(SUPPORTED_VEHICLE_CATEGORIES['suv-muv'].perKmRate).toBe(16);
    expect(SUPPORTED_VEHICLE_CATEGORIES.innova.perKmRate).toBe(20);
    expect(SUPPORTED_VEHICLE_CATEGORIES['executive-suv'].perKmRate).toBe(24);

    // 3. Corridor details & Route Toll Calculation with genuine plaza count
    const { calculateRouteTolls } = require('../lib/tolls');
    const tollResult = calculateRouteTolls('Delhi', 'Dehradun', 'sedan', false, 245);
    expect(tollResult.tollPlazas.length).toBeGreaterThan(0);
    expect(tollResult.tollPlazas.every((tp: any) => tp.name && tp.appliedRate > 0)).toBe(true);
    expect(tollResult.totalToll).toBeGreaterThan(0);

    const corridor = getRouteCorridorDetails('Delhi', 'Dehradun', 245);
    expect(corridor).toBeDefined();

    // Alternative routes dynamically use calculateRouteTolls
    expect(corridor.alternativeRoutes).toBeDefined();
    expect(corridor.alternativeRoutes!.length).toBeGreaterThan(0);
    expect(corridor.alternativeRoutes![0].tollPlazasCount).toBeGreaterThan(0);
    expect(corridor.alternativeRoutes![0].tollAmount).toBeGreaterThan(0);
  });

  test('Test 17: Delhi NCR Localities Distance, Point-to-Point Fare & SEO Optimization Audit', () => {
    const { resolveAccurateRoute } = require('../lib/distance-resolver');
    const { resolveOneWayFare } = require('../lib/pricing');
    const { getLocationState } = require('../lib/location-authority');
    const fs = require('fs');

    // 1. Azadpur Mandi: Real Delhi distance (30-45 km, ~40-60 min), NOT Himachal 513 km!
    const azadpurMandi = resolveAccurateRoute('Ghaziabad', 'Azadpur Mandi');
    expect(azadpurMandi.distanceKm).toBeGreaterThanOrEqual(28);
    expect(azadpurMandi.distanceKm).toBeLessThanOrEqual(45);
    expect(azadpurMandi.durationMinutes).toBeLessThanOrEqual(75);

    // 2. Ashram Chowk: Real South Delhi distance (20-35 km), NOT 193 km!
    const ashramChowk = resolveAccurateRoute('Ghaziabad', 'Ashram Chowk');
    expect(ashramChowk.distanceKm).toBeGreaterThanOrEqual(20);
    expect(ashramChowk.distanceKm).toBeLessThanOrEqual(35);
    expect(ashramChowk.durationMinutes).toBeLessThanOrEqual(60);

    // 3. Ali Village, Azadpur, Arjan Garh, Asiad Village, Badli
    const aliVillage = resolveAccurateRoute('Ghaziabad', 'Ali Village');
    expect(aliVillage.distanceKm).toBeGreaterThanOrEqual(20);
    expect(aliVillage.distanceKm).toBeLessThanOrEqual(38);

    const azadpur = resolveAccurateRoute('Ghaziabad', 'Azadpur');
    expect(azadpur.distanceKm).toBeGreaterThanOrEqual(28);
    expect(azadpur.distanceKm).toBeLessThanOrEqual(45);

    const arjanGarh = resolveAccurateRoute('Ghaziabad', 'Arjan Garh');
    expect(arjanGarh.distanceKm).toBeGreaterThanOrEqual(35);
    expect(arjanGarh.distanceKm).toBeLessThanOrEqual(55);

    const asiadVillage = resolveAccurateRoute('Ghaziabad', 'Asiad Village');
    expect(asiadVillage.distanceKm).toBeGreaterThanOrEqual(24);
    expect(asiadVillage.distanceKm).toBeLessThanOrEqual(42);

    const badli = resolveAccurateRoute('Ghaziabad', 'Badli');
    expect(badli.distanceKm).toBeGreaterThanOrEqual(30);
    expect(badli.distanceKm).toBeLessThanOrEqual(48);

    // 4. Point-to-Point NCR Fare: No artificial ₹1800 outstation minimum for short city drops
    const anandViharFare = resolveOneWayFare('Ghaziabad', 'Anand Vihar');
    expect(anandViharFare).not.toBeNull();
    expect(anandViharFare!.sedanFare).toBe(699); // Point to point local NCR drop, NOT ₹1800!

    const akshardhamFare = resolveOneWayFare('Ghaziabad', 'Akshardham');
    expect(akshardhamFare).not.toBeNull();
    expect(akshardhamFare!.sedanFare).toBe(699); // Point to point local NCR drop, NOT ₹1800!

    // Outstation retains standard floor
    const haridwarFare = resolveOneWayFare('Ghaziabad', 'Haridwar');
    expect(haridwarFare!.sedanFare).toBeGreaterThanOrEqual(1800);

    // 5. Keyword stuffing removed in DirectBookingComparison
    const comparisonContent = fs.readFileSync('frontend/components/public/DirectBookingComparison.tsx', 'utf8');
    expect(comparisonContent).not.toContain('Delhi taxi, Noida taxi, Ghaziabad taxi');

    // 6. Permanent protected designer credit
    const footerContent = fs.readFileSync('frontend/components/public/Footer.tsx', 'utf8');
    expect(footerContent).toContain('footer-designer-credit');
    expect(footerContent).toContain('Designed by');
    expect(footerContent).toContain('Mantsha Khan');
  });

  test('Test 18: Eliminate Phantom Tolls, Calibrate Goa Corridor (Anjuna-Palolem) & Geometric Corridor Matching', () => {
    const { resolveAccurateRoute } = require('../lib/distance-resolver');
    const { calculateRouteTolls } = require('../lib/tolls');
    const { getLocationState, formatLocationWithState } = require('../lib/location-authority');
    const fs = require('fs');

    // 1. Goa Corridor: Anjuna to Palolem calibration
    expect(getLocationState('Anjuna')).toBe('Goa');
    expect(getLocationState('Palolem')).toBe('Goa');
    expect(formatLocationWithState('Anjuna')).toBe('Anjuna, Goa');
    expect(formatLocationWithState('Palolem')).toBe('Palolem, Goa');

    const anjunaPalolem = resolveAccurateRoute('Anjuna', 'Palolem');
    expect(anjunaPalolem.distanceKm).toBeGreaterThanOrEqual(75);
    expect(anjunaPalolem.distanceKm).toBeLessThanOrEqual(95);
    expect(anjunaPalolem.durationMinutes).toBeGreaterThanOrEqual(90);
    expect(anjunaPalolem.durationMinutes).toBeLessThanOrEqual(135);

    // 2. Anjuna to Palolem Tolls: ZERO Highway Tolls, ZERO State Taxes (Intra-Goa)
    const goaTollInfo = calculateRouteTolls('Anjuna', 'Palolem', 'sedan', false, anjunaPalolem.distanceKm);
    expect(goaTollInfo.totalToll).toBe(0);
    expect(goaTollInfo.tollPlazas.length).toBe(0);
    expect(goaTollInfo.totalStateTax).toBe(0);
    expect(goaTollInfo.stateTaxes.length).toBe(0);
    expect(goaTollInfo.grandTotal).toBe(0);

    // 3. ZERO Chhajrasi Contamination on Unrelated Corridors
    // Lucknow to Varanasi: Must NEVER include Chhajrasi (NH-9)
    const lkoVnsToll = calculateRouteTolls('Lucknow', 'Varanasi', 'sedan', false, 310);
    expect(lkoVnsToll.tollPlazas.some((p: any) => p.id === 'chhajrasi-nh9')).toBe(false);
    expect(lkoVnsToll.totalStateTax).toBe(0); // Intra-state UP

    // 4. Legitimate NH-9 Corridors DO contain Chhajrasi Toll Plaza
    const gzbMbdToll = calculateRouteTolls('Ghaziabad', 'Moradabad', 'sedan', false, 140);
    expect(gzbMbdToll.tollPlazas.some((p: any) => p.id === 'chhajrasi-nh9')).toBe(true);
    expect(gzbMbdToll.tollPlazas.some((p: any) => p.id === 'brijghat-nh9')).toBe(true);
    expect(gzbMbdToll.tollPlazas.some((p: any) => p.id === 'joya-nh9')).toBe(true);
    expect(gzbMbdToll.totalStateTax).toBe(0); // Intra-state UP

    // 5. Permanent protected footer designer credit
    const footerContent = fs.readFileSync('frontend/components/public/Footer.tsx', 'utf8');
    expect(footerContent).toContain('footer-designer-credit');
    expect(footerContent).toContain('Designed by');
    expect(footerContent).toContain('Mantsha Khan');
  });

  test('Test 19: All 35 Indian States & UTs Integration, Scrollable State Navigation, 20,000+ LGD Verified Locations & Tax Coverage', () => {
    const allStatesData = require('../lib/data/all-states-destinations.json');
    const { STATE_TAX_RATES } = require('../lib/data/tolls-data');
    const { getLocationState, formatLocationWithState } = require('../lib/location-authority');
    const fs = require('fs');

    // 1. All 35 States and UTs imported
    const states = Object.keys(allStatesData);
    expect(states.length).toBe(35);

    // 2. Total verified locations > 20,000 from Government Panchayati Raj LGD database
    let totalCount = 0;
    for (const [st, locs] of Object.entries(allStatesData as Record<string, string[]>)) {
      expect(locs.length).toBeGreaterThanOrEqual(30);
      totalCount += locs.length;
    }
    expect(totalCount).toBeGreaterThanOrEqual(20000);

    // 3. Location State Resolution across diverse Indian States & UTs
    expect(getLocationState('Visakhapatnam')).toBe('Andhra Pradesh');
    expect(formatLocationWithState('Visakhapatnam')).toBe('Visakhapatnam, Andhra Pradesh');

    expect(getLocationState('Guwahati')).toBe('Assam');
    expect(formatLocationWithState('Guwahati')).toBe('Guwahati, Assam');

    expect(getLocationState('Ranchi')).toBe('Jharkhand');
    expect(formatLocationWithState('Ranchi')).toBe('Ranchi, Jharkhand');

    expect(getLocationState('Bengaluru')).toBe('Karnataka');
    expect(formatLocationWithState('Bengaluru')).toBe('Bengaluru, Karnataka');

    expect(getLocationState('Kochi')).toBe('Kerala');
    expect(formatLocationWithState('Kochi')).toBe('Kochi, Kerala');

    expect(getLocationState('Bhubaneswar')).toBe('Odisha');
    expect(formatLocationWithState('Bhubaneswar')).toBe('Bhubaneswar, Odisha');

    expect(getLocationState('Chennai')).toBe('Tamil Nadu');
    expect(formatLocationWithState('Chennai')).toBe('Chennai, Tamil Nadu');

    expect(getLocationState('Hyderabad')).toBe('Telangana');
    expect(formatLocationWithState('Hyderabad')).toBe('Hyderabad, Telangana');

    expect(getLocationState('Leh')).toBe('Ladakh');
    expect(formatLocationWithState('Leh')).toBe('Leh, Ladakh');

    expect(getLocationState('Gangtok')).toBe('Sikkim');
    expect(formatLocationWithState('Gangtok')).toBe('Gangtok, Sikkim');

    expect(getLocationState('Raipur')).toBe('Chhattisgarh');
    expect(formatLocationWithState('Raipur')).toBe('Raipur, Chhattisgarh');

    expect(getLocationState('Palolem')).toBe('Goa');
    expect(formatLocationWithState('Palolem')).toBe('Palolem, Goa');

    // 4. Commercial State Tax defined across all 35 States & UTs
    for (const st of states) {
      expect(STATE_TAX_RATES[st], `State tax rate missing for ${st}`).toBeDefined();
      expect(STATE_TAX_RATES[st].sedanRate).toBeGreaterThan(0);
      expect(STATE_TAX_RATES[st].suvRate).toBeGreaterThan(0);
    }

    // 5. Scrollable State Tabs with Left and Right Controls in RoutesTabWidget
    const widgetContent = fs.readFileSync('frontend/components/public/RoutesTabWidget.tsx', 'utf8');
    expect(widgetContent).toContain('scrollStateTabs');
    expect(widgetContent).toContain('Scroll States Left');
    expect(widgetContent).toContain('Scroll States Right');
    expect(widgetContent).toContain('tabsContainerRef');

    // 6. Permanent protected footer designer credit
    const footerContent = fs.readFileSync('frontend/components/public/Footer.tsx', 'utf8');
    expect(footerContent).toContain('footer-designer-credit');
    expect(footerContent).toContain('Designed by');
    expect(footerContent).toContain('Mantsha Khan');
  });

  test('Test 20: Nationwide Highway Distances, Duration, Master Fare Rates & Expressway Toll Calibration', () => {
    const { resolveOneWayFare } = require('../lib/pricing');
    const { calculateRouteTolls } = require('../lib/tolls');
    const { resolveAccurateRoute } = require('../lib/distance-resolver');
    const { STATE_DEFAULT_ORIGINS } = require('../components/public/RoutesTabWidget');
    const masterRoutes = require('../lib/data/processed-master-routes.json');
    const fs = require('fs');

    // 1. All 35 States have primary departure hubs in STATE_DEFAULT_ORIGINS
    expect(Object.keys(STATE_DEFAULT_ORIGINS).length).toBe(35);
    expect(STATE_DEFAULT_ORIGINS['Karnataka']).toBe('Bengaluru');
    expect(STATE_DEFAULT_ORIGINS['Maharashtra']).toBe('Mumbai');
    expect(STATE_DEFAULT_ORIGINS['Goa']).toBe('Panaji');
    expect(STATE_DEFAULT_ORIGINS['Tamil Nadu']).toBe('Chennai');
    expect(STATE_DEFAULT_ORIGINS['Telangana']).toBe('Hyderabad');
    expect(STATE_DEFAULT_ORIGINS['West Bengal']).toBe('Kolkata');
    expect(STATE_DEFAULT_ORIGINS['Assam']).toBe('Guwahati');
    expect(STATE_DEFAULT_ORIGINS['Bihar']).toBe('Patna');
    expect(STATE_DEFAULT_ORIGINS['Gujarat']).toBe('Ahmedabad');
    expect(STATE_DEFAULT_ORIGINS['Rajasthan']).toBe('Jaipur');

    // 2. Accurate real-world highway distances & driving durations across India
    const blrMys = resolveAccurateRoute('Bengaluru', 'Mysuru');
    expect(blrMys.distanceKm).toBeGreaterThanOrEqual(140);
    expect(blrMys.distanceKm).toBeLessThanOrEqual(155);
    expect(blrMys.durationText).toContain('2 hrs');

    const chnCbe = resolveAccurateRoute('Chennai', 'Coimbatore');
    expect(chnCbe.distanceKm).toBeGreaterThanOrEqual(500);
    expect(chnCbe.distanceKm).toBeLessThanOrEqual(530);

    const hydWgl = resolveAccurateRoute('Hyderabad', 'Warangal');
    expect(hydWgl.distanceKm).toBeGreaterThanOrEqual(140);
    expect(hydWgl.distanceKm).toBeLessThanOrEqual(160);

    const ghySil = resolveAccurateRoute('Guwahati', 'Silchar');
    expect(ghySil.distanceKm).toBeGreaterThanOrEqual(295);
    expect(ghySil.distanceKm).toBeLessThanOrEqual(325);

    const delPat = resolveAccurateRoute('Delhi', 'Patna');
    expect(delPat.distanceKm).toBeGreaterThanOrEqual(1020);
    expect(delPat.distanceKm).toBeLessThanOrEqual(1120);

    const mumPun = resolveAccurateRoute('Mumbai', 'Pune');
    expect(mumPun.distanceKm).toBeGreaterThanOrEqual(145);
    expect(mumPun.distanceKm).toBeLessThanOrEqual(160);

    const panPal = resolveAccurateRoute('Panaji', 'Palolem');
    expect(panPal.distanceKm).toBeGreaterThanOrEqual(65);
    expect(panPal.distanceKm).toBeLessThanOrEqual(80);

    // 3. Toll Plazas & State Tax Accuracy
    // Bengaluru-Mysuru Expressway Tolls
    const bmeTolls = calculateRouteTolls('Bengaluru', 'Mysuru', 'sedan', false, blrMys.distanceKm);
    expect(bmeTolls.tollPlazas.length).toBe(2);
    expect(bmeTolls.tollPlazas.some((p: any) => p.name.includes('Sheshagirihalli'))).toBe(true);
    expect(bmeTolls.tollPlazas.some((p: any) => p.name.includes('Gananguru'))).toBe(true);
    expect(bmeTolls.totalToll).toBe(325);
    expect(bmeTolls.totalStateTax).toBe(0); // Intra-state Karnataka

    // Delhi to Patna Expressway & Highway Plazas
    const delPatTolls = calculateRouteTolls('Delhi', 'Patna', 'sedan', false, delPat.distanceKm);
    expect(delPatTolls.tollPlazas.length).toBeGreaterThanOrEqual(5);
    expect(delPatTolls.totalToll).toBeGreaterThanOrEqual(1000);
    expect(delPatTolls.stateTaxes.length).toBeGreaterThanOrEqual(1);

    // Chennai to Coimbatore Tolls
    const cbeTolls = calculateRouteTolls('Chennai', 'Coimbatore', 'sedan', false, chnCbe.distanceKm);
    expect(cbeTolls.tollPlazas.length).toBeGreaterThanOrEqual(3);
    expect(cbeTolls.totalToll).toBeGreaterThanOrEqual(280);

    // Hyderabad to Warangal Toll
    const hydTolls = calculateRouteTolls('Hyderabad', 'Warangal', 'sedan', false, hydWgl.distanceKm);
    expect(hydTolls.tollPlazas.length).toBe(1);
    expect(hydTolls.totalToll).toBe(85);

    // Goa Intra-state Zero Toll & Zero Tax Guarantee
    const goaTolls = calculateRouteTolls('Panaji', 'Palolem', 'sedan', false, panPal.distanceKm);
    expect(goaTolls.tollPlazas.length).toBe(0);
    expect(goaTolls.totalToll).toBe(0);
    expect(goaTolls.totalStateTax).toBe(0);

    // 4. Route Detail Page Cab Options (Exact Master Rates)
    const routePageContent = fs.readFileSync('frontend/app/(public)/routes/[slug]/page.tsx', 'utf8');
    expect(routePageContent).toContain("ratePerKm: 12"); // Hatchback
    expect(routePageContent).toContain("ratePerKm: 14"); // Sedan
    expect(routePageContent).toContain("ratePerKm: 16"); // SUV / Ertiga
    expect(routePageContent).toContain("ratePerKm: 20"); // Toyota Innova
    expect(routePageContent).toContain("ratePerKm: 24"); // Innova Crysta / Hycross
    expect(routePageContent).toContain("ratePerKm: 26"); // Tempo Traveller

    // 5. Zero Flat-3499 Outliers in Master Routes
    const flat3499Outliers = masterRoutes.filter(
      (r: any) => r.sedanFare === 3499 && (r.estimated_distance_km > 300 || r.estimated_distance_km < 120)
    );
    expect(flat3499Outliers.length).toBe(0);

    // Verified Specific Speed/Duration Calibrations
    const manaliRoute = masterRoutes.find((r: any) => r.slug === 'delhi-to-manali-taxi');
    expect(manaliRoute.durationText).toBe('12 hours');
    expect(manaliRoute.estimated_distance_km).toBe(530);

    const ayodhyaRoute = masterRoutes.find((r: any) => r.slug === 'delhi-to-ayodhya-taxi');
    expect(ayodhyaRoute.durationText).toBe('10 hours');
    expect(ayodhyaRoute.estimated_distance_km).toBe(680);

    const varanasiRoute = masterRoutes.find((r: any) => r.slug === 'delhi-to-varanasi-taxi');
    expect(varanasiRoute.durationText).toBe('13 hours');
    expect(varanasiRoute.estimated_distance_km).toBe(820);

    // 6. Permanent protected footer designer credit
    const footerContent = fs.readFileSync('frontend/components/public/Footer.tsx', 'utf8');
    expect(footerContent).toContain('footer-designer-credit');
    expect(footerContent).toContain('Designed by');
    expect(footerContent).toContain('Mantsha Khan');
  });
});

import { calculateRoundTripFare } from '@/lib/pricing';

export interface TourPackageItineraryDay {
  day: number;
  title: string;
  description: string;
  highlights: string[];
}

export interface TourPackageFAQ {
  question: string;
  answer: string;
}

export interface TourPackageLink {
  label: string;
  href: string;
}

export interface TourPackageVehicleOption {
  category: 'sedan' | 'suv_mpv' | 'innova' | 'tempo12';
  label: string;
  seats: string;
  luggage: string;
  startingFareInr: number;
  gstInr: number;
  advance30Inr: number;
  balance70Inr: number;
  perKmRateInr: number;
  billableKm: number;
}

export interface TourPackageRecord {
  slug: string;
  title: string;
  shortTitle: string;
  metaTitle: string;
  metaDescription: string;
  category: 'Uttarakhand' | 'Heritage & Spiritual' | 'Himachal Pradesh' | 'Wildlife';
  durationLabel: string;
  days: number;
  nights: number;
  approxTotalKm: number;
  routeVerificationStatus: 'VERIFIED' | 'WHATSAPP_QUOTE_REQUIRED';
  routeVerificationNote: string;
  originHubs: string[];
  destinationsCovered: string[];
  bestFor: string[];
  seasonalTag: string;
  image: string;
  imageAlt: string;
  excerpt: string;
  overview: string;
  highlights: string[];
  itinerary: TourPackageItineraryDay[];
  inclusions: string[];
  exclusions: string[];
  winterTravelTips: string[];
  faqs: TourPackageFAQ[];
  relatedRoutes: TourPackageLink[];
  relatedBlogs: TourPackageLink[];
  pricingOrigin: string;
  pricingDestination: string;
}

const REFERENCE_DEC_DATE = '2026-12-16';

function computeVehicleEstimate(
  pkg: Pick<TourPackageRecord, 'days' | 'nights' | 'approxTotalKm' | 'pricingOrigin' | 'pricingDestination'>,
  category: TourPackageVehicleOption['category'],
  label: string,
  seats: string,
  luggage: string
): TourPackageVehicleOption {
  const quote = calculateRoundTripFare({
    pickupLocation: pkg.pricingOrigin,
    destinationLocation: pkg.pricingDestination,
    actualTotalDistanceKm: pkg.approxTotalKm,
    numberOfDays: pkg.days,
    numberOfNights: pkg.nights,
    vehicleCategory: category,
    pickupDate: REFERENCE_DEC_DATE,
  });

  return {
    category,
    label,
    seats,
    luggage,
    startingFareInr: quote.totalFare,
    gstInr: quote.estimatedGst,
    advance30Inr: quote.tokenAmount,
    balance70Inr: quote.balanceAmount,
    perKmRateInr: quote.vehicleRate,
    billableKm: quote.billableKm,
  };
}

export function getTourPackageVehicleOptions(pkg: TourPackageRecord): TourPackageVehicleOption[] {
  return [
    computeVehicleEstimate(pkg, 'sedan', 'AC Sedan (Dzire / Etios)', '4 Passengers', '2 Large + 2 Cabin Bags'),
    computeVehicleEstimate(pkg, 'suv_mpv', 'AC SUV / MPV (Ertiga / Rumion)', '6 Passengers', '4 Large Bags'),
    computeVehicleEstimate(pkg, 'innova', 'Innova Crysta (Executive SUV)', '6–7 Passengers', '5 Large Bags'),
    computeVehicleEstimate(pkg, 'tempo12', '12-Seater Tempo Traveller', '12 Passengers', '10+ Bags / Roof Carrier'),
  ];
}

export const TOUR_PACKAGES_DATA: TourPackageRecord[] = [
  {
    slug: 'delhi-ncr-haridwar-rishikesh-2n3d',
    title: 'Delhi NCR to Haridwar & Rishikesh Private Cab Package (2N/3D)',
    shortTitle: 'Haridwar & Rishikesh Spiritual Weekend',
    metaTitle: 'Delhi NCR to Haridwar & Rishikesh Cab Package (2N/3D) | Urgent Taxis',
    metaDescription:
      'Book a private AC cab or Tempo Traveller from Delhi NCR or Ghaziabad to Haridwar & Rishikesh for 2 Nights / 3 Days. Transparent 250 km/day pricing for December 2026 trips.',
    category: 'Uttarakhand',
    durationLabel: '2 Nights / 3 Days',
    days: 3,
    nights: 2,
    approxTotalKm: 520,
    routeVerificationStatus: 'VERIFIED',
    routeVerificationNote:
      'Core city-centre legs (Delhi–Haridwar, Haridwar–Rishikesh, Rishikesh–Delhi) are verified in our route ledger. Actual doorstep pickup-to-drop distance may vary by NCR pickup locality.',
    originHubs: ['Delhi', 'Ghaziabad', 'Noida', 'Gurugram', 'Delhi Airport'],
    destinationsCovered: ['Haridwar', 'Har Ki Pauri', 'Rishikesh', 'Triveni Ghat', 'Tapovan', 'Neelkanth'],
    bestFor: ['Families', 'Senior Citizens', 'Couples', 'Weekend Spiritual Groups'],
    seasonalTag: 'December 2026 & Christmas–New Year Retreat',
    image: '/destinations/haridwar.webp',
    imageAlt: 'Haridwar Ganga Aarti and Rishikesh riverfront cab tour from Delhi NCR',
    excerpt:
      'Private AC cab circuit (transport only) from Delhi NCR & Ghaziabad covering Har Ki Pauri, Rishikesh ghats, and Tapovan at transparent 250 km/day rates.',
    overview:
      'Urgent Taxis provides a dedicated chauffeur-driven Sedan, Ertiga, Innova Crysta, or 12-Seater Tempo Traveller directly from your Delhi NCR home or Airport for a 2N/3D Haridwar and Rishikesh trip. Hotels, meals, and local activity tickets are arranged independently by travellers.',
    highlights: [
      'Doorstep pickup across Delhi, Ghaziabad, Noida, Gurugram & IGI Airport',
      'Flexible local cab transfers around Har Ki Pauri, Ram Jhula, Parmarth Niketan & Tapovan',
      'Chauffeurs familiar with NH-334 winter fog driving protocols',
      'Transparent 250 km/day round-trip billing (30% advance, 70% balance, 5% GST)',
    ],
    itinerary: [
      {
        day: 1,
        title: 'Delhi NCR / Ghaziabad to Haridwar – Evening Ganga Aarti',
        description:
          'Morning pickup from your Delhi NCR address via the Delhi–Meerut Expressway & NH-334. Drop at your Haridwar hotel, followed by local cab transfer to Mansa Devi or Chandi Devi ropeway base and Har Ki Pauri (aarti timing subject to local schedule).',
        highlights: ['Delhi–Meerut Expressway', 'Har Ki Pauri', 'Mansa Devi Transfer'],
      },
      {
        day: 2,
        title: 'Haridwar to Rishikesh – Ghats, Ashrams & Tapovan',
        description:
          'Short morning drive to Rishikesh (~24 km city-centre reference). Local transfers to Ram Jhula, Parmarth Niketan, Geeta Bhawan, Tapovan, or Triveni Ghat (river rafting/activities booked directly by travellers).',
        highlights: ['Ram Jhula & Parmarth Niketan', 'Tapovan Transfer', 'Triveni Ghat'],
      },
      {
        day: 3,
        title: 'Rishikesh Morning Visit & Return to Delhi NCR',
        description:
          'Optional morning visit to Vashistha Cave or Neelkanth Mahadev Temple (road and traffic conditions permitting), followed by your return drive to Ghaziabad, Noida, or Delhi.',
        highlights: ['Vashistha Cave / Neelkanth', 'Flexible Highway Halt', 'Evening NCR Drop'],
      },
    ],
    inclusions: [
      'Dedicated private AC cab (Sedan / SUV / Innova Crysta / Tempo Traveller)',
      'Experienced highway chauffeur with daily driver allowance',
      'Minimum 250 km/day round-trip allowance (750 km minimum across 3 days)',
      'Doorstep pickup & drop in Delhi, Ghaziabad, Noida, Gurugram or Faridabad',
    ],
    exclusions: [
      'Hotel accommodation, meals, ropeway tickets, VIP darshan & rafting charges',
      'Highway tolls, Uttarakhand state green/entry tax & parking fees at actuals',
      'Statutory 5% GST and applicable weekend/festival surge on selected travel dates',
    ],
    winterTravelTips: [
      'Start between 5:30 AM and 6:30 AM from Delhi/Ghaziabad in December to allow extra time for possible expressway fog.',
      'Carry warm woollens for riverside evenings at Har Ki Pauri and Triveni Ghat.',
    ],
    faqs: [
      {
        question: 'Does this Haridwar–Rishikesh package include hotel stay or rafting tickets?',
        answer:
          'No. Urgent Taxis provides the dedicated private cab and chauffeur only (transport only) so families can book their preferred hotel or ashram independently.',
      },
      {
        question: 'How is the 3-day cab fare calculated?',
        answer:
          'Round-trip packages follow our 250 km/day rule (minimum 750 km for 3 days) multiplied by your vehicle per-km rate plus daily driver allowance, 5% GST, and date-based surge. Tolls and state taxes are paid at actuals.',
      },
      {
        question: 'Can we add Neelkanth Mahadev Temple on Day 2 or Day 3?',
        answer:
          'Yes, Neelkanth Mahadev can be covered within your round-trip km allowance (road conditions permitting), with local parking paid at actuals.',
      },
    ],
    relatedRoutes: [
      { label: 'Delhi to Haridwar Taxi', href: '/routes/delhi-to-haridwar-taxi' },
      { label: 'Ghaziabad to Haridwar Taxi', href: '/routes/ghaziabad-to-haridwar-taxi' },
      { label: 'Delhi to Rishikesh Taxi', href: '/routes/delhi-to-rishikesh-taxi' },
    ],
    relatedBlogs: [
      {
        label: 'Ghaziabad & Delhi to Haridwar–Rishikesh Taxi Guide',
        href: '/blog/ghaziabad-to-haridwar-rishikesh-taxi-guide',
      },
    ],
    pricingOrigin: 'Delhi',
    pricingDestination: 'Rishikesh',
  },
  {
    slug: 'delhi-ncr-dehradun-mussoorie-2n3d',
    title: 'Delhi NCR to Dehradun & Mussoorie Winter Cab Package (2N/3D)',
    shortTitle: 'Dehradun & Mussoorie Hill Escape',
    metaTitle: 'Delhi NCR to Dehradun & Mussoorie Cab Package (2N/3D) | Urgent Taxis',
    metaDescription:
      'Enquire for a private AC cab or Innova Crysta from Delhi NCR/Ghaziabad to Dehradun & Mussoorie for 2N/3D. Transparent 250 km/day cab-only pricing for December 2026.',
    category: 'Uttarakhand',
    durationLabel: '2 Nights / 3 Days',
    days: 3,
    nights: 2,
    approxTotalKm: 560,
    routeVerificationStatus: 'WHATSAPP_QUOTE_REQUIRED',
    routeVerificationNote:
      'Delhi–Dehradun and Delhi–Mussoorie highway/hill legs are flagged for distance verification in our route ledger. Exact route distance and final fare are confirmed via WhatsApp before booking.',
    originHubs: ['Delhi', 'Ghaziabad', 'Noida', 'Gurugram', 'Delhi Airport'],
    destinationsCovered: ['Dehradun', 'Robber’s Cave', 'Mussoorie Mall Road', 'Kempty Falls', 'Company Garden', 'Lal Tibba'],
    bestFor: ['Couples', 'Families', 'Christmas & New Year Travellers'],
    seasonalTag: 'Christmas–New Year 2026–27 Hill Escape',
    image: '/destinations/mussoorie.webp',
    imageAlt: 'Mussoorie hill station road trip cab from Delhi NCR and Dehradun',
    excerpt:
      '3-day private hill-ready cab circuit (transport only) from Delhi NCR to Dehradun and Mussoorie covering Robber’s Cave, Mall Road, Kempty Falls, and optional Dhanaulti.',
    overview:
      'Our dedicated Mussoorie private cab package takes you directly from Delhi NCR or Ghaziabad up the Dehradun–Mussoorie ghat road with one vehicle and chauffeur throughout. Hotels, meals, and local sightseeing entry tickets are excluded.',
    highlights: [
      'Direct home-to-hotel cab transfer from Delhi NCR to Mussoorie via Dehradun',
      'Chauffeurs experienced with Mussoorie hairpins and winter hill driving',
      'Local cab sightseeing to Kempty Falls, Company Garden & Lal Tibba (traffic rules permitting)',
      'Optional Day 2 extension toward Dhanaulti (confirmed on WhatsApp)',
    ],
    itinerary: [
      {
        day: 1,
        title: 'Delhi NCR to Dehradun & Mussoorie Mall Road',
        description:
          'Morning departure via the Delhi–Dehradun corridor. Optional stop at Robber’s Cave or Sahastradhara in Dehradun before climbing to Mussoorie.',
        highlights: ['Delhi–Dehradun Corridor', 'Dehradun Stop', 'Mussoorie Arrival'],
      },
      {
        day: 2,
        title: 'Mussoorie Local Sightseeing & Optional Dhanaulti',
        description:
          'Cab transfers for Kempty Falls, Company Garden, and Landour / Lal Tibba (subject to local Mussoorie traffic/entry restrictions during peak holiday week).',
        highlights: ['Kempty Falls', 'Company Garden', 'Landour & Lal Tibba'],
      },
      {
        day: 3,
        title: 'Mussoorie Morning & Return to Delhi NCR',
        description:
          'Optional Forest Research Institute (FRI) stop in Dehradun (entry timings permitting), followed by return drive to Delhi NCR.',
        highlights: ['Doon Valley Descent', 'Dehradun FRI Option', 'Return to Delhi NCR'],
      },
    ],
    inclusions: [
      'Private AC cab (AC switched off on steep uphill climbs as per standard hill practice)',
      'Chauffeur with Uttarakhand hill-driving experience & daily allowance',
      'Minimum 250 km/day round-trip allowance (750 km minimum across 3 days)',
      'Pickup and drop across Delhi, Ghaziabad, Noida, Gurugram & Faridabad',
    ],
    exclusions: [
      'Hotel stay, meals, cable-car tickets, and sightseeing entry passes',
      'Highway tolls, Uttarakhand green tax, Mussoorie barrier/parking charges at actuals',
      'Statutory 5% GST and applicable weekend/Christmas–New Year surge',
    ],
    winterTravelTips: [
      'During 24–31 December, Mussoorie often enforces one-way traffic near Picture Palace and Library Chowk; start sightseeing by 8:30 AM.',
      'Winter weather and mountain visibility vary by day and cannot be guaranteed.',
    ],
    faqs: [
      {
        question: 'Why does this package recommend WhatsApp confirmation?',
        answer:
          'Because Delhi–Dehradun and Delhi–Mussoorie route distances are marked for ledger verification and hill sightseeing detours (such as Dhanaulti) vary by hotel location, our team confirms your exact route distance and fare on WhatsApp.',
      },
      {
        question: 'Is AC available during the Mussoorie climb?',
        answer:
          'Cabin AC runs on the plains and highways; on steep mountain ascents drivers turn off AC briefly to maintain engine torque and safety.',
      },
    ],
    relatedRoutes: [
      { label: 'Delhi to Mussoorie Taxi', href: '/routes/delhi-to-mussoorie-taxi' },
      { label: 'Ghaziabad to Mussoorie Taxi', href: '/routes/ghaziabad-to-mussoorie-taxi' },
      { label: 'Delhi to Dehradun Taxi', href: '/routes/delhi-to-dehradun-taxi' },
    ],
    relatedBlogs: [
      {
        label: 'Delhi to Dehradun & Mussoorie Taxi Guide (2026)',
        href: '/blog/delhi-to-dehradun-mussoorie-taxi-guide',
      },
    ],
    pricingOrigin: 'Delhi',
    pricingDestination: 'Mussoorie',
  },
  {
    slug: 'nainital-kainchi-dham-bhimtal-sattal-3n4d',
    title: 'Delhi NCR to Nainital, Kainchi Dham & Lake Tour Cab Package (3N/4D)',
    shortTitle: 'Nainital, Kainchi Dham & Bhimtal Lakes',
    metaTitle: 'Delhi to Nainital, Kainchi Dham & Bhimtal Cab Package (3N/4D) | Urgent Taxis',
    metaDescription:
      'Enquire for a private AC cab from Delhi NCR/Ghaziabad to Nainital, Kainchi Dham, Bhimtal & Sattal for 3N/4D. Transparent 250 km/day cab-only billing for December 2026.',
    category: 'Uttarakhand',
    durationLabel: '3 Nights / 4 Days',
    days: 4,
    nights: 3,
    approxTotalKm: 720,
    routeVerificationStatus: 'WHATSAPP_QUOTE_REQUIRED',
    routeVerificationNote:
      'While Delhi–Kainchi Dham is verified in our ledger, Delhi–Nainital and Nainital–Delhi legs are marked for distance verification. Exact route distance and fare are confirmed via WhatsApp.',
    originHubs: ['Delhi', 'Ghaziabad', 'Noida', 'Gurugram', 'Hapur'],
    destinationsCovered: ['Nainital', 'Naini Lake', 'Kainchi Dham', 'Bhimtal', 'Sattal', 'Naukuchiatal'],
    bestFor: ['Families', 'Devotees of Neem Karoli Baba', 'Winter Holiday Groups'],
    seasonalTag: 'Popular Kumaon Winter Circuit',
    image: '/destinations/nainital.webp',
    imageAlt: 'Nainital lake and Kainchi Dham private cab tour from Delhi NCR',
    excerpt:
      '4-day Kumaon lakes & temple private cab tour (transport only) from Delhi NCR/Ghaziabad covering Nainital, Neem Karoli Baba Ashram (Kainchi Dham), Bhimtal, Sattal, and Naukuchiatal.',
    overview:
      'Combining Nainital with an early-morning visit to Kainchi Dham and the Bhimtal–Sattal–Naukuchiatal lake loop gives families a comfortable 3N/4D private cab trip without changing vehicles at Haldwani or Kathgodam. Hotels, boating, and ropeway tickets are excluded.',
    highlights: [
      'Early-morning Kainchi Dham cab timing to help reduce peak queue delays',
      'Covers Naini Lake zone, Bhimtal, Sattal & Naukuchiatal within 4 days',
      'Direct NH-9 drive via Hapur, Moradabad & Haldwani/Kathgodam',
      '250 km/day round-trip formula (1,000 km minimum across 4 days)',
    ],
    itinerary: [
      {
        day: 1,
        title: 'Delhi NCR / Ghaziabad to Nainital – Evening Mall Road',
        description:
          'Morning pickup from Delhi NCR via NH-9 (Hapur–Moradabad–Haldwani). Drop at your Nainital hotel (local Mall Road entry rules apply during peak hours).',
        highlights: ['NH-9 Highway Drive', 'Nainital Hotel Drop'],
      },
      {
        day: 2,
        title: 'Kainchi Dham & Nainital Viewpoints',
        description:
          'Early-morning visit to Neem Karoli Baba Ashram (Kainchi Dham), followed by local viewpoint transfers as permitted by local Nainital traffic regulations.',
        highlights: ['Kainchi Dham Ashram', 'Nainital Local Sightseeing'],
      },
      {
        day: 3,
        title: 'Bhimtal, Sattal & Naukuchiatal Lake Loop',
        description:
          'Day excursion across Bhimtal, Sattal, and Naukuchiatal before returning to your Nainital or Bhimtal hotel.',
        highlights: ['Bhimtal Lake', 'Sattal', 'Naukuchiatal'],
      },
      {
        day: 4,
        title: 'Morning Leisure & Return Drive to Delhi NCR',
        description:
          'Post-breakfast departure down via Kathgodam & Haldwani, reaching Delhi NCR / Ghaziabad by evening.',
        highlights: ['Kathgodam Descent', 'Delhi NCR Drop'],
      },
    ],
    inclusions: [
      'Dedicated private AC cab with hill-experienced chauffeur & daily allowance',
      'Minimum 250 km/day round-trip allowance (1,000 km minimum across 4 days)',
      'Doorstep pickup & drop in Delhi, Ghaziabad, Noida, Gurugram & Faridabad',
    ],
    exclusions: [
      'Hotel stay, meals, boating, ropeway & viewpoint entry tickets',
      'NH-9 tolls, Uttarakhand entry/green tax & Nainital Lake Bridge / parking fees at actuals',
      'Statutory 5% GST and applicable weekend/festival surge',
    ],
    winterTravelTips: [
      'During Christmas–New Year week, Nainital may restrict outside vehicles inside Mall Road; book hotels with parking or near Tallital/Bhimtal.',
      'Reach Kainchi Dham before 8:00 AM for smoother parking and darshan.',
    ],
    faqs: [
      {
        question: 'Is 1,000 km enough for Delhi to Nainital, Kainchi Dham, Bhimtal & Sattal?',
        answer:
          'Yes, the city-centre reference loop plus normal lake sightseeing typically totals ~700–780 km, fitting within the 4-day 1,000 km minimum allowance. Exact fare is confirmed on WhatsApp.',
      },
      {
        question: 'Can we book a Tempo Traveller for 10–12 family members?',
        answer:
          'Yes, our 12-Seater Tempo Traveller is available for joint-family Nainital & Kainchi Dham trips.',
      },
    ],
    relatedRoutes: [
      { label: 'Delhi to Nainital Taxi', href: '/routes/delhi-to-nainital-taxi' },
      { label: 'Delhi to Kainchi Dham Taxi', href: '/routes/delhi-to-kainchi-dham-taxi' },
      { label: 'Ghaziabad to Nainital Taxi', href: '/routes/ghaziabad-to-nainital-taxi' },
    ],
    relatedBlogs: [
      { label: 'Delhi to Nainital Road Trip Guide', href: '/blog/delhi-to-nainital-road-trip-guide' },
      { label: 'Delhi to Kainchi Dham Neem Karoli Baba Cab Guide', href: '/blog/delhi-to-kainchi-dham-neem-karoli-baba-cab' },
    ],
    pricingOrigin: 'Delhi',
    pricingDestination: 'Nainital',
  },
  {
    slug: 'delhi-ncr-jim-corbett-ramnagar-2n3d',
    title: 'Delhi NCR to Jim Corbett (Ramnagar) Winter Cab Package (2N/3D)',
    shortTitle: 'Jim Corbett & Ramnagar Weekend',
    metaTitle: 'Delhi NCR to Jim Corbett Cab Package (2N/3D) | Urgent Taxis',
    metaDescription:
      'Enquire for a private AC cab or Innova Crysta from Delhi NCR/Ghaziabad to Jim Corbett (Ramnagar) for 2N/3D. Transparent 250 km/day resort transfers (safari permits excluded).',
    category: 'Wildlife',
    durationLabel: '2 Nights / 3 Days',
    days: 3,
    nights: 2,
    approxTotalKm: 540,
    routeVerificationStatus: 'WHATSAPP_QUOTE_REQUIRED',
    routeVerificationNote:
      'Outbound Delhi–Jim Corbett and Delhi–Ramnagar legs are verified in our ledger, while the reverse Jim Corbett–Delhi leg is unmapped in the master ledger. Exact round-trip quote is confirmed via WhatsApp.',
    originHubs: ['Delhi', 'Ghaziabad', 'Noida', 'Gurugram', 'Hapur'],
    destinationsCovered: ['Ramnagar', 'Jim Corbett Resort Zone', 'Garjiya Devi Temple', 'Corbett Falls'],
    bestFor: ['Families with Kids', 'Wildlife Enthusiasts', 'Weekend Groups'],
    seasonalTag: 'December 2026 Resort Transfer Circuit',
    image: '/destinations/jim-corbett.webp',
    imageAlt: 'Jim Corbett National Park Ramnagar private cab transfer from Delhi NCR',
    excerpt:
      '3-day private cab transfer (transport only) from Delhi NCR & Ghaziabad to Ramnagar/Jim Corbett resorts and Garjiya Devi Temple. Jungle safari permits are booked separately by guests.',
    overview:
      'Our 2N/3D cab package provides reliable door-to-resort transport from Delhi NCR to Dhikuli, Ramnagar, or Marchula resorts plus local transfers to Garjiya Devi Temple and Corbett Falls. Safari permits and wildlife sightings depend on Uttarakhand Forest Department availability and are not guaranteed or included.',
    highlights: [
      'Direct drop at resorts across Dhikuli, Marchula, Ramnagar & Kyari',
      'NH-9 highway corridor via Hapur, Moradabad & Kashipur',
      'Local cab transfers to Garjiya Devi Temple & Corbett Falls',
      'Ample boot space in Ertiga, Innova Crysta & Tempo Traveller for winter luggage',
    ],
    itinerary: [
      {
        day: 1,
        title: 'Delhi NCR / Ghaziabad to Ramnagar / Dhikuli Resort',
        description:
          'Morning pickup from Delhi NCR via NH-9 (Hapur–Moradabad–Kashipur–Ramnagar) and drop at your pre-booked Corbett resort.',
        highlights: ['NH-9 Corridor', 'Resort Drop'],
      },
      {
        day: 2,
        title: 'Resort Day + Garjiya Devi Temple & Dhangarhi Transfer',
        description:
          'Optional transfer to your pre-booked safari gate (Gypsy permits arranged independently via official forest portal/resort), plus local cab visit to Garjiya Devi Temple and Dhangarhi Museum.',
        highlights: ['Safari Gate Transfer', 'Garjiya Devi Temple', 'Dhangarhi Museum'],
      },
      {
        day: 3,
        title: 'Corbett Falls & Return to Delhi NCR',
        description:
          'Morning visit to Corbett Falls (Kaladhungi road) before heading back to Delhi NCR by evening.',
        highlights: ['Corbett Falls', 'Return to Delhi NCR'],
      },
    ],
    inclusions: [
      'Dedicated private AC cab & chauffeur for all 3 days',
      'Minimum 250 km/day round-trip allowance (750 km minimum)',
      'Doorstep pickup & drop across Delhi NCR & Ghaziabad',
    ],
    exclusions: [
      'Resort accommodation, meals, and forest Gypsy/Canter safari permits',
      'NH-9 highway tolls, Uttarakhand entry tax & local parking at actuals',
      'Statutory 5% GST and applicable weekend/December holiday surge',
    ],
    winterTravelTips: [
      'Forest safari permits and sightings are regulated solely by the Uttarakhand Forest Department and are not guaranteed; private cabs drop guests at the safari gate or resort.',
      'Carry thermal layers for early-morning open-Gypsy winter drives if you hold a forest permit.',
    ],
    faqs: [
      {
        question: 'Are jungle safari permits or wildlife sightings included in this package?',
        answer:
          'No. Urgent Taxis provides private road transport only. Safari permits must be booked independently through official forest portals or your resort, and sightings are never guaranteed.',
      },
      {
        question: 'Can our Urgent Taxis cab enter the Jim Corbett core safari zones?',
        answer:
          'No private taxis are allowed inside core forest zones. Our cab drops you at your resort or safari boarding gate.',
      },
    ],
    relatedRoutes: [
      { label: 'Delhi to Jim Corbett Taxi', href: '/routes/delhi-to-jim-corbett-taxi' },
      { label: 'Ghaziabad to Jim Corbett Taxi', href: '/routes/ghaziabad-to-jim-corbett-taxi' },
    ],
    relatedBlogs: [
      { label: 'Delhi to Jim Corbett Safari Taxi Guide', href: '/blog/delhi-to-jim-corbett-safari-taxi-guide' },
    ],
    pricingOrigin: 'Delhi',
    pricingDestination: 'Jim Corbett',
  },
  {
    slug: 'delhi-agra-jaipur-golden-triangle-4n5d',
    title: 'Delhi – Agra – Jaipur Golden Triangle Private Cab Package (4N/5D)',
    shortTitle: 'Golden Triangle: Delhi, Agra & Jaipur',
    metaTitle: 'Delhi Agra Jaipur Golden Triangle Cab Package (4N/5D) | Urgent Taxis',
    metaDescription:
      'Book a 4N/5D private AC cab for the Delhi–Agra–Jaipur Golden Triangle winter circuit. Transparent 250 km/day cab-only pricing covering Taj Mahal, Fatehpur Sikri & Jaipur.',
    category: 'Heritage & Spiritual',
    durationLabel: '4 Nights / 5 Days',
    days: 5,
    nights: 4,
    approxTotalKm: 820,
    routeVerificationStatus: 'VERIFIED',
    routeVerificationNote:
      'All three city-centre legs (Delhi–Agra, Agra–Jaipur, Jaipur–Delhi) are verified in our route ledger (~745 km intercity loop + local sightseeing). Actual doorstep distance varies by pickup/hotel address.',
    originHubs: ['Delhi', 'Delhi Airport', 'Ghaziabad', 'Noida', 'Gurugram'],
    destinationsCovered: ['Agra', 'Taj Mahal', 'Agra Fort', 'Fatehpur Sikri', 'Jaipur', 'Amber Fort', 'Hawa Mahal'],
    bestFor: ['Families', 'NRI & International Visitors', 'Winter Heritage Travellers'],
    seasonalTag: 'Winter Heritage Circuit (Dec 2026)',
    image: '/destinations/agra.webp',
    imageAlt: 'Taj Mahal Agra and Jaipur Golden Triangle private taxi tour',
    excerpt:
      '5-day private chauffeur-driven Golden Triangle cab tour (transport only) from Delhi/IGI Airport covering Agra, Fatehpur Sikri, Jaipur, and Delhi return.',
    overview:
      'Our 4N/5D Golden Triangle private cab package gives families and visiting guests one dedicated vehicle and chauffeur from Delhi Airport or home through Agra, Fatehpur Sikri, Jaipur, and back. Hotels, meals, monument tickets, and guides are excluded.',
    highlights: [
      'Yamuna Expressway (Delhi→Agra) and NE-4 / NH-48 (Jaipur→Delhi) routing',
      'En-route Fatehpur Sikri transfer between Agra and Jaipur',
      'Local Jaipur cab sightseeing across Amber Fort, Hawa Mahal & City Palace',
      '250 km/day round-trip billing (1,250 km minimum across 5 days)',
    ],
    itinerary: [
      {
        day: 1,
        title: 'Delhi NCR to Agra via Yamuna Expressway',
        description:
          'Morning pickup from Delhi/Airport, Yamuna Expressway drive to Agra, Agra Fort transfer, and Mehtab Bagh visit (visibility permitting).',
        highlights: ['Yamuna Expressway', 'Agra Fort', 'Mehtab Bagh'],
      },
      {
        day: 2,
        title: 'Taj Mahal Morning → Fatehpur Sikri → Jaipur',
        description:
          'Early-morning Taj Mahal transfer (note: closed Fridays), followed by drive to Jaipur with a stop at Fatehpur Sikri.',
        highlights: ['Taj Mahal Transfer', 'Fatehpur Sikri', 'Jaipur Arrival'],
      },
      {
        day: 3,
        title: 'Jaipur Pink City & Amber Fort Sightseeing',
        description:
          'Local cab transfers to Amber Fort, Jal Mahal viewpoint, City Palace, Jantar Mantar, and Hawa Mahal.',
        highlights: ['Amber Fort', 'City Palace & Jantar Mantar', 'Hawa Mahal'],
      },
      {
        day: 4,
        title: 'Nahargarh Fort, Albert Hall & Evening Leisure',
        description:
          'Morning transfers to Albert Hall Museum and Nahargarh Fort, leaving the evening free for dining or shopping.',
        highlights: ['Albert Hall Museum', 'Nahargarh Fort', 'Evening Leisure'],
      },
      {
        day: 5,
        title: 'Jaipur to Delhi NCR Return via NE-4 / NH-48',
        description:
          'Post-breakfast drive back to Delhi, Gurugram, Noida, Ghaziabad, or IGI Airport.',
        highlights: ['Delhi–Mumbai Expressway', 'Airport / Home Drop'],
      },
    ],
    inclusions: [
      'Private AC cab & multi-state chauffeur for 5 days',
      'Minimum 250 km/day round-trip allowance (1,250 km minimum across 5 days)',
      'Doorstep or IGI Airport pickup & drop in Delhi NCR',
    ],
    exclusions: [
      'Hotels, meals, monument entry tickets, and local licensed tour guides',
      'Expressway tolls, UP/Rajasthan state border taxes & monument parking at actuals',
      'Statutory 5% GST and applicable weekend/Christmas–New Year surge',
    ],
    winterTravelTips: [
      'Remember Taj Mahal is closed every Friday — plan Day 2 on any day other than Friday.',
      'Morning fog in December can affect early sunrise visibility; allow buffer time on expressways.',
    ],
    faqs: [
      {
        question: 'Can this Golden Triangle trip start and end at Delhi IGI Airport?',
        answer:
          'Yes, our drivers can pick up from IGI Airport Terminal 1, 2, or 3 and drop you back at the airport or any Delhi NCR address on Day 5.',
      },
      {
        question: 'Does the 1,250 km 5-day allowance cover Delhi–Agra–Jaipur–Delhi plus local sightseeing?',
        answer:
          'Yes, the verified city-centre intercity loop is ~745 km and local sightseeing typically keeps total distance within 820–920 km, inside the 1,250 km 5-day minimum.',
      },
    ],
    relatedRoutes: [
      { label: 'Delhi to Agra Taxi', href: '/routes/delhi-to-agra-taxi' },
      { label: 'Delhi to Jaipur Taxi', href: '/routes/delhi-to-jaipur-taxi' },
      { label: 'Ghaziabad to Agra Taxi', href: '/routes/ghaziabad-to-agra-taxi' },
    ],
    relatedBlogs: [
      { label: 'Delhi to Agra Taj Mahal Day Trip Cab Guide', href: '/blog/delhi-to-agra-taj-mahal-day-trip-cab' },
      { label: 'Delhi to Jaipur Highway Taxi Guide', href: '/blog/delhi-to-jaipur-highway-taxi-guide' },
    ],
    pricingOrigin: 'Delhi',
    pricingDestination: 'Jaipur',
  },
  {
    slug: 'delhi-jaipur-ajmer-pushkar-3n4d',
    title: 'Delhi NCR to Jaipur, Ajmer & Pushkar Winter Heritage Cab Package (3N/4D)',
    shortTitle: 'Jaipur, Ajmer & Pushkar Heritage Circuit',
    metaTitle: 'Delhi to Jaipur, Ajmer & Pushkar Cab Package (3N/4D) | Urgent Taxis',
    metaDescription:
      'Private AC cab from Delhi NCR to Jaipur, Ajmer Sharif Dargah & Pushkar Brahma Temple for 3N/4D. Transparent 250 km/day cab-only pricing for December 2026.',
    category: 'Heritage & Spiritual',
    durationLabel: '3 Nights / 4 Days',
    days: 4,
    nights: 3,
    approxTotalKm: 880,
    routeVerificationStatus: 'VERIFIED',
    routeVerificationNote:
      'All four city-centre legs (Delhi–Jaipur, Jaipur–Ajmer, Ajmer–Pushkar, Pushkar–Delhi) are verified in our route ledger (~868 km intercity loop). Actual doorstep distance varies by pickup/hotel address.',
    originHubs: ['Delhi', 'Gurugram', 'Ghaziabad', 'Noida', 'Delhi Airport'],
    destinationsCovered: ['Jaipur', 'Amber Fort', 'Hawa Mahal', 'Ajmer Sharif Dargah', 'Ana Sagar Lake', 'Pushkar Lake', 'Brahma Temple'],
    bestFor: ['Families', 'Pilgrims', 'Winter Heritage Explorers'],
    seasonalTag: 'December 2026 Rajasthan Winter Circuit',
    image: '/destinations/pushkar.webp',
    imageAlt: 'Pushkar Lake, Ajmer Sharif and Jaipur winter cab tour from Delhi NCR',
    excerpt:
      '4-day private cab circuit (transport only) from Delhi NCR combining Jaipur forts with Ajmer Sharif Dargah and Pushkar’s Brahma Temple and Lake ghats.',
    overview:
      'This 3N/4D private cab package connects Delhi NCR to Jaipur via the Delhi–Mumbai Expressway (NE-4), continues along NH-48 to Ajmer and Pushkar, and returns smoothly without train or bus transfers. Hotels, meals, and monument/ropeway tickets are excluded.',
    highlights: [
      'NE-4 / NH-48 highway routing from Delhi NCR & Gurugram to Jaipur',
      'Covers Jaipur forts + Ajmer Sharif Dargah + Pushkar Brahma Temple & Lake',
      'Flexible pacing for senior citizens and families travelling with luggage',
      '250 km/day round-trip billing (1,000 km minimum across 4 days)',
    ],
    itinerary: [
      {
        day: 1,
        title: 'Delhi NCR to Jaipur – Pink City Evening',
        description:
          'Morning departure via Gurugram / NE-4 Expressway to Jaipur. Afternoon check-in followed by local transfer to Hawa Mahal or Albert Hall area.',
        highlights: ['Delhi–Mumbai Expressway (NE-4)', 'Hawa Mahal', 'Pink City'],
      },
      {
        day: 2,
        title: 'Jaipur Heritage Forts – Amber, Jal Mahal & City Palace',
        description:
          'Full day in Jaipur covering Amber Fort, Jal Mahal viewpoint, City Palace, and Jantar Mantar.',
        highlights: ['Amber Fort', 'Jal Mahal', 'City Palace & Jantar Mantar'],
      },
      {
        day: 3,
        title: 'Jaipur to Ajmer Sharif & Pushkar Lake',
        description:
          'Highway drive to Ajmer (~133 km city-centre reference) for Ajmer Sharif Dargah and Ana Sagar Lake, then cross to Pushkar for Brahma Temple and Pushkar Lake ghats.',
        highlights: ['Ajmer Sharif Dargah', 'Brahma Temple Pushkar', 'Pushkar Lake Ghats'],
      },
      {
        day: 4,
        title: 'Pushkar Morning & Return Drive to Delhi NCR',
        description:
          'Optional morning Savitri Mata temple ropeway transfer before driving back via Kishangarh–Jaipur–NE-4 to Delhi NCR.',
        highlights: ['Pushkar Morning Ghats', 'Kishangarh–Jaipur–NE-4', 'Delhi NCR Drop'],
      },
    ],
    inclusions: [
      'Dedicated private AC cab & interstate chauffeur for 4 days',
      'Minimum 250 km/day round-trip allowance (1,000 km minimum across 4 days)',
      'Doorstep pickup & drop across Delhi, Gurugram, Noida, Ghaziabad & IGI Airport',
    ],
    exclusions: [
      'Hotel accommodation, meals, ropeway, and fort/museum entry tickets',
      'Expressway tolls, Rajasthan state border tax & city parking at actuals',
      'Statutory 5% GST and applicable weekend/Christmas–New Year surge',
    ],
    winterTravelTips: [
      'Keep footwear bags handy at Ajmer Sharif and Pushkar ghats; modest attire is recommended at both pilgrimage sites.',
      'Start the Pushkar→Delhi return before 10:00 AM on Day 4 to allow comfortable evening arrival in NCR.',
    ],
    faqs: [
      {
        question: 'Does the 1,000 km 4-day allowance cover Delhi–Jaipur–Ajmer–Pushkar–Delhi?',
        answer:
          'Yes. The verified intercity loop is ~868 km, so normal city sightseeing fits within the 1,000 km 4-day minimum allowance.',
      },
      {
        question: 'Can we stay overnight in Pushkar instead of returning to Jaipur on Day 3?',
        answer:
          'Yes. Many travellers stay Nights 1–2 in Jaipur and Night 3 in Pushkar or Ajmer before the Day 4 return.',
      },
    ],
    relatedRoutes: [
      { label: 'Delhi to Jaipur Taxi', href: '/routes/delhi-to-jaipur-taxi' },
      { label: 'Delhi to Ajmer Taxi', href: '/routes/delhi-to-ajmer-taxi' },
      { label: 'Delhi to Pushkar Taxi', href: '/routes/delhi-to-pushkar-taxi' },
    ],
    relatedBlogs: [
      { label: 'Delhi to Jaipur, Ajmer & Pushkar Winter Cab Guide', href: '/blog/delhi-to-jaipur-ajmer-pushkar-winter-circuit' },
      { label: 'Delhi to Jaipur Highway Taxi Guide', href: '/blog/delhi-to-jaipur-highway-taxi-guide' },
    ],
    pricingOrigin: 'Delhi',
    pricingDestination: 'Pushkar',
  },
  {
    slug: 'delhi-shimla-manali-6n7d',
    title: 'Delhi NCR to Shimla, Kufri, Kullu & Manali Winter Cab Package (6N/7D)',
    shortTitle: 'Shimla, Kufri & Manali Winter Circuit',
    metaTitle: 'Delhi to Shimla & Manali Cab Package (6N/7D) | Urgent Taxis',
    metaDescription:
      'Enquire for a 6N/7D private AC cab, Innova Crysta or Tempo Traveller from Delhi NCR to Shimla, Kufri, Kullu & Manali. Transparent 250 km/day cab-only billing for December 2026.',
    category: 'Himachal Pradesh',
    durationLabel: '6 Nights / 7 Days',
    days: 7,
    nights: 6,
    approxTotalKm: 1220,
    routeVerificationStatus: 'WHATSAPP_QUOTE_REQUIRED',
    routeVerificationNote:
      'Shimla–Manali and Chandigarh–Delhi legs are verified in our ledger, while Delhi–Shimla and Manali–Chandigarh legs are marked for distance verification. Exact route distance and fare are confirmed via WhatsApp.',
    originHubs: ['Delhi', 'Ghaziabad', 'Noida', 'Gurugram', 'Chandigarh'],
    destinationsCovered: ['Shimla', 'Kufri', 'Kullu', 'Manali', 'Solang Valley', 'Hadimba Temple', 'Mall Road'],
    bestFor: ['Families', 'Couples', 'Winter Hill Travellers'],
    seasonalTag: 'Christmas–New Year 2026–27 Himachal Circuit',
    image: '/destinations/shimla.webp',
    imageAlt: 'Shimla and Manali winter hill cab tour from Delhi NCR',
    excerpt:
      '7-day private Himachal cab circuit (transport only) from Delhi NCR covering Shimla, Kufri, Kullu Valley, Manali, and Solang Valley (road/weather conditions permitting).',
    overview:
      'Our 6N/7D Shimla–Manali private cab package offers dedicated door-to-hotel transport from Delhi NCR across Shimla, Kullu, and Manali. Snowfall, Atal Tunnel access, and Solang Valley conditions depend entirely on weather and local police advisories and cannot be guaranteed.',
    highlights: [
      '7-day pacing across Shimla, Kullu Valley, Manali & Chandigarh halt option',
      'Dedicated hill-ready cab stays with your family throughout the Himachal loop',
      '250 km/day round-trip billing (1,750 km minimum across 7 days)',
      'Exact route distance and date-wise fare confirmed via WhatsApp',
    ],
    itinerary: [
      {
        day: 1,
        title: 'Delhi NCR to Shimla via NH-44 & NH-5',
        description:
          'Early morning pickup from Delhi NCR via Panipat–Ambala–Kalka–Parwanoo and drop at your Shimla hotel.',
        highlights: ['NH-44 & Himalayan Expressway', 'Shimla Arrival'],
      },
      {
        day: 2,
        title: 'Kufri, Green Valley & Shimla Local Transfer',
        description:
          'Morning cab transfer to Kufri and Green Valley (weather and traffic conditions permitting), returning to Shimla.',
        highlights: ['Kufri Transfer', 'Green Valley', 'Shimla Local'],
      },
      {
        day: 3,
        title: 'Shimla to Manali via Sundernagar, Mandi & Kullu Valley',
        description:
          'Full-day mountain drive past Bilaspur, Sundernagar Lake, Pandoh Dam, and Kullu Valley into Manali.',
        highlights: ['Sundernagar Lake', 'Pandoh Dam', 'Kullu Valley'],
      },
      {
        day: 4,
        title: 'Manali Local – Hadimba Temple, Vashisht & Old Manali',
        description:
          'Local cab transfers for Hadimba Devi Temple, Vashisht Hot Springs, Tibetan Monastery, and Old Manali.',
        highlights: ['Hadimba Devi Temple', 'Vashisht', 'Old Manali'],
      },
      {
        day: 5,
        title: 'Solang Valley Excursion (Weather & 4x4 Rules Permitting)',
        description:
          'Morning transfer toward Solang Valley. Note: snowfall is weather-dependent and not guaranteed; during snow, local administration mandates licensed local 4x4 snow-chain cabs beyond Solang/Palchan.',
        highlights: ['Solang Valley', 'Local 4x4 Advisory'],
      },
      {
        day: 6,
        title: 'Manali to Chandigarh / Lower Foothills Halt',
        description:
          'Morning departure along the Kullu–Mandi–Kiratpur four-lane highway for an overnight halt in Chandigarh or Zirakpur.',
        highlights: ['Kiratpur–Nerchowk Four-Lane', 'Chandigarh Halt'],
      },
      {
        day: 7,
        title: 'Chandigarh to Delhi NCR Return',
        description:
          'Smooth NH-44 return drive back to Delhi NCR or IGI Airport.',
        highlights: ['NH-44 Highway Return', 'Delhi NCR / Airport Drop'],
      },
    ],
    inclusions: [
      'Private AC cab (AC off on steep uphill gradients) & hill-experienced chauffeur',
      'Minimum 250 km/day round-trip allowance (1,750 km minimum across 7 days)',
      'Doorstep pickup & drop across Delhi, Ghaziabad, Noida, Gurugram & Faridabad',
    ],
    exclusions: [
      'Hotels, meals, snow gear, ropeway, and adventure activity charges',
      'Local Manali 4x4 snow-chain Gypsy hire if roads beyond Solang Valley are snow-bound',
      'Highway tolls, Himachal state green/entry tax & parking fees at actuals',
      'Statutory 5% GST and applicable weekend/Christmas–New Year surge',
    ],
    winterTravelTips: [
      'Snowfall and Atal Tunnel access in December depend entirely on weather and local police advisories and are not guaranteed.',
      'For 4+ travellers with winter suitcases, choose Innova Crysta or 12-Seater Tempo Traveller.',
    ],
    faqs: [
      {
        question: 'Are local 4x4 vehicles for snow-covered stretches or snowfall guaranteed?',
        answer:
          'No. Snowfall is natural and weather-dependent, and whenever snow triggers road restrictions beyond Solang Valley, travellers hire government-permitted local 4x4 cabs directly on spot.',
      },
      {
        question: 'Can we customize this to 5N/6D without the Chandigarh halt?',
        answer:
          'Yes, our team can customize a 5N/6D Shimla–Manali itinerary on WhatsApp using the same 250 km/day round-trip fare formula.',
      },
    ],
    relatedRoutes: [
      { label: 'Delhi to Shimla Taxi', href: '/routes/delhi-to-shimla-taxi' },
      { label: 'Delhi to Manali Taxi', href: '/routes/delhi-to-manali-taxi' },
    ],
    relatedBlogs: [
      { label: 'Delhi to Shimla & Manali Hill Station Cab Guide', href: '/blog/delhi-to-shimla-manali-hill-station-cab' },
    ],
    pricingOrigin: 'Delhi',
    pricingDestination: 'Manali',
  },
  {
    slug: 'delhi-ncr-chakrata-tiger-falls-2n3d',
    title: 'Delhi NCR to Chakrata & Tiger Falls Private Cab Package (2N/3D)',
    shortTitle: 'Chakrata & Tiger Falls Offbeat Retreat',
    metaTitle: 'Delhi NCR to Chakrata & Tiger Falls Cab Package (2N/3D) | Urgent Taxis',
    metaDescription:
      'Enquire for a private AC cab from Delhi NCR/Ghaziabad to Chakrata & Tiger Falls for 2N/3D. Transparent 250 km/day cab-only billing for December 2026 hill getaways.',
    category: 'Uttarakhand',
    durationLabel: '2 Nights / 3 Days',
    days: 3,
    nights: 2,
    approxTotalKm: 660,
    routeVerificationStatus: 'WHATSAPP_QUOTE_REQUIRED',
    routeVerificationNote:
      'Chakrata is not mapped as a direct city-to-city route in our master ledger. Exact route distance via Vikas Nagar–Kalsi and date-wise fare are confirmed via WhatsApp.',
    originHubs: ['Delhi', 'Ghaziabad', 'Noida', 'Gurugram', 'Dehradun'],
    destinationsCovered: ['Chakrata', 'Tiger Falls', 'Chilmiri Neck', 'Deoban', 'Kalsi'],
    bestFor: ['Families', 'Couples', 'Offbeat Hill Travellers'],
    seasonalTag: 'December 2026 Quiet Hill Escape',
    image: '/destinations/chakrata.webp',
    imageAlt: 'Chakrata hills and Tiger Falls private cab trip from Delhi NCR',
    excerpt:
      '3-day offbeat private cab circuit (transport only) from Delhi NCR to Chakrata covering Tiger Falls, Chilmiri Neck, and Kalsi without crowded tourist traffic.',
    overview:
      'Located above Vikas Nagar in the Jaunsar-Bawar hills, Chakrata offers a quieter alternative to Mussoorie. Urgent Taxis provides a dedicated hill-ready cab and chauffeur from Delhi NCR for 2N/3D; homestays, meals, and local entry fees are arranged separately.',
    highlights: [
      'Doorstep pickup across Delhi NCR & Ghaziabad via Saharanpur–Herbertpur–Kalsi',
      'Covers Tiger Falls access point, Chilmiri Neck & Budher/Deoban approach (road conditions permitting)',
      'Minimum 250 km/day round-trip billing (750 km minimum across 3 days)',
      'Exact route quote confirmed via WhatsApp',
    ],
    itinerary: [
      {
        day: 1,
        title: 'Delhi NCR to Chakrata via Vikas Nagar & Kalsi',
        description:
          'Early morning departure from Delhi NCR, passing Vikas Nagar and Kalsi Ashokan Rock Edict before ascending to Chakrata.',
        highlights: ['Kalsi Stop', 'Chakrata Arrival'],
      },
      {
        day: 2,
        title: 'Tiger Falls & Chilmiri Neck Sightseeing',
        description:
          'Morning cab drop toward Tiger Falls trailhead, followed by afternoon local transfers to Chilmiri Neck and Deoban approach (weather permitting).',
        highlights: ['Tiger Falls Trailhead', 'Chilmiri Neck'],
      },
      {
        day: 3,
        title: 'Chakrata Morning & Return to Delhi NCR',
        description:
          'Post-breakfast descent via Herbertpur–Saharanpur/Dehradun highway back to Delhi NCR.',
        highlights: ['Scenic Descent', 'Delhi NCR Drop'],
      },
    ],
    inclusions: [
      'Dedicated private AC cab (AC off on steep uphill climbs) & hill-experienced chauffeur',
      'Minimum 250 km/day round-trip allowance (750 km minimum across 3 days)',
      'Doorstep pickup & drop across Delhi NCR & Ghaziabad',
    ],
    exclusions: [
      'Hotels, homestays, meals, and local forest/sightseeing entry fees',
      'Highway tolls, Uttarakhand state tax & local parking at actuals',
      'Statutory 5% GST and applicable weekend/December holiday surge',
    ],
    winterTravelTips: [
      'Chakrata roads beyond Deoban can be narrow or icy after winter rain; local cab access depends on weather.',
      'Carry warm woollens and confirm your resort parking access before arrival.',
    ],
    faqs: [
      {
        question: 'Does the cab go all the way to Tiger Falls?',
        answer:
          'Cabs drop you at the Tiger Falls parking/trailhead; the last short stretch to the waterfall involves a pedestrian walk.',
      },
      {
        question: 'Why is Chakrata quoted via WhatsApp?',
        answer:
          'Chakrata is not in our pre-verified master route ledger, so our team confirms exact distance and date-wise pricing on WhatsApp.',
      },
    ],
    relatedRoutes: [
      { label: 'Delhi to Dehradun Taxi', href: '/routes/delhi-to-dehradun-taxi' },
      { label: 'Delhi to Mussoorie Taxi', href: '/routes/delhi-to-mussoorie-taxi' },
    ],
    relatedBlogs: [
      { label: 'Delhi to Chakrata Taxi & Tiger Falls Guide', href: '/blog/delhi-to-chakrata-taxi-guide' },
    ],
    pricingOrigin: 'Delhi',
    pricingDestination: 'Dehradun',
  },
  {
    slug: 'delhi-ncr-auli-joshimath-4n5d',
    title: 'Delhi NCR to Auli & Joshimath Winter Cab Package (4N/5D)',
    shortTitle: 'Auli & Joshimath Himalayan Circuit',
    metaTitle: 'Delhi NCR to Auli & Joshimath Cab Package (4N/5D) | Urgent Taxis',
    metaDescription:
      'Enquire for a 4N/5D private AC cab from Delhi NCR to Joshimath & Auli via Haridwar–Devprayag–Srinagar. Transparent 250 km/day cab-only pricing for December 2026.',
    category: 'Uttarakhand',
    durationLabel: '4 Nights / 5 Days',
    days: 5,
    nights: 4,
    approxTotalKm: 1050,
    routeVerificationStatus: 'WHATSAPP_QUOTE_REQUIRED',
    routeVerificationNote:
      'Haridwar–Auli exists in our route dataset, while direct Delhi–Auli/Joshimath legs are not in the verified ledger. Exact route distance, winter road advisory, and fare are confirmed via WhatsApp.',
    originHubs: ['Delhi', 'Ghaziabad', 'Noida', 'Gurugram', 'Haridwar'],
    destinationsCovered: ['Haridwar', 'Devprayag', 'Rudraprayag', 'Joshimath', 'Auli'],
    bestFor: ['Families', 'Mountain Travellers', 'Small Private Groups'],
    seasonalTag: 'December 2026 & New Year Garhwal Circuit',
    image: '/destinations/auli.webp',
    imageAlt: 'Auli and Joshimath Garhwal Himalayan cab trip from Delhi NCR',
    excerpt:
      '5-day private Garhwal mountain cab journey (transport only) from Delhi NCR via Rishikesh, Devprayag, and Joshimath toward Auli (weather & local 4x4 rules permitting).',
    overview:
      'Auli and Joshimath require unhurried mountain driving along NH-7 past Devprayag and Rudraprayag. This 4N/5D private cab itinerary includes overnight halts so families travel safely in daylight. Ropeway/chairlift tickets, hotels, and snow-bound local 4x4 transfers are excluded.',
    highlights: [
      'Daylight mountain pacing with Rishikesh/Srinagar transit stop',
      'Covers Devprayag Sangam, Rudraprayag & Joshimath',
      'Minimum 250 km/day round-trip billing (1,250 km minimum across 5 days)',
      'Exact route quote and winter road status confirmed on WhatsApp',
    ],
    itinerary: [
      {
        day: 1,
        title: 'Delhi NCR to Srinagar (Garhwal) / Rudraprayag',
        description:
          'Early 5:00 AM departure from Delhi NCR via Haridwar, Rishikesh, and Devprayag Sangam for an overnight foothills/valley halt.',
        highlights: ['Haridwar–Rishikesh', 'Devprayag Sangam'],
      },
      {
        day: 2,
        title: 'Srinagar / Rudraprayag to Joshimath & Auli Approach',
        description:
          'Morning drive along the Alaknanda valley to Joshimath (and Auli road approach, subject to winter snow clearance or local 4x4 rules).',
        highlights: ['Joshimath', 'Auli Approach'],
      },
      {
        day: 3,
        title: 'Auli & Joshimath Local Day',
        description:
          'Full day around Joshimath and Auli (ropeway/chairlift operation, snowfall, and snow activities depend entirely on weather and local operators).',
        highlights: ['Auli Slopes', 'Joshimath Narsingh Temple'],
      },
      {
        day: 4,
        title: 'Joshimath to Rishikesh / Haridwar',
        description:
          'Morning descent back down the Alaknanda valley to Rishikesh or Haridwar for a comfortable overnight halt.',
        highlights: ['Alaknanda Valley Return', 'Rishikesh / Haridwar Halt'],
      },
      {
        day: 5,
        title: 'Rishikesh / Haridwar to Delhi NCR',
        description:
          'Post-breakfast NH-334 drive back to Delhi NCR / Ghaziabad.',
        highlights: ['NH-334 Return', 'Delhi NCR Drop'],
      },
    ],
    inclusions: [
      'Private AC cab (AC off on steep uphill climbs) & mountain-experienced chauffeur',
      'Minimum 250 km/day round-trip allowance (1,250 km minimum across 5 days)',
      'Doorstep pickup & drop across Delhi NCR & Ghaziabad',
    ],
    exclusions: [
      'Hotels, meals, Auli ropeway/chairlift tickets, and ski gear',
      'Local 4x4 snow-chain Gypsy hire between Joshimath and Auli during snow/ice restrictions',
      'Highway tolls, Uttarakhand state tax & parking at actuals + 5% GST',
    ],
    winterTravelTips: [
      'Snowfall, ropeway operation, and Joshimath–Auli road access are strictly weather-dependent and not guaranteed.',
      'Start Day 1 by 5:00 AM so mountain driving stays within daylight hours.',
    ],
    faqs: [
      {
        question: 'Can a regular Sedan or Innova drive up to Auli in heavy snow?',
        answer:
          'During heavy snow or black ice on the Joshimath–Auli stretch, local administration restricts 2WD vehicles and guests use the ropeway or local 4x4 cabs at actuals.',
      },
      {
        question: 'Are snowfall or ropeway tickets included?',
        answer:
          'No. Urgent Taxis provides private road transport only; snowfall and ropeway operations depend on weather and local authorities.',
      },
    ],
    relatedRoutes: [
      { label: 'Haridwar to Auli Taxi', href: '/routes/haridwar-to-auli-taxi' },
      { label: 'Delhi to Rishikesh Taxi', href: '/routes/delhi-to-rishikesh-taxi' },
    ],
    relatedBlogs: [
      { label: 'Delhi to Auli & Joshimath Road Trip Guide', href: '/blog/delhi-to-auli-joshimath-road-trip' },
    ],
    pricingOrigin: 'Delhi',
    pricingDestination: 'Rishikesh',
  },
  {
    slug: 'delhi-ncr-lansdowne-kotdwar-2n3d',
    title: 'Delhi NCR to Lansdowne & Kotdwar Private Cab Package (2N/3D)',
    shortTitle: 'Lansdowne & Kotdwar Peaceful Weekend',
    metaTitle: 'Delhi NCR to Lansdowne & Kotdwar Cab Package (2N/3D) | Urgent Taxis',
    metaDescription:
      'Book a private AC cab from Delhi NCR/Ghaziabad to Lansdowne & Kotdwar for 2N/3D. Verified intercity route (~260 km) with transparent 250 km/day pricing.',
    category: 'Uttarakhand',
    durationLabel: '2 Nights / 3 Days',
    days: 3,
    nights: 2,
    approxTotalKm: 560,
    routeVerificationStatus: 'VERIFIED',
    routeVerificationNote:
      'Delhi–Lansdowne (260.1 km), Lansdowne–Delhi (260.4 km), and Delhi–Kotdwar (218.1 km) city-centre legs are verified in our route ledger. Actual doorstep distance varies by NCR pickup locality.',
    originHubs: ['Delhi', 'Ghaziabad', 'Noida', 'Gurugram', 'Meerut'],
    destinationsCovered: ['Kotdwar', 'Lansdowne', 'Bhulla Tal', 'Tip-in-Top', 'Tarkeshwar Mahadev'],
    bestFor: ['Families', 'Couples', 'Senior Citizens', 'Weekend Travellers'],
    seasonalTag: 'Verified Short Uttarakhand Weekend',
    image: '/destinations/lansdowne.webp',
    imageAlt: 'Lansdowne pine hills and Kotdwar cab trip from Delhi NCR',
    excerpt:
      'Easy 3-day private cab getaway (transport only) from Delhi NCR & Ghaziabad to Lansdowne via Kotdwar — covering Bhulla Tal, Tip-in-Top, St. Mary’s Church, and Tarkeshwar Mahadev.',
    overview:
      'At roughly 260 km from Delhi via Meerut, Bijnor, and Kotdwar, Lansdowne is one of the calmest, closest Uttarakhand hill stations for a 2N/3D family drive. Hotels, meals, and boating/entry tickets are excluded.',
    highlights: [
      'Verified Delhi–Lansdowne & Lansdowne–Delhi city-centre legs (~260 km each way)',
      'Shortest Garhwal hill drive (~6 hours from Ghaziabad/Delhi)',
      'Covers Bhulla Tal, Tip-in-Top, War Memorial & optional Tarkeshwar Mahadev',
      'Transparent 250 km/day billing (750 km minimum across 3 days)',
    ],
    itinerary: [
      {
        day: 1,
        title: 'Delhi NCR / Ghaziabad to Lansdowne via Kotdwar',
        description:
          'Morning pickup via Meerut–Bijnor–Kotdwar. Check in to your Lansdowne stay and visit Bhulla Tal or Gandhi Chowk.',
        highlights: ['Kotdwar Ascent', 'Bhulla Tal'],
      },
      {
        day: 2,
        title: 'Lansdowne Local & Tarkeshwar Mahadev',
        description:
          'Local cab sightseeing to Tip-in-Top viewpoint, St. Mary’s Church, Darwan Singh Museum, and optional Tarkeshwar Mahadev forest temple.',
        highlights: ['Tip-in-Top', 'Tarkeshwar Mahadev'],
      },
      {
        day: 3,
        title: 'Lansdowne Morning & Return to Delhi NCR',
        description:
          'Relaxed post-breakfast descent via Kotdwar back to Ghaziabad, Noida, or Delhi.',
        highlights: ['Kotdwar Descent', 'Delhi NCR Drop'],
      },
    ],
    inclusions: [
      'Dedicated private AC cab & hill-experienced chauffeur for 3 days',
      'Minimum 250 km/day round-trip allowance (750 km minimum across 3 days)',
      'Doorstep pickup & drop across Delhi NCR & Ghaziabad',
    ],
    exclusions: [
      'Hotel stay, meals, museum/boating tickets',
      'Highway tolls, Uttarakhand state tax & local parking at actuals',
      'Statutory 5% GST and applicable weekend/December holiday surge',
    ],
    winterTravelTips: [
      'Lansdowne stays peaceful even on holiday weekends, making it ideal for families with elders and young children.',
      'Start by 6:00 AM to avoid morning highway mist near Bijnor.',
    ],
    faqs: [
      {
        question: 'Does the 750 km 3-day allowance cover Tarkeshwar Mahadev as well?',
        answer:
          'Yes. Delhi–Lansdowne–Delhi is ~520 km, leaving ample room inside the 750 km minimum for Tarkeshwar Mahadev (~38 km each way) and local viewpoints.',
      },
      {
        question: 'Are tolls and state tax included in the cab fare?',
        answer:
          'No. Highway tolls, Uttarakhand entry tax, and parking are excluded and paid at actuals.',
      },
    ],
    relatedRoutes: [
      { label: 'Delhi to Lansdowne Taxi', href: '/routes/delhi-to-lansdowne-taxi' },
      { label: 'Lansdowne to Delhi Taxi', href: '/routes/lansdowne-to-delhi-taxi' },
      { label: 'Delhi to Kotdwar Taxi', href: '/routes/delhi-to-kotdwar-taxi' },
    ],
    relatedBlogs: [
      { label: 'Delhi to Lansdowne Weekend Getaway Guide', href: '/blog/delhi-to-lansdowne-weekend-getaway' },
    ],
    pricingOrigin: 'Delhi',
    pricingDestination: 'Lansdowne',
  },
  {
    slug: 'delhi-ncr-kanatal-dhanaulti-tehri-3n4d',
    title: 'Delhi NCR to Kanatal, Dhanaulti & Tehri Lake Cab Package (3N/4D)',
    shortTitle: 'Kanatal, Dhanaulti & Tehri Lake',
    metaTitle: 'Delhi NCR to Kanatal, Dhanaulti & Tehri Lake Cab Package (3N/4D) | Urgent Taxis',
    metaDescription:
      'Enquire for a 3N/4D private AC cab from Delhi NCR to Kanatal, Dhanaulti Eco Park & Tehri Lake. Transparent 250 km/day cab-only billing for December 2026.',
    category: 'Uttarakhand',
    durationLabel: '3 Nights / 4 Days',
    days: 4,
    nights: 3,
    approxTotalKm: 700,
    routeVerificationStatus: 'WHATSAPP_QUOTE_REQUIRED',
    routeVerificationNote:
      'Kanatal, Dhanaulti, and Tehri Lake are not mapped as standalone city-to-city routes in our ledger. Exact route distance and fare are confirmed via WhatsApp.',
    originHubs: ['Delhi', 'Ghaziabad', 'Noida', 'Gurugram', 'Dehradun'],
    destinationsCovered: ['Dhanaulti', 'Kanatal', 'Surkanda Devi', 'Tehri Lake', 'Chamba'],
    bestFor: ['Families', 'Couples', 'Offbeat Uttarakhand Travellers'],
    seasonalTag: 'December 2026 Garhwal Ridge & Lake Loop',
    image: '/destinations/kanatal.webp',
    imageAlt: 'Kanatal Dhanaulti and Tehri Lake cab tour from Delhi NCR',
    excerpt:
      '4-day private cab circuit (transport only) from Delhi NCR covering Dhanaulti Eco Park, Kanatal ridges, Surkanda Devi ropeway base, and Tehri Lake.',
    overview:
      'Ideal for families seeking a longer, quieter Garhwal ridge and lake loop beyond Mussoorie. Urgent Taxis provides the dedicated cab and hill-trained chauffeur; camps/hotels, ropeway tickets, and Tehri boating activities are excluded.',
    highlights: [
      'Combines Dhanaulti Eco Park, Kanatal & Tehri Lake in one 4-day loop',
      'Access via Dehradun–Mussoorie/Suwakholi or Rishikesh–Chamba route',
      'Minimum 250 km/day round-trip billing (1,000 km minimum across 4 days)',
      'Exact route quote confirmed via WhatsApp',
    ],
    itinerary: [
      {
        day: 1,
        title: 'Delhi NCR to Dhanaulti / Kanatal',
        description:
          'Morning departure from Delhi NCR via Dehradun or Rishikesh–Chamba corridor to your Dhanaulti or Kanatal stay.',
        highlights: ['Garhwal Ascent', 'Kanatal / Dhanaulti Arrival'],
      },
      {
        day: 2,
        title: 'Dhanaulti Eco Park & Surkanda Devi',
        description:
          'Local cab transfers to Dhanaulti Eco Park and Surkanda Devi Temple approach (ropeway/entry tickets excluded).',
        highlights: ['Dhanaulti Eco Park', 'Surkanda Devi Base'],
      },
      {
        day: 3,
        title: 'Kanatal to Tehri Lake Excursion',
        description:
          'Scenic drive past Chamba to Tehri Lake viewpoint & Koti Colony boating zone (lake activities booked independently by guests).',
        highlights: ['Chamba Ridge', 'Tehri Lake'],
      },
      {
        day: 4,
        title: 'Return Drive to Delhi NCR',
        description:
          'Post-breakfast descent via Rishikesh–Haridwar or Dehradun back to Delhi NCR.',
        highlights: ['Foothills Descent', 'Delhi NCR Drop'],
      },
    ],
    inclusions: [
      'Private AC cab (AC off on steep uphill gradients) & hill-experienced chauffeur',
      'Minimum 250 km/day round-trip allowance (1,000 km minimum across 4 days)',
      'Doorstep pickup & drop across Delhi NCR & Ghaziabad',
    ],
    exclusions: [
      'Resorts, camps, meals, Surkanda ropeway & Tehri Lake water-activity tickets',
      'Highway tolls, Uttarakhand state tax & local parking at actuals',
      'Statutory 5% GST and applicable weekend/December holiday surge',
    ],
    winterTravelTips: [
      'Winter temperatures in Kanatal and Dhanaulti drop sharply after sunset; carry heavy woollens.',
      'Snowfall and clear mountain views depend on weather and cannot be guaranteed.',
    ],
    faqs: [
      {
        question: 'Are Tehri Lake boating or Surkanda Devi ropeway tickets included?',
        answer:
          'No. Urgent Taxis provides private cab transport only; all activity and ropeway tickets are booked directly on spot.',
      },
      {
        question: 'Which route is smoother from Ghaziabad/Noida?',
        answer:
          'Either Rishikesh–Chamba or Dehradun–Suwakholi can be used depending on weather and traffic; our team confirms the optimal route on WhatsApp.',
      },
    ],
    relatedRoutes: [
      { label: 'Delhi to Mussoorie Taxi', href: '/routes/delhi-to-mussoorie-taxi' },
      { label: 'Delhi to Rishikesh Taxi', href: '/routes/delhi-to-rishikesh-taxi' },
    ],
    relatedBlogs: [
      { label: 'Delhi to Dehradun & Mussoorie Taxi Guide (2026)', href: '/blog/delhi-to-dehradun-mussoorie-taxi-guide' },
    ],
    pricingOrigin: 'Delhi',
    pricingDestination: 'Mussoorie',
  },
  {
    slug: 'delhi-ncr-khatu-shyam-salasar-balaji-2n3d',
    title: 'Delhi NCR to Khatu Shyam Ji & Salasar Balaji Yatra Cab Package (2N/3D)',
    shortTitle: 'Khatu Shyam Ji & Salasar Balaji Yatra',
    metaTitle: 'Delhi NCR to Khatu Shyam Ji & Salasar Balaji Cab Package (2N/3D) | Urgent Taxis',
    metaDescription:
      'Enquire for a private AC cab or Tempo Traveller from Delhi NCR to Khatu Shyam Ji & Salasar Balaji for 2N/3D. Transparent 250 km/day pilgrimage transport.',
    category: 'Heritage & Spiritual',
    durationLabel: '2 Nights / 3 Days',
    days: 3,
    nights: 2,
    approxTotalKm: 680,
    routeVerificationStatus: 'WHATSAPP_QUOTE_REQUIRED',
    routeVerificationNote:
      'Direct Delhi–Khatu Shyam Ji and Delhi–Salasar Balaji legs are not in our verified master ledger (Jaipur–Khatu Shyam Ji exists). Exact round-trip distance and fare are confirmed via WhatsApp.',
    originHubs: ['Delhi', 'Gurugram', 'Ghaziabad', 'Noida', 'Faridabad'],
    destinationsCovered: ['Khatu Shyam Ji', 'Salasar Balaji', 'Ringas', 'Sikar'],
    bestFor: ['Families', 'Senior Citizens', 'Pilgrimage Groups'],
    seasonalTag: 'Year-Round & December Spiritual Yatra',
    image: '/destinations/khatu-shyam-ji.webp',
    imageAlt: 'Khatu Shyam Ji and Salasar Balaji pilgrimage cab from Delhi NCR',
    excerpt:
      'Dedicated 3-day Rajasthan temple cab circuit (transport only) from Delhi NCR covering Khatu Shyam Ji and Salasar Balaji comfortably for families and elders.',
    overview:
      'Travelling with senior citizens and family to Khatu Shyam Ji and Salasar Balaji is far easier in a dedicated Sedan, Ertiga, Innova Crysta, or 12-seater Tempo Traveller than changing buses at Sikar or Ringas. Hotels, dharamshalas, and temple prasad/VIP passes are excluded.',
    highlights: [
      'Direct doorstep pickup across Delhi, Gurugram, Noida & Ghaziabad',
      'Covers both Khatu Shyam Ji and Salasar Balaji without bus transfers',
      'Minimum 250 km/day round-trip billing (750 km minimum across 3 days)',
      'Available in Sedan, Ertiga, Innova Crysta & 12-Seater Tempo Traveller',
    ],
    itinerary: [
      {
        day: 1,
        title: 'Delhi NCR to Khatu Shyam Ji',
        description:
          'Morning pickup from Delhi NCR via NH-48 (Gurugram–Behror–Kotputli–Shahpura–Ringas) to Khatu Shyam Ji for evening darshan (timings subject to temple trust schedule).',
        highlights: ['NH-48 Highway', 'Khatu Shyam Ji Darshan'],
      },
      {
        day: 2,
        title: 'Khatu Shyam Ji to Salasar Balaji',
        description:
          'Morning darshan and drive (~105 km) to Salasar Balaji in Churu district for Hanuman temple darshan and overnight stay.',
        highlights: ['Salasar Balaji Temple', 'Family Pacing'],
      },
      {
        day: 3,
        title: 'Salasar Balaji Morning & Return to Delhi NCR',
        description:
          'Post-breakfast return drive via Sikar–Jhunjhunu/Narnaul or Jaipur-highway corridor back to Delhi NCR.',
        highlights: ['Smooth Highway Return', 'Delhi NCR Drop'],
      },
    ],
    inclusions: [
      'Dedicated private AC cab & experienced Rajasthan highway chauffeur',
      'Minimum 250 km/day round-trip allowance (750 km minimum across 3 days)',
      'Doorstep pickup & drop across Delhi NCR & Ghaziabad',
    ],
    exclusions: [
      'Dharamshala/hotel stays, meals, and temple registration/VIP passes',
      'Highway tolls, Rajasthan state border tax & local parking at actuals',
      'Statutory 5% GST and applicable weekend/festival surge',
    ],
    winterTravelTips: [
      'Ekadashi and weekend dates see heavy devotee crowds at Khatu Shyam Ji; plan early-morning darshan slots.',
      'Check official temple trust online darshan registration requirements before departure.',
    ],
    faqs: [
      {
        question: 'Can we cover Khatu Shyam Ji and Salasar Balaji in 2 nights / 3 days?',
        answer:
          'Yes, 2N/3D gives families and senior citizens calm darshan time at both temples without overnight highway fatigue.',
      },
      {
        question: 'Are temple darshan passes or hotels included?',
        answer:
          'No. Urgent Taxis provides private cab transport only; stays and temple registrations are arranged directly by devotees.',
      },
    ],
    relatedRoutes: [
      { label: 'Jaipur to Khatu Shyam Ji Taxi', href: '/routes/jaipur-to-khatu-shyam-ji-taxi' },
      { label: 'Delhi to Jaipur Taxi', href: '/routes/delhi-to-jaipur-taxi' },
    ],
    relatedBlogs: [
      { label: 'Delhi to Khatu Shyam & Salasar Balaji Yatra Guide', href: '/blog/delhi-to-khatu-shyam-salasar-balaji-yatra' },
    ],
    pricingOrigin: 'Delhi',
    pricingDestination: 'Jaipur',
  },
  {
    slug: 'delhi-ncr-amritsar-wagah-border-2n3d',
    title: 'Delhi NCR to Amritsar & Wagah Border Private Cab Package (2N/3D)',
    shortTitle: 'Amritsar & Attari–Wagah Border',
    metaTitle: 'Delhi NCR to Amritsar & Wagah Border Cab Package (2N/3D) | Urgent Taxis',
    metaDescription:
      'Book a private AC cab from Delhi NCR to Amritsar, Golden Temple, Jallianwala Bagh & Wagah Border for 2N/3D. Verified NH-44 route (~475 km) with 250 km/day pricing.',
    category: 'Heritage & Spiritual',
    durationLabel: '2 Nights / 3 Days',
    days: 3,
    nights: 2,
    approxTotalKm: 1000,
    routeVerificationStatus: 'VERIFIED',
    routeVerificationNote:
      'Delhi–Amritsar (474.3 km) and Amritsar–Delhi (475.3 km) city-centre legs are verified in our route ledger (~950 km intercity loop + Wagah Border local). Actual doorstep distance varies by NCR pickup locality.',
    originHubs: ['Delhi', 'Gurugram', 'Noida', 'Ghaziabad', 'Delhi Airport'],
    destinationsCovered: ['Amritsar', 'Golden Temple', 'Jallianwala Bagh', 'Partition Museum', 'Attari–Wagah Border'],
    bestFor: ['Families', 'Senior Citizens', 'Heritage & Spiritual Travellers'],
    seasonalTag: 'Verified GT Road / NH-44 Winter Circuit',
    image: '/destinations/amritsar.webp',
    imageAlt: 'Golden Temple Amritsar and Wagah Border cab tour from Delhi NCR',
    excerpt:
      '3-day private NH-44 cab tour (transport only) from Delhi NCR to Amritsar covering Sri Harmandir Sahib (Golden Temple), Jallianwala Bagh, and Attari–Wagah Border.',
    overview:
      'Along the smooth NH-44 GT Road corridor via Panipat, Ambala, Ludhiana, and Jalandhar, Amritsar is an iconic 2N/3D family & spiritual trip. Hotels, meals, and Attari–Wagah Border seating (regulated by BSF) are excluded.',
    highlights: [
      'Verified Delhi–Amritsar (474.3 km) & Amritsar–Delhi (475.3 km) highway legs',
      'Covers Golden Temple, Jallianwala Bagh, Durgiana Temple & Attari–Wagah Border',
      'Minimum 250 km/day billing (750 km minimum; ~1,000 km actual loop with Wagah)',
      'Comfortable Sedan, Ertiga, Innova Crysta & 12-Seater Tempo Traveller options',
    ],
    itinerary: [
      {
        day: 1,
        title: 'Delhi NCR to Amritsar via NH-44',
        description:
          'Early morning departure along NH-44 past Karnal, Ambala, and Jalandhar. Check in at Amritsar and visit Sri Harmandir Sahib (Golden Temple) in the evening.',
        highlights: ['NH-44 GT Road', 'Golden Temple Evening'],
      },
      {
        day: 2,
        title: 'Jallianwala Bagh, Partition Museum & Attari–Wagah Border',
        description:
          'Morning visits to Jallianwala Bagh, Partition Museum, and Durgiana Temple, followed by afternoon drive to Attari–Wagah Border (ceremony timings and entry regulated by BSF).',
        highlights: ['Jallianwala Bagh', 'Attari–Wagah Border'],
      },
      {
        day: 3,
        title: 'Amritsar Morning & Return to Delhi NCR',
        description:
          'Morning departure back along NH-44 with highway dhaba stops, reaching Delhi NCR by night.',
        highlights: ['NH-44 Return', 'Delhi NCR Drop'],
      },
    ],
    inclusions: [
      'Dedicated private AC cab & highway chauffeur for 3 days',
      '250 km/day round-trip policy (estimated ~1,000 km total loop including Wagah)',
      'Doorstep pickup & drop across Delhi NCR & IGI Airport',
    ],
    exclusions: [
      'Hotels, meals, museum tickets, and Wagah Border VIP/special passes (BSF-regulated)',
      'NH-44 FASTag tolls, Punjab state entry/border tax & parking at actuals',
      'Statutory 5% GST and applicable weekend/holiday surge',
    ],
    winterTravelTips: [
      'Reach Attari–Wagah Border 90 minutes before the afternoon Beating Retreat ceremony (ceremony schedule and seating are managed by BSF and not guaranteed).',
      'Start early on Day 1 and Day 3 during December to allow buffer for North India highway fog.',
    ],
    faqs: [
      {
        question: 'Is Attari–Wagah Border included in the 3-day cab loop?',
        answer:
          'Yes, the ~1,000 km reference loop accounts for Delhi–Amritsar–Delhi (~950 km) plus the ~60 km round trip to Attari–Wagah Border.',
      },
      {
        question: 'Are Wagah Border seating or VIP passes guaranteed?',
        answer:
          'No. Entry and seating at the Attari–Wagah ceremony are controlled solely by the Border Security Force (BSF).',
      },
    ],
    relatedRoutes: [
      { label: 'Delhi to Amritsar Taxi', href: '/routes/delhi-to-amritsar-taxi' },
      { label: 'Amritsar to Delhi Taxi', href: '/routes/amritsar-to-delhi-taxi' },
    ],
    relatedBlogs: [
      { label: 'Delhi to Amritsar & Wagah Border Tour Guide', href: '/blog/delhi-to-amritsar-wagah-border-tour' },
    ],
    pricingOrigin: 'Delhi',
    pricingDestination: 'Amritsar',
  },
  {
    slug: 'delhi-ncr-neemrana-alwar-sariska-2n3d',
    title: 'Delhi NCR to Neemrana, Alwar & Sariska Private Cab Package (2N/3D)',
    shortTitle: 'Neemrana, Alwar & Sariska Weekend',
    metaTitle: 'Delhi NCR to Neemrana, Alwar & Sariska Cab Package (2N/3D) | Urgent Taxis',
    metaDescription:
      'Enquire for a 2N/3D private AC cab from Delhi NCR to Neemrana Fort, Alwar Bala Quila & Sariska Tiger Reserve zone. Transparent 250 km/day transport (safari permits excluded).',
    category: 'Heritage & Spiritual',
    durationLabel: '2 Nights / 3 Days',
    days: 3,
    nights: 2,
    approxTotalKm: 480,
    routeVerificationStatus: 'WHATSAPP_QUOTE_REQUIRED',
    routeVerificationNote:
      'Delhi–Neemrana (131.4 km), Delhi–Alwar, and Alwar–Sariska legs exist in our ledger, while Sariska–Delhi return is unmapped. Exact route quote is confirmed via WhatsApp.',
    originHubs: ['Delhi', 'Gurugram', 'Noida', 'Ghaziabad', 'Faridabad'],
    destinationsCovered: ['Neemrana', 'Alwar', 'Bala Quila', 'Siliserh Lake', 'Sariska Gate'],
    bestFor: ['Families', 'Weekend Heritage Travellers', 'Short-Drive Groups'],
    seasonalTag: 'Closest Rajasthan Heritage Weekend',
    image: '/destinations/neemrana.webp',
    imageAlt: 'Neemrana Fort Alwar and Sariska cab weekend from Delhi NCR',
    excerpt:
      'Relaxed 3-day short-drive Rajasthan cab weekend (transport only) from Delhi NCR covering Neemrana heritage zone, Alwar forts, Siliserh Lake, and Sariska gate transfers.',
    overview:
      'Ideal for families wanting a quick winter heritage drive without 8-hour highway marathons. Urgent Taxis provides private cab transport; resort stays, fort entry, and Sariska jungle safari permits (forest-department regulated, sightings not guaranteed) are excluded.',
    highlights: [
      'Easy 2.5–4 hour NH-48 / NE-4 drive from Gurugram & Delhi',
      'Combines Neemrana, Alwar Bala Quila, Siliserh Lake & Sariska gate transfer',
      'Minimum 250 km/day round-trip billing (750 km minimum across 3 days)',
      'Exact route quote confirmed via WhatsApp',
    ],
    itinerary: [
      {
        day: 1,
        title: 'Delhi NCR to Neemrana & Alwar',
        description:
          'Morning pickup from Delhi NCR via NH-48 to Neemrana heritage zone (entry/day-pass excluded), continuing to Alwar for check-in.',
        highlights: ['NH-48 Drive', 'Neemrana Stop', 'Alwar Arrival'],
      },
      {
        day: 2,
        title: 'Sariska Zone & Siliserh Lake',
        description:
          'Cab transfer to Sariska Tiger Reserve boarding gate (safaris booked independently via Rajasthan Forest portal; sightings not guaranteed) and afternoon visit to Siliserh Lake.',
        highlights: ['Sariska Gate Transfer', 'Siliserh Lake'],
      },
      {
        day: 3,
        title: 'Bala Quila / Moosi Maharani Ki Chhatri & Return',
        description:
          'Morning Alwar heritage sightseeing before driving back to Delhi NCR via NE-4 or NH-48.',
        highlights: ['Alwar Heritage', 'Delhi NCR Return'],
      },
    ],
    inclusions: [
      'Dedicated private AC cab & chauffeur for 3 days',
      'Minimum 250 km/day round-trip allowance (750 km minimum across 3 days)',
      'Doorstep pickup & drop across Delhi NCR & Ghaziabad',
    ],
    exclusions: [
      'Hotels, Neemrana day passes, meals, and Sariska Gypsy/Canter safari permits',
      'Highway tolls, Rajasthan state tax & parking at actuals',
      'Statutory 5% GST and applicable weekend/holiday surge',
    ],
    winterTravelTips: [
      'Sariska safari zones and timings are regulated by Rajasthan Forest Department; private cabs do not enter core reserve zones.',
      'Check Neemrana Fort day-visitor entry rules in advance if not staying overnight there.',
    ],
    faqs: [
      {
        question: 'Are Sariska safari permits or Neemrana entry tickets included?',
        answer:
          'No. Urgent Taxis provides road transport only; safari permits and heritage entry tickets are arranged separately.',
      },
      {
        question: 'How far is Neemrana from Delhi/Gurugram?',
        answer:
          'The verified Delhi–Neemrana city-centre leg is ~131 km (~2.5 to 3 hours depending on NCR pickup point).',
      },
    ],
    relatedRoutes: [
      { label: 'Delhi to Neemrana Taxi', href: '/routes/delhi-to-neemrana-taxi' },
      { label: 'Delhi to Alwar Taxi', href: '/routes/delhi-to-alwar-taxi' },
      { label: 'Alwar to Sariska Taxi', href: '/routes/alwar-to-sariska-taxi' },
    ],
    relatedBlogs: [
      { label: 'Delhi to Neemrana, Alwar & Sariska Trip Guide', href: '/blog/delhi-to-neemrana-alwar-sariska-trip' },
    ],
    pricingOrigin: 'Delhi',
    pricingDestination: 'Alwar',
  },
  {
    slug: 'delhi-ncr-udaipur-mount-abu-4n5d',
    title: 'Delhi NCR to Udaipur & Mount Abu Winter Cab Package (4N/5D)',
    shortTitle: 'Udaipur Lakes & Mount Abu',
    metaTitle: 'Delhi NCR to Udaipur & Mount Abu Cab Package (4N/5D) | Urgent Taxis',
    metaDescription:
      'Enquire for a 4N/5D private AC cab from Delhi NCR to Udaipur & Mount Abu. Verified Delhi–Udaipur legs (~670 km) with transparent 250 km/day cab-only billing.',
    category: 'Heritage & Spiritual',
    durationLabel: '4 Nights / 5 Days',
    days: 5,
    nights: 4,
    approxTotalKm: 1650,
    routeVerificationStatus: 'WHATSAPP_QUOTE_REQUIRED',
    routeVerificationNote:
      'Delhi–Udaipur (669.2 km), Udaipur–Delhi (671.7 km), and Udaipur–Mount Abu exist in our ledger, while direct Delhi–Mount Abu is unmapped. Due to long highway distances (~1,650 km loop), exact itinerary pacing and fare are confirmed via WhatsApp.',
    originHubs: ['Delhi', 'Gurugram', 'Noida', 'Ghaziabad', 'Delhi Airport'],
    destinationsCovered: ['Udaipur', 'City Palace', 'Lake Pichola', 'Mount Abu', 'Nakki Lake', 'Dilwara Temples'],
    bestFor: ['Families', 'Couples', 'Long-Drive Heritage Travellers'],
    seasonalTag: 'December 2026 Mewar & Aravalli Circuit',
    image: '/destinations/udaipur.webp',
    imageAlt: 'Udaipur lakes and Mount Abu Aravalli hill cab tour from Delhi NCR',
    excerpt:
      '5-day private Mewar & Aravalli cab circuit (transport only) from Delhi NCR covering Udaipur lakes/palaces and Mount Abu’s Dilwara Temples and Nakki Lake.',
    overview:
      'Covering Udaipur and Mount Abu by road from Delhi NCR involves ~1,650 km across 5 days along NH-48/NH-58. Urgent Taxis provides a comfortable long-distance Sedan, Innova Crysta, or Tempo Traveller; hotels, boat rides, and monument tickets are excluded.',
    highlights: [
      'Verified Delhi–Udaipur (669.2 km) & Udaipur–Delhi (671.7 km) highway legs',
      'Covers Lake Pichola, City Palace, Fateh Sagar, Dilwara Temples & Nakki Lake',
      '250 km/day round-trip policy (estimated ~1,650 km total loop)',
      'Exact pacing & fare confirmed via WhatsApp',
    ],
    itinerary: [
      {
        day: 1,
        title: 'Delhi NCR to Udaipur (Full-Day Highway Drive)',
        description:
          'Early 5:00 AM departure from Delhi NCR via Jaipur–Kishangarh–Bhilwara express corridor, reaching Udaipur by evening.',
        highlights: ['NH-48 / NH-58 Express Corridor', 'Udaipur Arrival'],
      },
      {
        day: 2,
        title: 'Udaipur Palaces & Lakes Sightseeing',
        description:
          'Local cab transfers to City Palace, Jagdish Temple, Lake Pichola boating zone, Saheliyon Ki Bari, and Fateh Sagar Lake.',
        highlights: ['City Palace', 'Lake Pichola', 'Fateh Sagar'],
      },
      {
        day: 3,
        title: 'Udaipur to Mount Abu',
        description:
          'Morning drive (~165 km) up the Aravalli hills to Mount Abu for Dilwara Jain Temples, Nakki Lake, and Sunset Point.',
        highlights: ['Dilwara Temples', 'Nakki Lake'],
      },
      {
        day: 4,
        title: 'Mount Abu Morning & Return to Udaipur / Ajmer Transit',
        description:
          'Morning Guru Shikhar visit before driving back to Udaipur (or Ajmer/Kishangarh transit halt to shorten Day 5).',
        highlights: ['Guru Shikhar', 'Transit Halt'],
      },
      {
        day: 5,
        title: 'Return Drive to Delhi NCR',
        description:
          'Full-day highway return to Gurugram, Delhi, Noida, or Ghaziabad.',
        highlights: ['Highway Return', 'Delhi NCR Drop'],
      },
    ],
    inclusions: [
      'Private AC cab & interstate chauffeur for 5 days',
      '250 km/day round-trip policy (actual ~1,650 km loop billed at approved per-km rate)',
      'Doorstep pickup & drop across Delhi NCR & IGI Airport',
    ],
    exclusions: [
      'Hotels, meals, Lake Pichola boat tickets, and palace/museum entry fees',
      'Highway tolls, Rajasthan state taxes & hill/city parking at actuals',
      'Statutory 5% GST and applicable weekend/holiday surge',
    ],
    winterTravelTips: [
      'Day 1 and Day 5 are long 10–11 hour highway drives; an Innova Crysta or Ertiga offers noticeably better legroom for families.',
      'Dilwara Temples follow strict afternoon darshan timings; plan your visit around midday.',
    ],
    faqs: [
      {
        question: 'Can we start this tour from Udaipur Airport instead of driving from Delhi?',
        answer:
          'Yes, if you prefer to fly into Udaipur, our team can quote a local Udaipur–Mount Abu cab itinerary via WhatsApp.',
      },
      {
        question: 'Are boat rides or palace tickets included?',
        answer:
          'No. Urgent Taxis provides private cab transport only.',
      },
    ],
    relatedRoutes: [
      { label: 'Delhi to Udaipur Taxi', href: '/routes/delhi-to-udaipur-taxi' },
      { label: 'Udaipur to Mount Abu Taxi', href: '/routes/udaipur-to-mount-abu-taxi' },
    ],
    relatedBlogs: [
      { label: 'Delhi to Udaipur & Mount Abu Itinerary Guide', href: '/blog/delhi-to-udaipur-mount-abu-itinerary' },
    ],
    pricingOrigin: 'Delhi',
    pricingDestination: 'Udaipur',
  },
  {
    slug: 'delhi-ncr-mathura-vrindavan-bharatpur-2n3d',
    title: 'Delhi NCR to Mathura, Vrindavan & Bharatpur Cab Package (2N/3D)',
    shortTitle: 'Mathura, Vrindavan & Bharatpur',
    metaTitle: 'Delhi NCR to Mathura, Vrindavan & Bharatpur Cab Package (2N/3D) | Urgent Taxis',
    metaDescription:
      'Enquire for a 2N/3D private AC cab from Delhi NCR to Mathura, Vrindavan & Bharatpur (Keoladeo Bird Sanctuary). Transparent 250 km/day cab-only billing.',
    category: 'Heritage & Spiritual',
    durationLabel: '2 Nights / 3 Days',
    days: 3,
    nights: 2,
    approxTotalKm: 460,
    routeVerificationStatus: 'WHATSAPP_QUOTE_REQUIRED',
    routeVerificationNote:
      'Delhi–Mathura (146.9 km) is verified in our ledger, while Delhi–Vrindavan is marked for verification and Delhi–Bharatpur is unmapped. Exact route quote is confirmed via WhatsApp.',
    originHubs: ['Delhi', 'Noida', 'Greater Noida', 'Ghaziabad', 'Faridabad'],
    destinationsCovered: ['Mathura', 'Vrindavan', 'Prem Mandir', 'Banke Bihari', 'Govardhan', 'Bharatpur Bird Sanctuary'],
    bestFor: ['Families', 'Senior Citizens', 'Pilgrimage & Nature Travellers'],
    seasonalTag: 'December 2026 Braj & Sanctuary Weekend',
    image: '/destinations/mathura.webp',
    imageAlt: 'Mathura Vrindavan temples and Bharatpur cab tour from Delhi NCR',
    excerpt:
      'Easy 3-day Yamuna Expressway cab circuit (transport only) from Delhi NCR covering Mathura–Vrindavan temples, Govardhan, and Bharatpur’s Keoladeo National Park gate.',
    overview:
      'Extending a Mathura–Vrindavan pilgrimage to Bharatpur (Keoladeo National Park) makes an ideal 2N/3D winter weekend just 3 hours down the Yamuna Expressway. Hotels, temple passes, and Keoladeo park entry/cycle-rickshaw charges are excluded (bird sightings depend on season and nature, not guaranteed).',
    highlights: [
      'Fast Yamuna Expressway access from Noida, Greater Noida, Delhi & Ghaziabad',
      'Unrushed 2N/3D pacing for Banke Bihari, Prem Mandir, Shri Krishna Janmabhoomi & Govardhan',
      'Includes Bharatpur Keoladeo National Park gate & Lohagarh Fort transfers',
      'Minimum 250 km/day round-trip billing (750 km minimum across 3 days)',
    ],
    itinerary: [
      {
        day: 1,
        title: 'Delhi NCR to Mathura & Vrindavan',
        description:
          'Morning pickup via Yamuna Expressway to Mathura (Shri Krishna Janmabhoomi & Dwarkadhish) and Vrindavan (Banke Bihari & Prem Mandir evening illumination).',
        highlights: ['Yamuna Expressway', 'Mathura & Vrindavan Temples'],
      },
      {
        day: 2,
        title: 'Govardhan & Bharatpur (Keoladeo National Park)',
        description:
          'Morning drive past Govardhan to Bharatpur for Keoladeo National Park (park entry/rickshaw booked at gate; bird sightings vary naturally) and Lohagarh Fort.',
        highlights: ['Govardhan', 'Keoladeo Gate Transfer'],
      },
      {
        day: 3,
        title: 'Morning Darshan & Return to Delhi NCR',
        description:
          'Optional morning temple visit before a smooth Yamuna Expressway return to Delhi NCR.',
        highlights: ['Yamuna Expressway Return', 'Delhi NCR Drop'],
      },
    ],
    inclusions: [
      'Dedicated private AC cab & chauffeur for 3 days',
      'Minimum 250 km/day round-trip allowance (750 km minimum across 3 days)',
      'Doorstep pickup & drop across Delhi NCR & Ghaziabad',
    ],
    exclusions: [
      'Hotels, meals, Keoladeo park entry/guide/rickshaw fees, and e-rickshaw inside Vrindavan lanes',
      'Yamuna Expressway tolls, UP/Rajasthan state border taxes & parking at actuals',
      'Statutory 5% GST and applicable weekend/holiday surge',
    ],
    winterTravelTips: [
      'Vrindavan restricts four-wheelers near Banke Bihari Temple during peak hours; cabs drop at designated outer parking zones.',
      'Carry binoculars and warm layers for early-morning walks inside Keoladeo National Park.',
    ],
    faqs: [
      {
        question: 'Can our cab drive inside Vrindavan narrow temple lanes or Keoladeo National Park?',
        answer:
          'No. Both Vrindavan inner temple zones and Keoladeo National Park restrict outside cars; guests use local e-rickshaws or park cycle-rickshaws at actuals.',
      },
      {
        question: 'Are bird sightings or park entry tickets included?',
        answer:
          'No. Urgent Taxis provides private road transport only.',
      },
    ],
    relatedRoutes: [
      { label: 'Delhi to Mathura Taxi', href: '/routes/delhi-to-mathura-taxi' },
      { label: 'Delhi to Vrindavan Taxi', href: '/routes/delhi-to-vrindavan-taxi' },
      { label: 'Agra to Bharatpur Taxi', href: '/routes/agra-to-bharatpur-taxi' },
    ],
    relatedBlogs: [
      { label: 'Delhi to Mathura & Vrindavan Taxi Tour Guide', href: '/blog/delhi-to-mathura-vrindavan-one-day-tour' },
    ],
    pricingOrigin: 'Delhi',
    pricingDestination: 'Mathura',
  },
];

export function getTourPackageBySlug(slug: string): TourPackageRecord | undefined {
  return TOUR_PACKAGES_DATA.find((pkg) => pkg.slug === slug);
}

export function getAllTourPackageSlugs(): string[] {
  return TOUR_PACKAGES_DATA.map((pkg) => pkg.slug);
}

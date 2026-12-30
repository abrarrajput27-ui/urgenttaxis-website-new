import { getPublicSupabaseClient } from '@/lib/supabase/static-public';
import { constructMetadata, SITE_CONFIG } from '@/lib/seo';
import PublicBreadcrumbs from '@/components/public/Breadcrumbs';
import PublicFareWidget from '@/components/public/PublicFareWidget';
import {
  FALLBACK_CATEGORIES,
  FALLBACK_LOCATIONS,
  FALLBACK_ROUTES,
  FALLBACK_PACKAGES,
  withTimeout,
} from '@/lib/data/fallback-data';
import VehicleImage from '@/components/public/VehicleImage';
import Link from 'next/link';
import PageFAQSection from '@/components/public/PageFAQSection';
import { generateWhatsAppLink } from '@/lib/whatsapp';
import { AIRPORT_ROUTES_DATA } from '@/lib/data/airport-routes-data';

export const revalidate = 3600; // Static Edge Caching with 1-Hour ISR (TTFB < 50ms)

export const metadata = {
  ...constructMetadata({
    title: 'Delhi IGI Airport Taxi Transfers – Ghaziabad & Noida',
    description: 'Book 24/7 Delhi IGI Airport (T1, T2, T3) & Noida Airport taxi transfers from Ghaziabad, Indirapuram & Noida. Fixed fares & flight tracking. Book now!',
    canonicalPath: '/airport-transfers',
  }),
  title: {
    absolute: 'Delhi IGI Airport Taxi Transfers – Ghaziabad & Noida | Urgent Taxis',
  },
};

export default async function AirportTransfersPage() {
  let categories = FALLBACK_CATEGORIES;
  let routes = FALLBACK_ROUTES;
  let locations = FALLBACK_LOCATIONS;
  let localPackages = FALLBACK_PACKAGES;

  try {
    const supabase = getPublicSupabaseClient();
    const [catRes, routeRes, locRes, pkgRes] = await Promise.all([
      withTimeout(
        supabase.from('vehicle_categories').select('*').eq('is_active', true).order('display_order', { ascending: true }),
        2000,
        { data: null }
      ),
      withTimeout(
        supabase.from('routes').select('*, origin:locations!routes_origin_location_id_fkey(*), destination:locations!routes_destination_location_id_fkey(*)').eq('is_active', true),
        2000,
        { data: null }
      ),
      withTimeout(
        supabase.from('locations').select('*').eq('is_active', true).order('name', { ascending: true }),
        2000,
        { data: null }
      ),
      withTimeout(
        supabase.from('pricing_local_packages').select('*').eq('is_active', true),
        2000,
        { data: null }
      ),
    ]);

    if (catRes?.data && catRes.data.length > 0) categories = catRes.data;
    if (routeRes?.data && routeRes.data.length > 0) routes = routeRes.data;
    if (locRes?.data && locRes.data.length > 0) locations = locRes.data;
    if (pkgRes?.data && pkgRes.data.length > 0) localPackages = pkgRes.data;
  } catch (err) {
    console.warn('Supabase fetch failed on AirportTransfersPage, using fallback data:', err);
  }

  // Filter airport and city locations
  const airportLocations = locations?.filter((l) => l.location_type === 'airport') || [];

  const breadcrumbItems = [
    { label: 'Home', href: '/' },
    { label: 'Airport Transfers' },
  ];

  const visibleFaqs = [
    {
      question: 'How do airport transfer pickups work at IGI Airport Delhi?',
      answer: 'Our driver tracks your flight status and coordinates arrival pickup at IGI Airport Terminal 1, Terminal 2, or Terminal 3. Doorstep drop service is provided directly to your destination in Ghaziabad, Noida, or Delhi NCR.',
    },
    {
      question: 'Are airport entry fees and toll charges included in the fare?',
      answer: 'Applicable highway tolls and state/border taxes are itemized clearly in your quotation; airport terminal parking charges, if any, are payable at actuals unless specified.',
    },
    {
      question: 'What happens if my flight is delayed?',
      answer: 'Since flight details are shared prior to travel, our dispatch team monitors flight delays to adjust chauffeur arrival timing accordingly.',
    },
    {
      question: 'How early should I leave Ghaziabad, Indirapuram, or Noida for IGI Airport?',
      answer: 'From Indirapuram, Vaishali, or Kaushambi allow 50–65 minutes for Terminal 3; from central Ghaziabad, Vasundhara, or Raj Nagar Extension allow 60–75 minutes; and from Noida allow 55–80 minutes depending on peak traffic.',
    },
    {
      question: 'Are 24/7 early-morning and late-night airport cabs available?',
      answer: 'Yes. Urgent Taxis operates 24×7 including 2 AM–5 AM flight departures and arrivals across Ghaziabad, Indirapuram, Noida, Greater Noida, and Delhi NCR with verified commercial chauffeurs.',
    },
    {
      question: 'How do I confirm my airport taxi booking and pay?',
      answer: 'Confirm your ride via call (+91 7310651940), WhatsApp (+91 8595066033), or online with a 30% booking token. Pay the remaining 70% balance to the driver via cash or UPI.',
    },
  ];


  const pageSchema = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Delhi IGI Airport Taxi & Transfer Service | Urgent Taxis',
    provider: { '@type': 'LocalBusiness', name: 'Urgent Taxis', url: 'https://urgenttaxis.com' },
    url: 'https://urgenttaxis.com/airport-transfers',
  };

  return (
    <div className="pb-16 bg-slate-50 min-h-screen text-slate-900">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(pageSchema) }} />
      {/* 1. Breadcrumbs */}
      <div className="bg-white border-b border-slate-100">
        <PublicBreadcrumbs items={breadcrumbItems} />
      </div>


      {/* 2. Hero Section */}
      <section className="py-10 sm:py-14 md:py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto text-center space-y-4">
        <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-brand-green/10 text-brand-green border border-brand-green/20 text-xs font-bold shadow-sm">
          Punctual Airport & Railway Cabs
        </span>
        <h1 className="text-4xl sm:text-5xl md:text-6xl font-black text-brand-blue tracking-tight leading-tight">
          Delhi IGI Airport Taxi Transfers – Ghaziabad, Noida &amp; NCR
        </h1>
        <p className="text-sm sm:text-base md:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed font-medium">
          Reliable pickup and drop services for IGI Airport Delhi (T3/T1) and Noida International Airport with guaranteed clean vehicles and transparent zone pricing.
        </p>
      </section>

      {/* 3. Supported Airport Locations & 4. Fare Calculator Widget */}
      <section className="py-10 sm:py-14 md:py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        {/* Airport Info Card */}
        <div className="bg-white border border-slate-200 p-8 rounded-3xl space-y-6 lg:col-span-1 shadow-sm">
          <h2 className="text-xl font-black text-slate-900 border-b border-slate-100 pb-4">Supported Airport Hubs</h2>
          <div className="space-y-4 text-sm">
            {airportLocations.length > 0 ? (
              airportLocations.map((loc) => (
                <div key={loc.id} className="p-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-1.5 hover:shadow-md transition-shadow">
                  <span className="font-black text-brand-blue block text-base">{loc.name}</span>
                  <span className="text-slate-500 block font-medium">{loc.city}, {loc.state}</span>
                </div>
              ))
            ) : (
              <p className="text-slate-500 font-medium">IGI Airport Delhi T3/T1 & Noida International Airport.</p>
            )}
          </div>

          <div className="pt-4 mt-2 border-t border-slate-100 text-sm text-slate-600 leading-relaxed font-medium">
            <p className="font-bold text-slate-900 mb-2">Pickup Procedure:</p>
            <p>Driver contact details and vehicle numbers are dispatched 2 hours prior to flight arrival.</p>
          </div>
        </div>

        {/* Fare Search Widget */}
        <div className="lg:col-span-2">
          <PublicFareWidget
            localPackages={localPackages || []}
            categories={categories || []}
            routes={routes || []}
            locations={locations || []}
            initialServiceType="airport_transfer"
          />
        </div>
      </section>

      {/* 5. Vehicle Options */}
      <section className="py-10 sm:py-14 md:py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-slate-100">
        <div className="text-center space-y-3 mb-4">
          <h2 className="text-3xl font-black text-slate-900">Airport Fleet Categories</h2>
          <p className="text-sm text-slate-500 font-medium">Select suitable vehicle sizes based on passenger and luggage count.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {categories?.map((cat) => (
            <div key={cat.id} className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm flex flex-col justify-between hover:shadow-xl hover:-translate-y-1 transition-all duration-300">
              <div className="h-48 relative bg-white border-b border-slate-100 p-4 flex items-center justify-center">
                <VehicleImage
                  categoryImageUrl={cat.image_url}
                  alt={`${cat.name} airport transfer taxi`}
                  className="w-full h-full object-contain mix-blend-multiply"
                />
              </div>
              <div className="p-8 space-y-4 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="text-2xl font-black text-brand-blue">{cat.name}</h3>
                  <p className="text-sm text-slate-600 mt-2 font-medium leading-relaxed">{cat.description}</p>
                </div>
                <div className="pt-4 mt-2 border-t border-slate-100 flex items-center justify-between text-sm text-slate-600 font-bold">
                  <span>Capacity: {cat.max_passengers || 4} Pax</span>
                  <Link href={`/fleet/${cat.slug || cat.id}`} className="text-brand-blue hover:text-brand-blue-light transition-colors">
                    View Fleet →
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 6. Included vs Excluded Charges */}
      <section className="py-10 sm:py-14 md:py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="bg-white border border-emerald-100 p-8 rounded-3xl space-y-4 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">✓</div>
          <h3 className="text-xl font-black text-brand-green relative z-10">Included in Airport Base Fare</h3>
          <ul className="text-sm text-slate-600 space-y-3 font-medium relative z-10">
            <li className="flex gap-2"><span className="text-brand-green">✓</span> Vehicle fuel charges for the transfer zone distance</li>
            <li className="flex gap-2"><span className="text-brand-green">✓</span> Driver allowance for transfer duration</li>
            <li className="flex gap-2"><span className="text-brand-green">✓</span> Doorstep pickup or airport terminal meeting point</li>
          </ul>
        </div>

        <div className="bg-white border border-slate-200 p-8 rounded-3xl space-y-4 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">ℹ️</div>
          <h3 className="text-xl font-black text-brand-blue relative z-10">Excluded / Payable at Actuals</h3>
          <ul className="text-sm text-slate-600 space-y-3 font-medium relative z-10">
            <li className="flex gap-2"><span className="text-slate-400 font-bold">ℹ</span> Airport terminal parking fees</li>
            <li className="flex gap-2"><span className="text-slate-400 font-bold">ℹ</span> MCD / State toll entry taxes</li>
            <li className="flex gap-2"><span className="text-slate-400 font-bold">ℹ</span> Extra wait time beyond included complimentary window</li>
          </ul>
        </div>
      </section>

      {/* Popular Airport Outstation Routes */}
      <section className="py-10 sm:py-14 md:py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-slate-100 space-y-8">
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-4">
          <h2 className="text-xl sm:text-2xl font-black text-brand-blue flex items-center gap-2">
            <span>🚕</span> City ↔ Delhi IGI Airport Transfer Pages
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            Dedicated doorstep pickup &amp; drop guides with fixed fares, recommended routes, and timing estimates:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
            {Object.values(AIRPORT_ROUTES_DATA).map((ar) => (
              <Link
                key={ar.slug}
                href={`/airport-transfers/${ar.slug}`}
                className="p-3.5 rounded-xl border border-slate-200 hover:border-brand-green bg-slate-50 hover:bg-emerald-50/40 transition-all group flex items-center justify-between gap-2"
              >
                <span className="font-bold text-slate-800 group-hover:text-brand-blue text-xs sm:text-sm">
                  {ar.title.replace(/\s*\(IGI[^)]*\)/i, '').replace(/\s*—.*$/, '')}
                </span>
                <span className="text-xs font-bold text-brand-green shrink-0">→</span>
              </Link>
            ))}
          </div>
          <div className="flex flex-wrap gap-2.5 pt-2 text-xs font-semibold">
            <Link href="/taxi-service" className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
              Ghaziabad Taxi Service →
            </Link>
            <Link href="/taxi-service/indirapuram" className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
              Indirapuram Taxi Service →
            </Link>
            <Link href="/taxi-service/vasundhara" className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
              Vasundhara Taxi Service →
            </Link>
            <Link href="/routes" className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
              Outstation Routes →
            </Link>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-4">
          <h2 className="text-xl sm:text-2xl font-black text-brand-blue flex items-center gap-2">
            <span>✈️</span> Direct Airport Outstation Taxi Corridors
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            Pre-book confirmed highway cabs directly from Delhi IGI Airport (T1, T2, T3) or Noida International Airport:
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 pt-2">
            {[
              { name: 'Delhi Airport to Haldwani Taxi', slug: 'delhi-airport-to-haldwani-taxi', fare: '₹3,999' },
              { name: 'Delhi Airport to Dehradun Taxi', slug: 'delhi-airport-to-dehradun-taxi', fare: '₹3,499' },
              { name: 'Delhi Airport to Haridwar Taxi', slug: 'delhi-airport-to-haridwar-taxi', fare: '₹2,999' },
              { name: 'Delhi Airport to Rishikesh Taxi', slug: 'delhi-airport-to-rishikesh-taxi', fare: '₹3,299' },
              { name: 'Delhi Airport to Agra Taxi', slug: 'delhi-airport-to-agra-taxi', fare: '₹3,499' },
              { name: 'Delhi Airport to Jaipur Taxi', slug: 'delhi-airport-to-jaipur-taxi', fare: '₹3,499' },
              { name: 'Delhi Airport to Chandigarh Taxi', slug: 'delhi-airport-to-chandigarh-taxi', fare: '₹3,499' },
              { name: 'Delhi Airport to Nainital Taxi', slug: 'delhi-to-nainital-taxi', fare: '₹4,999' },
            ].map((route) => (
              <Link
                key={route.slug}
                href={`/routes/${route.slug}`}
                className="p-3 rounded-xl border border-slate-200 hover:border-brand-blue bg-slate-50 hover:bg-blue-50/50 transition-all group flex flex-col justify-between"
              >
                <span className="font-bold text-slate-800 group-hover:text-brand-blue text-xs sm:text-sm">
                  {route.name}
                </span>
                <span className="text-[11px] font-semibold text-brand-green mt-1">
                  Starting {route.fare}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 7. Visible FAQs */}

      <section className="py-10 sm:py-14 md:py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-slate-100">

        <PageFAQSection

          faqs={visibleFaqs}

          title="Airport Taxi Frequently Asked Questions"

          subtitle="Clear answers about flight delay tracking, airport parking, terminal pickups, and transparent fares."

          twoColumnLayout={true}

          includeSchema={true}

        />

      </section>



      {/* 8. Final CTA */}
      <section className="py-10 sm:py-14 md:py-16 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto text-center border-t border-slate-100">
        <div className="bg-[#0a1128] border border-white/10 rounded-3xl p-10 space-y-8 shadow-2xl relative overflow-hidden">
          {/* Authentic Dotted Pattern matching Footer & Master Theme */}
          <div className="absolute inset-0 opacity-20 bg-[radial-gradient(#38bdf8_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none rounded-3xl" />
          <h2 className="text-3xl sm:text-4xl font-black text-white relative z-10">
            Need an Airport Pick Up or Drop Cab?
          </h2>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 relative z-10">
            <a
              href={`tel:${SITE_CONFIG.phoneRaw}`}
              className="w-full sm:w-auto bg-white hover:bg-slate-50 text-brand-blue font-black text-sm px-8 py-4 rounded-xl transition-all shadow-lg"
            >
              Call {SITE_CONFIG.phone}
            </a>
            <a
              href={generateWhatsAppLink({ tripType: 'Airport Transfer', customMessage: 'Hello Urgent Taxis! I want to check airport cab availability, terminal pickup, and fixed fare quote.' })}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto bg-brand-green hover:bg-brand-green-hover text-white font-black text-sm px-8 py-4 rounded-xl transition-all shadow-lg"
            >
              WhatsApp Us
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}

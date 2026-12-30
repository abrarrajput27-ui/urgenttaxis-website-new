import Image from 'next/image';
import Link from 'next/link';
import { constructMetadata, generateLocalBusinessSchema, SITE_CONFIG } from '@/lib/seo';
import { generateWhatsAppLink } from '@/lib/whatsapp';
import PublicBreadcrumbs from '@/components/public/Breadcrumbs';
import PageFAQSection from '@/components/public/PageFAQSection';
import { TOUR_PACKAGES_DATA, getTourPackageVehicleOptions } from '@/lib/data/tour-packages-data';

export const metadata = constructMetadata({
  title: 'Taxi Tour Packages from Delhi NCR & Ghaziabad',
  description:
    'Book private cab and Tempo Traveller tours from Delhi NCR to Haridwar, Rishikesh, Mussoorie, Nainital, Jim Corbett, Jaipur and Shimla-Manali.',
  canonicalPath: '/tour-packages',
});

export const revalidate = 3600;

const LISTING_FAQS = [
  {
    question: 'Do Urgent Taxis tour packages include hotels, meals, or safari permits?',
    answer:
      'No. All Urgent Taxis packages are dedicated private cab + chauffeur transport packages so families and groups can choose their preferred hotels, resorts, and activities without hidden package markups.',
  },
  {
    question: 'How is multi-day round-trip cab pricing calculated?',
    answer:
      'Multi-day tour cabs use our transparent Central Fare Engine rule: MAX(Actual Total Round-Trip KM, Trip Days × 250 KM) × Vehicle Per-KM Rate + Daily Driver Allowance, plus 5% GST and applicable weekend or Christmas–New Year surge.',
  },
  {
    question: 'Can we book a Tempo Traveller or Innova Crysta for December 2026 family holidays?',
    answer:
      'Yes. Every itinerary is available in AC Sedan, 6-seater Ertiga/MPV, Innova Crysta, and 12-seater Tempo Traveller with doorstep pickup across Delhi, Ghaziabad, Noida, Gurugram, Faridabad & IGI Airport.',
  },
  {
    question: 'Are highway tolls, state entry taxes, and hill parking included in the starting fare?',
    answer:
      'No. FASTag tolls, Uttarakhand/Himachal/Rajasthan state border or green taxes, and local sightseeing parking are paid at actuals during the trip.',
  },
];

export default function TourPackagesPage() {
  const localBusinessSchema = generateLocalBusinessSchema();
  const breadcrumbItems = [
    { label: 'Home', href: '/' },
    { label: 'Tour Packages' },
  ];

  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Urgent Taxis Private Cab Tour Packages from Delhi NCR',
    itemListElement: TOUR_PACKAGES_DATA.map((pkg, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      url: `${SITE_CONFIG.domain}/tour-packages/${pkg.slug}`,
      name: pkg.title,
    })),
  };

  return (
    <div className="pb-16 bg-slate-50 min-h-screen text-slate-900">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }}
      />
      <div className="bg-white border-b border-slate-100">
        <PublicBreadcrumbs items={breadcrumbItems} />
      </div>

      {/* Hero Section */}
      <section className="py-10 sm:py-14 md:py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto text-center space-y-4">
        <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-brand-green/10 text-brand-green border border-brand-green/20 text-xs font-bold shadow-sm">
          December 2026 &amp; Christmas–New Year Private Cab Circuits
        </span>
        <h1 className="text-4xl sm:text-5xl font-black text-brand-blue tracking-tight">
          Private Cab Tour Packages from Delhi NCR
        </h1>
        <p className="text-sm sm:text-base md:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed font-medium">
          Hire a dedicated AC Sedan, Ertiga, Innova Crysta, or Tempo Traveller with an experienced hill &amp; highway chauffeur. Transparent 250 km/day cab-only pricing — zero forced hotel or group markups.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2 text-xs font-semibold text-slate-700">
          <span className="px-3 py-1.5 rounded-full bg-white border border-slate-200">Doorstep NCR Pickup</span>
          <span className="px-3 py-1.5 rounded-full bg-white border border-slate-200">250 KM/Day Transparent Billing</span>
          <span className="px-3 py-1.5 rounded-full bg-white border border-slate-200">30% Advance / 70% Balance</span>
          <span className="px-3 py-1.5 rounded-full bg-white border border-slate-200">Private Family &amp; Group Travel</span>
        </div>
      </section>

      {/* Packages Grid */}
      <section className="px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {TOUR_PACKAGES_DATA.map((pkg) => {
            const vehicles = getTourPackageVehicleOptions(pkg);
            const sedanOption = vehicles[0];
            return (
              <article
                key={pkg.slug}
                className="bg-white border border-slate-200/90 rounded-3xl overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col"
              >
                <Link href={`/tour-packages/${pkg.slug}`} className="relative block aspect-[16/10] w-full bg-slate-100 overflow-hidden">
                  <Image
                    src={pkg.image}
                    alt={pkg.imageAlt}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                    className="object-cover"
                  />
                  <span className="absolute top-3 left-3 bg-brand-blue/90 text-white text-[11px] font-bold px-3 py-1 rounded-full">
                    {pkg.durationLabel}
                  </span>
                  <span className="absolute top-3 right-3 bg-white/95 text-brand-green text-[11px] font-bold px-3 py-1 rounded-full shadow-sm">
                    {pkg.category}
                  </span>
                </Link>

                <div className="p-6 flex flex-col flex-1 justify-between space-y-5">
                  <div className="space-y-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-brand-green">
                      {pkg.seasonalTag}
                    </p>
                    <h2 className="text-xl font-black text-brand-blue leading-snug">
                      <Link href={`/tour-packages/${pkg.slug}`} className="hover:underline">
                        {pkg.shortTitle}
                      </Link>
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
                      {pkg.excerpt}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {pkg.destinationsCovered.slice(0, 4).map((place) => (
                        <span
                          key={place}
                          className="text-[11px] font-medium bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full"
                        >
                          {place}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold text-slate-500 block">
                          {pkg.routeVerificationStatus === 'VERIFIED'
                            ? 'Indicative Sedan Cab Estimate (Base Date)'
                            : 'Indicative Estimate (Confirm on WhatsApp)'}
                        </span>
                        <span className="text-2xl font-black text-brand-blue">
                          ₹{sedanOption.startingFareInr.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[11px] text-slate-500 ml-1">+ 5% GST &amp; tolls</span>
                      </div>
                      <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg shrink-0">
                        ~{pkg.approxTotalKm} km ref.
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <Link
                        href={`/tour-packages/${pkg.slug}`}
                        className="text-center bg-brand-blue hover:bg-brand-blue/90 text-white font-bold text-xs px-4 py-3 rounded-xl transition-colors"
                      >
                        {pkg.routeVerificationStatus === 'VERIFIED' ? 'View Itinerary & Fares' : 'View Itinerary & Note'}
                      </Link>
                      <a
                        href={generateWhatsAppLink(SITE_CONFIG.whatsapp, {
                          tripType: 'Tour Package',
                          pickup: 'Delhi NCR',
                          drop: pkg.shortTitle,
                          customMessage: `Hello Urgent Taxis! 👋\n\nI want to enquire about the *${pkg.title}* (${pkg.durationLabel}). Please share exact date-wise availability and quote.`,
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-center bg-brand-green hover:bg-brand-green-hover text-white font-bold text-xs px-4 py-3 rounded-xl transition-colors"
                      >
                        WhatsApp Quote
                      </a>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Custom Tour CTA */}
        <div className="text-center bg-white border border-brand-blue/10 p-8 sm:p-10 rounded-3xl max-w-3xl mx-auto space-y-4 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-brand-blue to-brand-green" />
          <h2 className="text-2xl font-black text-brand-blue">Need a Custom December / New Year Itinerary?</h2>
          <p className="text-sm text-slate-600 font-medium leading-relaxed">
            Want to combine Nainital + Jim Corbett, extend Shimla–Manali to Kasol, or start from Ghaziabad, Noida, or IGI Airport? Share your dates and group size on WhatsApp for an instant Central Fare Engine quotation.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <a
              href={generateWhatsAppLink(SITE_CONFIG.whatsapp, {
                tripType: 'Tour Package',
                customMessage:
                  'Hello Urgent Taxis! 👋\n\nI would like to plan a *Custom Multi-Day Cab Tour Package* from Delhi NCR. Please assist with vehicle options and fare.',
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block bg-brand-green hover:bg-brand-green-hover text-white font-black text-sm px-8 py-4 rounded-xl transition-all shadow-md"
            >
              Enquire Custom Package
            </a>
            <Link
              href="/cabs"
              className="inline-block bg-slate-100 hover:bg-slate-200 text-brand-blue font-bold text-sm px-6 py-4 rounded-xl transition-colors"
            >
              Calculate Custom Round-Trip Fare
            </Link>
          </div>
        </div>

        {/* FAQs */}
        <PageFAQSection
          faqs={LISTING_FAQS}
          title="Tour Package & Multi-Day Cab FAQs"
          subtitle="Clear answers on cab-only inclusions, 250 km/day billing, tolls, and December 2026 bookings"
        />
      </section>
    </div>
  );
}

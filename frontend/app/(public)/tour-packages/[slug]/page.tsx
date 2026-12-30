import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { constructMetadata, generateLocalBusinessSchema, SITE_CONFIG } from '@/lib/seo';
import { generateWhatsAppLink } from '@/lib/whatsapp';
import PublicBreadcrumbs from '@/components/public/Breadcrumbs';
import PageFAQSection from '@/components/public/PageFAQSection';
import {
  TOUR_PACKAGES_DATA,
  getAllTourPackageSlugs,
  getTourPackageBySlug,
  getTourPackageVehicleOptions,
} from '@/lib/data/tour-packages-data';

export const revalidate = 3600;

export function generateStaticParams() {
  return getAllTourPackageSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const pkg = getTourPackageBySlug(slug);
  if (!pkg) {
    return constructMetadata({
      title: 'Tour Package Not Found | Urgent Taxis',
      description: 'Requested tour package could not be found.',
      canonicalPath: '/tour-packages',
    });
  }

  return constructMetadata({
    title: pkg.metaTitle,
    description: pkg.metaDescription,
    canonicalPath: `/tour-packages/${pkg.slug}`,
    ogImage: pkg.image,
  });
}

export default async function TourPackageDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const pkg = getTourPackageBySlug(slug);
  if (!pkg) {
    notFound();
  }

  const vehicleOptions = getTourPackageVehicleOptions(pkg);
  const startingSedan = vehicleOptions[0];
  const otherPackages = TOUR_PACKAGES_DATA.filter((item) => item.slug !== pkg.slug).slice(0, 3);

  const isVerifiedRoute = pkg.routeVerificationStatus === 'VERIFIED';
  const localBusinessSchema = generateLocalBusinessSchema();
  const touristTripSchema = {
    '@context': 'https://schema.org',
    '@type': 'TouristTrip',
    name: pkg.title,
    description: pkg.metaDescription,
    touristType: pkg.bestFor,
    itinerary: {
      '@type': 'ItemList',
      numberOfItems: pkg.itinerary.length,
      itemListElement: pkg.itinerary.map((day) => ({
        '@type': 'ListItem',
        position: day.day,
        name: day.title,
        description: day.description,
      })),
    },
    ...(isVerifiedRoute
      ? {
          offers: {
            '@type': 'Offer',
            priceCurrency: 'INR',
            price: startingSedan.startingFareInr,
            availability: 'https://schema.org/InStock',
            url: `${SITE_CONFIG.domain}/tour-packages/${pkg.slug}`,
          },
        }
      : {}),
    provider: {
      '@type': 'LocalBusiness',
      name: SITE_CONFIG.name,
      url: SITE_CONFIG.domain,
      telephone: SITE_CONFIG.phone,
    },
  };

  const breadcrumbItems = [
    { label: 'Home', href: '/' },
    { label: 'Tour Packages', href: '/tour-packages' },
    { label: pkg.shortTitle },
  ];

  const bookCabsHref = `/cabs?pickup=${encodeURIComponent(pkg.pricingOrigin)}&drop=${encodeURIComponent(
    pkg.pricingDestination
  )}&serviceType=round_trip`;

  return (
    <div className="pb-16 bg-slate-50 min-h-screen text-slate-900">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(touristTripSchema) }}
      />
      <div className="bg-white border-b border-slate-100">
        <PublicBreadcrumbs items={breadcrumbItems} />
      </div>

      <article className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 space-y-10">
        {/* Back Link */}
        <div>
          <Link
            href="/tour-packages"
            className="inline-flex items-center gap-2 text-xs font-bold text-brand-blue hover:underline"
          >
            ← Back to All Tour Packages
          </Link>
        </div>

        {/* Hero Card */}
        <header className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm grid grid-cols-1 lg:grid-cols-12">
          <div className="relative aspect-[16/10] lg:aspect-auto lg:col-span-5 min-h-[260px] bg-slate-100">
            <Image
              src={pkg.image}
              alt={pkg.imageAlt}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 42vw"
              className="object-cover"
            />
          </div>

          <div className="p-6 sm:p-8 lg:col-span-7 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-brand-green/10 text-brand-green text-xs font-bold">
                  {pkg.durationLabel}
                </span>
                <span className="px-3 py-1 rounded-full bg-brand-blue/10 text-brand-blue text-xs font-bold">
                  {pkg.seasonalTag}
                </span>
                <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
                  ~{pkg.approxTotalKm} km loop
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-black text-brand-blue tracking-tight leading-tight">
                {pkg.title}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">{pkg.overview}</p>
            </div>

            <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-xs font-semibold text-slate-500 block">
                  {isVerifiedRoute
                    ? 'Indicative AC Sedan Cab Estimate (Transport Only, Base Date)'
                    : 'Indicative 250 km/day Estimate (Exact Fare Confirmed on WhatsApp)'}
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-black text-brand-blue">
                    ₹{startingSedan.startingFareInr.toLocaleString('en-IN')}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    + 5% GST &amp; actual tolls/state tax
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <a
                  href={generateWhatsAppLink(SITE_CONFIG.whatsapp, {
                    tripType: 'Tour Package',
                    pickup: pkg.pricingOrigin,
                    drop: pkg.pricingDestination,
                    customMessage: `Hello Urgent Taxis! 👋\n\nI want to book or get exact date-wise pricing for *${pkg.title}* (${pkg.durationLabel}).`,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-brand-green hover:bg-brand-green-hover text-white font-black text-xs sm:text-sm px-5 py-3.5 rounded-xl transition-colors shadow-sm"
                >
                  WhatsApp Exact Quote
                </a>
                {isVerifiedRoute && (
                  <Link
                    href={bookCabsHref}
                    className="bg-brand-blue hover:bg-brand-blue/90 text-white font-bold text-xs sm:text-sm px-5 py-3.5 rounded-xl transition-colors"
                  >
                    Check Live Date Fare
                  </Link>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Key Facts & Destinations */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 space-y-4 shadow-sm">
            <h2 className="text-xl font-black text-brand-blue">Package Highlights</h2>
            <ul className="space-y-2.5 text-sm text-slate-700">
              {pkg.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span className="text-brand-green font-black mt-0.5">✓</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 space-y-4 shadow-sm">
            <h2 className="text-xl font-black text-brand-blue">Pickup Hubs &amp; Covered Places</h2>
            <div className="space-y-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Doorstep Pickup Available From
                </p>
                <div className="flex flex-wrap gap-2">
                  {pkg.originHubs.map((hub) => (
                    <span
                      key={hub}
                      className="text-xs font-semibold bg-brand-blue/5 text-brand-blue border border-brand-blue/15 px-3 py-1 rounded-full"
                    >
                      {hub}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Key Stops &amp; Sightseeing Spots
                </p>
                <div className="flex flex-wrap gap-2">
                  {pkg.destinationsCovered.map((spot) => (
                    <span
                      key={spot}
                      className="text-xs font-medium bg-slate-100 text-slate-700 px-3 py-1 rounded-full"
                    >
                      {spot}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Route Distance & Fare Transparency Notice */}
        <section
          className={`rounded-3xl p-5 sm:p-6 border text-xs sm:text-sm ${
            isVerifiedRoute
              ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
              : 'bg-amber-50/70 border-amber-200 text-amber-950'
          }`}
        >
          <p className="font-bold mb-1">
            {isVerifiedRoute
              ? 'Route Ledger Status: Intercity Reference Legs Verified (City-Centre Estimates)'
              : 'Route Ledger Status: WhatsApp Quotation Required for Final Fare'}
          </p>
          <p className="leading-relaxed opacity-90">{pkg.routeVerificationNote}</p>
        </section>

        {/* Vehicle Fare Options Table */}
        <section className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-5 shadow-sm">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-black text-brand-blue">
              Private Cab Options &amp; Central Fare Estimates ({pkg.durationLabel})
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Indicative calculation using Urgent Taxis’ 250 km/day round-trip formula (minimum {pkg.days * 250} km for{' '}
              {pkg.days} days) + daily driver allowance, 5% GST, and 30% advance / 70% driver balance policy. Round-trip tolls, state/border taxes, and parking are excluded and paid at actuals.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-3 pr-4 font-bold">Vehicle Category</th>
                  <th className="py-3 px-4 font-bold">Capacity &amp; Luggage</th>
                  <th className="py-3 px-4 font-bold">Min. Billable KM</th>
                  <th className="py-3 px-4 font-bold">Base Rate</th>
                  <th className="py-3 px-4 font-bold">30% / 70% Split</th>
                  <th className="py-3 pl-4 font-bold text-right">Indicative Cab Fare</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vehicleOptions.map((opt) => (
                  <tr key={opt.category} className="hover:bg-slate-50/70">
                    <td className="py-4 pr-4 font-bold text-brand-blue">{opt.label}</td>
                    <td className="py-4 px-4 text-slate-600">
                      <span className="block font-medium text-slate-800">{opt.seats}</span>
                      <span className="text-xs text-slate-500">{opt.luggage}</span>
                    </td>
                    <td className="py-4 px-4 text-slate-700 font-medium">{opt.billableKm} km</td>
                    <td className="py-4 px-4 text-slate-700 font-medium">₹{opt.perKmRateInr}/km</td>
                    <td className="py-4 px-4 text-xs text-slate-600">
                      <span className="block font-semibold text-slate-800">
                        Adv: ₹{opt.advance30Inr.toLocaleString('en-IN')}
                      </span>
                      <span>Bal: ₹{opt.balance70Inr.toLocaleString('en-IN')}</span>
                    </td>
                    <td className="py-4 pl-4 text-right">
                      <span className="font-black text-lg text-brand-blue block">
                        ₹{opt.startingFareInr.toLocaleString('en-IN')}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        + ₹{opt.gstInr.toLocaleString('en-IN')} GST (5%)
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Day-Wise Itinerary */}
        <section className="space-y-4">
          <h2 className="text-2xl font-black text-brand-blue">Day-Wise Suggested Cab Itinerary</h2>
          <div className="space-y-4">
            {pkg.itinerary.map((day) => (
              <div
                key={day.day}
                className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-2.5"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="px-3 py-1 rounded-full bg-brand-blue text-white text-xs font-black">
                    Day {day.day}
                  </span>
                  <h3 className="text-lg font-black text-slate-900">{day.title}</h3>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">{day.description}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {day.highlights.map((h) => (
                    <span
                      key={h}
                      className="text-[11px] font-semibold bg-brand-green/10 text-brand-green px-2.5 py-0.5 rounded-full"
                    >
                      {h}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Inclusions, Exclusions & Winter Tips */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-emerald-200 rounded-3xl p-6 space-y-3 shadow-sm">
            <h2 className="text-lg font-black text-brand-green">What Is Included (Transport Only)</h2>
            <ul className="space-y-2 text-sm text-slate-700">
              {pkg.inclusions.map((inc) => (
                <li key={inc} className="flex items-start gap-2">
                  <span className="text-brand-green font-black">✓</span>
                  <span>{inc}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white border border-slate-200 rounded-3xl p-6 space-y-3 shadow-sm">
            <h2 className="text-lg font-black text-brand-blue">What Is Excluded / Paid Separately</h2>
            <ul className="space-y-2 text-sm text-slate-700">
              {pkg.exclusions.map((exc) => (
                <li key={exc} className="flex items-start gap-2">
                  <span className="text-slate-400 font-black">•</span>
                  <span>{exc}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="bg-amber-50/70 border border-amber-200 rounded-3xl p-6 space-y-2.5">
          <h2 className="text-lg font-black text-amber-900">December 2026 &amp; Winter Travel Tips</h2>
          <ul className="space-y-1.5 text-sm text-amber-900/90">
            {pkg.winterTravelTips.map((tip) => (
              <li key={tip}>• {tip}</li>
            ))}
          </ul>
        </section>

        {/* Related Routes & Blogs */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 space-y-3 shadow-sm">
            <h2 className="text-lg font-black text-brand-blue">Related Point-to-Point Taxi Routes</h2>
            <div className="flex flex-wrap gap-2">
              {pkg.relatedRoutes.map((route) => (
                <Link
                  key={route.href}
                  href={route.href}
                  className="text-xs font-bold bg-slate-100 hover:bg-brand-blue hover:text-white text-brand-blue px-3.5 py-2 rounded-xl transition-colors"
                >
                  {route.label} →
                </Link>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-3xl p-6 space-y-3 shadow-sm">
            <h2 className="text-lg font-black text-brand-blue">Helpful Travel Guides</h2>
            <div className="flex flex-col gap-2">
              {pkg.relatedBlogs.map((blog) => (
                <Link
                  key={blog.href}
                  href={blog.href}
                  className="text-sm font-bold text-brand-green hover:underline"
                >
                  {blog.label} →
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* FAQs */}
        <PageFAQSection
          faqs={pkg.faqs}
          title={`${pkg.shortTitle} FAQs`}
          subtitle="Transparent cab booking & December 2026 travel details"
        />

        {/* Other Packages */}
        <section className="space-y-4">
          <h2 className="text-2xl font-black text-brand-blue">Explore More Tour Packages</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {otherPackages.map((other) => (
              <Link
                key={other.slug}
                href={`/tour-packages/${other.slug}`}
                className="bg-white border border-slate-200 rounded-2xl p-4 hover:border-brand-blue/40 transition-colors shadow-sm space-y-1.5"
              >
                <span className="text-[11px] font-bold text-brand-green">{other.durationLabel}</span>
                <h3 className="font-bold text-brand-blue text-sm">{other.shortTitle}</h3>
                <p className="text-xs text-slate-500 line-clamp-2">{other.excerpt}</p>
              </Link>
            ))}
          </div>
        </section>
      </article>
    </div>
  );
}

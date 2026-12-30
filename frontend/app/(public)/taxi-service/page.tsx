import { Metadata } from 'next';
import Link from 'next/link';
import { LOCALITIES_DATA } from '@/lib/data/localities-data';
import { BUSINESS_CONFIG } from '@/lib/config';
import PublicBreadcrumbs from '@/components/public/Breadcrumbs';
import PageFAQSection from '@/components/public/PageFAQSection';
import { Phone, MessageSquare, MapPin, Shield, CheckCircle2, Clock, ArrowRight, Car, Building2, Plane } from 'lucide-react';

export const metadata: Metadata = {
  title: {
    absolute: 'Taxi Service in Ghaziabad | Local & Outstation Cabs – Urgent Taxis',
  },
  description: 'Need a reliable taxi service in Ghaziabad? Book local rentals, airport transfers, outstation cabs & Tempo Travellers with Urgent Taxis. Get a fare today!',
  alternates: {
    canonical: `${BUSINESS_CONFIG.canonicalDomain}/taxi-service`,
  },
  openGraph: {
    title: 'Taxi Service in Ghaziabad | Local & Outstation Cabs – Urgent Taxis',
    description: 'Need a reliable taxi service in Ghaziabad? Book local rentals, airport transfers, outstation cabs & Tempo Travellers with Urgent Taxis. Get a fare today!',
    url: `${BUSINESS_CONFIG.canonicalDomain}/taxi-service`,
    siteName: BUSINESS_CONFIG.brandName,
    locale: 'en_IN',
    type: 'website',
  },
};

export const revalidate = 3600; // Static Edge Caching with 1-Hour ISR (TTFB < 50ms)

export default function TaxiServiceHubPage() {
  const breadcrumbs = [
    { label: 'Home', href: '/' },
    { label: 'Taxi Service' },
  ];

  const localityList = Object.values(LOCALITIES_DATA);

  // Group localities
  const ghaziabadCore = localityList.filter((l) =>
    ['ghaziabad', 'masuri', 'raj-nagar', 'raj-nagar-extension', 'sahibabad'].includes(l.slug)
  );

  const transHindon = localityList.filter((l) =>
    ['indirapuram', 'vaishali', 'vasundhara', 'kaushambi', 'crossings-republik'].includes(l.slug)
  );

  const westernUP = localityList.filter((l) =>
    ['loni', 'modinagar', 'muradnagar', 'hapur', 'meerut'].includes(l.slug)
  );

  const noidaNCR = localityList.filter((l) =>
    ['noida', 'greater-noida', 'delhi', 'faridabad', 'gurugram'].includes(l.slug)
  );

  // Structured Data
  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Urgent Taxis Service Localities in Ghaziabad and Delhi NCR',
    description: 'All cities and localities served by Urgent Taxis with doorstep pickup and outstation taxi service.',
    itemListElement: localityList.map((loc, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: `Taxi Service in ${loc.name}`,
      url: `${BUSINESS_CONFIG.canonicalDomain}/taxi-service/${loc.slug}`,
    })),
  };

  const whatsappBaseUrl = `https://wa.me/${BUSINESS_CONFIG.phone.whatsappRaw}?text=${encodeURIComponent([
    '🚖 *URGENT TAXIS — CAB BOOKING INQUIRY*',
    '━━━━━━━━━━━━━━━━━━━━',
    '✨ *Fast To Your Destination – Your Quick Ride Solution!*',
    '',
    '📋 *TRIP DETAILS*',
    '• 🚗 *Service:* Taxi Service in Ghaziabad / Delhi NCR',
    '• 📍 *Pickup:* Ghaziabad / Delhi NCR',
    '• 🏁 *Drop:* Flexible',
    '• 📅 *Date:* Immediate / Flexible',
    '',
    '🚘 *VEHICLE SELECTION*',
    '• 🚗 *Vehicle:* *Sedan / SUV / Ertiga*',
    '',
    '💰 *FARE & PAYMENT BREAKDOWN*',
    '• 🏷️ Guaranteed Lowest Direct-Operator Rates',
    '• 🟢 Only 30% Advance Token to Confirm',
    '• ⚪ 70% Driver Balance on Pickup',
    '',
    '🌐 *Website:* https://urgenttaxis.com/taxi-service',
    '📞 *24x7 Helpline:* +91 7310651940 | Masuri, Ghaziabad',
    '💬 *WhatsApp Desk:* +91 8595066033',
    '',
    'Please confirm cab availability & driver assignment! ✨',
  ].join('\n'))}`;

  return (
    <div className="bg-slate-50 text-slate-900 min-h-screen font-sans">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }}
      />

      {/* Breadcrumbs */}
      <div className="bg-white border-b border-slate-200">
        <PublicBreadcrumbs items={breadcrumbs} />
      </div>

      {/* Hero Header */}
      <section className="relative overflow-hidden bg-[#0a1128] text-white pt-10 pb-16 border-b border-white/10">
        {/* Authentic Dotted Pattern matching Footer & Master Theme */}
        <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#38bdf8_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 text-xs sm:text-sm font-medium mb-4">
              <MapPin className="w-4 h-4 text-blue-400" />
              Serving Ghaziabad, Noida, Delhi NCR & Western UP
            </div>

            <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight leading-tight">
              Taxi Service in Ghaziabad – Book Local, Airport & Outstation Cabs
            </h1>

            <p className="mt-4 text-base sm:text-lg text-blue-100 leading-relaxed">
              Urgent Taxis provides a reliable taxi service in Ghaziabad and Delhi NCR for local rides, Delhi airport taxi service, outstation cabs, and one-way trips. Searching for a fast taxi service near me in Vasundhara, Indirapuram, Raj Nagar Extension, or Crossing Republik? Book verified commercial cabs 24×7 with transparent per-kilometer fares.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a
                href={`tel:${BUSINESS_CONFIG.phone.primaryRaw}`}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-500 hover:to-blue-600 text-white font-bold shadow-lg shadow-blue-600/30 transition-all hover:scale-[1.02]"
              >
                <Phone className="w-5 h-5" />
                <span>Call {BUSINESS_CONFIG.phone.display}</span>
              </a>

              <a
                href={whatsappBaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white font-bold shadow-lg shadow-emerald-600/30 transition-all hover:scale-[1.02]"
              >
                <MessageSquare className="w-5 h-5" />
                <span>WhatsApp Booking</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Trust Highlights */}
      <section className="bg-white border-b border-slate-200 py-6 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="flex items-center gap-3">
              <Building2 className="w-5 h-5 text-blue-400 flex-shrink-0" />
              <div>
                <p className="text-sm font-bold text-brand-blue">Registered Head Office</p>
                <p className="text-xs text-slate-500 font-medium">Masuri, Ghaziabad 201302</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Shield className="w-5 h-5 text-emerald-400 flex-shrink-0" />
              <div>
                <p className="text-sm font-bold text-brand-blue">100% Commercial Fleet</p>
                <p className="text-xs text-slate-500 font-medium">Yellow-plate certified vehicles</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-brand-green flex-shrink-0" />
              <div>
                <p className="text-sm font-bold text-brand-blue">Fixed Rates from ₹9/km</p>
                <p className="text-xs text-slate-500 font-medium">No surprise surges or hidden fees</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Plane className="w-5 h-5 text-brand-blue flex-shrink-0" />
              <div>
                <p className="text-sm font-bold text-brand-blue">IGI Airport Transfers</p>
                <p className="text-xs text-slate-500 font-medium">Fixed-rate drops from ₹1,199</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Localities Directory Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-brand-blue">
            Select Your Pickup Locality in Ghaziabad & NCR
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Click on any locality to view dedicated outstation fares, local airport pickup schedules, key landmarks, and direct booking options.
          </p>
        </div>

        {/* Group 1: Ghaziabad Core */}
        <div>
          <h3 className="text-lg font-bold text-blue-400 mb-4 flex items-center gap-2">
            <MapPin className="w-5 h-5" />
            Ghaziabad Central & Key Hubs
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {ghaziabadCore.map((loc) => (
              <Link
                key={loc.slug}
                href={`/taxi-service/${loc.slug}`}
                className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm hover:border-blue-500/50 hover:bg-blue-50/40 transition-all group flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-base font-bold text-brand-blue group-hover:text-blue-400 transition-colors">
                      {loc.name}
                    </h4>
                    {loc.isHeadquarters && (
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">
                        Head Office
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2">
                    {loc.tagline}
                  </p>
                  <div className="mt-3 text-[11px] text-slate-600">
                    Pincodes: {loc.pincodes.slice(0, 3).join(', ')}...
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between text-xs font-semibold text-blue-400">
                  <span>View Rates & Book</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Group 2: Trans-Hindon */}
        <div>
          <h3 className="text-lg font-bold text-emerald-400 mb-4 flex items-center gap-2">
            <MapPin className="w-5 h-5" />
            Trans-Hindon Residential Corridors
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {transHindon.map((loc) => (
              <Link
                key={loc.slug}
                href={`/taxi-service/${loc.slug}`}
                className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm hover:border-emerald-500/50 hover:bg-blue-50/40 transition-all group flex flex-col justify-between"
              >
                <div>
                  <h4 className="text-base font-bold text-brand-blue group-hover:text-emerald-400 transition-colors mb-2">
                    {loc.name}
                  </h4>
                  <p className="text-xs text-slate-600 line-clamp-2">
                    {loc.tagline}
                  </p>
                  <div className="mt-3 text-[11px] text-slate-600">
                    Pincodes: {loc.pincodes.slice(0, 3).join(', ')}...
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between text-xs font-semibold text-emerald-400">
                  <span>View Rates & Book</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Group 3: Western UP & Outer NCR */}
        <div>
          <h3 className="text-lg font-bold text-brand-blue mb-4 flex items-center gap-2">
            <MapPin className="w-5 h-5" />
            Western UP & Extended NCR Hubs
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {westernUP.map((loc) => (
              <Link
                key={loc.slug}
                href={`/taxi-service/${loc.slug}`}
                className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm hover:border-brand-blue/50 hover:bg-blue-50/40 transition-all group flex flex-col justify-between"
              >
                <div>
                  <h4 className="text-base font-bold text-brand-blue group-hover:text-brand-blue transition-colors mb-2">
                    {loc.name}
                  </h4>
                  <p className="text-xs text-slate-600 line-clamp-2">
                    {loc.tagline}
                  </p>
                  <div className="mt-3 text-[11px] text-slate-600">
                    District: {loc.district} • {loc.state}
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between text-xs font-semibold text-brand-green">
                  <span>View Rates & Book</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Group 4: Noida, Delhi & Gurgaon */}
        <div>
          <h3 className="text-lg font-bold text-brand-blue mb-4 flex items-center gap-2">
            <MapPin className="w-5 h-5" />
            Noida, Greater Noida, Delhi & NCR Cities
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {noidaNCR.map((loc) => (
              <Link
                key={loc.slug}
                href={`/taxi-service/${loc.slug}`}
                className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm hover:border-brand-blue/40 hover:bg-blue-50/30 transition-all group flex flex-col justify-between"
              >
                <div>
                  <h4 className="text-base font-bold text-brand-blue group-hover:text-brand-green transition-colors mb-2">
                    {loc.name}
                  </h4>
                  <p className="text-xs text-slate-600 line-clamp-2">
                    {loc.tagline}
                  </p>
                  <div className="mt-3 text-[11px] text-slate-600">
                    District: {loc.district} • {loc.state}
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between text-xs font-semibold text-brand-green">
                  <span>View Rates & Book</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Local Coverage, Booking Process & Fare Transparency */}
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
          <div className="max-w-3xl">
            <h2 className="text-2xl sm:text-3xl font-bold text-brand-blue">
              Local Pickup Coverage & Fast Cab Dispatch in Ghaziabad
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Whether you need a taxi service in{' '}
              <Link href="/taxi-service/vasundhara" className="text-blue-600 font-semibold hover:underline">Vasundhara Ghaziabad</Link>,{' '}
              <Link href="/taxi-service/raj-nagar-extension" className="text-blue-600 font-semibold hover:underline">Raj Nagar Extension Ghaziabad</Link>,{' '}
              <Link href="/taxi-service/indirapuram" className="text-blue-600 font-semibold hover:underline">Indirapuram</Link>, or{' '}
              <Link href="/taxi-service/crossings-republik" className="text-blue-600 font-semibold hover:underline">Crossing Republik</Link>,{' '}
              Urgent Taxis dispatches clean, yellow-plate commercial cabs directly from our local Ghaziabad hubs for quick pickups and zero surge surprises.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="flex items-center gap-2 text-brand-blue font-bold text-sm">
                <Clock className="w-4 h-4 text-emerald-600" />
                <span>1. Instant Fare Quote</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Share your pickup, drop location, and travel date via call or WhatsApp to get a clear, fixed per-km fare with no hidden charges.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="flex items-center gap-2 text-brand-blue font-bold text-sm">
                <CheckCircle2 className="w-4 h-4 text-blue-600" />
                <span>2. Confirm with 30% Token</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Lock your booking online or on WhatsApp with a 30% advance token. Pay the remaining 70% directly to the driver on pickup or trip completion.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="flex items-center gap-2 text-brand-blue font-bold text-sm">
                <Car className="w-4 h-4 text-brand-green" />
                <span>3. Verified Driver Assigned</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Receive driver name, mobile number, and vehicle details before pickup. Trackable, punctual service for local rentals, airports, and highways.
              </p>
            </div>
          </div>
        </section>

        {/* Vehicle Comparison Table */}
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-5">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-brand-blue">
              Compare Our Taxi & Cab Options
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Choose the right vehicle for solo city rides, family airport transfers, or group outstation travel from Ghaziabad and Delhi NCR.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                  <th className="py-3 px-4 font-bold">Vehicle Type</th>
                  <th className="py-3 px-4 font-bold">Examples</th>
                  <th className="py-3 px-4 font-bold">Seating</th>
                  <th className="py-3 px-4 font-bold">Best For</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-600">
                <tr>
                  <td className="py-3 px-4 font-semibold text-brand-blue">Hatchback</td>
                  <td className="py-3 px-4">WagonR, Alto, Celerio</td>
                  <td className="py-3 px-4">4 Passengers</td>
                  <td className="py-3 px-4">Budget local rides & quick one-way city drops</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-semibold text-brand-blue">Sedan</td>
                  <td className="py-3 px-4">Dzire, Aura, Etios</td>
                  <td className="py-3 px-4">4 Passengers</td>
                  <td className="py-3 px-4">Delhi airport transfers & comfortable outstation trips</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-semibold text-brand-blue">Ertiga (SUV)</td>
                  <td className="py-3 px-4">Maruti Ertiga, Rumion</td>
                  <td className="py-3 px-4">6–7 Passengers</td>
                  <td className="py-3 px-4">Family highway travel with extra luggage space</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-semibold text-brand-blue">Innova Crysta</td>
                  <td className="py-3 px-4">Toyota Innova Crysta</td>
                  <td className="py-3 px-4">6–7 Passengers</td>
                  <td className="py-3 px-4">Premium corporate travel & long-distance hill trips</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-semibold text-brand-blue">Tempo Traveller</td>
                  <td className="py-3 px-4">9 to 26 Seater AC</td>
                  <td className="py-3 px-4">9–26 Passengers</td>
                  <td className="py-3 px-4">Group tours, weddings, Char Dham & corporate outings</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="pt-2 flex flex-wrap gap-3 text-xs font-semibold">
            <Link href="/airport-transfers" className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
              Airport Transfers →
            </Link>
            <Link href="/routes" className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
              Outstation Routes →
            </Link>
            <Link href="/local-rentals" className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
              Local Rentals →
            </Link>
            <Link href="/tempo-traveller" className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
              Tempo Traveller →
            </Link>
            <Link href="/fleet" className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
              View Full Fleet →
            </Link>
            <Link href="/routes/haridwar-to-ghaziabad-taxi" className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
              Haridwar to Ghaziabad Taxi →
            </Link>
            <Link href="/contact" className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
              Contact Dispatch Desk →
            </Link>
          </div>
        </section>

        {/* Frequently Asked Questions (with FAQPage Schema) */}
        <PageFAQSection
          title="Taxi Service in Ghaziabad FAQs"
          subtitle="Clear answers about Urgent Taxis booking, fares, locality pickup coverage, airport drops, and outstation cab rules."
          includeSchema={true}
          faqs={[
            {
              question: 'How can I book a taxi service in Ghaziabad with Urgent Taxis?',
              answer: 'You can book directly by calling our 24×7 helpline (+91 7310651940), messaging our WhatsApp desk (+91 8595066033), or selecting your locality page online. Share your pickup address, destination, and date to receive an instant fare quote and confirm with a 30% token.',
            },
            {
              question: 'Do you offer doorstep cab pickup in Vasundhara, Indirapuram, and Raj Nagar Extension?',
              answer: 'Yes. Urgent Taxis provides 24×7 doorstep pickups across Vasundhara, Indirapuram, Raj Nagar Extension, Crossing Republik, Vaishali, Kaushambi, Sahibabad, and Masuri in Ghaziabad as well as Noida, Greater Noida, and Delhi NCR.',
            },
            {
              question: 'What is the starting fare for local and outstation cabs?',
              answer: 'Outstation rates start from ₹9/km depending on vehicle type (Hatchback, Sedan, Ertiga, or Innova Crysta), and fixed-rate IGI Delhi Airport transfers start from ₹1,199. All tolls, state taxes, and parking are disclosed clearly before booking.',
            },
            {
              question: 'Can I book a one-way outstation taxi from Ghaziabad or return from Haridwar to Ghaziabad?',
              answer: 'Yes. We specialize in both one-way drop cabs and round-trip outstation bookings across popular routes including Haridwar, Rishikesh, Dehradun, Nainital, Haldwani, Agra, Jaipur, and Chandigarh—including return trips like Haridwar to Ghaziabad.',
            },
            {
              question: 'Do you provide Delhi IGI Airport pickup and drop services?',
              answer: 'Yes. Urgent Taxis runs punctual 24×7 transfers to and from IGI Airport Terminals T1, T2, and T3 as well as Hindon Airport, covering early-morning and late-night flights with verified commercial drivers.',
            },
            {
              question: 'Which vehicles are available with Urgent Taxis?',
              answer: 'Our 100% yellow-plate commercial fleet includes Hatchbacks (WagonR, Alto), Sedans (Dzire, Aura, Etios), SUVs (Ertiga, Rumion), Innova Crysta, and AC Tempo Travellers (9 to 26 seaters) for group and family travel.',
            },
            {
              question: 'Are your taxis available late at night or for urgent bookings?',
              answer: 'Yes, our Ghaziabad dispatch desk operates 24×7 including weekends and holidays. You can request immediate pickup or schedule your ride in advance for peace of mind.',
            },
            {
              question: 'How does payment work when booking a cab with Urgent Taxis?',
              answer: 'To confirm your reservation and assign a verified chauffeur, you pay a 30% advance booking token. The remaining 70% balance is paid directly to the driver at pickup or upon trip completion via cash or UPI.',
            },
          ]}
        />
      </div>
    </div>
  );
}

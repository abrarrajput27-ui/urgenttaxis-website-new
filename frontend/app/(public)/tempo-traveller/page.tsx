import { constructMetadata, generateLocalBusinessSchema, SITE_CONFIG } from '@/lib/seo';
import { generateWhatsAppLink } from '@/lib/whatsapp';
import PublicBreadcrumbs from '@/components/public/Breadcrumbs';
import PageFAQSection from '@/components/public/PageFAQSection';
import Link from 'next/link';

export const metadata = {
  ...constructMetadata({
    title: 'Tempo Traveller on Rent in Ghaziabad & Delhi NCR',
    description: 'Book 9, 12, 16 & 26 seater AC Tempo Traveller in Ghaziabad, Noida & Delhi NCR for family tours, weddings, Char Dham & group travel. Get a quote!',
    canonicalPath: '/tempo-traveller',
  }),
  title: {
    absolute: 'Tempo Traveller on Rent in Ghaziabad & Delhi NCR | Urgent Taxis',
  },
};

export const revalidate = 3600; // Static Edge Caching with 1-Hour ISR (TTFB < 50ms)

export default function TempoTravellerPage() {
  const localBusinessSchema = generateLocalBusinessSchema();
  const breadcrumbItems = [
    { label: 'Home', href: '/' },
    { label: 'Tempo Traveller' },
  ];

  return (
    <div className="pb-16 bg-slate-50 min-h-screen text-slate-900">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessSchema) }}
      />
      <div className="bg-white border-b border-slate-100">
        <PublicBreadcrumbs items={breadcrumbItems} />
      </div>

      <section className="py-10 sm:py-14 md:py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto text-center space-y-4">
        <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-brand-green/10 text-brand-green border border-brand-green/20 text-xs font-bold shadow-sm">
          Group Travel Made Easy
        </span>
        <h1 className="text-4xl sm:text-5xl font-black text-brand-blue tracking-tight">
          Tempo Traveller on Rent in Ghaziabad &amp; Delhi NCR
        </h1>
        <p className="text-sm sm:text-base md:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed font-medium">
          Spacious and comfortable Tempo Travellers for family trips, outstation tours, and group airport transfers.
        </p>
      </section>

      <section className="py-10 sm:py-14 md:py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="bg-white border border-slate-200 p-8 md:p-12 rounded-3xl shadow-sm text-center max-w-3xl mx-auto space-y-6">
          <h2 className="text-2xl font-black text-brand-blue">Perfect for Large Groups</h2>
          <p className="text-sm text-slate-600 font-medium leading-relaxed">
            Traveling with a large family or a group of friends? Our well-maintained Tempo Travellers offer pushback seats, ample luggage space, and premium AC cooling to ensure a comfortable journey for groups of 9 to 16 passengers.
          </p>
          
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6">
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
              <div className="text-lg font-black text-brand-green">9-12</div>
              <div className="text-xs text-slate-500 font-bold uppercase tracking-wider mt-1">Seater Options</div>
            </div>
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
              <div className="text-lg font-black text-brand-green">A/C</div>
              <div className="text-xs text-slate-500 font-bold uppercase tracking-wider mt-1">Pushback Seats</div>
            </div>
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
              <div className="text-lg font-black text-brand-green">Expert</div>
              <div className="text-xs text-slate-500 font-bold uppercase tracking-wider mt-1">Hill Drivers</div>
            </div>
          </div>

          <div className="pt-8">
            <a
              href={generateWhatsAppLink(SITE_CONFIG.whatsapp, {
                tripType: 'Tempo Traveller',
                customMessage: 'Hello Urgent Taxis! 👋\n\nI want to enquire about a *Tempo Traveller* booking. 🚐'
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block bg-brand-green hover:bg-brand-green-hover text-white font-black text-sm px-8 py-4 rounded-xl transition-all shadow-lg"
            >
              Check Availability & Prices
            </a>
          </div>
        </div>
      </section>

      <section className="px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto space-y-8">
        <div className="bg-white border border-slate-200 p-6 sm:p-8 rounded-3xl shadow-sm space-y-4">
          <h2 className="text-2xl font-black text-brand-blue">Tempo Traveller Seating Options</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                  <th className="py-2.5 px-3 font-bold">Variant</th>
                  <th className="py-2.5 px-3 font-bold">Capacity</th>
                  <th className="py-2.5 px-3 font-bold">Ideal For</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-600">
                <tr>
                  <td className="py-2.5 px-3 font-semibold text-brand-blue">9-Seater AC Maharaja</td>
                  <td className="py-2.5 px-3">8–9 Passengers</td>
                  <td className="py-2.5 px-3">Premium family hill-station &amp; weekend trips</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-semibold text-brand-blue">12-Seater AC Traveller</td>
                  <td className="py-2.5 px-3">12 Passengers</td>
                  <td className="py-2.5 px-3">Family vacations to Nainital, Mussoorie &amp; Haridwar</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-semibold text-brand-blue">16-Seater AC Traveller</td>
                  <td className="py-2.5 px-3">16 Passengers</td>
                  <td className="py-2.5 px-3">Char Dham Yatra, group pilgrimages &amp; corporate outings</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-semibold text-brand-blue">20–26 Seater Traveller</td>
                  <td className="py-2.5 px-3">20–26 Passengers</td>
                  <td className="py-2.5 px-3">Weddings, school/office tours &amp; large group airport drops</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2.5 pt-2 text-xs font-semibold">
            <Link href="/taxi-service" className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
              Ghaziabad Taxi Service →
            </Link>
            <Link href="/routes" className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
              Outstation Routes →
            </Link>
            <Link href="/chardham-yatra" className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
              Char Dham Yatra →
            </Link>
            <Link href="/airport-transfers" className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
              Airport Transfers →
            </Link>
          </div>
        </div>

        <PageFAQSection
          title="Tempo Traveller Booking FAQs"
          subtitle="Clear answers about seating options, hill-station routes, driver allowance, tolls, and advance booking."
          twoColumnLayout={true}
          includeSchema={true}
          faqs={[
            {
              question: 'Which Tempo Traveller sizes are available in Ghaziabad and Delhi NCR?',
              answer: 'Urgent Taxis offers 9, 12, 16, 20, and 26 seater AC Tempo Travellers with pushback seats and ample luggage space for local and outstation journeys.',
            },
            {
              question: 'Can I book a Tempo Traveller for Nainital, Rishikesh, or Char Dham Yatra?',
              answer: 'Yes. Our experienced hill drivers regularly operate Tempo Travellers to Nainital, Haldwani, Mussoorie, Haridwar, Rishikesh, Shimla, Manali, and Char Dham.',
            },
            {
              question: 'Do you provide doorstep pickup in Indirapuram, Vasundhara, and Noida?',
              answer: 'Yes, doorstep pickup is available across Ghaziabad, Indirapuram, Vasundhara, Raj Nagar Extension, Crossings Republik, Noida, Greater Noida, and Delhi NCR.',
            },
            {
              question: 'Are tolls, state taxes, and parking included in Tempo Traveller rates?',
              answer: 'Base quotes cover vehicle fuel and driver allowance. Highway tolls, state entry taxes, and parking charges are itemized clearly before confirmation.',
            },
            {
              question: 'Can I hire a Tempo Traveller for weddings or corporate group travel?',
              answer: 'Yes. We offer full-day, multi-day, and airport group transfer bookings for weddings, corporate offsites, and family functions.',
            },
            {
              question: 'How do I confirm a Tempo Traveller booking?',
              answer: 'Call +91 7310651940 or WhatsApp +91 8595066033 with your passenger count, route, and dates to receive a transparent quote and confirm with a 30% booking token.',
            },
          ]}
        />
      </section>
    </div>
  );
}

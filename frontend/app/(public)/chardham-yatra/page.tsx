import { constructMetadata, generateLocalBusinessSchema, SITE_CONFIG } from '@/lib/seo';
import PublicBreadcrumbs from '@/components/public/Breadcrumbs';
import PageFAQSection from '@/components/public/PageFAQSection';
import Link from 'next/link';

export const metadata = {
  ...constructMetadata({
    title: 'Chardham Yatra Taxi & Tempo Traveller from Delhi NCR',
    description: 'Book Chardham & Do Dham Yatra AC cabs or Tempo Travellers from Delhi, Ghaziabad & Haridwar. Experienced hill drivers for Kedarnath & Badrinath.',
    canonicalPath: '/chardham-yatra',
  }),
  title: {
    absolute: 'Chardham Yatra Taxi & Tempo Traveller from Delhi NCR | Urgent Taxis',
  },
};

export const revalidate = 3600; // Static Edge Caching with 1-Hour ISR (TTFB < 50ms)

export default function ChardhamYatraPage() {
  const localBusinessSchema = generateLocalBusinessSchema();
  const breadcrumbItems = [
    { label: 'Home', href: '/' },
    { label: 'Chardham Yatra' },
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
          Sacred Pilgrimage Tours
        </span>
        <h1 className="text-4xl sm:text-5xl font-black text-brand-blue tracking-tight">
          Chardham Yatra Taxi &amp; Tempo Traveller Booking
        </h1>
        <p className="text-sm sm:text-base md:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed font-medium">
          Safe, comfortable, and reliable transportation for your sacred journey to Yamunotri, Gangotri, Kedarnath, and Badrinath.
        </p>
      </section>

      <section className="py-10 sm:py-14 md:py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm space-y-6">
          <h2 className="text-2xl font-black text-brand-blue">Our Yatra Services</h2>
          <p className="text-sm text-slate-600 font-medium leading-relaxed">
            The Chardham Yatra requires experienced hill drivers and extremely well-maintained vehicles. We specialize in providing customized travel plans starting from Delhi, Haridwar, or Dehradun.
          </p>
          <ul className="space-y-4 text-sm text-slate-600 font-medium pt-2">
            <li className="flex gap-3"><span className="text-brand-green">ॐ</span> Do Dham Yatra (Kedarnath & Badrinath)</li>
            <li className="flex gap-3"><span className="text-brand-green">ॐ</span> Complete Chardham Yatra</li>
            <li className="flex gap-3"><span className="text-brand-green">ॐ</span> Verified drivers experienced in Himalayan terrain</li>
            <li className="flex gap-3"><span className="text-brand-green">ॐ</span> Flexible SUV (Innova/Ertiga) and Tempo Traveller options</li>
          </ul>
        </div>
        
        <div className="bg-gradient-to-br from-brand-blue to-brand-blue-light text-white p-8 rounded-3xl shadow-md relative overflow-hidden flex flex-col justify-center">
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-bl-full -z-10"></div>
          <h2 className="text-2xl font-black relative z-10">Book Your Yatra Package</h2>
          <p className="text-sm text-blue-100 font-medium relative z-10 leading-relaxed mt-4 mb-6">
            Contact us early to secure your preferred vehicle, as demand is highly seasonal. Our team will assist you with route planning and travel advisories.
          </p>
          <div className="relative z-10">
            <a
              href={`${SITE_CONFIG.whatsapp}?text=Hello%20Urgent%20Taxis!%20%F0%9F%99%8F%0A%0AI%20am%20looking%20to%20book%20a%20cab%20for%20*Chardham%20Yatra*.%20%F0%9F%9A%96`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block bg-brand-green hover:bg-brand-green-hover text-white font-black text-sm px-8 py-4 rounded-xl transition-all shadow-lg"
            >
              Enquire Yatra Packages
            </a>
          </div>
        </div>
      </section>

      <section className="px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8">
        <div className="bg-white border border-slate-200 p-6 sm:p-8 rounded-3xl shadow-sm space-y-4">
          <h2 className="text-2xl font-black text-brand-blue">Recommended Vehicles for Chardham Yatra</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                  <th className="py-2.5 px-3 font-bold">Vehicle</th>
                  <th className="py-2.5 px-3 font-bold">Best Group Size</th>
                  <th className="py-2.5 px-3 font-bold">Why It Suits Mountain Roads</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-600">
                <tr>
                  <td className="py-2.5 px-3 font-semibold text-brand-blue">Sedan (Dzire / Etios)</td>
                  <td className="py-2.5 px-3">2–4 Pilgrims</td>
                  <td className="py-2.5 px-3">Economical option for couples or small families</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-semibold text-brand-blue">Ertiga (SUV)</td>
                  <td className="py-2.5 px-3">5–6 Pilgrims</td>
                  <td className="py-2.5 px-3">Balanced space for family baggage &amp; hill climbs</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-semibold text-brand-blue">Toyota Innova Crysta</td>
                  <td className="py-2.5 px-3">6–7 Pilgrims</td>
                  <td className="py-2.5 px-3">Top comfort, ground clearance &amp; suspension for long yatras</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-semibold text-brand-blue">Tempo Traveller (12–26 Seater)</td>
                  <td className="py-2.5 px-3">10–26 Pilgrims</td>
                  <td className="py-2.5 px-3">Ideal for joint families, senior citizen groups &amp; mandals</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2.5 pt-2 text-xs font-semibold">
            <Link href="/tempo-traveller" className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
              Tempo Traveller on Rent →
            </Link>
            <Link href="/routes/ghaziabad-to-haridwar-taxi" className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
              Ghaziabad to Haridwar Taxi →
            </Link>
            <Link href="/routes/delhi-to-haridwar-taxi" className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
              Delhi to Haridwar Taxi →
            </Link>
            <Link href="/routes/delhi-to-rishikesh-taxi" className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-brand-blue border border-slate-200 transition-colors">
              Delhi to Rishikesh Taxi →
            </Link>
          </div>
        </div>

        <PageFAQSection
          title="Chardham Yatra Taxi FAQs"
          subtitle="Key details about starting cities, Do Dham vs Chardham itineraries, hill-experienced drivers, and vehicle booking."
          twoColumnLayout={true}
          includeSchema={true}
          faqs={[
            {
              question: 'Where can we start our Chardham Yatra taxi journey from?',
              answer: 'Urgent Taxis starts Chardham and Do Dham Yatra trips from Delhi NCR, Ghaziabad, Noida, Haridwar, Rishikesh, or Dehradun with doorstep pickup.',
            },
            {
              question: 'How many days are needed for Chardham Yatra vs Do Dham Yatra?',
              answer: 'A complete Chardham Yatra (Yamunotri, Gangotri, Kedarnath, Badrinath) typically takes 9 to 11 days, while Do Dham Yatra (Kedarnath & Badrinath) usually takes 5 to 6 days.',
            },
            {
              question: 'Which vehicle is best for Chardham Yatra with family?',
              answer: 'Toyota Innova Crysta and Ertiga SUVs are popular for 4–7 pilgrims due to comfort and ground clearance. For 10 or more travellers, AC Tempo Travellers (12–26 seater) work best.',
            },
            {
              question: 'Are drivers experienced on Uttarakhand mountain roads?',
              answer: 'Yes, we assign commercial yellow-plate vehicles with drivers experienced in Himalayan hairpin bends, yatra checkpoints, and weather conditions.',
            },
            {
              question: 'When should we book a cab for the Chardham Yatra season?',
              answer: 'Because peak season demand (May–June and September–October) is high, we recommend booking 2–4 weeks in advance to lock your preferred vehicle and driver.',
            },
            {
              question: 'How do I get a customized Chardham Yatra taxi quote?',
              answer: 'Call +91 7310651940 or WhatsApp +91 8595066033 with your travel dates, starting city, group size, and Dham itinerary to receive an itemized fare quote.',
            },
          ]}
        />
      </section>
    </div>
  );
}

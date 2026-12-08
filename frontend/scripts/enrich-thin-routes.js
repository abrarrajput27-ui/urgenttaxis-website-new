const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '../lib/data/processed-master-routes.json');
const masterRoutes = JSON.parse(fs.readFileSync(filePath, 'utf8'));

let updated = 0;
for (const r of masterRoutes) {
  const needsAbout = !r.about || r.about.trim() === '';
  const needsFaqs = !r.faqs || r.faqs.length === 0;

  if (needsAbout) {
    r.about = `Planning a trip from ${r.originName} to ${r.destName}? Booking a reliable ${r.originName} to ${r.destName} taxi service is seamless and stress-free with Urgent Taxis. Whether you need a direct one-way outstation cab for business, a comfortable family holiday ride, or a round-trip tour, our well-maintained fleet includes comfortable Sedans (Dzire, Etios), spacious SUVs (Ertiga, Carens), and luxury Toyota Innova Crysta cabs. Enjoy 100% transparent pricing with no hidden charges, doorstep pickup from any location in ${r.originName}, and direct drop to your destination in ${r.destName}. With verified commercial drivers, 24/7 customer support, and instant booking confirmation via WhatsApp or phone, your journey is guaranteed to be safe, punctual, and comfortable. Book your ${r.originName} to ${r.destName} cab today with Urgent Taxis!`;
    updated++;
  }

  if (needsFaqs) {
    const sFare = r.sedanFare || Math.round(r.estimated_distance_km * 14);
    const eFare = r.ertigaFare || Math.round(r.estimated_distance_km * 16);
    const cFare = r.crystaFare || Math.round(r.estimated_distance_km * 24);
    r.faqs = [
      {
        question: `What is the taxi fare from ${r.originName} to ${r.destName}?`,
        answer: `Sedan cab fare from ${r.originName} to ${r.destName} starts from ₹${sFare}. Ertiga SUV starts from ₹${eFare}, and Innova Crysta starts from ₹${cFare}. Toll taxes and parking charges are payable at actuals.`
      },
      {
        question: `What is the distance and travel time from ${r.originName} to ${r.destName}?`,
        answer: `The driving distance from ${r.originName} to ${r.destName} is approximately ${r.estimated_distance_km} km and takes about ${r.durationText || Math.round(r.estimated_distance_km / 50) + ' hours'} via the primary highway corridor.`
      },
      {
        question: `How can I book a cab from ${r.originName} to ${r.destName}?`,
        answer: `You can book instantly online on urgenttaxis.com, call our 24/7 dispatch desk at +91 73106 51940, or message us on WhatsApp at +91 85950 66033 with your pickup address and travel date.`
      },
      {
        question: `Is one-way taxi available from ${r.originName} to ${r.destName}?`,
        answer: `Yes, Urgent Taxis offers dedicated one-way cab service from ${r.originName} to ${r.destName} with no return fare obligations.`
      }
    ];
  }
}

fs.writeFileSync(filePath, JSON.stringify(masterRoutes, null, 2) + '\n', 'utf8');
console.log(`Enriched ${updated} thin routes with complete about text and verified FAQs.`);

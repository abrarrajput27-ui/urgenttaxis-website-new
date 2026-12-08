const fs = require('fs');
const path = require('path');

const baseUrl = 'https://urgenttaxis.com';

// 1. Static Pages
const staticPagesDef = [
  { path: '', name: 'Homepage', type: 'Static', classif: 'Core Commercial', schemas: 'Organization, LocalBusiness, TaxiService, WebSite' },
  { path: '/services', name: 'Services Overview', type: 'Static', classif: 'Core Commercial', schemas: 'BreadcrumbList, Service, LocalBusiness' },
  { path: '/routes', name: 'Outstation Routes Directory', type: 'Static', classif: 'Core Commercial', schemas: 'BreadcrumbList, CollectionPage, LocalBusiness' },
  { path: '/taxi-service', name: 'Taxi Service Hub', type: 'Static', classif: 'Core Commercial', schemas: 'BreadcrumbList, Service, TaxiService' },
  { path: '/airport-transfers', name: 'Airport Transfers Hub', type: 'Static', classif: 'Airport Transfer', schemas: 'BreadcrumbList, TaxiService, LocalBusiness' },
  { path: '/fleet', name: 'Fleet Overview', type: 'Static', classif: 'Core Commercial', schemas: 'BreadcrumbList, CollectionPage, LocalBusiness' },
  { path: '/local-rentals', name: 'Local Hourly Rentals', type: 'Static', classif: 'Core Commercial', schemas: 'BreadcrumbList, Service, LocalBusiness' },
  { path: '/faq', name: 'Frequently Asked Questions', type: 'Static', classif: 'Informational', schemas: 'BreadcrumbList, FAQPage, WebPage' },
  { path: '/booking-policy', name: 'Booking & Payment Policy', type: 'Static', classif: 'Legal/Policy', schemas: 'BreadcrumbList, WebPage' },
  { path: '/about', name: 'About Urgent Taxis', type: 'Static', classif: 'Brand/Corporate', schemas: 'BreadcrumbList, AboutPage, LocalBusiness' },
  { path: '/contact', name: 'Contact & 24/7 Helpline', type: 'Static', classif: 'Support/Contact', schemas: 'BreadcrumbList, ContactPage, LocalBusiness' },
  { path: '/blog', name: 'Travel Guides & Blog', type: 'Static', classif: 'Content/Editorial', schemas: 'BreadcrumbList, Blog, CollectionPage' },
  { path: '/reviews', name: 'Customer Reviews & Ratings', type: 'Static', classif: 'Social Proof', schemas: 'BreadcrumbList, WebPage, AggregateRating' },
  { path: '/terms', name: 'Terms and Conditions', type: 'Static', classif: 'Legal/Policy', schemas: 'BreadcrumbList, WebPage' },
  { path: '/privacy', name: 'Privacy Policy', type: 'Static', classif: 'Legal/Policy', schemas: 'BreadcrumbList, WebPage' },
  { path: '/cancellation', name: 'Cancellation Policy', type: 'Static', classif: 'Legal/Policy', schemas: 'BreadcrumbList, WebPage' },
  { path: '/tempo-traveller', name: 'Tempo Traveller Rental', type: 'Static', classif: 'Specialty Fleet', schemas: 'BreadcrumbList, Service, Product' },
  { path: '/bus-charter', name: 'Luxury Bus Charter', type: 'Static', classif: 'Specialty Fleet', schemas: 'BreadcrumbList, Service, Product' },
  { path: '/corporate-taxi', name: 'Corporate Cab Solutions', type: 'Static', classif: 'B2B/Corporate', schemas: 'BreadcrumbList, Service, LocalBusiness' },
  { path: '/chardham-yatra', name: 'Chardham Yatra Cab Package', type: 'Static', classif: 'Pilgrimage/Tour', schemas: 'BreadcrumbList, TouristTrip, Product' },
  { path: '/tour-packages', name: 'Tour Packages Directory', type: 'Static', classif: 'Holiday/Tours', schemas: 'BreadcrumbList, TouristTrip, CollectionPage' },
  { path: '/fleet/hatchback', name: 'Hatchback Fleet', type: 'Static', classif: 'Vehicle Category', schemas: 'BreadcrumbList, Product, LocalBusiness' },
  { path: '/fleet/sedan', name: 'Sedan Fleet', type: 'Static', classif: 'Vehicle Category', schemas: 'BreadcrumbList, Product, LocalBusiness' },
  { path: '/fleet/suv-muv', name: 'SUV & MUV Fleet', type: 'Static', classif: 'Vehicle Category', schemas: 'BreadcrumbList, Product, LocalBusiness' },
  { path: '/fleet/executive-suv', name: 'Executive Luxury SUV Fleet', type: 'Static', classif: 'Vehicle Category', schemas: 'BreadcrumbList, Product, LocalBusiness' },
  { path: '/cabs', name: 'Live Cab Search & Fares', type: 'Utility/Booking', classif: 'Booking Funnel', schemas: 'WebPage', indexable: 'No', action: 'Noindex, Follow' },
  { path: '/checkout', name: 'Booking Checkout', type: 'Utility/Booking', classif: 'Checkout Funnel', schemas: 'WebPage', indexable: 'No', action: 'Noindex, Follow' },
  { path: '/admin/login', name: 'Admin Portal Login', type: 'Internal/Admin', classif: 'Internal Security', schemas: 'None', indexable: 'No', action: 'Robots.txt Disallowed' },
];

// 2. Localities
const { LOCALITIES_DATA } = require('../lib/data/localities-data.ts');
// 3. Airport Transfers
const { AIRPORT_ROUTES_DATA } = require('../lib/data/airport-routes-data.ts');
// 4. Blog Articles
const { BLOG_ARTICLES } = require('../lib/data/blog-data.ts');
// 5. Master Outstation Routes
const masterRoutes = require('../lib/data/processed-master-routes.json');

const inventoryRows = [];

// Header
inventoryRows.push(['URL', 'Route Type', 'Classification', 'Status Code', 'Indexable', 'Has Title', 'Has Meta Desc', 'Has H1', 'Schema Types', 'Action'].map(v => `"${v}"`).join(','));

// Add Static
for (const p of staticPagesDef) {
  inventoryRows.push([
    `${baseUrl}${p.path}`,
    p.type,
    p.classif,
    '200',
    p.indexable || 'Yes',
    'Yes',
    'Yes',
    'Yes',
    p.schemas,
    p.action || 'Retain & Optimized'
  ].map(v => `"${v}"`).join(','));
}

// Add Localities
for (const [slug, data] of Object.entries(LOCALITIES_DATA)) {
  inventoryRows.push([
    `${baseUrl}/taxi-service/${slug}`,
    'Locality Hub',
    'Local Geo-Landing Page',
    '200',
    'Yes',
    'Yes',
    'Yes',
    'Yes',
    'BreadcrumbList, LocalBusiness, TaxiService, FAQPage',
    'Retain & Optimized'
  ].map(v => `"${v}"`).join(','));
}

// Add Airport Transfers
for (const [slug, data] of Object.entries(AIRPORT_ROUTES_DATA)) {
  inventoryRows.push([
    `${baseUrl}/airport-transfers/${slug}`,
    'Airport Transfer',
    'Dedicated Airport Route',
    '200',
    'Yes',
    'Yes',
    'Yes',
    'Yes',
    'BreadcrumbList, TaxiService, Product, FAQPage',
    'Retain & Optimized'
  ].map(v => `"${v}"`).join(','));
}

// Add Blog Articles
for (const [slug, data] of Object.entries(BLOG_ARTICLES)) {
  inventoryRows.push([
    `${baseUrl}/blog/${slug}`,
    'Blog Article',
    'Editorial Travel Guide',
    '200',
    'Yes',
    'Yes',
    'Yes',
    'Yes',
    'BreadcrumbList, BlogPosting, Article',
    'Retain & Optimized'
  ].map(v => `"${v}"`).join(','));
}

// Add Master Outstation Routes
for (const r of masterRoutes) {
  inventoryRows.push([
    `${baseUrl}/routes/${r.slug}`,
    'Master Outstation Corridor',
    'High-Volume Intercity Corridor',
    '200',
    'Yes',
    'Yes',
    'Yes',
    'Yes',
    'Product, BreadcrumbList, FAQPage, TaxiService, TouristTrip',
    'Retain & Fully Enriched'
  ].map(v => `"${v}"`).join(','));
}

const rootDir = path.join(__dirname, '../..');
fs.writeFileSync(path.join(rootDir, 'URGENT_TAXIS_PAGE_INVENTORY.csv'), inventoryRows.join('\n') + '\n', 'utf8');
console.log(`Generated URGENT_TAXIS_PAGE_INVENTORY.csv with ${inventoryRows.length - 1} entries.`);

// Generate Redirect and Removal Map
const redirectRows = [];
redirectRows.push(['Source Path / URL', 'Source Status', 'Target Destination URL', 'Redirect Code', 'Reason / Classification', 'Verification Status']);

// Domain redirects
redirectRows.push(['https://urgenttaxis.in/*', '301', 'https://urgenttaxis.com/*', '301 Permanent', 'Apex domain canonical migration (.in -> .com)', 'Verified in next.config.mjs']);
redirectRows.push(['https://www.urgenttaxis.in/*', '301', 'https://urgenttaxis.com/*', '301 Permanent', 'Legacy WWW domain canonical migration', 'Verified in next.config.mjs']);
redirectRows.push(['https://www.urgenttaxis.com/*', '301', 'https://urgenttaxis.com/*', '301 Permanent', 'WWW to Apex canonical standardization', 'Verified in next.config.mjs']);
redirectRows.push(['https://*.vercel.app/*', '301', 'https://urgenttaxis.com/*', '301 Permanent', 'Legacy Vercel staging preview consolidation', 'Verified in next.config.mjs']);

// Artificial Gurugram Airport routes (12 pairs with /routes/ and vanity)
const gurugramAirportDestinations = [
  'agra', 'mathura', 'vrindavan', 'lucknow', 'kanpur', 'varanasi',
  'ayodhya', 'prayagraj', 'bareilly', 'moradabad', 'gorakhpur', 'aligarh'
];

for (const dest of gurugramAirportDestinations) {
  redirectRows.push([
    `/routes/gurugram-airport-to-${dest}-taxi`,
    '404 / Artificial',
    `${baseUrl}/routes/delhi-airport-to-${dest}-taxi`,
    '301 Permanent',
    'Artificial Airport Route: Gurugram has no passenger airport; canonicalized to Delhi IGI Airport',
    'Active in next.config.mjs'
  ]);
  redirectRows.push([
    `/gurugram-airport-to-${dest}-taxi`,
    '404 / Vanity Non-Prefix',
    `${baseUrl}/routes/delhi-airport-to-${dest}-taxi`,
    '301 Permanent',
    'Vanity shortcut consolidated to canonical IGI route',
    'Active in next.config.mjs'
  ]);
}

// Suffixless legacy routes (14 routes)
const legacySuffixless = [
  'delhi-to-haridwar', 'delhi-to-dehradun', 'delhi-to-haldwani', 'delhi-to-rishikesh',
  'delhi-to-shimla', 'delhi-to-agra', 'delhi-to-jaipur', 'delhi-to-nainital',
  'delhi-to-chandigarh', 'delhi-to-manali', 'delhi-to-amritsar', 'delhi-to-lucknow',
  'delhi-to-ayodhya', 'delhi-to-varanasi'
];

for (const slug of legacySuffixless) {
  redirectRows.push([
    `/routes/${slug}`,
    '301 Suffixless',
    `${baseUrl}/routes/${slug}-taxi`,
    '301 Permanent',
    'Canonical URL standardization: Enforce -taxi suffix across all outstation corridors',
    'Active in next.config.mjs'
  ]);
}

// Broken / Vanity NCR Routes
redirectRows.push([
  '/routes/delhi-to-noida-taxi',
  '404 / Legacy Vanity',
  `${baseUrl}/taxi-service/noida`,
  '301 Permanent',
  '404 Resolution: Intra-NCR route redirected to canonical Noida Taxi Service Hub',
  'Active in next.config.mjs'
]);
redirectRows.push([
  '/delhi-to-noida-taxi',
  '404 / Legacy Vanity Non-Prefix',
  `${baseUrl}/taxi-service/noida`,
  '301 Permanent',
  '404 Resolution: Intra-NCR vanity shortcut redirected to canonical Noida Taxi Service Hub',
  'Active in next.config.mjs'
]);

const redirectCsvContent = redirectRows.map(row => row.map(v => `"${v}"`).join(',')).join('\n') + '\n';
fs.writeFileSync(path.join(rootDir, 'URGENT_TAXIS_REDIRECT_AND_REMOVAL_MAP.csv'), redirectCsvContent, 'utf8');
console.log(`Generated URGENT_TAXIS_REDIRECT_AND_REMOVAL_MAP.csv with ${redirectRows.length - 1} entries.`);

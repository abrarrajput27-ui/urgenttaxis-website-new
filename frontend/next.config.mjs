import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: {
    root: __dirname,
  },
  allowedDevOrigins: ['localhost', '127.0.0.1'],
  ...(process.env.WACRM_USE_SERVICE_BINDING === '1' ? { output: 'standalone' } : {}),
  poweredByHeader: false,
  compress: true,
  experimental: {
    optimizePackageImports: ['lucide-react', 'react-icons', 'date-fns'],
  },
  images: {
    unoptimized: true,
    formats: ['image/webp', 'image/avif'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 31536000,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  async rewrites() {
    if (process.env.WACRM_USE_SERVICE_BINDING === '1') {
      return [];
    }
    const wacrmOrigin = (process.env.WACRM_INTERNAL_URL || 'http://127.0.0.1:3001').replace(/\/$/, '');
    const wacrmApiPrefixes = [
      'whatsapp',
      'ai',
      'account',
      'automations',
      'flows',
      'quick-replies',
      'contacts',
      'invitations',
      'v1',
    ];
    return [
      {
        source: '/wacrm-app',
        destination: `${wacrmOrigin}/wacrm-app`,
      },
      {
        source: '/wacrm-app/:path*',
        destination: `${wacrmOrigin}/wacrm-app/:path*`,
      },
      ...wacrmApiPrefixes.flatMap((prefix) => [
        {
          source: `/api/${prefix}`,
          destination: `${wacrmOrigin}/wacrm-app/api/${prefix}`,
        },
        {
          source: `/api/${prefix}/:path*`,
          destination: `${wacrmOrigin}/wacrm-app/api/${prefix}/:path*`,
        },
      ]),
    ];
  },
  async headers() {
    const publicSwrHeaders = [
      { key: 'Cache-Control', value: 'public, s-maxage=300, stale-while-revalidate=86400' },
    ];
    return [
      // Public Website Edge SWR Caching (instant loads across India & worldwide; NEVER applied to /admin or /api)
      { source: '/', headers: publicSwrHeaders },
      { source: '/routes', headers: publicSwrHeaders },
      { source: '/routes/:path*', headers: publicSwrHeaders },
      { source: '/taxi-service', headers: publicSwrHeaders },
      { source: '/taxi-service/:path*', headers: publicSwrHeaders },
      { source: '/airport-transfers', headers: publicSwrHeaders },
      { source: '/airport-transfers/:path*', headers: publicSwrHeaders },
      { source: '/tour-packages', headers: publicSwrHeaders },
      { source: '/tour-packages/:path*', headers: publicSwrHeaders },
      { source: '/blog', headers: publicSwrHeaders },
      { source: '/blog/:path*', headers: publicSwrHeaders },
      { source: '/fleet', headers: publicSwrHeaders },
      { source: '/fleet/:path*', headers: publicSwrHeaders },
      { source: '/services', headers: publicSwrHeaders },
      { source: '/about', headers: publicSwrHeaders },
      { source: '/contact', headers: publicSwrHeaders },
      { source: '/faq', headers: publicSwrHeaders },
      { source: '/reviews', headers: publicSwrHeaders },
      { source: '/local-rentals', headers: publicSwrHeaders },
      { source: '/corporate-taxi', headers: publicSwrHeaders },
      { source: '/tempo-traveller', headers: publicSwrHeaders },
      { source: '/bus-charter', headers: publicSwrHeaders },
      { source: '/chardham-yatra', headers: publicSwrHeaders },
      // Permanent Static Asset Immutable Cache Headers (Speed Lock)
      {
        source: '/destinations/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/fleet-brand/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/partners/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/services/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/hero-poster.webp',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/logo.jpg',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/cta-hero.webp',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/fleet-hero-bg.webp',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/:all*(.+)\\.(webp|avif|jpg|jpeg|png|svg|ico|mp4|webm)',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/:all*(.+)\\.(woff|woff2)',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/checkout',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/checkout/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/booking-confirmation/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/cabs',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, follow' },
        ],
      },
      {
        source: '/cabs/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, follow' },
        ],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
  async redirects() {
    return [
      // 301 Permanent Redirects: Gurugram Airport (artificial route) -> Delhi Airport (Canonical IGI Airport)
      { source: '/routes/gurugram-airport-to-agra-taxi', destination: '/routes/delhi-airport-to-agra-taxi', permanent: true },
      { source: '/routes/gurugram-airport-to-mathura-taxi', destination: '/routes/delhi-airport-to-mathura-taxi', permanent: true },
      { source: '/routes/gurugram-airport-to-vrindavan-taxi', destination: '/routes/delhi-airport-to-vrindavan-taxi', permanent: true },
      { source: '/routes/gurugram-airport-to-lucknow-taxi', destination: '/routes/delhi-airport-to-lucknow-taxi', permanent: true },
      { source: '/routes/gurugram-airport-to-kanpur-taxi', destination: '/routes/delhi-airport-to-kanpur-taxi', permanent: true },
      { source: '/routes/gurugram-airport-to-varanasi-taxi', destination: '/routes/delhi-airport-to-varanasi-taxi', permanent: true },
      { source: '/routes/gurugram-airport-to-ayodhya-taxi', destination: '/routes/delhi-airport-to-ayodhya-taxi', permanent: true },
      { source: '/routes/gurugram-airport-to-prayagraj-taxi', destination: '/routes/delhi-airport-to-prayagraj-taxi', permanent: true },
      { source: '/routes/gurugram-airport-to-bareilly-taxi', destination: '/routes/delhi-airport-to-bareilly-taxi', permanent: true },
      { source: '/routes/gurugram-airport-to-moradabad-taxi', destination: '/routes/delhi-airport-to-moradabad-taxi', permanent: true },
      { source: '/routes/gurugram-airport-to-gorakhpur-taxi', destination: '/routes/delhi-airport-to-gorakhpur-taxi', permanent: true },
      { source: '/routes/gurugram-airport-to-aligarh-taxi', destination: '/routes/delhi-airport-to-aligarh-taxi', permanent: true },
      
      // Direct vanity path redirects without /routes/ prefix
      { source: '/gurugram-airport-to-agra-taxi', destination: '/routes/delhi-airport-to-agra-taxi', permanent: true },
      { source: '/gurugram-airport-to-mathura-taxi', destination: '/routes/delhi-airport-to-mathura-taxi', permanent: true },
      { source: '/gurugram-airport-to-vrindavan-taxi', destination: '/routes/delhi-airport-to-vrindavan-taxi', permanent: true },
      { source: '/gurugram-airport-to-lucknow-taxi', destination: '/routes/delhi-airport-to-lucknow-taxi', permanent: true },
      { source: '/gurugram-airport-to-kanpur-taxi', destination: '/routes/delhi-airport-to-kanpur-taxi', permanent: true },
      { source: '/gurugram-airport-to-varanasi-taxi', destination: '/routes/delhi-airport-to-varanasi-taxi', permanent: true },
      { source: '/gurugram-airport-to-ayodhya-taxi', destination: '/routes/delhi-airport-to-ayodhya-taxi', permanent: true },
      { source: '/gurugram-airport-to-prayagraj-taxi', destination: '/routes/delhi-airport-to-prayagraj-taxi', permanent: true },
      { source: '/gurugram-airport-to-bareilly-taxi', destination: '/routes/delhi-airport-to-bareilly-taxi', permanent: true },
      { source: '/gurugram-airport-to-moradabad-taxi', destination: '/routes/delhi-airport-to-moradabad-taxi', permanent: true },
      { source: '/gurugram-airport-to-gorakhpur-taxi', destination: '/routes/delhi-airport-to-gorakhpur-taxi', permanent: true },
      { source: '/gurugram-airport-to-aligarh-taxi', destination: '/routes/delhi-airport-to-aligarh-taxi', permanent: true },

      // Common non-suffix legacy routes -> canonical -taxi routes
      { source: '/routes/delhi-to-haridwar', destination: '/routes/delhi-to-haridwar-taxi', permanent: true },
      { source: '/routes/delhi-to-dehradun', destination: '/routes/delhi-to-dehradun-taxi', permanent: true },
      { source: '/routes/delhi-to-haldwani', destination: '/routes/delhi-to-haldwani-taxi', permanent: true },
      { source: '/routes/delhi-to-rishikesh', destination: '/routes/delhi-to-rishikesh-taxi', permanent: true },
      { source: '/routes/delhi-to-shimla', destination: '/routes/delhi-to-shimla-taxi', permanent: true },
      { source: '/routes/delhi-to-agra', destination: '/routes/delhi-to-agra-taxi', permanent: true },
      { source: '/routes/delhi-to-jaipur', destination: '/routes/delhi-to-jaipur-taxi', permanent: true },
      { source: '/routes/delhi-to-nainital', destination: '/routes/delhi-to-nainital-taxi', permanent: true },
      { source: '/routes/delhi-to-chandigarh', destination: '/routes/delhi-to-chandigarh-taxi', permanent: true },
      { source: '/routes/delhi-to-manali', destination: '/routes/delhi-to-manali-taxi', permanent: true },
      { source: '/routes/delhi-to-amritsar', destination: '/routes/delhi-to-amritsar-taxi', permanent: true },
      { source: '/routes/delhi-to-lucknow', destination: '/routes/delhi-to-lucknow-taxi', permanent: true },
      { source: '/routes/delhi-to-ayodhya', destination: '/routes/delhi-to-ayodhya-taxi', permanent: true },
      { source: '/routes/delhi-to-varanasi', destination: '/routes/delhi-to-varanasi-taxi', permanent: true },

      // Legacy / vanity 404 resolution: Delhi to Noida Taxi -> Canonical Noida Taxi Service Hub
      { source: '/routes/delhi-to-noida-taxi', destination: '/taxi-service/noida', permanent: true },
      { source: '/delhi-to-noida-taxi', destination: '/taxi-service/noida', permanent: true },

      // Duplicate alias route consolidation (Phase 2 SEO)
      { source: '/routes/noida-airport-to-agra-taxi', destination: '/routes/noida-international-airport-to-agra-taxi', permanent: true },
      { source: '/routes/noida-airport-to-mathura-taxi', destination: '/routes/noida-international-airport-to-mathura-taxi', permanent: true },
      { source: '/routes/noida-airport-to-vrindavan-taxi', destination: '/routes/noida-international-airport-to-vrindavan-taxi', permanent: true },
      { source: '/routes/noida-airport-to-lucknow-taxi', destination: '/routes/noida-international-airport-to-lucknow-taxi', permanent: true },
      { source: '/routes/noida-airport-to-kanpur-taxi', destination: '/routes/noida-international-airport-to-kanpur-taxi', permanent: true },
      { source: '/routes/noida-airport-to-varanasi-taxi', destination: '/routes/noida-international-airport-to-varanasi-taxi', permanent: true },
      { source: '/routes/noida-airport-to-ayodhya-taxi', destination: '/routes/noida-international-airport-to-ayodhya-taxi', permanent: true },
      { source: '/routes/noida-airport-to-prayagraj-taxi', destination: '/routes/noida-international-airport-to-prayagraj-taxi', permanent: true },
      { source: '/routes/noida-airport-to-bareilly-taxi', destination: '/routes/noida-international-airport-to-bareilly-taxi', permanent: true },
      { source: '/routes/noida-airport-to-moradabad-taxi', destination: '/routes/noida-international-airport-to-moradabad-taxi', permanent: true },
      { source: '/routes/noida-airport-to-gorakhpur-taxi', destination: '/routes/noida-international-airport-to-gorakhpur-taxi', permanent: true },
      { source: '/routes/noida-airport-to-aligarh-taxi', destination: '/routes/noida-international-airport-to-aligarh-taxi', permanent: true },
      { source: '/routes/noida-international-airport-to-new-delhi-taxi', destination: '/routes/noida-international-airport-to-delhi-taxi', permanent: true },
      { source: '/routes/new-delhi-to-noida-international-airport-taxi', destination: '/routes/delhi-to-noida-international-airport-taxi', permanent: true },
      { source: '/routes/delhi-airport-to-new-delhi-taxi', destination: '/routes/delhi-airport-to-delhi-taxi', permanent: true },
      { source: '/routes/new-delhi-to-delhi-airport-taxi', destination: '/routes/delhi-to-delhi-airport-taxi', permanent: true },
    ];
  },
};

export default nextConfig;

import { MetadataRoute } from 'next';
import { SITE_CONFIG } from '@/lib/seo';
import masterRoutesData from '@/lib/data/processed-master-routes.json';
import { LOCALITIES_DATA } from '@/lib/data/localities-data';
import { AIRPORT_ROUTES_DATA } from '@/lib/data/airport-routes-data';
import { BLOG_ARTICLES } from '@/lib/data/blog-data';
import { TOUR_PACKAGES_DATA } from '@/lib/data/tour-packages-data';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = SITE_CONFIG.domain;
  const stableDate = new Date('2026-12-27T00:00:00.000Z');

  const staticPages: MetadataRoute.Sitemap = [
    { url: baseUrl, lastModified: stableDate, changeFrequency: 'daily', priority: 1.0 },
    { url: `${baseUrl}/services`, lastModified: stableDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/routes`, lastModified: stableDate, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/taxi-service`, lastModified: stableDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/airport-transfers`, lastModified: stableDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/fleet`, lastModified: stableDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/local-rentals`, lastModified: stableDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/faq`, lastModified: stableDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/booking-policy`, lastModified: stableDate, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/about`, lastModified: stableDate, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/contact`, lastModified: stableDate, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/blog`, lastModified: stableDate, changeFrequency: 'daily', priority: 0.8 },
    { url: `${baseUrl}/reviews`, lastModified: stableDate, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${baseUrl}/terms`, lastModified: stableDate, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/privacy`, lastModified: stableDate, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/cancellation`, lastModified: stableDate, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/tempo-traveller`, lastModified: stableDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/bus-charter`, lastModified: stableDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/corporate-taxi`, lastModified: stableDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/chardham-yatra`, lastModified: stableDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/tour-packages`, lastModified: stableDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/fleet/hatchback`, lastModified: stableDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/fleet/sedan`, lastModified: stableDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/fleet/suv-muv`, lastModified: stableDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/fleet/executive-suv`, lastModified: stableDate, changeFrequency: 'weekly', priority: 0.8 },
  ];

  // 20 Locality pages (/taxi-service/[locality])
  const localityPages: MetadataRoute.Sitemap = Object.keys(LOCALITIES_DATA).map((slug) => ({
    url: `${baseUrl}/taxi-service/${slug}`,
    lastModified: stableDate,
    changeFrequency: 'weekly',
    priority: 0.85,
  }));

  // Dedicated Airport Routes (/airport-transfers/[slug])
  const airportPages: MetadataRoute.Sitemap = Object.keys(AIRPORT_ROUTES_DATA).map((slug) => ({
    url: `${baseUrl}/airport-transfers/${slug}`,
    lastModified: stableDate,
    changeFrequency: 'weekly',
    priority: 0.85,
  }));

  // Blog Articles (/blog/[slug])
  const blogPages: MetadataRoute.Sitemap = Object.keys(BLOG_ARTICLES).map((slug) => ({
    url: `${baseUrl}/blog/${slug}`,
    lastModified: stableDate,
    changeFrequency: 'monthly',
    priority: 0.75,
  }));

  // Tour Packages (/tour-packages/[slug])
  const tourPackagePages: MetadataRoute.Sitemap = TOUR_PACKAGES_DATA.map((pkg) => ({
    url: `${baseUrl}/tour-packages/${pkg.slug}`,
    lastModified: stableDate,
    changeFrequency: 'weekly',
    priority: 0.85,
  }));

  // All 974 Pre-rendered Master Outstation Routes (/routes/[slug]) for Complete Google Search Console Indexing
  const dynamicRoutePages: MetadataRoute.Sitemap = masterRoutesData.map((mr) => ({
    url: `${baseUrl}/routes/${mr.slug}`,
    lastModified: stableDate,
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  return [
    ...staticPages,
    ...localityPages,
    ...airportPages,
    ...blogPages,
    ...tourPackagePages,
    ...dynamicRoutePages,
  ];
}

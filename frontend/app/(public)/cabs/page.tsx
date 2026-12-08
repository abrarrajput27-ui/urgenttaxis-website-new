import { Metadata } from 'next';
import { Suspense } from 'react';
import CabsClient from './CabsClient';
import { constructMetadata } from '@/lib/seo';

export const metadata: Metadata = constructMetadata({
  title: 'Available Cabs & Instant Fares',
  description:
    'Choose from verified sedans, SUVs, and Innova Crysta outstation cabs and airport transfers. Instant transparent pricing with 30% advance token.',
  canonicalPath: '/cabs',
  noIndex: true,
});

export default function CabsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <h1 className="sr-only">Available Cabs &amp; Instant Fares</h1>
          <div className="animate-pulse bg-slate-200 h-24 rounded-2xl w-full max-w-4xl"></div>
        </div>
      }
    >
      <CabsClient />
    </Suspense>
  );
}

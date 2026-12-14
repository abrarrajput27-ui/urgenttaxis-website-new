import React, { Suspense } from 'react';
import PaymentClient from './PaymentClient';
import { constructMetadata } from '@/lib/seo';

export const metadata = constructMetadata({
  title: 'Payment Portal',
  description: 'Urgent Taxis test payment checkout portal for Manual UPI QR, Mock Simulator, and Gateway Adapter testing.',
  canonicalPath: '/payment',
  noIndex: true,
});

export default function PaymentPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-700 font-bold text-sm">
          Loading Urgent Taxis Payment Portal...
        </div>
      }
    >
      <PaymentClient />
    </Suspense>
  );
}

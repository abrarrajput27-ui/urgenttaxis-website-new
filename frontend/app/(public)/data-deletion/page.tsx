import Link from 'next/link';
import { constructMetadata, SITE_CONFIG } from '@/lib/seo';
import PublicBreadcrumbs from '@/components/public/Breadcrumbs';

export const metadata = constructMetadata({
  title: 'User Data Deletion Instructions',
  description:
    'Learn how to request deletion of Meta-associated data from Urgent Taxis and how to remove the app from Facebook settings.',
  canonicalPath: '/data-deletion',
});

export const revalidate = 3600;

export default function DataDeletionPage() {
  const breadcrumbItems = [
    { label: 'Home', href: '/' },
    { label: 'Data Deletion' },
  ];

  return (
    <div className="pb-16 bg-slate-50 min-h-screen text-slate-900">
      <div className="bg-white border-b border-slate-100">
        <PublicBreadcrumbs items={breadcrumbItems} />
      </div>

      <section className="py-10 sm:py-14 md:py-16 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
        <h1 className="text-3xl sm:text-4xl font-black text-brand-blue tracking-tight mb-8">
          User Data Deletion Instructions
        </h1>

        <div className="bg-white border border-slate-200 p-8 rounded-3xl shadow-sm space-y-6 text-sm text-slate-700 leading-relaxed font-medium">
          <p>
            Urgent Taxis respects your privacy and provides clear instructions for requesting the deletion of data associated with Meta (Facebook / WhatsApp Business Platform) integrations.
          </p>

          <h2 className="text-lg font-black text-slate-900 mt-6">
            1. How to Remove Urgent Taxis from Facebook Settings
          </h2>
          <ol className="list-decimal pl-5 space-y-2">
            <li>Go to your Facebook account&apos;s <strong>Settings &amp; Privacy</strong> &rarr; <strong>Settings</strong>.</li>
            <li>Open <strong>Apps and Websites</strong> (or <strong>Business Integrations</strong>).</li>
            <li>Locate <strong>Urgent Taxis</strong> in the list of connected apps.</li>
            <li>Click <strong>Remove</strong> to revoke app access.</li>
          </ol>

          <h2 className="text-lg font-black text-slate-900 mt-6">
            2. How to Request Deletion of Meta-Associated Data
          </h2>
          <p>
            You can request deletion of Meta-associated integration data (such as app-scoped user identifiers, OAuth connection metadata, and synced WhatsApp CRM thread copies) by contacting Urgent Taxis through our verified support channels:
          </p>
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong>Email:</strong>{' '}
              <a
                href={`mailto:${SITE_CONFIG.supportEmail}`}
                className="text-brand-blue underline hover:opacity-80"
              >
                {SITE_CONFIG.supportEmail}
              </a>
            </li>
            <li>
              <strong>Phone:</strong>{' '}
              <a
                href={`tel:${SITE_CONFIG.phoneRaw}`}
                className="text-brand-blue underline hover:opacity-80"
              >
                {SITE_CONFIG.phoneDisplay}
              </a>
            </li>
            <li>
              <strong>Support Form:</strong>{' '}
              <Link href="/contact" className="text-brand-blue underline hover:opacity-80">
                Contact Us
              </Link>
            </li>
          </ul>

          <h2 className="text-lg font-black text-slate-900 mt-6">
            3. Scope of Deletion vs. Legally Retained Business Records
          </h2>
          <p>
            Upon verifying a valid deletion request, we review and remove Meta-associated integration identifiers and non-statutory WhatsApp CRM sync records. However, Urgent Taxis does <strong>not</strong> delete records that are required for active cab operations, fraud prevention, or legal/tax compliance, including:
          </p>
          <ul className="list-disc pl-5 space-y-2">
            <li>Confirmed cab bookings and trip dispatch logs</li>
            <li>GST invoices, payment receipts, and financial accounting records</li>
            <li>Records required to be retained under applicable Indian law or regulatory obligations</li>
          </ul>

          <p className="mt-8 text-xs text-slate-500">
            See also our{' '}
            <Link href="/privacy" className="text-brand-blue underline">
              Privacy Policy
            </Link>{' '}
            and{' '}
            <Link href="/terms" className="text-brand-blue underline">
              Terms and Conditions
            </Link>
            .
          </p>
        </div>
      </section>
    </div>
  );
}

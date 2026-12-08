import { getVendorPageContext } from '@/lib/auth/vendor-portal';
import VendorPortalClient from './VendorPortalClient';

export const dynamic = 'force-dynamic';

export default async function VendorPortalPage() {
  const { vendor } = await getVendorPageContext();
  return <VendorPortalClient initialVendor={vendor} />;
}

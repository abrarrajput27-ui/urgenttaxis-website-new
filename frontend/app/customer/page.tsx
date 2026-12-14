import { getCustomerPageContext } from '@/lib/auth/customer-portal';
import CustomerPortalClient from './CustomerPortalClient';

export const dynamic = 'force-dynamic';

export default async function CustomerPortalPage() {
  const { customer } = await getCustomerPageContext();
  return <CustomerPortalClient initialCustomer={customer} />;
}

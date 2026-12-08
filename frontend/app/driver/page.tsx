import { getDriverPageContext } from '@/lib/auth/driver-portal';
import DriverPortalClient from './DriverPortalClient';

export const dynamic = 'force-dynamic';

export default async function DriverPortalPage() {
  const { driver } = await getDriverPageContext();
  return <DriverPortalClient initialDriver={driver} />;
}

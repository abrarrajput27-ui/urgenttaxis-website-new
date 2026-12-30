import Link from 'next/link';
import { notFound } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import { supabaseAdmin } from '@/lib/supabase/admin';
import BookingDetailClient from './BookingDetailClient';

export const dynamic = 'force-dynamic';

export default async function BookingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, currentUser } = await getAdminPageContext();

  const adminClient = supabaseAdmin();
  const [bookingRes, driversRes, fleetRes, auditRes] = await Promise.all([
    supabase
      .from('bookings')
      .select(
        `
        *,
        customers ( id, full_name, phone, email ),
        vehicle_categories ( id, name ),
        fare_snapshots ( customer_payable, token_amount, balance_amount, breakdown_json ),
        fleet_assignments ( id, fleet_id, driver_id, driver_allowance_payout, vendor_commission_payout, actual_fleet ( registration_number, vendors ( company_name ) ), drivers ( full_name, phone ) ),
        payments ( id, amount, payment_mode, transaction_reference, status, created_at )
      `
      )
      .eq('id', id)
      .single(),
    supabase.from('drivers').select('id, full_name, phone').eq('is_active', true).order('full_name'),
    supabase.from('actual_fleet').select('id, registration_number, vehicle_variants ( variant_name, fuel_type )').eq('is_active', true).order('registration_number'),
    adminClient
      .from('audit_logs')
      .select('id, action, old_values, new_values, created_at')
      .eq('entity_id', id)
      .order('created_at', { ascending: false })
      .limit(25),
  ]);

  if (bookingRes.error || !bookingRes.data) {
    notFound();
  }

  return (
    <AdminShell user={currentUser}>
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="flex items-center gap-3">
          <Link href="/admin/bookings" className="text-sm font-bold text-blue-700 hover:underline">
            &larr; Back to Bookings
          </Link>
        </div>
        <BookingDetailClient
          booking={bookingRes.data}
          drivers={driversRes.data || []}
          fleet={fleetRes.data || []}
          auditHistory={auditRes.data || []}
        />
      </div>
    </AdminShell>
  );
}

import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import FleetClient from './FleetClient';

export const dynamic = 'force-dynamic';

export default async function ActualFleetPage() {
  const { supabase, currentUser } = await getAdminPageContext();

  const [{ data: fleet }, { data: variants }, { data: vendors }, { data: drivers }] = await Promise.all([
    supabase
      .from('actual_fleet')
      .select(`
        id, variant_id, registration_number, chassis_number, vendor_id, default_driver_id, status, is_active, created_at, updated_at,
        vehicle_variants ( id, variant_name, fuel_type, vehicle_models ( id, brand_name, model_name, vehicle_categories ( id, name ) ) ),
        vendors ( id, company_name, phone ),
        drivers ( id, full_name, phone ),
        vehicle_documents ( id, document_type, file_url, expiry_date, is_verified, created_at )
      `)
      .order('created_at', { ascending: false }),
    supabase
      .from('vehicle_variants')
      .select('id, variant_name, fuel_type, vehicle_models(id, brand_name, model_name, vehicle_categories(id, name))')
      .eq('is_active', true)
      .order('variant_name', { ascending: true }),
    supabase.from('vendors').select('id, company_name, phone').eq('is_active', true).order('company_name'),
    supabase.from('drivers').select('id, full_name, phone, vendor_id').eq('is_active', true).order('full_name'),
  ]);

  const cleanVariants = (variants || []).filter((v: any) => {
    const str = `${v.variant_name || ''} ${v.vehicle_models?.brand_name || ''} ${v.vehicle_models?.model_name || ''}`;
    return !/testbrand|testmodel|testvar|mxcwezhd/i.test(str);
  });

  return (
    <AdminShell user={currentUser}>
      <FleetClient
        initialFleet={fleet || []}
        variants={cleanVariants}
        vendors={vendors || []}
        drivers={drivers || []}
      />
    </AdminShell>
  );
}

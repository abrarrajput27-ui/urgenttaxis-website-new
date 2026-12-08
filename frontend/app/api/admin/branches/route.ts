import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';

const READ_ROLES = ['super_admin', 'admin', 'finance', 'booking_manager', 'fleet_manager'];
const WRITE_ROLES = ['super_admin', 'admin'];

const PLANNED_BRANCHES = ['Ghaziabad', 'Haldwani', 'Ramnagar', 'Haridwar', 'Dehradun', 'Noida', 'Delhi'];

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const [branchesRes, { count: bookingsCount }, { count: driversCount }, { count: vendorsCount }, { count: fleetCount }] =
    await Promise.all([
      supabase.from('branches').select('*').order('branch_name'),
      supabase.from('bookings').select('*', { count: 'exact', head: true }),
      supabase.from('drivers').select('*', { count: 'exact', head: true }),
      supabase.from('vendors').select('*', { count: 'exact', head: true }),
      supabase.from('actual_fleet').select('*', { count: 'exact', head: true }),
    ]);

  return NextResponse.json({
    success: true,
    branches: branchesRes.error ? [] : branchesRes.data || [],
    migrationPending: Boolean(branchesRes.error),
    plannedLocations: PLANNED_BRANCHES,
    unassignedSummary: {
      bookings: bookingsCount || 0,
      drivers: driversCount || 0,
      vendors: vendorsCount || 0,
      fleet: fleetCount || 0,
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body || !body.branch_code || !body.branch_name || !body.city) {
    return NextResponse.json({ success: false, message: 'branch_code, branch_name, and city are required' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('branches')
    .insert({
      branch_code: String(body.branch_code).trim().toUpperCase(),
      branch_name: String(body.branch_name).trim(),
      city: String(body.city).trim(),
      address: body.address ? String(body.address).trim() : null,
      contact_phone: body.contact_phone ? String(body.contact_phone).trim() : null,
      contact_email: body.contact_email ? String(body.contact_email).trim() : null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
  return NextResponse.json({ success: true, branch: data }, { status: 201 });
}

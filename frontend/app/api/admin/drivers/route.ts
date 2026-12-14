import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';
import { assertEnvironmentWriteAllowed } from '@/lib/env/data-environment';

const READ_ROLES = ['super_admin', 'admin', 'fleet_manager', 'booking_manager', 'dispatcher', 'finance'];
const WRITE_ROLES = ['super_admin', 'admin', 'fleet_manager', 'booking_manager'];

function normalizeIndianPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) return `+${digits}`;
  return null;
}

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from('drivers')
    .select('id, full_name, phone, license_number, vendor_id, is_active, created_at, vendors(id, company_name)')
    .order('created_at', { ascending: false });
  if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  return NextResponse.json({ success: true, drivers: data || [] });
}

export async function POST(req: NextRequest) {
  assertEnvironmentWriteAllowed();
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const fullName = String(body.full_name || '').trim();
    const phoneRaw = String(body.phone || '').trim();
    const licenseNumber = String(body.license_number || '').trim().toUpperCase();

    if (!fullName || !phoneRaw || !licenseNumber) {
      return NextResponse.json({ success: false, message: 'Driver name, phone, and license number are required' }, { status: 400 });
    }

    const phone = normalizeIndianPhone(phoneRaw);
    if (!phone) {
      return NextResponse.json({ success: false, message: 'Enter a valid 10-digit Indian mobile number' }, { status: 400 });
    }

    const supabase = await supabaseServer();
    const { data: existing } = await supabase
      .from('drivers')
      .select('id, full_name, phone, license_number')
      .or(`phone.eq.${phone},license_number.eq.${licenseNumber}`)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        {
          success: false,
          message: `Driver "${existing.full_name}" already exists with matching phone or licence (${existing.license_number})`,
        },
        { status: 409 }
      );
    }

    const { data, error } = await supabase
      .from('drivers')
      .insert({
        full_name: fullName,
        phone,
        license_number: licenseNumber,
        vendor_id: body.vendor_id || null,
        is_active: body.is_active !== false,
      })
      .select('id, full_name, phone, license_number, is_active')
      .single();

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
    return NextResponse.json({ success: true, driver: data }, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  assertEnvironmentWriteAllowed();
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const id = String(body.id || '').trim();
    if (!id) return NextResponse.json({ success: false, message: 'Driver id is required' }, { status: 400 });

    const updates: Record<string, unknown> = {};
    if (body.full_name) updates.full_name = String(body.full_name).trim();
    if (body.phone) updates.phone = String(body.phone).trim();
    if (body.license_number) updates.license_number = String(body.license_number).trim();
    if (body.vendor_id !== undefined) updates.vendor_id = body.vendor_id || null;
    if (body.is_active !== undefined) updates.is_active = Boolean(body.is_active);

    const supabase = await supabaseServer();
    const { error } = await supabase.from('drivers').update(updates).eq('id', id);
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { assertEnvironmentWriteAllowed } from '@/lib/env/data-environment';

const READ_ROLES = ['super_admin', 'admin', 'fleet_manager', 'booking_manager', 'dispatcher', 'finance'];
const WRITE_ROLES = ['super_admin', 'admin', 'fleet_manager', 'booking_manager'];

function normalizePhone(raw: string): string | null {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) return `+${digits}`;
  if (digits.length >= 7 && digits.length <= 15) return `+${digits}`;
  return null;
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const queryStr = (req.nextUrl.searchParams.get('query') || '').trim();
  const supabase = supabaseAdmin();
  let q = supabase
    .from('drivers')
    .select('id, full_name, phone, license_number, vendor_id, is_active, created_at, vendors(id, company_name)')
    .order('created_at', { ascending: false });
  if (queryStr) {
    q = q.or(`full_name.ilike.%${queryStr}%,phone.ilike.%${queryStr}%,license_number.ilike.%${queryStr}%`);
  }
  const { data, error } = await q;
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
    const rawLicense = body.license_number ? String(body.license_number).trim().toUpperCase() : null;
    const realLicense = rawLicense && rawLicense.length >= 6 ? rawLicense : null;

    if (!fullName || !phoneRaw) {
      return NextResponse.json(
        { success: false, message: 'Driver name and phone number are required' },
        { status: 400 }
      );
    }

    const phone = normalizePhone(phoneRaw);
    if (!phone) {
      return NextResponse.json({ success: false, message: 'Enter a valid 10-digit Indian or international phone number' }, { status: 400 });
    }
    const licenseNumber = realLicense || `PENDING-${phone.replace(/\D/g, '').slice(-10)}`;

    const supabase = supabaseAdmin();
    const orFilter = realLicense
      ? `phone.eq.${phone},license_number.eq.${realLicense}`
      : `phone.eq.${phone}`;
    const { data: existing } = await supabase
      .from('drivers')
      .select('id, full_name, phone, license_number')
      .or(orFilter)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        {
          success: false,
          message: `Driver "${existing.full_name}" already exists with matching phone or licence${existing.license_number ? ` (${existing.license_number})` : ''}`,
        },
        { status: 409 }
      );
    }

    const profileMeta = {
      alternate_phone: body.alternate_phone || null,
      emergency_contact_name: body.emergency_contact_name || null,
      emergency_contact_phone: body.emergency_contact_phone || null,
      address: body.address || null,
      city: body.city || null,
      pin_code: body.pin_code || null,
      license_issue_date: body.license_issue_date || null,
      license_expiry_date: body.license_expiry_date || null,
      license_class: body.license_class || 'LMV-TR',
      driver_type: body.driver_type || 'in_house',
      profile_photo_url: body.profile_photo_url || null,
      license_doc_url: body.license_doc_url || null,
      license_doc_back_url: body.license_doc_back_url || null,
      aadhaar_doc_url: body.aadhaar_doc_url || null,
      aadhaar_doc_back_url: body.aadhaar_doc_back_url || null,
      pan_doc_url: body.pan_doc_url || null,
    };

    const { data, error } = await supabase
      .from('drivers')
      .insert({
        full_name: fullName,
        phone,
        license_number: licenseNumber,
        vendor_id: body.vendor_id || null,
        is_active: body.is_active !== false,
        profile_meta: profileMeta,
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
    if (body.phone !== undefined && String(body.phone).trim()) {
      const normalized = normalizePhone(String(body.phone));
      if (!normalized) {
        return NextResponse.json({ success: false, message: 'Enter a valid phone number' }, { status: 400 });
      }
      updates.phone = normalized;
    }
    if (body.license_number) updates.license_number = String(body.license_number).trim().toUpperCase();
    if (body.vendor_id !== undefined) updates.vendor_id = body.vendor_id || null;
    if (body.is_active !== undefined) updates.is_active = Boolean(body.is_active);

    const supabase = supabaseAdmin();
    const { error } = await supabase.from('drivers').update(updates).eq('id', id);
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';

const READ_ROLES = ['super_admin', 'admin', 'fleet_manager', 'booking_manager', 'finance'];
const WRITE_ROLES = ['super_admin', 'admin', 'fleet_manager', 'booking_manager'];

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from('vendors')
    .select('id, company_name, contact_person, phone, email, is_active, created_at')
    .order('created_at', { ascending: false });
  if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  return NextResponse.json({ success: true, vendors: data || [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const companyName = String(body.company_name || '').trim();
    const contactPerson = String(body.contact_person || '').trim();
    const phone = String(body.phone || '').trim();

    if (!companyName || !contactPerson || !phone) {
      return NextResponse.json({ success: false, message: 'Company name, contact person, and phone are required' }, { status: 400 });
    }

    const supabase = await supabaseServer();
    const { data, error } = await supabase
      .from('vendors')
      .insert({
        company_name: companyName,
        contact_person: contactPerson,
        phone,
        email: body.email ? String(body.email).trim() : null,
        is_active: body.is_active !== false,
      })
      .select('id, company_name, contact_person, phone, email, is_active')
      .single();

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
    return NextResponse.json({ success: true, vendor: data }, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const id = String(body.id || '').trim();
    if (!id) return NextResponse.json({ success: false, message: 'Vendor id is required' }, { status: 400 });

    const updates: Record<string, unknown> = {};
    if (body.company_name) updates.company_name = String(body.company_name).trim();
    if (body.contact_person) updates.contact_person = String(body.contact_person).trim();
    if (body.phone) updates.phone = String(body.phone).trim();
    if (body.email !== undefined) updates.email = body.email ? String(body.email).trim() : null;
    if (body.is_active !== undefined) updates.is_active = Boolean(body.is_active);

    const supabase = await supabaseServer();
    const { error } = await supabase.from('vendors').update(updates).eq('id', id);
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}

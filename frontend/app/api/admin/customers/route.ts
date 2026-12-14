import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';
import { assertEnvironmentWriteAllowed } from '@/lib/env/data-environment';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'finance', 'billing_clerk'];
const WRITE_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher'];

function normalizeIndianPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) return `+${digits}`;
  return null;
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const queryStr = (req.nextUrl.searchParams.get('query') || '').trim();
  let q = supabase.from('customers').select('id, full_name, phone, phone_e164, email, customer_type, created_at').order('created_at', { ascending: false }).limit(50);
  if (queryStr) {
    q = q.or(`full_name.ilike.%${queryStr}%,phone.ilike.%${queryStr}%`);
  }
  const { data, error } = await q;
  if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  return NextResponse.json({ success: true, customers: data || [] });
}

export async function POST(req: NextRequest) {
  assertEnvironmentWriteAllowed();
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const fullName = String(body.full_name || '').trim();
    const phone = String(body.phone || '').trim();
    if (!fullName || !phone) {
      return NextResponse.json({ success: false, message: 'Name and phone are required' }, { status: 400 });
    }
    const phoneE164 = normalizeIndianPhone(phone);
    if (!phoneE164) {
      return NextResponse.json(
        { success: false, message: 'Enter a valid 10-digit Indian mobile number' },
        { status: 400 }
      );
    }

    const supabase = await supabaseServer();
    const { data: existing } = await supabase
      .from('customers')
      .select('id, full_name, phone')
      .or(`phone_e164.eq.${phoneE164},phone.eq.${phoneE164}`)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        {
          success: false,
          message: `Customer "${existing.full_name}" already exists with mobile ${existing.phone}`,
          existingCustomer: existing,
        },
        { status: 409 }
      );
    }

    const { data, error } = await supabase
      .from('customers')
      .insert({
        full_name: fullName,
        phone: phoneE164,
        phone_e164: phoneE164,
        email: body.email ? String(body.email).trim() : null,
        customer_type: body.customer_type || 'retail',
      })
      .select('id, full_name, phone, email')
      .single();

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });

    if (data && body.notes && String(body.notes).trim()) {
      await supabase.from('customer_communications').insert({
        customer_id: data.id,
        user_id: auth.user.id,
        channel: 'CRM_NOTE',
        direction: 'INTERNAL',
        message_summary: String(body.notes).trim(),
        verification_level: 'manually_entered',
      });
    }

    return NextResponse.json({ success: true, customer: data }, { status: 201 });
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
    if (!id) return NextResponse.json({ success: false, message: 'Customer id is required' }, { status: 400 });

    const supabase = await supabaseServer();
    if (body.note && String(body.note).trim()) {
      await supabase.from('customer_communications').insert({
        customer_id: id,
        user_id: auth.user.id,
        channel: 'CRM_NOTE',
        direction: 'INTERNAL',
        message_summary: String(body.note).trim(),
        verification_level: 'manually_entered',
      });
    }

    const updates: Record<string, unknown> = {};
    if (body.full_name) updates.full_name = String(body.full_name).trim();
    if (body.email !== undefined) updates.email = body.email ? String(body.email).trim() : null;
    if (body.customer_type) updates.customer_type = body.customer_type;

    if (Object.keys(updates).length > 0) {
      const { error } = await supabase.from('customers').update(updates).eq('id', id);
      if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}

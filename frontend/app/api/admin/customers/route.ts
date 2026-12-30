import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { assertEnvironmentWriteAllowed } from '@/lib/env/data-environment';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'finance', 'billing_clerk'];
const WRITE_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher'];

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

  const supabase = supabaseAdmin();
  const queryStr = (req.nextUrl.searchParams.get('query') || '').trim();
  let q = supabase.from('customers').select('id, full_name, phone, email, created_at').order('created_at', { ascending: false }).limit(50);
  if (queryStr) {
    q = q.or(`full_name.ilike.%${queryStr}%,phone.ilike.%${queryStr}%,email.ilike.%${queryStr}%`);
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
    const phoneE164 = normalizePhone(phone);
    if (!phoneE164) {
      return NextResponse.json(
        { success: false, message: 'Enter a valid 10-digit Indian or international phone number' },
        { status: 400 }
      );
    }

    const supabase = supabaseAdmin();
    const emailVal = body.email ? String(body.email).trim().toLowerCase() : null;
    const raw10 = phoneE164.replace(/^\+91/, '');
    const orParts = [`phone.eq.${phoneE164}`, `phone.eq.${raw10}`];
    if (emailVal) orParts.push(`email.ilike.${emailVal}`);

    const { data: existing } = await supabase
      .from('customers')
      .select('id, full_name, phone, email')
      .or(orParts.join(','))
      .limit(1)
      .maybeSingle();

    if (existing) {
      const { data: mergedCustomer, error: mergeErr } = await supabase
        .from('customers')
        .update({
          full_name: existing.full_name || fullName,
          phone: phoneE164,
          email: existing.email || emailVal,
        })
        .eq('id', existing.id)
        .select('id, full_name, phone, email')
        .single();

      if (mergeErr) {
        return NextResponse.json({ success: false, message: mergeErr.message }, { status: 500 });
      }

      return NextResponse.json({
        success: true,
        merged: true,
        message: `Merged with existing customer "${mergedCustomer.full_name}"`,
        customer: mergedCustomer,
      });
    }

    const { data, error } = await supabase
      .from('customers')
      .insert({
        full_name: fullName,
        phone: phoneE164,
        email: body.email ? String(body.email).trim() : null,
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

    const supabase = supabaseAdmin();
    if (body.note && String(body.note).trim()) {
      await supabase.from('customer_communications').insert({
        customer_id: id,
        user_id: auth.user.id,
        channel: 'CRM_NOTE',
        direction: 'INTERNAL',
        message_summary: String(body.note).trim(),
      });
    }

    const updates: Record<string, unknown> = {};
    if (body.full_name) updates.full_name = String(body.full_name).trim();
    if (body.phone !== undefined && String(body.phone).trim()) {
      const normalized = normalizePhone(String(body.phone));
      if (!normalized) {
        return NextResponse.json({ success: false, message: 'Enter a valid phone number' }, { status: 400 });
      }
      updates.phone = normalized;
    }
    if (body.email !== undefined) updates.email = body.email ? String(body.email).trim() : null;

    if (Object.keys(updates).length > 0) {
      const { error } = await supabase.from('customers').update(updates).eq('id', id);
      if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}

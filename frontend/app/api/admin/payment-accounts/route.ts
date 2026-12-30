import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

const ALLOWED_ROLES = ['super_admin', 'admin', 'finance', 'booking_manager'];

async function requireAdminRole() {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, status: 401, message: 'Unauthorized' };

  const { data: userRoles } = await supabase
    .from('user_roles')
    .select('roles(role_code)')
    .eq('user_id', user.id);

  const roles =
    (userRoles as Array<{ roles: { role_code: string } | { role_code: string }[] | null }> | null)
      ?.map((r) => (Array.isArray(r.roles) ? r.roles[0]?.role_code : r.roles?.role_code))
      .filter((x): x is string => Boolean(x)) || [];

  if (!roles.some((r) => ALLOWED_ROLES.includes(r))) {
    return { ok: false as const, status: 403, message: 'Forbidden' };
  }
  return { ok: true as const, user };
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminRole();
  if (!auth.ok) return NextResponse.json({ success: false, message: auth.message }, { status: auth.status });

  const activeOnly = req.nextUrl.searchParams.get('activeOnly') === 'true';
  const sb = supabaseAdmin();
  let query = sb.from('payment_receiving_accounts').select('*').order('created_at', { ascending: false });
  if (activeOnly) query = query.eq('is_active', true);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({
      success: true,
      accounts: [],
      setupRequired: error.message.includes('does not exist') || error.message.includes('schema cache'),
    });
  }
  return NextResponse.json({ success: true, accounts: data || [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRole();
  if (!auth.ok) return NextResponse.json({ success: false, message: auth.message }, { status: auth.status });

  const body = await req.json();
  const accountName = String(body.account_name || '').trim();
  const accountType = String(body.account_type || 'UPI').toUpperCase();
  const holderName = String(body.holder_name || '').trim();

  if (!accountName || !holderName) {
    return NextResponse.json({ success: false, message: 'Account display name and holder name are required.' }, { status: 400 });
  }

  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from('payment_receiving_accounts')
    .insert({
      account_name: accountName,
      account_type: ['CASH', 'BANK', 'UPI', 'PAYMENT_GATEWAY', 'OTHER'].includes(accountType) ? accountType : 'OTHER',
      holder_name: holderName,
      bank_name: body.bank_name ? String(body.bank_name).trim() : null,
      masked_account_number: body.masked_account_number ? String(body.masked_account_number).trim() : null,
      ifsc_code: body.ifsc_code ? String(body.ifsc_code).trim().toUpperCase() : null,
      upi_id: body.upi_id ? String(body.upi_id).trim() : null,
      gateway_name: body.gateway_name ? String(body.gateway_name).trim() : null,
      is_active: body.is_active !== false,
      notes: body.notes ? String(body.notes).trim() : null,
      created_by: auth.user.id,
    })
    .select('*')
    .single();

  if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
  return NextResponse.json({ success: true, account: data });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminRole();
  if (!auth.ok) return NextResponse.json({ success: false, message: auth.message }, { status: auth.status });

  const body = await req.json();
  const id = String(body.id || '').trim();
  if (!id) return NextResponse.json({ success: false, message: 'Account ID is required.' }, { status: 400 });

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.is_active === 'boolean') updates.is_active = body.is_active;
  if (body.account_name) updates.account_name = String(body.account_name).trim();
  if (body.holder_name) updates.holder_name = String(body.holder_name).trim();
  if (body.bank_name !== undefined) updates.bank_name = body.bank_name ? String(body.bank_name).trim() : null;
  if (body.upi_id !== undefined) updates.upi_id = body.upi_id ? String(body.upi_id).trim() : null;
  if (body.notes !== undefined) updates.notes = body.notes ? String(body.notes).trim() : null;

  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from('payment_receiving_accounts')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
  return NextResponse.json({ success: true, account: data });
}

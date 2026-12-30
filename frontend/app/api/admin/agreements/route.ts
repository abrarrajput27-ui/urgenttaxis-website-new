import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'fleet_manager', 'finance'];
const WRITE_ROLES = ['super_admin', 'admin', 'booking_manager', 'fleet_manager', 'finance'];
const CAT = 'ut_agreement_record';

function maskAadhaar(raw: unknown): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length <= 4) return `•••• ${digits}`;
  return `•••• •••• ${digits.slice(-4)}`;
}

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = supabaseAdmin();
  const { data, error } = await supabase
    .from('crm_master_options')
    .select('id, normalized_value, metadata, created_at, updated_at')
    .eq('category', CAT)
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }

  const agreements = (data || []).map((r: any) => ({
    id: r.normalized_value,
    ...(r.metadata || {}),
    created_at: r.created_at,
    updated_at: r.updated_at,
  }));

  const now = new Date().toISOString().slice(0, 10);
  const in30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  const kpis = {
    total: agreements.length,
    driver: agreements.filter((a: any) => a.type === 'driver').length,
    vendor: agreements.filter((a: any) => a.type === 'vendor').length,
    staff: agreements.filter((a: any) => a.type === 'staff').length,
    active: agreements.filter((a: any) => a.status === 'active').length,
    draft: agreements.filter((a: any) => a.status === 'draft').length,
    expired: agreements.filter((a: any) => a.status === 'expired' || (a.expiry_date && a.expiry_date < now && a.status === 'active')).length,
    expiring_30: agreements.filter((a: any) => a.status === 'active' && a.expiry_date && a.expiry_date >= now && a.expiry_date <= in30).length,
    terminated: agreements.filter((a: any) => a.status === 'terminated').length,
  };

  return NextResponse.json({ success: true, agreements, kpis });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const type = String(body.type || 'driver').trim();
    const refNo = String(body.ref_no || '').trim();
    const partyName = String(body.party_name || '').trim();

    if (!['driver', 'vendor', 'staff'].includes(type)) {
      return NextResponse.json({ success: false, message: 'Invalid agreement type.' }, { status: 400 });
    }
    if (!refNo || !partyName) {
      return NextResponse.json({ success: false, message: 'Reference Number and Party Name are required.' }, { status: 400 });
    }

    const id = `agr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const record = {
      id,
      type,
      ref_no: refNo,
      party_name: partyName,
      mobile: String(body.mobile || '').trim(),
      vehicle_no: String(body.vehicle_no || '').trim().toUpperCase(),
      aadhaar_masked: maskAadhaar(body.aadhaar),
      status: ['draft', 'active', 'expired', 'terminated', 'archived'].includes(body.status) ? body.status : 'draft',
      effective_date: String(body.effective_date || new Date().toISOString().slice(0, 10)).trim(),
      expiry_date: String(body.expiry_date || '').trim(),
      reminder_date: String(body.reminder_date || '').trim(),
      jurisdiction: String(body.jurisdiction || 'Ghaziabad / Delhi NCR').trim(),
      version: Number(body.version || 1),
      payload: (() => {
        const raw = body.payload && typeof body.payload === 'object' ? { ...body.payload } : {};
        if ('aadhaar' in raw) raw.aadhaar = maskAadhaar(raw.aadhaar);
        if ('aadhaarNumber' in raw) raw.aadhaarNumber = maskAadhaar(raw.aadhaarNumber);
        return raw;
      })(),
      created_by: auth.user?.email || 'admin',
      created_at: new Date().toISOString(),
    };

    const supabase = supabaseAdmin();
    const { error } = await supabase.from('crm_master_options').insert({
      category: CAT,
      value: `${refNo} — ${partyName}`,
      normalized_value: id,
      metadata: record,
    });

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });

    return NextResponse.json({ success: true, agreement: record });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const id = String(body.id || '').trim();
    if (!id) return NextResponse.json({ success: false, message: 'Agreement id is required.' }, { status: 400 });

    const supabase = supabaseAdmin();
    const { data: existing, error: fetchErr } = await supabase
      .from('crm_master_options')
      .select('id, metadata')
      .eq('category', CAT)
      .eq('normalized_value', id)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ success: false, message: 'Agreement not found.' }, { status: 404 });
    }

    const prev = (existing.metadata || {}) as Record<string, any>;
    const updated = {
      ...prev,
      status: ['draft', 'active', 'expired', 'terminated', 'archived'].includes(body.status) ? body.status : prev.status,
      expiry_date: body.expiry_date !== undefined ? String(body.expiry_date) : prev.expiry_date,
      reminder_date: body.reminder_date !== undefined ? String(body.reminder_date) : prev.reminder_date,
      signed_date: body.status === 'active' && !prev.signed_date ? new Date().toISOString().slice(0, 10) : prev.signed_date,
      updated_by: auth.user?.email || 'admin',
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('crm_master_options')
      .update({ metadata: updated })
      .eq('id', existing.id);

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });

    return NextResponse.json({ success: true, agreement: updated });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
  }
}

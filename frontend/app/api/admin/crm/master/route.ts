import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { formatVehicleNumber, normalizeKey, normalizePhone } from '@/lib/crm/calculations';

const ALLOWED_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'operations', 'finance', 'insurance'];

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const category = searchParams.get('category') || '';
  const q = (searchParams.get('q') || '').trim();
  const type = searchParams.get('type') || '';

  const sb = supabaseAdmin();

  try {
    // 1. Autofill lookup across live profiles (customers, drivers + warnings, vehicles, vendors, references)
    if (type === 'lookup_driver') {
      const phone = normalizePhone(q);
      if (!phone) return NextResponse.json({ success: true, match: null, warnings: [] });
      const [drvRes, warnRes] = await Promise.all([
        sb.from('drivers').select('id, full_name, phone').ilike('phone', `%${phone}%`).limit(1),
        sb.from('crm_driver_warnings').select('*').eq('normalized_phone', phone).order('trip_date', { ascending: false }).limit(10),
      ]);
      const match = drvRes.data?.[0] || null;
      return NextResponse.json({ success: true, match, warnings: warnRes.data || [] });
    }

    if (type === 'lookup_customer') {
      const phone = normalizePhone(q);
      if (!phone) return NextResponse.json({ success: true, match: null });
      const { data } = await sb.from('customers').select('id, full_name, phone, email').ilike('phone', `%${phone}%`).limit(1);
      return NextResponse.json({ success: true, match: data?.[0] || null });
    }

    if (type === 'lookup_vehicle') {
      const veh = formatVehicleNumber(q);
      if (!veh) return NextResponse.json({ success: true, match: null });
      const { data } = await sb
        .from('crm_booking_extensions')
        .select('vehicle_number, vehicle_brand, vehicle_model, vehicle_category, seating_capacity, fuel_type')
        .eq('vehicle_number', veh)
        .order('created_at', { ascending: false })
        .limit(1);
      return NextResponse.json({ success: true, match: data?.[0] || null });
    }

    if (type === 'references') {
      const { data, error } = await sb.from('crm_references').select('*').order('updated_at', { ascending: false }).limit(200);
      if (error) return NextResponse.json({ success: true, items: [], migrationPending: true });
      return NextResponse.json({ success: true, items: data || [] });
    }

    // 2. Permanent reusable master dropdown options
    let query = sb.from('crm_master_options').select('*').order('use_count', { ascending: false }).order('last_used_at', { ascending: false }).limit(300);
    if (category) query = query.eq('category', category);
    if (q) query = query.ilike('value', `%${q}%`);
    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ success: true, options: [], migrationPending: true, message: error.message });
    }
    return NextResponse.json({ success: true, options: data || [] });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Error loading master data' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const category = String(body.category || '').trim();
    const value = String(body.value || '').trim();
    const metadata = body.metadata && typeof body.metadata === 'object' ? body.metadata : {};
    if (!category || !value) {
      return NextResponse.json({ success: false, message: 'category and value required' }, { status: 400 });
    }

    const sb = supabaseAdmin();
    const normalized_value = normalizeKey(value);
    const { data: existing } = await sb
      .from('crm_master_options')
      .select('id, use_count, metadata')
      .eq('category', category)
      .eq('normalized_value', normalized_value)
      .maybeSingle();

    if (existing) {
      const mergedMeta = { ...(existing.metadata || {}), ...metadata };
      const { data, error } = await sb
        .from('crm_master_options')
        .update({
          value,
          metadata: mergedMeta,
          use_count: (existing.use_count || 1) + 1,
          last_used_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id)
        .select()
        .single();
      if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
      return NextResponse.json({ success: true, option: data, message: 'Updated Successfully' });
    }

    const { data, error } = await sb
      .from('crm_master_options')
      .insert({
        category,
        value,
        normalized_value,
        metadata,
        created_by: auth.user.id,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    return NextResponse.json({ success: true, option: data, message: 'Saved Successfully' });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Error While Saving' }, { status: 500 });
  }
}

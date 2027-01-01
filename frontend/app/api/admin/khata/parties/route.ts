import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';

const READ_ROLES = ['super_admin', 'admin', 'finance', 'billing_clerk', 'booking_manager'];
const WRITE_ROLES = ['super_admin', 'admin', 'finance', 'billing_clerk'];
const VALID_PARTY_TYPES = new Set([
  'customer', 'owner', 'driver', 'vendor', 'fuel_station',
  'workshop', 'spare_parts_supplier', 'travel_agent', 'employee', 'other',
]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const META_CAT = 'khata_party_meta';

function normalizeMobile(raw: unknown): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) return digits.slice(-10);
  return digits.slice(-10);
}

function isValidEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw);
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = supabaseAdmin();
  const partyType = req.nextUrl.searchParams.get('type') || '';
  const queryStr = (req.nextUrl.searchParams.get('query') || '').trim();

  let q = supabase.from('khata_parties').select('*').order('created_at', { ascending: false }).limit(500);
  if (partyType) q = q.eq('party_type', partyType);
  if (queryStr) q = q.or(`party_name.ilike.%${queryStr}%,mobile.ilike.%${queryStr}%,city.ilike.%${queryStr}%,gstin.ilike.%${queryStr}%`);

  const [pRes, metaRes] = await Promise.all([
    q,
    supabase.from('crm_master_options').select('normalized_value, metadata').eq('category', META_CAT),
  ]);
  if (pRes.error) {
    return NextResponse.json({ success: false, message: pRes.error.message, setupRequired: true }, { status: 200 });
  }
  const metaMap = new Map<string, Record<string, any>>();
  (metaRes.data || []).forEach((m: any) => {
    metaMap.set(String(m.normalized_value), m.metadata || {});
  });
  const parties = (pRes.data || []).map((p: any) => {
    const m = metaMap.get(String(p.id)) || {};
    return {
      ...p,
      firm_name: m.firm_name || '',
      contact_person: m.contact_person || '',
      alt_mobile: m.alt_mobile || '',
      state: m.state || '',
      pan: m.pan || '',
      credit_limit: m.credit_limit ?? 0,
      payment_terms: m.payment_terms || '',
      party_group: m.party_group || '',
      opening_date: m.opening_date || (p.created_at ? String(p.created_at).slice(0, 10) : ''),
      is_active: m.is_active !== false,
      notes: m.notes || '',
      bank_name: m.bank_name || '',
      account_holder: m.account_holder || '',
      account_number: m.account_number || '',
      ifsc: m.ifsc || '',
      upi_id: m.upi_id || '',
    };
  });
  return NextResponse.json({ success: true, parties });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const partyName = String(body.party_name || '').trim();
    const partyType = String(body.party_type || 'customer').trim();
    const mobile = normalizeMobile(body.mobile);
    const email = body.email ? String(body.email).trim() : null;
    const gstin = body.gstin ? String(body.gstin).trim().toUpperCase() : null;
    const linkedCustomerId = body.linked_customer_id ? String(body.linked_customer_id).trim() : null;

    if (!partyName || mobile.length < 10) {
      return NextResponse.json({ success: false, message: 'Party name and valid 10-digit mobile number are required.' }, { status: 400 });
    }
    if (email && !isValidEmail(email)) {
      return NextResponse.json({ success: false, message: 'Please enter a valid email address.' }, { status: 400 });
    }
    if (!VALID_PARTY_TYPES.has(partyType)) {
      return NextResponse.json({ success: false, message: `Invalid party_type "${partyType}"` }, { status: 400 });
    }
    if (linkedCustomerId && !UUID_RE.test(linkedCustomerId)) {
      return NextResponse.json({ success: false, message: 'Invalid linked_customer_id UUID' }, { status: 400 });
    }

    const openingBalance = Number(body.opening_balance || 0);
    if (!Number.isFinite(openingBalance) || openingBalance < 0) {
      return NextResponse.json({ success: false, message: 'Opening balance must be a valid non-negative number.' }, { status: 400 });
    }

    const supabase = supabaseAdmin();
    if (linkedCustomerId) {
      const { data: linkedExisting } = await supabase
        .from('khata_parties')
        .select('id, party_name, mobile, linked_customer_id')
        .eq('linked_customer_id', linkedCustomerId)
        .maybeSingle();

      if (linkedExisting) {
        return NextResponse.json(
          { success: false, message: `Party "${linkedExisting.party_name}" is already linked to this customer`, existing: linkedExisting },
          { status: 409 }
        );
      }
    }

    const { data: existing } = await supabase
      .from('khata_parties')
      .select('id, party_name, mobile')
      .eq('mobile', mobile)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        { success: false, message: `Duplicate party: "${existing.party_name}" already exists with mobile ${existing.mobile}`, existing },
        { status: 409 }
      );
    }

    const { data, error } = await supabase
      .from('khata_parties')
      .insert({
        party_name: partyName,
        party_type: partyType,
        mobile,
        email,
        city: body.city ? String(body.city).trim() : null,
        gstin,
        opening_balance: openingBalance,
        opening_balance_direction: body.opening_balance_direction === 'payable' ? 'payable' : 'receivable',
        linked_customer_id: linkedCustomerId,
        created_by: auth.user?.id || null,
      })
      .select('*')
      .single();

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });

    const meta = {
      firm_name: String(body.firm_name || '').trim(),
      contact_person: String(body.contact_person || '').trim(),
      alt_mobile: body.alt_mobile ? normalizeMobile(body.alt_mobile) : '',
      state: String(body.state || '').trim(),
      pan: String(body.pan || '').trim().toUpperCase(),
      credit_limit: Number(body.credit_limit || 0),
      payment_terms: String(body.payment_terms || '').trim(),
      party_group: String(body.party_group || '').trim(),
      opening_date: String(body.opening_date || new Date().toISOString().slice(0, 10)).trim(),
      is_active: body.is_active !== false,
      notes: String(body.notes || '').trim(),
      bank_name: String(body.bank_name || '').trim(),
      account_holder: String(body.account_holder || '').trim(),
      account_number: String(body.account_number || '').replace(/\D/g, '').slice(0, 18),
      ifsc: String(body.ifsc || '').trim().toUpperCase().slice(0, 11),
      upi_id: String(body.upi_id || '').trim().toLowerCase(),
    };

    await supabase.from('crm_master_options').upsert(
      {
        category: META_CAT,
        value: String(data.id),
        normalized_value: String(data.id),
        metadata: meta,
      },
      { onConflict: 'category,normalized_value' }
    );

    await supabase.from('khata_audit_logs').insert({
      entity_type: 'khata_party',
      entity_id: data.id,
      action: 'PARTY_CREATED',
      actor_id: auth.user?.id || null,
      details: { actor_email: auth.user?.email || 'admin', party_name: partyName, party_type: partyType, mobile, ...meta },
    });

    return NextResponse.json({ success: true, party: { ...data, ...meta } });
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
    const partyName = String(body.party_name || '').trim();
    const partyType = String(body.party_type || 'customer').trim();
    const mobile = normalizeMobile(body.mobile);
    const email = body.email !== undefined ? (String(body.email || '').trim() || null) : undefined;

    if (!id || !UUID_RE.test(id)) {
      return NextResponse.json({ success: false, message: 'Valid party id is required' }, { status: 400 });
    }
    if (!partyName || mobile.length < 10) {
      return NextResponse.json({ success: false, message: 'Party name and valid 10-digit mobile number are required.' }, { status: 400 });
    }
    if (email && !isValidEmail(email)) {
      return NextResponse.json({ success: false, message: 'Please enter a valid email address.' }, { status: 400 });
    }
    if (!VALID_PARTY_TYPES.has(partyType)) {
      return NextResponse.json({ success: false, message: `Invalid party_type "${partyType}"` }, { status: 400 });
    }

    const supabase = supabaseAdmin();
    const [{ data: prev }, { data: prevMetaRow }] = await Promise.all([
      supabase
        .from('khata_parties')
        .select('id, party_name, party_type, mobile, email, city, gstin, opening_balance, opening_balance_direction')
        .eq('id', id)
        .maybeSingle(),
      supabase
        .from('crm_master_options')
        .select('metadata')
        .eq('category', META_CAT)
        .eq('normalized_value', id)
        .maybeSingle(),
    ]);

    if (!prev) {
      return NextResponse.json({ success: false, message: 'Party not found' }, { status: 404 });
    }

    const { data: dup } = await supabase
      .from('khata_parties')
      .select('id, party_name, mobile')
      .eq('mobile', mobile)
      .neq('id', id)
      .maybeSingle();

    if (dup) {
      return NextResponse.json(
        { success: false, message: `Another party "${dup.party_name}" already uses mobile ${dup.mobile}` },
        { status: 409 }
      );
    }

    const openingBalance = Number(body.opening_balance ?? prev.opening_balance ?? 0);
    if (!Number.isFinite(openingBalance) || openingBalance < 0) {
      return NextResponse.json({ success: false, message: 'Opening balance must be a non-negative number' }, { status: 400 });
    }

    const updatePayload = {
      party_name: partyName,
      party_type: partyType,
      mobile,
      email: email !== undefined ? email : prev.email,
      city: body.city !== undefined ? (String(body.city || '').trim() || null) : prev.city,
      gstin: body.gstin !== undefined ? (String(body.gstin || '').trim().toUpperCase() || null) : prev.gstin,
      opening_balance: openingBalance,
      opening_balance_direction: body.opening_balance_direction === 'payable' ? 'payable' : 'receivable',
      updated_by: auth.user?.id || null,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('khata_parties')
      .update(updatePayload)
      .eq('id', id)
      .select('*')
      .single();

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });

    const prevMeta = (prevMetaRow?.metadata || {}) as Record<string, any>;
    const meta = {
      firm_name: body.firm_name !== undefined ? String(body.firm_name || '').trim() : (prevMeta.firm_name || ''),
      contact_person: body.contact_person !== undefined ? String(body.contact_person || '').trim() : (prevMeta.contact_person || ''),
      alt_mobile: body.alt_mobile !== undefined ? (body.alt_mobile ? normalizeMobile(body.alt_mobile) : '') : (prevMeta.alt_mobile || ''),
      state: body.state !== undefined ? String(body.state || '').trim() : (prevMeta.state || ''),
      pan: body.pan !== undefined ? String(body.pan || '').trim().toUpperCase() : (prevMeta.pan || ''),
      credit_limit: body.credit_limit !== undefined ? Number(body.credit_limit || 0) : Number(prevMeta.credit_limit || 0),
      payment_terms: body.payment_terms !== undefined ? String(body.payment_terms || '').trim() : (prevMeta.payment_terms || ''),
      party_group: body.party_group !== undefined ? String(body.party_group || '').trim() : (prevMeta.party_group || ''),
      opening_date: body.opening_date !== undefined ? String(body.opening_date || '').trim() : (prevMeta.opening_date || ''),
      is_active: body.is_active !== undefined ? body.is_active !== false : prevMeta.is_active !== false,
      notes: body.notes !== undefined ? String(body.notes || '').trim() : (prevMeta.notes || ''),
      bank_name: body.bank_name !== undefined ? String(body.bank_name || '').trim() : (prevMeta.bank_name || ''),
      account_holder: body.account_holder !== undefined ? String(body.account_holder || '').trim() : (prevMeta.account_holder || ''),
      account_number: body.account_number !== undefined ? String(body.account_number || '').replace(/\D/g, '').slice(0, 18) : (prevMeta.account_number || ''),
      ifsc: body.ifsc !== undefined ? String(body.ifsc || '').trim().toUpperCase().slice(0, 11) : (prevMeta.ifsc || ''),
      upi_id: body.upi_id !== undefined ? String(body.upi_id || '').trim().toLowerCase() : (prevMeta.upi_id || ''),
    };

    await supabase.from('crm_master_options').upsert(
      {
        category: META_CAT,
        value: String(data.id),
        normalized_value: String(data.id),
        metadata: meta,
      },
      { onConflict: 'category,normalized_value' }
    );

    await supabase.from('khata_audit_logs').insert({
      entity_type: 'khata_party',
      entity_id: data.id,
      action: 'PARTY_UPDATED',
      actor_id: auth.user?.id || null,
      details: { actor_email: auth.user?.email || 'admin', previous: prev, updated: updatePayload, meta },
    });

    return NextResponse.json({ success: true, party: { ...data, ...meta } });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
  }
}

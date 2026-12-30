import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';

const READ_ROLES = ['super_admin', 'admin', 'finance', 'billing_clerk'];
const WRITE_ROLES = ['super_admin', 'admin', 'finance'];
const VALID_ACCOUNT_TYPES = new Set(['office_cash', 'petty_cash', 'bank', 'upi', 'other']);
const META_CAT = 'khata_account_meta';

function maskAccountNumber(raw: unknown): string {
  const digits = String(raw || '').replace(/[^a-zA-Z0-9]/g, '');
  if (!digits) return '';
  if (digits.length <= 4) return `•••• ${digits}`;
  return `•••• •••• ${digits.slice(-4)}`;
}

function isValidIfsc(raw: string): boolean {
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(raw.toUpperCase());
}

function isValidUpi(raw: string): boolean {
  return /^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/.test(raw);
}

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = supabaseAdmin();
  const [accRes, metaRes] = await Promise.all([
    supabase.from('khata_accounts').select('*').order('created_at', { ascending: false }),
    supabase.from('crm_master_options').select('normalized_value, metadata').eq('category', META_CAT),
  ]);

  if (accRes.error) {
    return NextResponse.json({ success: false, message: accRes.error.message, setupRequired: true }, { status: 200 });
  }

  const metaByAccountId = new Map<string, Record<string, any>>();
  (metaRes.data || []).forEach((r: any) => {
    metaByAccountId.set(String(r.normalized_value), r.metadata || {});
  });

  const accounts = (accRes.data || []).map((a: any) => {
    const m = metaByAccountId.get(String(a.id)) || {};
    return {
      ...a,
      bank_name: m.bank_name || '',
      account_holder: m.account_holder || '',
      account_number_masked: m.account_number_masked || '',
      ifsc: m.ifsc || '',
      upi_id: m.upi_id || '',
      opening_date: m.opening_date || (a.created_at ? String(a.created_at).slice(0, 10) : ''),
      opening_balance_type: m.opening_balance_type || 'debit',
      remarks: m.remarks || '',
    };
  });

  return NextResponse.json({ success: true, accounts });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const accountName = String(body.account_name || '').trim();
    const accountType = String(body.account_type || 'office_cash').trim();
    const openingBalanceRaw = Number(body.opening_balance || 0);
    const openingBalanceType = body.opening_balance_type === 'credit' ? 'credit' : 'debit';
    const isActive = body.is_active !== false;
    const bankName = String(body.bank_name || '').trim();
    const accountHolder = String(body.account_holder || '').trim();
    const accountNumberMasked = maskAccountNumber(body.account_number);
    const ifsc = String(body.ifsc || '').trim().toUpperCase();
    const upiId = String(body.upi_id || '').trim().toLowerCase();
    const openingDate = String(body.opening_date || new Date().toISOString().slice(0, 10)).trim();
    const remarks = String(body.remarks || '').trim();

    if (!accountName) {
      return NextResponse.json({ success: false, message: 'Account Name is required.' }, { status: 400 });
    }
    if (!VALID_ACCOUNT_TYPES.has(accountType)) {
      return NextResponse.json({ success: false, message: `Invalid account_type "${accountType}"` }, { status: 400 });
    }
    if (!Number.isFinite(openingBalanceRaw) || openingBalanceRaw < 0) {
      return NextResponse.json({ success: false, message: 'Opening balance must be a valid non-negative number.' }, { status: 400 });
    }
    if (accountType === 'bank') {
      if (!bankName) {
        return NextResponse.json({ success: false, message: 'Bank Name is required for Bank accounts.' }, { status: 400 });
      }
      if (ifsc && !isValidIfsc(ifsc)) {
        return NextResponse.json({ success: false, message: 'Invalid IFSC format (e.g. HDFC0001234).' }, { status: 400 });
      }
    }
    if (accountType === 'upi' && upiId && !isValidUpi(upiId)) {
      return NextResponse.json({ success: false, message: 'Invalid UPI ID format (e.g. business@okhdfcbank).' }, { status: 400 });
    }

    const signedOpening = openingBalanceType === 'credit' ? -Math.abs(openingBalanceRaw) : Math.abs(openingBalanceRaw);
    const supabase = supabaseAdmin();

    // Duplicate account check by name or UPI ID
    const { data: existing } = await supabase
      .from('khata_accounts')
      .select('id, account_name')
      .ilike('account_name', accountName)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        { success: false, message: `Duplicate account: "${existing.account_name}" already exists.`, existing },
        { status: 409 }
      );
    }

    if (upiId) {
      const { data: dupMetas } = await supabase
        .from('crm_master_options')
        .select('id, metadata')
        .eq('category', META_CAT);
      const dupUpi = (dupMetas || []).find((m: any) => String(m.metadata?.upi_id || '').toLowerCase() === upiId);
      if (dupUpi) {
        return NextResponse.json(
          { success: false, message: `Duplicate UPI ID: "${upiId}" is already linked to another account.` },
          { status: 409 }
        );
      }
    }

    const { data, error } = await supabase
      .from('khata_accounts')
      .insert({
        account_name: accountName,
        account_type: accountType,
        opening_balance: Math.round(signedOpening * 100) / 100,
        is_active: isActive,
      })
      .select('*')
      .single();

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });

    const meta = {
      account_id: data.id,
      bank_name: bankName,
      account_holder: accountHolder,
      account_number_masked: accountNumberMasked,
      ifsc,
      upi_id: upiId,
      opening_date: openingDate,
      opening_balance_type: openingBalanceType,
      remarks,
      updated_by: auth.user.email || '',
    };

    await supabase.from('crm_master_options').upsert(
      {
        category: META_CAT,
        value: accountName,
        normalized_value: String(data.id),
        metadata: meta,
        created_by: auth.user.id,
      },
      { onConflict: 'category,normalized_value' }
    );

    await supabase.from('audit_logs').insert({
      user_id: auth.user.id,
      action: 'KHATA_ACCOUNT_CREATED',
      entity_name: 'khata_accounts',
      entity_id: data.id,
      new_values: { account_name: accountName, account_type: accountType, opening_balance: data.opening_balance, is_active: isActive },
    });

    return NextResponse.json({ success: true, account: { ...data, ...meta } }, { status: 201 });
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
    if (!id) return NextResponse.json({ success: false, message: 'Account id is required.' }, { status: 400 });

    const supabase = supabaseAdmin();
    const { data: existing, error: exErr } = await supabase
      .from('khata_accounts')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (exErr || !existing) {
      return NextResponse.json({ success: false, message: 'Account not found.' }, { status: 404 });
    }

    // Editing account details NEVER silently mutates opening_balance or historical transactions
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.account_name !== undefined && String(body.account_name).trim()) {
      patch.account_name = String(body.account_name).trim();
    }
    if (body.is_active !== undefined) patch.is_active = Boolean(body.is_active);

    const { data: updated, error: updErr } = await supabase
      .from('khata_accounts')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single();
    if (updErr) return NextResponse.json({ success: false, message: updErr.message }, { status: 500 });

    const { data: prevMetaRow } = await supabase
      .from('crm_master_options')
      .select('metadata')
      .eq('category', META_CAT)
      .eq('normalized_value', id)
      .maybeSingle();
    const prevMeta = (prevMetaRow?.metadata || {}) as Record<string, any>;

    const nextMeta = {
      ...prevMeta,
      bank_name: body.bank_name !== undefined ? String(body.bank_name).trim() : (prevMeta.bank_name || ''),
      account_holder: body.account_holder !== undefined ? String(body.account_holder).trim() : (prevMeta.account_holder || ''),
      account_number_masked: body.account_number ? maskAccountNumber(body.account_number) : (prevMeta.account_number_masked || ''),
      ifsc: body.ifsc !== undefined ? String(body.ifsc).trim().toUpperCase() : (prevMeta.ifsc || ''),
      upi_id: body.upi_id !== undefined ? String(body.upi_id).trim().toLowerCase() : (prevMeta.upi_id || ''),
      remarks: body.remarks !== undefined ? String(body.remarks).trim() : (prevMeta.remarks || ''),
      updated_by: auth.user.email || '',
    };

    await supabase.from('crm_master_options').upsert(
      {
        category: META_CAT,
        value: updated.account_name,
        normalized_value: id,
        metadata: nextMeta,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'category,normalized_value' }
    );

    await supabase.from('audit_logs').insert({
      user_id: auth.user.id,
      action: 'KHATA_ACCOUNT_UPDATED',
      entity_name: 'khata_accounts',
      entity_id: id,
      old_values: { account_name: existing.account_name, is_active: existing.is_active },
      new_values: { account_name: updated.account_name, is_active: updated.is_active },
    });

    return NextResponse.json({ success: true, account: { ...updated, ...nextMeta } });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
  }
}

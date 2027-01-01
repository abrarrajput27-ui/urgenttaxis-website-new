import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';

const READ_ROLES = ['super_admin', 'admin', 'finance', 'billing_clerk', 'booking_manager'];
const WRITE_ROLES = ['super_admin', 'admin', 'finance', 'billing_clerk'];
const VALID_ENTRY_TYPES = new Set([
  'udhar', 'jama', 'payment_received', 'payment_made', 'advance', 'refund',
  'adjustment', 'credit_note', 'debit_note', 'purchase_credit', 'sale_credit', 'reversal',
]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const META_CAT = 'khata_ledger_meta';

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = supabaseAdmin();
  const partyId = req.nextUrl.searchParams.get('party_id') || '';

  let q = supabase
    .from('khata_ledger_entries')
    .select('*, khata_parties(id, party_name, party_type, mobile)')
    .order('entry_date', { ascending: false })
    .limit(500);
  if (partyId) q = q.eq('party_id', partyId);

  const [eRes, metaRes] = await Promise.all([
    q,
    supabase.from('crm_master_options').select('normalized_value, metadata').eq('category', META_CAT),
  ]);
  if (eRes.error) {
    return NextResponse.json({ success: false, message: eRes.error.message, setupRequired: true }, { status: 200 });
  }
  const metaMap = new Map<string, Record<string, any>>();
  (metaRes.data || []).forEach((m: any) => {
    metaMap.set(String(m.normalized_value), m.metadata || {});
  });
  const entries = (eRes.data || []).map((e: any) => {
    const m = metaMap.get(String(e.id)) || {};
    return {
      ...e,
      link_type: m.link_type || 'none',
      link_reference: m.link_reference || '',
      payment_status: m.payment_status || 'pending',
      reminder_date: m.reminder_date || '',
      attachment_name: m.attachment_name || '',
      attachment_url: m.attachment_url || '',
    };
  });
  return NextResponse.json({ success: true, entries });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const partyId = String(body.party_id || '').trim();
    const entryType = String(body.entry_type || 'udhar').trim();
    const direction = body.direction === 'credit' ? 'credit' : 'debit';
    const amount = Number(body.amount || 0);
    const accountId = body.account_id ? String(body.account_id).trim() : null;
    const linkedBookingId = body.linked_booking_id ? String(body.linked_booking_id).trim() : null;
    const linkedInvoiceId = body.linked_invoice_id ? String(body.linked_invoice_id).trim() : null;

    if (!partyId || !UUID_RE.test(partyId) || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ success: false, message: 'Valid party_id and positive amount are required' }, { status: 400 });
    }
    if (!VALID_ENTRY_TYPES.has(entryType)) {
      return NextResponse.json({ success: false, message: `Invalid entry_type "${entryType}"` }, { status: 400 });
    }
    if (accountId && !UUID_RE.test(accountId)) {
      return NextResponse.json({ success: false, message: 'Invalid account_id UUID' }, { status: 400 });
    }
    if (linkedBookingId && !UUID_RE.test(linkedBookingId)) {
      return NextResponse.json({ success: false, message: 'Invalid linked_booking_id UUID' }, { status: 400 });
    }
    if (linkedInvoiceId && !UUID_RE.test(linkedInvoiceId)) {
      return NextResponse.json({ success: false, message: 'Invalid linked_invoice_id UUID' }, { status: 400 });
    }

    const supabase = supabaseAdmin();
    const refNo = body.reference_number ? String(body.reference_number).trim() : null;
    if (refNo) {
      const { data: dup } = await supabase
        .from('khata_ledger_entries')
        .select('id')
        .eq('reference_number', refNo)
        .maybeSingle();
      if (dup) {
        return NextResponse.json({ success: false, message: `Duplicate reference ${refNo}` }, { status: 409 });
      }
    }

    const { data, error } = await supabase
      .from('khata_ledger_entries')
      .insert({
        party_id: partyId,
        entry_date: body.entry_date || new Date().toISOString(),
        entry_type: entryType,
        direction,
        amount,
        payment_mode: body.payment_mode ? String(body.payment_mode) : null,
        account_id: accountId,
        reference_number: refNo,
        due_date: body.due_date || null,
        description: body.description ? String(body.description) : null,
        notes: body.notes ? String(body.notes) : null,
        linked_booking_id: linkedBookingId,
        linked_invoice_id: linkedInvoiceId,
        created_by: auth.user?.id || null,
      })
      .select('*')
      .single();

    if (error) {
      const isUniqueViolation = error.code === '23505';
      return NextResponse.json(
        { success: false, message: isUniqueViolation ? `Duplicate reference ${refNo || ''}`.trim() : error.message },
        { status: isUniqueViolation ? 409 : 500 }
      );
    }

    const { error: auditErr } = await supabase
      .from('khata_audit_logs')
      .insert({
        entity_type: 'khata_ledger_entry',
        entity_id: data.id,
        action: 'LEDGER_ENTRY_CREATED',
        actor_id: auth.user?.id || null,
        details: {
          party_id: partyId,
          entry_type: entryType,
          direction,
          amount,
          payment_mode: data.payment_mode,
          account_id: accountId,
          reference_number: refNo,
          linked_booking_id: linkedBookingId,
          linked_invoice_id: linkedInvoiceId,
        },
      });

    if (auditErr) {
      await supabase.from('khata_ledger_entries').delete().eq('id', data.id);
      return NextResponse.json(
        { success: false, message: `Audit log failed; ledger entry rolled back: ${auditErr.message}` },
        { status: 500 }
      );
    }

    const meta = {
      link_type: String(body.link_type || 'none').trim(),
      link_reference: String(body.link_reference || '').trim(),
      payment_status: String(body.payment_status || 'pending').trim(),
      reminder_date: String(body.reminder_date || '').trim(),
      attachment_name: String(body.attachment_name || '').trim(),
      attachment_url: String(body.attachment_url || '').trim(),
    };
    if (meta.link_type !== 'none' || meta.link_reference || meta.payment_status !== 'pending' || meta.reminder_date || meta.attachment_name || meta.attachment_url) {
      await supabase.from('crm_master_options').upsert(
        {
          category: META_CAT,
          value: String(data.id),
          normalized_value: String(data.id),
          metadata: meta,
        },
        { onConflict: 'category,normalized_value' }
      );
    }

    return NextResponse.json({ success: true, entry: { ...data, ...meta } });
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
    if (!id || !UUID_RE.test(id)) {
      return NextResponse.json({ success: false, message: 'Valid ledger entry id is required' }, { status: 400 });
    }

    const supabase = supabaseAdmin();
    const { data: prev } = await supabase
      .from('khata_ledger_entries')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (!prev) {
      return NextResponse.json({ success: false, message: 'Ledger entry not found' }, { status: 404 });
    }

    const partyId = String(body.party_id || prev.party_id || '').trim();
    const entryType = String(body.entry_type || prev.entry_type || 'udhar').trim();
    const direction = body.direction ? (body.direction === 'credit' ? 'credit' : 'debit') : prev.direction;
    const amount = Number(body.amount ?? prev.amount ?? 0);
    const accountId = body.account_id !== undefined ? (body.account_id ? String(body.account_id).trim() : null) : prev.account_id;
    const refNo = body.reference_number !== undefined ? (body.reference_number ? String(body.reference_number).trim() : null) : prev.reference_number;

    if (!UUID_RE.test(partyId) || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ success: false, message: 'Valid party_id and positive amount are required' }, { status: 400 });
    }
    if (!VALID_ENTRY_TYPES.has(entryType)) {
      return NextResponse.json({ success: false, message: `Invalid entry_type "${entryType}"` }, { status: 400 });
    }
    if (accountId && !UUID_RE.test(accountId)) {
      return NextResponse.json({ success: false, message: 'Invalid account_id UUID' }, { status: 400 });
    }

    if (refNo) {
      const { data: dup } = await supabase
        .from('khata_ledger_entries')
        .select('id')
        .eq('reference_number', refNo)
        .neq('id', id)
        .maybeSingle();
      if (dup) {
        return NextResponse.json({ success: false, message: `Duplicate reference ${refNo}` }, { status: 409 });
      }
    }

    const updatedFields = {
      party_id: partyId,
      entry_date: body.entry_date || prev.entry_date,
      entry_type: entryType,
      direction,
      amount,
      payment_mode: body.payment_mode !== undefined ? (body.payment_mode ? String(body.payment_mode) : null) : prev.payment_mode,
      account_id: accountId,
      reference_number: refNo,
      due_date: body.due_date !== undefined ? (body.due_date || null) : prev.due_date,
      description: body.description !== undefined ? (body.description ? String(body.description) : null) : prev.description,
      notes: body.notes !== undefined ? (body.notes ? String(body.notes) : null) : prev.notes,
    };

    const { data, error } = await supabase
      .from('khata_ledger_entries')
      .update(updatedFields)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      const isUniqueViolation = error.code === '23505';
      return NextResponse.json(
        { success: false, message: isUniqueViolation ? `Duplicate reference ${refNo || ''}`.trim() : error.message },
        { status: isUniqueViolation ? 409 : 500 }
      );
    }

    const { error: auditErr } = await supabase.from('khata_audit_logs').insert({
      entity_type: 'khata_ledger_entry',
      entity_id: data.id,
      action: 'LEDGER_ENTRY_UPDATED',
      actor_id: auth.user?.id || null,
      details: {
        actor_email: auth.user?.email || 'admin',
        actor_roles: auth.roles,
        reason: body.change_reason ? String(body.change_reason).trim() : 'Updated via Party Ledger',
        party_id: partyId,
        amount,
        direction,
        payment_mode: data.payment_mode,
        reference_number: refNo,
        previous: {
          amount: prev.amount,
          direction: prev.direction,
          entry_type: prev.entry_type,
          entry_date: prev.entry_date,
          payment_mode: prev.payment_mode,
          account_id: prev.account_id,
          reference_number: prev.reference_number,
          description: prev.description,
        },
        updated: updatedFields,
      },
    });

    if (auditErr) {
      return NextResponse.json(
        { success: true, entry: data, warning: `Entry updated but audit log failed: ${auditErr.message}` }
      );
    }

    if (body.link_type !== undefined || body.link_reference !== undefined || body.payment_status !== undefined || body.reminder_date !== undefined || body.attachment_name !== undefined || body.attachment_url !== undefined) {
      const { data: existingMeta } = await supabase
        .from('crm_master_options')
        .select('metadata')
        .eq('category', META_CAT)
        .eq('normalized_value', String(data.id))
        .maybeSingle();
      const prevMeta = (existingMeta?.metadata || {}) as Record<string, any>;
      await supabase.from('crm_master_options').upsert(
        {
          category: META_CAT,
          value: String(data.id),
          normalized_value: String(data.id),
          metadata: {
            link_type: body.link_type !== undefined ? String(body.link_type || 'none').trim() : (prevMeta.link_type || 'none'),
            link_reference: body.link_reference !== undefined ? String(body.link_reference || '').trim() : (prevMeta.link_reference || ''),
            payment_status: body.payment_status !== undefined ? String(body.payment_status || 'pending').trim() : (prevMeta.payment_status || 'pending'),
            reminder_date: body.reminder_date !== undefined ? String(body.reminder_date || '').trim() : (prevMeta.reminder_date || ''),
            attachment_name: body.attachment_name !== undefined ? String(body.attachment_name || '').trim() : (prevMeta.attachment_name || ''),
            attachment_url: body.attachment_url !== undefined ? String(body.attachment_url || '').trim() : (prevMeta.attachment_url || ''),
          },
        },
        { onConflict: 'category,normalized_value' }
      );
    }

    return NextResponse.json({ success: true, entry: data });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
  }
}

/**
 * Admin-only soft-delete (reversal).
 * Never hard-deletes financial records from DB — marks is_reversed=true and stores
 * the complete original entry + admin identity + mandatory reason in khata_audit_logs.
 */
export async function DELETE(req: NextRequest) {
  const auth = await requireAdminRoles(['super_admin', 'admin']);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json().catch(() => ({}));
    const id = String(body.id || req.nextUrl.searchParams.get('id') || '').trim();
    const reason = String(body.reason || '').trim();
    if (!id || !UUID_RE.test(id)) {
      return NextResponse.json({ success: false, message: 'Valid ledger entry id is required' }, { status: 400 });
    }
    if (!reason || reason.length < 3) {
      return NextResponse.json({ success: false, message: 'Deletion reason is required (min 3 characters)' }, { status: 400 });
    }

    const supabase = supabaseAdmin();
    const { data: prev } = await supabase
      .from('khata_ledger_entries')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (!prev) {
      return NextResponse.json({ success: false, message: 'Ledger entry not found' }, { status: 404 });
    }
    if (prev.is_reversed) {
      return NextResponse.json({ success: false, message: 'Entry is already deleted / reversed' }, { status: 409 });
    }

    const actorEmail = auth.user?.email || 'admin';
    const stamp = new Date().toISOString();
    const auditNote = `[DELETED by ${actorEmail} on ${stamp.slice(0, 10)}: ${reason}]`;
    const mergedNotes = prev.notes ? `${prev.notes}\n${auditNote}` : auditNote;

    const { data, error } = await supabase
      .from('khata_ledger_entries')
      .update({
        is_reversed: true,
        notes: mergedNotes,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    }

    await supabase.from('khata_audit_logs').insert({
      entity_type: 'khata_ledger_entry',
      entity_id: id,
      action: 'LEDGER_ENTRY_DELETED',
      actor_id: auth.user?.id || null,
      details: {
        actor_email: actorEmail,
        actor_roles: auth.roles,
        reason,
        deleted_at: stamp,
        party_id: prev.party_id,
        previous: {
          entry_date: prev.entry_date,
          entry_type: prev.entry_type,
          direction: prev.direction,
          amount: prev.amount,
          payment_mode: prev.payment_mode,
          account_id: prev.account_id,
          reference_number: prev.reference_number,
          description: prev.description,
          notes: prev.notes,
        },
      },
    });

    return NextResponse.json({ success: true, entry: data, message: 'Entry moved to Audit History' });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
  }
}

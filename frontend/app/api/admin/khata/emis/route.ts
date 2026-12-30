import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';

const READ_ROLES = ['super_admin', 'admin', 'finance', 'billing_clerk'];
const WRITE_ROLES = ['super_admin', 'admin', 'finance'];
const CAT = 'khata_emi_record';

function addMonths(dateStr: string, months: number): string {
  const m = String(dateStr || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const base = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date();
  const targetDay = base.getDate();
  const targetMonth = base.getMonth() + months;
  const d = new Date(base.getFullYear(), targetMonth, 1);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(targetDay, lastDay));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = supabaseAdmin();
  const { data, error } = await supabase
    .from('crm_master_options')
    .select('id, normalized_value, metadata, created_at')
    .eq('category', CAT)
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }

  const emis = (data || []).map((r: any) => ({
    id: r.normalized_value,
    ...(r.metadata || {}),
    created_at: r.created_at,
  }));

  return NextResponse.json({ success: true, emis });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const emiName = String(body.emi_name || '').trim();
    const bankName = String(body.bank_name || '').trim();
    const emiAmount = Number(body.emi_amount || body.amount || 0);

    if (!emiName || !bankName || !Number.isFinite(emiAmount) || emiAmount <= 0) {
      return NextResponse.json(
        { success: false, message: 'Loan/EMI name, Bank/Lender and positive EMI amount are required.' },
        { status: 400 }
      );
    }

    const totalTenure = Math.max(0, Number(body.total_tenure || 0));
    const paidInstallments = Math.max(0, Number(body.paid_installments || 0));
    const remainingInstallments = totalTenure > 0 ? Math.max(0, totalTenure - paidInstallments) : 0;
    const id = `emi_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const record = {
      id,
      emi_type: String(body.emi_type || 'Vehicle Loan').trim(),
      emi_name: emiName,
      bank_name: bankName,
      loan_reference: String(body.loan_reference || '').trim(),
      principal_amount: Number(body.principal_amount || 0),
      emi_amount: emiAmount,
      interest_rate: Number(body.interest_rate || 0),
      frequency: String(body.frequency || 'Monthly').trim(),
      start_date: String(body.start_date || new Date().toISOString().slice(0, 10)).trim(),
      next_due_date: String(body.next_due_date || body.due_date || new Date().toISOString().slice(0, 10)).trim(),
      loan_end_date: String(body.loan_end_date || '').trim(),
      total_tenure: totalTenure,
      paid_installments: paidInstallments,
      remaining_installments: remainingInstallments,
      outstanding_amount: Number(body.outstanding_amount || (remainingInstallments > 0 ? remainingInstallments * emiAmount : 0)),
      reminder_days: Math.max(0, Number(body.reminder_days || 5)),
      account_id: body.account_id ? String(body.account_id).trim() : '',
      status: String(body.status || 'Active').trim(),
      notes: String(body.notes || '').trim(),
      installments: [] as any[],
      created_by: auth.user?.email || 'admin',
      created_at: new Date().toISOString(),
    };

    const supabase = supabaseAdmin();
    const { data: insertedEmi, error } = await supabase
      .from('crm_master_options')
      .insert({
        category: CAT,
        value: emiName,
        normalized_value: id,
        metadata: record,
      })
      .select('id')
      .single();

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });

    if (insertedEmi?.id) {
      await supabase.from('khata_audit_logs').insert({
        entity_type: 'khata_emi',
        entity_id: insertedEmi.id,
        action: 'EMI_CREATED',
        actor_id: auth.user?.id || null,
        details: { actor_email: auth.user?.email || 'admin', slug_id: id, emi_name: emiName, bank_name: bankName, emi_amount: emiAmount, next_due_date: record.next_due_date },
      });
    }

    return NextResponse.json({ success: true, emi: record });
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
    if (!id) return NextResponse.json({ success: false, message: 'EMI id is required.' }, { status: 400 });

    const supabase = supabaseAdmin();
    const { data: existing, error: fetchErr } = await supabase
      .from('crm_master_options')
      .select('id, metadata')
      .eq('category', CAT)
      .eq('normalized_value', id)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ success: false, message: 'EMI record not found.' }, { status: 404 });
    }

    const prev = (existing.metadata || {}) as Record<string, any>;

    if (body.action === 'mark_paid') {
      const paidDate = String(body.paid_date || new Date().toISOString().slice(0, 10)).trim();
      const amount = Number(body.amount || prev.emi_amount || 0);
      const dueDate = String(prev.next_due_date || paidDate);
      const installmentRef = `EMI-${id.slice(-6).toUpperCase()}-${dueDate.replace(/-/g, '')}`;

      // Guard: prevent double posting same installment due date
      const prevInst = Array.isArray(prev.installments) ? prev.installments : [];
      if (prevInst.some((i: any) => i.reference_number === installmentRef)) {
        return NextResponse.json({ success: false, message: `Installment for ${dueDate} is already marked paid.` }, { status: 409 });
      }

      const { data: exp, error: expErr } = await supabase
        .from('khata_expenses')
        .insert({
          expense_date: paidDate,
          category: 'Monthly EMI (Bank / Loan)',
          description: `${prev.emi_name} — ${prev.bank_name} (${dueDate})`,
          amount,
          gst_amount: 0,
          payment_mode: String(body.payment_mode || 'bank_transfer'),
          account_id: body.account_id || prev.account_id || null,
          reference_number: installmentRef,
          notes: `Auto-posted from EMI schedule (${prev.emi_type || 'EMI'})`,
          created_by: auth.user?.id || null,
        })
        .select('*')
        .single();

      if (expErr) return NextResponse.json({ success: false, message: expErr.message }, { status: 500 });

      const stepMonths = prev.frequency === 'Quarterly' ? 3 : prev.frequency === 'Yearly' ? 12 : 1;
      const paidInstallments = Number(prev.paid_installments || 0) + 1;
      const totalTenure = Number(prev.total_tenure || 0);
      const remaining = totalTenure > 0 ? Math.max(0, totalTenure - paidInstallments) : Math.max(0, Number(prev.remaining_installments || 0) - 1);
      const nextDueDate = remaining === 0 && totalTenure > 0 ? prev.next_due_date : addMonths(dueDate, stepMonths);
      const newStatus = totalTenure > 0 && remaining === 0 ? 'Closed' : 'Active';

      const updated = {
        ...prev,
        paid_installments: paidInstallments,
        remaining_installments: remaining,
        outstanding_amount: Math.max(0, Number(prev.outstanding_amount || 0) - amount),
        next_due_date: nextDueDate,
        status: newStatus,
        installments: [
          ...prevInst,
          { due_date: dueDate, paid_date: paidDate, amount, reference_number: installmentRef, expense_id: exp.id, paid_by: auth.user?.email || 'admin' },
        ],
      };

      await supabase
        .from('crm_master_options')
        .update({ metadata: updated })
        .eq('id', existing.id);

      await supabase.from('khata_audit_logs').insert({
        entity_type: 'khata_emi',
        entity_id: existing.id,
        action: 'EMI_INSTALLMENT_PAID',
        actor_id: auth.user?.id || null,
        details: { actor_email: auth.user?.email || 'admin', slug_id: id, due_date: dueDate, paid_date: paidDate, amount, reference_number: installmentRef, expense_id: exp.id },
      });

      return NextResponse.json({ success: true, emi: updated, expense: exp });
    }

    const updated = {
      ...prev,
      status: body.status ? String(body.status) : prev.status,
      next_due_date: body.next_due_date ? String(body.next_due_date) : prev.next_due_date,
      reminder_days: body.reminder_days !== undefined ? Number(body.reminder_days) : prev.reminder_days,
      notes: body.notes !== undefined ? String(body.notes) : prev.notes,
    };

    await supabase.from('crm_master_options').update({ metadata: updated }).eq('id', existing.id);
    return NextResponse.json({ success: true, emi: updated });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
  }
}

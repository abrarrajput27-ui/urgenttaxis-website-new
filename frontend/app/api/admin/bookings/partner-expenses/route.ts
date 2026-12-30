import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'finance', 'operations'];
const WRITE_ROLES = ['super_admin', 'admin', 'booking_manager', 'finance'];
const CAT = 'partner_daily_expense';

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = supabaseAdmin();
  const { data, error } = await supabase
    .from('crm_master_options')
    .select('normalized_value, metadata, created_at')
    .eq('category', CAT)
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }

  const expenses = (data || []).map((r: any) => ({
    id: r.normalized_value,
    ...(r.metadata || {}),
    created_at: r.created_at,
  }));

  return NextResponse.json({ success: true, expenses });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const amount = Math.max(0, Number(body.amount || 0));
    const description = String(body.description || '').trim();
    if (amount <= 0 || !description) {
      return NextResponse.json({ success: false, message: 'Amount and description are required.' }, { status: 400 });
    }
    const id = `pexp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const record = {
      id,
      expense_date: String(body.expense_date || todayIst).trim().slice(0, 10),
      paid_by: String(body.paid_by || 'Admin (Urgent Taxis)').trim(),
      category: String(body.category || 'General').trim(),
      amount,
      description,
      created_by: auth.user.email || 'admin',
      created_at: new Date().toISOString(),
    };

    const supabase = supabaseAdmin();
    const { error } = await supabase.from('crm_master_options').insert({
      category: CAT,
      value: `${record.expense_date} ${record.paid_by} ₹${amount} - ${description}`,
      normalized_value: id,
      metadata: record,
    });
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });

    return NextResponse.json({ success: true, expense: record });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const id = String(req.nextUrl.searchParams.get('id') || '').trim();
  if (!id) return NextResponse.json({ success: false, message: 'Expense id required.' }, { status: 400 });

  const supabase = supabaseAdmin();
  const { error } = await supabase
    .from('crm_master_options')
    .delete()
    .eq('category', CAT)
    .eq('normalized_value', id);
  if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}

import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { DEFAULT_ADMIN_TEAM_ACCOUNTS, type AdminTeamAccount } from '@/lib/crm/admin-team';

export const dynamic = 'force-dynamic';

const CAT = 'admin_team_accounts';
const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'finance', 'operations'];
const WRITE_ROLES = ['super_admin', 'admin', 'finance'];

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const supabase = supabaseAdmin();
    const { data, error } = await supabase
      .from('crm_master_options')
      .select('id, normalized_value, metadata')
      .eq('category', CAT);

    if (error) {
      return NextResponse.json({ success: false, message: error.message, accounts: DEFAULT_ADMIN_TEAM_ACCOUNTS }, { status: 500 });
    }

    const byId = new Map<string, AdminTeamAccount>();
    for (const def of DEFAULT_ADMIN_TEAM_ACCOUNTS) byId.set(def.id, { ...def });

    for (const row of data || []) {
      const m = (row.metadata || {}) as Partial<AdminTeamAccount>;
      const id = String(m.id || row.normalized_value || '').trim();
      if (!id) continue;
      const existing = byId.get(id);
      if (existing) {
        byId.set(id, { ...existing, ...m, id });
      } else if (m.name) {
        byId.set(id, {
          id,
          name: String(m.name),
          role: m.role === 'partner' ? 'partner' : 'admin_team',
          phone: String(m.phone || ''),
          bankName: String(m.bankName || ''),
          accountNumber: String(m.accountNumber || ''),
          ifsc: String(m.ifsc || ''),
          upiId: String(m.upiId || ''),
          accountDetail: String(m.accountDetail || ''),
        });
      }
    }

    return NextResponse.json({ success: true, accounts: Array.from(byId.values()) });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : 'Server error', accounts: DEFAULT_ADMIN_TEAM_ACCOUNTS },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const list: AdminTeamAccount[] = Array.isArray(body?.accounts)
      ? body.accounts
      : body?.name
        ? [body]
        : [];
    if (list.length === 0) {
      return NextResponse.json({ success: false, message: 'No account details provided.' }, { status: 400 });
    }

    const supabase = supabaseAdmin();
    for (const raw of list) {
      const name = String(raw.name || '').trim();
      if (!name) continue;
      const id = String(raw.id || name.toLowerCase().replace(/[^a-z0-9]+/g, '-')).trim();
      const builtDetail =
        String(raw.accountDetail || '').trim() ||
        [
          String(raw.bankName || '').trim(),
          raw.accountNumber ? `A/C ${String(raw.accountNumber).trim()}` : '',
          raw.ifsc ? `IFSC ${String(raw.ifsc).trim().toUpperCase()}` : '',
          raw.upiId ? `UPI ${String(raw.upiId).trim()}` : '',
        ]
          .filter(Boolean)
          .join(' · ');

      const payload: AdminTeamAccount = {
        id,
        name,
        role: /agam|partner/i.test(name) || raw.role === 'partner' ? 'partner' : 'admin_team',
        phone: String(raw.phone || '').trim(),
        bankName: String(raw.bankName || '').trim(),
        accountNumber: String(raw.accountNumber || '').trim(),
        ifsc: String(raw.ifsc || '').trim().toUpperCase(),
        upiId: String(raw.upiId || '').trim(),
        accountDetail: builtDetail,
      };

      const { data: ex } = await supabase
        .from('crm_master_options')
        .select('id')
        .eq('category', CAT)
        .eq('normalized_value', id)
        .limit(1)
        .maybeSingle();

      if (ex?.id) {
        const { error: uErr } = await supabase
          .from('crm_master_options')
          .update({ value: name, metadata: payload })
          .eq('id', ex.id);
        if (uErr) return NextResponse.json({ success: false, message: uErr.message }, { status: 500 });
      } else {
        const { error: iErr } = await supabase.from('crm_master_options').insert({
          category: CAT,
          value: name,
          normalized_value: id,
          metadata: payload,
        });
        if (iErr) return NextResponse.json({ success: false, message: iErr.message }, { status: 500 });
      }
    }

    return NextResponse.json({ success: true, saved: list.length });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}

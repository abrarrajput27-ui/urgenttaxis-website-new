import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

const READ_ROLES = ['super_admin', 'admin', 'finance'];
const SALARY_ROLES = ['super_admin', 'finance'];

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const canViewSalaries = auth.roles.some((r) => SALARY_ROLES.includes(r));

  const [{ data: users }, { data: roles }, { data: userRoles }, { data: attendance }, spRes, leaveRes, salRes] =
    await Promise.all([
      supabase.from('user_profiles').select('id, full_name, phone, is_active, created_at').order('full_name'),
      supabase.from('roles').select('id, role_code, description').order('role_code'),
      supabase.from('user_roles').select('user_id, role_id, roles(role_code)'),
      supabase.from('staff_attendance').select('*, user_profiles(full_name)').order('check_in', { ascending: false }).limit(100),
      supabase.from('staff_profiles').select('*'),
      supabase.from('staff_leaves').select('*').order('created_at', { ascending: false }).limit(100),
      canViewSalaries
        ? supabase.from('staff_salaries').select('*').order('salary_month', { ascending: false }).limit(100)
        : Promise.resolve({ data: [], error: null }),
    ]);

  const migrationPending = Boolean(spRes.error || leaveRes.error || (canViewSalaries && salRes.error));

  return NextResponse.json({
    success: true,
    users: users || [],
    roles: roles || [],
    userRoles: userRoles || [],
    attendance: attendance || [],
    staffProfiles: spRes.error ? [] : spRes.data || [],
    leaves: leaveRes.error ? [] : leaveRes.data || [],
    salaries: canViewSalaries && !salRes.error ? salRes.data || [] : [],
    salariesRedacted: !canViewSalaries,
    migrationPending,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });

  if (body.action === 'check_in') {
    const { data, error } = await supabase
      .from('staff_attendance')
      .insert({ user_id: auth.user.id, notes: body.notes ? String(body.notes).trim() : null })
      .select()
      .single();
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
    return NextResponse.json({ success: true, attendance: data }, { status: 201 });
  }

  if (body.action === 'check_out') {
    const attId = String(body.attendance_id || '').trim();
    const { data: existing } = await supabase.from('staff_attendance').select('check_in').eq('id', attId).single();
    const hours = existing
      ? Math.max(0, Number(((Date.now() - new Date(existing.check_in).getTime()) / 3600000).toFixed(2)))
      : 0;
    const { data, error } = await supabase
      .from('staff_attendance')
      .update({ check_out: new Date().toISOString(), duty_hours: hours })
      .eq('id', attId)
      .select()
      .single();
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
    return NextResponse.json({ success: true, attendance: data });
  }

  if (body.action === 'assign_role') {
    if (!auth.roles.includes('super_admin')) {
      return NextResponse.json({ success: false, message: 'Forbidden: super_admin required for role assignment' }, { status: 403 });
    }
    const targetUserId = String(body.user_id || '').trim();
    const roleId = String(body.role_id || '').trim();
    if (!targetUserId || !roleId) {
      return NextResponse.json({ success: false, message: 'user_id and role_id are required' }, { status: 400 });
    }
    const adminClient = supabaseAdmin();
    const { error } = await adminClient.from('user_roles').upsert({ user_id: targetUserId, role_id: roleId });
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
    await adminClient.from('audit_logs').insert({
      user_id: auth.user.id,
      action: 'ASSIGN_STAFF_ROLE',
      entity_name: 'user_roles',
      entity_id: targetUserId,
      new_values: { role_id: roleId },
    });
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ success: false, message: 'Unsupported action or migration 029 pending' }, { status: 400 });
}

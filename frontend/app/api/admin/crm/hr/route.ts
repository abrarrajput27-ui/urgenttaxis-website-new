import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { calcSalaryFinalPayable } from '@/lib/crm/calculations';

const FULL_HR_ROLES = ['super_admin', 'admin'];
const GET_HR_ROLES = ['super_admin', 'admin', 'finance', 'booking_manager', 'dispatcher'];
const WRITE_ROLES_BY_ENTITY: Record<string, string[]> = {
  salary: ['super_admin', 'admin', 'finance'],
  attendance: ['super_admin', 'admin', 'booking_manager'],
  task: ['super_admin', 'admin', 'booking_manager'],
  staff: ['super_admin', 'admin'],
};
const PATCH_ROLES_BY_ENTITY: Record<string, string[]> = {
  salary: ['super_admin', 'admin', 'finance'],
  attendance: ['super_admin', 'admin', 'booking_manager'],
  task: ['super_admin', 'admin', 'booking_manager', 'dispatcher'],
};

function hasAny(roles: string[], allowed: string[]) {
  return roles.some((r) => allowed.includes(r));
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(GET_HR_ROLES);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const entity = searchParams.get('entity') || '';
  const roles = auth.roles;
  const isAdmin = hasAny(roles, FULL_HR_ROLES);
  const canReadSalary = isAdmin || hasAny(roles, ['finance']);
  const canReadAttendance = isAdmin || hasAny(roles, ['finance', 'booking_manager', 'dispatcher']);
  const canReadTasks = isAdmin || hasAny(roles, ['booking_manager', 'dispatcher']);

  // Enforce explicit entity-level denial when requested directly
  if (entity === 'salary' && !canReadSalary) {
    return NextResponse.json({ success: false, message: 'Forbidden: No salary access' }, { status: 403 });
  }
  if (entity === 'attendance' && !canReadAttendance) {
    return NextResponse.json({ success: false, message: 'Forbidden: No attendance access' }, { status: 403 });
  }
  if (entity === 'task' && !canReadTasks) {
    return NextResponse.json({ success: false, message: 'Forbidden: No tasks access' }, { status: 403 });
  }

  const sb = supabaseAdmin();
  try {
    const [attRes, salRes, taskRes, staffRes] = await Promise.all([
      canReadAttendance
        ? sb.from('crm_staff_attendance').select('*').order('attendance_date', { ascending: false }).limit(500)
        : Promise.resolve({ data: [], error: null }),
      canReadSalary
        ? sb.from('crm_staff_salary').select('*').order('salary_month', { ascending: false }).limit(300)
        : Promise.resolve({ data: [], error: null }),
      canReadTasks
        ? sb.from('crm_staff_tasks').select('*').order('created_at', { ascending: false }).limit(300)
        : Promise.resolve({ data: [], error: null }),
      isAdmin
        ? sb.from('user_profiles').select('id, full_name, email, phone, is_active, profile_meta, created_at').order('created_at', { ascending: false }).limit(200)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (attRes.error || salRes.error || taskRes.error) {
      return NextResponse.json({
        success: true,
        attendance: [],
        salaries: [],
        tasks: [],
        staff: [],
        migrationPending: true,
        message: 'Run migration 035_urgent_taxis_crm_master.sql to enable Staff & HR tables.',
      });
    }

    return NextResponse.json({
      success: true,
      permissions: { canReadSalary, canReadAttendance, canReadTasks, isAdmin },
      attendance: attRes.data || [],
      salaries: salRes.data || [],
      tasks: taskRes.data || [],
      staff: staffRes.error ? [] : staffRes.data || [],
    });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Error loading HR data' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(['super_admin', 'admin', 'finance', 'booking_manager']);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const entity = String(body.entity || '');
    const allowed = WRITE_ROLES_BY_ENTITY[entity];
    if (!allowed) {
      return NextResponse.json({ success: false, message: 'Invalid entity' }, { status: 400 });
    }
    if (!hasAny(auth.roles, allowed)) {
      return NextResponse.json({ success: false, message: `Forbidden: Insufficient permission to create ${entity}` }, { status: 403 });
    }

    const sb = supabaseAdmin();

    if (entity === 'staff') {
      const full_name = String(body.full_name || '').trim();
      const phone = String(body.phone || '').trim();
      const emailRaw = String(body.email || '').trim().toLowerCase();
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      const role_code = String(body.role_code || 'dispatcher').trim();
      if (!full_name || !phone) {
        return NextResponse.json({ success: false, message: 'Full name and mobile number are required.' }, { status: 400 });
      }
      const loginEmail = emailRaw || `${(username || phone.replace(/\D/g, '')).toLowerCase().replace(/[^a-z0-9._-]/g, '')}@staff.urgenttaxis.local`;
      if (!password || password.length < 6) {
        return NextResponse.json({ success: false, message: 'Password must be at least 6 characters.' }, { status: 400 });
      }

      const { data: createdAuth, error: authErr } = await sb.auth.admin.createUser({
        email: loginEmail,
        password,
        email_confirm: true,
        user_metadata: { full_name },
      });
      if (authErr || !createdAuth?.user?.id) {
        return NextResponse.json({ success: false, message: authErr?.message || 'Could not create staff login.' }, { status: 400 });
      }
      const userId = createdAuth.user.id;
      const safeMeta = body.profile_meta && typeof body.profile_meta === 'object' ? { ...(body.profile_meta as Record<string, unknown>) } : {};
      // Never persist password in profile_meta!
      delete safeMeta.password;

      const { data: profile, error: profErr } = await sb
        .from('user_profiles')
        .upsert({
          id: userId,
          full_name,
          email: loginEmail,
          phone,
          is_active: body.is_active !== false,
          profile_meta: { ...safeMeta, username, role_code },
        })
        .select('id, full_name, email, phone, is_active, profile_meta, created_at')
        .single();

      if (profErr) {
        return NextResponse.json({ success: false, message: profErr.message }, { status: 400 });
      }

      const { data: roleRow } = await sb.from('roles').select('id').eq('role_code', role_code).maybeSingle();
      if (roleRow?.id) {
        await sb.from('user_roles').upsert({ user_id: userId, role_id: roleRow.id });
      }

      return NextResponse.json({ success: true, staff: profile, message: 'Staff member created successfully.' }, { status: 201 });
    }

    if (entity === 'attendance') {
      const staff_name = String(body.staff_name || '').trim();
      const attendance_date = String(body.attendance_date || new Date().toISOString().slice(0, 10));
      if (!staff_name) return NextResponse.json({ success: false, message: 'Staff name required' }, { status: 400 });
      const { data, error } = await sb
        .from('crm_staff_attendance')
        .upsert(
          {
            staff_name,
            staff_email: body.staff_email || null,
            attendance_date,
            status: String(body.status || 'present'),
            check_in_time: body.check_in_time || null,
            check_out_time: body.check_out_time || null,
            gps_location: body.gps_location || null,
            notes: body.notes || null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'staff_name,attendance_date' }
        )
        .select()
        .single();
      if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
      return NextResponse.json({ success: true, item: data, message: 'Saved Successfully' });
    }

    if (entity === 'salary') {
      const staff_name = String(body.staff_name || '').trim();
      const salary_month = String(body.salary_month || new Date().toISOString().slice(0, 7));
      if (!staff_name) return NextResponse.json({ success: false, message: 'Staff name required' }, { status: 400 });
      const final_payable = calcSalaryFinalPayable({
        basicSalary: Number(body.basic_salary) || 0,
        incentive: Number(body.incentive) || 0,
        penalty: Number(body.penalty) || 0,
        advance: Number(body.advance) || 0,
        leaveDeduction: Number(body.leave_deduction) || 0,
      });
      const { data, error } = await sb
        .from('crm_staff_salary')
        .upsert(
          {
            staff_name,
            staff_email: body.staff_email || null,
            salary_month,
            basic_salary: Number(body.basic_salary) || 0,
            incentive: Number(body.incentive) || 0,
            penalty: Number(body.penalty) || 0,
            advance: Number(body.advance) || 0,
            leave_deduction: Number(body.leave_deduction) || 0,
            final_payable,
            payment_status: body.payment_status === 'Paid' ? 'Paid' : 'Pending',
            paid_date: body.paid_date || null,
            notes: body.notes || null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'staff_name,salary_month' }
        )
        .select()
        .single();
      if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
      return NextResponse.json({ success: true, item: data, message: 'Saved Successfully' });
    }

    if (entity === 'task') {
      const title = String(body.title || '').trim();
      const assigned_to = String(body.assigned_to || '').trim();
      if (!title || !assigned_to) {
        return NextResponse.json({ success: false, message: 'Task title and assignee required' }, { status: 400 });
      }
      const { data, error } = await sb
        .from('crm_staff_tasks')
        .insert({
          title,
          assigned_to,
          priority: String(body.priority || 'Medium'),
          due_date: body.due_date || null,
          status: String(body.status || 'Pending'),
          progress: Math.min(100, Math.max(0, Number(body.progress) || 0)),
          description: body.description || null,
          attachments: Array.isArray(body.attachments) ? body.attachments : [],
          comments: Array.isArray(body.comments) ? body.comments : [],
          subtasks: Array.isArray(body.subtasks) ? body.subtasks : [],
          created_by: auth.user.email || 'admin',
        })
        .select()
        .single();
      if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
      return NextResponse.json({ success: true, item: data, message: 'Saved Successfully' });
    }

    return NextResponse.json({ success: false, message: 'Invalid entity' }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Error While Saving' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminRoles(GET_HR_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const entity = String(body.entity || 'task');
    const id = String(body.id || '');
    if (!id) return NextResponse.json({ success: false, message: 'ID required' }, { status: 400 });

    const allowed = PATCH_ROLES_BY_ENTITY[entity];
    if (!allowed) return NextResponse.json({ success: false, message: 'Invalid entity' }, { status: 400 });
    if (!hasAny(auth.roles, allowed)) {
      return NextResponse.json({ success: false, message: `Forbidden: Insufficient permission to update ${entity}` }, { status: 403 });
    }

    const sb = supabaseAdmin();
    const table =
      entity === 'attendance'
        ? 'crm_staff_attendance'
        : entity === 'salary'
          ? 'crm_staff_salary'
          : 'crm_staff_tasks';

    const updates = { ...body, updated_at: new Date().toISOString() };
    delete updates.entity;
    delete updates.id;
    for (const dk of ['due_date', 'paid_date', 'attendance_date']) {
      if (dk in updates && updates[dk] === '') updates[dk] = null;
    }
    if (entity === 'salary') {
      const { data: existingSal } = await sb
        .from('crm_staff_salary')
        .select('basic_salary, incentive, penalty, advance, leave_deduction')
        .eq('id', id)
        .maybeSingle();
      updates.final_payable = calcSalaryFinalPayable({
        basicSalary: body.basic_salary !== undefined ? Number(body.basic_salary) || 0 : Number(existingSal?.basic_salary) || 0,
        incentive: body.incentive !== undefined ? Number(body.incentive) || 0 : Number(existingSal?.incentive) || 0,
        penalty: body.penalty !== undefined ? Number(body.penalty) || 0 : Number(existingSal?.penalty) || 0,
        advance: body.advance !== undefined ? Number(body.advance) || 0 : Number(existingSal?.advance) || 0,
        leaveDeduction: body.leave_deduction !== undefined ? Number(body.leave_deduction) || 0 : Number(existingSal?.leave_deduction) || 0,
      });
    }
    const { data, error } = await sb.from(table).update(updates).eq('id', id).select().single();
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    return NextResponse.json({ success: true, item: data, message: 'Updated Successfully' });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Error While Saving' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const entity = searchParams.get('entity') || 'task';
  const id = searchParams.get('id');
  const allowedDeleteRoles = entity === 'salary' ? ['super_admin', 'admin', 'finance'] : FULL_HR_ROLES;

  const auth = await requireAdminRoles(allowedDeleteRoles);
  if (!auth.ok) return auth.response;

  if (!id) return NextResponse.json({ success: false, message: 'ID required' }, { status: 400 });
  const tableMap: Record<string, string> = {
    attendance: 'crm_staff_attendance',
    salary: 'crm_staff_salary',
    task: 'crm_staff_tasks',
  };
  const table = tableMap[entity];
  if (!table) return NextResponse.json({ success: false, message: `Unknown entity: ${entity}` }, { status: 400 });
  const sb = supabaseAdmin();
  const { error } = await sb.from(table).delete().eq('id', id);
  if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  return NextResponse.json({ success: true, message: 'Deleted Successfully' });
}

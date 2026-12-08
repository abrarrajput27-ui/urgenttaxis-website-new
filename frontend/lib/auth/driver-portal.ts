import { NextResponse } from 'next/server';
import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';

export async function requireDriverApi() {
  const supabase = await supabaseServer();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false as const,
      response: NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 }),
    };
  }

  const { data: userRoles, error: roleError } = await supabase
    .from('user_roles')
    .select('roles(role_code)')
    .eq('user_id', user.id);

  if (roleError || !userRoles) {
    return {
      ok: false as const,
      response: NextResponse.json({ success: false, message: 'Forbidden: Role verification failed' }, { status: 403 }),
    };
  }

  const rolesList = (
    userRoles as unknown as Array<{ roles: { role_code: string } | { role_code: string }[] | null }>
  )
    .map((ur) => (Array.isArray(ur.roles) ? ur.roles[0]?.role_code : ur.roles?.role_code))
    .filter((r): r is string => Boolean(r));

  if (!rolesList.includes('driver')) {
    return {
      ok: false as const,
      response: NextResponse.json({ success: false, message: 'Forbidden: Driver role required' }, { status: 403 }),
    };
  }

  const { data: driver, error: driverError } = await supabase
    .from('drivers')
    .select('id, full_name, phone, license_number, vendor_id, is_active')
    .eq('user_id', user.id)
    .single();

  if (driverError || !driver || !driver.is_active) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { success: false, message: 'Forbidden: Active linked driver profile not found' },
        { status: 403 }
      ),
    };
  }

  return { ok: true as const, supabase, user, driver };
}

export async function getDriverPageContext() {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/driver/login');
  }

  const [{ data: userRoles }, { data: driver }] = await Promise.all([
    supabase.from('user_roles').select('roles(role_code)').eq('user_id', user.id),
    supabase
      .from('drivers')
      .select('id, full_name, phone, license_number, vendor_id, is_active')
      .eq('user_id', user.id)
      .single(),
  ]);

  const rolesList =
    (userRoles as unknown as Array<{ roles: { role_code: string } | { role_code: string }[] | null }>)
      ?.map((ur) => (Array.isArray(ur.roles) ? ur.roles[0]?.role_code : ur.roles?.role_code))
      .filter((r): r is string => Boolean(r)) || [];

  if (!rolesList.includes('driver') || !driver || !driver.is_active) {
    redirect('/driver/login?error=UnauthorizedAccess');
  }

  return { supabase, user, driver };
}

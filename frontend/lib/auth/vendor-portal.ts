import { NextResponse } from 'next/server';
import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';

export async function requireVendorApi() {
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

  if (!rolesList.includes('vendor')) {
    return {
      ok: false as const,
      response: NextResponse.json({ success: false, message: 'Forbidden: Vendor role required' }, { status: 403 }),
    };
  }

  const { data: vendor, error: vendorError } = await supabase
    .from('vendors')
    .select('id, company_name, contact_person, phone, email, city, is_active')
    .eq('user_id', user.id)
    .single();

  if (vendorError || !vendor || !vendor.is_active) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { success: false, message: 'Forbidden: Active linked vendor profile not found' },
        { status: 403 }
      ),
    };
  }

  return { ok: true as const, supabase, user, vendor };
}

export async function getVendorPageContext() {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/vendor/login');
  }

  const [{ data: userRoles }, { data: vendor }] = await Promise.all([
    supabase.from('user_roles').select('roles(role_code)').eq('user_id', user.id),
    supabase
      .from('vendors')
      .select('id, company_name, contact_person, phone, email, city, is_active')
      .eq('user_id', user.id)
      .single(),
  ]);

  const rolesList =
    (userRoles as unknown as Array<{ roles: { role_code: string } | { role_code: string }[] | null }>)
      ?.map((ur) => (Array.isArray(ur.roles) ? ur.roles[0]?.role_code : ur.roles?.role_code))
      .filter((r): r is string => Boolean(r)) || [];

  if (!rolesList.includes('vendor') || !vendor || !vendor.is_active) {
    redirect('/vendor/login?error=UnauthorizedAccess');
  }

  return { supabase, user, vendor };
}

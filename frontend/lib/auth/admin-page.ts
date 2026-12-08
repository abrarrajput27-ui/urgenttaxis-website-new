import { cache } from 'react';
import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';

const ALLOWED_ADMIN_ROLES = [
  'super_admin',
  'admin',
  'booking_manager',
  'finance',
  'fleet_manager',
  'dispatcher',
  'billing_clerk',
  'content_manager',
];

export const getAdminPageContext = cache(async function getAdminPageContext() {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/admin/login');
  }

  const [{ data: profile }, { data: userRoles }] = await Promise.all([
    supabase.from('user_profiles').select('full_name').eq('id', user.id).single(),
    supabase.from('user_roles').select('roles(role_code)').eq('user_id', user.id),
  ]);

  const rolesList =
    (
      userRoles as unknown as Array<{
        roles: { role_code: string } | { role_code: string }[] | null;
      }>
    )
      ?.map((ur) => (Array.isArray(ur.roles) ? ur.roles[0]?.role_code : ur.roles?.role_code))
      .filter((r): r is string => Boolean(r)) || [];

  if (!rolesList.some((r) => ALLOWED_ADMIN_ROLES.includes(r))) {
    redirect('/admin/login?error=UnauthorizedAccess');
  }

  return {
    supabase,
    user,
    currentUser: {
      id: user.id,
      email: user.email,
      fullName: profile?.full_name || user.email?.split('@')[0] || 'Admin',
      roles: rolesList,
    },
  };
});

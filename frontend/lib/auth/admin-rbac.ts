import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

/**
 * Verifies authenticated Supabase user and checks server-side user_roles membership.
 * Fails closed: 401 for unauthenticated, 403 for role lookup failure or missing role, 500 for unexpected errors.
 */
export async function requireAdminRoles(allowedRoles: string[]) {
  try {
    const supabase = await supabaseServer();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        ok: false as const,
        response: NextResponse.json(
          { success: false, message: 'Unauthorized' },
          { status: 401 }
        ),
      };
    }

    const { data: userRoles, error: roleError } = await supabase
      .from('user_roles')
      .select('roles(role_code)')
      .eq('user_id', user.id);

    if (roleError || !userRoles) {
      return {
        ok: false as const,
        response: NextResponse.json(
          { success: false, message: 'Forbidden: Role verification failed' },
          { status: 403 }
        ),
      };
    }

    const rolesList = (
      userRoles as unknown as Array<{
        roles: { role_code: string } | { role_code: string }[] | null;
      }>
    )
      .map((ur) => (Array.isArray(ur.roles) ? ur.roles[0]?.role_code : ur.roles?.role_code))
      .filter((role): role is string => Boolean(role));

    if (!rolesList.some((role) => allowedRoles.includes(role))) {
      return {
        ok: false as const,
        response: NextResponse.json(
          { success: false, message: 'Forbidden: Insufficient role permissions' },
          { status: 403 }
        ),
      };
    }

    return { ok: true as const, user, roles: rolesList };
  } catch {
    return {
      ok: false as const,
      response: NextResponse.json(
        { success: false, message: 'Internal Server Error' },
        { status: 500 }
      ),
    };
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import {
  mapCrmRoleToWacrmRole,
  pickPrimaryCrmRole,
  signWacrmSsoAssertion,
} from '@/lib/wacrm/sso';

const ALLOWED_ROLES = [
  'super_admin',
  'admin',
  'booking_manager',
  'dispatcher',
  'finance',
  'billing_clerk',
];

function safeTargetPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) {
    return '/inbox';
  }
  return raw;
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  const ssoSecret = process.env.WACRM_SSO_SECRET || '';
  const target = safeTargetPath(req.nextUrl.searchParams.get('target'));

  if (!ssoSecret) {
    return NextResponse.json(
      {
        ok: false,
        configured: false,
        message: 'WACRM_SSO_SECRET is not configured yet.',
        fallbackPath: `/wacrm-app${target}`,
      },
      { status: 503 },
    );
  }

  const crmRole = pickPrimaryCrmRole(auth.roles);
  const wacrmRole = mapCrmRoleToWacrmRole(crmRole);
  const token = signWacrmSsoAssertion(
    {
      email: auth.user.email || '',
      fullName:
        (auth.user.user_metadata?.full_name as string | undefined) ||
        auth.user.email ||
        'Urgent Taxis Staff',
      crmRole,
      wacrmRole,
      target,
    },
    ssoSecret,
  );

  return new NextResponse(null, {
    status: 307,
    headers: {
      Location: `/wacrm-app/api/auth/sso?token=${encodeURIComponent(token)}`,
    },
  });
}

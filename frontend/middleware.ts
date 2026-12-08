import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isWacrmPublicWebhook =
    pathname.startsWith('/wacrm-app/api/whatsapp/webhook') ||
    pathname.startsWith('/api/whatsapp/webhook') ||
    pathname.startsWith('/wacrm-app/_next') ||
    pathname.startsWith('/wacrm-app/api/v1/') ||
    pathname.startsWith('/api/v1/');
  const wacrmApiPrefixes = [
    '/api/whatsapp',
    '/api/ai',
    '/api/account',
    '/api/automations',
    '/api/flows',
    '/api/quick-replies',
    '/api/contacts',
    '/api/invitations',
  ];
  const isWacrmApiRoute = wacrmApiPrefixes.some((p) => pathname.startsWith(p));
  const isAdminRoute =
    pathname.startsWith('/admin') ||
    ((pathname.startsWith('/wacrm-app') || isWacrmApiRoute) && !isWacrmPublicWebhook);
  const isLoginRoute = request.nextUrl.pathname === '/admin/login';
  const isDriverRoute = request.nextUrl.pathname.startsWith('/driver');
  const isDriverLoginRoute = request.nextUrl.pathname === '/driver/login';
  const isVendorRoute = request.nextUrl.pathname.startsWith('/vendor');
  const isVendorLoginRoute = request.nextUrl.pathname === '/vendor/login';
  const isCustomerRoute = request.nextUrl.pathname.startsWith('/customer');
  const isCustomerLoginRoute = request.nextUrl.pathname === '/customer/login';

  if (isAdminRoute && !isLoginRoute) {
    if (!user) {
      if (isWacrmApiRoute || pathname.startsWith('/wacrm-app/api/')) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
      return NextResponse.redirect(new URL('/admin/login', request.url));
    }

    // RBAC Authorization Check
    const { data: userRoles } = await supabase
      .from('user_roles')
      .select('role_id, roles(role_code)')
      .eq('user_id', user.id);

    const rolesList =
      (userRoles as unknown as Array<{ roles: { role_code: string } | { role_code: string }[] | null }>)
        ?.map((ur) => (Array.isArray(ur.roles) ? ur.roles[0]?.role_code : ur.roles?.role_code))
        .filter((role): role is string => Boolean(role)) || [];
    const hasAdminAccess = rolesList.some((role: string) =>
      ['super_admin', 'admin', 'booking_manager', 'finance', 'fleet_manager', 'dispatcher', 'billing_clerk', 'content_manager'].includes(role)
    );

    if (!hasAdminAccess) {
      return NextResponse.redirect(new URL('/admin/login?error=UnauthorizedAccess', request.url));
    }
  }

  if (isDriverRoute && !isDriverLoginRoute) {
    if (!user) {
      return NextResponse.redirect(new URL('/driver/login', request.url));
    }

    const { data: userRoles } = await supabase
      .from('user_roles')
      .select('role_id, roles(role_code)')
      .eq('user_id', user.id);

    const rolesList =
      (userRoles as unknown as Array<{ roles: { role_code: string } | { role_code: string }[] | null }>)
        ?.map((ur) => (Array.isArray(ur.roles) ? ur.roles[0]?.role_code : ur.roles?.role_code))
        .filter((role): role is string => Boolean(role)) || [];

    if (!rolesList.includes('driver')) {
      return NextResponse.redirect(new URL('/driver/login?error=UnauthorizedAccess', request.url));
    }
  }

  if (isVendorRoute && !isVendorLoginRoute) {
    if (!user) {
      return NextResponse.redirect(new URL('/vendor/login', request.url));
    }
    const { data: userRoles } = await supabase
      .from('user_roles')
      .select('role_id, roles(role_code)')
      .eq('user_id', user.id);
    const rolesList =
      (userRoles as unknown as Array<{ roles: { role_code: string } | { role_code: string }[] | null }>)
        ?.map((ur) => (Array.isArray(ur.roles) ? ur.roles[0]?.role_code : ur.roles?.role_code))
        .filter((role): role is string => Boolean(role)) || [];
    if (!rolesList.includes('vendor')) {
      return NextResponse.redirect(new URL('/vendor/login?error=UnauthorizedAccess', request.url));
    }
  }

  if (isCustomerRoute && !isCustomerLoginRoute) {
    if (!user) {
      return NextResponse.redirect(new URL('/customer/login', request.url));
    }
    const { data: userRoles } = await supabase
      .from('user_roles')
      .select('role_id, roles(role_code)')
      .eq('user_id', user.id);
    const rolesList =
      (userRoles as unknown as Array<{ roles: { role_code: string } | { role_code: string }[] | null }>)
        ?.map((ur) => (Array.isArray(ur.roles) ? ur.roles[0]?.role_code : ur.roles?.role_code))
        .filter((role): role is string => Boolean(role)) || [];
    if (!rolesList.includes('customer')) {
      return NextResponse.redirect(new URL('/customer/login?error=UnauthorizedAccess', request.url));
    }
  }

  if (isLoginRoute && user) {
    return NextResponse.redirect(new URL('/admin/dashboard', request.url));
  }

  const isWacrmTarget =
    pathname.startsWith('/wacrm-app') ||
    isWacrmApiRoute ||
    pathname.startsWith('/api/v1/');
  if (isWacrmTarget && process.env.WACRM_USE_SERVICE_BINDING === '1') {
    response.headers.set('x-wacrm-forward', '1');
  }

  return response;
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/wacrm-app',
    '/wacrm-app/:path*',
    '/api/whatsapp/:path*',
    '/api/ai/:path*',
    '/api/account/:path*',
    '/api/automations/:path*',
    '/api/flows/:path*',
    '/api/quick-replies/:path*',
    '/api/contacts/:path*',
    '/api/invitations/:path*',
    '/api/v1/:path*',
    '/driver/:path*',
    '/vendor/:path*',
    '/customer/:path*',
  ],
};

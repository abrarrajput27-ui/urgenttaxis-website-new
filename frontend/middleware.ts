import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

// Short-lived server-side in-memory RBAC cache (60s TTL, unforgeable, zero cookie bloat)
// Eliminates redundant serial user_roles DB round-trips on rapid admin navigations.
const USER_ROLES_CACHE = new Map<string, { roles: string[]; exp: number }>();
const ROLES_CACHE_TTL_MS = 60_000;

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isWacrmPublicWebhook =
    pathname.startsWith('/wacrm-app/api/whatsapp/webhook') ||
    pathname.startsWith('/api/whatsapp/webhook') ||
    pathname.startsWith('/wacrm-app/_next') ||
    pathname.startsWith('/wacrm-app/api/v1/') ||
    pathname.startsWith('/api/v1/');

  // Fast-path: public webhooks & WACRM static assets bypass auth completely (0ms)
  if (isWacrmPublicWebhook) {
    const res = NextResponse.next({ request: { headers: request.headers } });
    if (process.env.WACRM_USE_SERVICE_BINDING === '1') {
      res.headers.set('x-wacrm-forward', '1');
    }
    return res;
  }

  const isLoginRoute = pathname === '/admin/login';
  const isDriverLoginRoute = pathname === '/driver/login';
  const isVendorLoginRoute = pathname === '/vendor/login';
  const isCustomerLoginRoute = pathname === '/customer/login';
  const isAnyLoginRoute = isLoginRoute || isDriverLoginRoute || isVendorLoginRoute || isCustomerLoginRoute;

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
  const isAdminRoute = pathname.startsWith('/admin') || pathname.startsWith('/wacrm-app') || isWacrmApiRoute;
  const isDriverRoute = pathname.startsWith('/driver');
  const isVendorRoute = pathname.startsWith('/vendor');
  const isCustomerRoute = pathname.startsWith('/customer');

  // Fast-path: if there is NO Supabase auth cookie, skip remote getUser() HTTP call completely (0ms)
  const hasAuthCookie = request.cookies.getAll().some(
    (c) => c.name.includes('-auth-token') || c.name.startsWith('sb-')
  );
  if (!hasAuthCookie) {
    if (isAnyLoginRoute) {
      return NextResponse.next({ request: { headers: request.headers } });
    }
    if (isAdminRoute) {
      if (isWacrmApiRoute || pathname.startsWith('/wacrm-app/api/')) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
      return NextResponse.redirect(new URL('/admin/login', request.url));
    }
    if (isDriverRoute) return NextResponse.redirect(new URL('/driver/login', request.url));
    if (isVendorRoute) return NextResponse.redirect(new URL('/vendor/login', request.url));
    if (isCustomerRoute) return NextResponse.redirect(new URL('/customer/login', request.url));
  }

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

  const getCachedRoles = async (userId: string): Promise<string[]> => {
    const now = Date.now();
    const hit = USER_ROLES_CACHE.get(userId);
    if (hit && hit.exp > now) return hit.roles;
    const { data: userRoles } = await supabase
      .from('user_roles')
      .select('role_id, roles(role_code)')
      .eq('user_id', userId);
    const rolesList =
      (userRoles as unknown as Array<{ roles: { role_code: string } | { role_code: string }[] | null }>)
        ?.map((ur) => (Array.isArray(ur.roles) ? ur.roles[0]?.role_code : ur.roles?.role_code))
        .filter((role): role is string => Boolean(role)) || [];
    USER_ROLES_CACHE.set(userId, { roles: rolesList, exp: now + ROLES_CACHE_TTL_MS });
    if (USER_ROLES_CACHE.size > 500) {
      for (const [k, v] of USER_ROLES_CACHE) {
        if (v.exp <= now) USER_ROLES_CACHE.delete(k);
      }
    }
    return rolesList;
  };

  if (isAdminRoute && !isLoginRoute) {
    if (!user) {
      if (isWacrmApiRoute || pathname.startsWith('/wacrm-app/api/')) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
      return NextResponse.redirect(new URL('/admin/login', request.url));
    }

    // RBAC Authorization Check (cached 60s in-memory per isolate)
    const rolesList = await getCachedRoles(user.id);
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

    const rolesList = await getCachedRoles(user.id);

    if (!rolesList.includes('driver')) {
      return NextResponse.redirect(new URL('/driver/login?error=UnauthorizedAccess', request.url));
    }
  }

  if (isVendorRoute && !isVendorLoginRoute) {
    if (!user) {
      return NextResponse.redirect(new URL('/vendor/login', request.url));
    }
    const rolesList = await getCachedRoles(user.id);
    if (!rolesList.includes('vendor')) {
      return NextResponse.redirect(new URL('/vendor/login?error=UnauthorizedAccess', request.url));
    }
  }

  if (isCustomerRoute && !isCustomerLoginRoute) {
    if (!user) {
      return NextResponse.redirect(new URL('/customer/login', request.url));
    }
    const rolesList = await getCachedRoles(user.id);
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

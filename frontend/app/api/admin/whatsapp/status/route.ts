import { NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';

const READ_ROLES = [
  'super_admin',
  'admin',
  'booking_manager',
  'dispatcher',
  'finance',
  'billing_clerk',
];

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const wacrmOrigin = (
    process.env.WACRM_INTERNAL_URL || 'http://127.0.0.1:3001'
  ).replace(/\/$/, '');

  let reachable = false;
  let statusCode: number | null = null;

  try {
    const cf = await import('@opennextjs/cloudflare').then((m) =>
      m.getCloudflareContext({ async: true }),
    );
    const wacrmWorker = (cf?.env as { WACRM_WORKER?: { fetch: typeof fetch } } | undefined)
      ?.WACRM_WORKER;
    if (wacrmWorker) {
      const res = await wacrmWorker.fetch(
        new Request('http://wacrm.internal/wacrm-app/login', {
          method: 'GET',
          redirect: 'manual',
        }),
      );
      statusCode = res.status;
      reachable = res.status >= 200 && res.status < 400;
    }
  } catch {
    // Not running inside OpenNext/Cloudflare Workers; fall back to HTTP origin below.
  }

  if (!reachable) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      const res = await fetch(`${wacrmOrigin}/wacrm-app/login`, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
      });
      clearTimeout(timer);
      statusCode = res.status;
      reachable = res.status >= 200 && res.status < 400;
    } catch {
      reachable = false;
    }
  }

  return NextResponse.json({
    ok: true,
    reachable,
    statusCode,
    basePath: '/wacrm-app',
    ssoConfigured: Boolean(process.env.WACRM_SSO_SECRET),
  });
}

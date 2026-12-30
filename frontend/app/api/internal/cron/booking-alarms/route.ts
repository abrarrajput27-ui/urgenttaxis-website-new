import { NextRequest, NextResponse } from 'next/server';

/**
 * Deprecated duplicate cron entrypoint.
 * Real closed-app Web Push alarms run via Cloudflare Worker scheduled() -> POST /api/admin/push/run-alarms.
 * This route forwards authenticated calls so legacy schedulers still invoke the live push engine.
 */
export async function POST(req: NextRequest) {
  const expectedSecret = String(process.env.CRON_SECRET || '').trim();
  const authHeader = req.headers.get('authorization') || '';
  const xCron = req.headers.get('x-cron-secret') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : xCron.trim();

  if (!expectedSecret || token !== expectedSecret) {
    return NextResponse.json({ success: false, message: 'Unauthorized scheduler call' }, { status: 401 });
  }

  try {
    const origin = new URL(req.url).origin;
    const res = await fetch(`${origin}/api/admin/push/run-alarms`, {
      method: 'POST',
      headers: { 'x-cron-secret': expectedSecret },
    });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : 'Forward failed' },
      { status: 500 }
    );
  }
}

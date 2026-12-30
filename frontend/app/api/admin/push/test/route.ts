import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { sendWebPush } from '@/lib/crm/web-push-edge';

export const dynamic = 'force-dynamic';

const SUB_CAT = 'admin_push_sub';
const ROLES = ['super_admin', 'admin', 'booking_manager', 'finance', 'operations'];

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminRoles(ROLES);
    if (!auth.ok) return auth.response;

    const pub = (process.env.VAPID_PUBLIC_KEY || '').trim();
    const priv = (process.env.VAPID_PRIVATE_KEY || '').trim();
    const sub = (process.env.VAPID_SUBJECT || 'mailto:admin@urgenttaxis.com').trim();
    if (!pub || !priv) {
      return NextResponse.json({ success: false, message: 'VAPID secrets missing' }, { status: 503 });
    }

    const supabase = supabaseAdmin();
    const { data: rows } = await supabase
      .from('crm_master_options')
      .select('id, metadata')
      .eq('category', SUB_CAT);

    if (!rows || rows.length === 0) {
      return NextResponse.json(
        { success: false, message: 'No device subscribed yet. Click Enable Background Alarms first.' },
        { status: 400 }
      );
    }

    let sent = 0;
    let failed = 0;
    for (const r of rows) {
      const m = r.metadata as any;
      if (!m?.endpoint || !m?.keys?.p256dh || !m?.keys?.auth) continue;
      const res = await sendWebPush(
        { endpoint: m.endpoint, keys: m.keys },
        {
          title: 'Urgent Taxis — Closed-App Alarm Test ✅',
          body: 'Background Web Push working! App/browser band hone par bhi alerts bajenge.',
          tag: 'ut-test-alarm',
          url: '/admin/bookings',
        },
        pub,
        priv,
        sub
      );
      if (res.ok) sent++;
      else {
        failed++;
        if (res.expired) await supabase.from('crm_master_options').delete().eq('id', r.id);
      }
    }

    return NextResponse.json({ success: sent > 0, sent, failed });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : 'test_push_error' },
      { status: 500 }
    );
  }
}

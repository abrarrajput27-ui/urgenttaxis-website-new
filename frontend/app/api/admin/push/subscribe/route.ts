import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';

export const dynamic = 'force-dynamic';

const SUB_CAT = 'admin_push_sub';
const ROLES = ['super_admin', 'admin', 'booking_manager', 'finance', 'operations'];

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminRoles(ROLES);
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const sub = body?.subscription;
    if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
      return NextResponse.json({ success: false, message: 'Invalid push subscription' }, { status: 400 });
    }

    const supabase = supabaseAdmin();
    const endpoint = String(sub.endpoint).trim();
    const norm = endpoint.slice(-80).replace(/[^a-zA-Z0-9_-]/g, '_');

    const { data: existing } = await supabase
      .from('crm_master_options')
      .select('id')
      .eq('category', SUB_CAT)
      .eq('normalized_value', norm)
      .limit(1);

    const payload = {
      category: SUB_CAT,
      value: `Admin Push Device (${auth.user?.email || 'Admin'})`,
      normalized_value: norm,
      metadata: {
        endpoint,
        keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) },
        admin_email: auth.user?.email || '',
        user_agent: req.headers.get('user-agent') || '',
        updated_at: new Date().toISOString(),
      },
    };

    if (existing && existing[0]?.id) {
      await supabase.from('crm_master_options').update(payload).eq('id', existing[0].id);
    } else {
      await supabase.from('crm_master_options').insert(payload);
    }

    return NextResponse.json({ success: true, message: 'Background alarms enabled on this device!' });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : 'subscribe_error' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireAdminRoles(ROLES);
    if (!auth.ok) return auth.response;
    const body = await req.json().catch(() => ({}));
    const endpoint = String(body?.endpoint || '').trim();
    if (!endpoint) return NextResponse.json({ success: false, message: 'Missing endpoint' }, { status: 400 });
    const norm = endpoint.slice(-80).replace(/[^a-zA-Z0-9_-]/g, '_');
    const supabase = supabaseAdmin();
    await supabase.from('crm_master_options').delete().eq('category', SUB_CAT).eq('normalized_value', norm);
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : 'unsubscribe_error' },
      { status: 500 }
    );
  }
}

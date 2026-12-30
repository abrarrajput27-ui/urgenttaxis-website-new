import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getMetaCloudHealth, META_TEMPLATE_REGISTRY } from '@/lib/whatsapp/meta-cloud-config';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'operations'];
const WRITE_ROLES = ['super_admin', 'admin'];
const SETTINGS_KEY = 'wa_automation_settings';

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = supabaseAdmin();
  const [{ data: settingsRow }, { data: recentLogs }] = await Promise.all([
    supabase
      .from('crm_master_options')
      .select('metadata')
      .eq('category', 'whatsapp_automation_settings')
      .eq('normalized_value', SETTINGS_KEY)
      .maybeSingle(),
    supabase
      .from('crm_master_options')
      .select('normalized_value, metadata, created_at')
      .eq('category', 'booking_wa_log')
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  const settings = {
    master_enabled: false, // Safe default until credentials & templates approved
    customer_enabled: true,
    driver_enabled: true,
    review_request_enabled: true,
    ...(settingsRow?.metadata || {}),
  };

  return NextResponse.json({
    success: true,
    health: getMetaCloudHealth(),
    settings,
    templates: META_TEMPLATE_REGISTRY,
    recent_logs: (recentLogs || []).map((r: any) => ({
      id: r.normalized_value,
      ...(r.metadata || {}),
      created_at: r.created_at,
    })),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const nextSettings = {
      master_enabled: Boolean(body.master_enabled),
      customer_enabled: body.customer_enabled !== false,
      driver_enabled: body.driver_enabled !== false,
      review_request_enabled: body.review_request_enabled !== false,
      updated_by: auth.user.email || 'admin',
      updated_at: new Date().toISOString(),
    };

    const supabase = supabaseAdmin();
    const { error } = await supabase.from('crm_master_options').upsert(
      {
        category: 'whatsapp_automation_settings',
        value: 'WhatsApp Automation Settings',
        normalized_value: SETTINGS_KEY,
        metadata: nextSettings,
      },
      { onConflict: 'category,normalized_value' }
    );

    if (error) {
      return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    }
    return NextResponse.json({ success: true, settings: nextSettings, health: getMetaCloudHealth() });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}

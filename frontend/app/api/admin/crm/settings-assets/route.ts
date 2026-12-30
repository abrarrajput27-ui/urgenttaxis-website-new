import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';

const ALLOWED_ROLES = ['super_admin', 'admin'];

/**
 * Persistent Invoice & Quotation Settings & Uploaded Assets store.
 * Preserves existing Invoice & Quotation visual layouts untouched.
 */
export async function GET() {
  const auth = await requireAdminRoles(['super_admin', 'admin', 'finance', 'operations']);
  if (!auth.ok) return auth.response;

  const sb = supabaseAdmin();
  try {
    const { data, error } = await sb.from('crm_invoice_settings_assets').select('*');
    if (error) {
      return NextResponse.json({
        success: true,
        settings: {},
        migrationPending: true,
      });
    }
    const map: Record<string, unknown> = {};
    for (const row of data || []) {
      map[row.setting_key] = row.setting_value;
    }
    return NextResponse.json({ success: true, settings: map });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Error loading settings' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const setting_key = String(body.setting_key || 'invoice_quotation_assets').trim();
    const setting_value = body.setting_value && typeof body.setting_value === 'object' ? body.setting_value : {};
    const sb = supabaseAdmin();

    const { data, error } = await sb
      .from('crm_invoice_settings_assets')
      .upsert(
        {
          setting_key,
          setting_value,
          updated_by: auth.user.email || auth.user.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'setting_key' }
      )
      .select()
      .single();

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    return NextResponse.json({
      success: true,
      setting: data,
      message: 'Settings Updated Successfully',
    });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Error While Saving' }, { status: 500 });
  }
}

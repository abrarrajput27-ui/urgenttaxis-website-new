import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';
import {
  enqueueAbandonedRecoveryJobs,
  processDueRecoveryJobsDryRun,
} from '@/lib/visitor-intelligence/recovery-engine';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager'];

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from('recovery_campaigns')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ success: true, campaigns: data || [] });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });
  }

  const action = String(body.action || 'update_campaign');

  if (action === 'run_dry_run_cycle') {
    const auth = await requireAdminRoles(['super_admin', 'admin']);
    if (!auth.ok) return auth.response;

    const enq = await enqueueAbandonedRecoveryJobs({ allowWhenInactiveDryRun: true });
    const proc = await processDueRecoveryJobsDryRun(25);
    return NextResponse.json({
      success: true,
      dryRunOnly: true,
      enqueued: enq,
      processed: proc,
    });
  }

  // Updating campaign settings is restricted to super_admin; execution_mode stays test_dry_run
  const auth = await requireAdminRoles(['super_admin']);
  if (!auth.ok) return auth.response;

  const campaignId = String(body.id || '').trim();
  if (!campaignId) {
    return NextResponse.json({ success: false, message: 'Campaign id is required' }, { status: 400 });
  }

  const step1 = Math.max(5, Number(body.step_1_delay_minutes || 30));
  const step2 = Math.max(step1 + 1, Number(body.step_2_delay_minutes || 120));
  const step3 = Math.max(step2 + 1, Number(body.step_3_delay_minutes || 1440));
  const inactivity = Math.max(5, Number(body.inactivity_threshold_minutes || 20));

  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from('recovery_campaigns')
    .update({
      is_active: false,
      execution_mode: 'test_dry_run',
      inactivity_threshold_minutes: inactivity,
      step_1_delay_minutes: step1,
      step_2_delay_minutes: step2,
      step_3_delay_minutes: step3,
      quiet_hours_start: String(body.quiet_hours_start || '22:00:00'),
      quiet_hours_end: String(body.quiet_hours_end || '08:00:00'),
      max_messages_per_session: Math.min(5, Math.max(1, Number(body.max_messages_per_session || 3))),
      max_messages_per_customer_7d: Math.min(10, Math.max(1, Number(body.max_messages_per_customer_7d || 4))),
      updated_by: auth.user.id,
    })
    .eq('id', campaignId)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 400 });
  }
  return NextResponse.json({ success: true, campaign: data });
}

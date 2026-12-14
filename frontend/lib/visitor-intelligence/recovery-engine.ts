import { supabaseAdmin } from '@/lib/supabase/admin';
import { normalizeEmail, normalizePhone } from './server';

/**
 * Check if current time in campaign timezone (default Asia/Kolkata) falls inside quiet hours.
 */
export function isWithinQuietHours(
  nowDate: Date,
  quietStart: string,
  quietEnd: string,
  timeZone = 'Asia/Kolkata'
): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(nowDate);

  const hh = Number(parts.find((p) => p.type === 'hour')?.value || '0');
  const mm = Number(parts.find((p) => p.type === 'minute')?.value || '0');
  const ss = Number(parts.find((p) => p.type === 'second')?.value || '0');
  const currentSec = hh * 3600 + mm * 60 + ss;

  const parseSec = (t: string) => {
    const [h = '0', m = '0', s = '0'] = t.split(':');
    return Number(h) * 3600 + Number(m) * 60 + Number(s);
  };

  const startSec = parseSec(quietStart);
  const endSec = parseSec(quietEnd);

  if (startSec <= endSec) {
    return currentSec >= startSec && currentSec < endSec;
  }
  // Overnight quiet window e.g. 22:00:00 -> 08:00:00
  return currentSec >= startSec || currentSec < endSec;
}

/**
 * Enqueue 3-step (30m / 2h / 24h) recovery jobs ONLY for identified abandoned sessions
 * with explicit channel-specific marketing consent.
 */
export async function enqueueAbandonedRecoveryJobs(options?: { allowWhenInactiveDryRun?: boolean }) {
  const admin = supabaseAdmin();

  const { data: campaign } = await admin
    .from('recovery_campaigns')
    .select('*')
    .eq('campaign_code', 'ABANDONED_BOOKING_DEFAULT')
    .maybeSingle();

  if (!campaign) {
    return { ok: false, queuedCount: 0, message: 'Default campaign not found.' };
  }

  if (!campaign.is_active && !options?.allowWhenInactiveDryRun) {
    return { ok: true, queuedCount: 0, message: 'Campaign is inactive; skipping auto-enqueue.' };
  }

  const thresholdIso = new Date(
    Date.now() - Number(campaign.inactivity_threshold_minutes || 20) * 60_000
  ).toISOString();

  const { data: abandonedSessions } = await admin
    .from('visitor_sessions')
    .select('id, linked_customer_id, last_seen_at')
    .is('converted_booking_id', null)
    .in('booking_progress_stage', ['lead_captured', 'checkout_started'])
    .lt('last_seen_at', thresholdIso)
    .eq('is_bot_suspected', false)
    .limit(50);

  let queuedCount = 0;

  for (const sess of abandonedSessions || []) {
    const { data: identity } = await admin
      .from('visitor_identities')
      .select('email, phone, customer_id')
      .eq('session_id', sess.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!identity) continue;
    const customerId = sess.linked_customer_id || identity.customer_id || null;

    const channels: Array<{ channel: 'email' | 'whatsapp'; contact: string | null; consentKey: string }> = [
      { channel: 'email', contact: normalizeEmail(identity.email), consentKey: 'email_marketing' },
      { channel: 'whatsapp', contact: normalizePhone(identity.phone), consentKey: 'whatsapp_marketing' },
    ];

    for (const ch of channels) {
      if (!ch.contact) continue;

      // Check latest consent for this channel
      const { data: consent } = await admin
        .from('visitor_consents')
        .select('consent_granted')
        .or(
          customerId
            ? `session_id.eq.${sess.id},customer_id.eq.${customerId}`
            : `session_id.eq.${sess.id}`
        )
        .eq('channel', ch.consentKey)
        .order('recorded_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!consent || consent.consent_granted !== true) continue;

      // Check suppression list
      const { data: suppressed } = await admin
        .from('visitor_suppressions')
        .select('id')
        .eq('channel', ch.channel)
        .eq('contact_value', ch.contact)
        .maybeSingle();

      if (suppressed) continue;

      const delays = [
        { step: 1 as const, mins: Number(campaign.step_1_delay_minutes || 30) },
        { step: 2 as const, mins: Number(campaign.step_2_delay_minutes || 120) },
        { step: 3 as const, mins: Number(campaign.step_3_delay_minutes || 1440) },
      ];

      const baseMs = new Date(sess.last_seen_at).getTime();
      for (const d of delays) {
        const scheduledFor = new Date(baseMs + d.mins * 60_000).toISOString();
        const idempotencyKey = `${sess.id}:step${d.step}:${ch.channel}`;

        const { error: insErr } = await admin.from('recovery_queue').insert({
          campaign_id: campaign.id,
          session_id: sess.id,
          customer_id: customerId,
          step_number: d.step,
          channel: ch.channel,
          scheduled_for: scheduledFor,
          status: 'queued',
          idempotency_key: idempotencyKey,
        });

        if (!insErr) queuedCount += 1;
      }
    }
  }

  return { ok: true, queuedCount, message: `Queued ${queuedCount} recovery job(s) in dry-run mode.` };
}

/**
 * Process due recovery jobs using claim_due_recovery_jobs RPC (FOR UPDATE SKIP LOCKED).
 * STRICT DRY RUN ONLY: Never sends real emails or WhatsApp messages.
 */
export async function processDueRecoveryJobsDryRun(limit = 25) {
  const admin = supabaseAdmin();
  const { data: claimed, error: claimErr } = await admin.rpc('claim_due_recovery_jobs', {
    p_limit: limit,
    p_stale_minutes: 15,
  });

  if (claimErr) {
    return { ok: false, processed: 0, message: claimErr.message, results: [] as any[] };
  }

  const jobs = (claimed || []) as Array<{
    id: string;
    campaign_id: string;
    session_id: string;
    customer_id: string | null;
    step_number: number;
    channel: 'email' | 'whatsapp';
  }>;

  const results: Array<{ queueId: string; status: string; reason: string }> = [];

  for (const job of jobs) {
    // 1. Re-fetch campaign (always enforce test_dry_run in Phase 6)
    const { data: campaign } = await admin
      .from('recovery_campaigns')
      .select('quiet_hours_start, quiet_hours_end, timezone, max_messages_per_session, max_messages_per_customer_7d, execution_mode')
      .eq('id', job.campaign_id)
      .single();

    // 2. Re-check booking conversion
    const { data: session } = await admin
      .from('visitor_sessions')
      .select('converted_booking_id, linked_customer_id')
      .eq('id', job.session_id)
      .single();

    if (session?.converted_booking_id) {
      await admin
        .from('recovery_queue')
        .update({
          status: 'cancelled_converted',
          cancel_reason: `Converted to booking ${session.converted_booking_id}`,
          processing_started_at: null,
        })
        .eq('id', job.id);
      results.push({ queueId: job.id, status: 'cancelled_converted', reason: 'Booking already completed' });
      continue;
    }

    const customerId = job.customer_id || session?.linked_customer_id || null;

    // 3. Resolve contact & check suppression
    const { data: identity } = await admin
      .from('visitor_identities')
      .select('email, phone')
      .eq('session_id', job.session_id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const contact =
      job.channel === 'email' ? normalizeEmail(identity?.email) : normalizePhone(identity?.phone);

    if (!contact) {
      await admin
        .from('recovery_queue')
        .update({ status: 'failed', last_error: 'Missing normalized contact', processing_started_at: null })
        .eq('id', job.id);
      results.push({ queueId: job.id, status: 'failed', reason: 'Missing contact' });
      continue;
    }

    const { data: suppressed } = await admin
      .from('visitor_suppressions')
      .select('id')
      .eq('channel', job.channel)
      .eq('contact_value', contact)
      .maybeSingle();

    if (suppressed) {
      await admin
        .from('recovery_queue')
        .update({
          status: 'cancelled_unsubscribed',
          cancel_reason: 'Contact is on visitor_suppressions',
          processing_started_at: null,
        })
        .eq('id', job.id);
      results.push({ queueId: job.id, status: 'cancelled_unsubscribed', reason: 'Suppressed contact' });
      continue;
    }

    // 4. Check channel-specific consent
    const consentChannel = job.channel === 'email' ? 'email_marketing' : 'whatsapp_marketing';
    const { data: consent } = await admin
      .from('visitor_consents')
      .select('consent_granted')
      .or(
        customerId
          ? `session_id.eq.${job.session_id},customer_id.eq.${customerId}`
          : `session_id.eq.${job.session_id}`
      )
      .eq('channel', consentChannel)
      .order('recorded_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!consent || consent.consent_granted !== true) {
      await admin
        .from('recovery_queue')
        .update({
          status: 'skipped_consent',
          cancel_reason: `Missing ${consentChannel} consent`,
          processing_started_at: null,
        })
        .eq('id', job.id);
      results.push({ queueId: job.id, status: 'skipped_consent', reason: 'No channel consent' });
      continue;
    }

    // 5. Quiet hours check (IST) -> defer back to queued if inside quiet window
    if (
      campaign &&
      isWithinQuietHours(new Date(), campaign.quiet_hours_start, campaign.quiet_hours_end, campaign.timezone)
    ) {
      const deferUntil = new Date(Date.now() + 60 * 60_000).toISOString();
      await admin
        .from('recovery_queue')
        .update({
          status: 'queued',
          scheduled_for: deferUntil,
          processing_started_at: null,
          cancel_reason: 'Deferred due to IST quiet hours',
        })
        .eq('id', job.id);
      results.push({ queueId: job.id, status: 'deferred_quiet_hours', reason: 'IST quiet hours active' });
      continue;
    }

    // 6. Frequency cap check
    const { count: sessionSentCount } = await admin
      .from('recovery_queue')
      .select('id', { count: 'exact', head: true })
      .eq('session_id', job.session_id)
      .eq('status', 'sent');

    if ((sessionSentCount || 0) >= Number(campaign?.max_messages_per_session || 3)) {
      await admin
        .from('recovery_queue')
        .update({
          status: 'skipped_consent',
          cancel_reason: 'Session frequency cap reached',
          processing_started_at: null,
        })
        .eq('id', job.id);
      results.push({ queueId: job.id, status: 'skipped_cap', reason: 'Frequency cap reached' });
      continue;
    }

    // 7. DRY-RUN EXECUTION ONLY (Never dispatch external email or WhatsApp)
    const nowIso = new Date().toISOString();
    const dryRunMsgId = `DRYRUN-${job.channel.toUpperCase()}-S${job.step_number}-${Date.now().toString(36).toUpperCase()}`;

    await admin
      .from('recovery_queue')
      .update({
        status: 'sent',
        processing_started_at: null,
        cancel_reason: `SIMULATED — NOT SENT (${campaign?.execution_mode || 'test_dry_run'})`,
      })
      .eq('id', job.id);

    await admin.from('recovery_logs').insert({
      queue_id: job.id,
      session_id: job.session_id,
      customer_id: customerId,
      channel: job.channel,
      provider_name: 'DRY_RUN_SIMULATOR',
      provider_message_id: dryRunMsgId,
      delivery_status: 'sent',
      sent_at: nowIso,
      error_detail: 'SIMULATED — NOT SENT: Dry-run recorded; no external email/WhatsApp dispatched.',
    });

    results.push({ queueId: job.id, status: 'sent_dry_run', reason: dryRunMsgId });
  }

  return { ok: true, processed: jobs.length, results };
}

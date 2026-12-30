import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { sendWebPush } from '@/lib/crm/web-push-edge';

export const dynamic = 'force-dynamic';

const SUB_CAT = 'admin_push_sub';
const PARTNER_CAT = 'partner_booking_5050';
const SENT_CAT = 'alarm_last_sent';
const ROLES = ['super_admin', 'admin', 'booking_manager', 'finance', 'operations'];

async function isAuthorized(req: NextRequest): Promise<boolean> {
  const secret = (process.env.CRON_SECRET || '').trim();
  const provided = (req.headers.get('x-cron-secret') || '').trim();
  if (secret && provided && provided === secret) return true;
  const auth = await requireAdminRoles(ROLES);
  return auth.ok;
}

async function runAlarms(req: NextRequest) {
  if (!(await isAuthorized(req))) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
  }

  const pub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const priv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || 'mailto:admin@urgenttaxis.com').trim();
  if (!pub || !priv) {
    return NextResponse.json({ success: false, message: 'VAPID secrets not configured' }, { status: 503 });
  }

  const supabase = supabaseAdmin();
  const { data: subRows } = await supabase
    .from('crm_master_options')
    .select('id, metadata')
    .eq('category', SUB_CAT);

  if (!subRows || subRows.length === 0) {
    return NextResponse.json({ success: true, sent: 0, note: 'no_subscribers' });
  }

  const [{ data: partnerRows }, { data: extRows }, { data: realBookings }, { data: sentRows }] = await Promise.all([
    supabase.from('crm_master_options').select('id, normalized_value, metadata').eq('category', PARTNER_CAT),
    supabase
      .from('crm_booking_extensions')
      .select('id, booking_ref, booking_date, pickup_location, drop_location, status, driver_name, vehicle_number, driver_amount, cash_collection, total_expense, advance_amount, advance_paid_by, app_tracking, driver_paid_flag')
      .limit(80),
    supabase
      .from('bookings')
      .select('id, booking_reference, pickup_address, drop_address, pickup_datetime, status, payment_status, fare_snapshots(customer_payable, token_amount, breakdown_json), fleet_assignments(vendor_commission_payout, drivers(full_name), actual_fleet(registration_number))')
      .in('status', ['pending', 'confirmed', 'assigned', 'on_trip', 'completed'])
      .order('created_at', { ascending: false })
      .limit(80),
    supabase.from('crm_master_options').select('id, normalized_value, metadata').eq('category', SENT_CAT),
  ]);

  const lastSentMap = new Map<string, { id: string; ts: number }>();
  for (const sr of sentRows || []) {
    lastSentMap.set(String(sr.normalized_value), {
      id: sr.id,
      ts: Number((sr.metadata as any)?.ts || 0),
    });
  }

  const nowMs = Date.now();
  const alarms: Array<{ key: string; title: string; body: string; minGapMs: number; url: string }> = [];

  for (const pr of partnerRows || []) {
    const m = (pr.metadata || {}) as any;
    const ref = String(m.platform_ref || pr.normalized_value || '').trim();
    if (!ref) continue;
    const st = String(m.served_status || 'upcoming').toLowerCase();
    if (['cancelled', 'not_served', 'no_show'].includes(st)) continue;
    const route = `${m.pickup || 'Pickup'} → ${m.drop || 'Drop'}`;
    const hasDriver = Boolean(String(m.driver_name || '').trim()) || Boolean(String(m.vehicle_number || '').trim());

    if (m.trip_date && !['completed', 'served'].includes(st)) {
      const timePart = String(m.trip_time || '00:00').slice(0, 5);
      const pickupMs = new Date(`${m.trip_date}T${timePart}:00+05:30`).getTime();
      if (!Number.isNaN(pickupMs)) {
        const msLeft = pickupMs - nowMs;
        // 1. 6h Upcoming Unassigned Alarm
        if (!hasDriver && msLeft > 0 && msLeft <= 6 * 60 * 60 * 1000) {
          const hrs = Math.floor(msLeft / 3600000);
          const mins = Math.floor((msLeft % 3600000) / 60000);
          alarms.push({
            key: `assign_${ref}`,
            title: `Assign Driver: ${ref} (${hrs}h ${mins}m left)`,
            body: `${route} — Driver & vehicle abhi unassigned hain.`,
            minGapMs: msLeft <= 2 * 3600000 ? 15 * 60000 : 45 * 60000,
            url: '/admin/bookings',
          });
        }
        // 2. 10+ hr Overdue Trip Completion Alarm
        if (nowMs - pickupMs >= 10 * 3600000) {
          alarms.push({
            key: `overdue10h_${ref}`,
            title: `Trip Overdue 10h+: ${ref}`,
            body: `${route} — Trip complete/served mark karein.`,
            minGapMs: 30 * 60000,
            url: '/admin/bookings',
          });
        }
      }
    }

    // 3. Pending Settlement Alarms on Completed/Served Trips
    if (['completed', 'served'].includes(st)) {
      const cost = Number(m.cost_amount || 0);
      const cash = Number(m.cash_collection || 0);
      const drvDue = Math.max(0, cost - cash);
      if (cost > 0 && drvDue > 0 && m.driver_transfer_status !== 'done') {
        alarms.push({
          key: `drvpay_${ref}`,
          title: `Driver Pay Pending: ${ref} (₹${drvDue})`,
          body: `${route} — Driver payment transfer pending hai.`,
          minGapMs: 60 * 60000,
          url: '/admin/bookings',
        });
      }
      if (m.company_recv_status !== 'received') {
        alarms.push({
          key: `linkpend_${ref}`,
          title: `Link Payout Pending: ${ref}`,
          body: `${route} — Company link payment receive status pending hai.`,
          minGapMs: 60 * 60000,
          url: '/admin/bookings',
        });
      }
      if (cost > 0 && m.partner_share_status !== 'done') {
        alarms.push({
          key: `partpend_${ref}`,
          title: `Partner Split Pending: ${ref}`,
          body: `${route} — Partner profit settlement pending hai.`,
          minGapMs: 60 * 60000,
          url: '/admin/bookings',
        });
      }
      if (m.extra_cash_settlement_status === 'pending' && cash > cost) {
        alarms.push({
          key: `extracash_${ref}`,
          title: `Extra Cash Pending: ${ref} (₹${Math.round(cash - cost)})`,
          body: `${route} — Driver se extra cash recovery pending hai.`,
          minGapMs: 60 * 60000,
          url: '/admin/bookings',
        });
      }
      if (Number(m.trip_end_extra_km_amount || 0) > 0 && m.trip_end_recovery_status !== 'received') {
        alarms.push({
          key: `tripendrec_${ref}`,
          title: `Trip-End Extra KM Recovery Pending: ${ref}`,
          body: `${route} — Extra KM recovery pending hai.`,
          minGapMs: 60 * 60000,
          url: '/admin/bookings',
        });
      }
      if (Number(m.cost_amount || 0) > Number(m.company_amount || 0) && m.partner_overpay_status !== 'received') {
        alarms.push({
          key: `overpay_${ref}`,
          title: `Partner Overpay Recovery Pending: ${ref}`,
          body: `${route} — Partner overpayment recovery pending hai.`,
          minGapMs: 60 * 60000,
          url: '/admin/bookings',
        });
      }
    }
    if (['cancelled', 'not_served'].includes(st) && Number(m.advance_amount || 0) > 0 && ['pending', 'processing', ''].includes(String(m.advance_refund_status || '').toLowerCase())) {
      alarms.push({
        key: `refund_${ref}`,
        title: `Advance Refund Pending: ${ref} (₹${Number(m.advance_amount || 0)})`,
        body: `${route} — Refund status pending hai.`,
        minGapMs: 6 * 3600000,
        url: '/admin/bookings',
      });
    }
  }

  // Cover crm_booking_extensions (Upcoming/Accepted CRM bookings)
  const seenRefs = new Set((partnerRows || []).map((pr: any) => String((pr.metadata as any)?.platform_ref || pr.normalized_value || '').trim().toUpperCase()).filter(Boolean));
  for (const ext of extRows || []) {
    const ref = String(ext.booking_ref || ext.id || '').trim();
    if (!ref || seenRefs.has(ref.toUpperCase())) continue;
    const tr = (ext.app_tracking || {}) as Record<string, any>;
    const st = String(tr.served_status || ext.status || 'upcoming').toLowerCase();
    if (['cancelled', 'not_served', 'no_show'].includes(st)) continue;
    const route = `${ext.pickup_location || 'Pickup'} → ${ext.drop_location || 'Drop'}`;
    const hasDriver = Boolean(String(ext.driver_name || '').trim()) || Boolean(String(ext.vehicle_number || '').trim());
    if (ext.booking_date && !['completed', 'served'].includes(st)) {
      const timePart = String(tr.trip_time || '00:00').slice(0, 5);
      const pickupMs = new Date(`${String(ext.booking_date).slice(0, 10)}T${timePart}:00+05:30`).getTime();
      if (!Number.isNaN(pickupMs)) {
        const msLeft = pickupMs - nowMs;
        if (!hasDriver && msLeft > 0 && msLeft <= 6 * 3600000) {
          alarms.push({
            key: `assign_${ref}`,
            title: `Assign Driver: ${ref}`,
            body: `${route} — Driver & vehicle unassigned hain.`,
            minGapMs: msLeft <= 2 * 3600000 ? 15 * 60000 : 45 * 60000,
            url: '/admin/bookings',
          });
        }
        if (nowMs - pickupMs >= 10 * 3600000) {
          alarms.push({
            key: `overdue10h_${ref}`,
            title: `Trip Overdue 10h+: ${ref}`,
            body: `${route} — Trip complete/served mark karein.`,
            minGapMs: 30 * 60000,
            url: '/admin/bookings',
          });
        }
      }
    }
    if (['completed', 'served'].includes(st) && tr.company_recv_status !== 'received') {
      alarms.push({
        key: `linkpend_${ref}`,
        title: `Link Payout Pending: ${ref}`,
        body: `${route} — Company link payment receive status pending hai.`,
        minGapMs: 60 * 60000,
        url: '/admin/bookings',
      });
    }
  }

  // Cover regular / website / converted bookings
  for (const b of realBookings || []) {
    const ref = String(b.booking_reference || '').trim();
    if (!ref) continue;
    const st = String(b.status || '').toLowerCase();
    const route = `${b.pickup_address || 'Pickup'} → ${b.drop_address || 'Drop'}`;
    const fa = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
    const faDrv = Array.isArray(fa?.drivers) ? fa.drivers[0] : fa?.drivers;
    const faFl = Array.isArray(fa?.actual_fleet) ? fa.actual_fleet[0] : fa?.actual_fleet;
    const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
    const bd = (snap?.breakdown_json || {}) as Record<string, any>;
    const hasDriver = Boolean(faDrv?.full_name || faFl?.registration_number);
    if (b.pickup_datetime && !['completed', 'cancelled', 'no_show'].includes(st)) {
      const pickupMs = new Date(b.pickup_datetime).getTime();
      if (!Number.isNaN(pickupMs)) {
        const msLeft = pickupMs - nowMs;
        if (!hasDriver && msLeft > 0 && msLeft <= 6 * 3600000) {
          alarms.push({
            key: `assign_${ref}`,
            title: `Assign Driver: ${ref}`,
            body: `${route} — Driver & cab abhi assign nahi hue hain.`,
            minGapMs: msLeft <= 2 * 3600000 ? 15 * 60000 : 45 * 60000,
            url: `/admin/bookings/${b.id}`,
          });
        }
        if (nowMs - pickupMs >= 10 * 3600000) {
          alarms.push({
            key: `overdue10h_${ref}`,
            title: `Trip Overdue 10h+: ${ref}`,
            body: `${route} — Trip complete update karein.`,
            minGapMs: 30 * 60000,
            url: `/admin/bookings/${b.id}`,
          });
        }
      }
    }
    if (st === 'completed') {
      const cost = Number(fa?.vendor_commission_payout ?? bd.vendor_amount ?? 0);
      const cash = Number(bd.driver_cash_collected ?? 0);
      const settleSt = String(bd.driver_settlement_status || '').toLowerCase();
      if ((cost > 0 || cash > 0) && Math.abs(cost - cash) > 0 && !['paid', 'received', 'settled'].includes(settleSt)) {
        alarms.push({
          key: `drvsettle_${ref}`,
          title: `${cash > cost ? 'Driver se Lena' : 'Driver ko Dena'} Pending: ${ref} (₹${Math.abs(cost - cash)})`,
          body: `${route} — Settlement status pending hai.`,
          minGapMs: 60 * 60000,
          url: `/admin/bookings/${b.id}`,
        });
      }
      if (/agam/i.test(String(bd.driver_settlement_account || '')) && settleSt === 'received' && bd.partner_to_admin_status !== 'received') {
        alarms.push({
          key: `p2a_${ref}`,
          title: `Partner → Admin Transfer Pending: ${ref}`,
          body: `${route} — Agam Chaudhary se Admin account transfer pending hai.`,
          minGapMs: 60 * 60000,
          url: `/admin/bookings/${b.id}`,
        });
      }
    }
  }

  // Admin Team Daily Balance Alarms (Zubair Rajput, Imran, Mantsha)
  for (const adminName of ['Zubair Rajput', 'Imran', 'Mantsha']) {
    const nl = adminName.toLowerCase();
    let paidOut = 0;
    let recvIn = 0;
    for (const pr of partnerRows || []) {
      const m = (pr.metadata || {}) as any;
      if (String(m.advance_payer_name || '').toLowerCase().includes(nl)) paidOut += Number(m.advance_amount || 0);
      const txList = Array.isArray(m.driver_transfers) ? m.driver_transfers : [];
      if (txList.length > 0) {
        for (const tx of txList) {
          if (String(tx?.paid_by || '').toLowerCase().includes(nl)) paidOut += Number(tx?.amount || 0);
        }
      } else if (String(m.driver_transfer_sender || '').toLowerCase().includes(nl)) {
        paidOut += Number(m.driver_transfer_amount || 0);
      }
      if (String(m.company_recv_account || '').toLowerCase().includes(nl) && m.company_recv_status === 'received') recvIn += Number(m.company_recv_amount || 0);
    }
    for (const ext of extRows || []) {
      const tr = (ext.app_tracking || {}) as Record<string, any>;
      if (String(ext.advance_paid_by || tr.advance_payer_name || '').toLowerCase().includes(nl)) paidOut += Number(ext.advance_amount || 0);
      const extTxList = Array.isArray(tr.driver_transfers) ? tr.driver_transfers : [];
      if (extTxList.length > 0) {
        for (const tx of extTxList) {
          if (String(tx?.paid_by || '').toLowerCase().includes(nl)) paidOut += Number(tx?.amount || 0);
        }
      } else if (String(tr.driver_transfer_sender || '').toLowerCase().includes(nl)) {
        paidOut += Number(tr.driver_transfer_amount || 0);
      }
      if (String(tr.company_recv_account || '').toLowerCase().includes(nl) && tr.company_recv_status === 'received') recvIn += Number(tr.company_recv_amount || 0);
    }
    const net = Math.round((recvIn - paidOut) * 100) / 100;
    if (Math.abs(net) > 0) {
      alarms.push({
        key: `adminbal_${nl.replace(/\s+/g, '_')}`,
        title: `Admin Balance: ${adminName} (${net > 0 ? 'Lena' : 'Dena'} ₹${Math.abs(net)})`,
        body: `Diya ₹${paidOut} · Liya ₹${recvIn} · Balance ₹${Math.abs(net)} ${net > 0 ? 'lena' : 'dena'} baaki hai.`,
        minGapMs: 4 * 3600000,
        url: '/admin/bookings',
      });
    }
  }

  // Send at most 12 due alarms per cron run (one-by-one tags, no summary merging)
  const due = alarms
    .filter((a) => {
      const prev = lastSentMap.get(a.key);
      return !prev || nowMs - prev.ts >= a.minGapMs;
    })
    .slice(0, 12);

  let sentCount = 0;
  for (const alarm of due) {
    for (const sr of subRows) {
      const sm = sr.metadata as any;
      if (!sm?.endpoint || !sm?.keys?.p256dh || !sm?.keys?.auth) continue;
      const res = await sendWebPush(
        { endpoint: sm.endpoint, keys: sm.keys },
        { title: alarm.title, body: alarm.body, tag: `ut-${alarm.key}`, url: alarm.url },
        pub,
        priv,
        subject
      );
      if (res.ok) sentCount++;
      else if (res.expired) await supabase.from('crm_master_options').delete().eq('id', sr.id);
    }

    const prev = lastSentMap.get(alarm.key);
    if (prev?.id) {
      await supabase
        .from('crm_master_options')
        .update({ metadata: { ts: nowMs, title: alarm.title } })
        .eq('id', prev.id);
    } else {
      await supabase.from('crm_master_options').insert({
        category: SENT_CAT,
        value: alarm.key,
        normalized_value: alarm.key,
        metadata: { ts: nowMs, title: alarm.title },
      });
    }
  }

  return NextResponse.json({
    success: true,
    checked: alarms.length,
    due: due.length,
    sent: sentCount,
    subscribers: subRows.length,
  });
}

export async function GET(req: NextRequest) {
  return runAlarms(req);
}
export async function POST(req: NextRequest) {
  return runAlarms(req);
}

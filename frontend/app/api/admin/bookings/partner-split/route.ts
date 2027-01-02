import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'finance', 'operations'];
const WRITE_ROLES = ['super_admin', 'admin', 'booking_manager', 'finance'];
const CAT = 'partner_booking_5050';

function calcTotalPenalty(obj: any): number {
  const keys = [
    'penalty_app_not_used',
    'penalty_late_pickup',
    'penalty_trip_not_ended',
    'penalty_billing_issue',
    'penalty_behaviour',
    'penalty_other',
  ];
  return Math.round(keys.reduce((s, k) => s + Math.max(0, Number(obj?.[k] || 0)), 0) * 100) / 100;
}

async function ensureCustomerSaved(
  supabase: ReturnType<typeof supabaseAdmin>,
  name?: string | null,
  phone?: string | null
) {
  try {
    const cleanName = String(name || '').trim();
    const digits = String(phone || '').replace(/\D/g, '').slice(-10);
    if (!cleanName || digits.length < 10) return;
    const { data: existing } = await supabase
      .from('customers')
      .select('id')
      .ilike('phone', `%${digits}`)
      .limit(1)
      .maybeSingle();
    if (existing?.id) return;
    await supabase.from('customers').insert({
      full_name: cleanName,
      phone: `+91${digits}`,
      customer_type: 'retail',
    });
  } catch {
    // Non-blocking auto-save
  }
}

async function syncPartnerBookingToKhata(
  supabase: ReturnType<typeof supabaseAdmin>,
  opts: {
    ref: string;
    route: string;
    tripDate: string;
    partnerName: string;
    partnerPhone: string;
    shareAmount: number;
    postedBy: string;
    commissionHeldBy: string;
    adminReceived: string;
    partnerShareStatus: string;
    partnerTransferMode: string;
    partnerTransferUtr: string;
    partnerTransferDate: string;
    partnerAdvancePaid?: number;
    breakdownNote?: string;
    legacyId?: string;
    actorId: string | null;
  }
) {
  try {
    const shareAbs = Math.abs(Math.round(Number(opts.shareAmount || 0) * 100) / 100);
    if (!opts.ref || shareAbs <= 0) return { synced: false, reason: 'zero_share' };

    const phone10 = String(opts.partnerPhone || '9005859887').replace(/\D/g, '').slice(-10);
    const safeName = String(opts.partnerName || 'Agam Chaudhary').trim().replace(/[,()%*]/g, ' ');
    let existingParty: { id: string; party_name?: string; mobile?: string } | null = null;
    if (phone10.length === 10) {
      const { data: byPhone } = await supabase
        .from('khata_parties')
        .select('id, party_name, mobile')
        .eq('mobile', phone10)
        .limit(1)
        .maybeSingle();
      existingParty = byPhone || null;
    }
    if (!existingParty && safeName) {
      const { data: byName } = await supabase
        .from('khata_parties')
        .select('id, party_name, mobile')
        .ilike('party_name', safeName)
        .limit(1)
        .maybeSingle();
      existingParty = byName || null;
    }

    let partyId = existingParty?.id;
    if (!partyId) {
      const { data: created, error: pErr } = await supabase
        .from('khata_parties')
        .insert({
          party_name: opts.partnerName || 'Agam Chaudhary',
          party_type: 'owner',
          mobile: phone10 || '9005859887',
          notes: 'Auto-created by Partner Bookings 50/50 sync',
          is_active: true,
          created_by: opts.actorId,
        })
        .select('id')
        .single();
      if (pErr || !created?.id) return { synced: false, reason: pErr?.message || 'party_create_failed' };
      partyId = created.id;
    }

    const holderIsPartner = String(opts.commissionHeldBy || '').toLowerCase().includes('agam') || String(opts.commissionHeldBy || '').toLowerCase().includes('partner');
    const isProfit = Number(opts.shareAmount || 0) >= 0;
    // If Admin holds profit -> payable to Agam (credit/jama). If Agam holds profit -> receivable from Agam (debit/udhar).
    // Loss flips the sign naturally.
    const agamOwesAdmin = isProfit ? holderIsPartner : !holderIsPartner;
    const cleanRef = String(opts.ref).trim().toUpperCase();
    const shareRef = `PB-SHARE-${cleanRef}`;
    const settleRef = `PB-SETTLE-${cleanRef}`;
    // Prevent duplicate PB-SHARE-<id> + PB-SHARE-<ref> if platform_ref was added after creation
    if (opts.legacyId) {
      const legacyClean = String(opts.legacyId).trim().toUpperCase();
      if (legacyClean && legacyClean !== cleanRef) {
        await supabase
          .from('khata_ledger_entries')
          .update({ is_reversed: true })
          .in('reference_number', [`PB-SHARE-${legacyClean}`, `PB-SETTLE-${legacyClean}`])
          .eq('is_reversed', false);
      }
    }
    const entryDateIso = opts.tripDate ? `${opts.tripDate}T12:00:00.000Z` : new Date().toISOString();
    const calcDetail = opts.breakdownNote || 'Net = Vendor + ExtraKM - Driver - TDS(1%) - Rzp - MinBal - SharedPen';
    const advPart = Math.max(0, Number(opts.partnerAdvancePaid || 0));
    const totalPayablePartner = Math.round((Number(opts.shareAmount || 0) + advPart) * 100) / 100;
    const advNote = advPart > 0 ? ` · Partner Adv: ₹${advPart} · Total Payable: ₹${totalPayablePartner}` : '';
    const desc = `[${opts.ref}] Partner 50% ${isProfit ? 'Profit' : 'Loss'} Share · ${opts.route} · ${calcDetail}${advNote} · Posted by: ${opts.postedBy || '—'} · Held by: ${opts.commissionHeldBy || 'Admin'} · Admin Recv: ${opts.adminReceived === 'received' ? 'YES' : 'NO'} · Status: ${opts.partnerShareStatus === 'done' ? 'PAID' : 'PENDING'}`;

    const sharePayload = {
      party_id: partyId,
      entry_date: entryDateIso,
      entry_type: agamOwesAdmin ? 'udhar' : 'jama',
      direction: agamOwesAdmin ? 'debit' : 'credit',
      amount: shareAbs,
      payment_mode: 'other',
      reference_number: shareRef,
      description: desc,
      is_reversed: false,
    };

    const isPaidOrReceived = opts.partnerShareStatus === 'done';

    const { data: exShareRows, error: exShareErr } = await supabase
      .from('khata_ledger_entries')
      .select('id, is_reversed')
      .eq('reference_number', shareRef)
      .order('created_at', { ascending: true })
      .limit(1);
    const exShare = exShareRows?.[0] || null;

    if (exShareErr) return { synced: false, reason: exShareErr.message };

    if (!isPaidOrReceived) {
      // Only write jama/udhar to KhataBook when payment is ACTUALLY paid or received!
      if (exShare?.id && !exShare.is_reversed) {
        await supabase
          .from('khata_ledger_entries')
          .update({ is_reversed: true })
          .eq('id', exShare.id);
      }
    } else if (exShare?.id) {
      const { error: updErr } = await supabase.from('khata_ledger_entries').update(sharePayload).eq('id', exShare.id);
      if (updErr) return { synced: false, reason: updErr.message };
    } else {
      const { error: insErr } = await supabase.from('khata_ledger_entries').insert({ ...sharePayload, created_by: opts.actorId });
      if (insErr) return { synced: false, reason: insErr.message };
    }

    const rawMode = String(opts.partnerTransferMode || 'upi').trim().toLowerCase().replace(/\s+/g, '_');
    const normalizedMode = ['cash', 'upi', 'bank_transfer', 'cheque', 'card', 'other'].includes(rawMode) ? rawMode : 'upi';

    const { data: exSettleRows } = await supabase
      .from('khata_ledger_entries')
      .select('id, is_reversed')
      .eq('reference_number', settleRef)
      .order('created_at', { ascending: true })
      .limit(1);
    const exSettle = exSettleRows?.[0] || null;

    const settleNote =
      opts.partnerShareStatus === 'done'
        ? `[${opts.ref}] ${agamOwesAdmin ? 'Partner → Admin Received' : 'Admin → Partner Paid'} (${opts.partnerTransferMode || 'UPI'})${opts.partnerTransferUtr ? ` · UTR: ${opts.partnerTransferUtr}` : ''} · ${calcDetail}${advNote}`
        : '';
    if (opts.partnerShareStatus === 'done') {
      const settlePayload = {
        party_id: partyId,
        entry_date: opts.partnerTransferDate ? `${opts.partnerTransferDate}T12:00:00.000Z` : new Date().toISOString(),
        entry_type: agamOwesAdmin ? 'payment_received' : 'payment_made',
        direction: agamOwesAdmin ? 'credit' : 'debit',
        amount: shareAbs,
        payment_mode: normalizedMode,
        reference_number: settleRef,
        description: settleNote,
        is_reversed: false,
      };
      if (exSettle?.id) {
        const { error: sUpdErr } = await supabase.from('khata_ledger_entries').update(settlePayload).eq('id', exSettle.id);
        if (sUpdErr) return { synced: false, reason: sUpdErr.message };
      } else {
        const { error: sInsErr } = await supabase.from('khata_ledger_entries').insert({ ...settlePayload, created_by: opts.actorId });
        if (sInsErr) return { synced: false, reason: sInsErr.message };
      }
    } else if (exSettle?.id && !exSettle.is_reversed) {
      await supabase
        .from('khata_ledger_entries')
        .update({ is_reversed: true })
        .eq('id', exSettle.id);
    }

    return { synced: true, party_id: partyId };
  } catch (err: unknown) {
    return { synced: false, reason: err instanceof Error ? err.message : 'sync_error' };
  }
}

async function syncDriverWarningToDb(
  supabase: ReturnType<typeof supabaseAdmin>,
  opts: {
    driverPhone?: string | null;
    driverName?: string | null;
    bookingRef: string;
    tripDate?: string | null;
    flagged: boolean;
    reason?: string | null;
    penaltyAmount?: number;
  }
) {
  try {
    const phone10 = String(opts.driverPhone || '').replace(/\D/g, '').slice(-10);
    const rawPhone = String(opts.driverPhone || phone10).trim();
    const ref = String(opts.bookingRef || '').trim();
    if (!phone10 || phone10.length < 10 || !ref) return;
    const { data: ex } = await supabase
      .from('crm_driver_warnings')
      .select('id')
      .eq('normalized_phone', phone10)
      .eq('booking_ref', ref)
      .limit(1)
      .maybeSingle();
    const totalPen = Math.max(0, Number(opts.penaltyAmount || 0));
    if (!opts.flagged && totalPen <= 0) {
      if (ex?.id) {
        await supabase.from('crm_driver_warnings').update({ resolved: true }).eq('id', ex.id);
      }
      return;
    }
    const reasonText = [
      String(opts.reason || '').trim(),
      totalPen > 0 && !String(opts.reason || '').includes(String(totalPen)) ? `Penalty: ₹${totalPen}` : '',
    ].filter(Boolean).join(' · ') || 'Penalty / Warning flagged on booking';
    const payload = {
      normalized_phone: phone10,
      driver_phone: rawPhone || phone10,
      driver_name: String(opts.driverName || 'Unknown Driver').trim() || 'Unknown Driver',
      booking_ref: ref,
      trip_date: String(opts.tripDate || new Date().toISOString()).slice(0, 10),
      reason: reasonText,
      penalty_amount: totalPen,
      severity: totalPen >= 1000 ? 'critical' : totalPen > 0 ? 'warning' : 'info',
      resolved: false,
    };
    if (ex?.id) {
      await supabase.from('crm_driver_warnings').update(payload).eq('id', ex.id);
    } else {
      await supabase.from('crm_driver_warnings').insert(payload);
    }
  } catch (err: unknown) {
    console.warn('[DRIVER_WARNING_SYNC]', err instanceof Error ? err.message : err);
  }
}

async function syncLinkPayoutToKhata(
  supabase: ReturnType<typeof supabaseAdmin>,
  opts: {
    ref: string;
    route: string;
    status: string;
    amount: number;
    accountName: string;
    utr: string;
    recvDate: string;
    legacyId?: string;
    actorId: string | null;
  }
) {
  try {
    const cleanRef = String(opts.ref || '').trim().toUpperCase();
    if (!cleanRef) return;
    const linkRef = `PB-LINK-${cleanRef}`;
    if (opts.legacyId) {
      const legacyClean = String(opts.legacyId).trim().toUpperCase();
      if (legacyClean && legacyClean !== cleanRef) {
        await supabase
          .from('khata_ledger_entries')
          .update({ is_reversed: true })
          .eq('reference_number', `PB-LINK-${legacyClean}`)
          .eq('is_reversed', false);
      }
    }
    const { data: exRows } = await supabase
      .from('khata_ledger_entries')
      .select('id, is_reversed')
      .eq('reference_number', linkRef)
      .order('created_at', { ascending: true })
      .limit(1);
    const ex = exRows?.[0] || null;

    if (opts.status !== 'received' || !(opts.amount > 0)) {
      if (ex?.id && !ex.is_reversed) {
        await supabase.from('khata_ledger_entries').update({ is_reversed: true }).eq('id', ex.id);
      }
      return;
    }

    const partyName = String(opts.accountName || 'Admin (Urgent Taxis)').trim();
    const firstToken = /zubair/i.test(partyName)
      ? 'zubair'
      : /imran/i.test(partyName)
      ? 'imran'
      : /mantsha/i.test(partyName)
      ? 'mantsha'
      : /agam/i.test(partyName)
      ? 'agam'
      : /yunus/i.test(partyName)
      ? 'yunus'
      : /abrar/i.test(partyName)
      ? 'abrar'
      : '';
    let partyId: string | null = null;
    if (firstToken) {
      const { data: tokenMatches } = await supabase
        .from('khata_parties')
        .select('id, party_name, mobile')
        .ilike('party_name', `%${firstToken}%`)
        .limit(10);
      const preferred =
        (tokenMatches || []).find((p: any) => !/^0{6,}/.test(String(p.mobile || ''))) ||
        (tokenMatches || [])[0];
      if (preferred?.id) partyId = preferred.id;
    }
    if (!partyId) {
      const { data: foundParties } = await supabase
        .from('khata_parties')
        .select('id')
        .ilike('party_name', partyName)
        .limit(1);
      if (foundParties?.[0]?.id) partyId = foundParties[0].id;
    }
    if (!partyId) {
      const { data: created, error: partyErr } = await supabase
        .from('khata_parties')
        .insert({
          party_name: partyName,
          party_type: 'other',
          mobile: /imran/i.test(partyName) ? '0000000001' : /zubair/i.test(partyName) ? '0000000002' : /mantsha/i.test(partyName) ? '0000000003' : '0000000000',
          notes: 'Auto-created for Link Payout receipts',
          opening_balance: 0,
        })
        .select('id')
        .single();
      if (partyErr) {
        console.warn('[KHATA_LINK_SYNC] party insert failed:', partyErr.message);
        return { synced: false, reason: partyErr.message };
      }
      partyId = created?.id || null;
    }
    if (!partyId) return { synced: false, reason: 'party_not_found' };

    // PERMANENT LOCKED RULE: Booking Link Payout received into Party's bank/UPI account
    // counts as "Received (Usne Receive Kiya)" / "Maine Diya" (direction: 'debit', entry_type: 'payment_received') —
    // the party holds company money owed back to Admin.
    // Expenses (EXP-*) & Driver payments made by the party count as 'credit', 'payment_made' (Admin ko Mila).
    const payload = {
      party_id: partyId,
      entry_date: opts.recvDate ? `${opts.recvDate}T12:00:00.000Z` : new Date().toISOString(),
      entry_type: 'payment_received',
      direction: 'debit',
      amount: Math.round(opts.amount * 100) / 100,
      payment_mode: 'bank_transfer',
      reference_number: linkRef,
      description: `[${cleanRef}] Link Payout Received → ${partyName} · ${opts.route}${opts.utr ? ` · UTR: ${opts.utr}` : ''}`,
      is_reversed: false,
    };

    let ledgerEntryId: string | null = ex?.id || null;
    if (ex?.id) {
      const { error: uErr } = await supabase.from('khata_ledger_entries').update(payload).eq('id', ex.id);
      if (uErr) {
        console.warn('[KHATA_LINK_SYNC] update failed:', uErr.message);
        return { synced: false, reason: uErr.message };
      }
    } else {
      const { data: ins, error: iErr } = await supabase.from('khata_ledger_entries').insert({ ...payload, created_by: opts.actorId }).select('id').single();
      if (iErr) {
        console.warn('[KHATA_LINK_SYNC] insert failed:', iErr.message);
        return { synced: false, reason: iErr.message };
      }
      ledgerEntryId = ins?.id || null;
    }
    if (ledgerEntryId) {
      await supabase.from('crm_master_options').upsert(
        {
          category: 'khata_ledger_meta',
          value: String(ledgerEntryId),
          normalized_value: String(ledgerEntryId),
          metadata: {
            link_type: 'booking',
            link_reference: cleanRef,
            payment_status: 'paid',
            reminder_date: '',
            attachment_name: '',
            attachment_url: '',
          },
        },
        { onConflict: 'category,normalized_value' }
      );
    }
    return { synced: true, party_id: partyId };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('[KHATA_LINK_SYNC] error:', msg);
    return { synced: false, reason: msg };
  }
}

function calcServerNetProfit(opts: {
  companyAmount: number;
  costAmount: number;
  extraKmAmt?: number;
  tdsEnabled?: boolean;
  tdsAmount?: number | string | null;
  razorpayFee?: number | string | null;
  companyRecvStatus?: string | null;
  minBalDeduction?: number | string | null;
  noShowReceived?: number;
  noShowAmount?: number;
  penaltyBorneBy?: string;
  totalPenalty?: number;
  isCancelled?: boolean;
  cancelPenAmt?: number;
  driverName?: string | null;
}): number {
  if (opts.isCancelled) return -Math.max(0, Number(opts.cancelPenAmt || 0));
  const vendor = Math.max(0, Number(opts.companyAmount || 0));
  const cost = Math.max(0, Number(opts.costAmount || 0));
  if (cost <= 0) return 0; // Never count profit until driver cost > 0
  if (opts.driverName !== undefined && !String(opts.driverName || '').trim()) return 0;
  const extraKm = Math.max(0, Number(opts.extraKmAmt || 0));
  const finalVendor = vendor + extraKm;
  const tds =
    opts.tdsEnabled === false
      ? 0
      : opts.tdsAmount !== undefined && opts.tdsAmount !== null && String(opts.tdsAmount) !== '' && Number(opts.tdsAmount) > 0
        ? Math.max(0, Number(opts.tdsAmount))
        : Math.round(finalVendor * 0.01);
  // Match UI: Razorpay fee only applies when Link payout is actually received
  const rzp =
    opts.companyRecvStatus && opts.companyRecvStatus !== 'received' && opts.companyRecvStatus !== 'link_received'
      ? 0
      : Math.max(0, Number(opts.razorpayFee !== undefined && opts.razorpayFee !== null && String(opts.razorpayFee) !== '' ? opts.razorpayFee : 4));
  const minDed = Math.max(0, Number(opts.minBalDeduction || 0));
  const nsNet = Math.max(0, Number(opts.noShowReceived || 0)) - Math.max(0, Number(opts.noShowAmount || 0));
  const sharedPen = opts.penaltyBorneBy === 'shared' ? Math.max(0, Number(opts.totalPenalty || 0)) : 0;
  return Math.round((finalVendor - cost - tds - rzp - minDed + nsNet - sharedPen) * 100) / 100;
}

function buildProfitBreakdownText(opts: {
  companyAmount: number;
  costAmount: number;
  extraKmAmt?: number;
  tdsEnabled?: boolean;
  tdsAmount?: number | string | null;
  razorpayFee?: number | string | null;
  companyRecvStatus?: string | null;
  minBalDeduction?: number | string | null;
  penaltyBorneBy?: string;
  totalPenalty?: number;
}): string {
  const vendor = Math.max(0, Number(opts.companyAmount || 0));
  const extraKm = Math.max(0, Number(opts.extraKmAmt || 0));
  const finalVendor = vendor + extraKm;
  const tds =
    opts.tdsEnabled === false
      ? 0
      : Number(opts.tdsAmount) > 0
        ? Math.max(0, Number(opts.tdsAmount))
        : Math.round(finalVendor * 0.01);
  const rzp =
    opts.companyRecvStatus && opts.companyRecvStatus !== 'received' && opts.companyRecvStatus !== 'link_received'
      ? 0
      : Math.max(0, Number(opts.razorpayFee !== undefined && opts.razorpayFee !== null && String(opts.razorpayFee) !== '' ? opts.razorpayFee : 4));
  const minDed = Math.max(0, Number(opts.minBalDeduction || 0));
  const sharedPen = opts.penaltyBorneBy === 'shared' ? Math.max(0, Number(opts.totalPenalty || 0)) : 0;
  return `Net = Vendor(₹${finalVendor}) - Driver(₹${Math.max(0, Number(opts.costAmount || 0))}) - TDS(₹${tds}) - Rzp(₹${rzp})${minDed > 0 ? ` - MinBal(₹${minDed})` : ''}${sharedPen > 0 ? ` - SharedPen(₹${sharedPen})` : ''}`;
}

function sumProfit(rows: any[]): number {
  return Math.round(rows.reduce((s, r) => s + Number(r.profit_loss || 0), 0) * 100) / 100;
}

const HISTORY_IGNORED_KEYS = new Set([
  'id',
  'created_at',
  'updated_at',
  'updated_by',
  'created_by',
  'edit_history',
  'company_recv_wallet_history',
  'addons',
  'stops',
  'source',
  'khataSync',
]);

function computeEditDiff(
  prev: Record<string, any>,
  next: Record<string, any>
): Array<{ field: string; from: string; to: string }> {
  const changes: Array<{ field: string; from: string; to: string }> = [];
  const keys = new Set([...Object.keys(prev || {}), ...Object.keys(next || {})]);
  for (const k of keys) {
    if (HISTORY_IGNORED_KEYS.has(k)) continue;
    const rawFrom = prev?.[k];
    const rawTo = next?.[k];
    const strFrom = rawFrom === undefined || rawFrom === null ? '' : String(rawFrom).trim();
    const strTo = rawTo === undefined || rawTo === null ? '' : String(rawTo).trim();
    if (strFrom === strTo) continue;
    // Ignore numeric string vs number equivalence like "0" vs 0
    if (strFrom !== '' && strTo !== '' && !Number.isNaN(Number(strFrom)) && !Number.isNaN(Number(strTo)) && Number(strFrom) === Number(strTo)) {
      continue;
    }
    changes.push({
      field: k.replace(/_/g, ' '),
      from: strFrom || '—',
      to: strTo || '—',
    });
  }
  return changes;
}

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = supabaseAdmin();
  const { data, error } = await supabase
    .from('crm_master_options')
    .select('normalized_value, metadata, created_at')
    .eq('category', CAT)
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }

  const partnerEntries = (data || []).map((r: any) => ({
    id: r.normalized_value,
    source: 'partner_split',
    ...(r.metadata || {}),
    created_at: r.created_at,
  }));

  // Also include Upcoming / Accepted & Agam-referred entries from crm_booking_extensions
  // so entries created in Upcoming Bookings (e.g. UT-CRM-444196) appear automatically.
  const existingRefs = new Set(
    partnerEntries
      .map((e: any) => String(e.platform_ref || '').trim().toUpperCase())
      .filter(Boolean)
  );
  const { data: extRows } = await supabase
    .from('crm_booking_extensions')
    .select('*')
    .or('booking_category.eq.upcoming,referrer_phone.eq.9005859887,referrer_name.ilike.%agam%')
    .order('created_at', { ascending: false })
    .limit(100);

  const upcomingEntries = (extRows || [])
    .filter((ext: any) => {
      const ref = String(ext.booking_ref || '').trim().toUpperCase();
      return !ref || !existingRefs.has(ref);
    })
    .map((ext: any) => {
      const appTracking = (ext.app_tracking || {}) as Record<string, any>;
      const companyAmount = Number(ext.my_amount || ext.total_booking_amount || 0);
      const costAmount = Number(ext.driver_amount || 0) + Number(ext.total_expense || 0);
      const extServed = appTracking.served_status || (ext.status === 'completed' ? 'served' : ext.status === 'no_show' ? 'no_show' : ext.status === 'cancelled' ? 'cancelled' : 'upcoming');
      const extIsCancelled = ['cancelled', 'not_served'].includes(String(extServed).toLowerCase());
      const extCancelPen =
        appTracking.cancelled_by === 'our_side' && appTracking.cancellation_penalty_status !== 'waived'
          ? Math.max(0, Number(appTracking.cancellation_penalty || 0))
          : 0;
      const extPenaltyPre = Number(ext.total_penalty || 0) || calcTotalPenalty({
        penalty_app_not_used: Number(appTracking.app_not_used_penalty || 0),
        penalty_late_pickup: Number(appTracking.late_penalty || 0),
        penalty_trip_not_ended: Number(appTracking.trip_not_ended_penalty || 0),
        penalty_billing_issue: Number(appTracking.billing_penalty || 0),
        penalty_behaviour: Number(appTracking.behaviour_penalty || 0) + Number(appTracking.feedback_penalty || 0),
        penalty_other: Number(appTracking.other_penalty || 0),
      });
      const profitLoss = calcServerNetProfit({
        companyAmount,
        costAmount,
        extraKmAmt: Number(appTracking.company_recv_extra_km_amt || 0),
        tdsEnabled: appTracking.company_recv_tds_enabled !== false,
        tdsAmount: appTracking.company_recv_tds_amount,
        razorpayFee: appTracking.company_recv_razorpay_fee,
        companyRecvStatus: appTracking.company_recv_status || 'awaiting_mail',
        minBalDeduction: appTracking.company_recv_min_balance_deduction,
        noShowReceived: Math.max(0, Number(appTracking.no_show_received || 0)),
        noShowAmount: Math.max(0, Number(appTracking.no_show_amount || 0)),
        penaltyBorneBy: appTracking.penalty_borne_by === 'shared' ? 'shared' : 'driver',
        totalPenalty: extPenaltyPre,
        isCancelled: extIsCancelled,
        cancelPenAmt: extCancelPen,
        driverName: ext.driver_name || '',
      });
      const shareEach = Math.round((profitLoss / 2) * 100) / 100;
      const receivedAmount = ext.payment_received_from_platform
        ? companyAmount
        : Math.max(0, Number(ext.collection_amount || 0));
      const pendingAmount = Math.max(0, Math.round((companyAmount - receivedAmount) * 100) / 100);
      const payStatus =
        companyAmount > 0 && pendingAmount <= 0
          ? 'received'
          : receivedAmount > 0
            ? 'partial'
            : 'pending';
      const penaltyAppNotUsed = Number(appTracking.app_not_used_penalty || 0);
      const penaltyLatePickup = Number(appTracking.late_penalty || 0);
      const penaltyTripNotEnded = Number(appTracking.trip_not_ended_penalty || 0);
      const penaltyBillingIssue = Number(appTracking.billing_penalty || 0);
      const penaltyBehaviour = Number(appTracking.behaviour_penalty || 0) + Number(appTracking.feedback_penalty || 0);
      const penaltyOther = Number(appTracking.other_penalty || 0);
      const noShowAmount = Math.max(0, Number(appTracking.no_show_amount || 0));
      const noShowReceived = Math.max(0, Number(appTracking.no_show_received || 0));
      const noShowPaidBy = String(appTracking.no_show_paid_by || '').trim();
      const totalPenalty = Number(ext.total_penalty || 0) || calcTotalPenalty({
        penalty_app_not_used: penaltyAppNotUsed,
        penalty_late_pickup: penaltyLatePickup,
        penalty_trip_not_ended: penaltyTripNotEnded,
        penalty_billing_issue: penaltyBillingIssue,
        penalty_behaviour: penaltyBehaviour,
        penalty_other: penaltyOther,
      });
      return {
        id: ext.id,
        source: 'crm_upcoming',
        booking_category: ext.booking_category || 'upcoming',
        served_status: appTracking.served_status || (ext.status === 'completed' ? 'served' : ext.status === 'no_show' ? 'no_show' : ext.status === 'cancelled' ? 'cancelled' : 'upcoming'),
        partner_name: ext.referrer_name || 'Agam Chaudhary',
        partner_phone: ext.referrer_phone || '9005859887',
        platform: ext.platform_name || 'Savaari',
        platform_ref: ext.booking_ref || '',
        trip_type: String(appTracking.trip_type || 'one_way').trim(),
        vehicle_category: String(appTracking.vehicle_category || ext.vehicle_category || 'Sedan').trim(),
        assigned_vehicle_category: String(appTracking.assigned_vehicle_category || '').trim(),
        accept_date: String(appTracking.accept_date || ext.accepted_date || '').trim(),
        trip_date: String(ext.booking_date || ext.accepted_date || ext.created_at || '').slice(0, 10),
        trip_time: String(appTracking.trip_time || '').trim(),
        return_date: String(appTracking.return_date || '').trim(),
        return_time: String(appTracking.return_time || '').trim(),
        rental_package: String(appTracking.rental_package || '').trim(),
        stops: Array.isArray(appTracking.stops) ? appTracking.stops : [],
        km_limit: String(appTracking.km_limit ?? '').trim(),
        extra_km_rate: String(appTracking.extra_km_rate ?? '').trim(),
        addons: Array.isArray(appTracking.addons) ? appTracking.addons : [],
        pickup: ext.pickup_location || '',
        drop: ext.drop_location || '',
        exact_pickup_address: String(appTracking.exact_pickup_address || '').trim(),
        exact_drop_address: String(appTracking.exact_drop_address || '').trim(),
        source_panel_name: String(appTracking.source_panel_name || ext.savaari_panel_name || '').trim(),
        driver_id: ext.driver_id || '',
        driver_name: ext.driver_name || '',
        driver_phone: ext.driver_phone || '',
        fleet_id: ext.vehicle_id || '',
        vehicle_number: ext.vehicle_number || '',
        vehicle_brand_model: [ext.vehicle_brand, ext.vehicle_model].filter(Boolean).join(' ') || ext.vehicle_category || '',
        vehicle_fuel_type: ext.fuel_type || '',
        driver_transfer_status: appTracking.driver_transfer_status || (ext.driver_paid_flag ? 'done' : 'pending'),
        driver_transfer_mode: appTracking.driver_transfer_mode || 'UPI',
        driver_transfer_amount: Number(appTracking.driver_transfer_amount || 0),
        driver_transfer_sender: appTracking.driver_transfer_sender || '',
        driver_transfer_utr: appTracking.driver_transfer_utr || '',
        driver_transfer_date: appTracking.driver_transfer_date || '',
        driver_transfer_proof_url: appTracking.driver_transfer_proof_url || '',
        driver_transfers: Array.isArray(appTracking.driver_transfers) ? appTracking.driver_transfers : [],
        posted_by_name: appTracking.posted_by_name || '',
        commission_received_by: appTracking.commission_received_by || 'Admin (Urgent Taxis)',
        profit_received_by_admin: appTracking.profit_received_by_admin || (ext.payment_received_from_platform ? 'received' : 'pending'),
        partner_received_from_amount: Number(appTracking.partner_received_from_amount || 0),
        partner_received_from_mode: appTracking.partner_received_from_mode || 'UPI',
        partner_received_from_utr: appTracking.partner_received_from_utr || '',
        partner_received_from_proof_url: appTracking.partner_received_from_proof_url || '',
        partner_share_status: appTracking.partner_share_status || 'pending',
        partner_transfer_mode: appTracking.partner_transfer_mode || 'UPI',
        partner_transfer_utr: appTracking.partner_transfer_utr || '',
        partner_transfer_date: appTracking.partner_transfer_date || '',
        partner_payment_proof_url: appTracking.partner_payment_proof_url || '',
        extra_cash_settlement_status: appTracking.extra_cash_settlement_status || 'pending',
        extra_cash_settlement_utr: appTracking.extra_cash_settlement_utr || '',
        extra_cash_settlement_proof_url: appTracking.extra_cash_settlement_proof_url || '',
        advance_utr: appTracking.advance_utr || '',
        advance_proof_url: appTracking.advance_proof_url || '',
        advance_refund_status: appTracking.advance_refund_status || 'not_applicable',
        advance_refund_to: appTracking.advance_refund_to || '',
        advance_refund_utr: appTracking.advance_refund_utr || '',
        advance_refund_date: appTracking.advance_refund_date || '',
        advance_refund_expected_days: String(appTracking.advance_refund_expected_days ?? '5'),
        advance_refund_processed_date: appTracking.advance_refund_processed_date || '',
        advance_refund_expected_date: appTracking.advance_refund_expected_date || '',
        advance_refund_source_method: appTracking.advance_refund_source_method || '',
        trip_end_extra_km: String(appTracking.trip_end_extra_km ?? ''),
        trip_end_extra_km_amount: String(appTracking.trip_end_extra_km_amount ?? ''),
        trip_end_new_cash_collect: String(appTracking.trip_end_new_cash_collect ?? ''),
        trip_end_recovery_status: appTracking.trip_end_recovery_status || 'pending',
        trip_end_recovery_mode: appTracking.trip_end_recovery_mode || 'UPI',
        trip_end_recovery_utr: appTracking.trip_end_recovery_utr || '',
        trip_end_recovery_date: appTracking.trip_end_recovery_date || '',
        trip_end_recovery_proof_url: appTracking.trip_end_recovery_proof_url || '',
        trip_end_extra_km_na: Boolean(appTracking.trip_end_extra_km_na),
        driver_balance_waived: Boolean(appTracking.driver_balance_waived),
        driver_penalty_recovery_status: String(appTracking.driver_penalty_recovery_status || 'pending'),
        driver_warning_flag: Boolean(appTracking.driver_warning_flag),
        driver_warning_note: String(appTracking.driver_warning_note || ''),
        partner_qr_url: String(appTracking.partner_qr_url || ''),
        partner_overpay_status: String(appTracking.partner_overpay_status || 'pending'),
        partner_overpay_utr: String(appTracking.partner_overpay_utr || ''),
        partner_overpay_date: String(appTracking.partner_overpay_date || ''),
        partner_overpay_proof_url: String(appTracking.partner_overpay_proof_url || ''),
        cancelled_by: appTracking.cancelled_by || 'customer',
        cancelled_reason: appTracking.cancelled_reason || '',
        cancellation_penalty: Number(appTracking.cancellation_penalty || 0),
        cancellation_penalty_status: appTracking.cancellation_penalty_status || 'active',
        cancellation_penalty_remarks: appTracking.cancellation_penalty_remarks || '',
        no_show_app_started_on_time: appTracking.no_show_app_started_on_time || '',
        no_show_reached_on_time: appTracking.no_show_reached_on_time || '',
        no_show_marked_on_app: appTracking.no_show_marked_on_app || '',
        company_recv_status: appTracking.company_recv_status === 'link_received' ? 'received' : (appTracking.company_recv_status || 'awaiting_mail'),
        company_recv_amount: String(appTracking.company_recv_amount ?? ''),
        company_recv_expected_date: appTracking.company_recv_expected_date || '',
        company_recv_expected_time: appTracking.company_recv_expected_time || '',
        company_recv_link: appTracking.company_recv_link || '',
        company_recv_link_proof_url: appTracking.company_recv_link_proof_url || '',
        company_recv_proof_url: appTracking.company_recv_proof_url || '',
        company_recv_tds_enabled: appTracking.company_recv_tds_enabled !== false,
        company_recv_tds_amount: String(appTracking.company_recv_tds_amount ?? ''),
        company_recv_extra_km_amt: String(appTracking.company_recv_extra_km_amt ?? ''),
        company_recv_min_balance_deduction: String(appTracking.company_recv_min_balance_deduction ?? '0'),
        company_recv_non_deposit_balance: String(appTracking.company_recv_non_deposit_balance ?? ''),
        company_recv_link_expiry: appTracking.company_recv_link_expiry || '',
        company_recv_razorpay_fee: String(appTracking.company_recv_razorpay_fee ?? '4'),
        company_recv_wallet_amount: String(appTracking.company_recv_wallet_amount ?? ''),
        company_recv_wallet_reason: appTracking.company_recv_wallet_reason || '',
        company_recv_wallet_proof_url: appTracking.company_recv_wallet_proof_url || '',
        company_recv_wallet_history: Array.isArray(appTracking.company_recv_wallet_history) ? appTracking.company_recv_wallet_history : [],
        company_recv_account: appTracking.company_recv_account || '',
        company_recv_account_detail: appTracking.company_recv_account_detail || '',
        company_recv_utr: appTracking.company_recv_utr || '',
        company_recv_date: appTracking.company_recv_date || '',
        company_recv_time: appTracking.company_recv_time || '',
        company_amount: companyAmount,
        total_booking_amount: Number(ext.total_booking_amount || 0),
        cash_collection: Number(ext.cash_collection || 0),
        booking_source: ext.platform_name || 'Savaari',
        done_platform: appTracking.done_platform || '',
        done_by_name: appTracking.done_by_name || appTracking.posted_by_name || '',
        done_by_phone: appTracking.done_by_phone || '',
        group_name: appTracking.group_name || ext.savaari_panel_name || '',
        customer_name: ext.customer_name || '',
        customer_phone: ext.customer_phone || '',
        advance_amount: Number(ext.advance_amount || 0),
        advance_payment_mode: ext.advance_mode || 'UPI',
        advance_payer_name: ext.advance_paid_by || '',
        penalty_borne_by: appTracking.penalty_borne_by || 'driver',
        penalty_app_not_used: penaltyAppNotUsed,
        penalty_late_pickup: penaltyLatePickup,
        penalty_trip_not_ended: penaltyTripNotEnded,
        penalty_billing_issue: penaltyBillingIssue,
        penalty_behaviour: penaltyBehaviour,
        penalty_other: penaltyOther,
        penalty_notes: appTracking.penalty_notes || '',
        total_penalty: totalPenalty,
        no_show_amount: noShowAmount,
        no_show_received: noShowReceived,
        no_show_paid_by: noShowPaidBy,
        cost_amount: costAmount,
        profit_loss: profitLoss,
        urgent_taxis_share: shareEach,
        partner_share: shareEach,
        received_amount: receivedAmount,
        pending_amount: pendingAmount,
        platform_payment_status: payStatus,
        utr_reference: String(ext.notes || '').match(/UTR:\s*([A-Za-z0-9-]+)/i)?.[1] || '',
        edit_history: Array.isArray(appTracking.edit_history) ? appTracking.edit_history : [],
        notes: ext.notes || '',
        created_at: ext.created_at,
      };
    });

  const entries = [...upcomingEntries, ...partnerEntries];

  // Use Asia/Kolkata (IST) for Today date matching
  const now = new Date();
  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
  const weekAgoMs = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  const monthPrefix = todayStr.slice(0, 7);

  const isCancelledE = (e: any) => ['cancelled', 'not_served'].includes(String(e.served_status || '').toLowerCase());
  const isNoShowE = (e: any) => String(e.served_status || '').toLowerCase() === 'no_show';
  const getCancelPen = (e: any) =>
    isCancelledE(e) && e.cancelled_by === 'our_side' && e.cancellation_penalty_status !== 'waived'
      ? Math.max(0, Number(e.cancellation_penalty || 0))
      : 0;
  const getSharedPen = (e: any) =>
    String(e.penalty_borne_by || 'driver').toLowerCase() === 'shared'
      ? Math.max(0, Number(e.total_penalty || 0))
      : 0;
  const isCompletedE = (e: any) => ['completed', 'served'].includes(String(e.served_status || '').toLowerCase());
  const rowProfit = (e: any) => {
    if (isCancelledE(e)) return 0;
    const nsDiff = Number(e.no_show_received || 0) - Number(e.no_show_amount || 0);
    if (isNoShowE(e)) return nsDiff > 0 ? nsDiff : 0;
    const costAmt = Number(e.cost_amount || 0);
    if (!isCompletedE(e) || costAmt <= 0 || !String(e.driver_name || '').trim()) return 0;
    const net = calcServerNetProfit({
      companyAmount: Number(e.company_amount || 0),
      costAmount: costAmt,
      extraKmAmt: Number(e.company_recv_extra_km_amt || 0),
      tdsEnabled: e.company_recv_tds_enabled !== false,
      tdsAmount: e.company_recv_tds_amount,
      razorpayFee: e.company_recv_razorpay_fee,
      companyRecvStatus: e.company_recv_status || 'awaiting_mail',
      minBalDeduction: e.company_recv_min_balance_deduction,
      noShowReceived: 0,
      noShowAmount: 0,
      penaltyBorneBy: 'driver',
      totalPenalty: 0,
      driverName: e.driver_name || '',
    });
    return (net > 0 ? net : 0) + (nsDiff > 0 ? nsDiff : 0);
  };
  const rowLoss = (e: any) => {
    if (isCancelledE(e)) {
      return String(e.cancellation_penalty_status || 'active').toLowerCase() !== 'waived'
        ? Math.max(0, Number(e.cancellation_penalty || 0))
        : 0;
    }
    const nsDiff = Number(e.no_show_received || 0) - Number(e.no_show_amount || 0);
    if (isNoShowE(e)) return nsDiff < 0 ? Math.abs(nsDiff) : 0;
    const costAmt = Number(e.cost_amount || 0);
    const penAmt = Math.max(0, Number(e.total_penalty || 0));
    if (!isCompletedE(e) || costAmt <= 0 || !String(e.driver_name || '').trim()) return penAmt;
    const net = calcServerNetProfit({
      companyAmount: Number(e.company_amount || 0),
      costAmount: costAmt,
      extraKmAmt: Number(e.company_recv_extra_km_amt || 0),
      tdsEnabled: e.company_recv_tds_enabled !== false,
      tdsAmount: e.company_recv_tds_amount,
      razorpayFee: e.company_recv_razorpay_fee,
      companyRecvStatus: e.company_recv_status || 'awaiting_mail',
      minBalDeduction: e.company_recv_min_balance_deduction,
      noShowReceived: 0,
      noShowAmount: 0,
      penaltyBorneBy: 'driver',
      totalPenalty: 0,
      driverName: e.driver_name || '',
    });
    const fareLoss = net < 0 ? Math.abs(net) : 0;
    const nsLoss = nsDiff < 0 ? Math.abs(nsDiff) : 0;
    return fareLoss + penAmt + nsLoss;
  };
  const sumFn = (rows: any[], fn: (r: any) => number) =>
    Math.round(rows.reduce((s, r) => s + fn(r), 0) * 100) / 100;

  const todayRows = entries.filter((e: any) => String(e.trip_date || e.created_at || '').slice(0, 10) === todayStr);
  const weekRows = entries.filter((e: any) => new Date(e.trip_date || e.created_at).getTime() >= weekAgoMs);
  const monthRows = entries.filter((e: any) => String(e.trip_date || e.created_at || '').slice(0, 7) === monthPrefix);

  const grossProfit = sumFn(entries, rowProfit);
  const totalLoss = sumFn(entries, rowLoss);
  const totalPenaltySum = sumFn(entries, (e: any) => Number(e.total_penalty || 0) + getCancelPen(e));
  const totalNoShowSum = sumFn(entries, (e: any) => {
    const nsDiff = Number(e.no_show_received || 0) - Number(e.no_show_amount || 0);
    return nsDiff < 0 ? Math.abs(nsDiff) : 0;
  });
  const netProfit = Math.round((grossProfit - totalLoss) * 100) / 100;
  const totalPendingPlatform = Math.round(
    entries
      .filter((e: any) => !isCancelledE(e) && !isNoShowE(e))
      .reduce((s: number, e: any) => s + Number(e.pending_amount || 0), 0) * 100
  ) / 100;

  return NextResponse.json({
    success: true,
    entries,
    summary: {
      total_bookings: entries.length,
      today_profit: sumFn(todayRows, rowProfit),
      today_loss: sumFn(todayRows, rowLoss),
      week_profit: sumFn(weekRows, rowProfit),
      week_loss: sumFn(weekRows, rowLoss),
      month_profit: sumFn(monthRows, rowProfit),
      month_loss: sumFn(monthRows, rowLoss),
      gross_profit: grossProfit,
      total_loss: totalLoss,
      total_penalty: totalPenaltySum,
      total_no_show: totalNoShowSum,
      total_profit: netProfit,
      urgent_taxis_share: Math.round((netProfit / 2) * 100) / 100,
      partner_share: Math.round((netProfit / 2) * 100) / 100,
      total_pending_platform: totalPendingPlatform,
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();

    // One-click safe KhataBook reconciliation: soft-reverse any unpaid/pending PB-SHARE/PB-SETTLE rows
    if (body?.action === 'reconcile_khata') {
      const supabase = supabaseAdmin();
      const { data: extRows } = await supabase
        .from('crm_booking_extensions')
        .select('id, booking_ref, app_tracking');
      const { data: optRows } = await supabase
        .from('crm_master_options')
        .select('id, normalized_value, metadata')
        .eq('category', CAT);

      const paidRefSet = new Set<string>();
      for (const row of extRows || []) {
        const tr: any = (row as any).app_tracking || {};
        const isPaid = String(tr.partner_share_status || '').toLowerCase() === 'done';
        if (isPaid) {
          const r1 = String((row as any).booking_ref || '').trim().toUpperCase();
          const r2 = String((row as any).id || '').trim().toUpperCase();
          if (r1) paidRefSet.add(r1);
          if (r2) paidRefSet.add(r2);
        }
      }
      for (const row of optRows || []) {
        const m: any = (row as any).metadata || {};
        const isPaid = String(m.partner_share_status || '').toLowerCase() === 'done';
        if (isPaid) {
          const r1 = String(m.booking_ref || m.platform_ref || (row as any).normalized_value || '').trim().toUpperCase();
          if (r1) paidRefSet.add(r1);
        }
      }

      const { data: ledgerRows, error: lErr } = await supabase
        .from('khata_ledger_entries')
        .select('id, reference_number, entry_type, amount, is_reversed')
        .eq('is_reversed', false)
        .or('reference_number.ilike.PB-SHARE-%,reference_number.ilike.PB-SETTLE-%');

      if (lErr) {
        return NextResponse.json({ success: false, message: lErr.message }, { status: 500 });
      }

      const toReverse: string[] = [];
      const reversedRefs: string[] = [];
      const keptRefs: string[] = [];
      for (const lr of ledgerRows || []) {
        const rawRef = String(lr.reference_number || '').trim().toUpperCase();
        const cleanBookingRef = rawRef.replace(/^PB-(SHARE|SETTLE)-/, '');
        if (paidRefSet.has(cleanBookingRef)) {
          keptRefs.push(rawRef);
        } else {
          toReverse.push(lr.id);
          reversedRefs.push(`${rawRef} (₹${Number(lr.amount || 0)})`);
        }
      }

      if (toReverse.length > 0) {
        const { error: uErr } = await supabase
          .from('khata_ledger_entries')
          .update({
            is_reversed: true,
          })
          .in('id', toReverse);
        if (uErr) {
          return NextResponse.json({ success: false, message: uErr.message }, { status: 500 });
        }
      }

      return NextResponse.json({
        success: true,
        checked: (ledgerRows || []).length,
        kept_paid: keptRefs.length,
        reversed_pending: reversedRefs.length,
        reversed_refs: reversedRefs,
        kept_refs: keptRefs,
      });
    }

    const companyAmount = Number(body.company_amount || 0);
    const costAmount = Number(body.cost_amount || 0);
    const receivedAmount = Math.max(0, Number(body.received_amount || 0));
    const totalPenalty = calcTotalPenalty(body);
    const noShowAmount = Math.max(0, Number(body.no_show_amount || 0));
    const noShowReceived = Math.max(0, Number(body.no_show_received || 0));
    const penaltyBorneBy = body.penalty_borne_by === 'shared' ? 'shared' : 'driver';
    const isCancelledReq = body.served_status === 'cancelled' || body.served_status === 'not_served';
    const cancelPenWaived = body.cancellation_penalty_status === 'waived';
    const cancelPenAmt = body.cancelled_by === 'our_side' && !cancelPenWaived ? Math.max(0, Number(body.cancellation_penalty || 0)) : 0;
    const profitLoss = calcServerNetProfit({
      companyAmount,
      costAmount,
      extraKmAmt: Number(body.company_recv_extra_km_amt || 0),
      tdsEnabled: body.company_recv_tds_enabled !== false,
      tdsAmount: body.company_recv_tds_amount,
      razorpayFee: body.company_recv_razorpay_fee,
      companyRecvStatus: body.company_recv_status || 'awaiting_mail',
      minBalDeduction: body.company_recv_min_balance_deduction,
      noShowReceived: noShowReceived,
      noShowAmount: noShowAmount,
      penaltyBorneBy,
      totalPenalty,
      isCancelled: isCancelledReq,
      cancelPenAmt,
      driverName: body.driver_name || '',
    });
    const shareEach = Math.round((profitLoss / 2) * 100) / 100;
    const pendingAmount = Math.max(0, Math.round((companyAmount - receivedAmount) * 100) / 100);
    const payStatus =
      companyAmount > 0 && pendingAmount <= 0
        ? 'received'
        : receivedAmount > 0
          ? 'partial'
          : 'pending';

    if (!String(body.pickup || '').trim() || !String(body.drop || '').trim()) {
      return NextResponse.json({ success: false, message: 'Pickup and drop locations are required.' }, { status: 400 });
    }
    if (!Number.isFinite(companyAmount) || companyAmount <= 0) {
      return NextResponse.json({ success: false, message: 'Positive company booking amount is required.' }, { status: 400 });
    }

    const id = `pb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const record = {
      id,
      partner_name: String(body.partner_name || 'Agam Chaudhary').trim(),
      partner_phone: String(body.partner_phone || '9005859887').trim(),
      platform: String(body.platform || 'Savaari').trim(),
      booking_source: String(body.booking_source || body.platform || 'Savaari').trim(),
      done_platform: String(body.done_platform || '').trim(),
      done_by_name: String(body.done_by_name || body.posted_by_name || '').trim(),
      done_by_phone: String(body.done_by_phone || '').trim(),
      group_name: String(body.group_name || '').trim(),
      source_panel_name: String(body.source_panel_name || '').trim(),
      company_recv_status: String(body.company_recv_status || 'awaiting_mail').trim(),
      company_recv_amount: String(body.company_recv_amount ?? '').trim(),
      company_recv_expected_date: String(body.company_recv_expected_date || '').trim(),
      company_recv_expected_time: String(body.company_recv_expected_time || '').trim(),
      company_recv_link: String(body.company_recv_link || '').trim(),
      company_recv_link_proof_url: String(body.company_recv_link_proof_url || '').trim(),
      company_recv_proof_url: String(body.company_recv_proof_url || '').trim(),
      company_recv_tds_enabled: body.company_recv_tds_enabled !== false,
      company_recv_tds_amount: String(body.company_recv_tds_amount ?? '').trim(),
      company_recv_extra_km_amt: String(body.company_recv_extra_km_amt ?? '').trim(),
      company_recv_min_balance_deduction: String(body.company_recv_min_balance_deduction ?? '0').trim(),
      company_recv_non_deposit_balance: String(body.company_recv_non_deposit_balance ?? '').trim(),
      company_recv_link_expiry: String(body.company_recv_link_expiry || '').trim(),
      company_recv_razorpay_fee: String(body.company_recv_razorpay_fee ?? '4').trim(),
      company_recv_wallet_amount: String(body.company_recv_wallet_amount ?? '').trim(),
      company_recv_wallet_reason: String(body.company_recv_wallet_reason || '').trim(),
      company_recv_wallet_proof_url: String(body.company_recv_wallet_proof_url || '').trim(),
      company_recv_wallet_history: Array.isArray(body.company_recv_wallet_history) ? body.company_recv_wallet_history : [],
      company_recv_account: String(body.company_recv_account || '').trim(),
      company_recv_account_detail: String(body.company_recv_account_detail || '').trim(),
      company_recv_utr: String(body.company_recv_utr || '').trim(),
      company_recv_date: String(body.company_recv_date || '').trim(),
      company_recv_time: String(body.company_recv_time || '').trim(),
      platform_ref: String(body.platform_ref || '').trim(),
      trip_type: String(body.trip_type || 'one_way').trim(),
      vehicle_category: String(body.vehicle_category || 'Sedan').trim(),
      assigned_vehicle_category: String(body.assigned_vehicle_category || '').trim(),
      accept_date: String(body.accept_date || '').trim(),
      trip_date: String(body.trip_date || new Date().toISOString().slice(0, 10)).trim(),
      trip_time: String(body.trip_time || '').trim(),
      return_date: String(body.return_date || '').trim(),
      return_time: String(body.return_time || '').trim(),
      rental_package: String(body.rental_package || '').trim(),
      stops: Array.isArray(body.stops) ? body.stops.map((s: any) => String(s || '').trim()).filter(Boolean) : [],
      km_limit: String(body.km_limit ?? '').trim(),
      extra_km_rate: String(body.extra_km_rate ?? '').trim(),
      addons: Array.isArray(body.addons) ? body.addons : [],
      pickup: String(body.pickup).trim(),
      drop: String(body.drop).trim(),
      exact_pickup_address: String(body.exact_pickup_address || '').trim(),
      exact_drop_address: String(body.exact_drop_address || '').trim(),
      customer_name: String(body.customer_name || '').trim(),
      customer_phone: String(body.customer_phone || '').trim(),
      driver_id: String(body.driver_id || '').trim(),
      driver_name: String(body.driver_name || '').trim(),
      driver_phone: String(body.driver_phone || '').trim(),
      fleet_id: String(body.fleet_id || '').trim(),
      vehicle_number: String(body.vehicle_number || '').trim().toUpperCase(),
      vehicle_brand_model: String(body.vehicle_brand_model || '').trim(),
      vehicle_fuel_type: String(body.vehicle_fuel_type || '').trim(),
      driver_transfer_status: body.driver_transfer_status === 'done' ? 'done' : 'pending',
      driver_transfer_mode: String(body.driver_transfer_mode || 'UPI').trim(),
      driver_transfer_amount: Math.max(0, Number(body.driver_transfer_amount || 0)),
      driver_transfer_sender: String(body.driver_transfer_sender || '').trim(),
      driver_transfer_utr: String(body.driver_transfer_utr || '').trim(),
      driver_transfer_date: String(body.driver_transfer_date || '').trim(),
      driver_transfer_proof_url: String(body.driver_transfer_proof_url || '').trim(),
      driver_transfers: Array.isArray(body.driver_transfers) ? body.driver_transfers : [],
      posted_by_name: String(body.posted_by_name || '').trim(),
      commission_received_by: String(body.commission_received_by || 'Admin (Urgent Taxis)').trim(),
      profit_received_by_admin: body.profit_received_by_admin === 'received' ? 'received' : 'pending',
      partner_received_from_amount: Math.max(0, Number(body.partner_received_from_amount || 0)),
      partner_received_from_mode: String(body.partner_received_from_mode || 'UPI').trim(),
      partner_received_from_utr: String(body.partner_received_from_utr || '').trim(),
      partner_received_from_proof_url: String(body.partner_received_from_proof_url || '').trim(),
      partner_share_status: body.partner_share_status === 'done' ? 'done' : 'pending',
      partner_transfer_mode: String(body.partner_transfer_mode || 'UPI').trim(),
      partner_transfer_utr: String(body.partner_transfer_utr || '').trim(),
      partner_transfer_date: String(body.partner_transfer_date || '').trim(),
      partner_payment_proof_url: String(body.partner_payment_proof_url || '').trim(),
      extra_cash_settlement_status: body.extra_cash_settlement_status === 'received' ? 'received' : 'pending',
      extra_cash_settlement_utr: String(body.extra_cash_settlement_utr || '').trim(),
      extra_cash_settlement_proof_url: String(body.extra_cash_settlement_proof_url || '').trim(),
      total_booking_amount: Math.max(0, Number(body.total_booking_amount || 0)),
      cash_collection: Math.max(0, Number(body.cash_collection || 0)),
      advance_amount: Math.max(0, Number(body.advance_amount || 0)),
      advance_payment_mode: String(body.advance_payment_mode || 'UPI').trim(),
      advance_payer_name: String(body.advance_payer_name || '').trim(),
      advance_utr: String(body.advance_utr || '').trim(),
      advance_proof_url: String(body.advance_proof_url || '').trim(),
      advance_refund_status: String(body.advance_refund_status || 'not_applicable').trim(),
      advance_refund_to: String(body.advance_refund_to || '').trim(),
      advance_refund_utr: String(body.advance_refund_utr || '').trim(),
      advance_refund_date: String(body.advance_refund_date || '').trim(),
      advance_refund_expected_days: String(body.advance_refund_expected_days ?? '5').trim(),
      advance_refund_processed_date: String(body.advance_refund_processed_date || '').trim(),
      advance_refund_expected_date: String(body.advance_refund_expected_date || '').trim(),
      advance_refund_source_method: String(body.advance_refund_source_method || '').trim(),
      served_status: String(body.served_status || 'upcoming').trim(),
      trip_end_extra_km: String(body.trip_end_extra_km ?? '').trim(),
      trip_end_extra_km_amount: String(body.trip_end_extra_km_amount ?? '').trim(),
      trip_end_new_cash_collect: String(body.trip_end_new_cash_collect ?? '').trim(),
      trip_end_recovery_status: body.trip_end_recovery_status === 'received' ? 'received' : 'pending',
      trip_end_recovery_mode: String(body.trip_end_recovery_mode || 'UPI').trim(),
      trip_end_recovery_utr: String(body.trip_end_recovery_utr || '').trim(),
      trip_end_recovery_date: String(body.trip_end_recovery_date || '').trim(),
      trip_end_recovery_proof_url: String(body.trip_end_recovery_proof_url || '').trim(),
      trip_end_extra_km_na: Boolean(body.trip_end_extra_km_na),
      driver_balance_waived: Boolean(body.driver_balance_waived),
      driver_penalty_recovery_status: String(body.driver_penalty_recovery_status || 'pending').trim(),
      driver_warning_flag: Boolean(body.driver_warning_flag),
      driver_warning_note: String(body.driver_warning_note || '').trim(),
      partner_qr_url: String(body.partner_qr_url || '').trim(),
      partner_overpay_status: body.partner_overpay_status === 'received' ? 'received' : 'pending',
      partner_overpay_utr: String(body.partner_overpay_utr || '').trim(),
      partner_overpay_date: String(body.partner_overpay_date || '').trim(),
      partner_overpay_proof_url: String(body.partner_overpay_proof_url || '').trim(),
      cancelled_by: String(body.cancelled_by || 'customer').trim(),
      cancelled_reason: String(body.cancelled_reason || '').trim(),
      cancellation_penalty: Math.max(0, Number(body.cancellation_penalty || 0)),
      cancellation_penalty_status: String(body.cancellation_penalty_status || 'active').trim(),
      cancellation_penalty_remarks: String(body.cancellation_penalty_remarks || '').trim(),
      no_show_app_started_on_time: String(body.no_show_app_started_on_time || '').trim(),
      no_show_reached_on_time: String(body.no_show_reached_on_time || '').trim(),
      no_show_marked_on_app: String(body.no_show_marked_on_app || '').trim(),
      penalty_borne_by: penaltyBorneBy,
      penalty_app_not_used: Math.max(0, Number(body.penalty_app_not_used || 0)),
      penalty_late_pickup: Math.max(0, Number(body.penalty_late_pickup || 0)),
      penalty_trip_not_ended: Math.max(0, Number(body.penalty_trip_not_ended || 0)),
      penalty_billing_issue: Math.max(0, Number(body.penalty_billing_issue || 0)),
      penalty_behaviour: Math.max(0, Number(body.penalty_behaviour || 0)),
      penalty_other: Math.max(0, Number(body.penalty_other || 0)),
      penalty_notes: String(body.penalty_notes || '').trim(),
      total_penalty: totalPenalty,
      no_show_amount: noShowAmount,
      no_show_received: noShowReceived,
      no_show_paid_by: String(body.no_show_paid_by || '').trim(),
      company_amount: companyAmount,
      cost_amount: costAmount,
      profit_loss: profitLoss,
      urgent_taxis_share: shareEach,
      partner_share: shareEach,
      received_amount: receivedAmount,
      pending_amount: pendingAmount,
      platform_payment_status: payStatus,
      utr_reference: String(body.utr_reference || '').trim(),
      notes: String(body.notes || '').trim(),
      created_by: auth.user.email || 'admin',
      created_at: new Date().toISOString(),
    };

    const supabase = supabaseAdmin();
    // Duplicate submission protection by (platform + platform_ref) or UTR
    const normRef = record.platform_ref.toUpperCase();
    const normUtr = record.utr_reference.toUpperCase();
    if (normRef || normUtr) {
      const { data: existingRows } = await supabase
        .from('crm_master_options')
        .select('metadata')
        .eq('category', CAT);
      const dup = (existingRows || []).find((r: any) => {
        const m = r.metadata || {};
        const refMatch =
          normRef &&
          String(m.platform || '').toLowerCase() === record.platform.toLowerCase() &&
          String(m.platform_ref || '').toUpperCase() === normRef;
        const utrMatch = normUtr && String(m.utr_reference || '').toUpperCase() === normUtr;
        return refMatch || utrMatch;
      });
      if (dup) {
        return NextResponse.json(
          { success: false, message: 'Duplicate partner booking reference or UTR already exists.' },
          { status: 409 }
        );
      }
    }

    const { error } = await supabase.from('crm_master_options').insert({
      category: CAT,
      value: `${record.platform} ${record.platform_ref || record.trip_date} (${record.partner_name})`,
      normalized_value: id,
      metadata: record,
    });
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });

    await ensureCustomerSaved(supabase, record.customer_name, record.customer_phone);

    await syncDriverWarningToDb(supabase, {
      driverPhone: record.driver_phone,
      driverName: record.driver_name,
      bookingRef: record.platform_ref || id,
      tripDate: record.trip_date,
      flagged: Boolean(record.driver_warning_flag || record.total_penalty > 0),
      reason: record.driver_warning_note || record.penalty_notes || record.cancelled_reason,
      penaltyAmount: Number(record.total_penalty || 0) + Number(record.cancellation_penalty || 0),
    });

    const khataSync = await syncPartnerBookingToKhata(supabase, {
      ref: record.platform_ref || id,
      route: `${record.pickup} → ${record.drop}`,
      tripDate: record.trip_date,
      partnerName: record.partner_name,
      partnerPhone: record.partner_phone,
      shareAmount: record.partner_share,
      postedBy: record.posted_by_name,
      commissionHeldBy: record.commission_received_by,
      adminReceived: record.profit_received_by_admin,
      partnerShareStatus: record.partner_share_status,
      partnerTransferMode: record.partner_transfer_mode,
      partnerTransferUtr: record.partner_transfer_utr,
      partnerTransferDate: record.partner_transfer_date,
      partnerAdvancePaid: /agam|partner/i.test(String(record.advance_payer_name || '')) ? Number(record.advance_amount || 0) : 0,
      breakdownNote: buildProfitBreakdownText({
        companyAmount,
        costAmount,
        extraKmAmt: Number(record.company_recv_extra_km_amt || 0),
        tdsEnabled: record.company_recv_tds_enabled,
        tdsAmount: record.company_recv_tds_amount,
        razorpayFee: record.company_recv_razorpay_fee,
        companyRecvStatus: record.company_recv_status,
        minBalDeduction: record.company_recv_min_balance_deduction,
        penaltyBorneBy,
        totalPenalty,
      }),
      actorId: auth.user.id || null,
    });
    await syncLinkPayoutToKhata(supabase, {
      ref: record.platform_ref || id,
      route: `${record.pickup} → ${record.drop}`,
      status: String(record.company_recv_status || 'awaiting_mail'),
      amount: Number(record.company_recv_amount || 0),
      accountName: String(record.company_recv_account || 'Admin (Urgent Taxis)'),
      utr: String(record.company_recv_utr || ''),
      recvDate: String(record.company_recv_date || ''),
      actorId: auth.user.id || null,
    });

    return NextResponse.json({ success: true, entry: record, khataSync });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const id = String(body.id || '').trim();
    if (!id) return NextResponse.json({ success: false, message: 'Entry id is required.' }, { status: 400 });

    const supabase = supabaseAdmin();
    const { data: existing, error: fetchErr } = await supabase
      .from('crm_master_options')
      .select('id, metadata')
      .eq('category', CAT)
      .eq('normalized_value', id)
      .maybeSingle();

    // If not in partner_booking_5050, allow updating a crm_booking_extensions row directly
    if (!existing && (body.source === 'crm_upcoming' || /^[0-9a-f-]{36}$/i.test(id))) {
      const { data: extRow, error: extErr } = await supabase
        .from('crm_booking_extensions')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (extErr || !extRow) {
        return NextResponse.json({ success: false, message: 'Partner / Upcoming booking not found.' }, { status: 404 });
      }
      const companyAmount =
        body.company_amount !== undefined ? Number(body.company_amount || 0) : Number(extRow.my_amount || extRow.total_booking_amount || 0);
      const costAmount =
        body.cost_amount !== undefined ? Number(body.cost_amount || 0) : Number(extRow.driver_amount || 0);
      const receivedAmount =
        body.received_amount !== undefined
          ? Math.max(0, Number(body.received_amount || 0))
          : (extRow.payment_received_from_platform ? companyAmount : Number(extRow.collection_amount || 0));
      const pendingAmount = Math.max(0, Math.round((companyAmount - receivedAmount) * 100) / 100);
      const isPaid = companyAmount > 0 && pendingAmount <= 0;
      const brandModel = String(body.vehicle_brand_model ?? '').trim();
      const [vBrand, ...vModelParts] = brandModel ? brandModel.split(/\s+/) : [];
      const utr = String(body.utr_reference ?? '').trim();
      const baseNotes = String(body.notes ?? extRow.notes ?? '').replace(/\s*\|?\s*UTR:\s*[A-Za-z0-9-]+/gi, '').trim();
      const mergedNotes = utr ? [baseNotes, `UTR: ${utr}`].filter(Boolean).join(' | ') : baseNotes;

      const prevTracking = (extRow.app_tracking || {}) as Record<string, any>;
      const nextTracking: Record<string, any> = {
        ...prevTracking,
        ...(body.served_status !== undefined ? { served_status: String(body.served_status).trim() } : {}),
        ...(body.trip_type !== undefined ? { trip_type: String(body.trip_type).trim() } : {}),
        ...(body.vehicle_category !== undefined ? { vehicle_category: String(body.vehicle_category).trim() } : {}),
      ...(body.assigned_vehicle_category !== undefined ? { assigned_vehicle_category: String(body.assigned_vehicle_category).trim() } : {}),
        ...(body.accept_date !== undefined ? { accept_date: String(body.accept_date).trim() } : {}),
        ...(body.trip_time !== undefined ? { trip_time: String(body.trip_time).trim() } : {}),
        ...(body.return_date !== undefined ? { return_date: String(body.return_date).trim() } : {}),
        ...(body.return_time !== undefined ? { return_time: String(body.return_time).trim() } : {}),
        ...(body.rental_package !== undefined ? { rental_package: String(body.rental_package).trim() } : {}),
        ...(body.stops !== undefined ? { stops: Array.isArray(body.stops) ? body.stops.map((s: any) => String(s || '').trim()).filter(Boolean) : [] } : {}),
        ...(body.km_limit !== undefined ? { km_limit: String(body.km_limit ?? '').trim() } : {}),
        ...(body.extra_km_rate !== undefined ? { extra_km_rate: String(body.extra_km_rate ?? '').trim() } : {}),
        ...(body.exact_pickup_address !== undefined ? { exact_pickup_address: String(body.exact_pickup_address).trim() } : {}),
        ...(body.exact_drop_address !== undefined ? { exact_drop_address: String(body.exact_drop_address).trim() } : {}),
        ...(body.source_panel_name !== undefined ? { source_panel_name: String(body.source_panel_name).trim() } : {}),
        ...(body.done_platform !== undefined ? { done_platform: String(body.done_platform).trim() } : {}),
        ...(body.done_by_name !== undefined ? { done_by_name: String(body.done_by_name).trim() } : {}),
        ...(body.done_by_phone !== undefined ? { done_by_phone: String(body.done_by_phone).trim() } : {}),
        ...(body.group_name !== undefined ? { group_name: String(body.group_name).trim() } : {}),
        ...(body.driver_transfer_status !== undefined ? { driver_transfer_status: body.driver_transfer_status === 'done' ? 'done' : 'pending' } : {}),
        ...(body.driver_transfer_mode !== undefined ? { driver_transfer_mode: String(body.driver_transfer_mode).trim() } : {}),
        ...(body.driver_transfer_amount !== undefined ? { driver_transfer_amount: Math.max(0, Number(body.driver_transfer_amount || 0)) } : {}),
        ...(body.driver_transfer_sender !== undefined ? { driver_transfer_sender: String(body.driver_transfer_sender).trim() } : {}),
        ...(body.driver_transfer_utr !== undefined ? { driver_transfer_utr: String(body.driver_transfer_utr).trim() } : {}),
        ...(body.driver_transfer_date !== undefined ? { driver_transfer_date: String(body.driver_transfer_date).trim() } : {}),
        ...(body.posted_by_name !== undefined ? { posted_by_name: String(body.posted_by_name).trim() } : {}),
        ...(body.commission_received_by !== undefined ? { commission_received_by: String(body.commission_received_by).trim() } : {}),
        ...(body.profit_received_by_admin !== undefined ? { profit_received_by_admin: body.profit_received_by_admin === 'received' ? 'received' : 'pending' } : {}),
        ...(body.partner_share_status !== undefined ? { partner_share_status: body.partner_share_status === 'done' ? 'done' : 'pending' } : {}),
        ...(body.partner_transfer_mode !== undefined ? { partner_transfer_mode: String(body.partner_transfer_mode).trim() } : {}),
        ...(body.partner_transfer_utr !== undefined ? { partner_transfer_utr: String(body.partner_transfer_utr).trim() } : {}),
        ...(body.partner_transfer_date !== undefined ? { partner_transfer_date: String(body.partner_transfer_date).trim() } : {}),
        ...(body.penalty_borne_by !== undefined ? { penalty_borne_by: body.penalty_borne_by === 'shared' ? 'shared' : 'driver' } : {}),
        ...(body.penalty_app_not_used !== undefined ? { app_not_used_penalty: Math.max(0, Number(body.penalty_app_not_used || 0)) } : {}),
        ...(body.penalty_late_pickup !== undefined ? { late_penalty: Math.max(0, Number(body.penalty_late_pickup || 0)) } : {}),
        ...(body.penalty_trip_not_ended !== undefined ? { trip_not_ended_penalty: Math.max(0, Number(body.penalty_trip_not_ended || 0)) } : {}),
        ...(body.penalty_billing_issue !== undefined ? { billing_penalty: Math.max(0, Number(body.penalty_billing_issue || 0)) } : {}),
        ...(body.penalty_behaviour !== undefined ? { behaviour_penalty: Math.max(0, Number(body.penalty_behaviour || 0)) } : {}),
        ...(body.penalty_other !== undefined ? { other_penalty: Math.max(0, Number(body.penalty_other || 0)) } : {}),
        ...(body.penalty_notes !== undefined ? { penalty_notes: String(body.penalty_notes || '').trim() } : {}),
        ...(body.no_show_amount !== undefined ? { no_show_amount: Math.max(0, Number(body.no_show_amount || 0)) } : {}),
        ...(body.no_show_received !== undefined ? { no_show_received: Math.max(0, Number(body.no_show_received || 0)) } : {}),
        ...(body.no_show_paid_by !== undefined ? { no_show_paid_by: String(body.no_show_paid_by || '').trim() } : {}),
        ...(body.no_show_app_started_on_time !== undefined ? { no_show_app_started_on_time: String(body.no_show_app_started_on_time || '').trim() } : {}),
        ...(body.no_show_reached_on_time !== undefined ? { no_show_reached_on_time: String(body.no_show_reached_on_time || '').trim() } : {}),
        ...(body.no_show_marked_on_app !== undefined ? { no_show_marked_on_app: String(body.no_show_marked_on_app || '').trim() } : {}),
        ...(body.cancelled_by !== undefined ? { cancelled_by: String(body.cancelled_by || 'customer').trim() } : {}),
        ...(body.cancelled_reason !== undefined ? { cancelled_reason: String(body.cancelled_reason || '').trim() } : {}),
        ...(body.cancellation_penalty !== undefined ? { cancellation_penalty: Math.max(0, Number(body.cancellation_penalty || 0)) } : {}),
        ...(body.cancellation_penalty_status !== undefined ? { cancellation_penalty_status: String(body.cancellation_penalty_status || 'active').trim() } : {}),
        ...(body.cancellation_penalty_remarks !== undefined ? { cancellation_penalty_remarks: String(body.cancellation_penalty_remarks || '').trim() } : {}),
        ...(body.addons !== undefined ? { addons: Array.isArray(body.addons) ? body.addons : [] } : {}),
        ...(body.driver_transfer_proof_url !== undefined ? { driver_transfer_proof_url: String(body.driver_transfer_proof_url || '').trim() } : {}),
        ...(body.driver_transfers !== undefined ? { driver_transfers: Array.isArray(body.driver_transfers) ? body.driver_transfers : [] } : {}),
        ...(body.partner_received_from_amount !== undefined ? { partner_received_from_amount: Math.max(0, Number(body.partner_received_from_amount || 0)) } : {}),
        ...(body.partner_received_from_mode !== undefined ? { partner_received_from_mode: String(body.partner_received_from_mode || 'UPI').trim() } : {}),
        ...(body.partner_received_from_utr !== undefined ? { partner_received_from_utr: String(body.partner_received_from_utr || '').trim() } : {}),
        ...(body.partner_received_from_proof_url !== undefined ? { partner_received_from_proof_url: String(body.partner_received_from_proof_url || '').trim() } : {}),
        ...(body.partner_payment_proof_url !== undefined ? { partner_payment_proof_url: String(body.partner_payment_proof_url || '').trim() } : {}),
        ...(body.extra_cash_settlement_status !== undefined ? { extra_cash_settlement_status: body.extra_cash_settlement_status === 'received' ? 'received' : 'pending' } : {}),
        ...(body.extra_cash_settlement_utr !== undefined ? { extra_cash_settlement_utr: String(body.extra_cash_settlement_utr || '').trim() } : {}),
        ...(body.extra_cash_settlement_proof_url !== undefined ? { extra_cash_settlement_proof_url: String(body.extra_cash_settlement_proof_url || '').trim() } : {}),
        ...(body.advance_utr !== undefined ? { advance_utr: String(body.advance_utr || '').trim() } : {}),
        ...(body.advance_proof_url !== undefined ? { advance_proof_url: String(body.advance_proof_url || '').trim() } : {}),
        ...(body.advance_refund_status !== undefined ? { advance_refund_status: String(body.advance_refund_status || 'not_applicable').trim() } : {}),
        ...(body.advance_refund_to !== undefined ? { advance_refund_to: String(body.advance_refund_to || '').trim() } : {}),
        ...(body.advance_refund_utr !== undefined ? { advance_refund_utr: String(body.advance_refund_utr || '').trim() } : {}),
        ...(body.advance_refund_date !== undefined ? { advance_refund_date: String(body.advance_refund_date || '').trim() } : {}),
        ...(body.advance_refund_expected_days !== undefined ? { advance_refund_expected_days: String(body.advance_refund_expected_days ?? '5').trim() } : {}),
        ...(body.advance_refund_processed_date !== undefined ? { advance_refund_processed_date: String(body.advance_refund_processed_date || '').trim() } : {}),
        ...(body.advance_refund_expected_date !== undefined ? { advance_refund_expected_date: String(body.advance_refund_expected_date || '').trim() } : {}),
        ...(body.advance_refund_source_method !== undefined ? { advance_refund_source_method: String(body.advance_refund_source_method || '').trim() } : {}),
        ...(body.trip_end_extra_km !== undefined ? { trip_end_extra_km: String(body.trip_end_extra_km ?? '').trim() } : {}),
        ...(body.trip_end_extra_km_amount !== undefined ? { trip_end_extra_km_amount: String(body.trip_end_extra_km_amount ?? '').trim() } : {}),
        ...(body.trip_end_new_cash_collect !== undefined ? { trip_end_new_cash_collect: String(body.trip_end_new_cash_collect ?? '').trim() } : {}),
        ...(body.trip_end_recovery_status !== undefined ? { trip_end_recovery_status: body.trip_end_recovery_status === 'received' ? 'received' : 'pending' } : {}),
        ...(body.trip_end_recovery_mode !== undefined ? { trip_end_recovery_mode: String(body.trip_end_recovery_mode || 'UPI').trim() } : {}),
        ...(body.trip_end_recovery_utr !== undefined ? { trip_end_recovery_utr: String(body.trip_end_recovery_utr || '').trim() } : {}),
        ...(body.trip_end_recovery_date !== undefined ? { trip_end_recovery_date: String(body.trip_end_recovery_date || '').trim() } : {}),
        ...(body.trip_end_recovery_proof_url !== undefined ? { trip_end_recovery_proof_url: String(body.trip_end_recovery_proof_url || '').trim() } : {}),
        ...(body.trip_end_extra_km_na !== undefined ? { trip_end_extra_km_na: Boolean(body.trip_end_extra_km_na) } : {}),
        ...(body.driver_balance_waived !== undefined ? { driver_balance_waived: Boolean(body.driver_balance_waived) } : {}),
        ...(body.driver_penalty_recovery_status !== undefined ? { driver_penalty_recovery_status: String(body.driver_penalty_recovery_status || 'pending').trim() } : {}),
        ...(body.driver_warning_flag !== undefined ? { driver_warning_flag: Boolean(body.driver_warning_flag) } : {}),
        ...(body.driver_warning_note !== undefined ? { driver_warning_note: String(body.driver_warning_note || '').trim() } : {}),
        ...(body.partner_qr_url !== undefined ? { partner_qr_url: String(body.partner_qr_url || '').trim() } : {}),
      ...(body.partner_overpay_status !== undefined ? { partner_overpay_status: body.partner_overpay_status === 'received' ? 'received' : 'pending' } : {}),
      ...(body.partner_overpay_utr !== undefined ? { partner_overpay_utr: String(body.partner_overpay_utr || '').trim() } : {}),
      ...(body.partner_overpay_date !== undefined ? { partner_overpay_date: String(body.partner_overpay_date || '').trim() } : {}),
      ...(body.partner_overpay_proof_url !== undefined ? { partner_overpay_proof_url: String(body.partner_overpay_proof_url || '').trim() } : {}),
        ...(body.company_recv_status !== undefined ? { company_recv_status: String(body.company_recv_status || 'awaiting_mail').trim() } : {}),
        ...(body.company_recv_amount !== undefined ? { company_recv_amount: String(body.company_recv_amount ?? '').trim() } : {}),
        ...(body.company_recv_expected_date !== undefined ? { company_recv_expected_date: String(body.company_recv_expected_date || '').trim() } : {}),
        ...(body.company_recv_expected_time !== undefined ? { company_recv_expected_time: String(body.company_recv_expected_time || '').trim() } : {}),
        ...(body.company_recv_link !== undefined ? { company_recv_link: String(body.company_recv_link || '').trim() } : {}),
        ...(body.company_recv_link_proof_url !== undefined ? { company_recv_link_proof_url: String(body.company_recv_link_proof_url || '').trim() } : {}),
        ...(body.company_recv_proof_url !== undefined ? { company_recv_proof_url: String(body.company_recv_proof_url || '').trim() } : {}),
        ...(body.company_recv_tds_enabled !== undefined ? { company_recv_tds_enabled: Boolean(body.company_recv_tds_enabled) } : {}),
        ...(body.company_recv_tds_amount !== undefined ? { company_recv_tds_amount: String(body.company_recv_tds_amount ?? '').trim() } : {}),
        ...(body.company_recv_extra_km_amt !== undefined ? { company_recv_extra_km_amt: String(body.company_recv_extra_km_amt ?? '').trim() } : {}),
        ...(body.company_recv_min_balance_deduction !== undefined ? { company_recv_min_balance_deduction: String(body.company_recv_min_balance_deduction ?? '0').trim() } : {}),
        ...(body.company_recv_non_deposit_balance !== undefined ? { company_recv_non_deposit_balance: String(body.company_recv_non_deposit_balance ?? '').trim() } : {}),
        ...(body.company_recv_link_expiry !== undefined ? { company_recv_link_expiry: String(body.company_recv_link_expiry || '').trim() } : {}),
        ...(body.company_recv_razorpay_fee !== undefined ? { company_recv_razorpay_fee: String(body.company_recv_razorpay_fee ?? '4').trim() } : {}),
        ...(body.company_recv_wallet_amount !== undefined ? { company_recv_wallet_amount: String(body.company_recv_wallet_amount ?? '').trim() } : {}),
        ...(body.company_recv_wallet_reason !== undefined ? { company_recv_wallet_reason: String(body.company_recv_wallet_reason || '').trim() } : {}),
        ...(body.company_recv_wallet_proof_url !== undefined ? { company_recv_wallet_proof_url: String(body.company_recv_wallet_proof_url || '').trim() } : {}),
        ...(body.company_recv_wallet_history !== undefined ? { company_recv_wallet_history: Array.isArray(body.company_recv_wallet_history) ? body.company_recv_wallet_history : [] } : {}),
        ...(body.company_recv_account !== undefined ? { company_recv_account: String(body.company_recv_account || '').trim() } : {}),
        ...(body.company_recv_account_detail !== undefined ? { company_recv_account_detail: String(body.company_recv_account_detail || '').trim() } : {}),
        ...(body.company_recv_utr !== undefined ? { company_recv_utr: String(body.company_recv_utr || '').trim() } : {}),
        ...(body.company_recv_date !== undefined ? { company_recv_date: String(body.company_recv_date || '').trim() } : {}),
        ...(body.company_recv_time !== undefined ? { company_recv_time: String(body.company_recv_time || '').trim() } : {}),
      };
      const trackingDiff = computeEditDiff(prevTracking, nextTracking);
      const extTotalPenalty = calcTotalPenalty({
        penalty_app_not_used: nextTracking.app_not_used_penalty,
        penalty_late_pickup: nextTracking.late_penalty,
        penalty_trip_not_ended: nextTracking.trip_not_ended_penalty,
        penalty_billing_issue: nextTracking.billing_penalty,
        penalty_behaviour: nextTracking.behaviour_penalty,
        penalty_other: nextTracking.other_penalty,
      });
      const extBorneBy = nextTracking.penalty_borne_by === 'shared' ? 'shared' : 'driver';
      const extNoShow = Math.max(0, Number(nextTracking.no_show_amount || 0));
      const extNoShowRecv = Math.max(0, Number(nextTracking.no_show_received || 0));
      const extIsCancelled = ['cancelled', 'not_served'].includes(String(nextTracking.served_status || '').toLowerCase());
      const extCancelPenAmt =
        nextTracking.cancelled_by === 'our_side' && nextTracking.cancellation_penalty_status !== 'waived'
          ? Math.max(0, Number(nextTracking.cancellation_penalty || 0))
          : 0;
      const extDriverName = body.driver_name !== undefined ? String(body.driver_name || '') : String(extRow.driver_name || '');
      const extProfitLoss = calcServerNetProfit({
        companyAmount,
        costAmount,
        extraKmAmt: Number(nextTracking.company_recv_extra_km_amt || 0),
        tdsEnabled: nextTracking.company_recv_tds_enabled !== false,
        tdsAmount: nextTracking.company_recv_tds_amount,
        razorpayFee: nextTracking.company_recv_razorpay_fee,
        companyRecvStatus: nextTracking.company_recv_status || 'awaiting_mail',
        minBalDeduction: nextTracking.company_recv_min_balance_deduction,
        noShowReceived: extNoShowRecv,
        noShowAmount: extNoShow,
        penaltyBorneBy: extBorneBy,
        totalPenalty: extTotalPenalty,
        isCancelled: extIsCancelled,
        cancelPenAmt: extCancelPenAmt,
        driverName: extDriverName,
      });
      const advAmt = body.advance_amount !== undefined ? Math.max(0, Number(body.advance_amount || 0)) : Number(extRow.advance_amount || 0);

      const patchPayload: Record<string, any> = {
        booking_ref: body.platform_ref !== undefined && String(body.platform_ref).trim() ? String(body.platform_ref).trim() : extRow.booking_ref,
        referrer_name: body.partner_name !== undefined && String(body.partner_name).trim() ? String(body.partner_name).trim() : extRow.referrer_name,
        referrer_phone: body.partner_phone !== undefined && String(body.partner_phone).trim() ? String(body.partner_phone).trim() : extRow.referrer_phone,
        platform_name: body.booking_source ? String(body.booking_source).trim() : (body.platform ? String(body.platform).trim() : extRow.platform_name),
        savaari_panel_name: body.group_name !== undefined ? (String(body.group_name).trim() || null) : extRow.savaari_panel_name,
        booking_date: body.trip_date ? String(body.trip_date).trim() : extRow.booking_date,
        pickup_location: body.pickup ? String(body.pickup).trim() : extRow.pickup_location,
        drop_location: body.drop ? String(body.drop).trim() : extRow.drop_location,
        route_display: `${body.pickup ? String(body.pickup).trim() : extRow.pickup_location} → ${body.drop ? String(body.drop).trim() : extRow.drop_location}`,
        customer_name: body.customer_name !== undefined ? (String(body.customer_name).trim() || null) : extRow.customer_name,
        customer_phone: body.customer_phone !== undefined ? (String(body.customer_phone).trim() || null) : extRow.customer_phone,
        driver_id: body.driver_id !== undefined ? (String(body.driver_id).trim() || null) : extRow.driver_id,
        driver_name: body.driver_name !== undefined ? (String(body.driver_name).trim() || null) : extRow.driver_name,
        driver_phone: body.driver_phone !== undefined ? (String(body.driver_phone).trim() || null) : extRow.driver_phone,
        vehicle_id: body.fleet_id !== undefined ? (String(body.fleet_id).trim() || null) : extRow.vehicle_id,
        vehicle_number: body.vehicle_number !== undefined ? (String(body.vehicle_number).trim().toUpperCase() || null) : extRow.vehicle_number,
        vehicle_brand: brandModel ? (vBrand || null) : extRow.vehicle_brand,
        vehicle_model: brandModel ? (vModelParts.join(' ') || null) : extRow.vehicle_model,
        fuel_type: body.vehicle_fuel_type !== undefined ? (String(body.vehicle_fuel_type).trim() || null) : extRow.fuel_type,
        driver_paid_flag: nextTracking.driver_transfer_status === 'done' ? true : extRow.driver_paid_flag,
        total_booking_amount: body.total_booking_amount !== undefined ? Math.max(0, Number(body.total_booking_amount || 0)) : extRow.total_booking_amount,
        cash_collection: body.cash_collection !== undefined ? Math.max(0, Number(body.cash_collection || 0)) : extRow.cash_collection,
        advance_paid: advAmt > 0,
        advance_amount: advAmt,
        advance_mode: body.advance_payment_mode !== undefined ? (String(body.advance_payment_mode).trim() || 'UPI') : extRow.advance_mode,
        advance_paid_by: body.advance_payer_name !== undefined ? (String(body.advance_payer_name).trim() || null) : extRow.advance_paid_by,
        app_tracking: nextTracking,
        total_penalty: extTotalPenalty,
        status:
          nextTracking.served_status === 'served' || nextTracking.served_status === 'completed'
            ? 'completed'
            : nextTracking.served_status === 'cancelled' || nextTracking.served_status === 'not_served'
              ? 'cancelled'
              : nextTracking.served_status === 'no_show'
                ? 'no_show'
                : nextTracking.served_status === 'running' || nextTracking.served_status === 'on_trip'
                  ? 'on_trip'
                  : nextTracking.served_status === 'assigned' || nextTracking.served_status === 'cab_assigned'
                    ? 'assigned'
                    : nextTracking.served_status === 'upcoming'
                      ? 'confirmed'
                      : extRow.status,
        my_amount: companyAmount,
        driver_amount: costAmount,
        net_profit: extProfitLoss,
        collection_amount: receivedAmount,
        payment_received_from_platform: isPaid,
        payment_received_date: isPaid ? new Date().toISOString().slice(0, 10) : extRow.payment_received_date,
        vendor_settlement_receivable: pendingAmount,
        driver_payment_pending: costAmount > 0 && !extRow.driver_paid_flag ? costAmount : extRow.driver_payment_pending,
        notes: mergedNotes || null,
        updated_at: new Date().toISOString(),
      };
      const crmTopChanges = computeEditDiff(
        {
          booking_ref: extRow.booking_ref,
          partner_name: extRow.referrer_name,
          partner_phone: extRow.referrer_phone,
          platform: extRow.platform_name,
          trip_date: String(extRow.booking_date || '').slice(0, 10),
          pickup: extRow.pickup_location,
          drop: extRow.drop_location,
          customer_name: extRow.customer_name,
          customer_phone: extRow.customer_phone,
          driver_name: extRow.driver_name,
          driver_phone: extRow.driver_phone,
          vehicle_number: extRow.vehicle_number,
          company_amount: extRow.my_amount,
          cost_amount: extRow.driver_amount,
          cash_collection: extRow.cash_collection,
          advance_amount: extRow.advance_amount,
          status: extRow.status,
        },
        {
          booking_ref: patchPayload.booking_ref,
          partner_name: patchPayload.referrer_name,
          partner_phone: patchPayload.referrer_phone,
          platform: patchPayload.platform_name,
          trip_date: String(patchPayload.booking_date || '').slice(0, 10),
          pickup: patchPayload.pickup_location,
          drop: patchPayload.drop_location,
          customer_name: patchPayload.customer_name,
          customer_phone: patchPayload.customer_phone,
          driver_name: patchPayload.driver_name,
          driver_phone: patchPayload.driver_phone,
          vehicle_number: patchPayload.vehicle_number,
          company_amount: patchPayload.my_amount,
          cost_amount: patchPayload.driver_amount,
          cash_collection: patchPayload.cash_collection,
          advance_amount: patchPayload.advance_amount,
          status: patchPayload.status,
        }
      );
      const allCrmChanges = [...crmTopChanges, ...trackingDiff];
      if (allCrmChanges.length > 0) {
        const prevHist = Array.isArray(prevTracking.edit_history) ? prevTracking.edit_history : [];
        nextTracking.edit_history = [
          {
            at: new Date().toISOString(),
            by: auth.user.email || 'admin',
            changes: allCrmChanges,
          },
          ...prevHist,
        ].slice(0, 50);
        patchPayload.app_tracking = nextTracking;
      }
      const { error: updErr } = await supabase.from('crm_booking_extensions').update(patchPayload).eq('id', id);
      if (updErr) return NextResponse.json({ success: false, message: updErr.message }, { status: 500 });
      const khataSync = await syncPartnerBookingToKhata(supabase, {
        ref: patchPayload.booking_ref || extRow.booking_ref || id,
        legacyId: id,
        route: patchPayload.route_display,
        tripDate: String(patchPayload.booking_date || '').slice(0, 10),
        partnerName: patchPayload.referrer_name || extRow.referrer_name || 'Agam Chaudhary',
        partnerPhone: patchPayload.referrer_phone || extRow.referrer_phone || '9005859887',
        shareAmount: Math.round((extProfitLoss / 2) * 100) / 100,
        postedBy: String(nextTracking.posted_by_name || ''),
        commissionHeldBy: String(nextTracking.commission_received_by || 'Admin (Urgent Taxis)'),
        adminReceived: String(nextTracking.profit_received_by_admin || 'pending'),
        partnerShareStatus: String(nextTracking.partner_share_status || 'pending'),
        partnerTransferMode: String(nextTracking.partner_transfer_mode || 'UPI'),
        partnerTransferUtr: String(nextTracking.partner_transfer_utr || ''),
        partnerTransferDate: String(nextTracking.partner_transfer_date || ''),
        partnerAdvancePaid: /agam|partner/i.test(String(nextTracking.advance_payer_name || '')) ? Number(nextTracking.advance_amount || 0) : 0,
        breakdownNote: buildProfitBreakdownText({
          companyAmount,
          costAmount,
          extraKmAmt: Number(nextTracking.company_recv_extra_km_amt || 0),
          tdsEnabled: nextTracking.company_recv_tds_enabled !== false,
          tdsAmount: nextTracking.company_recv_tds_amount,
          razorpayFee: nextTracking.company_recv_razorpay_fee,
          companyRecvStatus: nextTracking.company_recv_status || 'awaiting_mail',
          minBalDeduction: nextTracking.company_recv_min_balance_deduction,
          penaltyBorneBy: extBorneBy,
          totalPenalty: extTotalPenalty,
        }),
        actorId: auth.user.id || null,
      });
      await syncLinkPayoutToKhata(supabase, {
        ref: patchPayload.booking_ref || extRow.booking_ref || id,
        legacyId: id,
        route: patchPayload.route_display,
        status: String(nextTracking.company_recv_status || 'awaiting_mail'),
        amount: Number(nextTracking.company_recv_amount || 0),
        accountName: String(nextTracking.company_recv_account || 'Admin (Urgent Taxis)'),
        utr: String(nextTracking.company_recv_utr || ''),
        recvDate: String(nextTracking.company_recv_date || ''),
        actorId: auth.user.id || null,
      });
      await syncDriverWarningToDb(supabase, {
        driverPhone: patchPayload.driver_phone,
        driverName: patchPayload.driver_name,
        bookingRef: patchPayload.booking_ref || extRow.booking_ref || id,
        tripDate: String(patchPayload.booking_date || '').slice(0, 10),
        flagged: Boolean(nextTracking.driver_warning_flag || extTotalPenalty > 0 || Number(nextTracking.cancellation_penalty || 0) > 0),
        reason: String(nextTracking.driver_warning_note || nextTracking.penalty_notes || nextTracking.cancelled_reason || ''),
        penaltyAmount: extTotalPenalty + Number(nextTracking.cancellation_penalty || 0),
      });
      return NextResponse.json({ success: true, entry: { id, source: 'crm_upcoming', ...patchPayload }, khataSync, changes: allCrmChanges });
    }

    if (fetchErr || !existing) {
      return NextResponse.json({ success: false, message: 'Partner booking not found.' }, { status: 404 });
    }

    const prev = (existing.metadata || {}) as Record<string, any>;
    const companyAmount =
      body.company_amount !== undefined ? Number(body.company_amount || 0) : Number(prev.company_amount || 0);
    const costAmount =
      body.cost_amount !== undefined ? Number(body.cost_amount || 0) : Number(prev.cost_amount || 0);
    const mergedPenaltyObj = {
      penalty_app_not_used: body.penalty_app_not_used ?? prev.penalty_app_not_used ?? 0,
      penalty_late_pickup: body.penalty_late_pickup ?? prev.penalty_late_pickup ?? 0,
      penalty_trip_not_ended: body.penalty_trip_not_ended ?? prev.penalty_trip_not_ended ?? 0,
      penalty_billing_issue: body.penalty_billing_issue ?? prev.penalty_billing_issue ?? 0,
      penalty_behaviour: body.penalty_behaviour ?? prev.penalty_behaviour ?? 0,
      penalty_other: body.penalty_other ?? prev.penalty_other ?? 0,
    };
    const totalPenalty = calcTotalPenalty(mergedPenaltyObj);
    const noShowAmount = Math.max(0, Number(body.no_show_amount ?? prev.no_show_amount ?? 0));
    const noShowReceived = Math.max(0, Number(body.no_show_received ?? prev.no_show_received ?? 0));
    const penaltyBorneBy = (body.penalty_borne_by ?? prev.penalty_borne_by) === 'shared' ? 'shared' : 'driver';
    const nextServedSt = String(body.served_status ?? prev.served_status ?? '').toLowerCase();
    const nextCancelledBy = String(body.cancelled_by ?? prev.cancelled_by ?? 'customer');
    const nextCancelPenStatus = String(body.cancellation_penalty_status ?? prev.cancellation_penalty_status ?? 'active');
    const nextCancelPen = nextCancelledBy === 'our_side' && nextCancelPenStatus !== 'waived' ? Math.max(0, Number(body.cancellation_penalty ?? prev.cancellation_penalty ?? 0)) : 0;
    const nextDriverName = body.driver_name !== undefined ? String(body.driver_name || '') : String(prev.driver_name || '');
    const nextRecvSt = String(body.company_recv_status ?? prev.company_recv_status ?? 'awaiting_mail');
    const profitLoss = calcServerNetProfit({
      companyAmount,
      costAmount,
      extraKmAmt: Number(body.company_recv_extra_km_amt ?? prev.company_recv_extra_km_amt ?? 0),
      tdsEnabled: (body.company_recv_tds_enabled ?? prev.company_recv_tds_enabled) !== false,
      tdsAmount: body.company_recv_tds_amount ?? prev.company_recv_tds_amount,
      razorpayFee: body.company_recv_razorpay_fee ?? prev.company_recv_razorpay_fee,
      companyRecvStatus: nextRecvSt,
      minBalDeduction: body.company_recv_min_balance_deduction ?? prev.company_recv_min_balance_deduction,
      noShowReceived,
      noShowAmount,
      penaltyBorneBy,
      totalPenalty,
      isCancelled: nextServedSt === 'cancelled' || nextServedSt === 'not_served',
      cancelPenAmt: nextCancelPen,
      driverName: nextDriverName,
    });
    const shareEach = Math.round((profitLoss / 2) * 100) / 100;
    const receivedAmount =
      body.received_amount !== undefined ? Math.max(0, Number(body.received_amount || 0)) : Number(prev.received_amount ?? companyAmount);
    const pendingAmount = Math.max(0, Math.round((companyAmount - receivedAmount) * 100) / 100);
    const payStatus =
      companyAmount > 0 && pendingAmount <= 0 ? 'received' : receivedAmount > 0 ? 'partial' : 'pending';

    const updated: Record<string, any> = {
      ...prev,
      ...(body.platform_ref !== undefined ? { platform_ref: String(body.platform_ref).trim() } : {}),
      ...(body.partner_name !== undefined ? { partner_name: String(body.partner_name).trim() } : {}),
      ...(body.partner_phone !== undefined ? { partner_phone: String(body.partner_phone).trim() } : {}),
      ...(body.platform !== undefined ? { platform: String(body.platform).trim() } : {}),
      ...(body.booking_source !== undefined ? { booking_source: String(body.booking_source).trim() } : {}),
      ...(body.company_recv_status !== undefined ? { company_recv_status: String(body.company_recv_status).trim() } : {}),
      ...(body.company_recv_amount !== undefined ? { company_recv_amount: String(body.company_recv_amount ?? '').trim() } : {}),
      ...(body.company_recv_expected_date !== undefined ? { company_recv_expected_date: String(body.company_recv_expected_date).trim() } : {}),
      ...(body.company_recv_expected_time !== undefined ? { company_recv_expected_time: String(body.company_recv_expected_time).trim() } : {}),
      ...(body.company_recv_link !== undefined ? { company_recv_link: String(body.company_recv_link).trim() } : {}),
      ...(body.company_recv_link_proof_url !== undefined ? { company_recv_link_proof_url: String(body.company_recv_link_proof_url).trim() } : {}),
      ...(body.company_recv_proof_url !== undefined ? { company_recv_proof_url: String(body.company_recv_proof_url).trim() } : {}),
      ...(body.company_recv_tds_enabled !== undefined ? { company_recv_tds_enabled: Boolean(body.company_recv_tds_enabled) } : {}),
      ...(body.company_recv_tds_amount !== undefined ? { company_recv_tds_amount: String(body.company_recv_tds_amount ?? '').trim() } : {}),
      ...(body.company_recv_extra_km_amt !== undefined ? { company_recv_extra_km_amt: String(body.company_recv_extra_km_amt ?? '').trim() } : {}),
      ...(body.company_recv_min_balance_deduction !== undefined ? { company_recv_min_balance_deduction: String(body.company_recv_min_balance_deduction ?? '0').trim() } : {}),
      ...(body.company_recv_non_deposit_balance !== undefined ? { company_recv_non_deposit_balance: String(body.company_recv_non_deposit_balance ?? '').trim() } : {}),
      ...(body.company_recv_link_expiry !== undefined ? { company_recv_link_expiry: String(body.company_recv_link_expiry).trim() } : {}),
      ...(body.company_recv_razorpay_fee !== undefined ? { company_recv_razorpay_fee: String(body.company_recv_razorpay_fee ?? '4').trim() } : {}),
      ...(body.company_recv_wallet_amount !== undefined ? { company_recv_wallet_amount: String(body.company_recv_wallet_amount ?? '').trim() } : {}),
      ...(body.company_recv_wallet_reason !== undefined ? { company_recv_wallet_reason: String(body.company_recv_wallet_reason).trim() } : {}),
      ...(body.company_recv_wallet_proof_url !== undefined ? { company_recv_wallet_proof_url: String(body.company_recv_wallet_proof_url).trim() } : {}),
      ...(body.company_recv_wallet_history !== undefined ? { company_recv_wallet_history: Array.isArray(body.company_recv_wallet_history) ? body.company_recv_wallet_history : [] } : {}),
      ...(body.company_recv_account !== undefined ? { company_recv_account: String(body.company_recv_account).trim() } : {}),
      ...(body.company_recv_account_detail !== undefined ? { company_recv_account_detail: String(body.company_recv_account_detail).trim() } : {}),
      ...(body.company_recv_utr !== undefined ? { company_recv_utr: String(body.company_recv_utr).trim() } : {}),
      ...(body.company_recv_date !== undefined ? { company_recv_date: String(body.company_recv_date).trim() } : {}),
      ...(body.company_recv_time !== undefined ? { company_recv_time: String(body.company_recv_time).trim() } : {}),
      ...(body.done_platform !== undefined ? { done_platform: String(body.done_platform).trim() } : {}),
      ...(body.done_by_name !== undefined ? { done_by_name: String(body.done_by_name).trim() } : {}),
      ...(body.done_by_phone !== undefined ? { done_by_phone: String(body.done_by_phone).trim() } : {}),
      ...(body.group_name !== undefined ? { group_name: String(body.group_name).trim() } : {}),
      ...(body.source_panel_name !== undefined ? { source_panel_name: String(body.source_panel_name).trim() } : {}),
      ...(body.trip_type !== undefined ? { trip_type: String(body.trip_type).trim() } : {}),
      ...(body.vehicle_category !== undefined ? { vehicle_category: String(body.vehicle_category).trim() } : {}),
      ...(body.assigned_vehicle_category !== undefined ? { assigned_vehicle_category: String(body.assigned_vehicle_category).trim() } : {}),
      ...(body.accept_date !== undefined ? { accept_date: String(body.accept_date).trim() } : {}),
      ...(body.trip_date !== undefined ? { trip_date: String(body.trip_date).trim() } : {}),
      ...(body.trip_time !== undefined ? { trip_time: String(body.trip_time).trim() } : {}),
      ...(body.return_date !== undefined ? { return_date: String(body.return_date).trim() } : {}),
      ...(body.return_time !== undefined ? { return_time: String(body.return_time).trim() } : {}),
      ...(body.rental_package !== undefined ? { rental_package: String(body.rental_package).trim() } : {}),
      ...(body.stops !== undefined ? { stops: Array.isArray(body.stops) ? body.stops.map((s: any) => String(s || '').trim()).filter(Boolean) : [] } : {}),
      ...(body.km_limit !== undefined ? { km_limit: String(body.km_limit ?? '').trim() } : {}),
      ...(body.extra_km_rate !== undefined ? { extra_km_rate: String(body.extra_km_rate ?? '').trim() } : {}),
      ...(body.addons !== undefined ? { addons: Array.isArray(body.addons) ? body.addons : [] } : {}),
      ...(body.pickup !== undefined ? { pickup: String(body.pickup).trim() } : {}),
      ...(body.drop !== undefined ? { drop: String(body.drop).trim() } : {}),
      ...(body.exact_pickup_address !== undefined ? { exact_pickup_address: String(body.exact_pickup_address).trim() } : {}),
      ...(body.exact_drop_address !== undefined ? { exact_drop_address: String(body.exact_drop_address).trim() } : {}),
      ...(body.customer_name !== undefined ? { customer_name: String(body.customer_name).trim() } : {}),
      ...(body.customer_phone !== undefined ? { customer_phone: String(body.customer_phone).trim() } : {}),
      ...(body.driver_id !== undefined ? { driver_id: String(body.driver_id).trim() } : {}),
      ...(body.driver_name !== undefined ? { driver_name: String(body.driver_name).trim() } : {}),
      ...(body.driver_phone !== undefined ? { driver_phone: String(body.driver_phone).trim() } : {}),
      ...(body.fleet_id !== undefined ? { fleet_id: String(body.fleet_id).trim() } : {}),
      ...(body.vehicle_number !== undefined ? { vehicle_number: String(body.vehicle_number).trim().toUpperCase() } : {}),
      ...(body.vehicle_brand_model !== undefined ? { vehicle_brand_model: String(body.vehicle_brand_model).trim() } : {}),
      ...(body.vehicle_fuel_type !== undefined ? { vehicle_fuel_type: String(body.vehicle_fuel_type).trim() } : {}),
      ...(body.driver_transfer_status !== undefined ? { driver_transfer_status: body.driver_transfer_status === 'done' ? 'done' : 'pending' } : {}),
      ...(body.driver_transfer_mode !== undefined ? { driver_transfer_mode: String(body.driver_transfer_mode).trim() } : {}),
      ...(body.driver_transfer_amount !== undefined ? { driver_transfer_amount: Math.max(0, Number(body.driver_transfer_amount || 0)) } : {}),
      ...(body.driver_transfer_sender !== undefined ? { driver_transfer_sender: String(body.driver_transfer_sender).trim() } : {}),
      ...(body.driver_transfer_utr !== undefined ? { driver_transfer_utr: String(body.driver_transfer_utr).trim() } : {}),
      ...(body.driver_transfer_date !== undefined ? { driver_transfer_date: String(body.driver_transfer_date).trim() } : {}),
      ...(body.driver_transfer_proof_url !== undefined ? { driver_transfer_proof_url: String(body.driver_transfer_proof_url).trim() } : {}),
      ...(body.driver_transfers !== undefined ? { driver_transfers: Array.isArray(body.driver_transfers) ? body.driver_transfers : [] } : {}),
      ...(body.posted_by_name !== undefined ? { posted_by_name: String(body.posted_by_name).trim() } : {}),
      ...(body.commission_received_by !== undefined ? { commission_received_by: String(body.commission_received_by).trim() } : {}),
      ...(body.profit_received_by_admin !== undefined ? { profit_received_by_admin: body.profit_received_by_admin === 'received' ? 'received' : 'pending' } : {}),
      ...(body.partner_received_from_amount !== undefined ? { partner_received_from_amount: Math.max(0, Number(body.partner_received_from_amount || 0)) } : {}),
      ...(body.partner_received_from_mode !== undefined ? { partner_received_from_mode: String(body.partner_received_from_mode).trim() } : {}),
      ...(body.partner_received_from_utr !== undefined ? { partner_received_from_utr: String(body.partner_received_from_utr).trim() } : {}),
      ...(body.partner_received_from_proof_url !== undefined ? { partner_received_from_proof_url: String(body.partner_received_from_proof_url).trim() } : {}),
      ...(body.partner_share_status !== undefined ? { partner_share_status: body.partner_share_status === 'done' ? 'done' : 'pending' } : {}),
      ...(body.partner_transfer_mode !== undefined ? { partner_transfer_mode: String(body.partner_transfer_mode).trim() } : {}),
      ...(body.partner_transfer_utr !== undefined ? { partner_transfer_utr: String(body.partner_transfer_utr).trim() } : {}),
      ...(body.partner_transfer_date !== undefined ? { partner_transfer_date: String(body.partner_transfer_date).trim() } : {}),
      ...(body.partner_payment_proof_url !== undefined ? { partner_payment_proof_url: String(body.partner_payment_proof_url).trim() } : {}),
      ...(body.extra_cash_settlement_status !== undefined ? { extra_cash_settlement_status: body.extra_cash_settlement_status === 'received' ? 'received' : 'pending' } : {}),
      ...(body.extra_cash_settlement_utr !== undefined ? { extra_cash_settlement_utr: String(body.extra_cash_settlement_utr).trim() } : {}),
      ...(body.extra_cash_settlement_proof_url !== undefined ? { extra_cash_settlement_proof_url: String(body.extra_cash_settlement_proof_url).trim() } : {}),
      ...(body.total_booking_amount !== undefined ? { total_booking_amount: Math.max(0, Number(body.total_booking_amount || 0)) } : {}),
      ...(body.cash_collection !== undefined ? { cash_collection: Math.max(0, Number(body.cash_collection || 0)) } : {}),
      ...(body.advance_amount !== undefined ? { advance_amount: Math.max(0, Number(body.advance_amount || 0)) } : {}),
      ...(body.advance_payment_mode !== undefined ? { advance_payment_mode: String(body.advance_payment_mode).trim() } : {}),
      ...(body.advance_payer_name !== undefined ? { advance_payer_name: String(body.advance_payer_name).trim() } : {}),
      ...(body.advance_utr !== undefined ? { advance_utr: String(body.advance_utr).trim() } : {}),
      ...(body.advance_proof_url !== undefined ? { advance_proof_url: String(body.advance_proof_url).trim() } : {}),
      ...(body.advance_refund_status !== undefined ? { advance_refund_status: String(body.advance_refund_status).trim() } : {}),
      ...(body.advance_refund_to !== undefined ? { advance_refund_to: String(body.advance_refund_to).trim() } : {}),
      ...(body.advance_refund_utr !== undefined ? { advance_refund_utr: String(body.advance_refund_utr).trim() } : {}),
      ...(body.advance_refund_date !== undefined ? { advance_refund_date: String(body.advance_refund_date).trim() } : {}),
      ...(body.advance_refund_expected_days !== undefined ? { advance_refund_expected_days: String(body.advance_refund_expected_days ?? '5').trim() } : {}),
      ...(body.advance_refund_processed_date !== undefined ? { advance_refund_processed_date: String(body.advance_refund_processed_date).trim() } : {}),
      ...(body.advance_refund_expected_date !== undefined ? { advance_refund_expected_date: String(body.advance_refund_expected_date).trim() } : {}),
      ...(body.advance_refund_source_method !== undefined ? { advance_refund_source_method: String(body.advance_refund_source_method).trim() } : {}),
      ...(body.served_status !== undefined ? { served_status: String(body.served_status).trim() } : {}),
      ...(body.trip_end_extra_km !== undefined ? { trip_end_extra_km: String(body.trip_end_extra_km ?? '').trim() } : {}),
      ...(body.trip_end_extra_km_amount !== undefined ? { trip_end_extra_km_amount: String(body.trip_end_extra_km_amount ?? '').trim() } : {}),
      ...(body.trip_end_new_cash_collect !== undefined ? { trip_end_new_cash_collect: String(body.trip_end_new_cash_collect ?? '').trim() } : {}),
      ...(body.trip_end_recovery_status !== undefined ? { trip_end_recovery_status: body.trip_end_recovery_status === 'received' ? 'received' : 'pending' } : {}),
      ...(body.trip_end_recovery_mode !== undefined ? { trip_end_recovery_mode: String(body.trip_end_recovery_mode).trim() } : {}),
      ...(body.trip_end_recovery_utr !== undefined ? { trip_end_recovery_utr: String(body.trip_end_recovery_utr).trim() } : {}),
      ...(body.trip_end_recovery_date !== undefined ? { trip_end_recovery_date: String(body.trip_end_recovery_date).trim() } : {}),
      ...(body.trip_end_recovery_proof_url !== undefined ? { trip_end_recovery_proof_url: String(body.trip_end_recovery_proof_url).trim() } : {}),
      ...(body.trip_end_extra_km_na !== undefined ? { trip_end_extra_km_na: Boolean(body.trip_end_extra_km_na) } : {}),
      ...(body.driver_balance_waived !== undefined ? { driver_balance_waived: Boolean(body.driver_balance_waived) } : {}),
      ...(body.driver_penalty_recovery_status !== undefined ? { driver_penalty_recovery_status: String(body.driver_penalty_recovery_status || 'pending').trim() } : {}),
      ...(body.driver_warning_flag !== undefined ? { driver_warning_flag: Boolean(body.driver_warning_flag) } : {}),
      ...(body.driver_warning_note !== undefined ? { driver_warning_note: String(body.driver_warning_note || '').trim() } : {}),
      ...(body.partner_qr_url !== undefined ? { partner_qr_url: String(body.partner_qr_url || '').trim() } : {}),
      ...(body.partner_overpay_status !== undefined ? { partner_overpay_status: body.partner_overpay_status === 'received' ? 'received' : 'pending' } : {}),
      ...(body.partner_overpay_utr !== undefined ? { partner_overpay_utr: String(body.partner_overpay_utr || '').trim() } : {}),
      ...(body.partner_overpay_date !== undefined ? { partner_overpay_date: String(body.partner_overpay_date || '').trim() } : {}),
      ...(body.partner_overpay_proof_url !== undefined ? { partner_overpay_proof_url: String(body.partner_overpay_proof_url || '').trim() } : {}),
      ...(body.cancelled_by !== undefined ? { cancelled_by: String(body.cancelled_by).trim() } : {}),
      ...(body.cancelled_reason !== undefined ? { cancelled_reason: String(body.cancelled_reason).trim() } : {}),
      ...(body.cancellation_penalty !== undefined ? { cancellation_penalty: Math.max(0, Number(body.cancellation_penalty || 0)) } : {}),
      ...(body.cancellation_penalty_status !== undefined ? { cancellation_penalty_status: String(body.cancellation_penalty_status).trim() } : {}),
      ...(body.cancellation_penalty_remarks !== undefined ? { cancellation_penalty_remarks: String(body.cancellation_penalty_remarks).trim() } : {}),
      ...(body.no_show_app_started_on_time !== undefined ? { no_show_app_started_on_time: String(body.no_show_app_started_on_time).trim() } : {}),
      ...(body.no_show_reached_on_time !== undefined ? { no_show_reached_on_time: String(body.no_show_reached_on_time).trim() } : {}),
      ...(body.no_show_marked_on_app !== undefined ? { no_show_marked_on_app: String(body.no_show_marked_on_app).trim() } : {}),
      penalty_borne_by: penaltyBorneBy,
      ...Object.fromEntries(Object.entries(mergedPenaltyObj).map(([k, v]) => [k, Math.max(0, Number(v || 0))])),
      ...(body.penalty_notes !== undefined ? { penalty_notes: String(body.penalty_notes).trim() } : {}),
      ...(body.no_show_amount !== undefined ? { no_show_amount: noShowAmount } : {}),
      ...(body.no_show_received !== undefined ? { no_show_received: noShowReceived } : {}),
      ...(body.no_show_paid_by !== undefined ? { no_show_paid_by: String(body.no_show_paid_by).trim() } : {}),
      total_penalty: totalPenalty,
      ...(body.notes !== undefined ? { notes: String(body.notes).trim() } : {}),
      company_amount: companyAmount,
      cost_amount: costAmount,
      profit_loss: profitLoss,
      urgent_taxis_share: shareEach,
      partner_share: shareEach,
      received_amount: receivedAmount,
      pending_amount: pendingAmount,
      platform_payment_status: payStatus,
      utr_reference: String(body.utr_reference ?? prev.utr_reference ?? '').trim(),
      updated_by: auth.user.email || 'admin',
      updated_at: new Date().toISOString(),
    };

    const diffChanges = computeEditDiff(prev, updated);
    if (diffChanges.length > 0) {
      const prevHist = Array.isArray(prev.edit_history) ? prev.edit_history : [];
      updated.edit_history = [
        {
          at: new Date().toISOString(),
          by: auth.user.email || 'admin',
          changes: diffChanges,
        },
        ...prevHist,
      ].slice(0, 50);
    } else if (Array.isArray(prev.edit_history)) {
      updated.edit_history = prev.edit_history;
    }

    const { error } = await supabase
      .from('crm_master_options')
      .update({
        value: `${updated.platform || 'Savaari'} ${updated.platform_ref || updated.trip_date || ''} (${updated.partner_name || 'Agam Chaudhary'})`,
        metadata: updated,
      })
      .eq('id', existing.id);
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });

    await ensureCustomerSaved(supabase, updated.customer_name, updated.customer_phone);

    const khataSync = await syncPartnerBookingToKhata(supabase, {
      ref: updated.platform_ref || id,
      legacyId: id,
      route: `${updated.pickup || ''} → ${updated.drop || ''}`,
      tripDate: String(updated.trip_date || '').slice(0, 10),
      partnerName: updated.partner_name || 'Agam Chaudhary',
      partnerPhone: updated.partner_phone || '9005859887',
      shareAmount: updated.partner_share,
      postedBy: String(updated.posted_by_name || ''),
      commissionHeldBy: String(updated.commission_received_by || 'Admin (Urgent Taxis)'),
      adminReceived: String(updated.profit_received_by_admin || 'pending'),
      partnerShareStatus: String(updated.partner_share_status || 'pending'),
      partnerTransferMode: String(updated.partner_transfer_mode || 'UPI'),
      partnerTransferUtr: String(updated.partner_transfer_utr || ''),
      partnerTransferDate: String(updated.partner_transfer_date || ''),
      partnerAdvancePaid: /agam|partner/i.test(String(updated.advance_payer_name || '')) ? Number(updated.advance_amount || 0) : 0,
      breakdownNote: buildProfitBreakdownText({
        companyAmount,
        costAmount,
        extraKmAmt: Number(updated.company_recv_extra_km_amt || 0),
        tdsEnabled: updated.company_recv_tds_enabled !== false,
        tdsAmount: updated.company_recv_tds_amount,
        razorpayFee: updated.company_recv_razorpay_fee,
        companyRecvStatus: updated.company_recv_status || 'awaiting_mail',
        minBalDeduction: updated.company_recv_min_balance_deduction,
        penaltyBorneBy,
        totalPenalty,
      }),
      actorId: auth.user.id || null,
    });
    await syncLinkPayoutToKhata(supabase, {
      ref: updated.platform_ref || id,
      legacyId: id,
      route: `${updated.pickup || ''} → ${updated.drop || ''}`,
      status: String(updated.company_recv_status || 'awaiting_mail'),
      amount: Number(updated.company_recv_amount || 0),
      accountName: String(updated.company_recv_account || 'Admin (Urgent Taxis)'),
      utr: String(updated.company_recv_utr || ''),
      recvDate: String(updated.company_recv_date || ''),
      actorId: auth.user.id || null,
    });
    await syncDriverWarningToDb(supabase, {
      driverPhone: updated.driver_phone,
      driverName: updated.driver_name,
      bookingRef: updated.platform_ref || id,
      tripDate: String(updated.trip_date || '').slice(0, 10),
      flagged: Boolean(updated.driver_warning_flag || totalPenalty > 0 || Number(updated.cancellation_penalty || 0) > 0),
      reason: String(updated.driver_warning_note || updated.penalty_notes || updated.cancelled_reason || ''),
      penaltyAmount: totalPenalty + Number(updated.cancellation_penalty || 0),
    });

    return NextResponse.json({ success: true, entry: updated, khataSync, changes: diffChanges });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}

import AdminShell from '@/components/admin/AdminShell';
import CrmBookingsPanel from '@/components/admin/CrmBookingsPanel';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import { supabaseAdmin } from '@/lib/supabase/admin';
import BookingsClient from './BookingsClient';

export const dynamic = 'force-dynamic';

export default async function AdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { supabase, currentUser } = await getAdminPageContext();
  const sp = await searchParams;
  const queryStr = typeof sp.query === 'string' ? sp.query.trim() : '';
  const statusFilter = typeof sp.status === 'string' ? sp.status.trim() : '';
  const page = Math.max(1, parseInt(typeof sp.page === 'string' ? sp.page : '1', 10) || 1);
  const openCreateDefault = sp.new === '1';

  const limit = 20;
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  let q = supabase.from('bookings').select(
    `
      id, booking_reference, category_id, trip_type, pickup_address, drop_address,
      pickup_datetime, status, payment_status, booking_source, internal_notes, created_at,
      customers ( id, full_name, phone, email ),
      fare_snapshots ( customer_payable, token_amount, balance_amount, breakdown_json ),
      fleet_assignments ( vendor_commission_payout, driver_allowance_payout, actual_fleet ( registration_number, vehicle_variants ( variant_name, fuel_type, vehicle_models ( brand_name, model_name ) ) ), drivers ( full_name, phone ) )
    `,
    { count: 'exact' }
  );

  if (statusFilter && statusFilter !== 'no_show') {
    const sf = statusFilter.toLowerCase();
    const mappedDbFilter =
      sf === 'served' ? 'completed' : sf === 'running' ? 'on_trip' : sf === 'cab_assigned' ? 'assigned' : sf;
    q = q.eq('status', mappedDbFilter);
  }
  if (queryStr) {
    q = q.or(`booking_reference.ilike.%${queryStr}%,pickup_address.ilike.%${queryStr}%,drop_address.ilike.%${queryStr}%`);
  }

  const adminSb = supabaseAdmin();
  const [bookingsRes, categoriesRes, driversRes, fleetRes, extRes, partnerOptRes, customersRes] = await Promise.all([
    q.order('created_at', { ascending: false }).range(from, to),
    supabase.from('vehicle_categories').select('id, name').eq('is_active', true).order('display_order'),
    supabase.from('drivers').select('id, full_name, phone').eq('is_active', true).order('full_name'),
    supabase
      .from('actual_fleet')
      .select('id, registration_number, vendor_id, vehicle_variants(variant_name, fuel_type, seating_capacity, vehicle_models(brand_name, model_name))')
      .eq('is_active', true),
    adminSb
      .from('crm_booking_extensions')
      .select('*')
      .or('booking_category.eq.upcoming,referrer_phone.eq.9005859887,referrer_name.ilike.%agam%')
      .order('created_at', { ascending: false })
      .limit(500),
    adminSb
      .from('crm_master_options')
      .select('normalized_value, metadata, created_at')
      .eq('category', 'partner_booking_5050')
      .order('created_at', { ascending: false })
      .limit(500),
    adminSb
      .from('customers')
      .select('id, full_name, phone')
      .order('full_name')
      .limit(500),
  ]);

  const realBookingsRaw = bookingsRes.data || [];
  const catNameById: Record<string, string> = {};
  for (const c of categoriesRes.data || []) {
    if (c?.id && c?.name) catNameById[c.id] = c.name;
  }
  const realBookingIds = realBookingsRaw.map((b: any) => b.id).filter(Boolean);
  let paidByBookingId: Record<string, number> = {};
  if (realBookingIds.length > 0) {
    const [{ data: payRows }, { data: txRows }] = await Promise.all([
      adminSb
        .from('payments')
        .select('booking_id, amount, status')
        .in('booking_id', realBookingIds),
      adminSb
        .from('crm_master_options')
        .select('normalized_value, metadata')
        .eq('category', 'booking_payment_tx'),
    ]);
    const payTableMap: Record<string, number> = {};
    for (const p of payRows || []) {
      const st = String(p.status || '').toLowerCase();
      if (st === 'failed' || st === 'cancelled' || st === 'refunded' || st === 'rejected') continue;
      payTableMap[p.booking_id] = Math.round(((payTableMap[p.booking_id] || 0) + Number(p.amount || 0)) * 100) / 100;
    }
    const txMap: Record<string, number> = {};
    for (const r of txRows || []) {
      const bid = String(r.normalized_value || '').split('__')[0];
      if (!bid) continue;
      const m = (r.metadata || {}) as Record<string, any>;
      const amt = Number(m.amount || 0);
      const delta = m.stage === 'refund' ? -amt : amt;
      txMap[bid] = Math.round(((txMap[bid] || 0) + delta) * 100) / 100;
    }
    for (const bid of realBookingIds) {
      paidByBookingId[bid] = Math.max(0, Number(payTableMap[bid] || 0), Number(txMap[bid] || 0));
    }
  }
  const realBookings = realBookingsRaw.map((b: any) => {
    const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
    const totalAmt = Number(snap?.customer_payable || 0);
    const ledgerPaid = Number(paidByBookingId[b.id] || 0);
    const paySt = String(b.payment_status || '').toLowerCase();
    const isMarkedPaid = paySt === 'paid';
    const isMarkedPartial = paySt === 'partial' || paySt === 'partially_paid';
    const snapAdv = Number(snap?.token_amount || 0);
    const effectivePaid = isMarkedPaid
      ? totalAmt
      : ledgerPaid > 0
        ? Math.min(totalAmt, ledgerPaid)
        : isMarkedPartial
          ? Math.min(totalAmt, snapAdv)
          : 0;
    const effectiveCashCollect = Math.max(0, Math.round((totalAmt - effectivePaid) * 100) / 100);
    const snapBdReal = (snap?.breakdown_json || {}) as Record<string, any>;
    const servedReal = String(snapBdReal.served_status || '').toLowerCase();
    const effectiveStatusReal =
      servedReal === 'no_show'
        ? 'no_show'
        : servedReal === 'served' || servedReal === 'completed'
          ? 'completed'
          : servedReal === 'running' || servedReal === 'on_trip'
            ? 'on_trip'
            : servedReal === 'assigned' || servedReal === 'cab_assigned'
              ? 'assigned'
              : servedReal === 'cancelled' || servedReal === 'not_served'
                ? 'cancelled'
                : b.status;
    return {
      ...b,
      status: effectiveStatusReal,
      vehicle_category: catNameById[b.category_id] || null,
      _paid_amount: effectivePaid,
      cash_collection: effectiveCashCollect,
    };
  });
  const realRefs = new Set(
    realBookings.map((b: any) => String(b.booking_reference || '').trim().toUpperCase()).filter(Boolean)
  );

  const buildIstIso = (d?: string | null, t?: string | null, fallback?: string) => {
    const cleanDate = String(d || '').trim().slice(0, 10);
    if (!cleanDate) return fallback || null;
    const rawTime = String(t || '').trim();
    const tm = rawTime.match(/^(\d{1,2}):(\d{2})/);
    if (tm) {
      return `${cleanDate}T${tm[1].padStart(2, '0')}:${tm[2]}:00+05:30`;
    }
    return `${cleanDate}T00:00:00+05:30`;
  };

  // Enrich fleet first so we can look up true brand/model/category by registration number for partner & CRM bookings
  const enrichedFleet = (fleetRes.data || []).map((v: any) => {
    const vr = Array.isArray(v.vehicle_variants) ? v.vehicle_variants[0] : v.vehicle_variants;
    const vm = Array.isArray(vr?.vehicle_models) ? vr.vehicle_models[0] : vr?.vehicle_models;
    const brandName = String(vm?.brand_name || '').trim();
    const modelName = String(vm?.model_name || vr?.variant_name || '').trim();
    return {
      id: v.id,
      registration_number: v.registration_number,
      vendor_id: v.vendor_id,
      brand_name: brandName || null,
      model_name: modelName || null,
      fuel_type: String(vr?.fuel_type || '').trim() || null,
      seating_capacity: vr?.seating_capacity ?? null,
    };
  });
  const normRegKey = (r?: string | null) => String(r || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const fleetByReg = new Map<string, (typeof enrichedFleet)[number]>();
  for (const fv of enrichedFleet) {
    const k = normRegKey(fv.registration_number);
    if (k) fleetByReg.set(k, fv);
  }

  // Merge Partner (Agam 50/50) & Upcoming/Accepted entries so they appear in All Bookings & filters
  const partnerOptRows = (partnerOptRes.data || []).map((r: any) => {
    const m = (r.metadata || {}) as Record<string, any>;
    const matchedFleet = m.vehicle_number ? fleetByReg.get(normRegKey(m.vehicle_number)) : undefined;
    const resolvedBrand = matchedFleet?.brand_name || m.vehicle_brand || null;
    const resolvedModel = matchedFleet?.model_name || m.vehicle_model || m.vehicle_brand_model || null;
    const companyAmt = Number(m.company_amount || 0);
    const pendingAmt = Math.max(0, Number(m.pending_amount ?? companyAmt));
    const cashColl = Number(m.cash_collection || 0);
    const hasTripTime = Boolean(String(m.trip_time || '').trim().match(/^(\d{1,2}):(\d{2})/));
    const served = String(m.served_status || '').toLowerCase();
    const mappedStatus =
      served === 'served' || served === 'completed'
        ? 'completed'
        : served === 'cancelled' || served === 'not_served'
          ? 'cancelled'
          : served === 'no_show'
            ? 'no_show'
            : served === 'running' || served === 'on_trip'
              ? 'on_trip'
              : served === 'assigned' || served === 'cab_assigned'
                ? 'assigned'
                : served === 'dispute'
                  ? 'dispute'
                  : 'confirmed';
    return {
      id: r.normalized_value,
      booking_reference: m.platform_ref || `${m.platform || 'PTR'}-${String(r.normalized_value).slice(-6)}`,
      trip_type: m.trip_type || 'one_way',
      vehicle_category: m.vehicle_category || m.category || 'Sedan',
      assigned_vehicle_category: m.assigned_vehicle_category || '',
      pickup_address: m.pickup || '—',
      drop_address: m.drop || '—',
      pickup_datetime: buildIstIso(m.trip_date, m.trip_time, r.created_at),
      _has_trip_time: hasTripTime,
      company_amount: companyAmt,
      cost_amount: Number(m.cost_amount || 0),
      penalty_amount: Number(m.total_penalty || 0),
      no_show_received: Number(m.no_show_received || 0),
      no_show_amount: Number(m.no_show_amount || 0),
      cancelled_by: m.cancelled_by || 'customer',
      cancellation_penalty: Number(m.cancellation_penalty || 0),
      cancellation_penalty_status: m.cancellation_penalty_status || 'active',
      cash_collection: cashColl,
      passenger_name: m.customer_name || m.passenger_name || '',
      passenger_phone: m.customer_phone || m.passenger_phone || '',
      status: mappedStatus,
      payment_status: m.platform_payment_status || 'pending',
      booking_source: `${m.platform || 'Partner'} (Agam 50/50)`,
      internal_notes: `[PARTNER_5050] Partner: ${m.partner_name || 'Agam Chaudhary'}`,
      created_at: r.created_at,
      customers: {
        full_name: m.partner_name || 'Agam Chaudhary',
        phone: m.partner_phone || '9005859887',
      },
      fare_snapshots: {
        customer_payable: companyAmt,
        token_amount: Number(m.advance_received || 0),
        balance_amount: pendingAmt,
      },
      fleet_assignments: m.driver_name || m.vehicle_number
        ? [{
            vendor_commission_payout: Number(m.cost_amount || 0),
            actual_fleet: {
              registration_number: m.vehicle_number || null,
              brand_name: resolvedBrand,
              model_name: resolvedModel,
              vehicle_brand_model: m.vehicle_brand_model || null,
              fuel_type: matchedFleet?.fuel_type || m.vehicle_fuel_type || null,
            },
            drivers: { full_name: m.driver_name || null, phone: m.driver_phone || null },
          }]
        : [],
      _partner_meta: m,
      driver_transfer_status: m.driver_transfer_status || 'pending',
      driver_transfer_sender: m.driver_transfer_sender || '',
      driver_transfer_amount: Number(m.driver_transfer_amount || 0),
      driver_transfers: Array.isArray(m.driver_transfers) ? m.driver_transfers : [],
      company_recv_status: m.company_recv_status === 'link_received' ? 'received' : (m.company_recv_status || 'awaiting_mail'),
      company_recv_account: m.company_recv_account || '',
      company_recv_amount: Number(m.company_recv_amount || 0),
      company_recv_tds_enabled: m.company_recv_tds_enabled !== false,
      company_recv_tds_amount: m.company_recv_tds_amount ?? '',
      company_recv_extra_km_amt: m.company_recv_extra_km_amt ?? '',
      company_recv_razorpay_fee: m.company_recv_razorpay_fee ?? '4',
      company_recv_min_balance_deduction: m.company_recv_min_balance_deduction ?? '0',
      partner_share_status: m.partner_share_status || 'pending',
      penalty_borne_by: m.penalty_borne_by || 'driver',
      advance_amount: Number(m.advance_amount || 0),
      advance_paid_by: m.advance_payer_name || m.advance_paid_by || '',
      advance_payer_name: m.advance_payer_name || m.advance_paid_by || '',
      advance_payment_mode: m.advance_payment_mode || m.advance_method || '',
      advance_refund_status: m.advance_refund_status || 'not_applicable',
      advance_refund_expected_date: m.advance_refund_expected_date || '',
      cancelled_reason: m.cancelled_reason || '',
      partner_overpay_status: m.partner_overpay_status || 'pending',
      extra_cash_settlement_status: m.extra_cash_settlement_status || 'pending',
      trip_end_recovery_status: m.trip_end_recovery_status || 'pending',
      _source: 'partner_crm',
      _partner_source: 'partner_split',
    };
  });

  const mergedRefs = new Set([
    ...realRefs,
    ...partnerOptRows.map((p: any) => String(p.booking_reference || '').trim().toUpperCase()).filter(Boolean),
  ]);

  const crmUpcomingRows = (extRes.data || [])
    .filter((ext: any) => {
      const ref = String(ext.booking_ref || '').trim().toUpperCase();
      return !ref || !mergedRefs.has(ref);
    })
    .map((ext: any) => {
      const companyAmt = Number(ext.my_amount || ext.total_booking_amount || 0);
      const recvAmt = ext.payment_received_from_platform ? companyAmt : Math.max(0, Number(ext.collection_amount || 0));
      const pendingAmt = Math.max(0, Math.round((companyAmt - recvAmt) * 100) / 100);
      const extTime = String(ext.app_tracking?.trip_time || ext.pickup_time || '').trim();
      const extHasTime = Boolean(extTime.match(/^(\d{1,2}):(\d{2})/));
      const extCashColl = Number(ext.cash_collection || 0);
      const extCostAmt = Number(ext.driver_amount || 0) + Number(ext.total_expense || 0);
      const extPenaltyAmt = Number(ext.total_penalty || 0);
      const extMatchedFleet = ext.vehicle_number ? fleetByReg.get(normRegKey(ext.vehicle_number)) : undefined;
      const extResolvedBrand = extMatchedFleet?.brand_name || ext.vehicle_brand || null;
      const extResolvedModel = extMatchedFleet?.model_name || ext.vehicle_model || null;
      return {
        id: ext.id,
        booking_reference: ext.booking_ref || 'UT-CRM',
        trip_type: String(ext.app_tracking?.trip_type || ext.trip_type || 'one_way').trim() || 'one_way',
        vehicle_category: ext.app_tracking?.vehicle_category || ext.vehicle_category || 'Sedan',
        assigned_vehicle_category: ext.app_tracking?.assigned_vehicle_category || '',
        pickup_address: ext.pickup_location || '—',
        drop_address: ext.drop_location || '—',
        pickup_datetime: buildIstIso(ext.booking_date, extTime, ext.created_at),
        _has_trip_time: extHasTime,
        company_amount: companyAmt,
        cost_amount: extCostAmt,
        penalty_amount: extPenaltyAmt,
        no_show_received: Number(ext.app_tracking?.no_show_received || ext.no_show_received || 0),
        no_show_amount: Number(ext.app_tracking?.no_show_amount || ext.no_show_amount || 0),
        cancelled_by: ext.app_tracking?.cancelled_by || 'customer',
        cancellation_penalty: Number(ext.app_tracking?.cancellation_penalty || 0),
        cancellation_penalty_status: ext.app_tracking?.cancellation_penalty_status || 'active',
        cash_collection: extCashColl,
        passenger_name: ext.customer_name || '',
        passenger_phone: ext.customer_phone || '',
        status: (() => {
          const inner = String(ext.app_tracking?.served_status || ext.status || '').toLowerCase();
          if (inner === 'served' || inner === 'completed') return 'completed';
          if (inner === 'cancelled' || inner === 'not_served') return 'cancelled';
          if (inner === 'no_show') return 'no_show';
          if (inner === 'running' || inner === 'on_trip') return 'on_trip';
          if (inner === 'assigned' || inner === 'cab_assigned') return 'assigned';
          if (inner === 'dispute') return 'dispute';
          return String(ext.booking_category || '').toLowerCase() === 'upcoming' ? 'confirmed' : (ext.status || 'confirmed');
        })(),
        payment_status: pendingAmt <= 0 && companyAmt > 0 ? 'paid' : recvAmt > 0 ? 'partial' : 'pending',
        booking_source: `${ext.platform_name || 'Savaari'} (Agam 50/50)`,
        internal_notes: `[PARTNER_5050] Upcoming/Accepted · ${ext.vehicle_category || 'Cab'}`,
        created_at: ext.created_at,
        customers: {
          full_name: ext.referrer_name || 'Agam Chaudhary',
          phone: ext.referrer_phone || '9005859887',
        },
        fare_snapshots: {
          customer_payable: companyAmt,
          token_amount: Number(ext.advance_amount || ext.advance_received || 0),
          balance_amount: pendingAmt,
        },
        fleet_assignments: ext.driver_name || ext.vehicle_number
          ? [{
              vendor_commission_payout: extCostAmt,
              actual_fleet: {
                registration_number: ext.vehicle_number || null,
                brand_name: extResolvedBrand,
                model_name: extResolvedModel,
                fuel_type: extMatchedFleet?.fuel_type || ext.fuel_type || ext.vehicle_fuel_type || null,
              },
              drivers: { full_name: ext.driver_name || null, phone: ext.driver_phone || null },
            }]
          : [],
        _partner_meta: {
          company_amount: companyAmt,
          cost_amount: extCostAmt,
          cash_collection: extCashColl,
          customer_amount: Number(ext.total_booking_amount || companyAmt),
          total_penalty: extPenaltyAmt,
          penalty_amount: extPenaltyAmt,
          penalty_borne_by: ext.app_tracking?.penalty_borne_by || 'driver',
          cancellation_penalty: Number(ext.app_tracking?.cancellation_penalty || 0),
          cancellation_penalty_status: ext.app_tracking?.cancellation_penalty_status || 'active',
          cancellation_penalty_remarks: ext.app_tracking?.cancellation_penalty_remarks || '',
          cancelled_by: ext.app_tracking?.cancelled_by || 'customer',
          cancelled_reason: ext.app_tracking?.cancelled_reason || '',
          no_show_app_started_on_time: ext.app_tracking?.no_show_app_started_on_time || '',
          no_show_reached_on_time: ext.app_tracking?.no_show_reached_on_time || '',
          no_show_marked_on_app: ext.app_tracking?.no_show_marked_on_app || '',
          no_show_paid_by: ext.app_tracking?.no_show_paid_by || '',
          no_show_amount: Number(ext.app_tracking?.no_show_amount || ext.no_show_amount || 0),
          no_show_received: Number(ext.app_tracking?.no_show_received || ext.no_show_received || 0),
          trip_end_extra_km: String(ext.app_tracking?.trip_end_extra_km ?? ''),
          trip_end_extra_km_amount: Number(ext.app_tracking?.trip_end_extra_km_amount || 0),
          trip_end_new_cash_collect: ext.app_tracking?.trip_end_new_cash_collect ?? '',
          penalty_notes: ext.app_tracking?.penalty_notes || '',
          driver_warning_flag: Boolean(ext.app_tracking?.driver_warning_flag),
          driver_warning_note: ext.app_tracking?.driver_warning_note || '',
          platform: ext.platform_name || 'Savaari',
          platform_payment_status: pendingAmt <= 0 && companyAmt > 0 ? 'paid' : recvAmt > 0 ? 'partial' : 'pending',
          driver_name: ext.driver_name || '',
          driver_phone: ext.driver_phone || '',
          vehicle_number: ext.vehicle_number || '',
          vehicle_brand: extResolvedBrand || '',
          vehicle_model: extResolvedModel || '',
          vehicle_fuel_type: extMatchedFleet?.fuel_type || ext.fuel_type || ext.vehicle_fuel_type || '',
          booking_posted_by: ext.app_tracking?.posted_by_name || ext.posted_by || '',
          driver_transfer_status: ext.app_tracking?.driver_transfer_status || (ext.driver_paid_flag ? 'done' : 'pending'),
          driver_transfer_sender: ext.app_tracking?.driver_transfer_sender || '',
          driver_transfer_amount: Number(ext.app_tracking?.driver_transfer_amount || 0),
          driver_transfers: Array.isArray(ext.app_tracking?.driver_transfers) ? ext.app_tracking.driver_transfers : [],
          company_recv_status: ext.app_tracking?.company_recv_status === 'link_received' ? 'received' : (ext.app_tracking?.company_recv_status || 'awaiting_mail'),
          company_recv_account: ext.app_tracking?.company_recv_account || '',
          company_recv_amount: Number(ext.app_tracking?.company_recv_amount || 0),
          company_recv_tds_enabled: ext.app_tracking?.company_recv_tds_enabled !== false,
          company_recv_tds_amount: ext.app_tracking?.company_recv_tds_amount ?? '',
          company_recv_extra_km_amt: ext.app_tracking?.company_recv_extra_km_amt ?? '',
          company_recv_razorpay_fee: ext.app_tracking?.company_recv_razorpay_fee ?? '4',
          company_recv_min_balance_deduction: ext.app_tracking?.company_recv_min_balance_deduction ?? '0',
          partner_share_status: ext.app_tracking?.partner_share_status || 'pending',
          advance_amount: Number(ext.advance_amount || ext.advance_received || 0),
          advance_paid_by: ext.advance_paid_by || ext.app_tracking?.advance_payer_name || '',
          advance_payer_name: ext.advance_paid_by || ext.app_tracking?.advance_payer_name || '',
          advance_refund_status: ext.app_tracking?.advance_refund_status || 'not_applicable',
          advance_refund_expected_date: ext.app_tracking?.advance_refund_expected_date || '',
          partner_overpay_status: ext.app_tracking?.partner_overpay_status || 'pending',
          extra_cash_settlement_status: ext.app_tracking?.extra_cash_settlement_status || 'pending',
          trip_end_recovery_status: ext.app_tracking?.trip_end_recovery_status || 'pending',
        },
        driver_transfer_status: ext.app_tracking?.driver_transfer_status || (ext.driver_paid_flag ? 'done' : 'pending'),
        driver_transfer_sender: ext.app_tracking?.driver_transfer_sender || '',
        driver_transfer_amount: Number(ext.app_tracking?.driver_transfer_amount || 0),
        driver_transfers: Array.isArray(ext.app_tracking?.driver_transfers) ? ext.app_tracking.driver_transfers : [],
        company_recv_status: ext.app_tracking?.company_recv_status === 'link_received' ? 'received' : (ext.app_tracking?.company_recv_status || 'awaiting_mail'),
        company_recv_account: ext.app_tracking?.company_recv_account || '',
        company_recv_amount: Number(ext.app_tracking?.company_recv_amount || 0),
        partner_share_status: ext.app_tracking?.partner_share_status || 'pending',
        penalty_borne_by: ext.app_tracking?.penalty_borne_by || 'driver',
        advance_amount: Number(ext.advance_amount || ext.advance_received || 0),
        advance_paid_by: ext.advance_paid_by || ext.app_tracking?.advance_payer_name || '',
        advance_payer_name: ext.advance_paid_by || ext.app_tracking?.advance_payer_name || '',
        advance_payment_mode: ext.advance_mode || ext.app_tracking?.advance_payment_mode || '',
        advance_refund_status: ext.app_tracking?.advance_refund_status || 'not_applicable',
        advance_refund_expected_date: ext.app_tracking?.advance_refund_expected_date || '',
        cancelled_reason: ext.app_tracking?.cancelled_reason || '',
        partner_overpay_status: ext.app_tracking?.partner_overpay_status || 'pending',
        extra_cash_settlement_status: ext.app_tracking?.extra_cash_settlement_status || 'pending',
        trip_end_recovery_status: ext.app_tracking?.trip_end_recovery_status || 'pending',
        _source: 'partner_crm',
        _partner_source: 'crm_upcoming',
      };
    });



  const allMerged = [...crmUpcomingRows, ...partnerOptRows, ...realBookings];
  const matchesBookingQuery = (b: any, rawQ: string) => {
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    const cust = Array.isArray(b.customers) ? b.customers[0] : b.customers;
    const fa = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
    const hay = [
      b.booking_reference,
      b.booking_source,
      b.status,
      b.trip_type,
      b.vehicle_category,
      b.assigned_vehicle_category,
      b.pickup_address,
      b.drop_address,
      b.passenger_name,
      b.passenger_phone,
      cust?.full_name,
      cust?.phone,
      cust?.email,
      fa?.drivers?.full_name,
      fa?.drivers?.phone,
      fa?.actual_fleet?.registration_number,
      fa?.actual_fleet?.brand_name,
      fa?.actual_fleet?.model_name,
      b._partner_meta?.platform_ref,
      b._partner_meta?.driver_name,
      b._partner_meta?.driver_phone,
      b._partner_meta?.vehicle_number,
      b._partner_meta?.vehicle_brand_model,
      b._partner_meta?.group_name,
      b._partner_meta?.source_panel_name,
      b.internal_notes,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  };
  const combinedBookings = queryStr
    ? allMerged.filter((b: any) => {
        if (statusFilter && String(b.status || '').toLowerCase() !== statusFilter.toLowerCase()) return false;
        return matchesBookingQuery(b, queryStr);
      })
    : statusFilter
      ? allMerged.filter((b: any) => String(b.status || '').toLowerCase() === statusFilter.toLowerCase())
      : page === 1
        ? allMerged
        : realBookings;

  const totalPages = Math.max(1, Math.ceil((bookingsRes.count || 0) / limit));

  return (
    <AdminShell user={currentUser}>
      <CrmBookingsPanel>
        <BookingsClient
          initialBookings={combinedBookings}
          categories={categoriesRes.data || []}
          drivers={driversRes.data || []}
          fleet={enrichedFleet}
          customers={customersRes.data || []}
          initialQuery={queryStr}
          initialStatus={statusFilter}
          initialPage={page}
          totalPages={totalPages}
          openCreateDefault={openCreateDefault}
        />
      </CrmBookingsPanel>
    </AdminShell>
  );
}

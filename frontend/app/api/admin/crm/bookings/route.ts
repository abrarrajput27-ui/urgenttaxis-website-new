import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';
import {
  calcGroupSettlement,
  calcMyfExpectedSaturday,
  calcMyfMyAmount,
  calcOurVehicleProfit,
  calcOutsiderProfit,
  formatVehicleNumber,
  inferSeatingCapacity,
  normalizeKey,
  normalizePhone,
  round2,
  type CngEntry,
  type StateTaxEntry,
  type TollEntry,
} from '@/lib/crm/calculations';

const ALLOWED_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'operations', 'finance'];

async function upsertMasterOption(
  sb: ReturnType<typeof supabaseAdmin>,
  category: string,
  rawVal: string | null | undefined,
  metadata: Record<string, unknown> = {}
) {
  const value = String(rawVal || '').trim();
  if (!value) return;
  const normalized_value = normalizeKey(value);
  const { data: ex } = await sb
    .from('crm_master_options')
    .select('id, use_count, metadata')
    .eq('category', category)
    .eq('normalized_value', normalized_value)
    .maybeSingle();
  if (ex) {
    await sb
      .from('crm_master_options')
      .update({
        metadata: { ...(ex.metadata || {}), ...metadata },
        use_count: (ex.use_count || 1) + 1,
        last_used_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', ex.id);
  } else {
    await sb.from('crm_master_options').insert({ category, value, normalized_value, metadata });
  }
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const category = searchParams.get('category') || '';
  const sb = supabaseAdmin();

  try {
    let q = sb
      .from('crm_booking_extensions')
      .select('*')
      .order('booking_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(300);
    if (category && ['our_vehicle', 'outsider', 'upcoming'].includes(category)) {
      q = q.eq('booking_category', category);
    }
    const [bookRes, warnRes] = await Promise.all([
      q,
      sb.from('crm_driver_warnings').select('*').order('trip_date', { ascending: false }).limit(200),
    ]);

    if (bookRes.error) {
      return NextResponse.json({
        success: true,
        bookings: [],
        warnings: [],
        migrationPending: true,
        message: 'Run migration 035_urgent_taxis_crm_master.sql to enable extended CRM booking tables.',
      });
    }
    return NextResponse.json({
      success: true,
      bookings: bookRes.data || [],
      warnings: warnRes.data || [],
    });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Error loading CRM bookings' }, { status: 500 });
  }
}

function computeBookingPayload(body: Record<string, unknown>) {
  const booking_category = (['our_vehicle', 'outsider', 'upcoming'].includes(String(body.booking_category))
    ? String(body.booking_category)
    : 'our_vehicle') as 'our_vehicle' | 'outsider' | 'upcoming';

  const pickup_location = String(body.pickup_location || '').trim();
  const drop_location = String(body.drop_location || '').trim();
  const route_display = pickup_location && drop_location ? `${pickup_location} → ${drop_location}` : String(body.route_display || '').trim();
  const trip_type = String(body.trip_type || 'One-Way Outstation');
  const isRoundTrip = trip_type.toLowerCase().includes('round');
  const total_days = isRoundTrip ? Math.max(1, Number(body.total_days) || 1) : 1;

  const vehicle_number = formatVehicleNumber(String(body.vehicle_number || ''));
  const vehicle_model = String(body.vehicle_model || '').trim();
  const vehicle_category = String(body.vehicle_category || 'Sedan').trim();
  const seating_capacity = Number(body.seating_capacity) || inferSeatingCapacity(vehicle_model, vehicle_category);

  const platform_name = String(body.platform_name || 'Direct').trim();
  const total_booking_amount = round2(Number(body.total_booking_amount) || 0);
  const isMYF = platform_name.toUpperCase() === 'MYF';
  const myf_deduction_pct = isMYF ? 20 : 0;
  const my_amount = isMYF
    ? calcMyfMyAmount(total_booking_amount)
    : round2(Number(body.my_amount) || 0);

  const cash_collection = round2(Number(body.cash_collection) || 0);
  const online_collection = round2(Number(body.online_collection) || 0);
  const collection_amount = round2(Number(body.collection_amount) || cash_collection + online_collection);

  const cngEntries: CngEntry[] = Array.isArray(body.cng_entries) ? (body.cng_entries as CngEntry[]) : [];
  const tollEntries: TollEntry[] = Array.isArray(body.toll_entries) ? (body.toll_entries as TollEntry[]) : [];
  const stateTaxEntries: StateTaxEntry[] = Array.isArray(body.state_tax_entries) ? (body.state_tax_entries as StateTaxEntry[]) : [];

  const petrol_running_km = round2(Number(body.petrol_running_km) || 0);
  const petrol_filled_amount = round2(Number(body.petrol_filled_amount) || 0);
  const other_charges = round2(Number(body.other_charges) || 0);

  const driver_amount = round2(Number(body.driver_amount) || 0);
  const driver_paid_flag = Boolean(body.driver_paid_flag);
  const driver_payment_pending = driver_paid_flag ? 0 : round2(Math.max(0, Number(body.driver_payment_pending ?? driver_amount) || 0));

  let cng_total = 0;
  let toll_total = 0;
  let state_tax_total = 0;
  let total_expense = 0;
  let net_profit = 0;
  let vendor_settlement_payable = 0;
  let vendor_settlement_receivable = 0;

  const hasDriverAssigned = Boolean(String(body.driver_name || body.driver_phone || '').trim());
  if (booking_category === 'our_vehicle') {
    const res = calcOurVehicleProfit({
      myAmount: my_amount,
      cngEntries,
      tollEntries,
      stateTaxEntries,
      petrolFilledAmount: petrol_filled_amount,
      otherCharges: other_charges,
    });
    cng_total = res.cngTotal;
    toll_total = res.tollTotal;
    state_tax_total = res.stateTaxTotal;
    total_expense = res.totalExpense;
    net_profit = hasDriverAssigned ? res.netProfit : 0;
  } else if (booking_category === 'outsider') {
    const res = calcOutsiderProfit(my_amount, driver_amount);
    net_profit = hasDriverAssigned && driver_amount > 0 ? res.profit : 0;
    total_expense = driver_amount;
  } else {
    // upcoming
    const s = calcGroupSettlement(my_amount || total_booking_amount, cash_collection);
    vendor_settlement_payable = s.payableToVendor;
    vendor_settlement_receivable = s.receivableFromVendor;
    net_profit = hasDriverAssigned && driver_amount > 0 ? round2(my_amount - driver_amount) : 0;
  }

  const booking_date = String(body.booking_date || new Date().toISOString().slice(0, 10));
  const expected_myf_payout_date =
    isMYF && cash_collection === 0 ? calcMyfExpectedSaturday(booking_date) : null;

  const appTracking = (body.app_tracking && typeof body.app_tracking === 'object'
    ? body.app_tracking
    : {}) as Record<string, unknown>;
  const penaltyKeys = [
    'app_penalty',
    'late_penalty',
    'app_not_used_penalty',
    'trip_not_ended_penalty',
    'billing_penalty',
    'behaviour_penalty',
    'feedback_penalty',
    'other_penalty',
  ];
  const total_penalty = round2(
    penaltyKeys.reduce((sum, k) => sum + (Number(appTracking[k]) || 0), 0)
  );
  const lateMins = Number(appTracking.late_minutes) || 0;
  const extraKm = Number(appTracking.extra_km) || 0;
  const driver_risk_flag = Boolean(
    total_penalty > 0 || lateMins > 0 || extraKm > 0 || body.driver_risk_flag
  );

  return {
    booking_category,
    booking_ref: body.booking_ref ? String(body.booking_ref).trim() : `UT-CRM-${Date.now().toString().slice(-6)}`,
    status: String(body.status || 'active'),
    booking_date,
    accepted_date: body.accepted_date ? String(body.accepted_date) : null,
    pickup_location,
    drop_location,
    route_display,
    trip_type,
    total_days,
    journey_start_date: isRoundTrip && body.journey_start_date ? String(body.journey_start_date) : null,
    journey_end_date: isRoundTrip && body.journey_end_date ? String(body.journey_end_date) : null,
    customer_name: String(body.customer_name || '').trim() || null,
    customer_phone: normalizePhone(String(body.customer_phone || '')) || null,
    customer_alt_phone: normalizePhone(String(body.customer_alt_phone || '')) || null,
    customer_email: String(body.customer_email || '').trim() || null,
    passenger_count: Math.max(1, Number(body.passenger_count) || 1),
    review_followup_status: String(body.review_followup_status || 'pending'),
    review_sent: Boolean(body.review_sent),
    feedback_received: Boolean(body.feedback_received),
    customer_review: body.customer_review && typeof body.customer_review === 'object' ? body.customer_review : {},
    driver_name: String(body.driver_name || '').trim() || null,
    driver_phone: normalizePhone(String(body.driver_phone || '')) || null,
    vehicle_brand: String(body.vehicle_brand || '').trim() || null,
    vehicle_model: vehicle_model || null,
    vehicle_category,
    vehicle_number: vehicle_number || null,
    seating_capacity,
    fuel_type: String(body.fuel_type || '').trim() || null,
    platform_name,
    savaari_panel_name: String(body.savaari_panel_name || '').trim() || null,
    savaari_panel_phone: normalizePhone(String(body.savaari_panel_phone || '')) || null,
    vendor_name: String(body.vendor_name || '').trim() || null,
    vendor_phone: normalizePhone(String(body.vendor_phone || '')) || null,
    referrer_name: String(body.referrer_name || '').trim() || null,
    referrer_phone: normalizePhone(String(body.referrer_phone || '')) || null,
    referrer_vehicle: String(body.referrer_vehicle || '').trim() || null,
    referrer_commission: round2(Number(body.referrer_commission) || 0),
    total_booking_amount,
    my_amount,
    myf_deduction_pct,
    collection_amount,
    cash_collection,
    online_collection,
    collection_mode: String(body.collection_mode || 'Cash'),
    payment_received_from_platform: Boolean(body.payment_received_from_platform),
    payment_received_date: body.payment_received_date ? String(body.payment_received_date) : null,
    payment_received_account: String(body.payment_received_account || '').trim() || null,
    expected_myf_payout_date,
    advance_paid: Boolean(body.advance_paid),
    advance_amount: round2(Number(body.advance_amount) || 0),
    advance_paid_by: String(body.advance_paid_by || '').trim() || null,
    advance_mode: String(body.advance_mode || '').trim() || null,
    cng_entries: cngEntries,
    toll_entries: tollEntries,
    state_tax_entries: stateTaxEntries,
    cng_total,
    toll_total,
    state_tax_total,
    petrol_running_km,
    petrol_filled_amount,
    other_charges,
    other_charges_remarks: String(body.other_charges_remarks || '').trim() || null,
    total_expense,
    driver_amount,
    driver_paid_flag,
    driver_payment_pending,
    driver_payment_status: String(body.driver_payment_status || 'Pending'),
    vendor_settlement_payable,
    vendor_settlement_receivable,
    source_profit: round2(Number(body.source_profit) || 0),
    net_profit,
    app_used: Boolean(body.app_used),
    app_tracking: appTracking,
    total_penalty,
    driver_risk_flag,
    notes: String(body.notes || '').trim() || null,
  };
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const sb = supabaseAdmin();
    const action = String(body.action || 'create');

    // Convert Upcoming → Our Vehicle or Outsider without duplicating history
    if (action === 'convert' && body.source_id) {
      const target = body.target_category === 'our_vehicle' ? 'our_vehicle' : 'outsider';
      const { data: src, error: srcErr } = await sb
        .from('crm_booking_extensions')
        .select('*')
        .eq('id', body.source_id)
        .single();
      if (srcErr || !src) {
        return NextResponse.json({ success: false, message: 'Source upcoming booking not found' }, { status: 404 });
      }
      const merged = computeBookingPayload({
        ...src,
        ...body,
        booking_category: target,
        status: 'active',
      });
      const { data: created, error: cErr } = await sb
        .from('crm_booking_extensions')
        .insert({ ...merged, converted_from_id: src.id, created_by: auth.user.id })
        .select()
        .single();
      if (cErr) return NextResponse.json({ success: false, message: cErr.message }, { status: 500 });

      await sb
        .from('crm_booking_extensions')
        .update({ status: 'converted', converted_to_id: created.id, updated_at: new Date().toISOString() })
        .eq('id', src.id);

      return NextResponse.json({ success: true, booking: created, message: 'Saved Successfully' });
    }

    const payload = computeBookingPayload(body);
    if (!payload.pickup_location || !payload.drop_location) {
      return NextResponse.json({ success: false, message: 'Pickup and Drop locations are required' }, { status: 400 });
    }

    // Auto-save Reference permanently (deduped by normalized phone)
    let reference_id: string | null = null;
    if (payload.referrer_phone && payload.referrer_name) {
      const { data: exRef } = await sb
        .from('crm_references')
        .select('id')
        .eq('normalized_phone', payload.referrer_phone)
        .maybeSingle();
      if (exRef) {
        reference_id = exRef.id;
      } else {
        const { data: newRef } = await sb
          .from('crm_references')
          .insert({
            full_name: payload.referrer_name,
            phone: payload.referrer_phone,
            normalized_phone: payload.referrer_phone,
            vehicle_details: payload.referrer_vehicle,
            platform: payload.platform_name,
            commission_payable: payload.referrer_commission,
          })
          .select('id')
          .single();
        reference_id = newRef?.id || null;
      }
    }

    const { data, error } = await sb
      .from('crm_booking_extensions')
      .insert({ ...payload, reference_id, created_by: auth.user.id })
      .select()
      .single();

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });

    // Auto-record Driver risk warning when penalty / late / extra KM present
    if (payload.driver_risk_flag && payload.driver_phone && payload.driver_name) {
      const appT = payload.app_tracking as Record<string, unknown>;
      const reasons: string[] = [];
      if (Number(appT.late_minutes) > 0) reasons.push(`Late ${appT.late_minutes} min`);
      if (Number(appT.extra_km) > 0) reasons.push(`Extra KM ${appT.extra_km}`);
      if (payload.total_penalty > 0) reasons.push(`Penalty ₹${payload.total_penalty}`);
      if (reasons.length === 0) reasons.push('Flagged trip issue');

      await sb.from('crm_driver_warnings').insert({
        driver_name: payload.driver_name,
        driver_phone: payload.driver_phone,
        normalized_phone: payload.driver_phone,
        crm_booking_id: data.id,
        booking_ref: payload.booking_ref,
        trip_date: payload.booking_date,
        reason: reasons.join(', '),
        penalty_amount: payload.total_penalty,
        severity: payload.total_penalty >= 500 ? 'critical' : 'warning',
      });
    }

    // Auto-save reusable dropdown memory silently (best-effort)
    await Promise.all([
      upsertMasterOption(sb, 'route', payload.route_display),
      upsertMasterOption(sb, 'platform', payload.platform_name),
      upsertMasterOption(sb, 'collection_mode', payload.collection_mode),
      payload.vehicle_model
        ? upsertMasterOption(sb, 'vehicle_model', payload.vehicle_model, {
            brand: payload.vehicle_brand,
            category: payload.vehicle_category,
            seating_capacity: payload.seating_capacity,
            fuel_type: payload.fuel_type,
          })
        : Promise.resolve(),
      ...payload.cng_entries
        .filter((e) => e.location)
        .map((e) => upsertMasterOption(sb, 'fuel_location', e.location)),
      ...payload.toll_entries
        .filter((e) => e.toll_name)
        .map((e) =>
          upsertMasterOption(sb, 'toll', e.toll_name, {
            amount: e.amount,
            route: e.route || payload.route_display,
          })
        ),
      ...payload.state_tax_entries
        .filter((e) => e.state_name)
        .map((e) =>
          upsertMasterOption(sb, 'state_tax', e.state_name, {
            tax_type: e.tax_type,
            amount: e.amount,
          })
        ),
    ]);

    return NextResponse.json({ success: true, booking: data, message: 'Saved Successfully' });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Error While Saving' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminRoles(ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const id = String(body.id || '').trim();
    if (!id) return NextResponse.json({ success: false, message: 'Booking ID required' }, { status: 400 });

    const sb = supabaseAdmin();
    const { data: existing, error: exErr } = await sb
      .from('crm_booking_extensions')
      .select('*')
      .eq('id', id)
      .single();
    if (exErr || !existing) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 });

    const mergedAppTracking = {
      ...((existing.app_tracking && typeof existing.app_tracking === 'object' ? existing.app_tracking : {}) as Record<string, unknown>),
      ...((body.app_tracking && typeof body.app_tracking === 'object' ? body.app_tracking : {}) as Record<string, unknown>),
    };
    const payload = computeBookingPayload({
      ...existing,
      ...body,
      app_tracking: mergedAppTracking,
    });
    const { data, error } = await sb
      .from('crm_booking_extensions')
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });

    // If customer review marked rash driving / bad behaviour, flag driver warning
    const review = payload.customer_review as Record<string, unknown>;
    if (
      payload.feedback_received &&
      payload.driver_phone &&
      payload.driver_name &&
      (review.rash_driving === 'Yes' || Number(review.overall_rating || 5) <= 2)
    ) {
      await sb.from('crm_driver_warnings').insert({
        driver_name: payload.driver_name,
        driver_phone: payload.driver_phone,
        normalized_phone: payload.driver_phone,
        crm_booking_id: data.id,
        booking_ref: payload.booking_ref,
        trip_date: payload.booking_date,
        reason: review.rash_driving === 'Yes' ? 'Customer reported rash driving' : `Low rating (${review.overall_rating}/5)`,
        penalty_amount: 0,
        severity: 'warning',
      });
    }

    return NextResponse.json({ success: true, booking: data, message: 'Updated Successfully' });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Error While Saving' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdminRoles(['super_admin', 'admin']);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ success: false, message: 'ID required' }, { status: 400 });

  const sb = supabaseAdmin();
  const { error } = await sb.from('crm_booking_extensions').delete().eq('id', id);
  if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  return NextResponse.json({ success: true, message: 'Deleted Successfully' });
}

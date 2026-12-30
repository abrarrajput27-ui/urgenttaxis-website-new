import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { recordTimelineEvent } from '@/lib/bookings/timeline';

const WRITE_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'operations'];
const DELETE_ROLES = ['super_admin', 'admin'];

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  try {
    const body = await req.json();
    // Use authenticated user client (NOT service_role) so DB trigger enforce_driver_booking_transition()
    // sees auth.uid() and public.has_any_role(...) = true for admin/ops roles.
    const supabase = await supabaseServer();

    const updates: Record<string, unknown> = {};
    // booking_reference is read-only by default; only rename when explicitly requested
    if (body.allow_reference_rename === true && body.booking_reference && String(body.booking_reference).trim()) {
      updates.booking_reference = String(body.booking_reference).trim();
    }
    if (body.status || body.served_status) {
      const sRaw = String(body.status ?? body.served_status).trim().toLowerCase();
      updates.status =
        sRaw === 'cab_assigned'
          ? 'assigned'
          : sRaw === 'served'
            ? 'completed'
            : sRaw === 'running'
              ? 'on_trip'
              : sRaw === 'upcoming'
                ? 'confirmed'
                : sRaw === 'no_show' || sRaw === 'not_served'
                  ? 'cancelled'
                  : sRaw;
    }
    if (body.payment_status) updates.payment_status = body.payment_status;
    if (body.pickup_address) updates.pickup_address = body.pickup_address;
    if (body.drop_address !== undefined) updates.drop_address = body.drop_address;
    if (body.pickup_datetime) {
      const rawDt = String(body.pickup_datetime).trim();
      // Preserve IST (+05:30) for naive YYYY-MM-DDTHH:mm inputs on UTC Cloudflare Edge
      const hasOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(rawDt);
      const isoInput = !hasOffset && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(rawDt)
        ? `${rawDt.slice(0, 16)}:00+05:30`
        : rawDt;
      const parsed = new Date(isoInput);
      if (!Number.isNaN(parsed.getTime())) {
        updates.pickup_datetime = parsed.toISOString();
      }
    }
    if (body.internal_notes !== undefined) updates.internal_notes = body.internal_notes;
    if (body.booking_source) updates.booking_source = body.booking_source;
    if (body.category_id) updates.category_id = body.category_id;
    if (body.trip_type) {
      const rawTripType = String(body.trip_type);
      updates.trip_type = ['one_way', 'round_trip', 'local', 'airport'].includes(rawTripType)
        ? rawTripType
        : rawTripType === 'local_rental'
          ? 'local'
          : rawTripType === 'airport_transfer' || rawTripType === 'railway'
            ? 'airport'
            : 'one_way';
    }

    // Keep customer master updated while preserving international country codes (e.g. +61)
    if (body.customer_name || body.customer_phone || body.customer_email !== undefined) {
      const rawPhone = String(body.customer_phone || '').trim();
      const digitsAll = rawPhone.replace(/\D/g, '');
      const phoneE164 = rawPhone.startsWith('+')
        ? `+${digitsAll}`
        : digitsAll.length === 10
          ? `+91${digitsAll}`
          : digitsAll.length > 10
            ? `+${digitsAll}`
            : rawPhone;
      const { data: bkRow } = await supabase
        .from('bookings')
        .select('customer_id')
        .eq('id', id)
        .maybeSingle();
      if (bkRow?.customer_id) {
        const custPatch: Record<string, unknown> = {};
        if (body.customer_name) custPatch.full_name = String(body.customer_name).trim();
        if (phoneE164) {
          custPatch.phone = phoneE164;
          custPatch.phone_e164 = phoneE164;
        }
        if (body.customer_email !== undefined) {
          custPatch.email = body.customer_email ? String(body.customer_email).trim() : null;
        }
        if (Object.keys(custPatch).length > 0) {
          await supabase.from('customers').update(custPatch).eq('id', bkRow.customer_id);
        }
      }
    }

    const adminClient = supabaseAdmin();

    // Capture previous snapshot & booking state BEFORE updating for accurate before/after Update History
    const [{ data: prevBooking }, { data: prevSnap }] = await Promise.all([
      adminClient
        .from('bookings')
        .select('status, payment_status, pickup_address, drop_address, pickup_datetime, internal_notes')
        .eq('id', id)
        .maybeSingle(),
      adminClient
        .from('fare_snapshots')
        .select('id, customer_payable, token_amount, balance_amount, breakdown_json')
        .eq('booking_id', id)
        .maybeSingle(),
    ]);

    let updatedBooking: { id: string; status: string; internal_notes: string | null } | null = null;
    if (Object.keys(updates).length > 0) {
      const { data: updRow, error } = await supabase
        .from('bookings')
        .update(updates)
        .eq('id', id)
        .select('id, status, internal_notes')
        .single();
      if (error || !updRow) {
        return NextResponse.json({ success: false, message: error?.message || 'Booking update failed' }, { status: 400 });
      }
      updatedBooking = updRow;

      // Keep linked quotation's converted_booking_reference synced if booking_reference was renamed
      if (updates.booking_reference) {
        const { data: linkedQts } = await adminClient
          .from('quotations')
          .select('id, breakdown_json')
          .filter('breakdown_json->>converted_booking_id', 'eq', id);
        for (const qRow of linkedQts || []) {
          const qBd = typeof qRow.breakdown_json === 'object' && qRow.breakdown_json ? qRow.breakdown_json : {};
          await adminClient
            .from('quotations')
            .update({ breakdown_json: { ...qBd, converted_booking_reference: updates.booking_reference } })
            .eq('id', qRow.id);
        }
      }
    }

    const hasSettlementFields =
      body.customer_whatsapp !== undefined ||
      body.pickup_complete_address !== undefined ||
      body.drop_complete_address !== undefined ||
      body.large_bags !== undefined ||
      body.small_bags !== undefined ||
      body.luggage_carrier !== undefined ||
      body.child_seat !== undefined ||
      body.flight_number !== undefined ||
      body.special_notes !== undefined ||
      body.partner_only_profit !== undefined ||
      body.booking_source !== undefined ||
      body.served_status !== undefined ||
      body.cancelled_by !== undefined ||
      body.cancelled_reason !== undefined ||
      body.cancellation_penalty !== undefined ||
      body.cancellation_penalty_status !== undefined ||
      body.cancellation_penalty_remarks !== undefined ||
      body.no_show_app_started_on_time !== undefined ||
      body.no_show_reached_on_time !== undefined ||
      body.no_show_marked_on_app !== undefined ||
      body.no_show_amount !== undefined ||
      body.no_show_received !== undefined ||
      body.no_show_paid_by !== undefined ||
      body.trip_end_extra_km !== undefined ||
      body.trip_end_extra_km_amount !== undefined ||
      body.trip_end_new_cash_collect !== undefined ||
      body.trip_end_recovery_status !== undefined ||
      body.penalty_borne_by !== undefined ||
      body.penalty_total !== undefined ||
      body.penalty_notes !== undefined ||
      body.driver_warning_flag !== undefined ||
      body.driver_warning_note !== undefined ||
      body.driver_cash_collected !== undefined ||
      body.driver_settlement_status !== undefined ||
      body.driver_settlement_amount !== undefined ||
      body.driver_settlement_account !== undefined ||
      body.driver_settlement_mode !== undefined ||
      body.driver_settlement_ref !== undefined ||
      body.driver_settlement_date !== undefined ||
      body.driver_settlement_notes !== undefined ||
      body.driver_settlement_proof_name !== undefined ||
      body.driver_settlement_proof_path !== undefined ||
      body.driver_settlement_proof_url !== undefined ||
      body.driver_settlement_entries !== undefined ||
      body.partner_to_admin_status !== undefined ||
      body.partner_to_admin_amount !== undefined ||
      body.partner_to_admin_to !== undefined ||
      body.partner_to_admin_mode !== undefined ||
      body.partner_to_admin_ref !== undefined ||
      body.partner_to_admin_date !== undefined ||
      body.partner_to_admin_notes !== undefined ||
      body.partner_to_admin_proof_name !== undefined ||
      body.partner_to_admin_proof_path !== undefined ||
      body.partner_to_admin_proof_url !== undefined;

    if (hasSettlementFields || body.customer_fare !== undefined || body.advance_amount !== undefined || body.vendor_amount !== undefined || body.additional_expenses !== undefined || body.settlement_by !== undefined || body.payment_mode !== undefined || body.payment_ref !== undefined || body.proof_name !== undefined) {
      const fare = Math.max(0, Number(body.customer_fare ?? prevSnap?.customer_payable ?? 0));
      const adv = Math.max(0, Number(body.advance_amount ?? prevSnap?.token_amount ?? 0));
      const bal = Math.max(0, fare - adv);
      const prevBreakdown = typeof prevSnap?.breakdown_json === 'object' && prevSnap?.breakdown_json ? prevSnap.breakdown_json : {};
      const nextBreakdown = {
        ...prevBreakdown,
        vendor_amount: body.vendor_amount !== undefined ? Number(body.vendor_amount || 0) : Number((prevBreakdown as any).vendor_amount || 0),
        additional_expenses: body.additional_expenses !== undefined ? Number(body.additional_expenses || 0) : Number((prevBreakdown as any).additional_expenses || 0),
        ...(body.settlement_by !== undefined ? { settlement_by: String(body.settlement_by) } : {}),
        ...(body.payment_mode !== undefined ? { payment_mode: String(body.payment_mode) } : {}),
        ...(body.payment_ref !== undefined ? { payment_ref: String(body.payment_ref) } : {}),
        ...(body.proof_name !== undefined ? { proof_name: String(body.proof_name) } : {}),
        ...(body.customer_whatsapp !== undefined ? { customer_whatsapp: String(body.customer_whatsapp).trim() } : {}),
        ...(body.pickup_complete_address !== undefined ? { pickup_complete_address: String(body.pickup_complete_address).trim() } : {}),
        ...(body.drop_complete_address !== undefined ? { drop_complete_address: String(body.drop_complete_address).trim() } : {}),
        ...(body.large_bags !== undefined ? { large_bags: Math.max(0, Number(body.large_bags || 0)) } : {}),
        ...(body.small_bags !== undefined ? { small_bags: Math.max(0, Number(body.small_bags || 0)) } : {}),
        ...(body.luggage_carrier !== undefined ? { luggage_carrier: Boolean(body.luggage_carrier) } : {}),
        ...(body.child_seat !== undefined ? { child_seat: Boolean(body.child_seat) } : {}),
        ...(body.flight_number !== undefined ? { flight_number: String(body.flight_number).trim().toUpperCase() } : {}),
        ...(body.special_notes !== undefined ? { special_notes: String(body.special_notes).trim() } : {}),
        ...(body.booking_source !== undefined
          ? {
              partner_only_profit: /agam/i.test(String(body.booking_source)) && !String(body.booking_source).includes('50/50'),
              owner_contact_phone:
                /agam/i.test(String(body.booking_source)) && !String(body.booking_source).includes('50/50')
                  ? '+91 9005859887'
                  : undefined,
            }
          : {}),
        ...(body.served_status !== undefined
          ? { served_status: String(body.served_status).trim().toLowerCase() }
          : updates.status !== undefined
            ? {
                served_status:
                  updates.status === 'completed'
                    ? 'served'
                    : updates.status === 'on_trip'
                      ? 'running'
                      : updates.status === 'assigned'
                        ? 'assigned'
                        : updates.status === 'cancelled'
                          ? (prevBreakdown as any).served_status === 'no_show'
                            ? 'no_show'
                            : 'cancelled'
                          : 'upcoming',
              }
            : {}),
        ...(body.cancelled_by !== undefined ? { cancelled_by: String(body.cancelled_by).trim() } : {}),
        ...(body.cancelled_reason !== undefined ? { cancelled_reason: String(body.cancelled_reason).trim() } : {}),
        ...(body.cancellation_penalty !== undefined ? { cancellation_penalty: Math.max(0, Number(body.cancellation_penalty || 0)) } : {}),
        ...(body.cancellation_penalty_status !== undefined ? { cancellation_penalty_status: String(body.cancellation_penalty_status).trim() } : {}),
        ...(body.cancellation_penalty_remarks !== undefined ? { cancellation_penalty_remarks: String(body.cancellation_penalty_remarks).trim() } : {}),
        ...(body.no_show_app_started_on_time !== undefined ? { no_show_app_started_on_time: String(body.no_show_app_started_on_time).trim() } : {}),
        ...(body.no_show_reached_on_time !== undefined ? { no_show_reached_on_time: String(body.no_show_reached_on_time).trim() } : {}),
        ...(body.no_show_marked_on_app !== undefined ? { no_show_marked_on_app: String(body.no_show_marked_on_app).trim() } : {}),
        ...(body.no_show_amount !== undefined ? { no_show_amount: Math.max(0, Number(body.no_show_amount || 0)) } : {}),
        ...(body.no_show_received !== undefined ? { no_show_received: Math.max(0, Number(body.no_show_received || 0)) } : {}),
        ...(body.no_show_paid_by !== undefined ? { no_show_paid_by: String(body.no_show_paid_by).trim() } : {}),
        ...(body.trip_end_extra_km !== undefined ? { trip_end_extra_km: String(body.trip_end_extra_km ?? '').trim() } : {}),
        ...(body.trip_end_extra_km_amount !== undefined ? { trip_end_extra_km_amount: Math.max(0, Number(body.trip_end_extra_km_amount || 0)) } : {}),
        ...(body.trip_end_new_cash_collect !== undefined
          ? {
              trip_end_new_cash_collect:
                body.trip_end_new_cash_collect === '' ? '' : Math.max(0, Number(body.trip_end_new_cash_collect || 0)),
            }
          : {}),
        ...(body.trip_end_recovery_status !== undefined ? { trip_end_recovery_status: String(body.trip_end_recovery_status).trim() } : {}),
        ...(body.penalty_borne_by !== undefined ? { penalty_borne_by: String(body.penalty_borne_by) === 'shared' ? 'shared' : 'driver' } : {}),
        ...(body.penalty_total !== undefined ? { penalty_total: Math.max(0, Number(body.penalty_total || 0)) } : {}),
        ...(body.penalty_notes !== undefined ? { penalty_notes: String(body.penalty_notes).trim() } : {}),
        ...(body.driver_warning_flag !== undefined ? { driver_warning_flag: Boolean(body.driver_warning_flag) } : {}),
        ...(body.driver_warning_note !== undefined ? { driver_warning_note: String(body.driver_warning_note).trim() } : {}),
        ...(body.driver_cash_collected !== undefined ? { driver_cash_collected: Math.max(0, Number(body.driver_cash_collected || 0)) } : {}),
        ...(body.driver_settlement_status !== undefined ? { driver_settlement_status: String(body.driver_settlement_status) } : {}),
        ...(body.driver_settlement_amount !== undefined ? { driver_settlement_amount: Math.max(0, Number(body.driver_settlement_amount || 0)) } : {}),
        ...(body.driver_settlement_account !== undefined ? { driver_settlement_account: String(body.driver_settlement_account) } : {}),
        ...(body.driver_settlement_mode !== undefined ? { driver_settlement_mode: String(body.driver_settlement_mode) } : {}),
        ...(body.driver_settlement_ref !== undefined ? { driver_settlement_ref: String(body.driver_settlement_ref) } : {}),
        ...(body.driver_settlement_date !== undefined ? { driver_settlement_date: String(body.driver_settlement_date) } : {}),
        ...(body.driver_settlement_notes !== undefined ? { driver_settlement_notes: String(body.driver_settlement_notes) } : {}),
        ...(body.driver_settlement_proof_name !== undefined ? { driver_settlement_proof_name: String(body.driver_settlement_proof_name) } : {}),
        ...(body.driver_settlement_proof_path !== undefined ? { driver_settlement_proof_path: String(body.driver_settlement_proof_path) } : {}),
        ...(body.driver_settlement_proof_url !== undefined ? { driver_settlement_proof_url: String(body.driver_settlement_proof_url) } : {}),
        ...(Array.isArray(body.driver_settlement_entries) ? { driver_settlement_entries: body.driver_settlement_entries } : {}),
        ...(body.partner_to_admin_status !== undefined ? { partner_to_admin_status: String(body.partner_to_admin_status) } : {}),
        ...(body.partner_to_admin_amount !== undefined ? { partner_to_admin_amount: Math.max(0, Number(body.partner_to_admin_amount || 0)) } : {}),
        ...(body.partner_to_admin_to !== undefined ? { partner_to_admin_to: String(body.partner_to_admin_to) } : {}),
        ...(body.partner_to_admin_mode !== undefined ? { partner_to_admin_mode: String(body.partner_to_admin_mode) } : {}),
        ...(body.partner_to_admin_ref !== undefined ? { partner_to_admin_ref: String(body.partner_to_admin_ref) } : {}),
        ...(body.partner_to_admin_date !== undefined ? { partner_to_admin_date: String(body.partner_to_admin_date) } : {}),
        ...(body.partner_to_admin_notes !== undefined ? { partner_to_admin_notes: String(body.partner_to_admin_notes) } : {}),
        ...(body.partner_to_admin_proof_name !== undefined ? { partner_to_admin_proof_name: String(body.partner_to_admin_proof_name) } : {}),
        ...(body.partner_to_admin_proof_path !== undefined ? { partner_to_admin_proof_path: String(body.partner_to_admin_proof_path) } : {}),
        ...(body.partner_to_admin_proof_url !== undefined ? { partner_to_admin_proof_url: String(body.partner_to_admin_proof_url) } : {}),
      };

      if (prevSnap?.id) {
        const { error: snapErr } = await adminClient
          .from('fare_snapshots')
          .update({
            final_fare: fare,
            customer_payable: fare,
            token_amount: adv,
            balance_amount: bal,
            breakdown_json: nextBreakdown,
          })
          .eq('id', prevSnap.id);
        if (snapErr) {
          return NextResponse.json({ success: false, message: `Fare update failed: ${snapErr.message}` }, { status: 400 });
        }
      } else {
        const { error: snapErr } = await adminClient.from('fare_snapshots').insert({
          booking_id: id,
          automatic_fare: fare,
          final_fare: fare,
          customer_payable: fare,
          token_amount: adv,
          balance_amount: bal,
          breakdown_json: nextBreakdown,
        });
        if (snapErr) {
          return NextResponse.json({ success: false, message: `Fare snapshot insert failed: ${snapErr.message}` }, { status: 400 });
        }
      }

      // Auto-sync payment_status when advance/fare changes unless explicitly overridden
      if (!body.payment_status) {
        const autoPayStatus = fare > 0 && adv >= fare ? 'paid' : adv > 0 ? 'partially_paid' : 'unpaid';
        if (autoPayStatus !== prevBooking?.payment_status) {
          // Use authenticated user client (NOT service_role) so DB trigger enforce_driver_booking_transition() passes
          const { error: psErr } = await supabase.from('bookings').update({ payment_status: autoPayStatus }).eq('id', id);
          if (psErr) {
            return NextResponse.json({ success: false, message: `Payment status sync failed: ${psErr.message}` }, { status: 400 });
          }
        }
      }
    }

    if (body.fleet_id && body.driver_id) {
      // Capture previous assignment for reassignment history (never delete history!)
      const [{ data: prevAssign }, { data: drvRow }, { data: fltRow }, { data: bkRefRow }] = await Promise.all([
        adminClient
          .from('fleet_assignments')
          .select('fleet_id, driver_id, drivers(full_name, phone), actual_fleet:fleet_id(registration_number)')
          .eq('booking_id', id)
          .maybeSingle(),
        adminClient.from('drivers').select('id, full_name, phone').eq('id', body.driver_id).maybeSingle(),
        adminClient.from('actual_fleet').select('id, registration_number').eq('id', body.fleet_id).maybeSingle(),
        adminClient.from('bookings').select('booking_reference, status').eq('id', id).maybeSingle(),
      ]);

      if (!drvRow || !fltRow) {
        return NextResponse.json({ success: false, message: 'Valid driver and vehicle are required for cab assignment.' }, { status: 400 });
      }

      const isReassign = Boolean(
        prevAssign?.driver_id && (prevAssign.driver_id !== body.driver_id || prevAssign.fleet_id !== body.fleet_id)
      );

      await adminClient.from('fleet_assignments').delete().eq('booking_id', id);
      const { error: assignErr } = await adminClient.from('fleet_assignments').insert({
        booking_id: id,
        fleet_id: body.fleet_id,
        driver_id: body.driver_id,
        driver_allowance_payout: body.driver_allowance !== undefined ? Number(body.driver_allowance) : null,
        vendor_commission_payout: body.vendor_amount !== undefined ? Number(body.vendor_amount) : null,
        assigned_by_user_id: auth.user.id,
      });
      if (assignErr) return NextResponse.json({ success: false, message: assignErr.message }, { status: 400 });

      // Automatically transition operational status to 'assigned' whenever both driver & vehicle are assigned
      // and the booking is still in 'pending' or 'confirmed' state (even if the form echoed the old status!).
      const effectiveStatus = String(updatedBooking?.status || bkRefRow?.status || prevBooking?.status || 'pending').toLowerCase();
      if (['pending', 'confirmed'].includes(effectiveStatus)) {
        const { data: promoted, error: autoStErr } = await supabase
          .from('bookings')
          .update({ status: 'assigned' })
          .eq('id', id)
          .select('id, status, internal_notes')
          .single();
        if (autoStErr) {
          return NextResponse.json({ success: false, message: `Auto cab_assigned status update failed: ${autoStErr.message}` }, { status: 400 });
        }
        if (promoted) updatedBooking = promoted;
      }

      const prevDrv: any = Array.isArray(prevAssign?.drivers) ? prevAssign.drivers[0] : prevAssign?.drivers;
      const prevFlt: any = Array.isArray(prevAssign?.actual_fleet) ? prevAssign.actual_fleet[0] : prevAssign?.actual_fleet;

      await recordTimelineEvent(adminClient, {
        booking_id: id,
        booking_reference: bkRefRow?.booking_reference || id,
        event_type: isReassign ? 'cab_reassigned' : 'cab_assigned',
        previous_status: effectiveStatus,
        new_status: ['pending', 'confirmed'].includes(effectiveStatus) ? 'assigned' : effectiveStatus,
        changed_by: auth.user.email || 'admin',
        changed_by_role: auth.roles.includes('super_admin') || auth.roles.includes('admin') ? 'Admin' : 'Staff',
        source: 'automatic',
        driver_name: drvRow.full_name,
        driver_phone: drvRow.phone,
        vehicle_reg: fltRow.registration_number || undefined,
        allowDuplicate: isReassign,
        remarks: isReassign
          ? `Reassigned from ${prevDrv?.full_name || 'N/A'} (${prevFlt?.registration_number || 'N/A'}) to ${drvRow.full_name} (${fltRow.registration_number || 'N/A'})`
          : `Auto-assigned cab: ${drvRow.full_name} (${drvRow.phone}) · ${fltRow.registration_number || 'N/A'}`,
      });
    }

    // Record manual status changes in timeline (with duplicate protection)
    if (body.status && body.status !== prevBooking?.status) {
      const map: Record<string, any> = {
        confirmed: 'confirmed',
        assigned: 'cab_assigned',
        on_trip: 'trip_started',
        completed: 'completed',
        cancelled: 'cancelled',
      };
      const tlType = map[String(body.status)];
      if (tlType) {
        const { data: refRow } = await adminClient.from('bookings').select('booking_reference').eq('id', id).maybeSingle();
        await recordTimelineEvent(adminClient, {
          booking_id: id,
          booking_reference: refRow?.booking_reference || id,
          event_type: tlType,
          previous_status: prevBooking?.status || null,
          new_status: String(body.status),
          changed_by: auth.user.email || 'admin',
          changed_by_role: auth.roles.includes('super_admin') || auth.roles.includes('admin') ? 'Admin' : 'Staff',
          source: 'manual',
          remarks: String(body.edit_reason || '').trim() || undefined,
        });
      }
    }

    // Sync driver warning / penalty alerts into crm_driver_warnings (matches partner-split parity)
    if (
      body.driver_warning_flag === true ||
      Number(body.penalty_total || 0) > 0 ||
      Number(body.cancellation_penalty || 0) > 0
    ) {
      try {
        const [{ data: bkInfo }, { data: faInfo }] = await Promise.all([
          adminClient.from('bookings').select('booking_reference, pickup_datetime').eq('id', id).maybeSingle(),
          adminClient.from('fleet_assignments').select('drivers(full_name, phone)').eq('booking_id', id).maybeSingle(),
        ]);
        const drvObj: any = Array.isArray(faInfo?.drivers) ? faInfo.drivers[0] : faInfo?.drivers;
        const phone10 = String(body.driver_phone || drvObj?.phone || '').replace(/\D/g, '').slice(-10);
        const rawPhone = String(body.driver_phone || drvObj?.phone || phone10).trim();
        const bkRef = String(bkInfo?.booking_reference || id).trim();
        const totalPen = Math.max(0, Number(body.penalty_total || 0)) + Math.max(0, Number(body.cancellation_penalty || 0));
        if (phone10.length >= 10 && bkRef) {
          const { data: exWarn } = await adminClient
            .from('crm_driver_warnings')
            .select('id')
            .eq('normalized_phone', phone10)
            .eq('booking_ref', bkRef)
            .limit(1)
            .maybeSingle();
          const reasonParts = [
            body.driver_warning_note ? String(body.driver_warning_note).trim() : '',
            Number(body.penalty_total || 0) > 0 ? `Trip Penalty: ₹${Number(body.penalty_total)}` : '',
            Number(body.cancellation_penalty || 0) > 0 ? `Cancellation Penalty: ₹${Number(body.cancellation_penalty)}` : '',
            body.penalty_notes ? String(body.penalty_notes).trim() : '',
            body.cancelled_reason ? `Cancel Reason: ${String(body.cancelled_reason).trim()}` : '',
          ].filter(Boolean);
          const warnPayload = {
            normalized_phone: phone10,
            driver_phone: rawPhone || phone10,
            driver_name: String(body.driver_name || drvObj?.full_name || 'Unknown Driver').trim() || 'Unknown Driver',
            booking_ref: bkRef,
            trip_date: String(bkInfo?.pickup_datetime || new Date().toISOString()).slice(0, 10),
            reason: reasonParts.join(' · ') || 'Penalty / Warning flagged on booking',
            penalty_amount: totalPen,
            severity: totalPen >= 1000 ? 'critical' : totalPen > 0 ? 'warning' : 'info',
            resolved: !body.driver_warning_flag && totalPen <= 0,
          };
          if (exWarn?.id) {
            await adminClient.from('crm_driver_warnings').update(warnPayload).eq('id', exWarn.id);
          } else if (body.driver_warning_flag || totalPen > 0) {
            await adminClient.from('crm_driver_warnings').insert(warnPayload);
          }
        }
      } catch (warnErr: unknown) {
        console.warn('[BOOKING_DRIVER_WARNING_SYNC]', warnErr instanceof Error ? warnErr.message : warnErr);
      }
    }

    await adminClient.from('audit_logs').insert({
      user_id: auth.user.id,
      action: body.edit_reason ? 'CRM_BOOKING_EDITED' : 'CRM_BOOKING_UPDATED',
      entity_name: 'bookings',
      entity_id: id,
      old_values: {
        status: prevBooking?.status,
        payment_status: prevBooking?.payment_status,
        customer_fare: prevSnap?.customer_payable,
        advance_amount: prevSnap?.token_amount,
        balance_amount: prevSnap?.balance_amount,
      },
      new_values: {
        ...updates,
        ...(body.customer_fare !== undefined ? { customer_fare: Number(body.customer_fare) } : {}),
        ...(body.advance_amount !== undefined ? { advance_amount: Number(body.advance_amount) } : {}),
        ...(body.vendor_amount !== undefined ? { vendor_amount: Number(body.vendor_amount) } : {}),
        ...(body.settlement_by ? { settlement_by: String(body.settlement_by) } : {}),
        ...(body.payment_mode ? { payment_mode: String(body.payment_mode) } : {}),
        ...(body.payment_ref ? { payment_ref: String(body.payment_ref) } : {}),
        ...(body.proof_name ? { proof_name: String(body.proof_name) } : {}),
        ...(body.fleet_id ? { fleet_id: body.fleet_id } : {}),
        ...(body.driver_id ? { driver_id: body.driver_id } : {}),
        ...(body.edit_reason ? { edit_reason: String(body.edit_reason).trim() } : {}),
        edited_by: auth.user.email || 'admin',
      },
    });

    // Compute exact before -> after changes for the live Success Popup
    const changes: Array<{ field: string; from: string; to: string }> = [];
    const addChange = (field: string, fromVal: unknown, toVal: unknown) => {
      const f = fromVal === undefined || fromVal === null ? '' : String(fromVal).trim();
      const t = toVal === undefined || toVal === null ? '' : String(toVal).trim();
      if (f === t) return;
      if (f !== '' && t !== '' && !Number.isNaN(Number(f)) && !Number.isNaN(Number(t)) && Number(f) === Number(t)) return;
      changes.push({ field, from: f || '—', to: t || '—' });
    };
    if (updates.status !== undefined) addChange('status', prevBooking?.status, updates.status);
    if (updates.payment_status !== undefined) addChange('payment status', prevBooking?.payment_status, updates.payment_status);
    if (updates.pickup_address !== undefined) addChange('pickup address', prevBooking?.pickup_address, updates.pickup_address);
    if (updates.drop_address !== undefined) addChange('drop address', prevBooking?.drop_address, updates.drop_address);
    if (updates.pickup_datetime !== undefined) addChange('pickup datetime', prevBooking?.pickup_datetime, updates.pickup_datetime);
    if (body.customer_fare !== undefined) addChange('customer fare', prevSnap?.customer_payable, Number(body.customer_fare));
    if (body.advance_amount !== undefined) addChange('advance amount', prevSnap?.token_amount, Number(body.advance_amount));
    if (body.vendor_amount !== undefined) addChange('vendor amount', (prevSnap?.breakdown_json as any)?.vendor_amount, Number(body.vendor_amount));
    const prevBdLog = (prevSnap?.breakdown_json || {}) as Record<string, any>;
    if (body.customer_whatsapp !== undefined) addChange('customer whatsapp', prevBdLog.customer_whatsapp, body.customer_whatsapp);
    if (body.served_status !== undefined) addChange('served status', prevBdLog.served_status, body.served_status);
    if (body.cancelled_by !== undefined) addChange('cancelled by', prevBdLog.cancelled_by, body.cancelled_by);
    if (body.cancelled_reason !== undefined) addChange('reason', prevBdLog.cancelled_reason, body.cancelled_reason);
    if (body.cancellation_penalty !== undefined) addChange('cancellation penalty', prevBdLog.cancellation_penalty, Number(body.cancellation_penalty || 0));
    if (body.cancellation_penalty_status !== undefined) addChange('penalty status', prevBdLog.cancellation_penalty_status, body.cancellation_penalty_status);
    if (body.no_show_amount !== undefined) addChange('no-show paid', prevBdLog.no_show_amount, Number(body.no_show_amount || 0));
    if (body.no_show_received !== undefined) addChange('no-show received', prevBdLog.no_show_received, Number(body.no_show_received || 0));
    if (body.no_show_paid_by !== undefined) addChange('no-show paid by', prevBdLog.no_show_paid_by, body.no_show_paid_by);
    if (body.trip_end_extra_km !== undefined) addChange('extra km', prevBdLog.trip_end_extra_km, body.trip_end_extra_km);
    if (body.trip_end_extra_km_amount !== undefined) addChange('extra km amt', prevBdLog.trip_end_extra_km_amount, Number(body.trip_end_extra_km_amount || 0));
    if (body.trip_end_recovery_status !== undefined) addChange('recovery status', prevBdLog.trip_end_recovery_status, body.trip_end_recovery_status);
    if (body.penalty_total !== undefined) addChange('penalty total', prevBdLog.penalty_total, Number(body.penalty_total || 0));
    if (body.driver_cash_collected !== undefined) addChange('driver cash collected', prevBdLog.driver_cash_collected, Number(body.driver_cash_collected || 0));
    if (body.driver_settlement_status !== undefined) addChange('driver settlement', prevBdLog.driver_settlement_status, body.driver_settlement_status);
    if (body.driver_settlement_account !== undefined) addChange('settlement account', prevBdLog.driver_settlement_account, body.driver_settlement_account);
    if (body.partner_to_admin_status !== undefined) addChange('partner to admin', prevBdLog.partner_to_admin_status, body.partner_to_admin_status);
    if (body.partner_to_admin_status !== undefined) addChange('partner to admin', prevBdLog.partner_to_admin_status, body.partner_to_admin_status);
    if (body.partner_to_admin_amount !== undefined) addChange('partner to admin amt', prevBdLog.partner_to_admin_amount, Number(body.partner_to_admin_amount || 0));
    if (body.partner_to_admin_to !== undefined) addChange('partner to admin by', prevBdLog.partner_to_admin_to, body.partner_to_admin_to);
    if (body.partner_to_admin_mode !== undefined) addChange('partner to admin mode', prevBdLog.partner_to_admin_mode, body.partner_to_admin_mode);
    if (body.partner_to_admin_ref !== undefined) addChange('partner to admin ref', prevBdLog.partner_to_admin_ref, body.partner_to_admin_ref);
    if (body.partner_to_admin_date !== undefined) addChange('partner to admin date', prevBdLog.partner_to_admin_date, body.partner_to_admin_date);
    if (body.pickup_complete_address !== undefined) addChange('pickup full address', prevBdLog.pickup_complete_address, body.pickup_complete_address);
    if (body.drop_complete_address !== undefined) addChange('drop full address', prevBdLog.drop_complete_address, body.drop_complete_address);
    if (body.large_bags !== undefined) addChange('large bags', prevBdLog.large_bags, Number(body.large_bags || 0));
    if (body.small_bags !== undefined) addChange('small bags', prevBdLog.small_bags, Number(body.small_bags || 0));
    if (body.luggage_carrier !== undefined) addChange('luggage carrier', prevBdLog.luggage_carrier, Boolean(body.luggage_carrier));
    if (body.child_seat !== undefined) addChange('child seat', prevBdLog.child_seat, Boolean(body.child_seat));
    if (body.flight_number !== undefined) addChange('flight number', prevBdLog.flight_number, body.flight_number);
    if (body.special_notes !== undefined) addChange('special notes', prevBdLog.special_notes, body.special_notes);
    if (body.driver_warning_flag !== undefined) addChange('driver warning flag', prevBdLog.driver_warning_flag, body.driver_warning_flag);

    return NextResponse.json({ success: true, booking: updatedBooking, changes });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminRoles(DELETE_ROLES);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  try {
    const adminClient = supabaseAdmin();
    const { data: existing } = await adminClient
      .from('bookings')
      .select('id, booking_reference, status, customer_id')
      .eq('id', id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ success: false, message: 'Booking not found' }, { status: 404 });
    }

    const [{ count: payCount }, { count: invCount }, { count: splitTxCount }] = await Promise.all([
      adminClient.from('payments').select('id', { count: 'exact', head: true }).eq('booking_id', id),
      adminClient.from('invoices').select('id', { count: 'exact', head: true }).eq('booking_id', id),
      adminClient
        .from('crm_master_options')
        .select('id', { count: 'exact', head: true })
        .eq('category', 'booking_payment_tx')
        .like('normalized_value', `${id}__%`),
    ]);

    const totalPayLinks = (payCount || 0) + (splitTxCount || 0);
    const forceHardDelete = req.nextUrl.searchParams.get('force') === 'true';
    if ((totalPayLinks > 0 || (invCount || 0) > 0) && !forceHardDelete) {
      return NextResponse.json(
        {
          success: false,
          has_financial_links: true,
          payments_count: payCount || 0,
          split_tx_count: splitTxCount || 0,
          invoices_count: invCount || 0,
          message: `Cannot hard-delete: ${totalPayLinks} payment record(s) (${payCount || 0} gateway + ${splitTxCount || 0} split tx) and ${invCount || 0} invoice(s) linked. Reconcile financial records first or pass force=true.`,
        },
        { status: 409 }
      );
    }

    const reason = (req.nextUrl.searchParams.get('reason') || 'Hard deleted by super_admin').trim();

    await adminClient.from('audit_logs').insert({
      user_id: auth.user.id,
      action: 'CRM_BOOKING_HARD_DELETED',
      entity_name: 'bookings',
      entity_id: id,
      old_values: {
        ...existing,
        payments_count: payCount || 0,
        split_tx_count: splitTxCount || 0,
        invoices_count: invCount || 0,
        reason,
        deleted_by: auth.user.email || 'super_admin',
      },
    });

    await adminClient.from('fleet_assignments').delete().eq('booking_id', id);
    await adminClient.from('fare_snapshots').delete().eq('booking_id', id);
    const { error: delErr } = await adminClient.from('bookings').delete().eq('id', id);
    if (delErr) {
      return NextResponse.json({ success: false, message: delErr.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, deleted: existing.booking_reference });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}

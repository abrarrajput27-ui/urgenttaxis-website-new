import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';

const WRITE_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher'];

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  try {
    const body = await req.json();
    const supabase = await supabaseServer();

    const updates: Record<string, unknown> = {};
    if (body.status) updates.status = body.status;
    if (body.payment_status) updates.payment_status = body.payment_status;
    if (body.pickup_address) updates.pickup_address = body.pickup_address;
    if (body.drop_address !== undefined) updates.drop_address = body.drop_address;
    if (body.pickup_datetime) updates.pickup_datetime = new Date(body.pickup_datetime).toISOString();
    if (body.internal_notes !== undefined) updates.internal_notes = body.internal_notes;

    if (Object.keys(updates).length > 0) {
      const { error } = await supabase.from('bookings').update(updates).eq('id', id);
      if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
    }

    if (body.customer_fare !== undefined || body.advance_amount !== undefined) {
      const fare = Math.max(0, Number(body.customer_fare ?? 0));
      const adv = Math.max(0, Number(body.advance_amount ?? 0));
      const bal = Math.max(0, fare - adv);
      const { data: existingSnap } = await supabase
        .from('fare_snapshots')
        .select('id, breakdown_json')
        .eq('booking_id', id)
        .maybeSingle();

      if (existingSnap) {
        await supabase
          .from('fare_snapshots')
          .update({
            final_fare: fare,
            customer_payable: fare,
            token_amount: adv,
            balance_amount: bal,
            breakdown_json: {
              ...(typeof existingSnap.breakdown_json === 'object' && existingSnap.breakdown_json ? existingSnap.breakdown_json : {}),
              vendor_amount: Number(body.vendor_amount ?? 0),
            },
          })
          .eq('id', existingSnap.id);
      } else {
        await supabase.from('fare_snapshots').insert({
          booking_id: id,
          calculated_fare: fare,
          final_fare: fare,
          customer_payable: fare,
          token_amount: adv,
          balance_amount: bal,
          breakdown_json: { vendor_amount: Number(body.vendor_amount ?? 0) },
        });
      }
    }

    if (body.fleet_id && body.driver_id) {
      await supabase.from('fleet_assignments').delete().eq('booking_id', id);
      const { error: assignErr } = await supabase.from('fleet_assignments').insert({
        booking_id: id,
        fleet_id: body.fleet_id,
        driver_id: body.driver_id,
        driver_allowance_payout: body.driver_allowance !== undefined ? Number(body.driver_allowance) : null,
        vendor_commission_payout: body.vendor_amount !== undefined ? Number(body.vendor_amount) : null,
        assigned_by_user_id: auth.user.id,
      });
      if (assignErr) return NextResponse.json({ success: false, message: assignErr.message }, { status: 400 });
    }

    await supabase.from('audit_logs').insert({
      user_id: auth.user.id,
      action: 'CRM_BOOKING_UPDATED',
      entity_name: 'bookings',
      entity_id: id,
      new_values: updates,
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';

const READ_ROLES = ['super_admin', 'admin', 'finance', 'billing_clerk'];
const WRITE_ROLES = ['super_admin', 'finance'];

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const sp = req.nextUrl.searchParams;
  const vendorFilter = (sp.get('vendor_id') || '').trim();
  const statusFilter = (sp.get('status') || '').trim();

  const [{ data: vendors, error: vErr }, { data: assignments, error: aErr }, payoutsRes] = await Promise.all([
    supabase.from('vendors').select('id, company_name, contact_person, phone, is_active').order('company_name'),
    supabase
      .from('fleet_assignments')
      .select('id, booking_id, vendor_commission_payout, bookings(id, booking_reference, status), actual_fleet(id, vendor_id)')
      .not('vendor_commission_payout', 'is', null),
    (() => {
      let q = supabase
        .from('vendor_payouts')
        .select('id, vendor_id, booking_id, amount, transaction_reference, status, created_at, vendors(company_name), bookings(booking_reference)')
        .order('created_at', { ascending: false })
        .limit(200);
      if (vendorFilter) q = q.eq('vendor_id', vendorFilter);
      if (statusFilter) q = q.eq('status', statusFilter);
      return q;
    })(),
  ]);

  if (vErr || aErr || payoutsRes.error) {
    return NextResponse.json(
      { success: false, message: vErr?.message || aErr?.message || payoutsRes.error?.message || 'Load failed' },
      { status: 500 }
    );
  }

  const payouts = payoutsRes.data || [];
  const payableByVendor = new Map<string, number>();
  const paidByVendor = new Map<string, number>();

  for (const a of assignments || []) {
    const fleet = Array.isArray(a.actual_fleet) ? a.actual_fleet[0] : a.actual_fleet;
    const vid = fleet?.vendor_id;
    const booking = Array.isArray(a.bookings) ? a.bookings[0] : a.bookings;
    if (vid && booking?.status !== 'cancelled') {
      payableByVendor.set(vid, (payableByVendor.get(vid) || 0) + Number(a.vendor_commission_payout || 0));
    }
  }

  for (const p of payouts) {
    if (p.status === 'paid') {
      paidByVendor.set(p.vendor_id, (paidByVendor.get(p.vendor_id) || 0) + Number(p.amount || 0));
    }
  }

  const vendorSummaries = (vendors || []).map((v: any) => {
    const totalPayable = payableByVendor.get(v.id) || 0;
    const totalPaid = paidByVendor.get(v.id) || 0;
    return {
      vendorId: v.id,
      companyName: v.company_name,
      contactPerson: v.contact_person,
      phone: v.phone,
      totalPayable,
      totalPaid,
      pendingSettlement: Math.max(0, totalPayable - totalPaid),
    };
  });

  return NextResponse.json({
    success: true,
    vendorSummaries,
    payouts,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });
  }

  const vendorId = String(body.vendor_id || '').trim();
  const bookingId = body.booking_id ? String(body.booking_id).trim() : null;
  const amount = Number(body.amount);
  const txRef = body.transaction_reference ? String(body.transaction_reference).trim() : null;
  const status = body.status === 'pending' ? 'pending' : 'paid';

  if (!vendorId || !Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ success: false, message: 'vendor_id and positive amount are required' }, { status: 400 });
  }

  if (txRef) {
    const { data: dup } = await supabase
      .from('vendor_payouts')
      .select('id')
      .ilike('transaction_reference', txRef)
      .maybeSingle();
    if (dup) {
      return NextResponse.json(
        { success: false, message: `Duplicate vendor payout reference: ${txRef}` },
        { status: 409 }
      );
    }
  }

  if (bookingId) {
    const { data: assignment } = await supabase
      .from('fleet_assignments')
      .select('vendor_commission_payout, actual_fleet(vendor_id)')
      .eq('booking_id', bookingId)
      .maybeSingle();

    const fleet = assignment
      ? Array.isArray(assignment.actual_fleet)
        ? assignment.actual_fleet[0]
        : assignment.actual_fleet
      : null;

    if (assignment && fleet?.vendor_id && fleet.vendor_id !== vendorId) {
      return NextResponse.json(
        { success: false, message: 'Booking is not assigned to this vendor' },
        { status: 400 }
      );
    }

    const commissionCap = Number(assignment?.vendor_commission_payout || 0);
    if (commissionCap > 0) {
      const { data: existingPayouts } = await supabase
        .from('vendor_payouts')
        .select('amount')
        .eq('vendor_id', vendorId)
        .eq('booking_id', bookingId)
        .in('status', ['paid', 'pending']);

      const alreadyAllocated = (existingPayouts || []).reduce((s, r) => s + Number(r.amount || 0), 0);
      if (alreadyAllocated + amount > commissionCap) {
        return NextResponse.json(
          {
            success: false,
            message: `Over-settlement prevented: allocated ₹${alreadyAllocated} + ₹${amount} exceeds booking vendor payable ₹${commissionCap}`,
          },
          { status: 409 }
        );
      }
    }
  }

  const { data: payout, error } = await supabase
    .from('vendor_payouts')
    .insert({
      vendor_id: vendorId,
      booking_id: bookingId,
      amount,
      transaction_reference: txRef,
      status,
    })
    .select('*, vendors(company_name), bookings(booking_reference)')
    .single();

  if (error || !payout) {
    return NextResponse.json({ success: false, message: error?.message || 'Failed to record vendor payout' }, { status: 400 });
  }

  await supabase.from('audit_logs').insert({
    user_id: auth.user.id,
    action: 'RECORD_VENDOR_PAYOUT',
    entity_name: 'vendor_payouts',
    entity_id: payout.id,
    new_values: { vendor_id: vendorId, booking_id: bookingId, amount, transaction_reference: txRef, status },
  });

  return NextResponse.json({ success: true, payout }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body || !body.id) {
    return NextResponse.json({ success: false, message: 'Payout id is required' }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};
  if (body.status) updates.status = String(body.status);
  if (body.transaction_reference !== undefined) {
    const txRef = body.transaction_reference ? String(body.transaction_reference).trim() : null;
    if (txRef) {
      const { data: dup } = await supabase
        .from('vendor_payouts')
        .select('id')
        .ilike('transaction_reference', txRef)
        .neq('id', body.id)
        .maybeSingle();
      if (dup) {
        return NextResponse.json(
          { success: false, message: `Duplicate vendor payout reference: ${txRef}` },
          { status: 409 }
        );
      }
    }
    updates.transaction_reference = txRef;
  }

  const { data: payout, error } = await supabase
    .from('vendor_payouts')
    .update(updates)
    .eq('id', body.id)
    .select('*, vendors(company_name), bookings(booking_reference)')
    .single();

  if (error || !payout) {
    return NextResponse.json({ success: false, message: error?.message || 'Update failed' }, { status: 400 });
  }

  await supabase.from('audit_logs').insert({
    user_id: auth.user.id,
    action: 'UPDATE_VENDOR_PAYOUT',
    entity_name: 'vendor_payouts',
    entity_id: payout.id,
    new_values: updates,
  });

  return NextResponse.json({ success: true, payout });
}

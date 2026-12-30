import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';

const WRITE_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'billing_clerk'];

function generateDocNumber(prefix: 'INV' | 'QT'): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${datePart}-${rand}`;
}

function generateBookingReference(tripType: string): string {
  const tagMap: Record<string, string> = {
    one_way: 'OW',
    round_trip: 'RT',
    airport_transfer: 'AT',
    railway_transfer: 'RL',
    local_rental: 'HR',
  };
  const tag = tagMap[tripType] || 'OW';
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  const serial = String(Math.floor(100 + Math.random() * 900));
  return `UT-${tag}-${serial}-${dd}${mm}${yyyy}`;
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const sourceType = String(body.sourceType || '');
    const sourceId = String(body.sourceId || '').trim();
    const targetType = String(body.targetType || '').trim();

    if (!sourceType || !sourceId || !targetType) {
      return NextResponse.json(
        { success: false, message: 'sourceType, sourceId, and targetType are required' },
        { status: 400 }
      );
    }

    const supabase = supabaseAdmin();

    // 0. Quotation -> Invoice (creates real `invoices` row from `quotations` with 30%/70% Partially Paid details)
    if (sourceType === 'quotation' && targetType === 'invoice') {
      const { data: qt, error: qtErr } = await supabase
        .from('quotations')
        .select('id, quote_number, customer_id, quoted_fare, breakdown_json')
        .eq('id', sourceId)
        .maybeSingle();

      if (qtErr || !qt) {
        return NextResponse.json({ success: false, message: 'Quotation not found' }, { status: 404 });
      }

      const linkedBookingId = (qt.breakdown_json as any)?.source_enquiry_id || null;
      const totalAmt = Number(qt.quoted_fare || 0);
      const qtBd = (qt.breakdown_json || {}) as Record<string, any>;
      const hasExplicitGst = qtBd.gst_amount !== undefined && qtBd.gst_amount !== null && qtBd.gst_amount !== '';
      const taxAmt = hasExplicitGst ? Math.max(0, Number(qtBd.gst_amount || 0)) : Math.round((totalAmt * 5) / 105);
      const adv30 = Math.round(totalAmt * 0.3);
      const bal70 = Math.max(0, totalAmt - adv30);
      const invoiceNumber = generateDocNumber('INV');
      const nowIso = new Date().toISOString();
      let verifiedTotal = 0;
      let derivedStatus: 'unpaid' | 'partially_paid' | 'paid' = 'unpaid';

      if (linkedBookingId) {
        const { data: verifiedPays } = await supabase
          .from('payments')
          .select('amount, status')
          .eq('booking_id', linkedBookingId);
        verifiedTotal = (verifiedPays || [])
          .filter((p: any) => ['captured', 'verified', 'success', 'paid'].includes(String(p.status || '').toLowerCase()))
          .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);
        derivedStatus =
          verifiedTotal <= 0
            ? 'unpaid'
            : totalAmt > 0 && verifiedTotal >= totalAmt
              ? 'paid'
              : 'partially_paid';

        await supabase
          .from('bookings')
          .update({ status: 'confirmed', payment_status: derivedStatus })
          .eq('id', linkedBookingId);

        const { data: existingSnap } = await supabase
          .from('fare_snapshots')
          .select('id')
          .eq('booking_id', linkedBookingId)
          .maybeSingle();

        if (!existingSnap) {
          await supabase.from('fare_snapshots').insert({
            booking_id: linkedBookingId,
            customer_payable: totalAmt,
            token_amount: adv30,
            balance_amount: bal70,
          });
        }
      }

      const { data: newInv, error: invErr } = await supabase
        .from('invoices')
        .insert({
          invoice_number: invoiceNumber,
          booking_id: linkedBookingId,
          customer_id: qt.customer_id,
          total_amount: totalAmt,
          tax_amount: taxAmt,
          issued_at: nowIso,
        })
        .select('id, invoice_number')
        .single();

      if (invErr) {
        return NextResponse.json({ success: false, message: invErr.message }, { status: 500 });
      }

      const statusLabel =
        derivedStatus === 'paid'
          ? 'Paid'
          : derivedStatus === 'partially_paid'
            ? 'Partially Paid'
            : 'Unpaid';

      return NextResponse.json({
        success: true,
        targetReference: newInv.invoice_number,
        redirectUrl: `/admin/invoices/${newInv.id}`,
        paymentStatus: derivedStatus,
        message: `Converted ${qt.quote_number} to Invoice ${newInv.invoice_number} (${statusLabel}: Suggested 30% Advance ₹${adv30}, 70% Balance ₹${bal70}; Verified Paid ₹${verifiedTotal}).`,
      });
    }

    const { data: record, error: fetchErr } = await supabase
      .from('bookings')
      .select(
        `
        id, booking_reference, status, payment_status, booking_source, internal_notes,
        customer_id, category_id, trip_type, pickup_address, drop_address, pickup_datetime, return_datetime, passenger_count,
        fare_snapshots ( customer_payable, token_amount, balance_amount, gst_amount )
      `
      )
      .eq('id', sourceId)
      .maybeSingle();

    if (fetchErr || !record) {
      return NextResponse.json({ success: false, message: 'Source record not found' }, { status: 404 });
    }

    const nowIso = new Date().toISOString();
    const operator = auth.user?.email || auth.user?.id || 'admin';
    const snap = Array.isArray(record.fare_snapshots) ? record.fare_snapshots[0] : record.fare_snapshots;
    const totalFare = Number(snap?.customer_payable || 0);

    // 1. Enquiry -> Quotation (creates real row in `quotations` with idempotency)
    if (sourceType === 'enquiry' && targetType === 'quotation') {
      if (totalFare <= 0) {
        return NextResponse.json(
          { success: false, message: 'Cannot create quotation with ₹0 fare. Calculate or enter a valid fare first.' },
          { status: 400 }
        );
      }

      const { data: existingQt } = await supabase
        .from('quotations')
        .select('id, quote_number')
        .eq('customer_id', record.customer_id)
        .contains('breakdown_json', { source_enquiry_id: sourceId })
        .maybeSingle();

      if (existingQt) {
        return NextResponse.json({
          success: true,
          idempotent: true,
          targetReference: existingQt.quote_number,
          redirectUrl: `/admin/invoices?ref=${encodeURIComponent(existingQt.quote_number)}`,
          message: `Quotation ${existingQt.quote_number} already exists for this enquiry.`,
        });
      }

      const quoteNumber = generateDocNumber('QT');
      const { error: qtErr } = await supabase.from('quotations').insert({
        quote_number: quoteNumber,
        customer_id: record.customer_id,
        category_id: record.category_id,
        trip_type: record.trip_type || 'one_way',
        quoted_fare: totalFare,
        valid_until: new Date(Date.now() + 7 * 86400000).toISOString(),
        breakdown_json: {
          source_enquiry_id: sourceId,
          source_booking_reference: record.booking_reference,
          booking_source: record.booking_source,
          pickup_address: record.pickup_address,
          drop_address: record.drop_address,
          pickup_datetime: record.pickup_datetime,
          converted_by: operator,
          converted_at: nowIso,
        },
      });

      if (qtErr) {
        return NextResponse.json({ success: false, message: qtErr.message }, { status: 500 });
      }

      const updatedNotes = `${record.internal_notes || ''}\n[CONVERTED TO QUOTATION ${quoteNumber} by ${operator} at ${nowIso}]`.trim();
      await supabase.from('bookings').update({ status: 'quotation_sent', internal_notes: updatedNotes }).eq('id', sourceId);

      return NextResponse.json({
        success: true,
        targetReference: quoteNumber,
        redirectUrl: `/admin/invoices?ref=${encodeURIComponent(quoteNumber)}`,
        message: `Created Quotation ${quoteNumber} and preserved source attribution.`,
      });
    }

    // 2. Enquiry -> Booking (creates a real new `bookings` + `fare_snapshots` row with 30%/70% policy)
    if (sourceType === 'enquiry' && targetType === 'booking') {
      if (totalFare <= 0) {
        return NextResponse.json(
          { success: false, message: 'Cannot convert enquiry with ₹0 fare. Calculate or enter a valid fare first.' },
          { status: 400 }
        );
      }

      const existingMatch = String(record.internal_notes || '').match(/\[CONVERTED TO BOOKING REF:\s*([^\s\]]+)/);
      if (record.status === 'converted' && existingMatch?.[1]) {
        return NextResponse.json({
          success: true,
          idempotent: true,
          targetReference: existingMatch[1],
          message: `Enquiry is already converted to Booking ${existingMatch[1]}.`,
        });
      }

      const newBookingRef = generateBookingReference(record.trip_type || 'one_way');
      const { data: newBooking, error: bookErr } = await supabase
        .from('bookings')
        .insert({
          booking_reference: newBookingRef,
          customer_id: record.customer_id,
          category_id: record.category_id,
          trip_type: record.trip_type || 'one_way',
          pickup_address: record.pickup_address,
          drop_address: record.drop_address,
          pickup_datetime: record.pickup_datetime,
          return_datetime: record.return_datetime || null,
          passenger_count: record.passenger_count || 1,
          status: 'confirmed',
          payment_status: 'unpaid',
          booking_source: record.booking_source || 'phone',
          internal_notes: `[FROM ENQUIRY ${record.booking_reference} (${sourceId}) by ${operator} at ${nowIso}]\n${record.internal_notes || ''}`.trim(),
        })
        .select('id, booking_reference')
        .single();

      if (bookErr || !newBooking) {
        return NextResponse.json({ success: false, message: bookErr?.message || 'Failed to create booking' }, { status: 500 });
      }

      const tokenAmount = Math.round(totalFare * 0.3);
      const balanceAmount = Math.max(0, totalFare - tokenAmount);
      const { error: snapErr } = await supabase.from('fare_snapshots').insert({
        booking_id: newBooking.id,
        customer_payable: totalFare,
        token_amount: tokenAmount,
        balance_amount: balanceAmount,
      });

      if (snapErr) {
        await supabase.from('bookings').delete().eq('id', newBooking.id);
        return NextResponse.json({ success: false, message: `Booking rolled back: ${snapErr.message}` }, { status: 500 });
      }

      const updatedEnquiryNotes = `${record.internal_notes || ''}\n[CONVERTED TO BOOKING REF: ${newBooking.booking_reference} (${newBooking.id}) by ${operator} at ${nowIso}]`.trim();
      await supabase.from('bookings').update({ status: 'converted', internal_notes: updatedEnquiryNotes }).eq('id', sourceId);

      return NextResponse.json({
        success: true,
        targetId: newBooking.id,
        targetReference: newBooking.booking_reference,
        redirectUrl: `/admin/bookings/${newBooking.id}`,
        message: `Created Booking ${newBooking.booking_reference} (30% advance ₹${tokenAmount}, 70% balance ₹${balanceAmount}).`,
      });
    }

    // 3. Receipt & Final Invoice: proceed to generate/open invoice document using fare snapshot

    // 5. Booking -> Invoice / Receipt (creates real row in `invoices` with idempotency)
    const { data: existingInv } = await supabase
      .from('invoices')
      .select('id, invoice_number')
      .eq('booking_id', sourceId)
      .maybeSingle();

    if (existingInv) {
      return NextResponse.json({
        success: true,
        idempotent: true,
        targetReference: existingInv.invoice_number,
        redirectUrl: `/admin/invoices/${existingInv.id}`,
        message: `Invoice ${existingInv.invoice_number} already exists for booking ${record.booking_reference}.`,
      });
    }

    const invoiceNumber = generateDocNumber('INV');
    const taxAmount = Number(body.tax_amount !== undefined && body.tax_amount !== '' ? body.tax_amount : (snap?.gst_amount ?? 0));
    const { data: newInv, error: invErr } = await supabase
      .from('invoices')
      .insert({
        invoice_number: invoiceNumber,
        booking_id: sourceId,
        customer_id: record.customer_id,
        total_amount: totalFare,
        tax_amount: taxAmount,
        issued_at: nowIso,
      })
      .select('id, invoice_number')
      .single();

    if (invErr) {
      return NextResponse.json({ success: false, message: invErr.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      targetReference: newInv.invoice_number,
      redirectUrl: `/admin/invoices/${newInv.id}`,
      message: `Created Invoice ${newInv.invoice_number} for booking ${record.booking_reference}.`,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : 'Conversion failed' },
      { status: 500 }
    );
  }
}

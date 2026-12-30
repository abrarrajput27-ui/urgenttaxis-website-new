export interface PartnerWaTransferItem {
  amount?: number | string;
  paid_by?: string;
  account?: string;
  mode?: string;
  utr?: string;
  date?: string;
}

const fmtInr = (n: number): string =>
  `₹${Math.round(Number(n || 0) * 100) / 100}`.replace(/₹(-?)(\d+(?:\.\d+)?)/, (_, sign, num) => {
    const val = Number(num);
    return `${sign}₹${val.toLocaleString('en-IN')}`;
  });

const isPartnerActor = (name: string): boolean => {
  const s = String(name || '').toLowerCase();
  return s.includes('agam') || s.includes('partner');
};

const isAdminActor = (name: string): boolean => {
  const s = String(name || '').toLowerCase();
  return s.includes('zubair') || s.includes('imran') || s.includes('mantsha') || s.includes('admin') || s.includes('company') || s.includes('office');
};

export function normPartnerWaPhone(raw?: string | null): string {
  const s = String(raw || '').trim();
  const digits = s.replace(/\D/g, '');
  if (digits.length < 10) return '';
  if (s.startsWith('+')) return digits;
  return digits.length === 10 ? `91${digits}` : digits;
}

function formatTripTypeLabel(raw?: string | null): string {
  const t = String(raw || 'one_way').toLowerCase();
  if (t === 'one_way') return 'One-Way Outstation';
  if (t === 'round_trip') return 'Round-Trip Outstation';
  if (t === 'multi_city' || t === 'multicity') return 'Multi-City Outstation';
  if (t === 'airport' || t === 'airport_transfer') return 'Airport Transfer';
  if (t === 'local' || t === 'local_rental') return 'Local Rental';
  if (t === 'railway' || t === 'railway_transfer') return 'Railway Transfer';
  return t.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Unified, crystal-clear "Send Details to Partner" WhatsApp message builder.
 * Mirrors EVERY internal calculation across Partner 50/50, CRM, Website & Converted bookings:
 * - Advance Paid (amount + payer name + mode + UTR)
 * - Advance Refund Status if cancelled (refund back to the SAME payer's account + received/pending)
 * - Driver cost, cash collected, multi-part driver transfers (who paid how much), remaining driver balance
 * - Full Net P&L formula (Vendor + Extra KM − Driver Cost − TDS 1% − Razorpay − Min Bal + No-Show Net − Shared Penalty)
 * - Strict Profit Guard (₹0 until driver assigned & cost > 0)
 * - Partner Payable = 50% Share + Partner Advance + Partner Driver Paid
 * - Admin Reimbursement = Admin 50% Share + Admin Advance + Admin Driver Paid (Received / Pending)
 * - Zero /admin/ URLs (privacy rule).
 */
export function buildPartnerFullWaMessage(rawBooking: any, opts?: { forcePartner5050?: boolean }): string {
  const b = rawBooking || {};
  const pm = (b._partner_meta || {}) as Record<string, any>;
  const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
  const bd = (snap?.breakdown_json || {}) as Record<string, any>;
  const assign = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
  const drv = assign?.drivers;
  const flt = assign?.actual_fleet;
  const cust = Array.isArray(b.customers) ? b.customers[0] : b.customers;

  const isPartner5050 =
    opts?.forcePartner5050 === true ||
    b._source === 'partner_crm' ||
    String(b.booking_source || '').includes('50/50') ||
    Boolean(pm.partner_name || pm.company_amount !== undefined);

  const partnerName = String(b.partner_name || pm.partner_name || (isPartner5050 ? 'Agam Chaudhary' : cust?.full_name || 'Partner')).trim();
  const ref = String(b.platform_ref || b.booking_reference || b.ref || b.id || 'Booking').trim();
  const platform = String(b.platform || pm.platform || b.booking_source || 'Direct').replace(/\s*\(Agam\s*50\/50\)/gi, '').trim();
  const tripLabel = formatTripTypeLabel(b.trip_type || pm.trip_type);
  const pickup = String(b.pickup || b.pickup_address || pm.pickup || '—').trim();
  const drop = String(b.drop || b.drop_address || pm.drop || '—').trim();

  const dtRaw = b.pickup_datetime || (b.trip_date ? `${b.trip_date}T${String(b.trip_time || '00:00').slice(0, 5)}:00+05:30` : '');
  const dtText = dtRaw
    ? (() => {
        const d = new Date(dtRaw);
        return Number.isNaN(d.getTime())
          ? String(b.trip_date || dtRaw)
          : d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
      })()
    : String(b.trip_date || 'As Scheduled');

  const rawStatus = String(b.served_status || pm.served_status || b.status || 'confirmed').toLowerCase();
  const isCancelled = ['cancelled', 'not_served'].includes(rawStatus);
  const isNoShow = rawStatus === 'no_show';
  const isCompleted = ['completed', 'served'].includes(rawStatus);

  const driverName = String(b.driver_name || pm.driver_name || drv?.full_name || '').trim();
  const driverPhone = String(b.driver_phone || pm.driver_phone || drv?.phone || '').trim();
  const vehicleNo = String(b.vehicle_number || pm.vehicle_number || flt?.registration_number || '').trim();
  const vehicleModel = String(b.vehicle_brand_model || pm.vehicle_brand_model || flt?.vehicle_variants?.variant_name || '').trim();

  // Fare & Advance
  const companyAmt = Math.max(0, Number(b.company_amount ?? pm.company_amount ?? snap?.customer_payable ?? 0));
  const extraKmAmt = Math.max(0, Number(b.company_recv_extra_km_amt ?? pm.company_recv_extra_km_amt ?? 0));
  const finalVendor = companyAmt + extraKmAmt;

  const advAmt = Math.max(0, Number(b.advance_amount ?? pm.advance_amount ?? snap?.token_amount ?? 0));
  const advPayer = String(b.advance_payer_name || pm.advance_payer_name || b.advance_paid_by || pm.advance_paid_by || bd.advance_payer_name || '').trim();
  const advMode = String(b.advance_payment_mode || pm.advance_payment_mode || bd.advance_payment_mode || 'Online').trim();
  const advUtr = String(b.advance_utr || pm.advance_utr || bd.advance_utr || '').trim();

  const refundStatusRaw = String(b.advance_refund_status || pm.advance_refund_status || bd.advance_refund_status || (isCancelled && advAmt > 0 ? 'pending' : '')).toLowerCase();
  const refundTo = String(b.advance_refund_to || pm.advance_refund_to || bd.advance_refund_to || advPayer || 'Original Payer Account').trim();
  const refundUtr = String(b.advance_refund_utr || pm.advance_refund_utr || bd.advance_refund_utr || '').trim();
  const refundDate = String(b.advance_refund_date || pm.advance_refund_date || bd.advance_refund_date || '').trim();
  const refundExpDays = Number(b.advance_refund_expected_days ?? pm.advance_refund_expected_days ?? 5);

  const cancelledBy = String(b.cancelled_by || pm.cancelled_by || bd.cancelled_by || 'customer').toLowerCase();
  const cancelledReason = String(b.cancelled_reason || pm.cancelled_reason || bd.cancelled_reason || '').trim();
  const cancelPen = Math.max(0, Number(b.cancellation_penalty ?? pm.cancellation_penalty ?? bd.cancellation_penalty ?? 0));
  const cancelPenStatus = String(b.cancellation_penalty_status || pm.cancellation_penalty_status || bd.cancellation_penalty_status || 'active').toLowerCase();
  const activeCancelPen = isCancelled && cancelPenStatus !== 'waived' ? cancelPen : 0;

  // Driver Cost, Cash Collection & Transfers
  const costAmt = Math.max(0, Number(b.cost_amount ?? pm.cost_amount ?? b.driver_cost ?? assign?.vendor_commission_payout ?? bd.vendor_amount ?? 0));
  const cashColl = Math.max(0, Number(b.cash_collection ?? pm.cash_collection ?? bd.driver_cash_collected ?? 0));
  const totalPenalty = Math.max(0, Number(b.total_penalty ?? pm.total_penalty ?? b.penalty_amount ?? bd.penalty_total ?? 0));
  const penaltyBorneBy = String(b.penalty_borne_by || pm.penalty_borne_by || bd.penalty_borne_by || 'driver').toLowerCase();
  const drvBornePen = penaltyBorneBy === 'driver' ? totalPenalty : 0;
  const sharedPen = penaltyBorneBy === 'shared' ? totalPenalty : 0;

  const drvDue = Math.max(0, Math.round((costAmt - cashColl - drvBornePen) * 100) / 100);
  const extraCashFromDrv = Math.max(0, Math.round((cashColl - costAmt) * 100) / 100);

  const rawTransfers: PartnerWaTransferItem[] = Array.isArray(b.driver_transfers)
    ? b.driver_transfers
    : Array.isArray(pm.driver_transfers)
      ? pm.driver_transfers
      : [];

  const singleSender = String(b.driver_transfer_sender || pm.driver_transfer_sender || bd.driver_settlement_account || '').trim();
  const singleAmt = Math.max(0, Number(b.driver_transfer_amount ?? pm.driver_transfer_amount ?? (bd.driver_settlement_status === 'paid' ? bd.driver_settlement_amount : 0) ?? 0));
  const singleMode = String(b.driver_transfer_mode || pm.driver_transfer_mode || bd.driver_settlement_mode || 'UPI').trim();
  const singleUtr = String(b.driver_transfer_utr || pm.driver_transfer_utr || bd.driver_settlement_utr || '').trim();
  const singleDate = String(b.driver_transfer_date || pm.driver_transfer_date || bd.driver_settlement_date || '').trim();

  const transfers: PartnerWaTransferItem[] =
    rawTransfers.length > 0
      ? rawTransfers.filter((t) => Number(t?.amount || 0) > 0)
      : singleAmt > 0
        ? [{ amount: singleAmt, paid_by: singleSender || 'Not Specified', mode: singleMode, utr: singleUtr, date: singleDate }]
        : [];

  const totalDrvPaid = Math.round(transfers.reduce((s, t) => s + Math.max(0, Number(t.amount || 0)), 0) * 100) / 100;
  const remDrvBal = Math.max(0, Math.round((drvDue - totalDrvPaid) * 100) / 100);
  const drvStatusRaw = String(b.driver_transfer_status || pm.driver_transfer_status || bd.driver_settlement_status || '').toLowerCase();
  const extraCashStatus = String(b.extra_cash_settlement_status || pm.extra_cash_settlement_status || bd.driver_settlement_status || 'pending').toLowerCase();

  // TDS / Razorpay / Min Bal / No-Show
  const tdsEnabled = (b.company_recv_tds_enabled ?? pm.company_recv_tds_enabled) !== false;
  const tdsAmtRaw = b.company_recv_tds_amount ?? pm.company_recv_tds_amount;
  const tdsAmt = !isPartner5050
    ? 0
    : !tdsEnabled
      ? 0
      : tdsAmtRaw !== undefined && tdsAmtRaw !== null && String(tdsAmtRaw) !== '' && Number(tdsAmtRaw) > 0
        ? Math.max(0, Number(tdsAmtRaw))
        : Math.round(finalVendor * 0.01);

  const linkStatusRaw = String(b.company_recv_status || pm.company_recv_status || 'awaiting_mail').toLowerCase();
  const isLinkReceived = linkStatusRaw === 'received' || linkStatusRaw === 'link_received';
  const rzpFeeRaw = b.company_recv_razorpay_fee ?? pm.company_recv_razorpay_fee;
  const rzpFee =
    !isPartner5050 || !isLinkReceived
      ? 0
      : Math.max(0, Number(rzpFeeRaw !== undefined && rzpFeeRaw !== null && String(rzpFeeRaw) !== '' ? rzpFeeRaw : 4));
  const minBalDed = Math.max(0, Number(b.company_recv_min_balance_deduction ?? pm.company_recv_min_balance_deduction ?? 0));
  const recvAcc = String(b.company_recv_account || pm.company_recv_account || '').trim();
  const recvAmt = Math.max(0, Number(b.company_recv_amount ?? pm.company_recv_amount ?? 0));
  const recvUtr = String(b.company_recv_utr || pm.company_recv_utr || '').trim();
  const walletAmt = Math.max(0, Number(b.company_recv_wallet_amount ?? pm.company_recv_wallet_amount ?? 0));

  const nsRecv = Math.max(0, Number(b.no_show_received ?? pm.no_show_received ?? bd.no_show_received ?? 0));
  const nsPaid = Math.max(0, Number(b.no_show_amount ?? pm.no_show_amount ?? bd.no_show_amount ?? 0));
  const nsPaidBy = String(b.no_show_paid_by || pm.no_show_paid_by || bd.no_show_paid_by || '').trim();
  const nsNet = Math.round((nsRecv - nsPaid) * 100) / 100;

  // Net P&L Calculation (Strict Profit Guard: ₹0 until driver assigned & cost > 0)
  const hasDriverAndCost = Boolean(driverName) && costAmt > 0;
  let netPnl = 0;
  if (isCancelled) {
    netPnl = -activeCancelPen;
  } else if (isNoShow) {
    netPnl = nsNet;
  } else if (hasDriverAndCost) {
    netPnl = isPartner5050
      ? Math.round((finalVendor - costAmt - tdsAmt - rzpFee - minBalDed + nsNet - sharedPen) * 100) / 100
      : Math.round(((finalVendor / 1.05) - costAmt - totalPenalty + nsNet) * 100) / 100;
  }
  const shareEach = isPartner5050 ? Math.round((netPnl / 2) * 100) / 100 : netPnl;

  // Advance & Driver Payment Reimbursements
  const partnerAdvPaid = isPartnerActor(advPayer) ? advAmt : 0;
  const adminAdvPaid = !isPartnerActor(advPayer) && advPayer && advPayer.toLowerCase() !== 'driver' ? advAmt : 0;

  const partnerDrvPaid = Math.round(
    transfers.reduce((s, t) => s + (isPartnerActor(String(t.paid_by || t.account || '')) ? Math.max(0, Number(t.amount || 0)) : 0), 0) * 100
  ) / 100;
  const adminDrvPaid = Math.round(
    transfers.reduce((s, t) => s + (isAdminActor(String(t.paid_by || t.account || '')) ? Math.max(0, Number(t.amount || 0)) : 0), 0) * 100
  ) / 100;

  const totalPartnerPayable = Math.round((shareEach + partnerAdvPaid + partnerDrvPaid) * 100) / 100;
  const totalAdminDue = Math.round((shareEach + adminAdvPaid + adminDrvPaid) * 100) / 100;

  const heldBy = String(b.commission_received_by || pm.commission_received_by || 'Admin (Urgent Taxis)').trim();
  const adminRecvStatus = String(b.profit_received_by_admin || pm.profit_received_by_admin || bd.partner_to_admin_status || 'pending').toLowerCase();
  const partnerShareStatus = String(b.partner_share_status || pm.partner_share_status || 'pending').toLowerCase();
  const partnerTransferUtr = String(b.partner_transfer_utr || pm.partner_transfer_utr || '').trim();
  const p2aUtr = String(b.partner_received_from_utr || pm.partner_received_from_utr || bd.partner_to_admin_utr || '').trim();

  // Header
  const headerTitle = isCancelled
    ? `❌ *URGENT TAXIS — BOOKING CANCELLED (PARTNER SUMMARY)*`
    : isNoShow
      ? `⚠️ *URGENT TAXIS — NO-SHOW SUMMARY (PARTNER)*`
      : isCompleted
        ? `🎉 *URGENT TAXIS — TRIP COMPLETED & FULL SETTLEMENT*`
        : `✅ *URGENT TAXIS — BOOKING DETAILS (PARTNER SUMMARY)*`;

  const lines: string[] = [
    headerTitle,
    `━━━━━━━━━━━━━━━━━━`,
    `Namaste *${partnerName} ji* 🙏`,
    ``,
    `🆔 *Booking Ref:* ${ref}${platform && isPartner5050 ? ` (${platform})` : ''}`,
    `🚗 *Trip Type:* ${tripLabel}`,
    `📍 *Pickup:* ${pickup}`,
    `🏁 *Drop:* ${drop}`,
    `📅 *Date & Time:* ${dtText}`,
    `📌 *Trip Status:* *${isCancelled ? 'CANCELLED ❌' : isNoShow ? 'NO-SHOW ⚠️' : isCompleted ? 'COMPLETED / SERVED ✅' : rawStatus.replace(/_/g, ' ').toUpperCase()}*`,
  ];

  if (driverName || vehicleNo) {
    lines.push(`🚘 *Driver / Cab:* ${[driverName || '—', driverPhone, vehicleModel, vehicleNo].filter(Boolean).join(' · ')}`);
  }

  // Section 1: Fare & Advance Paid (WITH payer name!)
  lines.push(``, `💰 *FARE & ADVANCE DETAILS*`);
  lines.push(`• Accepted / Total Fare: *${fmtInr(companyAmt)}*${extraKmAmt > 0 ? ` (+ Extra KM ${fmtInr(extraKmAmt)} = *${fmtInr(finalVendor)}*)` : ''}`);
  if (advAmt > 0) {
    lines.push(
      `• 🟢 Advance Paid: *${fmtInr(advAmt)}* · By: *${advPayer || 'Not Specified'}* (${advMode})${advUtr ? ` · UTR: ${advUtr}` : ''}`
    );
  } else {
    lines.push(`• 🟢 Advance Paid: *₹0* (Koi advance paid nahi hua)`);
  }
  lines.push(`• 💵 Cash Collected by Driver: *${fmtInr(cashColl)}*`);
  if (!isCancelled && !isNoShow && companyAmt > 0) {
    const custBalDue = Math.max(0, finalVendor - advAmt - cashColl);
    lines.push(`• ⏳ Balance Due: *${fmtInr(custBalDue)}*`);
  }

  // Section 2: Advance Refund & Cancellation (if cancelled or refund tracked)
  if (isCancelled || (advAmt > 0 && ['pending', 'processing', 'refunded', 'non_refundable'].includes(refundStatusRaw))) {
    lines.push(``, `↩️ *CANCELLATION & ADVANCE REFUND STATUS*`);
    if (isCancelled) {
      lines.push(`• Cancelled By: *${cancelledBy === 'our_side' ? 'Our Side (Urgent Taxis)' : 'Customer'}*`);
      if (cancelledReason) lines.push(`• Reason: ${cancelledReason}`);
      if (cancelPen > 0) {
        lines.push(`• Cancellation Penalty: *${fmtInr(cancelPen)}* (${cancelPenStatus.toUpperCase()})`);
      }
    }
    if (advAmt > 0) {
      const refLabel =
        refundStatusRaw === 'refunded'
          ? 'REFUNDED (MIL GAYA) ✅'
          : refundStatusRaw === 'processing'
            ? 'PROCESSING (UP TO 5 DAYS) ⏳'
            : refundStatusRaw === 'non_refundable'
              ? 'NON-REFUNDABLE ❌'
              : 'PENDING REFUND (ABHI NAHI MILA) ⏳';
      lines.push(`• Advance Refund Amount: *${fmtInr(advAmt)}*`);
      lines.push(`• Refund Account (Same Payer): *${refundTo}*`);
      lines.push(`• Refund Status: *${refLabel}*`);
      if (refundStatusRaw === 'refunded' && refundDate) lines.push(`• Credited Date: ${refundDate}`);
      if (refundUtr) lines.push(`• Refund UTR / Ref: ${refundUtr}`);
      if (refundStatusRaw !== 'refunded' && refundStatusRaw !== 'non_refundable') {
        lines.push(`• Expected Credit: Within ${refundExpDays} days`);
      }
      lines.push(`_Note: Cancel hone par advance usi ke account me refund hoga jisne advance pay kiya tha._`);
    }
  }

  // Section 3: Driver Payout & Multi-Part Transfers
  if (!isCancelled && (costAmt > 0 || cashColl > 0 || transfers.length > 0)) {
    lines.push(``, `🚕 *DRIVER PAYMENT & TRANSFER STATUS*`);
    lines.push(`• Driver Cost: *${fmtInr(costAmt)}*`);
    lines.push(`• Cash Collected: *${fmtInr(cashColl)}*`);
    if (drvBornePen > 0) lines.push(`• Driver Penalty Deducted: −${fmtInr(drvBornePen)}`);
    if (extraCashFromDrv > 0) {
      lines.push(`• Driver se Extra Cash Lena: *${fmtInr(extraCashFromDrv)}*`);
      lines.push(`• Recovery Status: *${extraCashStatus === 'received' ? 'RECEIVED ✅' : 'PENDING ⏳'}*${singleSender ? ` (${singleSender})` : ''}`);
    } else if (drvDue > 0) {
      lines.push(`• Driver ko Dena (Total): *${fmtInr(drvDue)}*`);
      if (transfers.length > 0) {
        transfers.forEach((tx, idx) => {
          const parts = [
            `*${fmtInr(Number(tx.amount || 0))}*`,
            `By: *${String(tx.paid_by || tx.account || 'Not Specified').trim()}*`,
            tx.mode ? String(tx.mode).toUpperCase() : '',
            tx.date ? String(tx.date) : '',
            tx.utr ? `UTR: ${tx.utr}` : '',
          ].filter(Boolean);
          lines.push(`  ${idx + 1}. Paid ${parts.join(' · ')}`);
        });
        lines.push(`• Total Transferred to Driver: *${fmtInr(totalDrvPaid)}*`);
      } else {
        lines.push(`• Driver ko Paid: *₹0* (Abhi transfer pending hai)`);
      }
      lines.push(
        `• Remaining Driver Balance: *${fmtInr(remDrvBal)}* · *${remDrvBal <= 0 || drvStatusRaw === 'done' || drvStatusRaw === 'paid' ? 'PAID ✅' : totalDrvPaid > 0 ? 'PARTIALLY PAID 🟡' : 'PENDING ⏳'}*`
      );
    } else if (costAmt > 0) {
      lines.push(`• Driver Balance: *SETTLED (₹0 Remaining) ✅*`);
    }
  }

  // Section 4: Complete Profit & Loss Calculation
  lines.push(``, `📊 *PROFIT & LOSS CALCULATION*`);
  if (isCancelled) {
    lines.push(`• Net Loss (Cancellation Penalty): *${activeCancelPen > 0 ? `−${fmtInr(activeCancelPen)}` : '₹0'}*`);
  } else if (isNoShow) {
    lines.push(`• No-Show Received (Mila): *${fmtInr(nsRecv)}*`);
    lines.push(`• No-Show Paid (Diya): *${fmtInr(nsPaid)}*${nsPaidBy ? ` (By: ${nsPaidBy})` : ''}`);
    lines.push(`• *Net No-Show P&L:* *${fmtInr(nsNet)}*`);
    if (isPartner5050) lines.push(`• 50% Each Share: *${fmtInr(shareEach)}*`);
  } else if (!hasDriverAndCost) {
    lines.push(`• *Net P&L:* *₹0* _(Driver assign & driver cost enter hone ke baad calculate hoga)_`);
  } else {
    if (isPartner5050) {
      lines.push(`• Vendor (${fmtInr(companyAmt)})${extraKmAmt > 0 ? ` + Extra KM (${fmtInr(extraKmAmt)})` : ''} − Driver (${fmtInr(costAmt)})${tdsAmt > 0 ? ` − TDS 1% (${fmtInr(tdsAmt)})` : ''}${rzpFee > 0 ? ` − Razorpay (${fmtInr(rzpFee)})` : ''}${minBalDed > 0 ? ` − Min Bal (${fmtInr(minBalDed)})` : ''}${nsNet !== 0 ? ` + No-Show (${fmtInr(nsNet)})` : ''}${sharedPen > 0 ? ` − Shared Penalty (${fmtInr(sharedPen)})` : ''}`);
      if (!isLinkReceived) lines.push(`  _(Razorpay fee abhi ₹0 — Link receive hone par minus hogi)_`);
    } else {
      lines.push(`• Fare Excl. GST (${fmtInr(Math.round((finalVendor / 1.05) * 100) / 100)}) − Driver (${fmtInr(costAmt)})${totalPenalty > 0 ? ` − Penalty (${fmtInr(totalPenalty)})` : ''}`);
    }
    if (drvBornePen > 0) lines.push(`• Note: Driver Penalty *${fmtInr(drvBornePen)}* (driver se kata)`);
    lines.push(`• *Net Booking P&L:* *${fmtInr(netPnl)}*`);
    if (isPartner5050) {
      lines.push(`• 50% Urgent Taxis Share: *${fmtInr(shareEach)}*`);
      lines.push(`• 50% Partner (${partnerName}) Share: *${fmtInr(shareEach)}*`);
    }
  }

  // Section 5: Final Settlement — Who Gets What & Paid/Received Status!
  if (isPartner5050) {
    lines.push(``, `🤝 *FINAL SETTLEMENT SUMMARY*`);
    const linkLabel = isLinkReceived
      ? `RECEIVED ✅${recvAmt > 0 ? ` (${fmtInr(recvAmt)})` : ''}${recvAcc ? ` → ${recvAcc}` : ''}${recvUtr ? ` · UTR: ${recvUtr}` : ''}`
      : linkStatusRaw === 'wallet_auto_add'
        ? `WALLET AUTO-ADD 🟣${walletAmt > 0 ? ` (${fmtInr(walletAmt)})` : ''}`
        : `PENDING / AWAITING MAIL ⏳`;
    lines.push(`• Link Payout (${platform}): *${linkLabel}*`);

    // Partner Payable Formula — explicit item-by-item Mila / Nahi Mila status
    const partnerPaidDone = partnerShareStatus === 'done' || partnerShareStatus === 'paid' || partnerShareStatus === 'settled';
    const pStatusWord = partnerPaidDone ? 'MILA / SETTLED ✅' : 'NAHI MILA (PENDING) ⏳';
    lines.push(`• *Partner (${partnerName}) Item-Wise Status:*`);
    if (partnerAdvPaid > 0) {
      lines.push(`  1. Advance Paid (${partnerName}): *${fmtInr(partnerAdvPaid)}* → *${isCancelled ? (refundStatusRaw === 'refunded' ? 'REFUND MILA ✅' : 'REFUND PENDING ⏳') : pStatusWord}*`);
    }
    if (partnerDrvPaid > 0) {
      lines.push(`  ${partnerAdvPaid > 0 ? '2' : '1'}. Driver Payment Paid (${partnerName}): *${fmtInr(partnerDrvPaid)}* → *${pStatusWord}*`);
    }
    const shareIdx = (partnerAdvPaid > 0 ? 1 : 0) + (partnerDrvPaid > 0 ? 1 : 0) + 1;
    lines.push(`  ${shareIdx}. Profit Share (50%): *${fmtInr(shareEach)}* → *${pStatusWord}*`);

    const pParts: string[] = [`50% Share ${fmtInr(shareEach)}`];
    if (partnerAdvPaid > 0) pParts.push(`Partner Adv ${fmtInr(partnerAdvPaid)}`);
    if (partnerDrvPaid > 0) pParts.push(`Driver Paid by Partner ${fmtInr(partnerDrvPaid)}`);
    lines.push(
      `• *Total Partner (${partnerName}) ${totalPartnerPayable >= 0 ? 'Payable' : 'Receivable'}:* *${fmtInr(Math.abs(totalPartnerPayable))}* (${pParts.join(' + ')})`
    );
    lines.push(
      `  Overall Status: *${partnerPaidDone ? 'PAID / SETTLED ✅' : 'PENDING ⏳'}*${partnerTransferUtr ? ` · UTR: ${partnerTransferUtr}` : ''}`
    );

    // Admin Team Reimbursement Formula (Advance + Driver Paid + Admin 50% Share)
    if (adminAdvPaid > 0 || adminDrvPaid > 0) {
      const adminPayers = Array.from(
        new Set(
          [
            adminAdvPaid > 0 ? advPayer : '',
            ...transfers.filter((t) => isAdminActor(String(t.paid_by || t.account || ''))).map((t) => String(t.paid_by || t.account || '').trim()),
          ].filter(Boolean)
        )
      ).join(', ');
      const aParts: string[] = [`UT 50% Share ${fmtInr(shareEach)}`];
      if (adminAdvPaid > 0) aParts.push(`Admin Adv ${fmtInr(adminAdvPaid)}`);
      if (adminDrvPaid > 0) aParts.push(`Driver Paid by Admin ${fmtInr(adminDrvPaid)}`);
      lines.push(
        `• *Admin Team (${adminPayers || 'Admin'}) Total:* *${fmtInr(totalAdminDue)}* (${aParts.join(' + ')})`
      );
      lines.push(
        `  Admin ko Mila Status: *${adminRecvStatus === 'received' ? 'RECEIVED ✅' : 'PENDING ⏳'}*${p2aUtr ? ` · UTR: ${p2aUtr}` : ''}`
      );
    } else if (isPartnerActor(heldBy)) {
      lines.push(
        `• Held By: *${heldBy}* · Partner → Admin Transfer: *${adminRecvStatus === 'received' ? 'RECEIVED ✅' : 'PENDING ⏳'}*${p2aUtr ? ` · UTR: ${p2aUtr}` : ''}`
      );
    }
  } else if (adminAdvPaid > 0 || adminDrvPaid > 0) {
    lines.push(``, `🤝 *SETTLEMENT STATUS*`);
    lines.push(
      `• Admin Advance + Driver Paid: *${fmtInr(adminAdvPaid + adminDrvPaid)}* · Status: *${adminRecvStatus === 'received' ? 'RECEIVED ✅' : 'PENDING ⏳'}*`
    );
  }

  lines.push(
    ``,
    `Warm regards,`,
    `*URGENT TAXIS*`,
    `_Fast To Your Destination – Your Quick Ride Solution!_`,
    `📞 24×7 Helpline: +91 7310651940 | 🌐 urgenttaxis.com`
  );

  return lines.join('\n');
}

export function buildPartnerFullWaUrl(rawBooking: any, fallbackPhone = '9005859887'): string | null {
  const b = rawBooking || {};
  const pm = (b._partner_meta || {}) as Record<string, any>;
  const cust = Array.isArray(b.customers) ? b.customers[0] : b.customers;
  const rawPhone = b.partner_phone || pm.partner_phone || fallbackPhone || cust?.phone || '';
  const phone = normPartnerWaPhone(rawPhone);
  if (!phone) return null;
  const text = buildPartnerFullWaMessage(b);
  return `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`;
}

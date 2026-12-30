'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

interface WhatsAppClientProps {
  customers: any[];
  drivers: any[];
  vendors: any[];
  bookings: any[];
}

interface WaTemplate {
  key: string;
  title: string;
  category: string;
  recipientHint: 'customer' | 'driver' | 'vendor';
  build: (ctx: {
    name: string;
    bookingRef: string;
    pickup: string;
    drop: string;
    pickupTime: string;
    fare: string;
    balance: string;
    driverName: string;
    driverPhone: string;
    vehicleReg: string;
    invoiceUrl: string;
  }) => string;
}

const TEMPLATES: WaTemplate[] = [
  {
    key: 'booking_confirmation',
    title: 'Booking Confirmation',
    category: 'Booking',
    recipientHint: 'customer',
    build: (c) =>
      `🚖 *URGENT TAXIS — BOOKING CONFIRMED*\n\nHello ${c.name},\nYour booking *${c.bookingRef}* is confirmed!\n\n📍 *Pickup:* ${c.pickup}\n🏁 *Drop:* ${c.drop}\n📅 *Pickup Time:* ${c.pickupTime}\n💰 *Total Fare:* ₹${c.fare}\n\nThank you for choosing Urgent Taxis! Helpline: +91 7310651940`,
  },
  {
    key: 'cab_driver_assigned',
    title: 'Cab & Driver Assigned',
    category: 'Booking',
    recipientHint: 'customer',
    build: (c) =>
      `🚖 *URGENT TAXIS — DRIVER ASSIGNED*\n\nHello ${c.name},\nDriver details for booking *${c.bookingRef}*:\n\n👨‍✈️ *Driver:* ${c.driverName} (${c.driverPhone})\n🚘 *Vehicle:* ${c.vehicleReg}\n📍 *Pickup:* ${c.pickup} at ${c.pickupTime}\n\nHave a safe journey!`,
  },
  {
    key: 'driver_dispatch',
    title: 'Driver Trip Dispatch',
    category: 'Driver Dispatch',
    recipientHint: 'driver',
    build: (c) =>
      `🚖 *URGENT TAXIS — TRIP DISPATCH*\n\nHello ${c.driverName},\nPlease report for trip *${c.bookingRef}*:\n\n👤 *Customer:* ${c.name}\n📍 *Pickup:* ${c.pickup}\n🏁 *Drop:* ${c.drop}\n📅 *Reporting Time:* ${c.pickupTime}\n🚘 *Vehicle:* ${c.vehicleReg}\n\nReply once reached pickup point.`,
  },
  {
    key: 'vendor_assignment',
    title: 'Vendor Booking Assignment',
    category: 'Vendor Dispatch',
    recipientHint: 'vendor',
    build: (c) =>
      `🚖 *URGENT TAXIS — VENDOR DISPATCH*\n\nHello ${c.name},\nNew trip assigned (*${c.bookingRef}*):\n\n📍 *Route:* ${c.pickup} → ${c.drop}\n📅 *Pickup Time:* ${c.pickupTime}\n🚘 *Vehicle:* ${c.vehicleReg}\n👨‍✈️ *Driver:* ${c.driverName}\n\nPlease ensure timely reporting.`,
  },
  {
    key: 'invoice_share',
    title: 'Invoice Share Link',
    category: 'Invoice & Quotation',
    recipientHint: 'customer',
    build: (c) =>
      `🧾 *URGENT TAXIS — INVOICE*\n\nHello ${c.name},\nYour invoice for booking *${c.bookingRef}* (₹${c.fare}) is ready.\n\n🔗 *View / Download:* ${c.invoiceUrl}\n\nThank you for riding with Urgent Taxis!`,
  },
  {
    key: 'payment_reminder',
    title: 'Payment / Balance Reminder + Pay Link',
    category: 'Payment Reminder',
    recipientHint: 'customer',
    build: (c) =>
      `💳 *URGENT TAXIS — PAYMENT LINK*\n\nHello ${c.name},\nPlease complete your payment for booking *${c.bookingRef}*:\n\n💰 *Total Fare:* ₹${c.fare}\n⏳ *Pending Balance / Token:* ₹${c.balance}\n🔗 *Pay Online (QR / UPI):* https://urgenttaxis.com/payment?ref=${encodeURIComponent(c.bookingRef)}&amount=${encodeURIComponent(c.balance)}\n\nPlease share the payment confirmation screenshot once paid. Thank you!`,
  },
  {
    key: 'customer_followup',
    title: 'Trip Feedback & Follow-Up',
    category: 'Customer Follow-Up',
    recipientHint: 'customer',
    build: (c) =>
      `✨ *URGENT TAXIS — FEEDBACK*\n\nHello ${c.name},\nThank you for travelling with Urgent Taxis (*${c.bookingRef}*).\nWe hope you had a smooth ride! Reply with your feedback anytime.`,
  },
];

function sanitizePhoneForWa(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export default function WhatsAppClient({ customers, drivers, vendors, bookings }: WhatsAppClientProps) {
  const [templateSearch, setTemplateSearch] = useState('');
  const [templateCategory, setTemplateCategory] = useState('All');
  const [selectedTemplateKey, setSelectedTemplateKey] = useState(TEMPLATES[0].key);

  const [recipientType, setRecipientType] = useState<'customer' | 'driver' | 'vendor' | 'custom'>('customer');
  const [recipientId, setRecipientId] = useState(customers[0]?.id || '');
  const [customName, setCustomName] = useState('');
  const [customPhone, setCustomPhone] = useState('');
  const [bookingId, setBookingId] = useState(bookings[0]?.id || '');

  const [messageText, setMessageText] = useState('');
  const [draftStatus, setDraftStatus] = useState<'Draft' | 'Prepared' | 'Opened in WhatsApp' | 'Confirmed Sent'>('Draft');
  const [waUrl, setWaUrl] = useState('');
  const [logs, setLogs] = useState<any[]>([]);
  const [comms, setComms] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    const res = await fetch('/api/admin/whatsapp');
    const json = await res.json();
    if (res.ok && json.success) {
      setLogs(json.logs || []);
      setComms(json.communications || []);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const filteredTemplates = useMemo(() => {
    const q = templateSearch.trim().toLowerCase();
    return TEMPLATES.filter((t) => {
      const catOk = templateCategory === 'All' || t.category === templateCategory;
      const qOk = !q || t.title.toLowerCase().includes(q) || t.category.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [templateSearch, templateCategory]);

  const selectedBooking = useMemo(() => bookings.find((b) => b.id === bookingId) || null, [bookings, bookingId]);

  const resolvedRecipient = useMemo(() => {
    if (recipientType === 'customer') {
      const c = customers.find((x) => x.id === recipientId);
      return { name: c?.full_name || 'Customer', phone: c?.phone || '', customerId: c?.id || null };
    }
    if (recipientType === 'driver') {
      const d = drivers.find((x) => x.id === recipientId);
      return { name: d?.full_name || 'Driver', phone: d?.phone || '', customerId: null };
    }
    if (recipientType === 'vendor') {
      const v = vendors.find((x) => x.id === recipientId);
      return { name: v?.company_name || v?.contact_person || 'Vendor', phone: v?.phone || '', customerId: null };
    }
    return { name: customName || 'Guest', phone: customPhone, customerId: null };
  }, [recipientType, recipientId, customers, drivers, vendors, customName, customPhone]);

  const applyTemplate = useCallback(
    (key: string) => {
      const tpl = TEMPLATES.find((t) => t.key === key) || TEMPLATES[0];
      const bk = selectedBooking;
      const snap = bk?.fare_snapshots
        ? Array.isArray(bk.fare_snapshots)
          ? bk.fare_snapshots[0]
          : bk.fare_snapshots
        : null;
      const assign = bk?.fleet_assignments
        ? Array.isArray(bk.fleet_assignments)
          ? bk.fleet_assignments[0]
          : bk.fleet_assignments
        : null;
      const inv = bk?.invoices ? (Array.isArray(bk.invoices) ? bk.invoices[0] : bk.invoices) : null;

      const built = tpl.build({
        name: resolvedRecipient.name || bk?.customers?.full_name || 'Customer',
        bookingRef: bk?.booking_reference || 'UT-BOOKING',
        pickup: bk?.pickup_address || 'Pickup Location',
        drop: bk?.drop_address || 'Drop Location',
        pickupTime: bk?.pickup_datetime ? new Date(bk.pickup_datetime).toLocaleString() : 'Scheduled Time',
        fare: String(snap?.customer_payable ?? 0),
        balance: String(snap?.balance_amount ?? snap?.customer_payable ?? 0),
        driverName: assign?.drivers?.full_name || 'Assigned Driver',
        driverPhone: assign?.drivers?.phone || 'On Request',
        vehicleReg: assign?.actual_fleet?.registration_number || 'Assigned Cab',
        invoiceUrl: inv
          ? `https://urgenttaxis.com/booking-confirmation/${bk?.booking_reference}/invoice`
          : `https://urgenttaxis.com/booking-confirmation/${bk?.booking_reference || ''}`,
      });
      setMessageText(built);
      setDraftStatus('Draft');
      setWaUrl('');
    },
    [selectedBooking, resolvedRecipient.name]
  );

  useEffect(() => {
    applyTemplate(selectedTemplateKey);
  }, [selectedTemplateKey, bookingId, recipientId, recipientType]); // eslint-disable-line react-hooks/exhaustive-deps

  const recordStatus = async (nextStatus: 'Prepared' | 'Opened in WhatsApp' | 'Confirmed Sent') => {
    const cleanDigits = sanitizePhoneForWa(resolvedRecipient.phone);
    if (!cleanDigits) {
      setFeedback('Please enter or select a valid phone number.');
      return null;
    }
    const generatedUrl = `https://api.whatsapp.com/send?phone=${cleanDigits}&text=${encodeURIComponent(messageText)}`;
    setWaUrl(generatedUrl);
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient_type: recipientType,
          recipient_name: resolvedRecipient.name,
          recipient_phone: resolvedRecipient.phone,
          customer_id: resolvedRecipient.customerId,
          booking_id: bookingId || null,
          template_key: selectedTemplateKey,
          status: nextStatus,
          message_text: messageText,
          wa_url: generatedUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to log WhatsApp action');
      setDraftStatus(nextStatus);
      setFeedback(`Recorded status: ${nextStatus}`);
      await loadHistory();
      return generatedUrl;
    } catch (err: any) {
      setFeedback(err.message);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleOpenWhatsApp = async () => {
    const url = await recordStatus('Opened in WhatsApp');
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
  };

  const copyMessage = async () => {
    await navigator.clipboard.writeText(messageText);
    setFeedback('Message copied to clipboard.');
  };

  const copyBookingDetails = async () => {
    if (!selectedBooking) return;
    const summary = `Booking: ${selectedBooking.booking_reference} | ${selectedBooking.customers?.full_name} (${selectedBooking.customers?.phone}) | ${selectedBooking.pickup_address} -> ${selectedBooking.drop_address || 'Local'} | ${new Date(selectedBooking.pickup_datetime).toLocaleString()}`;
    await navigator.clipboard.writeText(summary);
    setFeedback('Booking details copied to clipboard.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">WhatsApp Message Centre (Zero-Cost Click-to-Chat)</h1>
        <p className="text-sm text-slate-500">
          Official wa.me links with CRM templates, manual send confirmation, and communication history.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Template Library */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <h2 className="font-bold text-slate-900">Message Templates</h2>
          <input
            value={templateSearch}
            onChange={(e) => setTemplateSearch(e.target.value)}
            placeholder="Search templates..."
            className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
          />
          <select
            value={templateCategory}
            onChange={(e) => setTemplateCategory(e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
          >
            <option value="All">All Categories</option>
            <option value="Booking">Booking</option>
            <option value="Driver Dispatch">Driver Dispatch</option>
            <option value="Vendor Dispatch">Vendor Dispatch</option>
            <option value="Invoice & Quotation">Invoice & Quotation</option>
            <option value="Payment Reminder">Payment Reminder</option>
            <option value="Customer Follow-Up">Customer Follow-Up</option>
          </select>
          <div className="space-y-1.5 max-h-80 overflow-y-auto">
            {filteredTemplates.map((t) => (
              <button
                key={t.key}
                onClick={() => setSelectedTemplateKey(t.key)}
                className={`w-full text-left p-2.5 rounded-lg border text-xs transition ${
                  selectedTemplateKey === t.key
                    ? 'border-blue-600 bg-blue-50 text-blue-900 font-bold'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div>{t.title}</div>
                <div className="text-[10px] text-slate-500 uppercase mt-0.5">{t.category}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Composer & Preview */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-slate-900">Compose & Preview</h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700">
              Status: {draftStatus}
            </span>
          </div>

          {feedback && (
            <div className="text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 p-2.5 rounded-lg">
              {feedback}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Recipient Type</label>
              <select
                value={recipientType}
                onChange={(e) => {
                  const t = e.target.value as 'customer' | 'driver' | 'vendor' | 'custom';
                  setRecipientType(t);
                  if (t === 'customer') setRecipientId(customers[0]?.id || '');
                  if (t === 'driver') setRecipientId(drivers[0]?.id || '');
                  if (t === 'vendor') setRecipientId(vendors[0]?.id || '');
                }}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              >
                <option value="customer">Customer</option>
                <option value="driver">Driver</option>
                <option value="vendor">Vendor</option>
                <option value="custom">Custom Phone</option>
              </select>
            </div>

            {recipientType !== 'custom' ? (
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Select Recipient</label>
                <select
                  value={recipientId}
                  onChange={(e) => setRecipientId(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                >
                  {(recipientType === 'customer' ? customers : recipientType === 'driver' ? drivers : vendors).map(
                    (r) => (
                      <option key={r.id} value={r.id}>
                        {r.full_name || r.company_name} ({r.phone})
                      </option>
                    )
                  )}
                </select>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Name"
                  className="border border-slate-300 rounded-lg px-2 py-2 text-sm"
                />
                <input
                  value={customPhone}
                  onChange={(e) => setCustomPhone(e.target.value)}
                  placeholder="Phone"
                  className="border border-slate-300 rounded-lg px-2 py-2 text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Booking Context</label>
              <select
                value={bookingId}
                onChange={(e) => setBookingId(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              >
                <option value="">None</option>
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.booking_reference} — {b.customers?.full_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              Message Preview (Sending to {resolvedRecipient.name} — {resolvedRecipient.phone || 'No Phone'})
            </label>
            <textarea
              rows={7}
              value={messageText}
              onChange={(e) => {
                setMessageText(e.target.value);
                setDraftStatus('Draft');
              }}
              className="w-full border border-slate-300 rounded-lg p-3 text-sm font-sans"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => recordStatus('Prepared')}
              className="px-3 py-2 rounded-lg bg-[#1e1b4b] hover:bg-[#312e81] text-white text-xs font-bold disabled:opacity-50"
            >
              Prepare Link
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleOpenWhatsApp}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
            >
              Open WhatsApp (wa.me)
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => recordStatus('Confirmed Sent')}
              className="px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold disabled:opacity-50"
            >
              Mark Manually Sent
            </button>
            <button
              type="button"
              onClick={copyMessage}
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Copy Message
            </button>
            {selectedBooking && (
              <button
                type="button"
                onClick={copyBookingDetails}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Copy Booking Details
              </button>
            )}
          </div>

          {waUrl && (
            <div className="text-xs bg-slate-50 border border-slate-200 p-2.5 rounded break-all">
              <strong className="text-slate-700">Generated wa.me URL:</strong>{' '}
              <a href={waUrl} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline">
                {waUrl}
              </a>
            </div>
          )}
        </div>
      </div>

      {/* History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="font-bold text-slate-900">WhatsApp Preparation & Manual Send History ({logs.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[750px]">
            <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500 font-bold">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Recipient</th>
                <th className="px-4 py-3">Template</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Preview</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    No WhatsApp messages prepared yet ({comms.length} customer comms).
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">
                      {new Date(l.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      {l.new_values?.recipient_name} ({l.new_values?.recipient_phone})
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{l.new_values?.template_key}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold ${
                          l.new_values?.status === 'Confirmed Sent'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        {l.new_values?.status || l.action}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 truncate max-w-md">{l.new_values?.preview}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

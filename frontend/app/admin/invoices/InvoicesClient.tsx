'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import OfficialUrgentTaxisDocument from '@/components/billing/OfficialUrgentTaxisDocument';

interface InvoicesClientProps {
  bookings: any[];
  customers: any[];
  categories: any[];
}

export default function InvoicesClient({ bookings, customers, categories }: InvoicesClientProps) {
  const [tab, setTab] = useState<'invoices' | 'quotations'>('invoices');
  const [invoices, setInvoices] = useState<any[]>([]);
  const [quotations, setQuotations] = useState<any[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const [invModal, setInvModal] = useState(false);
  const [bookingId, setBookingId] = useState(bookings[0]?.id || '');
  const [invAmount, setInvAmount] = useState('');
  const [invTax, setInvTax] = useState('0');

  const [qtModal, setQtModal] = useState(false);
  const [qtCustomerId, setQtCustomerId] = useState(customers[0]?.id || '');
  const [qtCategoryId, setQtCategoryId] = useState(categories[0]?.id || '');
  const [qtTripType, setQtTripType] = useState('one_way');
  const [qtFare, setQtFare] = useState('');
  const [qtPickup, setQtPickup] = useState('');
  const [qtDrop, setQtDrop] = useState('');
  const [qtValidUntil, setQtValidUntil] = useState('');

  const [printQuote, setPrintQuote] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (query.trim()) sp.set('query', query.trim());
      const res = await fetch(`/api/admin/invoices?${sp.toString()}`);
      const json = await res.json();
      if (res.ok && json.success) {
        setInvoices(json.invoices || []);
        setQuotations(json.quotations || []);
      }
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doc_type: 'invoice',
          booking_id: bookingId,
          total_amount: invAmount ? Number(invAmount) : undefined,
          tax_amount: Number(invTax || 0),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Invoice creation failed');
      setInvModal(false);
      setInvAmount('');
      await loadDocs();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doc_type: 'quotation',
          customer_id: qtCustomerId,
          category_id: qtCategoryId,
          trip_type: qtTripType,
          quoted_fare: Number(qtFare),
          pickup_address: qtPickup,
          drop_address: qtDrop,
          valid_until: qtValidUntil || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Quotation creation failed');
      setQtModal(false);
      setQtFare('');
      setQtPickup('');
      setQtDrop('');
      setTab('quotations');
      await loadDocs();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Invoices & Quotations</h1>
          <p className="text-sm text-slate-500">Create, view, print, and export PDF invoices and customer quotations.</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => {
              setQtModal(true);
              setErrorMsg(null);
            }}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
          >
            + New Quotation
          </button>
          <button
            onClick={() => {
              setInvModal(true);
              setErrorMsg(null);
            }}
            className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold"
          >
            + Generate Invoice
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            onClick={() => setTab('invoices')}
            className={`px-4 py-1.5 rounded-lg text-sm font-bold ${
              tab === 'invoices' ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            Invoices ({invoices.length})
          </button>
          <button
            onClick={() => setTab('quotations')}
            className={`px-4 py-1.5 rounded-lg text-sm font-bold ${
              tab === 'quotations' ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            Quotations ({quotations.length})
          </button>
        </div>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search invoice or quote number..."
          className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm w-64"
        />
      </div>

      {tab === 'invoices' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[750px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-bold">
                <tr>
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Booking</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3">Issued</th>
                  <th className="px-4 py-3 text-right">View / Print</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                      Loading invoices...
                    </td>
                  </tr>
                ) : invoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                      No invoices issued yet.
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => {
                    const paid = (inv.payments || [])
                      .filter((p: any) => p.status === 'success')
                      .reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
                    return (
                      <tr key={inv.id}>
                        <td className="px-4 py-3 font-bold text-blue-700">
                          <Link href={`/admin/invoices/${inv.id}`} className="hover:underline">
                            {inv.invoice_number}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{inv.bookings?.booking_reference || '—'}</td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{inv.customers?.full_name}</div>
                          <div className="text-xs text-slate-500">{inv.customers?.phone}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-bold">₹{Number(inv.total_amount).toLocaleString()}</td>
                        <td className="px-4 py-3 text-right font-semibold text-emerald-600">
                          ₹{paid.toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{new Date(inv.issued_at).toLocaleDateString()}</td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={`/admin/invoices/${inv.id}`}
                            className="px-3 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800"
                          >
                            View / PDF
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[750px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-bold">
                <tr>
                  <th className="px-4 py-3">Quote #</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Category & Trip</th>
                  <th className="px-4 py-3 text-right">Quoted Fare</th>
                  <th className="px-4 py-3">Valid Until</th>
                  <th className="px-4 py-3 text-right">Print / PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {quotations.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                      No quotations created yet.
                    </td>
                  </tr>
                ) : (
                  quotations.map((q) => (
                    <tr key={q.id}>
                      <td className="px-4 py-3 font-bold text-emerald-700">{q.quote_number}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{q.customers?.full_name}</div>
                        <div className="text-xs text-slate-500">{q.customers?.phone}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {q.vehicle_categories?.name} &bull; {q.trip_type}
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold">₹{Number(q.quoted_fare).toLocaleString()}</td>
                      <td className="px-4 py-3 text-slate-600">{new Date(q.valid_until).toLocaleDateString()}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => setPrintQuote(q)}
                          className="px-3 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800"
                        >
                          View / PDF
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {invModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateInvoice} className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h2 className="text-lg font-extrabold text-slate-900">Generate Invoice</h2>
            {errorMsg && <p className="text-xs font-semibold text-red-600 bg-red-50 p-2 rounded">{errorMsg}</p>}
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Booking *</label>
              <select
                value={bookingId}
                onChange={(e) => setBookingId(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              >
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.booking_reference} — {b.customers?.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Total Amount (Opt override)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={invAmount}
                  onChange={(e) => setInvAmount(e.target.value)}
                  placeholder="Auto from fare"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Tax Amount (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={invTax}
                  onChange={(e) => setInvTax(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setInvModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-bold disabled:opacity-50"
              >
                {saving ? 'Generating...' : 'Generate Invoice'}
              </button>
            </div>
          </form>
        </div>
      )}

      {qtModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateQuote} className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h2 className="text-lg font-extrabold text-slate-900">Create Quotation</h2>
            {errorMsg && <p className="text-xs font-semibold text-red-600 bg-red-50 p-2 rounded">{errorMsg}</p>}
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Customer *</label>
              <select
                value={qtCustomerId}
                onChange={(e) => setQtCustomerId(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Category *</label>
                <select
                  value={qtCategoryId}
                  onChange={(e) => setQtCategoryId(e.target.value)}
                  required
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Trip Type</label>
                <select
                  value={qtTripType}
                  onChange={(e) => setQtTripType(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="one_way">One Way</option>
                  <option value="round_trip">Round Trip</option>
                  <option value="local">Local</option>
                  <option value="airport">Airport</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                value={qtPickup}
                onChange={(e) => setQtPickup(e.target.value)}
                placeholder="Pickup city/address"
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
              <input
                value={qtDrop}
                onChange={(e) => setQtDrop(e.target.value)}
                placeholder="Drop city/address"
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Quoted Fare (₹) *</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={qtFare}
                  onChange={(e) => setQtFare(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Valid Until</label>
                <input
                  type="date"
                  value={qtValidUntil}
                  onChange={(e) => setQtValidUntil(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setQtModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-bold disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Create Quotation'}
              </button>
            </div>
          </form>
        </div>
      )}

      {printQuote && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-4xl mx-auto space-y-3">
            <div className="bg-white rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 shadow-md print:hidden">
              <span className="text-sm font-extrabold text-slate-900">
                Quotation Preview — {printQuote.quote_number}
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-4 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold"
                >
                  Print / Save PDF
                </button>
                <button
                  onClick={() => setPrintQuote(null)}
                  className="px-4 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700"
                >
                  Close
                </button>
              </div>
            </div>

            <OfficialUrgentTaxisDocument
              kind="quotation"
              docNumber={printQuote.quote_number}
              issuedAt={printQuote.created_at}
              validUntil={printQuote.valid_until}
              statusLabel="Quotation"
              isPaidOrConfirmed={false}
              customerName={printQuote.customers?.full_name || 'Valued Passenger'}
              customerPhone={printQuote.customers?.phone || '—'}
              customerEmail={printQuote.customers?.email}
              tripType={printQuote.trip_type || 'one_way'}
              categoryName={printQuote.vehicle_categories?.name}
              pickupAddress={printQuote.breakdown_json?.pickup_address || '—'}
              dropAddress={printQuote.breakdown_json?.drop_address}
              totalAmount={Number(printQuote.quoted_fare || 0)}
              notes={printQuote.breakdown_json?.notes}
            />
          </div>
        </div>
      )}
    </div>
  );
}

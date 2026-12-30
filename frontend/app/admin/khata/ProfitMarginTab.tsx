'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import ModernDatePicker from '@/components/admin/ModernDatePicker';

type SubSection = 'dashboard' | 'bookings' | 'insurance' | 'state_tax' | 'other_income' | 'expenses' | 'accounts' | 'reconciliation';

const RANGE_OPTIONS = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'this_week', label: 'This Week' },
  { id: 'last_week', label: 'Last Week' },
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Previous Month' },
  { id: 'this_fy', label: 'This FY (Apr–Mar)' },
  { id: 'last_fy', label: 'Last FY' },
  { id: 'custom', label: 'Custom' },
];

export default function ProfitMarginTab({ accounts }: { accounts: any[] }) {
  const [sub, setSub] = useState<SubSection>('dashboard');
  const [range, setRange] = useState('this_month');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [showTaxModal, setShowTaxModal] = useState(false);
  const [showIncomeModal, setShowIncomeModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [taxForm, setTaxForm] = useState({
    booking_reference: '',
    vehicle_number: '',
    vehicle_owner: '',
    driver_name: '',
    pickup_state: '',
    destination_state: '',
    tax_state: '',
    tax_type: 'State Border Tax',
    transaction_id: '',
    receipt_number: '',
    paid_by: 'Urgent Taxis',
    payer_name: '',
    actual_tax_paid: '',
    customer_collected: '',
    margin_recipient: 'Urgent Taxis',
    margin_account: '',
    margin_status: 'Received',
    payment_date: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  const [incForm, setIncForm] = useState({
    transaction_date: new Date().toISOString().slice(0, 10),
    category: 'Commission / Misc',
    description: '',
    amount: '',
    received_by: 'Urgent Taxis',
    account_name: '',
    reference_number: '',
    related_ref: '',
    notes: '',
  });

  async function loadProfit() {
    setLoading(true);
    try {
      const params = new URLSearchParams({ range });
      if (range === 'custom') {
        if (fromDate) params.set('from', fromDate);
        if (toDate) params.set('to', toDate);
      }
      const res = await fetch(`/api/admin/khata/profit?${params.toString()}`);
      if (!res.ok) {
        setMsg(`Profit data load failed (HTTP ${res.status}). Retry karo.`);
        return;
      }
      const json = await res.json();
      if (json.success) {
        setData(json);
      } else {
        setMsg(json.message || 'Profit data load failed.');
      }
    } catch {
      setMsg('Network error loading Profit Margin data. Please retry.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadProfit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range]);

  function exportCsv() {
    if (!data) return;
    const rows = [
      ['Source', 'Reference', 'Date', 'Details', 'Expected/Collected', 'Cost/Paid', 'Realized Profit/Margin'],
      ...(data.bookings || []).map((b: any) => ['Booking', b.booking_reference, b.journey_date, `${b.pickup} -> ${b.drop}`, b.amount_received, b.vendor_cost, b.realized_profit]),
      ...(data.insurance || []).map((i: any) => ['Insurance', i.policy_number, i.date, `${i.customer_name} (${i.insurer})`, i.expected_commission, 0, i.received_commission]),
      ...(data.state_tax || []).map((t: any) => ['State Tax', t.transaction_id || t.vehicle_number, t.payment_date, `${t.tax_state} (${t.tax_type})`, t.customer_collected, t.actual_tax_paid, t.margin]),
      ...(data.other_income || []).map((o: any) => ['Other Income', o.reference_number || o.id, o.transaction_date, o.description, o.amount, 0, o.amount]),
    ];
    const csv = rows.map((r) => r.map((c: any) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `urgent-taxis-profit-margin-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const kpis = data?.kpis || {
    total_realized_profit: 0,
    booking_profit: 0,
    insurance_profit: 0,
    state_tax_margin: 0,
    other_income: 0,
    total_expenses: 0,
    net_business_profit: 0,
    pending_expected_profit: 0,
  };

  const taxMarginPreview = Number(taxForm.customer_collected || 0) - Number(taxForm.actual_tax_paid || 0);

  return (
    <div className="space-y-4">
      {/* Header & Date Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Business Profit &amp; Tax Margin</h2>
          <p className="text-xs text-slate-500">
            Realized profit only (unpaid balances &amp; tax principal excluded). Period: <strong>{data?.window?.label || 'This Month'}</strong> ({data?.window?.from || '—'} → {data?.window?.to || '—'})
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={range} onChange={(e) => setRange(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold bg-white">
            {RANGE_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
          {range === 'custom' && (
            <>
              <ModernDatePicker value={fromDate} onChange={setFromDate} placeholder="From Date" className="w-40" />
              <ModernDatePicker value={toDate} onChange={setToDate} placeholder="To Date" className="w-40" />
              <button type="button" onClick={() => void loadProfit()} className="px-3 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-bold cursor-pointer">Apply</button>
            </>
          )}
          <button type="button" onClick={() => setShowTaxModal(true)} className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer">+ State Tax Entry</button>
          <button type="button" onClick={() => setShowIncomeModal(true)} className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer">+ Other Income</button>
          <button type="button" onClick={exportCsv} className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer">Export CSV</button>
        </div>
      </div>

      {msg && (
        <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-800 flex justify-between">
          <span>{msg}</span>
          <button type="button" onClick={() => setMsg(null)} className="font-bold cursor-pointer">×</button>
        </div>
      )}

      {/* Sub-Section Pills */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'dashboard', label: 'Profit Dashboard' },
          { id: 'bookings', label: `Booking Profit (${data?.bookings?.length || 0})` },
          { id: 'insurance', label: `Insurance Profit (${data?.insurance?.length || 0})` },
          { id: 'state_tax', label: `State Tax & Margin (${data?.state_tax?.length || 0})` },
          { id: 'other_income', label: `Other Income (${data?.other_income?.length || 0})` },
          { id: 'expenses', label: `Business Expenses (${data?.expenses?.length || 0})` },
          { id: 'accounts', label: 'Account-wise Allocation' },
          { id: 'reconciliation', label: 'Reconciliation & Audit' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSub(t.id as SubSection)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
              sub === t.id ? 'bg-blue-700 text-white border-blue-700' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <div className="p-8 text-center text-xs font-semibold text-slate-500 bg-white rounded-2xl border border-slate-200">Calculating realized profit &amp; tax margins...</div>
      ) : (
        <>
          {/* 8 KPI Cards */}
          {sub === 'dashboard' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { label: 'Total Realized Profit', val: kpis.total_realized_profit, cls: 'text-blue-700', bg: 'bg-blue-50/50 border-blue-200' },
                  { label: 'Booking Profit', val: kpis.booking_profit, cls: 'text-emerald-700', bg: 'bg-white border-slate-200' },
                  { label: 'Insurance Profit', val: kpis.insurance_profit, cls: 'text-indigo-700', bg: 'bg-white border-slate-200' },
                  { label: 'State Tax Margin', val: kpis.state_tax_margin, cls: 'text-teal-700', bg: 'bg-white border-slate-200' },
                  { label: 'Other Income', val: kpis.other_income, cls: 'text-slate-900', bg: 'bg-white border-slate-200' },
                  { label: 'Total Business Expenses', val: kpis.total_expenses, cls: 'text-rose-700', bg: 'bg-rose-50/50 border-rose-200' },
                  { label: 'Net Realized Business Profit', val: kpis.net_business_profit, cls: kpis.net_business_profit >= 0 ? 'text-emerald-700' : 'text-rose-700', bg: 'bg-emerald-50/50 border-emerald-200' },
                  { label: 'Pending / Expected Profit', val: kpis.pending_expected_profit, cls: 'text-amber-700', bg: 'bg-amber-50/50 border-amber-200' },
                ].map((k) => (
                  <div key={k.label} className={`rounded-2xl border p-4 shadow-xs ${k.bg}`}>
                    <p className="text-[11px] font-bold text-slate-600">{k.label}</p>
                    <p className={`text-xl font-black mt-1 ${k.cls}`}>₹ {Number(k.val || 0).toLocaleString('en-IN')}</p>
                  </div>
                ))}
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4 text-xs space-y-2">
                <h3 className="font-extrabold text-slate-900 text-sm">Profit Formula Summary (Strict Realized Basis)</h3>
                <p className="text-slate-600">
                  <strong>Net Realized Business Profit</strong> = Booking Profit (₹{kpis.booking_profit.toLocaleString('en-IN')}) + Insurance Commission Received (₹{kpis.insurance_profit.toLocaleString('en-IN')}) + State Tax Margin (₹{kpis.state_tax_margin.toLocaleString('en-IN')}) + Other Income (₹{kpis.other_income.toLocaleString('en-IN')}) − Business Expenses (₹{kpis.total_expenses.toLocaleString('en-IN')}) = <strong className={kpis.net_business_profit >= 0 ? 'text-emerald-700' : 'text-rose-700'}>₹{kpis.net_business_profit.toLocaleString('en-IN')}</strong>
                </p>
              </div>
            </div>
          )}

          {sub === 'bookings' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
              <table className="w-full text-xs text-left min-w-[820px]">
                <thead className="bg-slate-50 border-b border-slate-200 uppercase text-[10px] text-slate-500">
                  <tr>
                    <th className="p-3">Ref</th>
                    <th className="p-3">Customer / Route</th>
                    <th className="p-3">Date</th>
                    <th className="p-3 text-right">Fare</th>
                    <th className="p-3 text-right">Received</th>
                    <th className="p-3 text-right">Pending</th>
                    <th className="p-3 text-right">Vendor Cost</th>
                    <th className="p-3 text-right">Realized Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.bookings || []).length === 0 ? (
                    <tr><td colSpan={8} className="p-6 text-center text-slate-400">No bookings in selected period.</td></tr>
                  ) : (data?.bookings || []).map((b: any) => (
                    <tr key={b.id} className="hover:bg-slate-50/70">
                      <td className="p-3"><Link href={`/admin/bookings/${b.id}`} className="font-mono font-bold text-blue-700 hover:underline">{b.booking_reference}</Link></td>
                      <td className="p-3"><div className="font-bold text-slate-900">{b.customer_name}</div><div className="text-[10px] text-slate-500">{b.pickup} → {b.drop}</div></td>
                      <td className="p-3 whitespace-nowrap">{b.journey_date}</td>
                      <td className="p-3 text-right">₹{b.total_fare.toLocaleString('en-IN')}</td>
                      <td className="p-3 text-right font-bold text-emerald-700">₹{b.amount_received.toLocaleString('en-IN')}</td>
                      <td className="p-3 text-right text-amber-700">₹{b.pending_balance.toLocaleString('en-IN')}</td>
                      <td className="p-3 text-right text-rose-700">₹{b.vendor_cost.toLocaleString('en-IN')}</td>
                      <td className={`p-3 text-right font-black ${b.realized_profit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>₹{b.realized_profit.toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {sub === 'insurance' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
              <table className="w-full text-xs text-left min-w-[780px]">
                <thead className="bg-slate-50 border-b border-slate-200 uppercase text-[10px] text-slate-500">
                  <tr>
                    <th className="p-3">Customer / Vehicle</th>
                    <th className="p-3">Insurer</th>
                    <th className="p-3 text-right">Premium (Not Profit)</th>
                    <th className="p-3 text-right">Expected Comm.</th>
                    <th className="p-3 text-right">Received Profit</th>
                    <th className="p-3 text-right">Pending</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.insurance || []).length === 0 ? (
                    <tr><td colSpan={7} className="p-6 text-center text-slate-400">No verified insurance commission records in this period.</td></tr>
                  ) : (data?.insurance || []).map((i: any) => (
                    <tr key={i.id} className="hover:bg-slate-50/70">
                      <td className="p-3 font-bold text-slate-900">{i.customer_name} <span className="block font-mono text-[10px] text-slate-500">{i.vehicle_number}</span></td>
                      <td className="p-3">{i.insurer}</td>
                      <td className="p-3 text-right text-slate-500">₹{i.premium.toLocaleString('en-IN')}</td>
                      <td className="p-3 text-right font-semibold">₹{i.expected_commission.toLocaleString('en-IN')}</td>
                      <td className="p-3 text-right font-black text-emerald-700">₹{i.received_commission.toLocaleString('en-IN')}</td>
                      <td className="p-3 text-right text-amber-700">₹{i.pending_commission.toLocaleString('en-IN')}</td>
                      <td className="p-3 capitalize font-bold">{i.payout_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {sub === 'state_tax' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
              <table className="w-full text-xs text-left min-w-[820px]">
                <thead className="bg-slate-50 border-b border-slate-200 uppercase text-[10px] text-slate-500">
                  <tr>
                    <th className="p-3">Date / Vehicle</th>
                    <th className="p-3">State / Tax Type</th>
                    <th className="p-3">Paid By / UTR</th>
                    <th className="p-3 text-right">Actual Tax Paid</th>
                    <th className="p-3 text-right">Collected</th>
                    <th className="p-3 text-right">Margin</th>
                    <th className="p-3">Recipient / Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.state_tax || []).length === 0 ? (
                    <tr><td colSpan={7} className="p-6 text-center text-slate-400">No state tax entries yet. Click <strong>+ State Tax Entry</strong> to track border tax / permit margin.</td></tr>
                  ) : (data?.state_tax || []).map((t: any) => (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="p-3 font-mono font-bold text-slate-900">{t.vehicle_number}<span className="block font-sans text-[10px] text-slate-500">{t.payment_date}</span></td>
                      <td className="p-3">{t.tax_state || '—'} <span className="block text-[10px] text-slate-500">{t.tax_type}</span></td>
                      <td className="p-3">{t.paid_by} {t.transaction_id && <span className="block font-mono text-[10px] text-slate-500">UTR: {t.transaction_id}</span>}</td>
                      <td className="p-3 text-right text-rose-700 font-semibold">₹{Number(t.actual_tax_paid || 0).toLocaleString('en-IN')}</td>
                      <td className="p-3 text-right text-blue-700 font-semibold">₹{Number(t.customer_collected || 0).toLocaleString('en-IN')}</td>
                      <td className={`p-3 text-right font-black ${Number(t.margin || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>₹{Number(t.margin || 0).toLocaleString('en-IN')}</td>
                      <td className="p-3">{t.margin_recipient} <span className="block text-[10px] text-slate-500">{t.margin_status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {sub === 'other_income' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
              <table className="w-full text-xs text-left min-w-[680px]">
                <thead className="bg-slate-50 border-b border-slate-200 uppercase text-[10px] text-slate-500">
                  <tr>
                    <th className="p-3">Date</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Description</th>
                    <th className="p-3">Received By / Account</th>
                    <th className="p-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.other_income || []).length === 0 ? (
                    <tr><td colSpan={5} className="p-6 text-center text-slate-400">No other income recorded in this period.</td></tr>
                  ) : (data?.other_income || []).map((o: any) => (
                    <tr key={o.id}>
                      <td className="p-3">{o.transaction_date}</td>
                      <td className="p-3 font-semibold">{o.category}</td>
                      <td className="p-3">{o.description}</td>
                      <td className="p-3">{o.received_by} {o.account_name && `(${o.account_name})`}</td>
                      <td className="p-3 text-right font-black text-emerald-700">₹{Number(o.amount || 0).toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {sub === 'expenses' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 uppercase text-[10px] text-slate-500">
                  <tr><th className="p-3">Date</th><th className="p-3">Category</th><th className="p-3">Description</th><th className="p-3 text-right">Total (incl. GST)</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.expenses || []).map((e: any) => (
                    <tr key={e.id}>
                      <td className="p-3">{String(e.expense_date || '').slice(0, 10)}</td>
                      <td className="p-3 font-semibold">{e.category}</td>
                      <td className="p-3">{e.description}</td>
                      <td className="p-3 text-right font-bold text-rose-700">₹{(Number(e.amount || 0) + Number(e.gst_amount || 0)).toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {sub === 'accounts' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {(data?.accounts || accounts || []).map((a: any) => (
                <div key={a.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1 text-xs">
                  <div className="font-extrabold text-slate-900">{a.account_name}</div>
                  <div className="text-[11px] uppercase text-slate-500">{String(a.account_type || '').replace(/_/g, ' ')}</div>
                  <div className="pt-2 border-t border-slate-100 flex justify-between">
                    <span className="text-slate-500">State Tax Margin Allocated</span>
                    <strong className="text-emerald-700">₹{(data?.state_tax || []).filter((t: any) => t.margin_account === a.account_name).reduce((s: number, t: any) => s + Number(t.margin || 0), 0).toLocaleString('en-IN')}</strong>
                  </div>
                </div>
              ))}
            </div>
          )}

          {sub === 'reconciliation' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
              <h3 className="font-extrabold text-slate-900 text-sm">Reconciliation &amp; Discrepancy Flags</h3>
              <p className="text-slate-600">• Unpaid booking customer balances excluded from realized profit: <strong>₹{(data?.bookings || []).reduce((s: number, b: any) => s + b.pending_balance, 0).toLocaleString('en-IN')}</strong></p>
              <p className="text-slate-600">• Driver-paid state taxes awaiting reimbursement: <strong>{(data?.state_tax || []).filter((t: any) => t.paid_by === 'Driver' && t.reimbursement_status !== 'Reimbursed').length}</strong> entries</p>
              <p className="text-slate-600">• State tax entries with negative margin (loss / pending recovery): <strong>{(data?.state_tax || []).filter((t: any) => Number(t.margin || 0) < 0).length}</strong> entries</p>
              <p className="text-slate-600">• Pending insurance commissions: <strong>₹{(data?.insurance || []).reduce((s: number, i: any) => s + i.pending_commission, 0).toLocaleString('en-IN')}</strong></p>
            </div>
          )}
        </>
      )}

      {/* State Tax Modal */}
      {showTaxModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              const res = await fetch('/api/admin/khata/profit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ kind: 'state_tax', ...taxForm }),
              });
              const json = await res.json();
              setSaving(false);
              setMsg(json.success ? `State tax margin saved (₹${taxMarginPreview}).` : json.message || 'Failed');
              if (json.success) {
                setShowTaxModal(false);
                void loadProfit();
              }
            }}
            className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full max-h-[92vh] overflow-y-auto p-5 space-y-3 text-xs"
          >
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="text-base font-extrabold text-slate-900">Record State Tax Payment &amp; Margin</h3>
              <button type="button" onClick={() => setShowTaxModal(false)} className="px-2 py-1 rounded bg-slate-100 font-bold cursor-pointer">✕</button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input required placeholder="Vehicle Reg No. *" value={taxForm.vehicle_number} onChange={(e) => setTaxForm({ ...taxForm, vehicle_number: e.target.value.toUpperCase() })} className="px-3 py-2 border rounded-xl font-mono uppercase" />
              <input placeholder="Booking Ref (Optional)" value={taxForm.booking_reference} onChange={(e) => setTaxForm({ ...taxForm, booking_reference: e.target.value.toUpperCase() })} className="px-3 py-2 border rounded-xl font-mono uppercase" />
              <input placeholder="Tax Paid State (e.g. UK / HP)" value={taxForm.tax_state} onChange={(e) => setTaxForm({ ...taxForm, tax_state: e.target.value })} className="px-3 py-2 border rounded-xl" />
              <input placeholder="UTR / Transaction ID" value={taxForm.transaction_id} onChange={(e) => setTaxForm({ ...taxForm, transaction_id: e.target.value.toUpperCase() })} className="px-3 py-2 border rounded-xl font-mono" />
              <select value={taxForm.paid_by} onChange={(e) => setTaxForm({ ...taxForm, paid_by: e.target.value })} className="px-3 py-2 border rounded-xl bg-white">
                <option value="Urgent Taxis">Paid By: Urgent Taxis</option>
                <option value="Driver">Paid By: Driver</option>
                <option value="Vehicle Owner">Paid By: Vehicle Owner</option>
                <option value="Customer">Paid By: Customer</option>
              </select>
              <ModernDatePicker value={taxForm.payment_date} onChange={(val) => setTaxForm({ ...taxForm, payment_date: val })} placeholder="Payment Date" />
              <input required type="number" min="0" step="0.01" placeholder="Actual Online Tax Paid (₹) *" value={taxForm.actual_tax_paid} onChange={(e) => setTaxForm({ ...taxForm, actual_tax_paid: e.target.value })} className="px-3 py-2 border rounded-xl font-bold" />
              <input required type="number" min="0" step="0.01" placeholder="Customer Collected (₹) *" value={taxForm.customer_collected} onChange={(e) => setTaxForm({ ...taxForm, customer_collected: e.target.value })} className="px-3 py-2 border rounded-xl font-bold" />
              <input placeholder="Margin Recipient (e.g. Urgent Taxis)" value={taxForm.margin_recipient} onChange={(e) => setTaxForm({ ...taxForm, margin_recipient: e.target.value })} className="px-3 py-2 border rounded-xl" />
              <select value={taxForm.margin_account} onChange={(e) => setTaxForm({ ...taxForm, margin_account: e.target.value })} className="px-3 py-2 border rounded-xl bg-white">
                <option value="">Receiving Account</option>
                {accounts.map((a: any) => <option key={a.id} value={a.account_name}>{a.account_name}</option>)}
              </select>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex justify-between font-bold">
              <span>Calculated Extra Tax Margin:</span>
              <span className={taxMarginPreview >= 0 ? 'text-emerald-700' : 'text-rose-700'}>₹ {taxMarginPreview.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowTaxModal(false)} className="px-4 py-2 border rounded-xl cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="px-5 py-2 bg-emerald-600 text-white rounded-xl font-bold cursor-pointer">{saving ? 'Saving...' : 'Save State Tax'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Other Income Modal */}
      {showIncomeModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              const res = await fetch('/api/admin/khata/profit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ kind: 'other_income', ...incForm }),
              });
              const json = await res.json();
              setSaving(false);
              setMsg(json.success ? 'Other business income saved.' : json.message || 'Failed');
              if (json.success) {
                setShowIncomeModal(false);
                void loadProfit();
              }
            }}
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-3 text-xs"
          >
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="text-base font-extrabold text-slate-900">Record Other Business Income</h3>
              <button type="button" onClick={() => setShowIncomeModal(false)} className="px-2 py-1 rounded bg-slate-100 font-bold cursor-pointer">✕</button>
            </div>
            <input required placeholder="Description *" value={incForm.description} onChange={(e) => setIncForm({ ...incForm, description: e.target.value })} className="w-full px-3 py-2 border rounded-xl" />
            <div className="grid grid-cols-2 gap-2">
              <input required type="number" min="1" step="0.01" placeholder="Amount (₹) *" value={incForm.amount} onChange={(e) => setIncForm({ ...incForm, amount: e.target.value })} className="px-3 py-2 border rounded-xl font-bold" />
              <ModernDatePicker value={incForm.transaction_date} onChange={(val) => setIncForm({ ...incForm, transaction_date: val })} placeholder="Transaction Date" />
              <input placeholder="Ref No. (Duplicate Check)" value={incForm.reference_number} onChange={(e) => setIncForm({ ...incForm, reference_number: e.target.value })} className="px-3 py-2 border rounded-xl font-mono" />
              <select value={incForm.account_name} onChange={(e) => setIncForm({ ...incForm, account_name: e.target.value })} className="px-3 py-2 border rounded-xl bg-white">
                <option value="">Receiving Account</option>
                {accounts.map((a: any) => <option key={a.id} value={a.account_name}>{a.account_name}</option>)}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowIncomeModal(false)} className="px-4 py-2 border rounded-xl cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="px-5 py-2 bg-blue-700 text-white rounded-xl font-bold cursor-pointer">{saving ? 'Saving...' : 'Save Income'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

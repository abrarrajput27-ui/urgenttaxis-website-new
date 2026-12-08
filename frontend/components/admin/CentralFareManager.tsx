'use client';

import { useEffect, useState } from 'react';
import {
  CentralFareConfig,
  DemandSurgeResult,
  TaxAndPaymentBreakdown,
  DEFAULT_CENTRAL_FARE_CONFIG,
} from '@/lib/pricing/demand-surge';
import type { FareConfigAuditEntry } from '@/lib/pricing/config-store';

type TabKey =
  | 'overview'
  | 'vehicles'
  | 'day_rules'
  | 'festivals'
  | 'low_demand'
  | 'tax_payment'
  | 'simulator'
  | 'audit';

export default function CentralFareManager({ canPublish }: { canPublish: boolean }) {
  const [tab, setTab] = useState<TabKey>('overview');
  const [config, setConfig] = useState<CentralFareConfig>(DEFAULT_CENTRAL_FARE_CONFIG);
  const [audit, setAudit] = useState<FareConfigAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  // Simulator state
  const [simBaseFare, setSimBaseFare] = useState(5000);
  const [simPickup, setSimPickup] = useState('Delhi');
  const [simDrop, setSimDrop] = useState('Munsiyari');
  const [simDate, setSimDate] = useState('2026-12-25T10:00');
  const [simDiscount, setSimDiscount] = useState(0);
  const [simResult, setSimResult] = useState<{
    surge: DemandSurgeResult;
    breakdown: TaxAndPaymentBreakdown;
  } | null>(null);

  // Add Festival state
  const [newFestName, setNewFestName] = useState('');
  const [newFestStart, setNewFestStart] = useState('');
  const [newFestEnd, setNewFestEnd] = useState('');

  // Add Low-Demand state
  const [newDestName, setNewDestName] = useState('');
  const [newDestState, setNewDestState] = useState('Uttarakhand');

  useEffect(() => {
    fetch('/api/admin/fare-config')
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok) {
          setConfig(d.draftConfig ?? d.activeConfig ?? DEFAULT_CENTRAL_FARE_CONFIG);
          setAudit(d.auditHistory ?? []);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  async function runSimulation() {
    const res = await fetch('/api/admin/fare-config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'simulate',
        config,
        simulation: {
          baseFare: simBaseFare,
          pickupLocation: simPickup,
          dropLocation: simDrop,
          pickupDateTime: simDate,
          discountAmount: simDiscount,
        },
      }),
    });
    const d = await res.json();
    if (d?.ok) setSimResult({ surge: d.surge, breakdown: d.breakdown });
  }

  async function saveConfig(action: 'save_draft' | 'approve_publish') {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/fare-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          config,
          reason: reason || (action === 'approve_publish' ? 'Approved & Published' : 'Saved Draft'),
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.ok) {
        setStatusMsg(d.error || 'Failed to save configuration');
      } else {
        setConfig(d.activeConfig ?? d.draftConfig ?? config);
        setAudit(d.auditHistory ?? audit);
        setReason('');
        setStatusMsg(
          action === 'approve_publish'
            ? 'Approved & published to local central fare engine.'
            : 'Saved as draft (preview/simulation ready).',
        );
      }
    } finally {
      setSaving(false);
    }
  }

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'overview', label: 'Pricing Matrix' },
    { key: 'vehicles', label: 'Vehicle & Booking Rules' },
    { key: 'day_rules', label: 'Day-Wise Surge' },
    { key: 'festivals', label: 'Festival Calendar' },
    { key: 'low_demand', label: 'Low-Demand Registry' },
    { key: 'tax_payment', label: 'Tax & Payment' },
    { key: 'simulator', label: 'Fare Simulator' },
    { key: 'audit', label: 'Change History' },
  ];

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Loading central fare configuration...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header & Draft -> Approve -> Publish Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-extrabold text-slate-900">
              Central Fare &amp; Demand Surge Management
            </h1>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 uppercase">
              {config.status} • v{config.version}
            </span>
          </div>
          <p className="text-xs text-slate-600 mt-0.5">
            Single source of truth for Standard (+15/+37/+40/+50%) and Low-Demand (+60/+80/+85/+95%) tiers, GST, and 30%/70% split.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Change reason (audit log)..."
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            disabled={saving}
            onClick={() => void saveConfig('save_draft')}
            className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
          >
            Save Draft
          </button>
          {canPublish && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveConfig('approve_publish')}
              className="rounded-xl bg-gradient-to-r from-blue-600 to-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:from-blue-700 hover:to-emerald-700 disabled:opacity-50"
            >
              Approve &amp; Publish (Local)
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800">
          {statusMsg}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              tab === t.key
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-blue-800">Standard Routes Matrix</h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                  config.standardApproved
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {config.standardApproved ? 'Approved' : 'Pending Owner Approval (0% Active)'}
              </span>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={Boolean(config.standardApproved)}
                disabled={!canPublish}
                onChange={(e) => setConfig({ ...config, standardApproved: e.target.checked })}
              />
              Owner-approved to activate standard-route surge tiers (requires super_admin Publish)
            </label>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {(
                [
                  ['normal', 'Normal Day (%)'],
                  ['weekend', 'Normal Weekend (%)'],
                  ['festival', 'Festival (%)'],
                  ['festivalWeekend', 'Festival + Weekend (%)'],
                ] as const
              ).map(([k, label]) => (
                <label key={k} className="block">
                  <span className="text-slate-600 font-semibold">{label}</span>
                  <input
                    type="number"
                    value={config.standardMatrix[k]}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        standardMatrix: { ...config.standardMatrix, [k]: Number(e.target.value) },
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-bold text-slate-900"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <h2 className="text-sm font-extrabold text-emerald-800">Low-Demand Routes Matrix (Both Directions)</h2>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {(
                [
                  ['normal', 'Normal Day (%)'],
                  ['weekend', 'Normal Weekend (%)'],
                  ['festival', 'Festival (%)'],
                  ['festivalWeekend', 'Festival + Weekend (%)'],
                ] as const
              ).map(([k, label]) => (
                <label key={k} className="block">
                  <span className="text-slate-600 font-semibold">{label}</span>
                  <input
                    type="number"
                    value={config.lowDemandMatrix[k]}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        lowDemandMatrix: { ...config.lowDemandMatrix, [k]: Number(e.target.value) },
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-bold text-slate-900"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'vehicles' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th className="p-2.5">Category</th>
                <th className="p-2.5">Models</th>
                <th className="p-2.5">Per-KM (₹)</th>
                <th className="p-2.5">Min Fare (₹)</th>
                <th className="p-2.5">RT Min KM/Day</th>
                <th className="p-2.5">Active</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {config.vehicleRates.map((v, idx) => (
                <tr key={v.categoryKey}>
                  <td className="p-2.5 font-bold text-slate-900">{v.label}</td>
                  <td className="p-2.5 text-slate-600">{v.modelExamples}</td>
                  <td className="p-2.5">
                    <input
                      type="number"
                      value={v.perKmRate}
                      onChange={(e) => {
                        const next = [...config.vehicleRates];
                        next[idx] = { ...v, perKmRate: Number(e.target.value), extraKmRate: Number(e.target.value) };
                        setConfig({ ...config, vehicleRates: next });
                      }}
                      className="w-20 rounded border border-slate-200 px-2 py-1 font-bold"
                    />
                  </td>
                  <td className="p-2.5">
                    <input
                      type="number"
                      value={v.minFare}
                      onChange={(e) => {
                        const next = [...config.vehicleRates];
                        next[idx] = { ...v, minFare: Number(e.target.value) };
                        setConfig({ ...config, vehicleRates: next });
                      }}
                      className="w-24 rounded border border-slate-200 px-2 py-1 font-bold"
                    />
                  </td>
                  <td className="p-2.5 font-semibold text-slate-700">{v.roundTripMinKmPerDay} km</td>
                  <td className="p-2.5">
                    <input
                      type="checkbox"
                      checked={v.active}
                      onChange={(e) => {
                        const next = [...config.vehicleRates];
                        next[idx] = { ...v, active: e.target.checked };
                        setConfig({ ...config, vehicleRates: next });
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'day_rules' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th className="p-2.5">Weekday</th>
                <th className="p-2.5">NCR Outbound Weekend</th>
                <th className="p-2.5">NCR Return Weekend</th>
                <th className="p-2.5">Std Normal / Weekend</th>
                <th className="p-2.5">Low-Demand Normal / Weekend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {config.dayRules.map((r, idx) => (
                <tr key={r.dayIndex}>
                  <td className="p-2.5 font-bold text-slate-900">{r.dayName}</td>
                  <td className="p-2.5">
                    <input
                      type="checkbox"
                      checked={r.ncrOutboundWeekendEligible}
                      onChange={(e) => {
                        const next = [...config.dayRules];
                        next[idx] = { ...r, ncrOutboundWeekendEligible: e.target.checked };
                        setConfig({ ...config, dayRules: next });
                      }}
                    />
                  </td>
                  <td className="p-2.5">
                    <input
                      type="checkbox"
                      checked={r.ncrReturnWeekendEligible}
                      onChange={(e) => {
                        const next = [...config.dayRules];
                        next[idx] = { ...r, ncrReturnWeekendEligible: e.target.checked };
                        setConfig({ ...config, dayRules: next });
                      }}
                    />
                  </td>
                  <td className="p-2.5 text-slate-700 font-semibold">
                    +{r.standardNormalPercent}% / +{r.standardWeekendPercent}%
                  </td>
                  <td className="p-2.5 text-emerald-700 font-semibold">
                    +{r.lowDemandNormalPercent}% / +{r.lowDemandWeekendPercent}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'festivals' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
          <div className="flex flex-wrap items-end gap-2 border-b border-slate-100 pb-3 text-xs">
            <label className="block">
              <span className="font-semibold text-slate-600">Festival Name</span>
              <input
                type="text"
                value={newFestName}
                onChange={(e) => setNewFestName(e.target.value)}
                placeholder="e.g. Diwali 2026"
                className="mt-1 block rounded-lg border border-slate-200 px-2.5 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-600">Start Date</span>
              <input
                type="date"
                value={newFestStart}
                onChange={(e) => setNewFestStart(e.target.value)}
                className="mt-1 block rounded-lg border border-slate-200 px-2.5 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-600">End Date</span>
              <input
                type="date"
                value={newFestEnd}
                onChange={(e) => setNewFestEnd(e.target.value)}
                className="mt-1 block rounded-lg border border-slate-200 px-2.5 py-1.5"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                if (!newFestName.trim() || !newFestStart || !newFestEnd) return;
                setConfig({
                  ...config,
                  festivals: [
                    ...config.festivals,
                    {
                      id: `fest-${Date.now()}`,
                      name: newFestName.trim(),
                      category: 'Custom',
                      startDate: newFestStart,
                      endDate: newFestEnd,
                      standardPercent: config.standardMatrix.festival,
                      standardWeekendPercent: config.standardMatrix.festivalWeekend,
                      lowDemandPercent: config.lowDemandMatrix.festival,
                      lowDemandWeekendPercent: config.lowDemandMatrix.festivalWeekend,
                      applicableCities: [],
                      priority: 60,
                      active: true,
                    },
                  ],
                });
                setNewFestName('');
              }}
              className="rounded-lg bg-blue-600 px-3 py-1.5 font-bold text-white hover:bg-blue-700"
            >
              + Add Festival
            </button>
          </div>
          <div className="space-y-2 text-xs">
            {config.festivals.map((f, idx) => (
              <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-2.5">
                <div>
                  <span className="font-bold text-slate-900">{f.name}</span>{' '}
                  <span className="text-slate-500">({f.startDate} → {f.endDate})</span>
                  <span className="ml-2 text-emerald-700 font-semibold">
                    Std +{f.standardPercent}% / +{f.standardWeekendPercent}% | LD +{f.lowDemandPercent}% / +{f.lowDemandWeekendPercent}%
                  </span>
                </div>
                <label className="flex items-center gap-1.5 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={f.active}
                    onChange={(e) => {
                      const next = [...config.festivals];
                      next[idx] = { ...f, active: e.target.checked };
                      setConfig({ ...config, festivals: next });
                    }}
                  />
                  Active
                </label>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'low_demand' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
          <div className="flex flex-wrap items-end gap-2 border-b border-slate-100 pb-3 text-xs">
            <label className="block">
              <span className="font-semibold text-slate-600">Destination Name</span>
              <input
                type="text"
                value={newDestName}
                onChange={(e) => setNewDestName(e.target.value)}
                placeholder="e.g. Spiti"
                className="mt-1 block rounded-lg border border-slate-200 px-2.5 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-600">State</span>
              <input
                type="text"
                value={newDestState}
                onChange={(e) => setNewDestState(e.target.value)}
                className="mt-1 block rounded-lg border border-slate-200 px-2.5 py-1.5"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                if (!newDestName.trim()) return;
                setConfig({
                  ...config,
                  lowDemandDestinations: [
                    ...config.lowDemandDestinations,
                    {
                      id: `ld-${Date.now()}`,
                      canonicalName: newDestName.trim(),
                      state: newDestState.trim() || 'Uttarakhand',
                      aliases: [newDestName.trim().toLowerCase()],
                      classification: 'LOW_DEMAND',
                      normalPercent: config.lowDemandMatrix.normal,
                      weekendPercent: config.lowDemandMatrix.weekend,
                      festivalPercent: config.lowDemandMatrix.festival,
                      festivalWeekendPercent: config.lowDemandMatrix.festivalWeekend,
                      outboundApplicable: true,
                      returnApplicable: true,
                      active: true,
                    },
                  ],
                });
                setNewDestName('');
              }}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
            >
              + Add Destination
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
            {config.lowDemandDestinations.map((d, idx) => (
              <div key={d.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-2.5">
                <div>
                  <p className="font-bold text-slate-900">{d.canonicalName} <span className="font-normal text-slate-500">({d.state})</span></p>
                  <p className="text-[11px] text-emerald-700 font-semibold">
                    +{d.normalPercent}% / +{d.weekendPercent}% / +{d.festivalPercent}% / +{d.festivalWeekendPercent}% (Outbound &amp; Return)
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={d.active}
                  onChange={(e) => {
                    const next = [...config.lowDemandDestinations];
                    next[idx] = { ...d, active: e.target.checked };
                    setConfig({ ...config, lowDemandDestinations: next });
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'tax_payment' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <label className="block">
            <span className="font-bold text-slate-700">GST Percentage (%)</span>
            <input
              type="number"
              value={config.taxAndPayment.gstPercent}
              onChange={(e) =>
                setConfig({
                  ...config,
                  taxAndPayment: { ...config.taxAndPayment, gstPercent: Number(e.target.value) },
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-bold"
            />
          </label>
          <label className="block">
            <span className="font-bold text-slate-700">Advance Percentage (%)</span>
            <input
              type="number"
              value={config.taxAndPayment.advancePercent}
              onChange={(e) => {
                const adv = Number(e.target.value);
                setConfig({
                  ...config,
                  taxAndPayment: { ...config.taxAndPayment, advancePercent: adv, balancePercent: 100 - adv },
                });
              }}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-bold"
            />
          </label>
          <label className="block">
            <span className="font-bold text-slate-700">Balance Percentage (%)</span>
            <input
              type="number"
              readOnly
              value={config.taxAndPayment.balancePercent}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-600"
            />
          </label>
        </div>
      )}

      {tab === 'simulator' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <label className="block">
              <span className="font-semibold text-slate-600">Base Fare (₹)</span>
              <input
                type="number"
                value={simBaseFare}
                onChange={(e) => setSimBaseFare(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-bold"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-600">Pickup City</span>
              <input
                type="text"
                value={simPickup}
                onChange={(e) => setSimPickup(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-bold"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-600">Drop City</span>
              <input
                type="text"
                value={simDrop}
                onChange={(e) => setSimDrop(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-bold"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-600">Pickup Date/Time</span>
              <input
                type="datetime-local"
                value={simDate}
                onChange={(e) => setSimDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-bold"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-600">Special Discount (₹)</span>
              <input
                type="number"
                value={simDiscount}
                onChange={(e) => setSimDiscount(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-bold"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={() => void runSimulation()}
            className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
          >
            Simulate Exact Fare
          </button>

          {simResult && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-xl border border-blue-200 bg-blue-50/50 p-4 text-xs">
              <div className="space-y-1">
                <p><strong>Demand Category:</strong> {simResult.surge.demandCategory} {simResult.surge.matchedDestination ? `(${simResult.surge.matchedDestination})` : ''}</p>
                <p><strong>Direction:</strong> {simResult.surge.journeyDirection} ({simResult.surge.weekdayName}, {simResult.surge.travelDateIST})</p>
                <p><strong>Applied Tier:</strong> {simResult.surge.tierLabel} (<strong>+{simResult.surge.adjustmentPercent}%</strong>)</p>
                <p><strong>Surge Adjustment:</strong> ₹{simResult.surge.surgeAmount.toLocaleString('en-IN')}</p>
              </div>
              <div className="space-y-1 font-semibold">
                <p>Regular Fare: ₹{simResult.breakdown.regularFare.toLocaleString('en-IN')}</p>
                <p>Special Discount: -₹{simResult.breakdown.specialDiscount.toLocaleString('en-IN')}</p>
                <p>Discounted Base Fare: ₹{simResult.breakdown.discountedBaseFare.toLocaleString('en-IN')}</p>
                <p>GST ({simResult.breakdown.gstPercent}%): ₹{simResult.breakdown.gstAmount.toLocaleString('en-IN')}</p>
                <p className="text-sm font-extrabold text-blue-900">Final Payable: ₹{simResult.breakdown.finalPayable.toLocaleString('en-IN')}</p>
                <p className="text-emerald-700">Advance ({simResult.breakdown.advancePercent}%): ₹{simResult.breakdown.advancePayable.toLocaleString('en-IN')} • Balance ({simResult.breakdown.balancePercent}%): ₹{simResult.breakdown.balancePayable.toLocaleString('en-IN')}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2 text-xs">
          {audit.length === 0 ? (
            <p className="text-slate-500">No configuration changes recorded in this session yet.</p>
          ) : (
            audit.map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-2.5">
                <div>
                  <span className="font-bold text-slate-900">{a.action}</span> • <span className="text-blue-700">{a.version}</span> ({a.reason})
                </div>
                <span className="text-slate-500">{a.actorEmail}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

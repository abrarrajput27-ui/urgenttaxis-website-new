'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  CentralFareConfig,
  DEFAULT_CENTRAL_FARE_CONFIG,
  DEFAULT_HILL_STATIONS,
  DEFAULT_SERVICE_CATEGORY_SETTINGS,
  ServiceCategoryKey,
  ServiceIncludedOptions,
} from '@/lib/pricing/demand-surge';
import { LOCAL_RENTAL_CONFIG } from '@/lib/pricing';
import { AIRPORT_ROUTES_DATA } from '@/lib/data/airport-routes-data';
import type { FareConfigAuditEntry } from '@/lib/pricing/config-store';
import type { SimResultData } from './fare-management/FareSimulatorPanel';
import type { DbOverrideCounts, DbSnapshotSummary } from './fare-management/ChangeHistoryPanel';

const FareSimulatorPanel = dynamic(() => import('./fare-management/FareSimulatorPanel'), {
  ssr: false,
  loading: () => (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs font-semibold text-slate-500">
      Loading Fare Simulator...
    </div>
  ),
});

const ChangeHistoryPanel = dynamic(() => import('./fare-management/ChangeHistoryPanel'), {
  ssr: false,
  loading: () => (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs font-semibold text-slate-500">
      Loading Change History &amp; Snapshots...
    </div>
  ),
});

type TabKey =
  | 'categories'
  | 'overview'
  | 'vehicles'
  | 'day_rules'
  | 'festivals'
  | 'low_demand'
  | 'extra_charges'
  | 'tax_payment'
  | 'simulator'
  | 'audit';

export interface CentralFareInitialData {
  activeConfig: CentralFareConfig;
  draftConfig: CentralFareConfig | null;
  hasDraft: boolean;
  auditHistory: FareConfigAuditEntry[];
}

interface CentralFareManagerProps {
  canPublish: boolean;
  initialData?: CentralFareInitialData;
  categories?: Array<{ id: string; name: string }>;
  snapshots?: DbSnapshotSummary[];
  dbCounts?: DbOverrideCounts;
}

const TRIP_TYPE_CARDS: Array<{
  key: ServiceCategoryKey;
  title: string;
  subtitle: string;
}> = [
  { key: 'one_way', title: '1. One-Way Outstation', subtitle: 'Fixed corridor / per-km + GST & tolls' },
  { key: 'round_trip', title: '2. Round-Trip Outstation', subtitle: '250 km/day min quota + ₹400/day DA' },
  { key: 'airport_transfer', title: '3. Airport Transfer', subtitle: 'Terminal drop + 60m wait included' },
  { key: 'railway_transfer', title: '4. Railway Transfer', subtitle: 'Station zone pickup/drop (40 km incl.)' },
  { key: 'local_rental', title: '5. Local Rental', subtitle: '4h/40km to 12h/120km hourly slabs' },
];

export default function CentralFareManager({
  canPublish,
  initialData,
  categories = [],
  snapshots = [],
  dbCounts = { categoriesCount: 0, oneWayCount: 0, roundTripCount: 0, localAirportCount: 0, dynamicRulesCount: 0 },
}: CentralFareManagerProps) {
  const [selectedTripType, setSelectedTripType] = useState<ServiceCategoryKey>('one_way');
  const [tab, setTab] = useState<TabKey>('categories');
  const [previewTierMode, setPreviewTierMode] = useState<'standard' | 'low_demand'>('standard');
  const [config, setConfig] = useState<CentralFareConfig>(
    initialData?.draftConfig ?? initialData?.activeConfig ?? DEFAULT_CENTRAL_FARE_CONFIG
  );
  const [publishedVersion, setPublishedVersion] = useState<string>(
    initialData?.activeConfig?.version ?? DEFAULT_CENTRAL_FARE_CONFIG.version
  );
  const [hasDraft, setHasDraft] = useState(Boolean(initialData?.hasDraft));
  const [audit, setAudit] = useState<FareConfigAuditEntry[]>(initialData?.auditHistory ?? []);
  const [loading, setLoading] = useState(!initialData);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  // Simulator state
  const [simServiceType, setSimServiceType] = useState<ServiceCategoryKey>('one_way');
  const [simCategoryId, setSimCategoryId] = useState('sedan');
  const [simDistanceKm, setSimDistanceKm] = useState(0);
  const [simDays, setSimDays] = useState(1);
  const [simBaseFare] = useState(5000);
  const [simPickup, setSimPickup] = useState('Delhi NCR');
  const [simDrop, setSimDrop] = useState('Jaipur');
  const [simDate, setSimDate] = useState('2026-12-16T10:00');
  const [simDiscount, setSimDiscount] = useState(0);
  const [simResult, setSimResult] = useState<SimResultData | null>(null);

  // Add Festival state
  const [newFestName, setNewFestName] = useState('');
  const [newFestStart, setNewFestStart] = useState('');
  const [newFestEnd, setNewFestEnd] = useState('');

  // Add Low-Demand state
  const [newDestName, setNewDestName] = useState('');
  const [newDestState, setNewDestState] = useState('Uttarakhand');

  useEffect(() => {
    if (initialData) return;
    fetch('/api/admin/fare-config')
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok) {
          setConfig(d.draftConfig ?? d.activeConfig ?? DEFAULT_CENTRAL_FARE_CONFIG);
          setPublishedVersion(d.activeConfig?.version ?? DEFAULT_CENTRAL_FARE_CONFIG.version);
          setHasDraft(Boolean(d.draftConfig));
          setAudit(d.auditHistory ?? []);
        }
      })
      .finally(() => setLoading(false));
  }, [initialData]);

  const handleSelectTripType = (tripKey: ServiceCategoryKey) => {
    setSelectedTripType(tripKey);
    setSimServiceType(tripKey);
    setTab('categories');
  };

  async function runSimulation() {
    const res = await fetch('/api/admin/fare-config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'simulate',
        config,
        simulation: {
          serviceType: simServiceType,
          categoryId: simCategoryId,
          baseFare: simBaseFare,
          pickupLocation: simPickup,
          dropLocation: simDrop,
          pickupDateTime: simDate,
          actualDistanceKm: simDistanceKm > 0 ? simDistanceKm : undefined,
          numberOfDays: simDays,
          discountAmount: simDiscount,
        },
      }),
    });
    const d = await res.json();
    if (d?.ok) {
      setSimResult({
        surge: d.surge,
        breakdown: d.breakdown,
        authoritative: d.authoritative,
      });
    }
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
        if (action === 'approve_publish' && d.activeConfig?.version) {
          setPublishedVersion(d.activeConfig.version);
          setHasDraft(false);
        } else if (action === 'save_draft') {
          setHasDraft(true);
        }
        setAudit(d.auditHistory ?? audit);
        setReason('');
        setStatusMsg(
          action === 'approve_publish'
            ? d.dbPersistent
              ? 'Approved & published live to Supabase and website fare engine.'
              : `Approved locally (DB warning: ${d.persistenceBlocker || 'check Supabase'}).`
            : d.dbPersistent
              ? 'Draft saved to Supabase (ready for preview/publish).'
              : 'Draft saved in memory.',
        );
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleRollback(targetVersion: string) {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/fare-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'rollback',
          targetVersion,
          reason: reason || `Rollback to ${targetVersion}`,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.ok) {
        setStatusMsg(`Error: ${d.error || 'Rollback failed'}`);
      } else {
        setConfig(d.activeConfig ?? config);
        if (d.activeConfig?.version) {
          setPublishedVersion(d.activeConfig.version);
        }
        setHasDraft(false);
        setAudit(d.auditHistory ?? audit);
        setReason('');
        setStatusMsg(`Rolled back cleanly to ${targetVersion} (active: ${d.activeConfig?.version}).`);
      }
    } finally {
      setSaving(false);
    }
  }

  const categoriesTabLabel =
    selectedTripType === 'airport_transfer'
      ? 'Corridor Pricing'
      : selectedTripType === 'railway_transfer'
        ? 'Station / Zone Pricing'
        : selectedTripType === 'local_rental'
          ? 'Package Pricing'
          : 'Service Rules & Pricing';

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'categories', label: categoriesTabLabel },
    ...(selectedTripType === 'local_rental'
      ? [
          { key: 'vehicles' as TabKey, label: 'Vehicle Rules' },
          { key: 'extra_charges' as TabKey, label: 'Extra KM / Extra Hour' },
          { key: 'tax_payment' as TabKey, label: 'Tax & Payment' },
        ]
      : selectedTripType === 'airport_transfer' || selectedTripType === 'railway_transfer'
        ? [
            { key: 'vehicles' as TabKey, label: 'Vehicle Rules' },
            { key: 'extra_charges' as TabKey, label: 'Waiting & Additional Charges' },
            { key: 'tax_payment' as TabKey, label: 'Tax & Payment' },
          ]
        : [
            { key: 'overview' as TabKey, label: 'Pricing Matrix' },
            { key: 'vehicles' as TabKey, label: 'Vehicle Rules' },
            { key: 'day_rules' as TabKey, label: 'Day-Wise Surge' },
            { key: 'festivals' as TabKey, label: 'Festival Calendar' },
            { key: 'low_demand' as TabKey, label: 'Low-Demand Registry' },
            { key: 'tax_payment' as TabKey, label: 'Tax & Payment' },
          ]),
    { key: 'simulator', label: 'Fare Simulator' },
    { key: 'audit', label: 'Change History' },
  ];

  const getCategorySetting = (catKey: ServiceCategoryKey) =>
    config.serviceCategorySettings?.[catKey] ?? DEFAULT_SERVICE_CATEGORY_SETTINGS[catKey];

  const toggleCategoryActive = (catKey: ServiceCategoryKey) => {
    const current = config.serviceCategorySettings ?? DEFAULT_SERVICE_CATEGORY_SETTINGS;
    const prev = current[catKey] ?? DEFAULT_SERVICE_CATEGORY_SETTINGS[catKey];
    setConfig({
      ...config,
      serviceCategorySettings: {
        ...current,
        [catKey]: { ...prev, active: !prev.active },
      },
    });
  };

  const toggleIncludedOption = (catKey: ServiceCategoryKey, optKey: keyof ServiceIncludedOptions) => {
    const current = config.serviceCategorySettings ?? DEFAULT_SERVICE_CATEGORY_SETTINGS;
    const prev = current[catKey] ?? DEFAULT_SERVICE_CATEGORY_SETTINGS[catKey];
    setConfig({
      ...config,
      serviceCategorySettings: {
        ...current,
        [catKey]: {
          ...prev,
          includedOptions: {
            ...prev.includedOptions,
            [optKey]: !prev.includedOptions[optKey],
          },
        },
      },
    });
  };

  const INCLUDED_OPTION_LABELS: Array<{ key: keyof ServiceIncludedOptions; label: string }> = [
    { key: 'fuel', label: 'Fuel' },
    { key: 'driverAllowance', label: 'Driver Allowance' },
    { key: 'tolls', label: 'Toll Tax' },
    { key: 'stateTax', label: 'State Tax' },
    { key: 'nightCharge', label: 'Night Charge' },
    { key: 'gst', label: 'GST (5%)' },
  ];

  const renderCategoryOptionBar = (catKey: ServiceCategoryKey) => {
    const setting = getCategorySetting(catKey);
    return (
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <span className="text-[10px] font-bold uppercase text-slate-400 mr-1">Included Options:</span>
        {INCLUDED_OPTION_LABELS.map((opt) => {
          const on = Boolean(setting.includedOptions[opt.key]);
          return (
            <button
              key={`${catKey}-${opt.key}`}
              type="button"
              onClick={() => toggleIncludedOption(catKey, opt.key)}
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold border transition-colors ${
                on
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                  : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
              }`}
              title={`Click to set ${opt.label} as ${on ? 'Excluded/Inactive' : 'Included/Active'}`}
            >
              {on ? '✓ ' : '✕ '}
              {opt.label}
            </button>
          );
        })}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Loading central fare configuration...
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Header & Draft -> Approve -> Publish Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-extrabold text-slate-900">
              Central Fare &amp; Demand Surge Management
            </h1>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 uppercase">
              Live v{publishedVersion}
            </span>
            {hasDraft && (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 uppercase">
                Unpublished Draft
              </span>
            )}
          </div>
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
              Approve &amp; Publish Live
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800">
          {statusMsg}
        </div>
      )}

      {/* 5 Selectable Trip-Type Cards (Only 1 Trip Type Panel Displays at a Time) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {TRIP_TYPE_CARDS.map((card) => {
          const isSelected = selectedTripType === card.key;
          const isActive = getCategorySetting(card.key).active;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => handleSelectTripType(card.key)}
              aria-pressed={isSelected}
              className={`text-left rounded-xl border p-3 transition-all cursor-pointer ${
                isSelected
                  ? 'border-blue-600 bg-blue-50/90 ring-2 ring-blue-600/20 shadow-sm'
                  : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className={`text-xs font-extrabold ${isSelected ? 'text-blue-900' : 'text-slate-900'}`}>
                  {card.title}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                    isActive
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-100 text-rose-700 border border-rose-200'
                  }`}
                >
                  {isActive ? 'Active' : 'Inactive'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 leading-snug">{card.subtitle}</p>
            </button>
          );
        })}
      </div>

      {/* Category-Scoped Navigation Tabs */}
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

      {/* Tab Content — Strictly Scoped to Selected Trip Type */}
      {tab === 'categories' && (
        <div className="space-y-3">
          {selectedTripType !== 'local_rental' && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 space-y-1.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold text-blue-950">
                  Active Dynamic Surge Conditions (Applied Live Across All States &amp; Routes)
                </span>
                <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${config.standardApproved ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-amber-100 text-amber-800 border border-amber-200'}`}>
                  {config.standardApproved ? 'All-India Surge Active' : 'Low-Demand Only (Standard Pending)'}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px] text-slate-700">
                <div className="bg-white/90 rounded-lg p-2 border border-blue-100">
                  <span className="font-bold text-slate-900 block">1. Route Matrix (Non-Stacking)</span>
                  Standard: +{config.standardMatrix.normal}% / +{config.standardMatrix.weekend}% / +{config.standardMatrix.festival}% / +{config.standardMatrix.festivalWeekend}%
                  <br />
                  Low-Demand / Hill-to-Hill: +{config.lowDemandMatrix.normal}% / +{config.lowDemandMatrix.weekend}% / +{config.lowDemandMatrix.festival}% / +{config.lowDemandMatrix.festivalWeekend}%
                </div>
                <div className="bg-white/90 rounded-lg p-2 border border-blue-100">
                  <span className="font-bold text-slate-900 block">2. Weekend &amp; Direction Rules</span>
                  NCR Outbound: Thu, Fri, Sat • NCR Return: Sun, Mon • Other States Point-to-Point: Sat, Sun.
                </div>
                <div className="bg-white/90 rounded-lg p-2 border border-blue-100">
                  <span className="font-bold text-slate-900 block">3. Active Festival Calendar</span>
                  {config.festivals.filter((f) => f.active).map((f) => f.name).join(', ') || 'No active festivals'}
                </div>
              </div>
            </div>
          )}

          {(selectedTripType === 'one_way' || selectedTripType === 'round_trip') && (() => {
            const previewMatrix = previewTierMode === 'low_demand' ? config.lowDemandMatrix : config.standardMatrix;
            return (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                  <span className="font-bold text-slate-700">
                    Pricing Table Route Category Preview:
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewTierMode('standard')}
                      className={`rounded-lg px-3 py-1 font-bold transition ${
                        previewTierMode === 'standard'
                          ? 'bg-blue-700 text-white'
                          : 'bg-white text-slate-700 border border-slate-200'
                      }`}
                    >
                      Standard Routes (+{config.standardMatrix.normal}% / +{config.standardMatrix.weekend}% / +{config.standardMatrix.festival}% / +{config.standardMatrix.festivalWeekend}%)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTierMode('low_demand')}
                      className={`rounded-lg px-3 py-1 font-bold transition ${
                        previewTierMode === 'low_demand'
                          ? 'bg-amber-600 text-white'
                          : 'bg-white text-slate-700 border border-slate-200'
                      }`}
                    >
                      Low-Demand Routes (+{config.lowDemandMatrix.normal}% / +{config.lowDemandMatrix.weekend}% / +{config.lowDemandMatrix.festival}% / +{config.lowDemandMatrix.festivalWeekend}%)
                    </button>
                  </div>
                </div>

                {/* 1. One-Way Outstation (Only when selectedTripType === 'one_way') */}
                {selectedTripType === 'one_way' && (
                <section className="rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-extrabold text-blue-800">
                        One-Way Outstation ({previewTierMode === 'low_demand' ? 'Low-Demand Matrix' : 'Standard Matrix'})
                      </h2>
                      <p className="text-[11px] text-slate-600">
                        Basis: Per-km rate (or verified master corridor fare) • {config.taxAndPayment.gstPercent}% GST • {config.taxAndPayment.advancePercent}%/{config.taxAndPayment.balancePercent}% split.
                      </p>
                      {renderCategoryOptionBar('one_way')}
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleCategoryActive('one_way')}
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        getCategorySetting('one_way').active
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-rose-50 border-rose-200 text-rose-700'
                      }`}
                    >
                      {getCategorySetting('one_way').active ? 'Active • 250 km Preview' : 'Inactive • Click to Enable'}
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-600 uppercase">
                        <tr>
                          <th className="p-2">Vehicle</th>
                          <th className="p-2">Per-KM (₹)</th>
                          <th className="p-2">Min Fare</th>
                          <th className="p-2">Normal (+{previewMatrix.normal}%)</th>
                          <th className="p-2">Weekend (+{previewMatrix.weekend}%)</th>
                          <th className="p-2">Festival (+{previewMatrix.festival}%)</th>
                          <th className="p-2">Fest+Wknd (+{previewMatrix.festivalWeekend}%)</th>
                          <th className="p-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {config.vehicleRates.map((v, idx) => {
                          const base250 = Math.max(v.minFare, 250 * v.perKmRate);
                          const gstMul = 1 + config.taxAndPayment.gstPercent / 100;
                          const calc = (pct: number) => Math.round(base250 * (1 + pct / 100) * gstMul);
                          return (
                            <tr key={`ow-${v.categoryKey}`}>
                              <td className="p-2 font-bold text-slate-900">{v.label}</td>
                              <td className="p-2">
                                <input
                                  type="number"
                                  value={v.perKmRate}
                                  onChange={(e) => {
                                    const next = [...config.vehicleRates];
                                    next[idx] = { ...v, perKmRate: Number(e.target.value), extraKmRate: Number(e.target.value) };
                                    setConfig({ ...config, vehicleRates: next });
                                  }}
                                  className="w-16 rounded border border-slate-200 px-2 py-1 font-bold"
                                />
                              </td>
                              <td className="p-2">₹{v.minFare.toLocaleString('en-IN')}</td>
                              <td className="p-2 font-semibold">₹{calc(previewMatrix.normal).toLocaleString('en-IN')}</td>
                              <td className="p-2 font-semibold">₹{calc(previewMatrix.weekend).toLocaleString('en-IN')}</td>
                              <td className="p-2 font-semibold">₹{calc(previewMatrix.festival).toLocaleString('en-IN')}</td>
                              <td className="p-2 font-bold text-blue-800">₹{calc(previewMatrix.festivalWeekend).toLocaleString('en-IN')}</td>
                              <td className="p-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = [...config.vehicleRates];
                                    next[idx] = { ...v, active: !v.active };
                                    setConfig({ ...config, vehicleRates: next });
                                  }}
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${v.active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}
                                >
                                  {v.active ? 'Active' : 'Inactive'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
                )}

                {/* 2. Round-Trip Outstation (Only when selectedTripType === 'round_trip') */}
                {selectedTripType === 'round_trip' && (
                <section className="rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-extrabold text-blue-800">
                        Round-Trip Outstation ({previewTierMode === 'low_demand' ? 'Low-Demand Matrix' : 'Standard Matrix'})
                      </h2>
                      <p className="text-[11px] text-slate-600">
                        Basis: MAX(actual km, 250 km/day) × per-km rate + ₹400/day DA • {config.taxAndPayment.gstPercent}% GST.
                      </p>
                      {renderCategoryOptionBar('round_trip')}
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleCategoryActive('round_trip')}
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        getCategorySetting('round_trip').active
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-rose-50 border-rose-200 text-rose-700'
                      }`}
                    >
                      {getCategorySetting('round_trip').active ? 'Active • 1-Day / 250 km Min Preview' : 'Inactive • Click to Enable'}
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-600 uppercase">
                        <tr>
                          <th className="p-2">Vehicle</th>
                          <th className="p-2">Rate/KM</th>
                          <th className="p-2">Min KM/Day</th>
                          <th className="p-2">Normal (+{previewMatrix.normal}%)</th>
                          <th className="p-2">Weekend (+{previewMatrix.weekend}%)</th>
                          <th className="p-2">Festival (+{previewMatrix.festival}%)</th>
                          <th className="p-2">Fest+Wknd (+{previewMatrix.festivalWeekend}%)</th>
                          <th className="p-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {config.vehicleRates.map((v, idx) => {
                          const distBase = v.roundTripMinKmPerDay * v.perKmRate;
                          const gstMul = 1 + config.taxAndPayment.gstPercent / 100;
                          const calcRt = (pct: number) => Math.round((distBase * (1 + pct / 100) + 400) * gstMul);
                          return (
                            <tr key={`rt-${v.categoryKey}`}>
                              <td className="p-2 font-bold text-slate-900">{v.label}</td>
                              <td className="p-2 font-semibold">₹{v.perKmRate}/km</td>
                              <td className="p-2">{v.roundTripMinKmPerDay} km</td>
                              <td className="p-2 font-semibold">₹{calcRt(previewMatrix.normal).toLocaleString('en-IN')}</td>
                              <td className="p-2 font-semibold">₹{calcRt(previewMatrix.weekend).toLocaleString('en-IN')}</td>
                              <td className="p-2 font-semibold">₹{calcRt(previewMatrix.festival).toLocaleString('en-IN')}</td>
                              <td className="p-2 font-bold text-blue-800">₹{calcRt(previewMatrix.festivalWeekend).toLocaleString('en-IN')}</td>
                              <td className="p-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = [...config.vehicleRates];
                                    next[idx] = { ...v, active: !v.active };
                                    setConfig({ ...config, vehicleRates: next });
                                  }}
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${v.active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}
                                >
                                  {v.active ? 'Active' : 'Inactive'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
                )}
              </>
            );
          })()}

          {/* 3. Airport Transfers (Only when selectedTripType === 'airport_transfer') */}
          {selectedTripType === 'airport_transfer' && (
            <section className="rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-blue-800">Airport Transfers</h2>
                <button
                  type="button"
                  onClick={() => toggleCategoryActive('airport_transfer')}
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    getCategorySetting('airport_transfer').active
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {getCategorySetting('airport_transfer').active ? 'Active • Fixed Corridor Basis' : 'Inactive'}
                </button>
              </div>
              <p className="text-[11px] text-slate-600">
                Includes terminal drop &amp; 60 mins complimentary waiting.
              </p>
              {renderCategoryOptionBar('airport_transfer')}
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase">
                    <tr>
                      <th className="p-2">Corridor</th>
                      <th className="p-2">KM</th>
                      <th className="p-2">Sedan</th>
                      <th className="p-2">Ertiga</th>
                      <th className="p-2">Crysta</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {Object.values(AIRPORT_ROUTES_DATA).slice(0, 5).map((ar) => (
                      <tr key={ar.slug}>
                        <td className="p-2 font-semibold text-slate-800">{ar.origin} → {ar.destination}</td>
                        <td className="p-2">{ar.distanceKm} km</td>
                        <td className="p-2 font-bold">₹{ar.sedanFare.toLocaleString('en-IN')}</td>
                        <td className="p-2 font-bold">₹{ar.ertigaFare.toLocaleString('en-IN')}</td>
                        <td className="p-2 font-bold">₹{ar.crystaFare.toLocaleString('en-IN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 4. Railway Transfers (Only when selectedTripType === 'railway_transfer') */}
          {selectedTripType === 'railway_transfer' && (
            <section className="rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-blue-800">Railway Transfers</h2>
                <button
                  type="button"
                  onClick={() => toggleCategoryActive('railway_transfer')}
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    getCategorySetting('railway_transfer').active
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {getCategorySetting('railway_transfer').active ? 'Active • Station Zone Basis' : 'Inactive'}
                </button>
              </div>
              <p className="text-[11px] text-slate-600">
                Station pickup/drop basis (New Delhi, Old Delhi, Anand Vihar, Ghaziabad Jn, Hazrat Nizamuddin) • 40 km included.
              </p>
              {renderCategoryOptionBar('railway_transfer')}
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase">
                    <tr>
                      <th className="p-2">Vehicle</th>
                      <th className="p-2">Base (40 km)</th>
                      <th className="p-2">Extra KM</th>
                      <th className="p-2">Taxes &amp; Split</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="p-2 font-bold text-slate-900">Sedan</td>
                      <td className="p-2 font-bold">₹1,300</td>
                      <td className="p-2">₹11/km</td>
                      <td className="p-2 text-slate-600">{config.taxAndPayment.gstPercent}% GST • {config.taxAndPayment.advancePercent}%/{config.taxAndPayment.balancePercent}%</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-bold text-slate-900">Ertiga / SUV</td>
                      <td className="p-2 font-bold">₹1,800</td>
                      <td className="p-2">₹15/km</td>
                      <td className="p-2 text-slate-600">{config.taxAndPayment.gstPercent}% GST • {config.taxAndPayment.advancePercent}%/{config.taxAndPayment.balancePercent}%</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-bold text-slate-900">Innova Crysta</td>
                      <td className="p-2 font-bold">₹2,500</td>
                      <td className="p-2">₹20/km</td>
                      <td className="p-2 text-slate-600">{config.taxAndPayment.gstPercent}% GST • {config.taxAndPayment.advancePercent}%/{config.taxAndPayment.balancePercent}%</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 5. Hourly / Local Rentals (Only when selectedTripType === 'local_rental') */}
          {selectedTripType === 'local_rental' && (
          <section className="rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-blue-800">Hourly / Local Rentals</h2>
                <p className="text-[11px] text-slate-600">
                  Fixed city package slabs (4h/40km to 12h/120km) — outstation per-km surge is NOT applied blindly to fixed hourly slabs.
                </p>
                {renderCategoryOptionBar('local_rental')}
              </div>
              <button
                type="button"
                onClick={() => toggleCategoryActive('local_rental')}
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                  getCategorySetting('local_rental').active
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                {getCategorySetting('local_rental').active ? 'Active • 5 Package Slabs' : 'Inactive'}
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 uppercase">
                  <tr>
                    <th className="p-2">Vehicle</th>
                    <th className="p-2">4h / 40km</th>
                    <th className="p-2">6h / 60km</th>
                    <th className="p-2">8h / 80km</th>
                    <th className="p-2">10h / 100km</th>
                    <th className="p-2">12h / 120km</th>
                    <th className="p-2">Extra KM / Hr</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(['hatchback', 'sedan', 'suv_mpv', 'innova', 'tempo12'] as const).map((catKey) => {
                    const pkgs = LOCAL_RENTAL_CONFIG[catKey];
                    const labelMap: Record<string, string> = {
                      hatchback: 'Hatchback',
                      sedan: 'Sedan',
                      suv_mpv: 'Ertiga / SUV-MUV',
                      innova: 'Innova Crysta / Exec',
                      tempo12: '12-Seater Tempo',
                    };
                    return (
                      <tr key={catKey}>
                        <td className="p-2 font-bold text-slate-900">{labelMap[catKey]}</td>
                        <td className="p-2 font-semibold">₹{pkgs['4h40km'].basePrice.toLocaleString('en-IN')}</td>
                        <td className="p-2 font-semibold">₹{pkgs['6h60km'].basePrice.toLocaleString('en-IN')}</td>
                        <td className="p-2 font-semibold">₹{pkgs['8h80km'].basePrice.toLocaleString('en-IN')}</td>
                        <td className="p-2 font-semibold">₹{pkgs['10h100km'].basePrice.toLocaleString('en-IN')}</td>
                        <td className="p-2 font-semibold">₹{pkgs['12h120km'].basePrice.toLocaleString('en-IN')}</td>
                        <td className="p-2 text-slate-600">₹{pkgs['8h80km'].extraKmRate}/km • ₹{pkgs['8h80km'].extraHourRate}/hr</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
          )}
        </div>
      )}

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
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setConfig({
                        ...config,
                        standardMatrix: { ...config.standardMatrix, [k]: val },
                        dayRules:
                          k === 'normal' || k === 'weekend'
                            ? config.dayRules.map((dr) => ({
                                ...dr,
                                ...(k === 'normal' ? { standardNormalPercent: val } : { standardWeekendPercent: val }),
                              }))
                            : config.dayRules,
                      });
                    }}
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
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setConfig({
                        ...config,
                        lowDemandMatrix: { ...config.lowDemandMatrix, [k]: val },
                        dayRules:
                          k === 'normal' || k === 'weekend'
                            ? config.dayRules.map((dr) => ({
                                ...dr,
                                ...(k === 'normal' ? { lowDemandNormalPercent: val } : { lowDemandWeekendPercent: val }),
                              }))
                            : config.dayRules,
                      });
                    }}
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
                  <td className="p-2.5">
                    <input
                      type="number"
                      value={v.roundTripMinKmPerDay}
                      onChange={(e) => {
                        const next = [...config.vehicleRates];
                        next[idx] = { ...v, roundTripMinKmPerDay: Number(e.target.value) };
                        setConfig({ ...config, vehicleRates: next });
                      }}
                      className="w-20 rounded border border-slate-200 px-2 py-1 font-bold text-slate-700"
                    />
                  </td>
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
                    +{config.standardMatrix.normal}% / +{config.standardMatrix.weekend}%
                  </td>
                  <td className="p-2.5 text-emerald-700 font-semibold">
                    +{config.lowDemandMatrix.normal}% / +{config.lowDemandMatrix.weekend}%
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
                    Std +{config.standardMatrix.festival}% / +{config.standardMatrix.festivalWeekend}% | LD +{config.lowDemandMatrix.festival}% / +{config.lowDemandMatrix.festivalWeekend}%
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1 text-slate-600">
                    Priority
                    <input
                      type="number"
                      value={f.priority}
                      onChange={(e) => {
                        const next = [...config.festivals];
                        next[idx] = { ...f, priority: Number(e.target.value) };
                        setConfig({ ...config, festivals: next });
                      }}
                      className="w-14 rounded border border-slate-200 px-1.5 py-0.5 text-xs font-bold"
                    />
                  </label>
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
                  <button
                    type="button"
                    onClick={() => {
                      setConfig({
                        ...config,
                        festivals: config.festivals.filter((item) => item.id !== f.id),
                      });
                    }}
                    className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'low_demand' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-extrabold text-amber-950">Hill Station → Hill Station Policy</p>
                <p className="text-[11px] text-amber-800">
                  When enabled, any route where both Origin and Destination are registered Hill Stations automatically uses the <strong>LOW_DEMAND</strong> matrix for both Outbound and Return directions.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 font-bold text-amber-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.hillToHillEnabled !== false}
                  onChange={(e) => setConfig({ ...config, hillToHillEnabled: e.target.checked })}
                  className="rounded border-amber-400"
                />
                <span>{config.hillToHillEnabled !== false ? 'Enabled' : 'Disabled'}</span>
              </label>
            </div>
            <details className="pt-1">
              <summary className="cursor-pointer font-bold text-amber-900">
                Canonical Hill-Station Registry ({(config.hillStationRegistry && config.hillStationRegistry.length > 0 ? config.hillStationRegistry : DEFAULT_HILL_STATIONS).filter((h) => h.active).length} active)
              </summary>
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                {(config.hillStationRegistry && config.hillStationRegistry.length > 0 ? config.hillStationRegistry : DEFAULT_HILL_STATIONS).map((hs, idx) => (
                  <label key={hs.id} className="flex items-start justify-between gap-2 rounded-lg border border-amber-200/80 bg-white p-2 text-[11px]">
                    <div>
                      <span className="font-bold text-slate-900">{hs.canonicalName}</span>{' '}
                      <span className="text-slate-500">({hs.state})</span>
                      <div className="text-[10px] text-slate-500 truncate max-w-[180px]">{hs.aliases.join(', ')}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={hs.active}
                      onChange={(e) => {
                        const baseList = config.hillStationRegistry && config.hillStationRegistry.length > 0 ? [...config.hillStationRegistry] : [...DEFAULT_HILL_STATIONS];
                        baseList[idx] = { ...baseList[idx], active: e.target.checked };
                        setConfig({ ...config, hillStationRegistry: baseList });
                      }}
                    />
                  </label>
                ))}
              </div>
            </details>
          </div>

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
                    +{config.lowDemandMatrix.normal}% / +{config.lowDemandMatrix.weekend}% / +{config.lowDemandMatrix.festival}% / +{config.lowDemandMatrix.festivalWeekend}% ({d.outboundApplicable ? 'Outbound' : ''}{d.outboundApplicable && d.returnApplicable ? ' & ' : ''}{d.returnApplicable ? 'Return' : ''})
                  </p>
                  <p className="text-[10px] text-slate-500">Aliases: {d.aliases.join(', ') || 'None'}</p>
                </div>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1 text-[11px] text-slate-700">
                    <input
                      type="checkbox"
                      checked={d.outboundApplicable}
                      onChange={(e) => {
                        const next = [...config.lowDemandDestinations];
                        next[idx] = { ...d, outboundApplicable: e.target.checked };
                        setConfig({ ...config, lowDemandDestinations: next });
                      }}
                    />
                    Outbound
                  </label>
                  <label className="flex items-center gap-1 text-[11px] text-slate-700">
                    <input
                      type="checkbox"
                      checked={d.returnApplicable}
                      onChange={(e) => {
                        const next = [...config.lowDemandDestinations];
                        next[idx] = { ...d, returnApplicable: e.target.checked };
                        setConfig({ ...config, lowDemandDestinations: next });
                      }}
                    />
                    Return
                  </label>
                  <label className="flex items-center gap-1 text-[11px] text-slate-700">
                    <input
                      type="checkbox"
                      checked={d.active}
                      onChange={(e) => {
                        const next = [...config.lowDemandDestinations];
                        next[idx] = { ...d, active: e.target.checked };
                        setConfig({ ...config, lowDemandDestinations: next });
                      }}
                    />
                    Active
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setConfig({
                        ...config,
                        lowDemandDestinations: config.lowDemandDestinations.filter((item) => item.id !== d.id),
                      });
                    }}
                    className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                  >
                    Delete
                  </button>
                </div>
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

      {tab === 'extra_charges' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          {selectedTripType === 'local_rental' ? (
            <>
              <div>
                <h2 className="text-sm font-extrabold text-blue-800">Local Rental — Extra KM &amp; Extra Hour Rates</h2>
                <p className="text-xs text-slate-500">
                  Authoritative overage rates applied when a local rental trip exceeds the selected package hours or kilometres.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase">
                    <tr>
                      <th className="p-2">Vehicle Category</th>
                      <th className="p-2">Extra KM Rate</th>
                      <th className="p-2">Extra Hour Rate</th>
                      <th className="p-2">Taxes &amp; Split</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(['hatchback', 'sedan', 'suv_mpv', 'innova', 'tempo12'] as const).map((catKey) => {
                      const samplePkg = LOCAL_RENTAL_CONFIG[catKey]['8h80km'];
                      const labelMap: Record<string, string> = {
                        hatchback: 'Hatchback',
                        sedan: 'Sedan',
                        suv_mpv: 'Ertiga / SUV-MUV',
                        innova: 'Innova Crysta / Exec',
                        tempo12: '12-Seater Tempo',
                      };
                      return (
                        <tr key={catKey}>
                          <td className="p-2 font-bold text-slate-900">{labelMap[catKey]}</td>
                          <td className="p-2 font-semibold text-blue-700">₹{samplePkg.extraKmRate}/km</td>
                          <td className="p-2 font-semibold text-emerald-700">₹{samplePkg.extraHourRate}/hr</td>
                          <td className="p-2 text-slate-600">
                            {config.taxAndPayment.gstPercent}% GST • {config.taxAndPayment.advancePercent}%/{config.taxAndPayment.balancePercent}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">Local Rental Surge (Draft Control)</div>
                    <div className="text-[11px] text-slate-500">
                      Isolated from outstation Standard/Low-Demand matrices. Disabled by default. Save Draft only (does not publish).
                    </div>
                  </div>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <input
                      type="checkbox"
                      checked={Boolean(config.localRentalSurge?.enabled)}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          localRentalSurge: {
                            enabled: e.target.checked,
                            normal: config.localRentalSurge?.normal ?? 0,
                            weekend: config.localRentalSurge?.weekend ?? 0,
                            festival: config.localRentalSurge?.festival ?? 0,
                            festivalWeekend: config.localRentalSurge?.festivalWeekend ?? 0,
                          },
                        })
                      }
                    />
                    Enable Local Surge
                  </label>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {(['normal', 'weekend', 'festival', 'festivalWeekend'] as const).map((k) => (
                    <label key={k} className="block">
                      <span className="text-[11px] font-bold text-slate-600 capitalize">{k} (%)</span>
                      <input
                        type="number"
                        value={config.localRentalSurge?.[k] ?? 0}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            localRentalSurge: {
                              enabled: Boolean(config.localRentalSurge?.enabled),
                              normal: config.localRentalSurge?.normal ?? 0,
                              weekend: config.localRentalSurge?.weekend ?? 0,
                              festival: config.localRentalSurge?.festival ?? 0,
                              festivalWeekend: config.localRentalSurge?.festivalWeekend ?? 0,
                              [k]: Number(e.target.value || 0),
                            },
                          })
                        }
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-bold"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <h2 className="text-sm font-extrabold text-blue-800">
                  {selectedTripType === 'airport_transfer' ? 'Airport Transfer' : 'Railway Transfer'} — Waiting &amp; Additional Charges
                </h2>
                <p className="text-xs text-slate-500">
                  Complimentary waiting window, parking/toll treatment, and extra-km overage policy.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] font-bold uppercase text-slate-500">Complimentary Waiting</div>
                  <div className="mt-1 text-base font-black text-slate-900">
                    {selectedTripType === 'airport_transfer' ? '60 Minutes' : '30 Minutes'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600">
                    {selectedTripType === 'airport_transfer' ? 'Flight tracking & terminal pickup buffer' : 'Train arrival & station gate buffer'}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] font-bold uppercase text-slate-500">Parking &amp; Toll Policy</div>
                  <div className="mt-1 text-base font-black text-slate-900">Actuals / Included per Corridor</div>
                  <div className="mt-0.5 text-[11px] text-slate-600">
                    {getCategorySetting(selectedTripType).tollIncluded ? 'Toll included in corridor fare' : 'Tolls & airport/station parking at actuals'}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] font-bold uppercase text-slate-500">Tax &amp; Payment Split</div>
                  <div className="mt-1 text-base font-black text-slate-900">
                    {config.taxAndPayment.gstPercent}% GST • {config.taxAndPayment.advancePercent}/{config.taxAndPayment.balancePercent}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600">
                    {config.taxAndPayment.advancePercent}% online advance / {config.taxAndPayment.balancePercent}% driver balance
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'simulator' && (
        <FareSimulatorPanel
          simServiceType={simServiceType}
          onChangeServiceType={setSimServiceType}
          simCategory={simCategoryId}
          onChangeCategory={setSimCategoryId}
          simPickup={simPickup}
          onChangePickup={setSimPickup}
          simDrop={simDrop}
          onChangeDrop={setSimDrop}
          simDistanceKm={simDistanceKm}
          onChangeDistanceKm={setSimDistanceKm}
          simDays={simDays}
          onChangeDays={setSimDays}
          simDiscount={simDiscount}
          onChangeDiscount={setSimDiscount}
          simDate={simDate}
          onChangeDate={setSimDate}
          vehicleRates={config.vehicleRates}
          simResult={simResult}
          onSimulate={() => void runSimulation()}
          categories={categories}
        />
      )}

      {tab === 'audit' && (
        <ChangeHistoryPanel
          audit={audit}
          publishedVersion={publishedVersion}
          canPublish={canPublish}
          saving={saving}
          onRollback={(ver) => void handleRollback(ver)}
          snapshots={snapshots}
          dbCounts={dbCounts}
        />
      )}
    </div>
  );
}

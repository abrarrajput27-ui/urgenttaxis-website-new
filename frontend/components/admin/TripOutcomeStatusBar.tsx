'use client';

import { useEffect, useMemo, useState } from 'react';

export type ServedStatusValue = 'upcoming' | 'assigned' | 'running' | 'served' | 'no_show' | 'cancelled';

export interface TripOutcomeValues {
  served_status: ServedStatusValue | string;
  cancelled_by?: string;
  cancelled_reason?: string;
  cancellation_penalty?: string | number;
  cancellation_penalty_status?: string;
  cancellation_penalty_remarks?: string;
  no_show_app_started_on_time?: string;
  no_show_reached_on_time?: string;
  no_show_marked_on_app?: string;
  no_show_amount?: string | number;
  no_show_received?: string | number;
  no_show_paid_by?: string;
  trip_end_extra_km?: string;
  trip_end_extra_km_amount?: string | number;
  trip_end_new_cash_collect?: string | number;
  trip_end_recovery_status?: string;
  penalty_total?: string | number;
  penalty_borne_by?: string;
  penalty_notes?: string;
  driver_warning_flag?: boolean;
  driver_warning_note?: string;
}

export function normalizeServedStatus(
  rawServed?: string | null,
  rawStatus?: string | null
): ServedStatusValue {
  const s = String(rawServed || '').trim().toLowerCase();
  if (s === 'served' || s === 'completed') return 'served';
  if (s === 'running' || s === 'on_trip') return 'running';
  if (s === 'no_show') return 'no_show';
  if (s === 'cancelled' || s === 'not_served') return 'cancelled';
  if (s === 'assigned' || s === 'cab_assigned') return 'assigned';
  if (s === 'upcoming' || s === 'pending' || s === 'confirmed') return 'upcoming';

  const b = String(rawStatus || '').trim().toLowerCase();
  if (b === 'completed' || b === 'served') return 'served';
  if (b === 'on_trip' || b === 'running') return 'running';
  if (b === 'no_show') return 'no_show';
  if (b === 'cancelled' || b === 'not_served') return 'cancelled';
  if (b === 'assigned' || b === 'cab_assigned') return 'assigned';
  return 'upcoming';
}

export function servedStatusToDbStatus(nextServed: ServedStatusValue): string {
  switch (nextServed) {
    case 'served':
      return 'completed';
    case 'running':
      return 'on_trip';
    case 'assigned':
      return 'assigned';
    case 'cancelled':
    case 'no_show':
      return 'cancelled';
    default:
      return 'confirmed';
  }
}

export const SERVED_STATUS_META: Record<ServedStatusValue, { icon: string; label: string; active: string }> = {
  upcoming: {
    icon: '◷',
    label: 'Upcoming / Pending',
    active: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white border-amber-500 shadow-md shadow-amber-200/60',
  },
  assigned: {
    icon: '🚕',
    label: 'Cab Assigned',
    active: 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white border-blue-600 shadow-md shadow-blue-200/60',
  },
  running: {
    icon: '▶',
    label: 'Running / On Trip',
    active: 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white border-indigo-600 shadow-md shadow-indigo-200/60',
  },
  served: {
    icon: '✓',
    label: 'Served (Completed)',
    active: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border-emerald-600 shadow-md shadow-emerald-200/60',
  },
  no_show: {
    icon: '!',
    label: 'No-Show',
    active: 'bg-gradient-to-r from-rose-600 to-pink-600 text-white border-rose-600 shadow-md shadow-rose-200/60',
  },
  cancelled: {
    icon: '✕',
    label: 'Trip Cancelled',
    active: 'bg-gradient-to-r from-red-600 to-rose-600 text-white border-red-600 shadow-md shadow-red-200/60',
  },
};

const ORDER: ServedStatusValue[] = ['upcoming', 'assigned', 'running', 'served', 'no_show', 'cancelled'];
const LOCKED_STATES: ServedStatusValue[] = ['running', 'served', 'no_show', 'cancelled'];

export default function TripOutcomeStatusBar({
  mode,
  recordId,
  bookingRef,
  partnerSource,
  pickupDatetime,
  driverName,
  driverPhone,
  values,
  compact = false,
  onStateChange,
  onSaved,
  onPopup,
}: {
  mode: 'booking' | 'partner';
  recordId: string;
  bookingRef: string;
  partnerSource?: string;
  pickupDatetime?: string | null;
  driverName?: string | null;
  driverPhone?: string | null;
  values: TripOutcomeValues;
  compact?: boolean;
  onStateChange?: (patch: Partial<TripOutcomeValues> & { status?: string }) => void;
  onSaved?: (nextServed: ServedStatusValue, responseJson: any) => void | Promise<void>;
  onPopup?: (popup: {
    type: 'success' | 'error';
    title: string;
    message: string;
    changes?: Array<{ field: string; from: string; to: string }>;
  }) => void;
}) {
  const [local, setLocal] = useState<TripOutcomeValues>(() => ({
    served_status: normalizeServedStatus(values.served_status),
    cancelled_by: values.cancelled_by || 'customer',
    cancelled_reason: values.cancelled_reason || '',
    cancellation_penalty: String(values.cancellation_penalty ?? '0'),
    cancellation_penalty_status: values.cancellation_penalty_status || 'active',
    cancellation_penalty_remarks: values.cancellation_penalty_remarks || '',
    no_show_app_started_on_time: values.no_show_app_started_on_time || '',
    no_show_reached_on_time: values.no_show_reached_on_time || '',
    no_show_marked_on_app: values.no_show_marked_on_app || '',
    no_show_amount: String(values.no_show_amount ?? '0'),
    no_show_received: String(values.no_show_received ?? '0'),
    no_show_paid_by: values.no_show_paid_by || '',
    trip_end_extra_km: String(values.trip_end_extra_km ?? ''),
    trip_end_extra_km_amount: String(values.trip_end_extra_km_amount ?? ''),
    trip_end_new_cash_collect: String(values.trip_end_new_cash_collect ?? ''),
    trip_end_recovery_status: values.trip_end_recovery_status || 'pending',
    penalty_total: String(values.penalty_total ?? '0'),
    penalty_borne_by: values.penalty_borne_by || 'driver',
    penalty_notes: values.penalty_notes || '',
    driver_warning_flag: Boolean(values.driver_warning_flag),
    driver_warning_note: values.driver_warning_note || '',
  }));
  const [unlocked, setUnlocked] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setLocal({
      served_status: normalizeServedStatus(values.served_status),
      cancelled_by: values.cancelled_by || 'customer',
      cancelled_reason: values.cancelled_reason || '',
      cancellation_penalty: String(values.cancellation_penalty ?? '0'),
      cancellation_penalty_status: values.cancellation_penalty_status || 'active',
      cancellation_penalty_remarks: values.cancellation_penalty_remarks || '',
      no_show_app_started_on_time: values.no_show_app_started_on_time || '',
      no_show_reached_on_time: values.no_show_reached_on_time || '',
      no_show_marked_on_app: values.no_show_marked_on_app || '',
      no_show_amount: String(values.no_show_amount ?? '0'),
      no_show_received: String(values.no_show_received ?? '0'),
      no_show_paid_by: values.no_show_paid_by || '',
      trip_end_extra_km: String(values.trip_end_extra_km ?? ''),
      trip_end_extra_km_amount: String(values.trip_end_extra_km_amount ?? ''),
      trip_end_new_cash_collect: String(values.trip_end_new_cash_collect ?? ''),
      trip_end_recovery_status: values.trip_end_recovery_status || 'pending',
      penalty_total: String(values.penalty_total ?? '0'),
      penalty_borne_by: values.penalty_borne_by || 'driver',
      penalty_notes: values.penalty_notes || '',
      driver_warning_flag: Boolean(values.driver_warning_flag),
      driver_warning_note: values.driver_warning_note || '',
    });
    setUnlocked(false);
    setNotice(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordId, values.served_status]);

  const current = normalizeServedStatus(local.served_status);

  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
  }, []);

  const { isTripTimeReached, isOneHourPastPickup, isBeforeTime } = useMemo(() => {
    if (nowMs === null) {
      return { isTripTimeReached: false, isOneHourPastPickup: false, isBeforeTime: false };
    }
    const ms = pickupDatetime ? new Date(pickupDatetime).getTime() : NaN;
    if (!Number.isFinite(ms)) {
      return { isTripTimeReached: true, isOneHourPastPickup: false, isBeforeTime: false };
    }
    return {
      isTripTimeReached: nowMs >= ms,
      isOneHourPastPickup: nowMs >= ms + 60 * 60 * 1000,
      isBeforeTime: nowMs < ms,
    };
  }, [pickupDatetime, nowMs]);

  const patchLocal = (patch: Partial<TripOutcomeValues> & { status?: string }) => {
    setLocal((prev) => ({ ...prev, ...patch }));
    onStateChange?.(patch);
  };

  async function saveStatus(nextServed: ServedStatusValue, extraPatch?: Record<string, any>) {
    if (!recordId || saving) return;
    setSaving(nextServed);
    setNotice(null);
    const dbStatus = servedStatusToDbStatus(nextServed);
    const autoCancelDefaults =
      nextServed === 'cancelled'
        ? {
            cancelled_by: extraPatch?.cancelled_by || local.cancelled_by || (isBeforeTime ? 'customer' : 'our_side'),
            cancelled_reason:
              extraPatch?.cancelled_reason ||
              local.cancelled_reason ||
              (isBeforeTime ? 'Customer cancelled booking from their side before pickup time.' : ''),
            cancellation_penalty:
              extraPatch?.cancellation_penalty !== undefined
                ? Number(extraPatch.cancellation_penalty || 0)
                : isBeforeTime && (local.cancelled_by || 'customer') === 'customer'
                  ? 0
                  : Number(local.cancellation_penalty || 0),
          }
        : {};
    const mergedExtra = { ...(extraPatch || {}), ...autoCancelDefaults };
    patchLocal({
      served_status: nextServed,
      status: dbStatus,
      ...mergedExtra,
    });

    try {
      const endpoint =
        mode === 'partner'
          ? '/api/admin/bookings/partner-split'
          : `/api/admin/bookings/${recordId}`;

      const payload =
        mode === 'partner'
          ? {
              id: recordId,
              source: partnerSource || 'partner_split',
              served_status: nextServed,
              ...mergedExtra,
            }
          : {
              served_status: nextServed,
              status: dbStatus,
              ...mergedExtra,
              driver_name: driverName || undefined,
              driver_phone: driverPhone || undefined,
              edit_reason: `Status updated to ${SERVED_STATUS_META[nextServed].label}`,
            };

      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        const msg = json.message || 'Status save failed';
        setNotice(`❌ ${msg}`);
        onPopup?.({
          type: 'error',
          title: 'Status Update Failed',
          message: msg,
        });
      } else {
        setUnlocked(false);
        const label = SERVED_STATUS_META[nextServed].label;
        setNotice(`✓ Saved: ${label}`);
        onPopup?.({
          type: 'success',
          title: `Status Updated: ${label}`,
          message: `Booking ${bookingRef} saved permanently.`,
          changes: Array.isArray(json.changes) ? json.changes : [],
        });
        if (nextServed === 'served') {
          try {
            if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
              window.speechSynthesis.cancel();
              const utter = new SpeechSynthesisUtterance(
                `Aapka shukriya! Booking ${bookingRef} successfully served mark ho gayi hai.`
              );
              utter.lang = 'hi-IN';
              utter.rate = 1.04;
              window.speechSynthesis.speak(utter);
            }
          } catch {}
        }
        await onSaved?.(nextServed, json);
      }
    } catch {
      setNotice('❌ Network error saving status');
      onPopup?.({
        type: 'error',
        title: 'Network Error',
        message: 'Could not reach server while saving status.',
      });
    } finally {
      setSaving(null);
    }
  }

  const noShowEligible =
    (local.no_show_app_started_on_time === 'yes' &&
      local.no_show_reached_on_time === 'yes' &&
      local.no_show_marked_on_app === 'yes') ||
    Number(local.no_show_received || 0) > 0 ||
    Number(local.no_show_amount || 0) > 0;
  const noShowDiff = Number(local.no_show_received || 0) - Number(local.no_show_amount || 0);
  const fmt = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

  return (
    <div className={`rounded-2xl border border-slate-200/90 bg-gradient-to-r from-slate-50 via-white to-slate-50 ${compact ? 'p-3' : 'p-3.5 sm:p-4'} shadow-xs space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-900">
            Trip Served / Outcome Status
          </span>
          <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[9px] font-extrabold uppercase text-slate-600">
            One-Click Save
          </span>
          {LOCKED_STATES.includes(current) && (
            <button
              type="button"
              onClick={() => setUnlocked((v) => !v)}
              className={`px-2.5 py-0.5 rounded-full text-[9.5px] font-black border cursor-pointer transition ${
                unlocked
                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                  : 'bg-slate-900 text-white border-slate-900'
              }`}
            >
              {unlocked ? '🔓 Unlocked (Click Status to Change)' : '🔒 Status Locked — Change?'}
            </button>
          )}
        </div>
        <span
          className={`text-[10.5px] font-bold px-2.5 py-0.5 rounded-full ${
            notice?.startsWith('❌')
              ? 'bg-rose-50 text-rose-700 border border-rose-200'
              : notice
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'text-slate-500'
          }`}
        >
          {saving ? 'Saving status...' : notice || 'Click karte hi status auto-save hoga'}
        </span>
      </div>

      <div className={`grid gap-1.5 ${compact ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-6'}`}>
        {ORDER.map((stId) => {
          const st = SERVED_STATUS_META[stId];
          const isAct = current === stId;
          const isLocked = LOCKED_STATES.includes(current) && !unlocked && !isAct;
          const eligible =
            stId === 'upcoming' || stId === 'assigned' || stId === 'cancelled'
              ? true
              : stId === 'running'
                ? isTripTimeReached
                : stId === 'served'
                  ? isTripTimeReached || current === 'running'
                  : isOneHourPastPickup;
          const autoHighlight =
            !isAct &&
            eligible &&
            ((stId === 'running' && isTripTimeReached && (current === 'upcoming' || current === 'assigned')) ||
              (stId === 'served' && current === 'running') ||
              (stId === 'no_show' && isOneHourPastPickup && (current === 'upcoming' || current === 'assigned' || current === 'running')));
          const hint =
            stId === 'running' && !isTripTimeReached
              ? 'Time hone par active'
              : stId === 'served' && !eligible
                ? 'Trip start ke baad'
                : stId === 'no_show' && !isOneHourPastPickup
                  ? 'Pickup + 1 hr baad'
                  : st.label;
          return (
            <button
              key={stId}
              type="button"
              disabled={Boolean(saving) || isLocked}
              onClick={() => void saveStatus(stId)}
              title={isLocked ? 'Locked — click "Status Locked — Change?" above to unlock' : hint}
              className={`relative flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 px-1.5 py-1.5 sm:py-2 rounded-lg border text-[10px] sm:text-[10.5px] leading-tight text-center font-extrabold transition cursor-pointer disabled:opacity-55 ${
                isAct
                  ? st.active
                  : autoHighlight
                    ? stId === 'no_show'
                      ? 'bg-rose-50 text-rose-800 border-rose-400 ring-2 ring-rose-200/80 hover:bg-rose-100'
                      : stId === 'served'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-400 ring-2 ring-emerald-200/80 hover:bg-emerald-100'
                        : 'bg-indigo-50 text-indigo-800 border-indigo-400 ring-2 ring-indigo-200/80 hover:bg-indigo-100'
                    : !eligible
                      ? 'bg-slate-50/70 text-slate-400 border-dashed border-slate-200 hover:bg-slate-100 hover:text-slate-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span className="text-[11px] leading-none">{st.icon}</span>
              <span className="whitespace-normal">{saving === stId ? 'Saving...' : st.label}</span>
            </button>
          );
        })}
      </div>

      {/* Conditional Panel: Trip Cancelled */}
      {current === 'cancelled' && (
        <div className="rounded-xl border border-rose-300 bg-rose-50/70 p-3 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-black uppercase text-rose-900 text-[11px]">Trip Cancellation Details</span>
            <div className="inline-flex rounded-lg border border-rose-300 bg-white overflow-hidden">
              {[
                { id: 'customer', label: 'Customer Cancelled' },
                { id: 'our_side', label: 'Our Side / Urgent Taxis' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    patchLocal({
                      cancelled_by: opt.id,
                      cancellation_penalty: opt.id === 'customer' ? '0' : local.cancellation_penalty,
                    })
                  }
                  className={`px-3 py-1 text-[10.5px] font-extrabold cursor-pointer ${
                    local.cancelled_by === opt.id
                      ? opt.id === 'our_side'
                        ? 'bg-red-600 text-white'
                        : 'bg-slate-800 text-white'
                      : 'text-slate-600'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {local.cancelled_by === 'customer' ? (
            <div className="space-y-2">
              <div className="p-2 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700">
                Customer ne booking apni side se cancel kar di hai — koi penalty required nahi hai.
              </div>
              <input
                value={local.cancelled_reason || ''}
                onChange={(e) => patchLocal({ cancelled_reason: e.target.value })}
                placeholder="Optional cancellation note..."
                className="w-full px-3 py-2 border border-rose-200 rounded-lg bg-white text-xs"
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold text-rose-900 mb-0.5">Cancellation Reason (Our Side)</label>
                <input
                  value={local.cancelled_reason || ''}
                  onChange={(e) => patchLocal({ cancelled_reason: e.target.value })}
                  placeholder="e.g. cab unavailable, driver issue..."
                  className="w-full px-3 py-2 border border-rose-300 rounded-lg bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-rose-900 mb-0.5">
                  Penalty ₹ {mode === 'partner' ? `(50/50: ${fmt(local.cancellation_penalty_status === 'waived' ? 0 : Number(local.cancellation_penalty || 0) / 2)})` : ''}
                </label>
                <input
                  type="number"
                  min="0"
                  value={local.cancellation_penalty ?? '0'}
                  onChange={(e) => patchLocal({ cancellation_penalty: e.target.value })}
                  placeholder="Penalty ₹"
                  className="w-full px-2.5 py-2 border border-rose-300 rounded-lg bg-white font-mono font-bold text-xs text-rose-800"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-rose-900 mb-0.5">Penalty Status</label>
                <select
                  value={local.cancellation_penalty_status || 'active'}
                  onChange={(e) => patchLocal({ cancellation_penalty_status: e.target.value })}
                  className={`w-full px-2.5 py-2 border rounded-lg text-[11px] font-bold ${
                    local.cancellation_penalty_status === 'waived'
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                      : local.cancellation_penalty_status === 'disputed'
                        ? 'bg-amber-50 border-amber-400 text-amber-800'
                        : 'bg-white border-rose-300 text-rose-800'
                  }`}
                >
                  <option value="active">Active (Loss Applied)</option>
                  <option value="waived">Waived / Removed (₹0)</option>
                  <option value="disputed">Disputed / Review</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold text-rose-900 mb-0.5">Penalty Waiver / Status Remarks</label>
                <input
                  value={local.cancellation_penalty_remarks || ''}
                  onChange={(e) => patchLocal({ cancellation_penalty_remarks: e.target.value })}
                  placeholder="e.g. Support approved waiver / ticket #..."
                  className="w-full px-3 py-2 border border-rose-200 rounded-lg bg-white text-xs"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={Boolean(saving)}
              onClick={() =>
                void saveStatus('cancelled', {
                  cancelled_by: local.cancelled_by || 'customer',
                  cancelled_reason: local.cancelled_reason || '',
                  cancellation_penalty: local.cancelled_by === 'customer' ? 0 : Number(local.cancellation_penalty || 0),
                  cancellation_penalty_status: local.cancellation_penalty_status || 'active',
                  cancellation_penalty_remarks: local.cancellation_penalty_remarks || '',
                })
              }
              className="px-4 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-extrabold cursor-pointer"
            >
              Save Cancellation Details
            </button>
          </div>
        </div>
      )}

      {/* Conditional Panel: No-Show (Reason + 3-Condition Verification + Payout) */}
      {current === 'no_show' && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-3 space-y-2.5 text-xs">
          <div>
            <label className="block text-[10px] font-bold text-rose-900 mb-0.5">No-Show Reason *</label>
            <input
              value={local.cancelled_reason || ''}
              onChange={(e) => patchLocal({ cancelled_reason: e.target.value })}
              placeholder="Write exact reason for no-show..."
              className="w-full px-3 py-2 border border-rose-300 rounded-lg bg-white text-xs"
            />
          </div>

          <span className="font-black uppercase text-amber-950 text-[10.5px] block pt-1">
            No-Show Verification Checklist (Required before No-Show Amount)
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-slate-700 mb-0.5">1. Driver App Time Se Start Kiya?</label>
              <select
                value={local.no_show_app_started_on_time || ''}
                onChange={(e) => patchLocal({ no_show_app_started_on_time: e.target.value })}
                className="w-full px-2.5 py-2 border border-amber-300 rounded-lg bg-white font-semibold"
              >
                <option value="">-- Select --</option>
                <option value="yes">Yes (On Time)</option>
                <option value="no">No (Late / Not Used)</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-700 mb-0.5">2. Pickup Time Se Reached Hua?</label>
              <select
                value={local.no_show_reached_on_time || ''}
                onChange={(e) => patchLocal({ no_show_reached_on_time: e.target.value })}
                className="w-full px-2.5 py-2 border border-amber-300 rounded-lg bg-white font-semibold"
              >
                <option value="">-- Select --</option>
                <option value="yes">Yes (Reached On Time)</option>
                <option value="no">No (Reached Late)</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-700 mb-0.5">3. No-Show App Par Marked Hua?</label>
              <select
                value={local.no_show_marked_on_app || ''}
                onChange={(e) => patchLocal({ no_show_marked_on_app: e.target.value })}
                className="w-full px-2.5 py-2 border border-amber-300 rounded-lg bg-white font-semibold"
              >
                <option value="">-- Select --</option>
                <option value="yes">Yes (Marked on App)</option>
                <option value="no">No (Not Marked)</option>
              </select>
            </div>
          </div>

          {noShowEligible ? (
            <div className="pt-2 border-t border-amber-200 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                <label className="space-y-0.5">
                  <span className="text-[10px] font-bold text-emerald-800">No-Show Received (₹ — Mila)</span>
                  <input
                    type="number"
                    min="0"
                    value={local.no_show_received ?? '0'}
                    onChange={(e) => patchLocal({ no_show_received: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-mono font-bold text-emerald-800"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] font-bold text-red-800">No-Show Paid (₹ — Diya)</span>
                  <input
                    type="number"
                    min="0"
                    value={local.no_show_amount ?? '0'}
                    onChange={(e) => patchLocal({ no_show_amount: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-red-300 rounded-lg bg-white font-mono font-bold text-red-800"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] font-bold text-red-800">Paid By (Dropdown)</span>
                  <select
                    value={local.no_show_paid_by || ''}
                    onChange={(e) => patchLocal({ no_show_paid_by: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-red-300 rounded-lg bg-white font-bold"
                  >
                    <option value="">Select Account / Person...</option>
                    <option value="Zubair Rajput">Zubair Rajput</option>
                    <option value="Imran">Imran</option>
                    <option value="Mantsha">Mantsha</option>
                    <option value="Agam Chaudhary">Agam Chaudhary (Partner)</option>
                    <option value="Admin (Urgent Taxis)">Admin (Urgent Taxis)</option>
                    <option value="Company Bank">Company Bank</option>
                    <option value="Office Cash">Office Cash</option>
                    <option value="Driver">Driver</option>
                  </select>
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] font-bold text-slate-700">No-Show Remarks</span>
                  <input
                    value={local.penalty_notes || ''}
                    onChange={(e) => patchLocal({ penalty_notes: e.target.value })}
                    placeholder="Optional note"
                    className="w-full px-2.5 py-1.5 border border-amber-300 rounded-lg bg-white text-[11px]"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-extrabold">
                <span className="text-slate-700">
                  No-Show Net Profit: Received ({fmt(Number(local.no_show_received || 0))}) − Paid ({fmt(Number(local.no_show_amount || 0))})
                </span>
                <span className={noShowDiff >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                  = {noShowDiff >= 0 ? fmt(noShowDiff) : `-${fmt(Math.abs(noShowDiff))}`}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-[11px] font-semibold text-amber-800">
              No-Show amount tabhi khulega jab upar teeno conditions <strong>Yes</strong> hon (App on time + Reached on time + No-Show marked on app).
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={Boolean(saving)}
              onClick={() =>
                void saveStatus('no_show', {
                  cancelled_reason: local.cancelled_reason || '',
                  no_show_app_started_on_time: local.no_show_app_started_on_time || '',
                  no_show_reached_on_time: local.no_show_reached_on_time || '',
                  no_show_marked_on_app: local.no_show_marked_on_app || '',
                  no_show_amount: Number(local.no_show_amount || 0),
                  no_show_received: Number(local.no_show_received || 0),
                  no_show_paid_by: local.no_show_paid_by || '',
                  penalty_notes: local.penalty_notes || '',
                })
              }
              className="px-4 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-extrabold cursor-pointer"
            >
              Save No-Show Details
            </button>
          </div>
        </div>
      )}

      {/* Conditional Panel: Served (Trip-End Extra KM / Recovery / Penalty / Flag Driver) */}
      {current === 'served' && (() => {
        const extraKmNotApplicable = String(local.trip_end_extra_km || '').trim().toUpperCase() === 'N/A';
        return (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50/60 p-3 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-black uppercase text-emerald-900 text-[11px] block">
              Trip-End Extra KM, Recovery, Penalty &amp; Driver Flag
            </span>
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-[10.5px] font-extrabold text-emerald-900 cursor-pointer">
              <input
                type="checkbox"
                checked={extraKmNotApplicable}
                onChange={(e) =>
                  patchLocal(
                    e.target.checked
                      ? { trip_end_extra_km: 'N/A', trip_end_extra_km_amount: '0' }
                      : { trip_end_extra_km: '', trip_end_extra_km_amount: '' }
                  )
                }
              />
              <span>Extra KM Not Applicable</span>
            </label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {!extraKmNotApplicable && (
              <>
                <label className="space-y-0.5">
                  <span className="text-[10px] font-bold text-slate-700">Extra KM</span>
                  <input
                    value={local.trip_end_extra_km || ''}
                    onChange={(e) => patchLocal({ trip_end_extra_km: e.target.value })}
                    placeholder="e.g. 12"
                    className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-mono"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] font-bold text-slate-700">Extra KM Amt (₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={local.trip_end_extra_km_amount ?? ''}
                    onChange={(e) => patchLocal({ trip_end_extra_km_amount: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-mono font-bold"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] font-bold text-slate-700">New Cash Collect (₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={local.trip_end_new_cash_collect ?? ''}
                    onChange={(e) => patchLocal({ trip_end_new_cash_collect: e.target.value })}
                    placeholder="Optional"
                    className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-mono font-bold"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] font-bold text-slate-700">Recovery Status</span>
                  <select
                    value={local.trip_end_recovery_status || 'pending'}
                    onChange={(e) => patchLocal({ trip_end_recovery_status: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-bold"
                  >
                    <option value="pending">Pending</option>
                    <option value="received">Received</option>
                  </select>
                </label>
              </>
            )}
            <label className="space-y-0.5">
              <span className="text-[10px] font-bold text-slate-700">Penalty (₹)</span>
              <input
                type="number"
                min="0"
                value={local.penalty_total ?? '0'}
                onChange={(e) => {
                  const val = e.target.value;
                  const num = Number(val || 0);
                  patchLocal({
                    penalty_total: val,
                    ...(num > 0
                      ? {
                          driver_warning_flag: true,
                          driver_warning_note:
                            local.driver_warning_note?.trim() ||
                            `Trip Penalty: ₹${num}${local.penalty_notes?.trim() ? ` · ${local.penalty_notes.trim()}` : ''}`,
                        }
                      : {}),
                  });
                }}
                className="w-full px-2.5 py-1.5 border border-rose-300 rounded-lg bg-white font-mono font-bold"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] font-bold text-slate-700">Penalty Borne By</span>
              <select
                value={local.penalty_borne_by || 'driver'}
                onChange={(e) => patchLocal({ penalty_borne_by: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-bold"
              >
                <option value="driver">Driver</option>
                <option value="shared">Shared (Company Loss)</option>
              </select>
            </label>
            <input
              value={local.penalty_notes || ''}
              onChange={(e) => {
                const notes = e.target.value;
                const num = Number(local.penalty_total || 0);
                patchLocal({
                  penalty_notes: notes,
                  ...(num > 0
                    ? {
                        driver_warning_flag: true,
                        driver_warning_note: `Trip Penalty: ₹${num}${notes.trim() ? ` · ${notes.trim()}` : ''}`,
                      }
                    : {}),
                });
              }}
              placeholder="Penalty reason (optional)"
              className="col-span-2 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
            />
            <label className="col-span-2 sm:col-span-4 flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(local.driver_warning_flag)}
                onChange={(e) => patchLocal({ driver_warning_flag: e.target.checked })}
              />
              <span className="font-bold text-rose-800 text-[11px]">🚨 Flag Driver Alert</span>
            </label>
            {local.driver_warning_flag && (
              <input
                value={local.driver_warning_note || ''}
                onChange={(e) => patchLocal({ driver_warning_note: e.target.value })}
                placeholder="Warning / fraud / issue note..."
                className="col-span-2 sm:col-span-4 px-2.5 py-1.5 border border-rose-300 rounded-lg bg-white"
              />
            )}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              disabled={Boolean(saving)}
              onClick={() =>
                void saveStatus('served', {
                  trip_end_extra_km: local.trip_end_extra_km || '',
                  trip_end_extra_km_amount: Number(local.trip_end_extra_km_amount || 0),
                  trip_end_new_cash_collect: local.trip_end_new_cash_collect === '' ? '' : Number(local.trip_end_new_cash_collect || 0),
                  trip_end_recovery_status: local.trip_end_recovery_status || 'pending',
                  penalty_total: Number(local.penalty_total || 0),
                  penalty_borne_by: local.penalty_borne_by || 'driver',
                  penalty_notes: local.penalty_notes || '',
                  driver_warning_flag: Boolean(local.driver_warning_flag),
                  driver_warning_note: local.driver_warning_note || '',
                  ...(mode === 'partner' && Number(local.penalty_total || 0) > 0
                    ? { penalty_other: Number(local.penalty_total || 0) }
                    : {}),
                })
              }
              className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold cursor-pointer"
            >
              Save Trip-End Outcome
            </button>
          </div>
        </div>
        );
      })()}
    </div>
  );
}

'use client';

import type { FareConfigAuditEntry } from '@/lib/pricing/config-store';

export interface DbSnapshotSummary {
  id: string;
  created_at: string;
  base_fare: number | null;
  included_km: number | null;
  extra_km_rate: number | null;
  toll_tax: number | null;
  state_tax: number | null;
  customer_payable: number | null;
}

export interface DbOverrideCounts {
  categoriesCount: number;
  oneWayCount: number;
  roundTripCount: number;
  localAirportCount: number;
  dynamicRulesCount: number;
}

interface ChangeHistoryPanelProps {
  audit: FareConfigAuditEntry[];
  publishedVersion: string;
  canPublish: boolean;
  saving: boolean;
  onRollback: (targetVersion: string) => void;
  snapshots: DbSnapshotSummary[];
  dbCounts: DbOverrideCounts;
}

export default function ChangeHistoryPanel({
  audit,
  publishedVersion,
  canPublish,
  saving,
  onRollback,
  snapshots,
  dbCounts,
}: ChangeHistoryPanelProps) {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2 text-xs">
        <h3 className="text-sm font-extrabold text-slate-900 mb-2">
          Configuration Change History &amp; Rollback
        </h3>
        {audit.length === 0 ? (
          <p className="text-slate-500">No configuration changes recorded in this session yet.</p>
        ) : (
          audit.map((a) => (
            <div
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 p-2.5"
            >
              <div>
                <span className="font-bold text-slate-900">{a.action}</span> •{' '}
                <span className="text-slate-500">{a.previousVersion || 'baseline'}</span> →{' '}
                <span className="text-blue-700 font-bold">{a.version}</span>{' '}
                <span className="text-slate-600">({a.reason})</span>
                <div className="text-[11px] text-slate-400">
                  {a.timestamp ? new Date(a.timestamp).toLocaleString() : ''}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-slate-500">{a.actorEmail}</span>
                {canPublish && a.action === 'APPROVE_PUBLISH' && a.version !== publishedVersion && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => onRollback(a.version)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    Rollback
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* DB Override Summary & Recent Snapshots (moved out of initial render into lazy Change History tab) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <p className="text-xs font-bold uppercase text-slate-400">DB Vehicle Categories</p>
          <p className="text-xl font-extrabold text-slate-900 mt-1">{dbCounts.categoriesCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <p className="text-xs font-bold uppercase text-slate-400">DB One-Way Overrides</p>
          <p className="text-xl font-extrabold text-blue-700 mt-1">{dbCounts.oneWayCount}</p>
          <p className="text-[11px] font-medium text-slate-500">Master Corridors Active</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <p className="text-xs font-bold uppercase text-slate-400">DB Roundtrip Overrides</p>
          <p className="text-xl font-extrabold text-emerald-600 mt-1">{dbCounts.roundTripCount}</p>
          <p className="text-[11px] font-medium text-slate-500">Central Engine Active</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <p className="text-xs font-bold uppercase text-slate-400">DB Local/Airport Overrides</p>
          <p className="text-xl font-extrabold text-slate-900 mt-1">{dbCounts.localAirportCount}</p>
          <p className="text-[11px] font-medium text-slate-500">5 Local Slabs + Airport Active</p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 font-bold text-slate-900 text-xs">
          Recent Fare Calculation Snapshots ({snapshots.length}) • Dynamic DB Rules: {dbCounts.dynamicRulesCount}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500 font-bold">
              <tr>
                <th className="px-4 py-2.5">Created</th>
                <th className="px-4 py-2.5 text-right">Base Fare</th>
                <th className="px-4 py-2.5 text-right">Included KM</th>
                <th className="px-4 py-2.5 text-right">Extra/KM</th>
                <th className="px-4 py-2.5 text-right">Toll + State</th>
                <th className="px-4 py-2.5 text-right">Customer Payable</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {snapshots.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                    No fare snapshots recorded yet.
                  </td>
                </tr>
              ) : (
                snapshots.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5 text-slate-600">
                      {new Date(s.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      ₹{Number(s.base_fare || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 text-right">{s.included_km ?? '—'}</td>
                    <td className="px-4 py-2.5 text-right">
                      {s.extra_km_rate ? `₹${s.extra_km_rate}` : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      ₹{(Number(s.toll_tax || 0) + Number(s.state_tax || 0)).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-slate-900">
                      ₹{Number(s.customer_payable || 0).toLocaleString()}
                    </td>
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

'use client';

import { useCallback, useEffect, useState } from 'react';

export default function BranchesClient() {
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/branches');
      const json = await res.json();
      if (res.ok && json.success) setData(json);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const branches = data?.branches || [];
  const planned = data?.plannedLocations || [];
  const unassigned = data?.unassignedSummary || {};

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Multi-Branch Management</h1>
        <p className="text-sm text-slate-500">
          Branch operations for Ghaziabad, Haldwani, Ramnagar, Haridwar, Dehradun, Noida, and Delhi. Historical records remain explicitly unassigned until verified.
        </p>
      </div>

      {data?.migrationPending && (
        <div className="bg-amber-50 border border-amber-300 text-amber-900 text-xs p-4 rounded-xl space-y-1">
          <div className="font-bold">Database Migration 029 Pending Execution Approval</div>
          <div>
            The <code>branches</code> table and nullable <code>branch_id</code> columns are staged in{' '}
            <code>supabase/migrations/029_phase4_bi_branches_staff_commissions.sql</code>. Historical records remain unassigned.
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Unassigned Bookings</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{unassigned.bookings || 0}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Unassigned Drivers</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{unassigned.drivers || 0}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Unassigned Vendors</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{unassigned.vendors || 0}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Unassigned Fleet</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{unassigned.fleet || 0}</p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 font-bold text-slate-900 text-sm">
          {branches.length > 0 ? `Active Branches (${branches.length})` : `Planned Branches (${planned.length})`}
        </div>
        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {loading ? (
            <p className="text-sm text-slate-500">Loading branches...</p>
          ) : branches.length > 0 ? (
            branches.map((b: any) => (
              <div key={b.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                <div className="font-bold text-slate-900">{b.branch_name}</div>
                <div className="text-xs text-slate-500">
                  {b.branch_code} &bull; {b.city}
                </div>
              </div>
            ))
          ) : (
            planned.map((city: string) => (
              <div key={city} className="p-3 rounded-lg border border-dashed border-slate-300 bg-slate-50">
                <div className="font-bold text-slate-800">{city}</div>
                <div className="text-xs text-amber-700 font-semibold">Pending Migration 029</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

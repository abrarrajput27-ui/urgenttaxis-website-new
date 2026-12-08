'use client';

import { useCallback, useEffect, useState } from 'react';

export default function CommissionsClient() {
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/commissions');
      const json = await res.json();
      if (res.ok && json.success) setData(json);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const rules = data?.rules || [];
  const records = data?.records || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Commission Management</h1>
        <p className="text-sm text-slate-500">
          Approval-gated commission rules and ledger for drivers, vendors, referral partners, booking agents, and branch operators.
        </p>
      </div>

      {data?.migrationPending && (
        <div className="bg-amber-50 border border-amber-300 text-amber-900 text-xs p-4 rounded-xl space-y-1">
          <div className="font-bold">Database Migration 029 Pending Execution Approval</div>
          <div>
            Tables <code>commission_rules</code> and <code>commission_records</code> are defined in{' '}
            <code>{data.migrationFile}</code>. Once approved and executed, rule creation, approval, payout, and reversal workflows activate automatically.
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 font-bold text-slate-900 text-sm">
            Commission Rules ({rules.length})
          </div>
          <div className="p-5 text-sm text-slate-500">
            {loading ? 'Loading...' : rules.length === 0 ? 'No commission rules configured yet.' : `${rules.length} rules active.`}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 font-bold text-slate-900 text-sm">
            Commission Ledger ({records.length})
          </div>
          <div className="p-5 text-sm text-slate-500">
            {loading ? 'Loading...' : records.length === 0 ? 'No commission records posted yet.' : `${records.length} records.`}
          </div>
        </div>
      </div>
    </div>
  );
}

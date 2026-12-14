'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function PortalAccessModal({
  entityType,
  entityId,
  entityLabel,
  currentUserId,
  onClose,
}: {
  entityType: 'vendor' | 'customer';
  entityId: string;
  entityLabel: string;
  currentUserId: string | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [authEmailOrId, setAuthEmailOrId] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const handleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch('/api/admin/portal-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'link', entityType, entityId, authEmailOrId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMessage({ ok: false, text: json.message || 'Failed to link Auth user' });
      } else {
        setMessage({ ok: true, text: json.message });
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch('/api/admin/portal-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'deactivate', entityType, entityId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMessage({ ok: false, text: json.message || 'Failed to deactivate portal access' });
      } else {
        setMessage({ ok: true, text: json.message });
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Manage {entityType === 'vendor' ? 'Vendor' : 'Customer'} Portal Access
            </h2>
            <p className="text-xs text-slate-600">{entityLabel}</p>
          </div>
          <button onClick={onClose} className="font-bold text-slate-500 hover:text-slate-900">
            ✕
          </button>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
          <span className="font-bold text-slate-600">Current Status: </span>
          {currentUserId ? (
            <span className="font-bold text-emerald-700">Linked ({currentUserId.slice(0, 8)}...)</span>
          ) : (
            <span className="font-bold text-amber-700">Not Linked</span>
          )}
        </div>

        {message && (
          <div
            className={`p-3 rounded-xl border text-xs font-bold ${
              message.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {message.text}
          </div>
        )}

        {currentUserId ? (
          <div className="space-y-3">
            <p className="text-xs text-slate-600">
              Deactivating removes portal login access (`user_id` and `{entityType}` role) without deleting business history.
            </p>
            <button
              type="button"
              disabled={saving}
              onClick={handleDeactivate}
              className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
            >
              {saving ? 'Deactivating...' : 'Deactivate Portal Access'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleLink} className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Existing Supabase Auth Email or User ID *
              </label>
              <input
                required
                value={authEmailOrId}
                onChange={(e) => setAuthEmailOrId(e.target.value)}
                placeholder="user@urgenttaxis.com"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm text-slate-900"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-500 text-white text-xs font-bold disabled:opacity-50"
            >
              {saving ? 'Linking...' : `Link Auth User & Assign '${entityType}' Role`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

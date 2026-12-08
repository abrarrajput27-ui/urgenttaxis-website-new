'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function CustomerDetailClient({ customer, notes }: { customer: any; notes: any[] }) {
  const router = useRouter();
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!note.trim()) return;
    setSaving(true);
    try {
      await fetch('/api/admin/customers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: customer.id, note }),
      });
      setNote('');
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <h2 className="font-bold text-slate-900">Customer Notes</h2>
      <form onSubmit={handleAddNote} className="flex gap-2">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Add customer preference or follow-up note..."
          className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm"
        />
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-bold disabled:opacity-50"
        >
          Save Note
        </button>
      </form>
      <div className="space-y-2">
        {notes.length === 0 ? (
          <p className="text-xs text-slate-500">No notes added yet.</p>
        ) : (
          notes.map((n) => (
            <div key={n.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm">
              <p className="text-slate-800">{n.message_summary}</p>
              <p className="text-[11px] text-slate-400 mt-1">
                {n.channel} &bull; {new Date(n.created_at).toLocaleString('en-IN')}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

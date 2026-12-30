'use client';

import { useCallback, useEffect, useState } from 'react';
import ModernDateTimePicker from '@/components/admin/ModernDateTimePicker';
import { adminPrompt } from '@/components/admin/AdminPromptHost';

export default function RemindersClient({ bookings }: { bookings: any[] }) {
  const [reminders, setReminders] = useState<any[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('pending');
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [bookingId, setBookingId] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const loadReminders = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (filter !== 'all') sp.set('status', filter);
      const res = await fetch(`/api/admin/reminders?${sp.toString()}`);
      const json = await res.json();
      if (res.ok && json.success) setReminders(json.reminders || []);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    loadReminders();
  }, [loadReminders]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          reminder_datetime: dueAt,
          booking_id: bookingId || null,
          description,
        }),
      });
      if (res.ok) {
        setTitle('');
        setDueAt('');
        setDescription('');
        await loadReminders();
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleComplete = async (r: any) => {
    const notes = !r.is_completed
      ? (await adminPrompt({
          title: 'Mark Reminder Complete',
          label: 'Optional outcome note:',
          placeholder: 'Outcome note (optional)',
          confirmText: 'Complete',
        })) || ''
      : undefined;
    await fetch('/api/admin/reminders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: r.id, is_completed: !r.is_completed, outcome_notes: notes }),
    });
    await loadReminders();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Tasks & Follow-Up Reminders</h1>
        <p className="text-sm text-slate-500">
          Schedule customer follow-ups, driver dispatch checks, and payment collection reminders.
        </p>
      </div>

      <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
        <div className="md:col-span-2">
          <label className="block text-xs font-bold text-slate-600 mb-1">Task / Reminder Title *</label>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Call customer for advance payment..."
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
          />
        </div>
        <div className="md:col-span-2">
          <ModernDateTimePicker
            date={dueAt ? dueAt.slice(0, 10) : ''}
            time={dueAt && dueAt.includes('T') ? dueAt.slice(11, 16) : '09:00'}
            onDateChange={(d) => setDueAt(`${d}T${dueAt && dueAt.includes('T') ? dueAt.slice(11, 16) : '09:00'}`)}
            onTimeChange={(t) => setDueAt(`${dueAt ? dueAt.slice(0, 10) : new Date().toISOString().slice(0, 10)}T${t}`)}
            dateLabel="Due Date *"
            timeLabel="Due Time *"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Booking (Opt)</label>
          <select
            value={bookingId}
            onChange={(e) => setBookingId(e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
          >
            <option value="">None</option>
            {bookings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.booking_reference}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold disabled:opacity-50"
        >
          {saving ? 'Adding...' : '+ Add Reminder'}
        </button>
        <div className="md:col-span-5">
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional notes..."
            className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
          />
        </div>
      </form>

      <div className="flex gap-2">
        {(['pending', 'completed', 'all'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase ${
              filter === f ? 'bg-blue-700 text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-bold">
            <tr>
              <th className="px-4 py-3">Due</th>
              <th className="px-4 py-3">Task</th>
              <th className="px-4 py-3">Booking / Customer</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  Loading reminders...
                </td>
              </tr>
            ) : reminders.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  No reminders found.
                </td>
              </tr>
            ) : (
              reminders.map((r) => {
                const overdue = !r.is_completed && new Date(r.reminder_datetime).getTime() < Date.now();
                return (
                  <tr key={r.id}>
                    <td className={`px-4 py-3 text-xs font-semibold ${overdue ? 'text-red-600' : 'text-slate-600'}`}>
                      {new Date(r.reminder_datetime).toLocaleString()}
                      {overdue && <span className="ml-1 font-bold">(OVERDUE)</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{r.title}</div>
                      {r.description && <div className="text-xs text-slate-500">{r.description}</div>}
                      {r.outcome_notes && <div className="text-xs text-emerald-700">Outcome: {r.outcome_notes}</div>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {r.bookings ? `${r.bookings.booking_reference} (${r.bookings.customers?.full_name || ''})` : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase ${
                          r.is_completed ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {r.is_completed ? 'Completed' : 'Pending'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => toggleComplete(r)}
                        className="text-xs font-bold text-blue-700 hover:underline"
                      >
                        {r.is_completed ? 'Reopen' : 'Mark Done'}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

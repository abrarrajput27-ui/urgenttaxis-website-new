'use client';

import { useCallback, useEffect, useState } from 'react';

export default function StaffClient({ currentRoles }: { currentRoles: string[] }) {
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/staff');
      const json = await res.json();
      if (res.ok && json.success) setData(json);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const checkIn = async () => {
    const res = await fetch('/api/admin/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'check_in', notes: note }),
    });
    if (res.ok) {
      setNote('');
      setFeedback('Checked in successfully.');
      await loadData();
    }
  };

  const checkOut = async (attendanceId: string) => {
    const res = await fetch('/api/admin/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'check_out', attendance_id: attendanceId }),
    });
    if (res.ok) {
      setFeedback('Checked out successfully.');
      await loadData();
    }
  };

  const assignRole = async (userId: string, roleId: string) => {
    if (!roleId) return;
    const res = await fetch('/api/admin/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'assign_role', user_id: userId, role_id: roleId }),
    });
    const json = await res.json();
    setFeedback(res.ok ? 'Role assigned.' : json.message || 'Role update failed');
    await loadData();
  };

  const users = data?.users || [];
  const roles = data?.roles || [];
  const userRoles = data?.userRoles || [];
  const attendance = data?.attendance || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Staff Management</h1>
        <p className="text-sm text-slate-500">
          Supabase Auth staff directory, RBAC role assignments, attendance tracking, and permission-gated HR/salary records.
        </p>
      </div>

      {data?.migrationPending && (
        <div className="bg-amber-50 border border-amber-300 text-amber-900 text-xs p-3 rounded-lg">
          Extended HR tables (<code>staff_profiles</code>, <code>staff_leaves</code>, <code>staff_salaries</code>) are staged in{' '}
          <code>supabase/migrations/029_phase4_bi_branches_staff_commissions.sql</code> and awaiting execution approval. Live Auth users, RBAC roles, and attendance are active below.
        </div>
      )}

      {feedback && (
        <div className="bg-blue-50 border border-blue-200 text-blue-800 text-xs font-semibold p-2.5 rounded-lg">
          {feedback}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-3 items-center">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Attendance shift note (optional)..."
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-64"
        />
        <button onClick={checkIn} className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-bold">
          Check In Now
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 font-bold text-slate-900 text-sm">
          Staff Directory & RBAC ({users.length})
        </div>
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-bold">
            <tr>
              <th className="px-4 py-3">Staff Member</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">Assigned Roles</th>
              {currentRoles.includes('super_admin') && <th className="px-4 py-3 text-right">Assign Role</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                  Loading staff...
                </td>
              </tr>
            ) : (
              users.map((u: any) => {
                const assigned = userRoles
                  .filter((ur: any) => ur.user_id === u.id)
                  .map((ur: any) => (Array.isArray(ur.roles) ? ur.roles[0]?.role_code : ur.roles?.role_code))
                  .filter(Boolean);
                return (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-bold text-slate-900">{u.full_name || 'Staff User'}</td>
                    <td className="px-4 py-3 text-slate-600">{u.phone || '—'}</td>
                    <td className="px-4 py-3 space-x-1">
                      {assigned.map((rc: string) => (
                        <span key={rc} className="px-2 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700">
                          {rc}
                        </span>
                      ))}
                    </td>
                    {currentRoles.includes('super_admin') && (
                      <td className="px-4 py-3 text-right">
                        <select
                          defaultValue=""
                          onChange={(e) => assignRole(u.id, e.target.value)}
                          className="border border-slate-300 rounded px-2 py-1 text-xs"
                        >
                          <option value="">+ Add Role</option>
                          {roles.map((r: any) => (
                            <option key={r.id} value={r.id}>
                              {r.role_code}
                            </option>
                          ))}
                        </select>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 font-bold text-slate-900 text-sm">
          Recent Staff Attendance ({attendance.length})
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500 font-bold">
            <tr>
              <th className="px-4 py-2.5">Staff</th>
              <th className="px-4 py-2.5">Check In</th>
              <th className="px-4 py-2.5">Check Out</th>
              <th className="px-4 py-2.5 text-right">Hours</th>
              <th className="px-4 py-2.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {attendance.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-5 text-center text-slate-500">
                  No attendance logs yet.
                </td>
              </tr>
            ) : (
              attendance.map((a: any) => (
                <tr key={a.id}>
                  <td className="px-4 py-2.5 font-semibold">{a.user_profiles?.full_name || 'Staff'}</td>
                  <td className="px-4 py-2.5">{new Date(a.check_in).toLocaleString()}</td>
                  <td className="px-4 py-2.5">{a.check_out ? new Date(a.check_out).toLocaleString() : 'Active'}</td>
                  <td className="px-4 py-2.5 text-right font-bold">{a.duty_hours ?? '—'}</td>
                  <td className="px-4 py-2.5 text-right">
                    {!a.check_out && (
                      <button onClick={() => checkOut(a.id)} className="text-blue-700 font-bold hover:underline">
                        Check Out
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

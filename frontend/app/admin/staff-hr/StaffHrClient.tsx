'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CalendarCheck,
  CheckSquare,
  Eye,
  EyeOff,
  IndianRupee,
  RefreshCw,
  Trash2,
  Upload,
  UserCog,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { calcSalaryFinalPayable } from '@/lib/crm/calculations';
import { showCrmToast } from '@/components/admin/CrmToast';
import DocumentUploadBox from '@/components/admin/DocumentUploadBox';
import ModernDatePicker from '@/components/admin/ModernDatePicker';
import ModernTimePicker from '@/components/admin/ModernTimePicker';

type HrTab = 'staff' | 'attendance' | 'salary' | 'tasks';

const STAFF_DOC_SLOTS = [
  { key: 'profile_photo', label: 'Profile Photo', hint: 'JPG, PNG (Max 2MB)', accept: 'image/jpeg,image/png,image/webp' },
  { key: 'resume_cv', label: 'Resume / CV', hint: 'PDF, JPG, PNG (Max 5MB)', accept: 'application/pdf,image/jpeg,image/png' },
  { key: 'aadhaar_front', label: 'Aadhaar Card (Front)', hint: 'JPG, PNG, PDF (Max 2MB)', accept: 'image/jpeg,image/png,application/pdf' },
  { key: 'aadhaar_back', label: 'Aadhaar Card (Back)', hint: 'JPG, PNG, PDF (Max 2MB)', accept: 'image/jpeg,image/png,application/pdf' },
  { key: 'pan_card', label: 'PAN Card', hint: 'JPG, PNG, PDF (Max 2MB)', accept: 'image/jpeg,image/png,application/pdf' },
  { key: 'driving_license_front', label: 'Driving License (Front)', hint: 'JPG, PNG, PDF (Max 2MB)', accept: 'image/jpeg,image/png,application/pdf' },
  { key: 'driving_license_back', label: 'Driving License (Back)', hint: 'JPG, PNG, PDF (Max 2MB)', accept: 'image/jpeg,image/png,application/pdf' },
  { key: 'police_verification', label: 'Police Verification', hint: 'PDF, JPG (Max 5MB)', accept: 'application/pdf,image/jpeg,image/png' },
  { key: 'address_proof', label: 'Address Proof', hint: 'PDF, JPG (Max 5MB)', accept: 'application/pdf,image/jpeg,image/png' },
  { key: 'agreement_form', label: 'Agreement / Joining Form', hint: 'PDF, JPG (Max 5MB)', accept: 'application/pdf,image/jpeg,image/png' },
] as const;

const ROLE_OPTIONS = [
  {
    code: 'super_admin',
    label: 'Super Admin (Full Control)',
    scope: 'Full access: Dashboard, Bookings, Insurance, KhataBook, Fleet, Drivers, Staff & Settings.',
  },
  {
    code: 'admin',
    label: 'Admin (Assigned Work)',
    scope: 'Assigned modules & tasks only (no extra unauthorized sections).',
  },
  {
    code: 'booking_manager',
    label: 'Booking Operator (App / Trip Accept & Dispatch)',
    scope: 'Only Booking accept, vehicle/driver assignment & trip status updates.',
  },
  {
    code: 'insurance',
    label: 'Insurance Agent + Booking Feedback Caller',
    scope: 'Only Insurance CRM + calling customers on bookings to update feedback.',
  },
  {
    code: 'leads_quotations',
    label: 'Website Leads & Quotations Executive',
    scope: 'Only Website Leads, Visitor Enquiries & Quotations handling.',
  },
  { code: 'dispatcher', label: 'Dispatcher / Telecaller', scope: 'Booking dispatch & customer calling.' },
  { code: 'finance', label: 'Finance / Accounts', scope: 'Accounts, KhataBook, Payments & Reconciliation.' },
  { code: 'fleet_manager', label: 'Fleet Manager', scope: 'Vehicles, Drivers & Fleet documents.' },
  { code: 'billing_clerk', label: 'Billing Clerk', scope: 'Invoices & Billing.' },
];

function toTitleCaseWords(v: string): string {
  return String(v || '').replace(/\b([a-zA-Z])/g, (m) => m.toUpperCase());
}

function toAutoUsername(fullName: string): string {
  return String(fullName || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, '')
    .replace(/\s+/g, '.')
    .slice(0, 24);
}

function formatPhone10(v: string): string {
  return String(v || '').replace(/\D/g, '').slice(0, 10);
}

function formatAadhaarInput(v: string): string {
  const d = String(v || '').replace(/\D/g, '').slice(0, 12);
  return d.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
}

function formatPanInput(v: string): string {
  return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
}

function suggestStaffPassword(fullName: string): string {
  const first = String(fullName || '').trim().split(/\s+/)[0]?.replace(/[^a-zA-Z]/g, '') || 'Staff';
  const cap = first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
  return `${cap}@${new Date().getFullYear()}`;
}

const INITIAL_STAFF_FORM = {
  full_name: '',
  phone: '',
  whatsapp: '',
  email: '',
  username: '',
  password: '',
  role_code: 'dispatcher',
  department: 'Operations',
  designation: '',
  joining_date: new Date().toISOString().slice(0, 10),
  is_active: true,
  address_line1: '',
  address_line2: '',
  pincode: '',
  city: '',
  state: '',
  country: 'India',
  ref1_name: '',
  ref1_mobile: '',
  ref1_relation: '',
  ref2_name: '',
  ref2_mobile: '',
  ref2_relation: '',
  aadhaar_number: '',
  pan_number: '',
  dl_number: '',
  police_verification_status: 'Pending',
  blood_group: '',
  gender: '',
  dob: '',
  nationality: 'Indian',
  languages: '',
  marital_status: '',
  notes: '',
};

function maskTail(val?: string, visible = 4): string {
  const s = String(val || '').trim();
  if (!s) return '—';
  if (s.length <= visible) return s;
  return '•'.repeat(Math.max(4, s.length - visible)) + s.slice(-visible);
}

export default function StaffHrClient() {
  const [tab, setTab] = useState<HrTab>('staff');
  const [staffList, setStaffList] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [salaries, setSalaries] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [migrationPending, setMigrationPending] = useState(false);
  const [loading, setLoading] = useState(false);

  const [showAddStaff, setShowAddStaff] = useState(false);
  const [previewStaff, setPreviewStaff] = useState<any | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [savingStaff, setSavingStaff] = useState(false);
  const [staffForm, setStaffForm] = useState(INITIAL_STAFF_FORM);
  const [staffDocs, setStaffDocs] = useState<Record<string, { path: string; name: string; url?: string; status: 'Uploaded' }>>({});
  const [previewDocUrls, setPreviewDocUrls] = useState<Record<string, string>>({});
  const [uploadingDocKey, setUploadingDocKey] = useState<string | null>(null);

  useEffect(() => {
    if (!previewStaff) {
      setPreviewDocUrls({});
      return;
    }
    const m = (previewStaff.profile_meta || {}) as Record<string, any>;
    const docs = (m.documents || {}) as Record<string, { path?: string; url?: string }>;
    const entries = Object.entries(docs);
    if (entries.length === 0) return;

    const initial: Record<string, string> = {};
    const toSign: Array<[string, string]> = [];
    for (const [k, d] of entries) {
      if (d?.url) initial[k] = d.url;
      else if (d?.path) toSign.push([k, d.path]);
    }
    setPreviewDocUrls(initial);
    if (toSign.length === 0) return;

    let cancelled = false;
    void Promise.all(
      toSign.map(async ([k, p]) => {
        try {
          const r = await fetch(`/api/admin/upload?path=${encodeURIComponent(p)}`).then((x) => x.json());
          return r?.url ? ([k, String(r.url)] as const) : null;
        } catch {
          return null;
        }
      })
    ).then((results) => {
      if (cancelled) return;
      const resolved: Record<string, string> = {};
      for (const item of results) {
        if (item) resolved[item[0]] = item[1];
      }
      if (Object.keys(resolved).length > 0) {
        setPreviewDocUrls((prev) => ({ ...prev, ...resolved }));
      }
    });
    return () => { cancelled = true; };
  }, [previewStaff]);

  const [attForm, setAttForm] = useState({
    staff_name: '',
    attendance_date: new Date().toISOString().slice(0, 10),
    status: 'present',
    check_in_time: '09:30',
    check_out_time: '18:30',
    gps_location: '',
    notes: '',
  });

  const [salForm, setSalForm] = useState({
    staff_name: '',
    salary_month: new Date().toISOString().slice(0, 7),
    basic_salary: 0,
    incentive: 0,
    penalty: 0,
    advance: 0,
    leave_deduction: 0,
    payment_status: 'Pending',
  });

  const [taskForm, setTaskForm] = useState({
    title: '',
    assigned_to: '',
    priority: 'Medium',
    due_date: '',
    status: 'Pending',
    progress: 0,
    description: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/crm/hr');
      const d = await res.json();
      setMigrationPending(Boolean(d.migrationPending));
      setStaffList(Array.isArray(d.staff) ? d.staff : []);
      setAttendance(Array.isArray(d.attendance) ? d.attendance : []);
      setSalaries(Array.isArray(d.salaries) ? d.salaries : []);
      setTasks(Array.isArray(d.tasks) ? d.tasks : []);
    } catch {
      showCrmToast('Error loading HR data', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!showAddStaff && !previewStaff) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (previewStaff) { setPreviewStaff(null); return; }
      if (showAddStaff) setShowAddStaff(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [showAddStaff, previewStaff]);

  const handleUploadStaffDoc = async (docKey: string, file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      showCrmToast('File exceeds 5MB limit', 'error');
      return;
    }
    setUploadingDocKey(docKey);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', `staff-${docKey}`);
      const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
      const d = await res.json();
      if (!res.ok || !d.success) {
        showCrmToast(d.message || 'Upload failed', 'error');
        return;
      }
      setStaffDocs((prev) => ({
        ...prev,
        [docKey]: { path: d.storagePath || d.url || '', name: file.name, status: 'Uploaded' },
      }));
      showCrmToast(`${file.name} uploaded`, 'success');
    } catch {
      showCrmToast('Upload failed', 'error');
    } finally {
      setUploadingDocKey(null);
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStaff(true);
    try {
      const profile_meta = {
        whatsapp: staffForm.whatsapp.trim(),
        username: staffForm.username.trim(),
        role_code: staffForm.role_code,
        department: staffForm.department,
        designation: staffForm.designation.trim(),
        joining_date: staffForm.joining_date,
        address: {
          line1: staffForm.address_line1.trim(),
          line2: staffForm.address_line2.trim(),
          pincode: staffForm.pincode.trim(),
          city: staffForm.city.trim(),
          state: staffForm.state.trim(),
          country: staffForm.country.trim(),
        },
        references: [
          { name: staffForm.ref1_name.trim(), mobile: staffForm.ref1_mobile.trim(), relation: staffForm.ref1_relation.trim() },
          { name: staffForm.ref2_name.trim(), mobile: staffForm.ref2_mobile.trim(), relation: staffForm.ref2_relation.trim() },
        ].filter((r) => r.name || r.mobile),
        verifications: {
          aadhaar_number: staffForm.aadhaar_number.trim(),
          pan_number: staffForm.pan_number.trim().toUpperCase(),
          dl_number: staffForm.dl_number.trim().toUpperCase(),
          police_verification_status: staffForm.police_verification_status,
        },
        documents: staffDocs,
        blood_group: staffForm.blood_group,
        gender: staffForm.gender,
        dob: staffForm.dob,
        nationality: staffForm.nationality,
        languages: staffForm.languages.trim(),
        marital_status: staffForm.marital_status,
        notes: staffForm.notes.trim(),
      };

      const res = await fetch('/api/admin/crm/hr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entity: 'staff',
          full_name: staffForm.full_name,
          phone: staffForm.phone,
          email: staffForm.email,
          username: staffForm.username,
          password: staffForm.password,
          role_code: staffForm.role_code,
          is_active: staffForm.is_active,
          profile_meta,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        showCrmToast(d.message || 'Could not create staff', 'error');
        return;
      }
      showCrmToast('Staff member saved successfully!', 'success');
      setShowAddStaff(false);
      setStaffForm(INITIAL_STAFF_FORM);
      setStaffDocs({});
      setTab('staff');
      await loadData();
    } catch {
      showCrmToast('Error saving staff', 'error');
    } finally {
      setSavingStaff(false);
    }
  };

  const submitEntity = async (entity: 'attendance' | 'salary' | 'task', payload: Record<string, unknown>, onOk?: () => void) => {
    try {
      const res = await fetch('/api/admin/crm/hr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity, ...payload }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        showCrmToast(d.message || 'Error While Saving', 'error');
        return;
      }
      showCrmToast('Saved Successfully', 'success');
      onOk?.();
      await loadData();
    } catch {
      showCrmToast('Error While Saving', 'error');
    }
  };

  const deleteEntity = async (entity: 'attendance' | 'salary' | 'task', id: string) => {
    if (!confirm('Delete this record?')) return;
    try {
      const res = await fetch(`/api/admin/crm/hr?entity=${entity}&id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const d = await res.json();
      if (!res.ok || !d.success) {
        showCrmToast(d.message || 'Error While Saving', 'error');
        return;
      }
      showCrmToast('Deleted Successfully', 'success');
      await loadData();
    } catch {
      showCrmToast('Error While Saving', 'error');
    }
  };

  const finalPayable = calcSalaryFinalPayable({
    basicSalary: salForm.basic_salary,
    incentive: salForm.incentive,
    penalty: salForm.penalty,
    advance: salForm.advance,
    leaveDeduction: salForm.leave_deduction,
  });

  const checklist = [
    { label: 'Personal Information', ok: Boolean(staffForm.full_name.trim() && staffForm.phone.trim() && staffForm.password.length >= 6) },
    { label: 'Contact & Address', ok: Boolean(staffForm.address_line1.trim() && staffForm.city.trim()) },
    { label: 'Documents & Uploads', ok: Object.keys(staffDocs).length > 0 },
    { label: 'Verifications', ok: Boolean(staffForm.aadhaar_number.trim() || staffForm.pan_number.trim()) },
    { label: 'References', ok: Boolean(staffForm.ref1_name.trim() || staffForm.ref2_name.trim()) },
    { label: 'Additional Information', ok: Boolean(staffForm.blood_group || staffForm.gender || staffForm.dob) },
  ];

  return (
    <div className="space-y-4 max-w-7xl mx-auto">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <UserCog className="w-6 h-6 text-blue-600" /> Staff &amp; HR Management
          </h1>
          <p className="text-xs text-slate-500">Staff Profiles, Documents, Attendance, Salary &amp; Task Management.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowAddStaff(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow-xs cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" /> + Add Staff
          </button>
          <Link href="/admin/staff" className="px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold">
            Roles &amp; Permissions ↗
          </Link>
          <button type="button" onClick={() => void loadData()} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {/* Reference Image 1: Quick Info / Checklist / Note Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="bg-white border border-blue-100 rounded-2xl p-3.5 shadow-xs">
          <p className="font-extrabold text-blue-900">Quick Info</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Staff ({staffList.length}) · Attendance ({attendance.length}) · Payroll ({salaries.length}) · Tasks ({tasks.length})</p>
        </div>
        <div className="bg-white border border-violet-100 rounded-2xl p-3.5 shadow-xs">
          <p className="font-extrabold text-violet-900">HR Checklist</p>
          <p className="text-[11px] text-slate-500 mt-0.5">✓ Profiles &amp; KYC · ✓ Attendance · ✓ Salary · ✓ Tasks · RBAC Protected</p>
        </div>
        <div className="bg-white border border-emerald-100 rounded-2xl p-3.5 shadow-xs">
          <p className="font-extrabold text-emerald-900">Note</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Passwords stay strictly in Supabase Auth. Aadhaar/PAN numbers are masked in Profile Overview.</p>
        </div>
      </div>

      {migrationPending && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          Staff &amp; HR tables require additive migration <code className="font-mono bg-amber-100 px-1 rounded">035_urgent_taxis_crm_master.sql</code>.
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl p-1.5 flex flex-wrap w-full min-w-0 max-w-full gap-1.5 shadow-xs">
        {[
          { k: 'staff' as HrTab, label: `Staff (${staffList.length})`, icon: Users },
          { k: 'attendance' as HrTab, label: 'Attendance', icon: CalendarCheck },
          { k: 'salary' as HrTab, label: 'Salary', icon: IndianRupee },
          { k: 'tasks' as HrTab, label: 'Tasks', icon: CheckSquare },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.k}
              type="button"
              onClick={() => setTab(t.k)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer ${
                tab === t.k ? 'bg-gradient-to-r from-blue-600 to-emerald-500 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'staff' && (
        <>
          {/* Mobile & Tablet Booking-Style Staff Cards (<1280px) */}
          <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3.5 items-stretch">
            {staffList.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
                Click <strong>+ Add Staff</strong> to create your first staff profile.
              </div>
            ) : (
              staffList.map((st, idx) => {
                const meta = (st.profile_meta || {}) as Record<string, any>;
                const empCode = meta.employee_code || `UT-EMP-${String(staffList.length - idx).padStart(4, '0')}`;
                const initials = String(st.full_name || 'S').trim().split(/\s+/).map((w: string) => w[0]).join('').slice(0, 2).toUpperCase();
                return (
                  <div key={`ms-${st.id}`} className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <button type="button" onClick={() => setPreviewStaff(st)} className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer">
                        <div className="h-10 w-10 rounded-full bg-gradient-to-br from-indigo-600 to-emerald-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-black text-slate-900 truncate" style={{ fontWeight: 900 }}>{st.full_name}</div>
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-[9px] font-mono font-extrabold text-indigo-800">
                            {empCode}
                          </span>
                        </div>
                      </button>
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase border whitespace-nowrap shrink-0 ${st.is_active ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                        {st.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <div className="bg-gradient-to-r from-slate-50 to-blue-50/40 border border-slate-200/80 rounded-xl p-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-400 block">Phone / Email</span>
                        {st.phone ? (
                          <a href={`tel:${String(st.phone).replace(/[^+\d]/g, '')}`} className="text-xs font-extrabold text-blue-700 block whitespace-nowrap">{st.phone}</a>
                        ) : <span className="text-xs text-slate-400">—</span>}
                        <span className="text-[10px] text-slate-500 block truncate">{st.email}</span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-[9.5px] font-black text-indigo-800 uppercase whitespace-nowrap">
                          {meta.role_code || 'staff'}
                        </span>
                        <span className="text-[10px] font-bold text-slate-600 block mt-0.5">{meta.department || '—'}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewStaff(st)}
                        className="flex-1 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer shadow-2xs"
                      >
                        View Overview
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          
        </>
      )}

      {tab === 'attendance' && (
        <div className="space-y-4">
          <form onSubmit={(e) => { e.preventDefault(); void submitEntity('attendance', attForm, () => setAttForm({ ...attForm, staff_name: '', notes: '' })); }} className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-2 md:grid-cols-6 gap-2.5 text-xs">
            <select required value={attForm.staff_name} onChange={(e) => setAttForm({ ...attForm, staff_name: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2 bg-white">
              <option value="">Select Staff *</option>
              {staffList.map((s) => (
                <option key={s.id} value={s.full_name}>{s.full_name}</option>
              ))}
            </select>
            <ModernDatePicker value={attForm.attendance_date} onChange={(val) => setAttForm({ ...attForm, attendance_date: val })} placeholder="Attendance Date" />
            <select value={attForm.status} onChange={(e) => setAttForm({ ...attForm, status: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2">
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="half_day">Half Day</option>
              <option value="leave">Leave</option>
            </select>
            <ModernTimePicker value={attForm.check_in_time} onChange={(val) => setAttForm({ ...attForm, check_in_time: val })} placeholder="Check-In" />
            <ModernTimePicker value={attForm.check_out_time} onChange={(val) => setAttForm({ ...attForm, check_out_time: val })} placeholder="Check-Out" />
            <button type="submit" className="rounded-lg bg-emerald-600 text-white font-bold px-3 py-2 cursor-pointer">Save Attendance</button>
          </form>
          <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b text-[11px] uppercase font-bold text-slate-600">
                <tr><th className="p-3">Date</th><th className="p-3">Staff</th><th className="p-3">Status</th><th className="p-3">In / Out</th><th className="p-3">Action</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attendance.length === 0 ? <tr><td colSpan={5} className="p-6 text-center text-slate-500">No attendance entries yet.</td></tr> : attendance.map((a) => (
                  <tr key={a.id}>
                    <td className="p-3">{a.attendance_date}</td>
                    <td className="p-3 font-bold">{a.staff_name}</td>
                    <td className="p-3 uppercase font-bold text-blue-700">{a.status}</td>
                    <td className="p-3">{a.check_in_time || '—'} / {a.check_out_time || '—'}</td>
                    <td className="p-3"><button type="button" onClick={() => void deleteEntity('attendance', a.id)} className="text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'salary' && (
        <div className="space-y-4">
          <form onSubmit={(e) => { e.preventDefault(); void submitEntity('salary', salForm); }} className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
            <select required value={salForm.staff_name} onChange={(e) => setSalForm({ ...salForm, staff_name: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2 bg-white">
              <option value="">Select Staff *</option>
              {staffList.map((s) => (
                <option key={s.id} value={s.full_name}>{s.full_name}</option>
              ))}
            </select>
            <input type="month" value={salForm.salary_month} onChange={(e) => setSalForm({ ...salForm, salary_month: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2" />
            <input type="number" placeholder="Basic Salary ₹" value={salForm.basic_salary} onChange={(e) => setSalForm({ ...salForm, basic_salary: Number(e.target.value) || 0 })} className="rounded-lg border border-slate-300 px-2.5 py-2" />
            <input type="number" placeholder="Incentive ₹" value={salForm.incentive} onChange={(e) => setSalForm({ ...salForm, incentive: Number(e.target.value) || 0 })} className="rounded-lg border border-slate-300 px-2.5 py-2" />
            <input type="number" placeholder="Penalty ₹" value={salForm.penalty} onChange={(e) => setSalForm({ ...salForm, penalty: Number(e.target.value) || 0 })} className="rounded-lg border border-slate-300 px-2.5 py-2" />
            <input type="number" placeholder="Advance ₹" value={salForm.advance} onChange={(e) => setSalForm({ ...salForm, advance: Number(e.target.value) || 0 })} className="rounded-lg border border-slate-300 px-2.5 py-2" />
            <input type="number" placeholder="Leave Deduction ₹" value={salForm.leave_deduction} onChange={(e) => setSalForm({ ...salForm, leave_deduction: Number(e.target.value) || 0 })} className="rounded-lg border border-slate-300 px-2.5 py-2" />
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-2 font-extrabold text-emerald-800 flex items-center justify-between">
              <span>Payable: ₹{finalPayable}</span>
              <button type="submit" className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] cursor-pointer">Save</button>
            </div>
          </form>
          <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b text-[11px] uppercase font-bold text-slate-600">
                <tr><th className="p-3">Month</th><th className="p-3">Staff</th><th className="p-3">Basic</th><th className="p-3">Final Payable</th><th className="p-3">Status</th><th className="p-3">Action</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {salaries.length === 0 ? <tr><td colSpan={6} className="p-6 text-center text-slate-500">No salary records yet.</td></tr> : salaries.map((s) => (
                  <tr key={s.id}>
                    <td className="p-3">{s.salary_month}</td>
                    <td className="p-3 font-bold">{s.staff_name}</td>
                    <td className="p-3">₹{s.basic_salary}</td>
                    <td className="p-3 font-extrabold text-emerald-700">₹{s.final_payable}</td>
                    <td className="p-3"><span className="px-2 py-0.5 rounded bg-slate-100 font-bold">{s.payment_status}</span></td>
                    <td className="p-3"><button type="button" onClick={() => void deleteEntity('salary', s.id)} className="text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'tasks' && (
        <div className="space-y-4">
          <form onSubmit={(e) => { e.preventDefault(); void submitEntity('task', taskForm, () => setTaskForm({ ...taskForm, title: '', description: '' })); }} className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-2 md:grid-cols-5 gap-2.5 text-xs">
            <input required placeholder="Task Title *" value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2 md:col-span-2" />
            <select required value={taskForm.assigned_to} onChange={(e) => setTaskForm({ ...taskForm, assigned_to: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2 bg-white">
              <option value="">Assign To Staff *</option>
              {staffList.map((s) => (
                <option key={s.id} value={s.full_name}>{s.full_name}</option>
              ))}
            </select>
            <select value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2">
              <option>Low</option><option>Medium</option><option>High</option><option>Urgent</option>
            </select>
            <button type="submit" className="rounded-lg bg-blue-600 text-white font-bold px-3 py-2 cursor-pointer">Assign Task</button>
          </form>
          <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b text-[11px] uppercase font-bold text-slate-600">
                <tr><th className="p-3">Task</th><th className="p-3">Assigned To</th><th className="p-3">Priority</th><th className="p-3">Status</th><th className="p-3">Progress</th><th className="p-3">Action</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tasks.length === 0 ? <tr><td colSpan={6} className="p-6 text-center text-slate-500">No tasks assigned yet.</td></tr> : tasks.map((t) => (
                  <tr key={t.id}>
                    <td className="p-3 font-bold">{t.title}</td>
                    <td className="p-3">{t.assigned_to}</td>
                    <td className="p-3 font-bold">{t.priority}</td>
                    <td className="p-3">{t.status}</td>
                    <td className="p-3">{t.progress}%</td>
                    <td className="p-3"><button type="button" onClick={() => void deleteEntity('task', t.id)} className="text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Unified One-Window Add New Staff Modal (All Sections + Insurance-style Upload Pipeline) */}
      {showAddStaff && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
          <form onSubmit={handleCreateStaff} className="bg-[#F6F8FC] rounded-2xl border border-slate-200 max-w-7xl w-full max-h-[95vh] overflow-y-auto shadow-2xl p-3 sm:p-5 space-y-3 text-xs">
            <div className="sticky top-0 z-20 bg-white rounded-2xl border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-full bg-indigo-100 border border-indigo-200 text-indigo-800 font-black text-base flex items-center justify-center shrink-0">
                  {(staffForm.full_name || 'S').trim().charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base sm:text-lg font-extrabold text-slate-900">Add New Staff</h2>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-indigo-50 text-indigo-800 border border-indigo-200">
                      Auto ID: UT-EMP-{String(staffList.length + 1).padStart(4, '0')}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${staffForm.is_active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>
                      {staffForm.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">
                    {staffForm.full_name || 'Staff Name'} · {staffForm.role_code} · {staffForm.department} · Docs ({Object.keys(staffDocs).length}/9)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setShowAddStaff(false)} className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={savingStaff} className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold shadow-xs disabled:opacity-50 cursor-pointer">
                  {savingStaff ? 'Saving...' : 'Save Staff'}
                </button>
              </div>
            </div>

            {/* Compact Live Checklist + Quick Info Bar (Everything Visible in One Window) */}
            <div className="bg-white rounded-2xl border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-extrabold text-violet-900 mr-1">Checklist:</span>
                {checklist.map((c) => (
                  <span
                    key={c.label}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                      c.ok
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-50 text-slate-500 border-slate-200'
                    }`}
                  >
                    <span>{c.ok ? '✓' : '○'}</span>
                    <span>{c.label}</span>
                  </span>
                ))}
              </div>
              <p className="text-[10px] text-slate-500">
                Ensure details are accurate. Uploads use auto WebP compression, progress bar &amp; private signed URLs.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start">
              {/* Left Column: Sections 1, 2, 3, 5 */}
              <div className="space-y-3.5">
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                  <div className="px-4 py-2 bg-blue-50/80 border-b border-blue-100 flex items-center gap-2">
                    <span className="h-5 w-5 rounded-md bg-blue-600 text-white font-black text-[11px] flex items-center justify-center">1</span>
                    <h3 className="font-extrabold text-blue-900">Personal Information</h3>
                  </div>
                  <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="space-y-0.5">
                      <span className="text-[10px] font-bold text-slate-600">Full Name * (Auto Capital)</span>
                      <input
                        required
                        placeholder="e.g. Agam Chaudhary"
                        value={staffForm.full_name}
                        onChange={(e) => {
                          const formatted = toTitleCaseWords(e.target.value);
                          const prevAuto = toAutoUsername(staffForm.full_name);
                          const shouldSyncUser = !staffForm.username || staffForm.username === prevAuto;
                          setStaffForm({
                            ...staffForm,
                            full_name: formatted,
                            username: shouldSyncUser ? toAutoUsername(formatted) : staffForm.username,
                          });
                        }}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-2"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] font-bold text-slate-600">Mobile Number (10-digit) *</span>
                      <input
                        required
                        inputMode="numeric"
                        maxLength={10}
                        placeholder="9005859887"
                        value={staffForm.phone}
                        onChange={(e) => setStaffForm({ ...staffForm, phone: formatPhone10(e.target.value) })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-2 font-mono"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] font-bold text-slate-600">WhatsApp Number (10-digit)</span>
                      <input
                        inputMode="numeric"
                        maxLength={10}
                        placeholder="Same as mobile or other"
                        value={staffForm.whatsapp}
                        onChange={(e) => setStaffForm({ ...staffForm, whatsapp: formatPhone10(e.target.value) })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-2 font-mono"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] font-bold text-slate-600">Email Address</span>
                      <input
                        type="email"
                        placeholder="name@example.com"
                        value={staffForm.email}
                        onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value.toLowerCase().trim() })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-2"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] font-bold text-slate-600">Username * (Auto from Name)</span>
                      <input
                        required
                        placeholder="agam.chaudhary"
                        value={staffForm.username}
                        onChange={(e) => setStaffForm({ ...staffForm, username: e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, '') })}
                        className="w-full rounded-xl border border-blue-200 bg-blue-50/40 px-2.5 py-2 font-mono font-bold text-blue-900"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-slate-600">Password (min 6) *</span>
                        <button
                          type="button"
                          onClick={() => setStaffForm({ ...staffForm, password: suggestStaffPassword(staffForm.full_name) })}
                          className="text-[9px] font-bold text-blue-600 hover:underline cursor-pointer"
                        >
                          Auto Generate
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          required
                          minLength={6}
                          type={showPassword ? 'text' : 'password'}
                          placeholder="e.g. Agam@2026"
                          value={staffForm.password}
                          onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-2.5 pr-8 py-2"
                        />
                        <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-2 top-2 text-slate-400 hover:text-slate-700 cursor-pointer">
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </label>
                    <label className="space-y-0.5 sm:col-span-2">
                      <span className="text-[10px] font-bold text-slate-600">Role &amp; Access Permission *</span>
                      <select
                        value={staffForm.role_code}
                        onChange={(e) => setStaffForm({ ...staffForm, role_code: e.target.value })}
                        className="w-full rounded-xl border border-indigo-200 bg-indigo-50/40 px-2.5 py-2 font-bold text-indigo-950"
                      >
                        {ROLE_OPTIONS.map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
                      </select>
                      <p className="text-[10px] text-indigo-700 font-semibold pt-0.5">
                        Access: {ROLE_OPTIONS.find((r) => r.code === staffForm.role_code)?.scope || 'Assigned modules only.'}
                      </p>
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] font-bold text-slate-600">Department</span>
                      <select value={staffForm.department} onChange={(e) => setStaffForm({ ...staffForm, department: e.target.value })} className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-2">
                        <option>Operations</option><option>Insurance</option><option>Website Leads &amp; Quotations</option><option>Accounts &amp; Finance</option><option>Fleet</option><option>Sales / Telecalling</option>
                      </select>
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] font-bold text-slate-600">Designation (Auto Capital)</span>
                      <input placeholder="e.g. Booking Executive" value={staffForm.designation} onChange={(e) => setStaffForm({ ...staffForm, designation: toTitleCaseWords(e.target.value) })} className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-2" />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] font-bold text-slate-600">Joining Date</span>
                      <ModernDatePicker value={staffForm.joining_date} onChange={(val) => setStaffForm({ ...staffForm, joining_date: val })} placeholder="Joining Date" />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] font-bold text-slate-600">Account Status</span>
                      <select value={staffForm.is_active ? 'active' : 'inactive'} onChange={(e) => setStaffForm({ ...staffForm, is_active: e.target.value === 'active' })} className="w-full rounded-xl border border-emerald-200 bg-emerald-50/40 px-2.5 py-2 font-bold text-emerald-800">
                        <option value="active">Active</option><option value="inactive">Inactive</option>
                      </select>
                    </label>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                  <div className="px-4 py-2 bg-violet-50/80 border-b border-violet-100 flex items-center gap-2">
                    <span className="h-5 w-5 rounded-md bg-violet-600 text-white font-black text-[11px] flex items-center justify-center">2</span>
                    <h3 className="font-extrabold text-violet-900">Contact &amp; Address Information</h3>
                  </div>
                  <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input placeholder="Address Line 1 *" value={staffForm.address_line1} onChange={(e) => setStaffForm({ ...staffForm, address_line1: toTitleCaseWords(e.target.value) })} className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-2" />
                    <input placeholder="Address Line 2" value={staffForm.address_line2} onChange={(e) => setStaffForm({ ...staffForm, address_line2: toTitleCaseWords(e.target.value) })} className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-2" />
                    <input maxLength={6} inputMode="numeric" placeholder="Pincode (6-digit)" value={staffForm.pincode} onChange={(e) => setStaffForm({ ...staffForm, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })} className="rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-2 font-mono" />
                    <input placeholder="City / District" value={staffForm.city} onChange={(e) => setStaffForm({ ...staffForm, city: toTitleCaseWords(e.target.value) })} className="rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-2" />
                    <input placeholder="State" value={staffForm.state} onChange={(e) => setStaffForm({ ...staffForm, state: toTitleCaseWords(e.target.value) })} className="rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-2" />
                    <input placeholder="Country" value={staffForm.country} onChange={(e) => setStaffForm({ ...staffForm, country: toTitleCaseWords(e.target.value) })} className="rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-2" />
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                  <div className="px-4 py-2 bg-amber-50/80 border-b border-amber-100 flex items-center gap-2">
                    <span className="h-5 w-5 rounded-md bg-amber-500 text-white font-black text-[11px] flex items-center justify-center">3</span>
                    <h3 className="font-extrabold text-amber-900">References</h3>
                  </div>
                  <div className="p-3.5 space-y-2">
                    <div className="grid grid-cols-3 gap-2">
                      <input placeholder="Ref 1 Name" value={staffForm.ref1_name} onChange={(e) => setStaffForm({ ...staffForm, ref1_name: toTitleCaseWords(e.target.value) })} className="rounded-lg border border-slate-200 px-2 py-1.5" />
                      <input inputMode="numeric" maxLength={10} placeholder="Ref 1 Mobile (10-digit)" value={staffForm.ref1_mobile} onChange={(e) => setStaffForm({ ...staffForm, ref1_mobile: formatPhone10(e.target.value) })} className="rounded-lg border border-slate-200 px-2 py-1.5 font-mono" />
                      <input placeholder="Relation" value={staffForm.ref1_relation} onChange={(e) => setStaffForm({ ...staffForm, ref1_relation: toTitleCaseWords(e.target.value) })} className="rounded-lg border border-slate-200 px-2 py-1.5" />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <input placeholder="Ref 2 Name" value={staffForm.ref2_name} onChange={(e) => setStaffForm({ ...staffForm, ref2_name: toTitleCaseWords(e.target.value) })} className="rounded-lg border border-slate-200 px-2 py-1.5" />
                      <input inputMode="numeric" maxLength={10} placeholder="Ref 2 Mobile (10-digit)" value={staffForm.ref2_mobile} onChange={(e) => setStaffForm({ ...staffForm, ref2_mobile: formatPhone10(e.target.value) })} className="rounded-lg border border-slate-200 px-2 py-1.5 font-mono" />
                      <input placeholder="Relation" value={staffForm.ref2_relation} onChange={(e) => setStaffForm({ ...staffForm, ref2_relation: toTitleCaseWords(e.target.value) })} className="rounded-lg border border-slate-200 px-2 py-1.5" />
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                  <div className="px-4 py-2 bg-orange-50/80 border-b border-orange-100 flex items-center gap-2">
                    <span className="h-5 w-5 rounded-md bg-orange-500 text-white font-black text-[11px] flex items-center justify-center">5</span>
                    <h3 className="font-extrabold text-orange-900">Additional Information</h3>
                  </div>
                  <div className="p-3.5 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <select value={staffForm.blood_group} onChange={(e) => setStaffForm({ ...staffForm, blood_group: e.target.value })} className="rounded-xl border border-slate-200 bg-slate-50/50 px-2 py-2">
                      <option value="">Blood Group</option><option>A+</option><option>A-</option><option>B+</option><option>B-</option><option>O+</option><option>O-</option><option>AB+</option><option>AB-</option>
                    </select>
                    <select value={staffForm.gender} onChange={(e) => setStaffForm({ ...staffForm, gender: e.target.value })} className="rounded-xl border border-slate-200 bg-slate-50/50 px-2 py-2">
                      <option value="">Gender</option><option>Male</option><option>Female</option><option>Other</option>
                    </select>
                    <ModernDatePicker value={staffForm.dob} onChange={(val) => setStaffForm({ ...staffForm, dob: val })} placeholder="Date of Birth" />
                    <select value={staffForm.marital_status} onChange={(e) => setStaffForm({ ...staffForm, marital_status: e.target.value })} className="rounded-xl border border-slate-200 bg-slate-50/50 px-2 py-2">
                      <option value="">Marital Status</option><option>Single</option><option>Married</option>
                    </select>
                    <input placeholder="Nationality" value={staffForm.nationality} onChange={(e) => setStaffForm({ ...staffForm, nationality: e.target.value })} className="rounded-xl border border-slate-200 bg-slate-50/50 px-2 py-2" />
                    <input placeholder="Languages Known" value={staffForm.languages} onChange={(e) => setStaffForm({ ...staffForm, languages: e.target.value })} className="rounded-xl border border-slate-200 bg-slate-50/50 px-2 py-2" />
                    <textarea rows={2} placeholder="Notes / Remarks..." value={staffForm.notes} onChange={(e) => setStaffForm({ ...staffForm, notes: e.target.value })} className="col-span-2 sm:col-span-3 rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-2" />
                  </div>
                </div>
              </div>

              {/* Right Column: Section 4 — Verifications + 9 Insurance-Style DocumentUploadBox Slots */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="px-4 py-2 bg-emerald-50/80 border-b border-emerald-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-5 w-5 rounded-md bg-emerald-600 text-white font-black text-[11px] flex items-center justify-center">4</span>
                    <h3 className="font-extrabold text-emerald-900">Documents &amp; Verifications</h3>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-[10px] font-bold text-emerald-700">
                    {Object.keys(staffDocs).length} / {STAFF_DOC_SLOTS.length} Uploaded
                  </span>
                </div>
                <div className="p-3.5 space-y-3">
                  <div className="grid grid-cols-2 gap-2 pb-2.5 border-b border-slate-100">
                    <input inputMode="numeric" maxLength={14} placeholder="Aadhaar No. (XXXX XXXX XXXX)" value={staffForm.aadhaar_number} onChange={(e) => setStaffForm({ ...staffForm, aadhaar_number: formatAadhaarInput(e.target.value) })} className="rounded-lg border border-slate-200 px-2.5 py-2 font-mono text-[11px]" />
                    <input maxLength={10} placeholder="PAN No. (ABCDE1234F)" value={staffForm.pan_number} onChange={(e) => setStaffForm({ ...staffForm, pan_number: formatPanInput(e.target.value) })} className="rounded-lg border border-slate-200 px-2.5 py-2 font-mono text-[11px] uppercase" />
                    <input placeholder="Driving License No." value={staffForm.dl_number} onChange={(e) => setStaffForm({ ...staffForm, dl_number: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })} className="rounded-lg border border-slate-200 px-2.5 py-2 font-mono text-[11px] uppercase" />
                    <select value={staffForm.police_verification_status} onChange={(e) => setStaffForm({ ...staffForm, police_verification_status: e.target.value })} className="rounded-lg border border-slate-200 px-2.5 py-2 text-[11px]">
                      <option>Pending</option><option>Submitted</option><option>Verified</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {STAFF_DOC_SLOTS.map((slot) => {
                      const uploaded = staffDocs[slot.key];
                      const maxMb = slot.hint.includes('2MB') ? 2 : 5;
                      return (
                        <DocumentUploadBox
                          key={slot.key}
                          label={slot.label}
                          accept={slot.accept}
                          category={`staff/${slot.key}`}
                          maxSizeMb={maxMb}
                          optional={true}
                          initialPath={uploaded?.path || ''}
                          onUploadComplete={(result) => {
                            if (!result) {
                              setStaffDocs((prev) => {
                                const next = { ...prev };
                                delete next[slot.key];
                                return next;
                              });
                              return;
                            }
                            setStaffDocs((prev) => ({
                              ...prev,
                              [slot.key]: { path: result.storagePath, name: result.fileName, url: result.signedUrl || result.url || '', status: 'Uploaded' },
                            }));
                          }}
                        />
                      );
                    })}
                  </div>
                  <div className="rounded-xl bg-emerald-50/50 border border-emerald-100 px-3 py-2 text-[10px] text-emerald-900">
                    All documents are stored in the private <code>customer-documents</code> Storage bucket with short-lived signed URLs, WebP auto-compression, live upload progress &amp; retry.
                  </div>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Staff Profile Overview Modal (Live Photo + Clickable Docs + Activity Summary) */}
      {previewStaff && (() => {
        const m = (previewStaff.profile_meta || {}) as Record<string, any>;
        const addr = (m.address || {}) as Record<string, any>;
        const ver = (m.verifications || {}) as Record<string, any>;
        const docs = (m.documents || {}) as Record<string, { name?: string; path?: string; url?: string; status?: string }>;
        const profilePhotoUrl = previewDocUrls.profile_photo || docs.profile_photo?.url || '';
        const nameLow = String(previewStaff.full_name || '').trim().toLowerCase();
        const myAttendance = attendance.filter((a) => String(a.staff_name || '').trim().toLowerCase() === nameLow);
        const presentDays = myAttendance.filter((a) => String(a.status || '').toLowerCase() === 'present').length;
        const leaveDays = myAttendance.filter((a) => ['absent', 'leave', 'half_day'].includes(String(a.status || '').toLowerCase())).length;
        const mySalaries = salaries.filter((s) => String(s.staff_name || '').trim().toLowerCase() === nameLow);
        const latestSalary = mySalaries[0] || null;
        const myTasks = tasks.filter((t) => String(t.assigned_to || '').trim().toLowerCase() === nameLow);
        const doneTasks = myTasks.filter((t) => String(t.status || '').toLowerCase() === 'completed').length;
        return (
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">Profile Overview</h2>
                  <p className="text-slate-500">Detailed staff information, activity &amp; verification status</p>
                </div>
                <button type="button" onClick={() => setPreviewStaff(null)} className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="rounded-2xl bg-gradient-to-r from-cyan-50 via-blue-50 to-emerald-50 border border-slate-200 p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-6 flex items-center gap-3">
                  <div className="h-16 w-16 rounded-full bg-white border-2 border-emerald-200 text-indigo-800 font-black text-xl flex items-center justify-center shrink-0 overflow-hidden">
                    {profilePhotoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={profilePhotoUrl} alt={previewStaff.full_name || 'Staff'} className="h-full w-full object-cover" />
                    ) : (
                      (previewStaff.full_name || 'S').charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-lg font-extrabold text-slate-900 truncate">{previewStaff.full_name}</span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                        {previewStaff.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 font-mono">ID: {String(previewStaff.id).slice(0, 12)}</p>
                    <span className="inline-block mt-1 px-2 py-0.5 rounded bg-violet-100 text-violet-800 text-[10px] font-bold uppercase">{m.role_code || 'staff'}</span>
                  </div>
                </div>
                <div className="md:col-span-6 grid grid-cols-2 gap-3 text-[11px]">
                  <div><p className="font-bold text-slate-900">{previewStaff.phone || '—'}</p><p className="text-slate-500">Mobile</p></div>
                  <div><p className="font-bold text-slate-900 truncate">{previewStaff.email || '—'}</p><p className="text-slate-500">Email</p></div>
                  <div><p className="font-bold text-slate-900">{m.joining_date || '—'}</p><p className="text-slate-500">Date of Joining</p></div>
                  <div><p className="font-bold text-slate-900 font-mono">{maskTail(ver.pan_number, 4)}</p><p className="text-slate-500">PAN (masked)</p></div>
                </div>
              </div>

              {/* Staff Activity & Performance Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
                <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3">
                  <p className="font-extrabold text-blue-900">Attendance</p>
                  <p className="mt-1 font-bold text-slate-900">{presentDays} Present &bull; {leaveDays} Leave / Absent</p>
                  <p className="text-[10px] text-slate-500">Total records: {myAttendance.length}</p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
                  <p className="font-extrabold text-emerald-900">Latest Salary</p>
                  {latestSalary ? (
                    <>
                      <p className="mt-1 font-bold text-slate-900">
                        ₹ {Number(latestSalary.final_payable || 0).toLocaleString('en-IN')} ({latestSalary.payment_status || 'Pending'})
                      </p>
                      <p className="text-[10px] text-slate-500">{latestSalary.salary_month} • Incentive +₹{Number(latestSalary.incentive || 0)}</p>
                    </>
                  ) : (
                    <p className="mt-1 text-slate-500">No payroll record yet</p>
                  )}
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3">
                  <p className="font-extrabold text-amber-900">Tasks &amp; Work</p>
                  <p className="mt-1 font-bold text-slate-900">{doneTasks} / {myTasks.length} Completed</p>
                  <p className="text-[10px] text-slate-500">Pending: {Math.max(0, myTasks.length - doneTasks)}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-2xl border border-slate-200 p-4 space-y-1.5">
                  <h3 className="font-extrabold text-blue-900 mb-2">Personal Information</h3>
                  <div className="flex justify-between"><span className="text-slate-500">Username</span><span className="font-semibold">{m.username || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Aadhaar (masked)</span><span className="font-mono font-semibold">{maskTail(ver.aadhaar_number, 4)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Gender / Blood</span><span className="font-semibold">{m.gender || '—'} / {m.blood_group || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">DOB / Marital</span><span className="font-semibold">{m.dob || '—'} / {m.marital_status || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Languages</span><span className="font-semibold">{m.languages || '—'}</span></div>
                </div>
                <div className="rounded-2xl border border-slate-200 p-4 space-y-1.5">
                  <h3 className="font-extrabold text-emerald-900 mb-2">Job &amp; Address</h3>
                  <div className="flex justify-between"><span className="text-slate-500">Department</span><span className="font-semibold">{m.department || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Designation</span><span className="font-semibold">{m.designation || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Address</span><span className="font-semibold text-right">{[addr.line1, addr.city, addr.state, addr.pincode].filter(Boolean).join(', ') || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Police Verif.</span><span className="font-semibold">{ver.police_verification_status || 'Pending'}</span></div>
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 p-4">
                <h3 className="font-extrabold text-amber-900 mb-2">Uploaded Documents ({Object.keys(docs).length}/9)</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {STAFF_DOC_SLOTS.map((slot) => {
                    const docUrl = previewDocUrls[slot.key] || docs[slot.key]?.url || '';
                    return (
                      <div key={slot.key} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100 text-[10px]">
                        <span className="font-semibold truncate">{slot.label}</span>
                        {docs[slot.key] ? (
                          docUrl ? (
                            <a href={docUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-blue-700 hover:underline whitespace-nowrap">
                              View ✓
                            </a>
                          ) : (
                            <span className="font-bold text-emerald-700 whitespace-nowrap">Uploaded</span>
                          )
                        ) : (
                          <span className="font-bold text-amber-600 whitespace-nowrap">Pending</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

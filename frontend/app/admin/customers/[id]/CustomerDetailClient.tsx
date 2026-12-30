'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { showCrmToast } from '@/components/admin/CrmToast';
import AdminFileDropzone from '@/components/admin/AdminFileDropzone';

export default function CustomerDetailClient({
  customer,
  notes,
  documents = [],
}: {
  customer: any;
  notes: any[];
  documents?: any[];
}) {
  const router = useRouter();
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    full_name: customer.full_name || '',
    phone: customer.phone || '',
    email: customer.email || '',
    customer_type: customer.customer_type || 'retail',
  });
  const [docType, setDocType] = useState('Aadhaar Card');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docList, setDocList] = useState<any[]>(documents);
  const [docMsg, setDocMsg] = useState<string | null>(null);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch('/api/admin/customers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: customer.id, ...profileForm }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showCrmToast(json.message || 'Error While Saving', 'error');
        return;
      }
      showCrmToast('Updated Successfully', 'success');
      setEditingProfile(false);
      router.refresh();
    } catch {
      showCrmToast('Error While Saving', 'error');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!note.trim()) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/customers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: customer.id, note }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showCrmToast(json.message || 'Error While Saving', 'error');
        return;
      }
      showCrmToast('Saved Successfully', 'success');
      setNote('');
      router.refresh();
    } catch {
      showCrmToast('Error While Saving', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <h2 className="font-bold text-slate-900">Customer Profile &amp; Notes</h2>
        <button
          type="button"
          onClick={() => setEditingProfile((p) => !p)}
          className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-blue-700 text-xs font-bold"
        >
          {editingProfile ? 'Cancel Edit' : 'Edit Profile'}
        </button>
      </div>
      {editingProfile && (
        <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
          <input
            required
            placeholder="Full Name *"
            value={profileForm.full_name}
            onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
            className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
          />
          <input
            required
            placeholder="Phone *"
            value={profileForm.phone}
            onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
            className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
          />
          <input
            type="email"
            placeholder="Email"
            value={profileForm.email}
            onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
            className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
          />
          <div className="flex gap-2">
            <select
              value={profileForm.customer_type}
              onChange={(e) => setProfileForm({ ...profileForm, customer_type: e.target.value })}
              className="flex-1 px-2 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="retail">Retail</option>
              <option value="corporate">Corporate</option>
              <option value="agent">Travel Agent</option>
            </select>
            <button
              type="submit"
              disabled={savingProfile}
              className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-50"
            >
              {savingProfile ? 'Saving...' : 'Update'}
            </button>
          </div>
        </form>
      )}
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

      {/* Customer Documents Upload & Verification */}
      <div className="border-t border-slate-200 pt-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900">Customer Documents (Aadhaar / ID / Other)</h3>
            <p className="text-xs text-slate-500">Upload private documents (JPG, PNG, PDF up to 5MB) and verify or reject.</p>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
            {docList.length} Document(s)
          </span>
        </div>
        {docMsg && <p className="text-xs font-semibold text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg">{docMsg}</p>}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={docType}
            onChange={(e) => setDocType(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
          >
            <option value="Aadhaar Card (Front)">Aadhaar Card (Front)</option>
            <option value="Aadhaar Card (Back)">Aadhaar Card (Back)</option>
            <option value="PAN Card">PAN Card</option>
            <option value="Passport (Front)">Passport (Front)</option>
            <option value="Passport (Back)">Passport (Back)</option>
            <option value="Driving Licence (Front)">Driving Licence (Front)</option>
            <option value="Driving Licence (Back)">Driving Licence (Back)</option>
            <option value="Voter ID (Front)">Voter ID (Front)</option>
            <option value="Voter ID (Back)">Voter ID (Back)</option>
            <option value="Other">Other</option>
          </select>
          <div className="w-full">
            <AdminFileDropzone
              accept=".jpg,.jpeg,.png,.pdf"
              formats={['JPG', 'PNG', 'PDF']}
              compact
              subtitle="Customer document (max 5MB)"
              fileName={docFile?.name}
              fileMeta={docFile ? `${Math.max(1, Math.round(docFile.size / 1024))} KB • Click Upload Document below` : undefined}
              onFilesSelected={(files) => setDocFile(files[0] || null)}
              onRemove={() => setDocFile(null)}
            />
          </div>
          <button
            type="button"
            onClick={async () => {
              if (!docFile) {
                setDocMsg('Please select a JPG, PNG, or PDF file first.');
                return;
              }
              try {
                const fd = new FormData();
                fd.append('file', docFile);
                fd.append('category', 'customer-docs');
                const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
                const d = await res.json();
                const fileUrl = String(d.url || d.signedUrl || '');
                if (!res.ok || !fileUrl) {
                  const err = d.message || 'Upload failed';
                  setDocMsg(err);
                  showCrmToast(err, 'error');
                  return;
                }
                setDocList((prev) => [
                  {
                    id: d.storagePath || `up-${Date.now()}`,
                    document_type: docType,
                    file_name: docFile.name,
                    file_url: fileUrl,
                    is_verified: false,
                    created_at: new Date().toISOString(),
                  },
                  ...prev,
                ]);
                setDocFile(null);
                const okMsg = `Uploaded ${docType} (${docFile.name}) to private storage.`;
                setDocMsg(okMsg);
                showCrmToast('Saved Successfully', 'success');
              } catch {
                setDocMsg('Error uploading document.');
                showCrmToast('Error While Saving', 'error');
              }
            }}
            className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
          >
            + Upload Document
          </button>
        </div>
        {docList.length === 0 ? (
          <p className="text-xs text-slate-500">No documents uploaded yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {docList.map((doc: any) => (
              <div key={doc.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900 uppercase">{doc.document_type || 'Document'}</div>
                  <div className="text-[11px] text-slate-500">
                    {doc.file_name ? `${doc.file_name} • ` : ''}
                    {new Date(doc.created_at).toLocaleDateString('en-IN')}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      doc.is_verified ? 'bg-emerald-100 text-emerald-800' : doc.rejected ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {doc.is_verified ? 'Verified' : doc.rejected ? 'Rejected' : 'Pending'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDocList((prev) =>
                        prev.map((d) => (d.id === doc.id ? { ...d, is_verified: true, rejected: false } : d))
                      )
                    }
                    className="px-2 py-1 rounded bg-emerald-600 text-white font-bold text-[10px]"
                  >
                    Verify
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDocList((prev) =>
                        prev.map((d) => (d.id === doc.id ? { ...d, is_verified: false, rejected: true } : d))
                      )
                    }
                    className="px-2 py-1 rounded bg-rose-600 text-white font-bold text-[10px]"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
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

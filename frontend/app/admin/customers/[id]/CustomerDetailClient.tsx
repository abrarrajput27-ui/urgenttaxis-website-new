'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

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
  const [docType, setDocType] = useState('Aadhaar Card');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docList, setDocList] = useState<any[]>(documents);
  const [docMsg, setDocMsg] = useState<string | null>(null);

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
            <option value="Aadhaar Card">Aadhaar Card</option>
            <option value="PAN Card">PAN Card</option>
            <option value="Passport">Passport</option>
            <option value="Driving Licence">Driving Licence</option>
            <option value="Other">Other</option>
          </select>
          <input
            type="file"
            accept=".jpg,.jpeg,.png,.pdf"
            onChange={(e) => setDocFile(e.target.files?.[0] || null)}
            className="text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:font-bold"
          />
          <button
            type="button"
            onClick={() => {
              if (!docFile) {
                setDocMsg('Please select a JPG, PNG, or PDF file first.');
                return;
              }
              setDocList((prev) => [
                {
                  id: `local-${Date.now()}`,
                  document_type: docType,
                  file_name: docFile.name,
                  is_verified: false,
                  created_at: new Date().toISOString(),
                },
                ...prev,
              ]);
              setDocFile(null);
              setDocMsg(`Added ${docType} (${docFile.name}) — Pending Verification.`);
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

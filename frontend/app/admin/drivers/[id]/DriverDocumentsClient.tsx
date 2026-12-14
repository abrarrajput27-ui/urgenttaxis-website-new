'use client';

import { useState } from 'react';

const EXPIRY_DOC_TYPES = ['Driving Licence', 'Police Verification'];

export default function DriverDocumentsClient({ initialDocs }: { initialDocs: any[] }) {
  const [docs, setDocs] = useState<any[]>(initialDocs);
  const [docType, setDocType] = useState('Driving Licence');
  const [expiryDate, setExpiryDate] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const needsExpiry = EXPIRY_DOC_TYPES.includes(docType);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">
            Driver Documents (Aadhaar, Driving Licence, PAN, Selfie)
          </h2>
          <p className="text-xs text-slate-500">
            Upload driver KYC documents (JPG, PNG, PDF) with expiry date for Driving Licence &amp; Police Verification.
          </p>
        </div>
        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
          {docs.length} Document(s)
        </span>
      </div>

      {msg && <p className="text-xs font-semibold text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg">{msg}</p>}

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select
          value={docType}
          onChange={(e) => setDocType(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
        >
          <option value="Driving Licence">Driving Licence</option>
          <option value="Aadhaar Card">Aadhaar Card</option>
          <option value="PAN Card">PAN Card</option>
          <option value="Driver Selfie">Driver Selfie</option>
          <option value="Police Verification">Police Verification</option>
          <option value="Other">Other</option>
        </select>

        {needsExpiry && (
          <input
            type="date"
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
            title="Expiry Date"
            className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
          />
        )}

        <input
          type="file"
          accept=".jpg,.jpeg,.png,.pdf"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
          className="text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:font-bold"
        />

        <button
          type="button"
          onClick={() => {
            if (!file) {
              setMsg('Please select a JPG, PNG, or PDF file first.');
              return;
            }
            if (needsExpiry && !expiryDate) {
              setMsg(`Please enter Expiry Date for ${docType}.`);
              return;
            }
            setDocs((prev) => [
              {
                id: `local-${Date.now()}`,
                document_type: docType,
                expiry_date: needsExpiry ? expiryDate : null,
                file_name: file.name,
                is_verified: false,
              },
              ...prev,
            ]);
            setFile(null);
            setExpiryDate('');
            setMsg(`Added ${docType} (${file.name}) — Pending Verification.`);
          }}
          className="px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold"
        >
          + Upload Document
        </button>
      </div>

      {docs.length === 0 ? (
        <p className="text-xs text-slate-500">No driver documents uploaded yet.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          {docs.map((doc: any) => (
            <div key={doc.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-2">
              <div>
                <div className="font-bold text-slate-900 uppercase">{doc.document_type || 'Document'}</div>
                <div className="text-[11px] text-slate-500">
                  {doc.file_name ? `${doc.file_name} • ` : ''}
                  {doc.expiry_date ? `Expiry: ${new Date(doc.expiry_date).toLocaleDateString('en-IN')}` : 'No Expiry'}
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
                    setDocs((prev) => prev.map((d) => (d.id === doc.id ? { ...d, is_verified: true, rejected: false } : d)))
                  }
                  className="px-2 py-1 rounded bg-emerald-600 text-white font-bold text-[10px]"
                >
                  Verify
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDocs((prev) => prev.map((d) => (d.id === doc.id ? { ...d, is_verified: false, rejected: true } : d)))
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
  );
}

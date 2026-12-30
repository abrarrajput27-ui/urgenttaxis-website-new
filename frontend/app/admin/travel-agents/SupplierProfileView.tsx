'use client';

import { useState } from 'react';
import ModernDatePicker from '@/components/admin/ModernDatePicker';
import {
  ArrowLeft,
  Phone,
  Mail,
  MessageCircle,
  MapPin,
  Edit3,
  Plus,
  Star,
  Calendar,
  FileText,
  CarFront,
  Send,
} from 'lucide-react';
import {
  SUPPLIER_STATUS_META,
  buildWaLinkFromDigits,
  formatDateTimeLabel,
  totalFleetCount,
  type AgentQuote,
  type CommLogEntry,
  type SupplierStatus,
  type TravelAgent,
} from './types';

type ProfileTab = 'overview' | 'fleet' | 'rates' | 'docs' | 'comm' | 'quotes';

interface SupplierProfileViewProps {
  agent: TravelAgent;
  quotes: AgentQuote[];
  onBack: () => void;
  onEdit: () => void;
  onCreateQuote: () => void;
  onUpdated: () => Promise<void> | void;
}

export default function SupplierProfileView({
  agent,
  quotes,
  onBack,
  onEdit,
  onCreateQuote,
  onUpdated,
}: SupplierProfileViewProps) {
  const [tab, setTab] = useState<ProfileTab>('overview');
  const [status, setStatus] = useState<SupplierStatus>(agent.supplier_status || 'new');
  const [followup, setFollowup] = useState(agent.next_followup_at || '');
  const [commNote, setCommNote] = useState('');
  const [commChannel, setCommChannel] = useState<CommLogEntry['channel']>('Call');
  const [saving, setSaving] = useState(false);

  const agentQuotes = quotes.filter((q) => q.agent_id === agent.id);
  const statusMeta = SUPPLIER_STATUS_META[status] || SUPPLIER_STATUS_META.new;
  const waHref = agent.whatsapp ? buildWaLinkFromDigits(agent.whatsapp) : '';

  const saveQuickField = async (patch: Record<string, any>) => {
    setSaving(true);
    try {
      await fetch('/api/admin/travel-agents', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'agent', id: agent.id, ...patch }),
      });
      await onUpdated();
    } finally {
      setSaving(false);
    }
  };

  const addCommEntry = async () => {
    if (!commNote.trim()) return;
    const entry: CommLogEntry = {
      id: `cm_${Date.now()}`,
      channel: commChannel,
      summary: commNote.trim(),
      created_at: new Date().toISOString(),
    };
    const nextLog = [entry, ...(agent.comm_log || [])];
    await saveQuickField({ comm_log: nextLog });
    setCommNote('');
  };

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:underline cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Travel Agents
      </button>

      {/* Top Profile Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-blue-700 to-emerald-500 text-white font-black text-xl flex items-center justify-center shrink-0">
              {(agent.name || 'A').charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-extrabold text-slate-900">{agent.name}</h2>
                <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${statusMeta.cls}`}>
                  {statusMeta.label}
                </span>
                <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                  agent.verification_status === 'verified'
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : 'bg-slate-100 text-slate-600 border-slate-300'
                }`}>
                  {agent.verification_status === 'verified' ? '✓ Verified' : 'Unverified'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {agent.business_category || 'Tour & Travels'} &bull; {agent.city || agent.location}{agent.state ? `, ${agent.state}` : ''}
              </p>
              <div className="flex flex-wrap gap-1.5 mt-2">
                <a href={`tel:${agent.phone}`} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">
                  <Phone className="w-3.5 h-3.5" /> Call
                </a>
                {waHref && (
                  <a href={waHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-xs font-bold">
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                  </a>
                )}
                {agent.email && (
                  <a href={`mailto:${agent.email}`} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold">
                    <Mail className="w-3.5 h-3.5" /> Email
                  </a>
                )}
                {agent.maps_link && (
                  <a href={agent.maps_link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold">
                    <MapPin className="w-3.5 h-3.5" /> Open Map
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onEdit} className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer">
              <Edit3 className="w-3.5 h-3.5" /> Edit Agent
            </button>
            <button type="button" onClick={onCreateQuote} className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer">
              <Send className="w-3.5 h-3.5" /> Create Quote
            </button>
          </div>
        </div>

        {/* Quick Info Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-3 border-t border-slate-100 text-xs">
          <div><div className="text-[10px] font-bold uppercase text-slate-400">Primary Mobile</div><div className="font-mono font-bold text-slate-800">{agent.phone || '—'}</div></div>
          <div><div className="text-[10px] font-bold uppercase text-slate-400">WhatsApp</div><div className="font-mono font-bold text-emerald-700">{agent.whatsapp || 'Not set'}</div></div>
          <div><div className="text-[10px] font-bold uppercase text-slate-400">Email</div><div className="truncate font-semibold text-slate-700">{agent.email || '—'}</div></div>
          <div><div className="text-[10px] font-bold uppercase text-slate-400">GST No.</div><div className="font-mono font-bold text-slate-700">{agent.gst_number || '—'}</div></div>
          <div><div className="text-[10px] font-bold uppercase text-slate-400">Fleet Size</div><div className="font-extrabold text-blue-700">{totalFleetCount(agent)} Vehicles</div></div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'overview', label: 'Overview' },
          { id: 'fleet', label: `Fleet & Vehicles (${(agent.fleet || []).length})` },
          { id: 'rates', label: `Rate Cards (${(agent.rate_cards || []).length})` },
          { id: 'docs', label: `Documents (${(agent.documents || []).length})` },
          { id: 'comm', label: `Communication (${(agent.comm_log || []).length})` },
          { id: 'quotes', label: `Quote History (${agentQuotes.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as ProfileTab)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
              tab === t.id ? 'bg-blue-700 text-white border-blue-700' : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
          {tab === 'overview' && (
            <div className="space-y-3">
              <div><strong>Address:</strong> {agent.address || '—'} {agent.pin_code ? `(${agent.pin_code})` : ''}</div>
              <div><strong>Service Areas:</strong> {agent.service_areas || '—'}</div>
              <div><strong>Vehicle Types:</strong> {agent.vehicle_types || '—'}</div>
              <div><strong>Published Rate:</strong> {agent.published_rate || '—'}</div>
              <div><strong>Payment Terms:</strong> {agent.payment_terms || '—'}</div>
              {agent.source_url && (
                <div><strong>Source URL:</strong> <a href={agent.source_url} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline break-all">{agent.source_url}</a></div>
              )}
              {agent.notes && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 whitespace-pre-wrap">{agent.notes}</div>
              )}
            </div>
          )}

          {tab === 'fleet' && (
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <h3 className="font-extrabold text-slate-900 flex items-center gap-1.5"><CarFront className="w-4 h-4 text-blue-600" /> Fleet Inventory</h3>
                <button type="button" onClick={onEdit} className="text-blue-700 font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"><Plus className="w-3.5 h-3.5" /> Add Vehicle</button>
              </div>
              {(agent.fleet || []).length === 0 ? (
                <p className="text-slate-500 py-4 text-center">No structured vehicles added yet. Summary: {agent.vehicle_types || '—'}</p>
              ) : (agent.fleet || []).map((f) => (
                <div key={f.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex justify-between items-center">
                  <div>
                    <div className="font-bold text-slate-900">{f.vehicle_category} {f.vehicle_model ? `(${f.vehicle_model})` : ''}</div>
                    <div className="text-[11px] text-slate-600">{f.seating_capacity} &bull; {f.ac_type} &bull; {f.ownership_type} {f.reg_number ? `• ${f.reg_number}` : ''}</div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 font-black text-emerald-800">Qty: {f.count}</span>
                </div>
              ))}
            </div>
          )}

          {tab === 'rates' && (
            <div className="space-y-2">
              <h3 className="font-extrabold text-slate-900">Historical Rate Cards &amp; Route Rates</h3>
              {(agent.rate_cards || []).length === 0 && (agent.routes || []).length === 0 ? (
                <p className="text-slate-500 py-4 text-center">No rate cards recorded yet.</p>
              ) : (
                <>
                  {(agent.rate_cards || []).map((rc) => (
                    <div key={rc.id} className="p-3 rounded-xl border border-indigo-200 bg-indigo-50/40 flex flex-wrap justify-between gap-2">
                      <div>
                        <div className="font-bold text-indigo-950">{rc.vehicle_category}</div>
                        <div className="text-[11px] text-slate-600">Min {rc.min_km_per_day || '—'} km/day &bull; Allow ₹{rc.driver_allowance || 0} &bull; Halt ₹{rc.night_halt || 0} &bull; {rc.gst || 'GST Extra'}</div>
                      </div>
                      <div className="font-black text-indigo-800 text-sm">
                        {rc.per_km_rate ? `₹${rc.per_km_rate}/km` : ''} {rc.per_day_rate ? `₹${rc.per_day_rate}/day` : ''}
                      </div>
                    </div>
                  ))}
                  {(agent.routes || []).map((rt) => (
                    <div key={rt.key} className="p-2.5 rounded-xl border border-slate-200 flex justify-between items-center">
                      <div><strong>{rt.route}</strong> <span className="text-slate-500">({rt.vehicle_type})</span></div>
                      <span className="font-black text-slate-900">₹{Number(rt.rate).toLocaleString('en-IN')}</span>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}

          {tab === 'docs' && (
            <div className="space-y-2">
              <h3 className="font-extrabold text-slate-900 flex items-center gap-1.5"><FileText className="w-4 h-4 text-blue-600" /> Documents</h3>
              {(agent.documents || []).length === 0 ? (
                <p className="text-slate-500 py-4 text-center">No documents attached yet.</p>
              ) : (agent.documents || []).map((d) => (
                <div key={d.id} className="p-2.5 rounded-xl border border-slate-200 flex justify-between items-center">
                  <div><strong>{d.title}</strong> <span className="text-slate-500">({d.doc_type})</span></div>
                  <a href={d.url} target="_blank" rel="noopener noreferrer" className="text-blue-700 font-bold underline">View</a>
                </div>
              ))}
            </div>
          )}

          {tab === 'comm' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <select value={commChannel} onChange={(e) => setCommChannel(e.target.value as CommLogEntry['channel'])} className="px-2.5 py-2 border border-slate-300 rounded-xl bg-white">
                  <option>Call</option>
                  <option>WhatsApp</option>
                  <option>Email</option>
                  <option>Note</option>
                </select>
                <input placeholder="Add call note / follow-up update..." value={commNote} onChange={(e) => setCommNote(e.target.value)} className="flex-1 min-w-[200px] px-3 py-2 border border-slate-300 rounded-xl" />
                <button type="button" disabled={saving} onClick={() => void addCommEntry()} className="px-4 py-2 rounded-xl bg-blue-700 text-white font-bold cursor-pointer">
                  Log Note
                </button>
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {(agent.comm_log || []).length === 0 ? (
                  <p className="p-4 text-center text-slate-500">No communication entries yet.</p>
                ) : (agent.comm_log || []).map((c) => (
                  <div key={c.id} className="p-2.5">
                    <div className="flex justify-between text-[10px] font-bold text-slate-500">
                      <span className="text-blue-700">{c.channel}</span>
                      <span>{formatDateTimeLabel(c.created_at)}</span>
                    </div>
                    <div className="text-slate-800 mt-0.5">{c.summary}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'quotes' && (
            <div className="space-y-2">
              {agentQuotes.length === 0 ? (
                <p className="text-slate-500 py-4 text-center">No route quotes sent to this supplier yet.</p>
              ) : agentQuotes.map((q) => (
                <div key={q.id} className="p-3 rounded-xl border border-slate-200 flex flex-wrap justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">{q.route}</div>
                    <div className="text-[11px] text-slate-500">{formatDateTimeLabel(q.pickup_datetime)} &bull; {q.vehicle_type}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-black text-slate-900">{q.quoted_rate ? `₹${Number(q.quoted_rate).toLocaleString('en-IN')}` : 'Pending'}</div>
                    <div className="text-[10px] uppercase font-bold text-blue-700">{q.status.replace('_', ' ')}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Side Panel: Status, Rating & Next Follow-Up */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
          <h3 className="font-extrabold text-slate-900">Supplier Status &amp; Follow-up</h3>
          <select
            value={status}
            onChange={(e) => {
              const s = e.target.value as SupplierStatus;
              setStatus(s);
              void saveQuickField({ supplier_status: s });
            }}
            className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white font-bold"
          >
            {Object.entries(SUPPLIER_STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>

          <div className="flex items-center gap-1 pt-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" onClick={() => void saveQuickField({ rating: n })} className="cursor-pointer">
                <Star className={`w-4 h-4 ${n <= (agent.rating || 0) ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
              </button>
            ))}
            <span className="text-[11px] font-bold text-slate-600 ml-1">{agent.rating || 0}/5</span>
          </div>

          <div className="space-y-1 pt-2 border-t border-slate-100">
            <div className="font-bold text-slate-700 flex items-center gap-1"><Calendar className="w-3.5 h-3.5 text-blue-600" /> Next Follow-up Date</div>
            <div className="flex gap-1.5">
              <div className="flex-1">
                <ModernDatePicker value={followup} onChange={setFollowup} placeholder="Follow-up Date" />
              </div>
              <button type="button" onClick={() => void saveQuickField({ next_followup_at: followup })} className="px-3 py-1.5 rounded-xl bg-blue-700 text-white font-bold cursor-pointer">
                Set
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void saveQuickField({ supplier_status: status === 'inactive' ? 'active' : 'inactive' })}
            className="w-full py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold cursor-pointer"
          >
            {status === 'inactive' ? 'Re-Activate Supplier' : 'Deactivate Supplier'}
          </button>
        </div>
      </div>
    </div>
  );
}

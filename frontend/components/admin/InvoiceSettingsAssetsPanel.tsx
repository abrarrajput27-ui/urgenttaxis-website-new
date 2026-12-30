'use client';

import { useEffect, useState } from 'react';
import { Image as ImageIcon, Save } from 'lucide-react';
import { PARTNER_LOGO_PRESETS } from '@/lib/crm/calculations';
import { showCrmToast } from './CrmToast';
import AdminFileDropzone from './AdminFileDropzone';

interface PartnerLogoItem {
  name: string;
  url: string;
}

interface AssetSettings {
  business_logo_url: string;
  header_banner_url: string;
  comfortable_rides_url: string;
  stamp_url: string;
  signature_url: string;
  footer_image_url: string;
  sas_code: string;
  terms_text: string;
  partner_logos: PartnerLogoItem[];
}

const DEFAULT_ASSETS: AssetSettings = {
  business_logo_url: '/images/urgent-taxis-invoice-logo.jpg',
  header_banner_url: '',
  comfortable_rides_url: '',
  stamp_url: '',
  signature_url: '',
  footer_image_url: '',
  sas_code: '',
  terms_text: '',
  partner_logos: PARTNER_LOGO_PRESETS.map((name) => ({ name, url: '' })),
};

/**
 * Persistent Invoice & Quotation Settings & Asset Manager.
 * Strictly stores backend configuration & previews WITHOUT changing the locked Invoice/Quotation layout.
 */
export default function InvoiceSettingsAssetsPanel() {
  const [settings, setSettings] = useState<AssetSettings>(DEFAULT_ASSETS);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/admin/crm/settings-assets');
        const data = await res.json();
        const saved = data.settings?.invoice_quotation_assets;
        if (saved && typeof saved === 'object') {
          setSettings({ ...DEFAULT_ASSETS, ...saved });
        }
      } catch {
        /* ignore */
      }
    })();
  }, []);

  const uploadFile = async (file: File, onUrl: (url: string) => void) => {
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'invoice-assets');
      const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
      const data = await res.json();
      const url = data.url || data.signedUrl || data.publicUrl || data.data?.url;
      if (!res.ok || !url) {
        showCrmToast(data.message || 'Error While Saving', 'error');
        return;
      }
      onUrl(url);
      showCrmToast('Uploaded — click Save Settings to persist', 'success');
    } catch {
      showCrmToast('Error While Saving', 'error');
    }
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/crm/settings-assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          setting_key: 'invoice_quotation_assets',
          setting_value: settings,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showCrmToast(data.message || 'Error While Saving', 'error');
        return;
      }
      showCrmToast('Settings Updated Successfully', 'success');
    } catch {
      showCrmToast('Error While Saving', 'error');
    } finally {
      setSaving(false);
    }
  };

  const assetFields: Array<{ key: keyof AssetSettings; label: string }> = [
    { key: 'business_logo_url', label: 'Business Logo' },
    { key: 'header_banner_url', label: 'Header Banner Image' },
    { key: 'comfortable_rides_url', label: 'Comfortable Rides / Memorable Journeys Image' },
    { key: 'stamp_url', label: 'Company Stamp' },
    { key: 'signature_url', label: 'Authorized Signature' },
    { key: 'footer_image_url', label: 'Footer Image (Optional)' },
  ];

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-blue-600" />
            Invoice &amp; Quotation Settings &amp; Persistent Assets
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Instant preview &amp; permanent database save. Existing Invoice &amp; Quotation visual layout remains 100% locked and unchanged.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs disabled:opacity-60"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        {assetFields.map(({ key, label }) => {
          const val = String(settings[key] || '');
          return (
            <div key={key} className="border border-slate-200 rounded-2xl p-3 space-y-2 bg-white">
              <AdminFileDropzone
                title={label}
                accept="image/*"
                formats={['PNG', 'JPG', 'WEBP', 'SVG']}
                compact
                subtitle="Drag & drop image or click to browse"
                previewUrl={val || undefined}
                uploadedUrl={val || undefined}
                fileName={val ? label : undefined}
                fileMeta={val ? 'Uploaded • Click or drop to replace' : undefined}
                onFilesSelected={(files) => {
                  const f = files[0];
                  if (f) void uploadFile(f, (url) => setSettings((p) => ({ ...p, [key]: url })));
                }}
                onRemove={() => setSettings((p) => ({ ...p, [key]: '' }))}
              />
              <input
                type="text"
                value={val}
                placeholder="Optional: paste image URL"
                onChange={(e) => setSettings((p) => ({ ...p, [key]: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[10px]"
              />
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <label className="space-y-1">
          <span className="font-bold text-slate-700">SAS / SAC Code</span>
          <input
            type="text"
            value={settings.sas_code}
            onChange={(e) => setSettings({ ...settings, sas_code: e.target.value })}
            placeholder="e.g. 996411"
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-bold"
          />
        </label>
        <label className="space-y-1">
          <span className="font-bold text-slate-700">Terms &amp; Conditions</span>
          <input
            type="text"
            value={settings.terms_text}
            onChange={(e) => setSettings({ ...settings, terms_text: e.target.value })}
            placeholder="Saved persistently for reference"
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
          />
        </label>
      </div>

      {/* Partner / Platform Trust Logos */}
      <div className="space-y-2 text-xs">
        <h4 className="font-bold text-slate-800">Partner / Platform Logos (Trust Section — No review count/rating)</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {settings.partner_logos.map((pl, idx) => (
            <div key={pl.name} className="flex items-center gap-2 border border-slate-200 rounded-lg p-2 bg-slate-50">
              <span className="w-24 font-bold text-slate-700 truncate">{pl.name}</span>
              <input
                type="text"
                value={pl.url}
                placeholder="Logo URL"
                onChange={(e) => {
                  const next = [...settings.partner_logos];
                  next[idx] = { ...next[idx], url: e.target.value };
                  setSettings({ ...settings, partner_logos: next });
                }}
                className="flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
              />
              {pl.url && <img src={pl.url} alt={pl.name} className="h-6 w-10 object-contain" />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

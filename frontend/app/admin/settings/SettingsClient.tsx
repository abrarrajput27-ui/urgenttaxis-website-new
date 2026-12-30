'use client';

import { useState } from 'react';
import Link from 'next/link';
import PaymentReceivingAccountsPanel from '@/components/admin/PaymentReceivingAccountsPanel';
import AdminTeamAccountsPanel from '@/components/admin/AdminTeamAccountsPanel';
import InvoiceSettingsAssetsPanel from '@/components/admin/InvoiceSettingsAssetsPanel';

type SettingsTab = 'general' | 'payments' | 'notifications' | 'seo';

export default function SettingsClient({ initialSettings }: { initialSettings: any[] }) {
  const [tab, setTab] = useState<SettingsTab>('general');

  const tabs: Array<{ key: SettingsTab; label: string }> = [
    { key: 'general', label: 'General' },
    { key: 'payments', label: 'Payment Gateways' },
    { key: 'notifications', label: 'Notifications / SMS' },
    { key: 'seo', label: 'SEO & Branding' },
  ];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">System Settings</h1>
          <p className="text-sm text-slate-600 mt-1">Configure global application variables, branding, and integrations.</p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/admin/settings/audit"
            className="bg-slate-100 hover:bg-slate-200 text-slate-900 px-4 py-2 rounded-lg text-sm font-bold shadow-sm"
          >
            View Audit Logs
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="md:col-span-1">
          <nav className="flex flex-col space-y-1">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`text-left px-4 py-3 rounded-lg transition-colors ${
                  tab === t.key
                    ? 'bg-white text-blue-700 font-bold border-l-4 border-blue-700 shadow-xs'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="md:col-span-3 space-y-6">
          <InvoiceSettingsAssetsPanel />
          {tab === 'general' && (
            <div className="space-y-6">
            <AdminTeamAccountsPanel />
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
              <div className="p-4 border-b border-slate-200 bg-slate-50">
                <h3 className="font-bold text-slate-900">General Configuration</h3>
              </div>
              <table className="w-full text-left border-collapse">
                <tbody className="divide-y divide-slate-200/70">
                  {initialSettings.length === 0 ? (
                    <tr>
                      <td className="p-6 text-sm text-slate-500 text-center">No system settings found.</td>
                    </tr>
                  ) : (
                    initialSettings.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50 transition-colors">
                        <td className="p-4 w-1/3">
                          <div className="font-bold text-slate-900 text-sm">
                            {String(s.setting_key || '').replace(/_/g, ' ').toUpperCase()}
                          </div>
                          <div className="text-xs text-slate-500 mt-1">{s.description || 'System constant'}</div>
                        </td>
                        <td className="p-4 text-sm font-mono text-slate-700">
                          {typeof s.setting_value === 'object' ? JSON.stringify(s.setting_value) : String(s.setting_value ?? '—')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            </div>
          )}

          {tab === 'payments' && (
            <>
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900">Payment Gateways (YouPI-PG &amp; 30/70 Split)</h3>
                  <p className="text-xs text-slate-500">30% online advance / 70% balance at trip completion.</p>
                </div>
                <Link href="/admin/payments" className="px-3 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-bold">
                  Open Payments
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="font-bold text-slate-700">Primary Gateway</div>
                  <div className="mt-1 font-extrabold text-emerald-700">YouPI-PG (Configured)</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="font-bold text-slate-700">Advance / Balance Policy</div>
                  <div className="mt-1 font-extrabold text-slate-900">30% Advance / 70% Balance</div>
                </div>
              </div>
            </div>
            <PaymentReceivingAccountsPanel />
          </>
          )}

          {tab === 'notifications' && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900">Notifications — Email (Resend) &amp; WhatsApp (WACRM)</h3>
                  <p className="text-xs text-slate-500">Independent dry-run controls for Email and WhatsApp templates.</p>
                </div>
                <Link href="/admin/whatsapp" className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">
                  Open WhatsApp Desk
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="font-bold text-slate-700">Email Provider</div>
                  <div className="mt-1 font-extrabold text-blue-700">Resend REST API (EMAIL_DRY_RUN=true)</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="font-bold text-slate-700">WhatsApp CRM</div>
                  <div className="mt-1 font-extrabold text-amber-700">WACRM (WHATSAPP_TEMPLATES_DRY_RUN=true)</div>
                </div>
              </div>
            </div>
          )}

          {tab === 'seo' && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900">SEO, Website CMS &amp; Branding</h3>
                  <p className="text-xs text-slate-500">Manage canonical domain, route pages, and fare configuration.</p>
                </div>
                <Link href="/admin/cms" className="px-3 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-bold">
                  Open SEO &amp; Website
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="font-bold text-slate-700">Canonical Domain</div>
                  <div className="mt-1 font-extrabold text-slate-900">https://urgenttaxis.com</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="font-bold text-slate-700">Brand Identity</div>
                  <div className="mt-1 font-extrabold text-emerald-700">Urgent Taxis (White / Blue / Green)</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

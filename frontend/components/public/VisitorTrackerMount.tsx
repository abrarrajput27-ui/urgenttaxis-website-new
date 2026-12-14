'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  getOrCreateVisitorSessionToken,
  getSavedConsentState,
  saveLocalConsentState,
  trackVisitorEvent,
} from '@/lib/visitor-intelligence/client';

export default function VisitorTrackerMount() {
  const pathname = usePathname();
  const [showPrefs, setShowPrefs] = useState(false);
  const [analyticsOk, setAnalyticsOk] = useState(true);
  const [emailOk, setEmailOk] = useState(false);
  const [waOk, setWaOk] = useState(false);
  const [saving, setSaving] = useState(false);

  const isPortalOrAdmin = pathname?.startsWith('/admin') || pathname?.startsWith('/driver');

  useEffect(() => {
    if (isPortalOrAdmin || !pathname) return;

    const sendEvents = () => {
      const isRoutePage =
        pathname.startsWith('/routes/') ||
        pathname.startsWith('/airport-transfers/') ||
        pathname.startsWith('/taxi-service/');

      trackVisitorEvent({
        eventName: isRoutePage ? 'route_view' : 'page_view',
        pagePath: pathname,
        routeSlug: isRoutePage ? pathname.split('/').filter(Boolean).pop() || null : null,
      });

      if (pathname === '/checkout') {
        trackVisitorEvent({ eventName: 'booking_started', pagePath: pathname });
      }
    };

    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const idleId = (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback(sendEvents, { timeout: 2500 });
      return () => (window as Window & { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(idleId);
    }
    const timer = setTimeout(sendEvents, 1200);
    return () => clearTimeout(timer);
  }, [pathname, isPortalOrAdmin]);

  if (isPortalOrAdmin) return null;

  const saveConsents = async () => {
    setSaving(true);
    try {
      const next = {
        analytics: analyticsOk,
        email_marketing: emailOk,
        whatsapp_marketing: waOk,
      };
      saveLocalConsentState(next);
      const sessionToken = getOrCreateVisitorSessionToken();
      await fetch('/api/public/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionToken,
          consents: next,
          consentSource: 'privacy_preferences_modal',
        }),
      });
      setShowPrefs(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          const saved = getSavedConsentState();
          if (typeof saved.analytics === 'boolean') setAnalyticsOk(saved.analytics);
          if (typeof saved.email_marketing === 'boolean') setEmailOk(saved.email_marketing);
          if (typeof saved.whatsapp_marketing === 'boolean') setWaOk(saved.whatsapp_marketing);
          setShowPrefs(true);
        }}
        className="fixed bottom-3 left-3 z-40 rounded-full border border-slate-300 bg-white/95 px-3 py-1.5 text-[11px] font-bold text-slate-700 shadow-sm backdrop-blur hover:bg-slate-50 print:hidden"
      >
        Privacy Preferences
      </button>

      {showPrefs && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-extrabold text-slate-900">Privacy &amp; Communication Consent</h3>
              <button
                type="button"
                onClick={() => setShowPrefs(false)}
                className="text-xs font-bold text-slate-500 hover:text-slate-900"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Choose how Urgent Taxis may remember your trip search and contact you. Transactional booking confirmations are separate.
            </p>
            <div className="space-y-2.5 text-xs">
              <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={analyticsOk}
                  onChange={(e) => setAnalyticsOk(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <strong className="block text-slate-900">First-Party Trip Analytics</strong>
                  <span className="text-slate-500">Helps improve route availability and fare accuracy (no fingerprinting).</span>
                </span>
              </label>
              <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={emailOk}
                  onChange={(e) => setEmailOk(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <strong className="block text-slate-900">Email Fare &amp; Booking Reminders</strong>
                  <span className="text-slate-500">Receive saved fare quotes and follow-ups via email (unsubscribe anytime).</span>
                </span>
              </label>
              <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={waOk}
                  onChange={(e) => setWaOk(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <strong className="block text-slate-900">WhatsApp Ride &amp; Offer Updates</strong>
                  <span className="text-slate-500">Receive WhatsApp updates on pending quotes (reply STOP anytime).</span>
                </span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowPrefs(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={saveConsents}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-500 text-white text-xs font-bold disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Preferences'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

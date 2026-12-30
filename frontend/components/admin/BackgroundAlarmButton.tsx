'use client';

import { useEffect, useState } from 'react';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

export default function BackgroundAlarmButton() {
  const [status, setStatus] = useState<'idle' | 'on' | 'busy' | 'unsupported'>('idle');
  const [msg, setMsg] = useState<string>('');

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      setStatus('unsupported');
      return;
    }
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => {
        if (sub) setStatus('on');
      })
      .catch(() => {});
  }, []);

  async function enableAlarms() {
    setStatus('busy');
    setMsg('');
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setStatus('idle');
        setMsg('Notification permission blocked. Browser settings me Allow karein.');
        return;
      }
      const keyRes = await fetch('/api/admin/push/public-key');
      const keyJson = await keyRes.json();
      if (!keyRes.ok || !keyJson.publicKey) {
        setStatus('idle');
        setMsg(keyJson.message || 'VAPID key unavailable.');
        return;
      }
      await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      const readyReg = await navigator.serviceWorker.ready;
      if (!readyReg.active) {
        const sw = readyReg.installing || readyReg.waiting;
        if (sw) {
          await new Promise<void>((resolve) => {
            const onState = () => {
              if (sw.state === 'activated' || sw.state === 'redundant') {
                sw.removeEventListener('statechange', onState);
                resolve();
              }
            };
            sw.addEventListener('statechange', onState);
            setTimeout(() => {
              sw.removeEventListener('statechange', onState);
              resolve();
            }, 6000);
          });
        }
      }
      if (!readyReg.active) {
        setStatus('idle');
        setMsg('Service Worker activate nahi ho paaya — ek baar page reload (Ctrl+Shift+R) karke dubara click karein.');
        return;
      }
      const existing = await readyReg.pushManager.getSubscription();
      const sub =
        existing ||
        (await readyReg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(keyJson.publicKey) as BufferSource,
        }));
      const saveRes = await fetch('/api/admin/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
      const saveJson = await saveRes.json();
      if (!saveRes.ok || !saveJson.success) {
        setStatus('idle');
        setMsg(saveJson.message || 'Subscription save failed.');
        return;
      }
      setStatus('on');
      setMsg('Background alarms ON! Browser/app band hone par bhi alerts bajenge.');
    } catch (e: any) {
      setStatus('idle');
      setMsg(e?.message || 'Enable failed.');
    }
  }

  async function sendTest() {
    setMsg('Sending test alarm...');
    try {
      const res = await fetch('/api/admin/push/test', { method: 'POST' });
      const json = await res.json();
      setMsg(json.success ? `Test alarm sent (${json.sent} device)!` : json.message || 'Test failed.');
    } catch {
      setMsg('Network error sending test alarm.');
    }
  }

  if (status === 'unsupported') return null;

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        disabled={status === 'busy'}
        onClick={enableAlarms}
        className={`px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-extrabold shadow-xs transition cursor-pointer ${
          status === 'on'
            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
            : 'bg-rose-600 hover:bg-rose-700 text-white'
        }`}
        title="App/browser band hone par bhi booking alarms bajayega (Web Push + 15m Cron)"
      >
        {status === 'busy'
          ? 'Enabling...'
          : status === 'on'
            ? '🔔 Closed-App Alarms: ON'
            : '🔔 Enable Closed-App Alarms'}
      </button>
      {status === 'on' && (
        <button
          type="button"
          onClick={sendTest}
          className="px-2 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-[10px] sm:text-[11px] font-extrabold cursor-pointer"
        >
          Test Push
        </button>
      )}
      {msg && <span className="text-[10px] font-bold text-slate-600">{msg}</span>}
    </div>
  );
}

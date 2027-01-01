'use client';

import { useEffect, useState } from 'react';
import { Bell, Download, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

function unlockAlarmAudio() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
  } catch {
    // Ignore on unsupported browsers
  }
}

async function subscribeDeviceToWebPush(): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return false;
  }
  const keyRes = await fetch('/api/admin/push/public-key');
  const keyJson = await keyRes.json().catch(() => ({}));
  if (!keyRes.ok || !keyJson.publicKey) return false;

  await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
  const readyReg = await navigator.serviceWorker.ready;
  if (!readyReg.active) return false;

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
  return saveRes.ok;
}

export default function AdminPwaPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>('granted');
  const [pushSubscribed, setPushSubscribed] = useState(true);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsStandalone(Boolean(standalone));
    const ua = window.navigator.userAgent || '';
    setIsIos(/iPhone|iPad|iPod/i.test(ua) && !/CriOS|FxiOS/i.test(ua));

    // Unlock audio on first user tap anywhere so booking alarms can auto-play reliably
    const onFirstGesture = () => {
      unlockAlarmAudio();
      window.removeEventListener('pointerdown', onFirstGesture);
    };
    window.addEventListener('pointerdown', onFirstGesture, { passive: true });

    if ('Notification' in window) {
      setNotifPerm(Notification.permission);
    } else {
      setNotifPerm('unsupported');
    }

    if ('serviceWorker' in navigator && 'PushManager' in window) {
      navigator.serviceWorker.ready
        .then((reg) => reg.pushManager.getSubscription())
        .then((sub) => setPushSubscribed(Boolean(sub)))
        .catch(() => setPushSubscribed(false));
    } else {
      setPushSubscribed(true);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    return () => {
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  const handleInstall = async () => {
    unlockAlarmAudio();
    if (!deferredPrompt) return;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (choice.outcome === 'accepted') {
        setIsStandalone(true);
        if ('Notification' in window && Notification.permission === 'default') {
          const res = await Notification.requestPermission();
          setNotifPerm(res);
          if (res === 'granted') {
            const ok = await subscribeDeviceToWebPush().catch(() => false);
            setPushSubscribed(ok);
          }
        }
      }
    } catch {
      setDeferredPrompt(null);
    }
  };

  const handleEnableNotifications = async () => {
    unlockAlarmAudio();
    if (!('Notification' in window)) return;
    setBusy(true);
    setStatusMsg('');
    try {
      const res =
        Notification.permission === 'granted'
          ? 'granted'
          : await Notification.requestPermission();
      setNotifPerm(res);
      if (res === 'granted') {
        const ok = await subscribeDeviceToWebPush().catch(() => false);
        setPushSubscribed(ok);
        setStatusMsg(ok ? 'Closed-app alarms ON!' : 'Permission granted. Alarms page par retry karein.');
      }
    } finally {
      setBusy(false);
    }
  };

  const showInstall = !isStandalone && Boolean(deferredPrompt);
  const showIosHint = !isStandalone && !deferredPrompt && isIos;
  const showNotif =
    notifPerm === 'default' || (notifPerm === 'granted' && !pushSubscribed);

  if (dismissed || (!showInstall && !showIosHint && !showNotif && !statusMsg)) return null;

  return (
    <div className="mx-3 mt-2 mb-1 sm:mx-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-700 text-white px-3.5 py-2.5 shadow-md flex flex-wrap items-center justify-between gap-2 print:hidden">
      <div className="flex items-center gap-2 text-xs font-semibold min-w-0">
        {showIosHint && !showNotif ? (
          <Share className="w-4 h-4 shrink-0 text-amber-300" />
        ) : (
          <Bell className="w-4 h-4 shrink-0 text-amber-300" />
        )}
        <span className="truncate">
          {statusMsg
            ? statusMsg
            : showInstall
              ? 'Urgent CRM App install karein & closed-app alarms ON rakhein'
              : showNotif
                ? 'Closed-app booking alarms & alerts ke liye Notifications ON karein'
                : 'iPhone/iPad par App install karne ke liye Share → Add to Home Screen dabayein'}
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {showInstall && (
          <button
            type="button"
            onClick={() => void handleInstall()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-blue-700 hover:bg-blue-50 text-xs font-extrabold cursor-pointer transition"
          >
            <Download className="w-3.5 h-3.5" />
            Install App
          </button>
        )}
        {showNotif && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEnableNotifications()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-extrabold cursor-pointer transition disabled:opacity-60"
          >
            <Bell className="w-3.5 h-3.5" />
            {busy ? 'Enabling...' : notifPerm === 'granted' ? 'Enable Push' : 'Allow Alarms'}
          </button>
        )}
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss"
          className="p-1 rounded-lg hover:bg-white/20 text-white/90 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

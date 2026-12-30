'use client';

import { useEffect, useState } from 'react';
import { Bell, Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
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

export default function AdminPwaPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>('granted');
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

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
      if (choice.outcome === 'accepted' && 'Notification' in window && Notification.permission === 'default') {
        const res = await Notification.requestPermission();
        setNotifPerm(res);
      }
    } catch {
      setDeferredPrompt(null);
    }
  };

  const handleEnableNotifications = async () => {
    unlockAlarmAudio();
    if (!('Notification' in window)) return;
    try {
      const res = await Notification.requestPermission();
      setNotifPerm(res);
    } catch {
      // Ignore permission errors
    }
  };

  const showInstall = Boolean(deferredPrompt);
  const showNotif = notifPerm === 'default';

  if (dismissed || (!showInstall && !showNotif)) return null;

  return (
    <div className="mx-3 mt-2 mb-1 sm:mx-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-700 text-white px-3.5 py-2.5 shadow-md flex flex-wrap items-center justify-between gap-2 print:hidden">
      <div className="flex items-center gap-2 text-xs font-semibold min-w-0">
        <Bell className="w-4 h-4 shrink-0 text-amber-300" />
        <span className="truncate">
          {showInstall
            ? 'Urgent CRM App install karein & booking alarms ON rakhein'
            : 'Booking alarms & auto-play alerts ke liye Notifications ON karein'}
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
            onClick={() => void handleEnableNotifications()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-extrabold cursor-pointer transition"
          >
            <Bell className="w-3.5 h-3.5" />
            Allow Alarms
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

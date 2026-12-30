'use client';

import { useEffect } from 'react';

const SKIP_META_RE = /(email|url|link|slug|password|username|gst|pan|ifsc|utr|ref|code|domain|http|www|@|search)/i;
const SKIP_VALUE_RE = /(@|https?:\/\/|www\.)/i;
const TITLE_CASE_RE = /(^|\s)([a-z])/g;

function shouldSkip(el: HTMLInputElement | HTMLTextAreaElement): boolean {
  if (el.readOnly || el.disabled || el.hasAttribute('data-no-autocap')) return true;
  if (el instanceof HTMLInputElement) {
    const t = (el.type || 'text').toLowerCase();
    if (t !== 'text') return true;
  }
  const cls = String(el.className || '');
  if (/\buppercase\b|\blowercase\b/.test(cls)) return true;
  const meta = `${el.name || ''} ${el.id || ''} ${el.placeholder || ''} ${el.getAttribute('aria-label') || ''}`;
  if (SKIP_META_RE.test(meta)) return true;
  return false;
}

export default function AdminAutoCapitalize() {
  useEffect(() => {
    let guarding = false;

    const handleInput = (e: Event) => {
      if (guarding) return;
      if ('isComposing' in e && (e as InputEvent).isComposing) return;
      const target = e.target;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
      if (shouldSkip(target)) return;

      const raw = target.value;
      if (!raw || SKIP_VALUE_RE.test(raw)) return;

      const next = raw.replace(TITLE_CASE_RE, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
      if (next === raw) return;

      const start = target.selectionStart;
      const end = target.selectionEnd;

      const proto = target instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (!setter) return;

      guarding = true;
      try {
        // Mutate value before the native input event bubbles to React — do NOT dispatch a duplicate event!
        setter.call(target, next);
        if (typeof start === 'number' && typeof end === 'number') {
          try {
            target.setSelectionRange(start, end);
          } catch {
            // ignore selection errors on non-selectable states
          }
        }
      } finally {
        guarding = false;
      }
    };

    document.addEventListener('input', handleInput, true);
    return () => document.removeEventListener('input', handleInput, true);
  }, []);

  return null;
}

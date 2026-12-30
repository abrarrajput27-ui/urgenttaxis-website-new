'use client';

import { useRef, useState } from 'react';
import {
  CheckCircle2,
  MessageSquareText,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type { ParsedAdminCommand } from '@/lib/admin/command-parser';
import type { CentralFareConfig } from '@/lib/pricing/demand-surge';

interface ChatItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  preview?: {
    parsed: ParsedAdminCommand;
    canPublishLive: boolean;
    activeVersion: string;
    originalMessage: string;
    resolved?: boolean;
  };
  executed?: {
    verified: boolean;
    executionMode: string;
    activeVersion: string;
    rollbackConfig?: CentralFareConfig;
    rolledBack?: boolean;
  };
}

const EXAMPLE_PROMPTS = [
  'Weekend par low-demand routes ka fare 80% se 85% kar do',
  'Sedan per km 15 kar do',
  'Add low demand destination Kausani in Uttarakhand',
];

export default function AdminCommandChat({ userRoles }: { userRoles: string[] }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const idCounter = useRef(1);
  const nextId = (prefix: string) => `${prefix}-${idCounter.current++}`;
  const [messages, setMessages] = useState<ChatItem[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Admin Command Chat ready. Tell me what rate, surge tier, destination, or rollback you want — I will show an Old vs New preview and wait for your approval before updating Supabase.',
    },
  ]);

  const canUseChat = userRoles.includes('super_admin') || userRoles.includes('admin');
  if (!canUseChat) return null;

  async function handleSend(raw?: string) {
    const text = (raw ?? input).trim();
    if (!text || busy) return;
    setInput('');
    const userMsg: ChatItem = { id: nextId('u'), role: 'user', text };
    setMessages((prev) => [...prev, userMsg]);
    setBusy(true);

    try {
      const res = await fetch('/api/admin/command-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'preview', message: text }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: nextId('a'),
            role: 'assistant',
            text: data?.error || 'Could not preview command.',
          },
        ]);
      } else {
        const parsed = data.parsed as ParsedAdminCommand;
        setMessages((prev) => [
          ...prev,
          {
            id: nextId('a'),
            role: 'assistant',
            text: parsed.blockReason || parsed.summary,
            preview: {
              parsed,
              canPublishLive: Boolean(data.canPublishLive),
              activeVersion: String(data.activeVersion || ''),
              originalMessage: text,
            },
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: nextId('a'), role: 'assistant', text: 'Network error while preparing preview.' },
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function executePreview(
    msgId: string,
    executionMode: 'save_draft' | 'approve_publish' | 'rollback',
    proposedConfig: CentralFareConfig | undefined,
    originalMessage: string,
    expectedActiveVersion?: string,
    isRollbackClick = false,
  ) {
    if (busy) return;
    setBusy(true);
    try {
      const requestId = nextId('exec');
      const res = await fetch('/api/admin/command-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'execute',
          executionMode,
          proposedConfig,
          confirmed: true,
          reason: originalMessage,
          requestId,
          expectedActiveVersion,
        }),
      });
      const data = await res.json();
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== msgId) return m;
          return {
            ...m,
            preview: m.preview ? { ...m.preview, resolved: true } : m.preview,
            executed: isRollbackClick && m.executed ? { ...m.executed, rolledBack: true } : m.executed,
          };
        }),
      );
      if (!res.ok || !data?.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: nextId('e'),
            role: 'assistant',
            text: data?.error || 'Execution failed.',
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: nextId('e'),
            role: 'assistant',
            text:
              executionMode === 'save_draft'
                ? `Draft saved & verified in Supabase (Active stays v${data.activeVersion}).`
                : `Executed & verified live in Supabase (Active config: v${data.activeVersion}).`,
            executed: {
              verified: Boolean(data.verified),
              executionMode: String(data.executionMode),
              activeVersion: String(data.activeVersion),
              rollbackConfig: data.rollbackConfig as CentralFareConfig | undefined,
            },
          },
        ]);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {/* Compact Floating Icon Launcher (never blocks CRM tables/buttons) */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          title="Admin Command Chat"
          aria-label="Open Admin Command Chat"
          className="print:hidden fixed bottom-16 md:bottom-4 right-3 z-30 inline-flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-r from-[#1e1b4b] to-emerald-600 text-white shadow-md hover:shadow-lg opacity-80 hover:opacity-100 transition cursor-pointer"
        >
          <MessageSquareText className="h-4 w-4" />
        </button>
      )}

      {/* Slide-over Light Theme Chat Drawer */}
      {open && (
        <div className="fixed bottom-20 md:bottom-4 right-4 z-50 flex h-[540px] w-[calc(100vw-2rem)] max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-[#1e1b4b] to-blue-700 px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-300" />
              <div>
                <p className="text-xs font-extrabold">Urgent Taxis Admin Chat</p>
                <p className="text-[10px] text-blue-100">Preview → RBAC Approval → Verified Execution</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1 text-blue-100 hover:bg-white/10 hover:text-white"
              aria-label="Close Admin Chat"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3 text-xs">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-xl px-3 py-2 ${
                    m.role === 'user'
                      ? 'bg-[#1e1b4b] text-white font-medium'
                      : 'border border-slate-200 bg-white text-slate-800 shadow-xs'
                  }`}
                >
                  <p>{m.text}</p>

                  {/* Preview Card */}
                  {m.preview && m.preview.parsed.changes.length > 0 && (
                    <div className="mt-2.5 space-y-2 rounded-lg border border-blue-100 bg-blue-50/50 p-2.5">
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase text-blue-800">
                        <span>Change Preview (v{m.preview.activeVersion})</span>
                        <span>{m.preview.parsed.changes.length} field(s)</span>
                      </div>
                      <div className="space-y-1">
                        {m.preview.parsed.changes.map((c, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between rounded bg-white px-2 py-1 text-[11px] border border-slate-200"
                          >
                            <span className="font-semibold text-slate-700">{c.label}</span>
                            <span>
                              <span className="text-slate-400 line-through mr-1">{String(c.oldValue)}</span>
                              <span className="font-bold text-emerald-700">→ {String(c.newValue)}</span>
                            </span>
                          </div>
                        ))}
                      </div>
                      <p className="text-[10px] text-slate-600">{m.preview.parsed.impactNote}</p>

                      {!m.preview.resolved && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {m.preview.parsed.kind !== 'fare_rollback' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void executePreview(
                                  m.id,
                                  'save_draft',
                                  m.preview?.parsed.nextConfig,
                                  m.preview?.originalMessage || '',
                                  m.preview?.activeVersion,
                                )
                              }
                              className="rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                            >
                              Save Draft
                            </button>
                          )}
                          {m.preview.canPublishLive ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void executePreview(
                                  m.id,
                                  m.preview?.parsed.kind === 'fare_rollback'
                                    ? 'rollback'
                                    : 'approve_publish',
                                  m.preview?.parsed.nextConfig,
                                  m.preview?.originalMessage || '',
                                  m.preview?.activeVersion,
                                )
                              }
                              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {m.preview.parsed.kind === 'fare_rollback'
                                ? 'Confirm Rollback'
                                : 'Approve & Publish Live'}
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800 border border-amber-200">
                              <ShieldAlert className="h-3 w-3" /> Super Admin required to publish live
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Execution Verification + Rollback */}
                  {m.executed && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px]">
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-800">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {m.executed.verified ? 'DB Verified' : 'Saved'} • v{m.executed.activeVersion}
                      </span>
                      {m.executed.rollbackConfig && !m.executed.rolledBack && userRoles.includes('super_admin') && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void executePreview(
                              m.id,
                              'approve_publish',
                              m.executed?.rollbackConfig,
                              `Rollback from v${m.executed?.activeVersion}`,
                              m.executed?.activeVersion,
                              true,
                            )
                          }
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
                        >
                          <RotateCcw className="h-3 w-3" /> Rollback
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Quick Examples */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-slate-200 bg-white px-3 py-1.5">
            {EXAMPLE_PROMPTS.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => void handleSend(ex)}
                className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
              >
                {ex}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. Weekend par low-demand fare 80% se 85% kar do..."
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#1e1b4b] text-white hover:bg-[#312e81] disabled:opacity-50"
              aria-label="Send Command"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}

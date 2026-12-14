'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  ShieldAlert,
  SlidersHorizontal,
  Power,
  PowerOff,
  History,
  X,
} from 'lucide-react';
import type {
  AdminModuleDefinition,
  AdminModuleState,
} from '@/lib/admin/module-registry';
import {
  getModuleDisplayName,
  getModuleDisplayPurpose,
  isModuleActive,
} from '@/lib/admin/module-registry';

interface AdminModuleManagerModalProps {
  module: AdminModuleDefinition;
  state: AdminModuleState;
  actorEmail: string;
  onUpdateState: (next: AdminModuleState) => void;
  onClose: () => void;
}

const AVAILABLE_ROLES = ['super_admin', 'admin', 'operations', 'finance'] as const;

export default function AdminModuleManagerModal({
  module,
  state,
  actorEmail,
  onUpdateState,
  onClose,
}: AdminModuleManagerModalProps) {
  const active = isModuleActive(module, state);
  const existing = state.overrides[module.id];

  const [tab, setTab] = useState<'manage' | 'audit'>('manage');
  const [customLabel, setCustomLabel] = useState(
    existing?.customLabel || module.name
  );
  const [customDescription, setCustomDescription] = useState(
    existing?.customDescription || module.purpose
  );
  const [allowedRoles, setAllowedRoles] = useState<string[]>(
    existing?.allowedRoles || module.defaultRoles
  );
  const [workflowNotes, setWorkflowNotes] = useState(
    existing?.workflowNotes || ''
  );
  const [externalConfirmed, setExternalConfirmed] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const appendAudit = (
    prev: AdminModuleState,
    action: 'ACTIVATE' | 'DEACTIVATE' | 'CUSTOMIZE',
    details: string
  ) => [
    {
      id: `mod-audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      moduleId: module.id,
      moduleName: getModuleDisplayName(module, prev),
      action,
      details,
      actor: actorEmail || 'admin',
      timestamp: new Date().toISOString(),
    },
    ...prev.auditLog,
  ];

  const handleActivate = () => {
    setErrorMsg(null);
    if (module.dependencies.length === 0) {
      setErrorMsg('Module dependencies are not defined.');
      return;
    }
    if (module.requiresExternalConfirmation && !externalConfirmed) {
      setErrorMsg(
        'Confirmation required: this module involves external integration or automated jobs. Check the confirmation box before activating.'
      );
      return;
    }

    const now = new Date().toISOString();
    const next: AdminModuleState = {
      overrides: {
        ...state.overrides,
        [module.id]: {
          ...existing,
          active: true,
          customLabel: customLabel.trim() || module.name,
          customDescription: customDescription.trim() || module.purpose,
          allowedRoles: allowedRoles.length > 0 ? allowedRoles : module.defaultRoles,
          workflowNotes: workflowNotes.trim(),
          updatedAt: now,
          updatedBy: actorEmail,
        },
      },
      auditLog: appendAudit(
        state,
        'ACTIVATE',
        `Activated "${customLabel.trim() || module.name}" (dependencies verified: ${module.dependencies.join(', ')})`
      ),
    };
    onUpdateState(next);
  };

  const handleCustomizeSave = () => {
    setErrorMsg(null);
    const now = new Date().toISOString();
    const next: AdminModuleState = {
      overrides: {
        ...state.overrides,
        [module.id]: {
          ...existing,
          active,
          customLabel: customLabel.trim() || module.name,
          customDescription: customDescription.trim() || module.purpose,
          allowedRoles: allowedRoles.length > 0 ? allowedRoles : module.defaultRoles,
          workflowNotes: workflowNotes.trim(),
          updatedAt: now,
          updatedBy: actorEmail,
        },
      },
      auditLog: appendAudit(
        state,
        'CUSTOMIZE',
        `Updated label="${customLabel.trim() || module.name}", roles=[${allowedRoles.join(', ')}]`
      ),
    };
    onUpdateState(next);
    onClose();
  };

  const handleDeactivate = () => {
    if (module.lockedActive) return;
    const now = new Date().toISOString();
    const next: AdminModuleState = {
      overrides: {
        ...state.overrides,
        [module.id]: {
          ...existing,
          active: false,
          customLabel: existing?.customLabel || module.name,
          customDescription: existing?.customDescription || module.purpose,
          allowedRoles: existing?.allowedRoles || module.defaultRoles,
          workflowNotes: existing?.workflowNotes || workflowNotes.trim(),
          updatedAt: now,
          updatedBy: actorEmail,
        },
      },
      auditLog: appendAudit(
        state,
        'DEACTIVATE',
        `Deactivated "${getModuleDisplayName(module, state)}" without deleting data or records`
      ),
    };
    onUpdateState(next);
    onClose();
  };

  const toggleRole = (role: string) => {
    setAllowedRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const moduleAudit = state.auditLog.filter((a) => a.moduleId === module.id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-extrabold text-slate-900">
                {getModuleDisplayName(module, state)}
              </h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                  active
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : 'bg-slate-200 text-slate-700 border border-slate-300'
                }`}
              >
                {active ? 'ACTIVE' : 'INACTIVE'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {getModuleDisplayPurpose(module, state)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 px-5 gap-4 text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('manage')}
            className={`py-2.5 border-b-2 flex items-center gap-1.5 ${
              tab === 'manage'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{active ? 'Customize & Status' : 'Activate & Configure'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`py-2.5 border-b-2 flex items-center gap-1.5 ${
              tab === 'audit'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Audit History ({moduleAudit.length})</span>
          </button>
        </div>

        {tab === 'manage' ? (
          <div className="p-5 space-y-4 text-xs max-h-[70vh] overflow-y-auto">
            {/* Dependencies Check */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
              <p className="font-bold text-slate-700 uppercase text-[10px] tracking-wider">
                Dependency Validation
              </p>
              <div className="flex flex-wrap gap-1.5">
                {module.dependencies.map((dep) => (
                  <span
                    key={dep}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 font-semibold"
                  >
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    {dep}
                  </span>
                ))}
              </div>
            </div>

            {!active && module.requiresExternalConfirmation && (
              <label className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={externalConfirmed}
                  onChange={(e) => setExternalConfirmed(e.target.checked)}
                  className="mt-0.5 rounded border-amber-400"
                />
                <span>
                  <strong className="inline-flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-700" />
                    External Integration / Automation Confirmation:
                  </strong>{' '}
                  I confirm activating this module for administrative review while keeping production safety locks intact.
                </span>
              </label>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-rose-800 font-semibold">
                {errorMsg}
              </div>
            )}

            {/* Customization Fields */}
            <div className="space-y-3">
              <label className="block">
                <span className="font-bold text-slate-700">Display Label</span>
                <input
                  type="text"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>

              <label className="block">
                <span className="font-bold text-slate-700">Purpose / Description</span>
                <textarea
                  rows={2}
                  value={customDescription}
                  onChange={(e) => setCustomDescription(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>

              <div>
                <span className="font-bold text-slate-700 block mb-1.5">
                  Permitted Admin Roles
                </span>
                <div className="flex flex-wrap gap-2">
                  {AVAILABLE_ROLES.map((role) => {
                    const checked = allowedRoles.includes(role);
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => toggleRole(role)}
                        className={`px-2.5 py-1 rounded-lg border font-bold transition-colors ${
                          checked
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {role}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block">
                <span className="font-bold text-slate-700">Workflow Notes</span>
                <input
                  type="text"
                  value={workflowNotes}
                  onChange={(e) => setWorkflowNotes(e.target.value)}
                  placeholder="Optional owner workflow instructions..."
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>
            </div>

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
              {!active ? (
                <button
                  type="button"
                  onClick={handleActivate}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 font-extrabold shadow-xs"
                >
                  <Power className="w-3.5 h-3.5" />
                  Activate Module
                </button>
              ) : !module.lockedActive ? (
                <button
                  type="button"
                  onClick={handleDeactivate}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-3.5 py-2 font-extrabold"
                >
                  <PowerOff className="w-3.5 h-3.5" />
                  Deactivate (Keep Data)
                </button>
              ) : (
                <span className="text-[11px] font-semibold text-slate-500">
                  Core business module (always active)
                </span>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                {active && (
                  <button
                    type="button"
                    onClick={handleCustomizeSave}
                    className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 font-extrabold shadow-xs"
                  >
                    Save Customization
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-5 max-h-[65vh] overflow-y-auto space-y-2 text-xs">
            {moduleAudit.length === 0 ? (
              <p className="text-slate-500 py-6 text-center">
                No activation or customization events recorded for this module yet.
              </p>
            ) : (
              moduleAudit.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-slate-200 p-2.5 bg-slate-50 space-y-0.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-slate-900">{entry.action}</span>
                    <span className="text-[10px] text-slate-500">
                      {new Date(entry.timestamp).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <p className="text-slate-700">{entry.details}</p>
                  <p className="text-[10px] text-slate-500">By: {entry.actor}</p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

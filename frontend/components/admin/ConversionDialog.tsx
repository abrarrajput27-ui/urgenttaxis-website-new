'use client';

import { useState } from 'react';
import { X, ArrowRight, FileText, CheckCircle2, Receipt, AlertCircle, Loader2 } from 'lucide-react';

export type ConversionSourceType = 'enquiry' | 'quotation' | 'booking';

export interface ConversionOption {
  id: string;
  label: string;
  description: string;
  targetType: 'quotation' | 'booking' | 'invoice' | 'booking_confirmation' | 'advance_receipt' | 'final_invoice' | 'final_receipt';
  disabled?: boolean;
  disabledReason?: string;
}

interface ConversionDialogProps {
  open: boolean;
  onClose: () => void;
  sourceType: ConversionSourceType;
  sourceId: string;
  sourceReference: string;
  sourceLabel?: string;
  sourceAttribution?: string;
  options: ConversionOption[];
  onConfirmConvert: (option: ConversionOption, settlement?: { driverName: string; driverPhone: string; vehicleNumber: string; balancePaymentMode: string }) => Promise<{ success: boolean; targetReference?: string; message?: string }>;
}

export default function ConversionDialog({
  open,
  onClose,
  sourceType,
  sourceId,
  sourceReference,
  sourceLabel,
  sourceAttribution,
  options,
  onConfirmConvert,
}: ConversionDialogProps) {
  const [selected, setSelected] = useState<ConversionOption | null>(null);
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [balancePaymentMode, setBalancePaymentMode] = useState('Cash to Driver');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ targetReference?: string; message?: string } | null>(null);

  if (!open) return null;

  const title =
    sourceType === 'enquiry'
      ? 'What would you like to convert this enquiry into?'
      : sourceType === 'quotation'
        ? 'Convert Quotation To'
        : 'Convert Booking To';

  async function handleConfirm() {
    if (!selected || selected.disabled) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await onConfirmConvert(
        selected,
        selected.targetType === 'final_invoice'
          ? { driverName, driverPhone, vehicleNumber, balancePaymentMode }
          : undefined
      );
      if (!res.success) {
        setError(res.message || 'Conversion failed');
      } else {
        setResult({ targetReference: res.targetReference, message: res.message });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Conversion failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Source: <span className="font-mono font-bold text-slate-700">{sourceReference}</span>
              {sourceLabel ? ` · ${sourceLabel}` : ''}
              {sourceAttribution ? ` · ${sourceAttribution}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {result ? (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                <CheckCircle2 className="w-4 h-4" />
                <span>Conversion Completed</span>
              </div>
              <p className="text-xs text-emerald-700">{result.message || 'Successfully converted.'}</p>
              {result.targetReference && (
                <p className="text-xs font-mono font-bold text-emerald-900">
                  Target Reference: {result.targetReference}
                </p>
              )}
              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                {options.map((opt) => {
                  const isSelected = selected?.id === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={opt.disabled}
                      onClick={() => setSelected(opt)}
                      className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-start gap-3 ${
                        opt.disabled
                          ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
                          : isSelected
                            ? 'border-blue-600 bg-blue-50/60 ring-2 ring-blue-100'
                            : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="mt-0.5 text-blue-700">
                        {opt.targetType.includes('invoice') || opt.targetType.includes('receipt') ? (
                          <Receipt className="w-4 h-4" />
                        ) : (
                          <FileText className="w-4 h-4" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-slate-900 flex items-center justify-between">
                          <span>{opt.label}</span>
                          {isSelected && <ArrowRight className="w-4 h-4 text-blue-600" />}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">{opt.description}</p>
                        {opt.disabled && opt.disabledReason && (
                          <p className="text-[11px] font-semibold text-amber-700 mt-1">{opt.disabledReason}</p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {selected?.targetType === 'final_invoice' && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="text-[11px] font-bold uppercase text-slate-600">
                    Final Trip Settlement (Driver, Vehicle &amp; Balance Collection)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      placeholder="Driver Name"
                      value={driverName}
                      onChange={(e) => setDriverName(e.target.value)}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                    />
                    <input
                      placeholder="Driver Phone"
                      value={driverPhone}
                      onChange={(e) => setDriverPhone(e.target.value)}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                    />
                    <input
                      placeholder="Vehicle Number (e.g. HR-38-AL-7541)"
                      value={vehicleNumber}
                      onChange={(e) => setVehicleNumber(e.target.value)}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                    />
                    <select
                      value={balancePaymentMode}
                      onChange={(e) => setBalancePaymentMode(e.target.value)}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                    >
                      <option value="Cash to Driver">Cash to Driver</option>
                      <option value="UPI to Driver">UPI to Driver</option>
                      <option value="UPI to Company">UPI to Company</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!selected || selected.disabled || submitting}
                  onClick={handleConfirm}
                  className="px-5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {submitting ? 'Converting...' : 'Confirm Conversion'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

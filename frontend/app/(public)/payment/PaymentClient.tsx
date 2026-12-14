'use client';

import React, { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { PaymentTransactionRecord } from '@/lib/payments/types';

export default function PaymentClient() {
  const searchParams = useSearchParams();
  const initialRef = searchParams.get('booking') || searchParams.get('ref') || 'UT-TEST-DEL-AGR';
  const initialAmount = Number(searchParams.get('amount') || 930) || 930;
  const initialName = searchParams.get('name') || 'Test Passenger';
  const initialPhone = searchParams.get('phone') || '9876543210';

  const [activeTab, setActiveTab] = useState<'manual_upi_test' | 'youpi_test' | 'mock_simulator' | 'gateway_adapter'>('youpi_test');
  const [bookingReference, setBookingReference] = useState(initialRef);
  const [amount, setAmount] = useState(String(initialAmount));
  const [customerName, setCustomerName] = useState(initialName);
  const [customerPhone, setCustomerPhone] = useState(initialPhone);
  const [utrNumber, setUtrNumber] = useState('');
  const [simScenario, setSimScenario] = useState<'success' | 'failed' | 'pending' | 'expired'>('success');
  const [isProcessing, setIsProcessing] = useState(false);
  const [resultMessage, setResultMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [latestTx, setLatestTx] = useState<PaymentTransactionRecord | null>(null);
  const [liveSession, setLiveSession] = useState<{
    paymentId: string;
    orderId: string;
    amount: string;
    status: string;
    checkoutUrl: string;
  } | null>(null);

  const handleCreateLiveYoupiSession = async () => {
    setIsProcessing(true);
    setResultMessage(null);
    try {
      const res = await fetch('/api/public/youpi/create-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          booking_reference: bookingReference.trim(),
          amount: Number(amount),
          method: 'MANUAL_UPI',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setResultMessage({ ok: false, text: json.message || 'Failed to create YouPI-PG session.' });
      } else {
        setLiveSession({
          paymentId: json.paymentId,
          orderId: json.orderId,
          amount: json.amount,
          status: json.status,
          checkoutUrl: json.checkoutUrl,
        });
        setResultMessage({
          ok: true,
          text: `Live YouPI-PG session created (${json.paymentId}) — Status: ${json.status}. Open Checkout Portal to scan real UPI QR & submit UTR.`,
        });
      }
    } catch {
      setResultMessage({ ok: false, text: 'Network error contacting YouPI-PG session API.' });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRefreshLiveYoupiStatus = async () => {
    if (!liveSession?.paymentId) return;
    setIsProcessing(true);
    try {
      const res = await fetch(`/api/public/youpi/status?paymentId=${encodeURIComponent(liveSession.paymentId)}`);
      const json = await res.json();
      if (res.ok && json.success) {
        setLiveSession((prev) => (prev ? { ...prev, status: json.status } : prev));
        setResultMessage({
          ok: true,
          text: `YouPI-PG Status for ${json.orderId}: ${json.status} (${json.settlementState || 'PENDING'})`,
        });
      } else {
        setResultMessage({ ok: false, text: json.message || 'Unable to refresh status.' });
      }
    } catch {
      setResultMessage({ ok: false, text: 'Network error checking YouPI-PG status.' });
    } finally {
      setIsProcessing(false);
    }
  };

  const upiUri = `upi://pay?pa=urgenttaxis.test@mockupi&pn=${encodeURIComponent('URGENT TAXIS')}&am=${Number(amount || 0)}&cu=INR&tn=${encodeURIComponent(bookingReference)}`;
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(upiUri)}`;

  const handleConfirmRealBookingToken = async () => {
    setIsProcessing(true);
    setResultMessage(null);
    try {
      const res = await fetch('/api/public/pay-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          booking_reference: bookingReference.trim(),
          amount: Number(amount),
          payment_mode: 'upi',
          transaction_reference: utrNumber.trim() || `YOUPI-${Date.now().toString(36).toUpperCase()}`,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setResultMessage({
          ok: false,
          text: data.message || 'Could not apply token payment to booking.',
        });
      } else {
        setResultMessage({
          ok: true,
          text: `Token payment recorded for ${bookingReference}! Booking status: ${data.booking_status || 'confirmed'}.`,
        });
      }
    } catch {
      setResultMessage({ ok: false, text: 'Network error while calling /api/public/pay-token.' });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSubmitTestPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);
    setResultMessage(null);

    try {
      const res = await fetch('/api/public/test-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: activeTab,
          bookingReference,
          amount: Number(amount),
          customerName,
          customerPhone,
          utrNumber: activeTab === 'manual_upi_test' ? utrNumber : undefined,
          scenario: activeTab === 'mock_simulator' ? simScenario : undefined,
        }),
      });
      const data = await res.json();
      setResultMessage({
        ok: Boolean(data.success),
        text: data.message || (data.success ? 'TEST payment recorded.' : 'TEST payment failed.'),
      });
      if (data.transaction) {
        setLatestTx(data.transaction);
      }
      if (data.success && activeTab === 'manual_upi_test') {
        setUtrNumber('');
      }
    } catch {
      setResultMessage({ ok: false, text: 'Network error while contacting /api/public/test-payment.' });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 sm:py-12 px-4 sm:px-6 font-sans">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* TEST MODE WARNING BANNER */}
        <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
          <div>
            <span className="inline-block text-[10px] font-black uppercase tracking-wider bg-amber-400 text-slate-950 px-2.5 py-0.5 rounded-full mb-1">
              TEST MODE ONLY — DEVELOPMENT SANDBOX
            </span>
            <p className="text-xs sm:text-sm font-bold text-amber-950">
              No real money is collected here. Test transactions never mark real bookings as paid.
            </p>
          </div>
          <Link
            href="/admin/payments"
            className="text-xs font-black text-brand-blue hover:underline shrink-0 bg-white px-3 py-1.5 rounded-lg border border-amber-200"
          >
            Admin Payments →
          </Link>
        </div>

        {/* Main Card (Blue, Green & White Branding) */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden">
          {/* Header with Official Urgent Taxis Logo */}
          <div className="bg-gradient-to-r from-[#0a1128] via-[#1e3a8a] to-[#059669] text-white p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="bg-white rounded-xl p-1.5 shadow-sm shrink-0">
                <Image
                  src="/logo.jpg"
                  alt="Urgent Taxis Logo"
                  width={48}
                  height={48}
                  className="w-11 h-11 object-contain rounded-lg"
                />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                  URGENT TAXIS — Payment Portal
                </h1>
                <p className="text-xs text-blue-100 font-medium">
                  Fast To Your Destination – Your Quick Ride Solution!
                </p>
              </div>
            </div>
            <div className="bg-white/15 border border-white/25 rounded-xl px-4 py-2 text-right">
              <span className="text-[10px] uppercase font-bold text-emerald-200 block">
                TEST Payable Amount
              </span>
              <span className="text-2xl font-black text-white tabular-nums">
                ₹{Number(amount || 0).toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            {/* Booking & Customer Reference Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Booking Reference
                </label>
                <input
                  type="text"
                  value={bookingReference}
                  onChange={(e) => setBookingReference(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Amount (INR)
                </label>
                <input
                  type="number"
                  min={1}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Customer Name
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Mobile Number
                </label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
                />
              </div>
            </div>

            {/* Payment Method Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
              <button
                type="button"
                onClick={() => setActiveTab('youpi_test')}
                className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  activeTab === 'youpi_test'
                    ? 'bg-gradient-to-r from-blue-600 to-emerald-500 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                ⚡ YouPI-PG QR Checkout (TEST)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('manual_upi_test')}
                className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  activeTab === 'manual_upi_test'
                    ? 'bg-[#1e3a8a] text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                📱 Manual UPI UTR (TEST)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('mock_simulator')}
                className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  activeTab === 'mock_simulator'
                    ? 'bg-[#059669] text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                🧪 Mock Payment Simulator
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('gateway_adapter')}
                className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  activeTab === 'gateway_adapter'
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                🔌 Gateway Adapter (Standby)
              </button>
            </div>

            {activeTab === 'youpi_test' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center bg-gradient-to-br from-blue-50/70 to-emerald-50/70 border border-blue-200 rounded-2xl p-5">
                <div className="flex flex-col items-center text-center space-y-2.5 bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
                  <span className="text-[10px] font-black uppercase tracking-wider bg-gradient-to-r from-blue-600 to-emerald-500 text-white px-3 py-0.5 rounded-full">
                    YouPI-PG TEST QR
                  </span>
                  <img
                    src={qrImageUrl}
                    alt="YouPI-PG UPI QR"
                    width={180}
                    height={180}
                    className="w-44 h-44 rounded-xl border border-slate-200 p-1.5 bg-white"
                  />
                  <p className="text-xs font-bold text-slate-800">
                    Payee: <code className="bg-slate-100 px-2 py-0.5 rounded">urgenttaxis.test@mockupi</code>
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Scan QR or click below to test YouPI-PG order creation and booking token confirmation.
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Optional UTR / Reference (for Booking Token Test)
                    </label>
                    <input
                      type="text"
                      value={utrNumber}
                      onChange={(e) => setUtrNumber(e.target.value)}
                      placeholder="e.g. YOUPI123456 (auto-generated if blank)"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={handleCreateLiveYoupiSession}
                    className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm uppercase tracking-wider rounded-xl shadow-md transition cursor-pointer disabled:opacity-50"
                  >
                    {isProcessing ? 'Connecting Gateway...' : 'Pay via Live YouPI-PG Gateway'}
                  </button>
                  {liveSession && (
                    <div className="bg-white border border-emerald-300 rounded-xl p-3 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-black text-emerald-800">Session: {liveSession.paymentId.slice(0, 8)}...</span>
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-black uppercase">
                          {liveSession.status}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <a
                          href={liveSession.checkoutUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 text-center py-2 px-3 bg-brand-blue text-white font-bold rounded-lg hover:bg-blue-900 transition"
                        >
                          Open YouPI Checkout QR →
                        </a>
                        <button
                          type="button"
                          onClick={handleRefreshLiveYoupiStatus}
                          disabled={isProcessing}
                          className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-lg transition cursor-pointer"
                        >
                          Refresh Status
                        </button>
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={handleSubmitTestPayment}
                    className="w-full py-3 px-4 bg-[#1e3a8a] hover:bg-blue-900 text-white font-black text-xs sm:text-sm uppercase tracking-wider rounded-xl shadow-sm transition cursor-pointer disabled:opacity-50"
                  >
                    {isProcessing ? 'Processing...' : '1. Create YouPI-PG Test Order'}
                  </button>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={handleConfirmRealBookingToken}
                    className="w-full py-3 px-4 bg-gradient-to-r from-blue-600 to-emerald-500 hover:from-blue-700 hover:to-emerald-600 text-white font-black text-xs sm:text-sm uppercase tracking-wider rounded-xl shadow-md transition cursor-pointer disabled:opacity-50"
                  >
                    {isProcessing ? 'Confirming...' : '2. Test Booking Token Confirmation'}
                  </button>
                  <Link
                    href={`/booking-confirmation/${encodeURIComponent(bookingReference)}`}
                    className="block text-center text-xs font-bold text-blue-700 hover:underline pt-1"
                  >
                    View Booking Confirmation ({bookingReference}) →
                  </Link>
                </div>
              </div>
            )}

            {activeTab === 'manual_upi_test' && (
              <form onSubmit={handleSubmitTestPayment} className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                {/* TEST-ONLY Placeholder SVG QR (Not a real business QR) */}
                <div className="bg-blue-50/70 border-2 border-dashed border-brand-blue/40 rounded-2xl p-5 flex flex-col items-center text-center space-y-2">
                  <span className="text-[10px] font-black uppercase tracking-wider bg-brand-blue text-white px-2.5 py-0.5 rounded-full">
                    DUMMY TEST QR ONLY
                  </span>
                  <svg
                    viewBox="0 0 120 120"
                    className="w-40 h-40 bg-white p-3 rounded-xl border border-slate-200 shadow-xs"
                    aria-label="Test UPI QR Code"
                  >
                    <rect x="8" y="8" width="28" height="28" fill="#0a1128" />
                    <rect x="14" y="14" width="16" height="16" fill="#ffffff" />
                    <rect x="18" y="18" width="8" height="8" fill="#059669" />
                    <rect x="84" y="8" width="28" height="28" fill="#0a1128" />
                    <rect x="90" y="14" width="16" height="16" fill="#ffffff" />
                    <rect x="94" y="18" width="8" height="8" fill="#1e3a8a" />
                    <rect x="8" y="84" width="28" height="28" fill="#0a1128" />
                    <rect x="14" y="90" width="16" height="16" fill="#ffffff" />
                    <rect x="18" y="94" width="8" height="8" fill="#059669" />
                    <rect x="46" y="14" width="8" height="8" fill="#0a1128" />
                    <rect x="62" y="14" width="10" height="10" fill="#059669" />
                    <rect x="46" y="46" width="28" height="28" fill="#1e3a8a" />
                    <rect x="52" y="52" width="16" height="16" fill="#ffffff" />
                    <rect x="56" y="56" width="8" height="8" fill="#059669" />
                    <rect x="14" y="50" width="12" height="8" fill="#0a1128" />
                    <rect x="88" y="50" width="14" height="10" fill="#0a1128" />
                    <rect x="50" y="88" width="12" height="12" fill="#059669" />
                    <rect x="74" y="84" width="10" height="16" fill="#0a1128" />
                    <rect x="94" y="94" width="12" height="12" fill="#1e3a8a" />
                  </svg>
                  <p className="text-xs font-bold text-slate-800">
                    Test VPA: <code className="bg-white px-2 py-0.5 rounded border border-slate-200">urgenttaxis.test@mockupi</code>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Do not send real money. Use any dummy UTR below to test the verification workflow.
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Enter Dummy TEST UTR / Transaction Ref *
                    </label>
                    <input
                      type="text"
                      required
                      value={utrNumber}
                      onChange={(e) => setUtrNumber(e.target.value)}
                      placeholder="e.g. TESTUTR998877"
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-3 text-sm font-bold text-slate-900 focus:outline-none focus:border-brand-blue"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isProcessing}
                    className="w-full py-3.5 px-4 bg-[#1e3a8a] hover:bg-blue-900 text-white font-black text-sm uppercase tracking-wider rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isProcessing ? 'Submitting TEST UTR...' : 'Submit TEST UTR for Verification'}
                  </button>
                </div>
              </form>
            )}

            {activeTab === 'mock_simulator' && (
              <form onSubmit={handleSubmitTestPayment} className="space-y-4 bg-emerald-50/50 border border-emerald-200 rounded-2xl p-5">
                <div>
                  <h2 className="text-sm font-black text-slate-900">Simulated Payment Outcome</h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Test how Urgent Taxis handles Success, Failed, Pending, or Expired payment responses without real money.
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['success', 'failed', 'pending', 'expired'] as const).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setSimScenario(sc)}
                      className={`py-2.5 px-3 rounded-xl text-xs font-black uppercase border transition-all cursor-pointer ${
                        simScenario === sc
                          ? 'bg-[#059669] text-white border-[#059669] shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {sc}
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={isProcessing}
                  className="w-full py-3.5 px-4 bg-[#059669] hover:bg-[#047857] text-white font-black text-sm uppercase tracking-wider rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {isProcessing ? 'Simulating...' : `Run Mock "${simScenario.toUpperCase()}" Payment (TEST)`}
                </button>
              </form>
            )}

            {activeTab === 'gateway_adapter' && (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-2 text-xs text-slate-700">
                <span className="inline-block font-black uppercase text-[10px] bg-slate-200 text-slate-800 px-2.5 py-0.5 rounded-full">
                  STANDBY — CREDENTIALS NOT ACTIVATED
                </span>
                <p className="font-bold text-slate-900 text-sm">
                  Established Gateway Adapter (`PaymentGatewayAdapter`)
                </p>
                <p>
                  Ready to connect Razorpay / Cashfree / PayU in the future via `FutureGatewayAdapter` without modifying booking creation, 30% token logic, or `/checkout`.
                </p>
              </div>
            )}

            {resultMessage && (
              <div
                className={`p-4 rounded-2xl border text-xs sm:text-sm font-bold ${
                  resultMessage.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                {resultMessage.text}
              </div>
            )}

            {latestTx && (
              <div className="bg-slate-900 text-white rounded-2xl p-4 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-black text-emerald-400 uppercase">TEST Transaction Receipt</span>
                  <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-black text-[10px]">
                    IS_TEST: TRUE
                  </span>
                </div>
                <div>ID: <strong>{latestTx.id}</strong> | Ref: <strong>{latestTx.bookingReference}</strong></div>
                <div>Status: <strong className="uppercase">{latestTx.status}</strong> | Amount: <strong>₹{latestTx.amount}</strong></div>
                {latestTx.utrNumber && <div>TEST UTR: <strong>{latestTx.utrNumber}</strong></div>}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import { Mail, Lock, CheckCircle2, ShieldCheck, ArrowRight, Eye, EyeOff } from 'lucide-react';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash.includes('type=recovery')) {
      setRecoveryMode(true);
    }

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryMode(true);
        setInfoMsg('Please set your new Super Admin password below.');
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);

    try {
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Authentication request timed out. Please check your network or Supabase connectivity.')), 10000)
      );
      const { data, error } = await Promise.race([
        supabase.auth.signInWithPassword({ email, password }),
        timeoutPromise,
      ]);
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      if (data.user) {
        window.location.assign('/admin/dashboard');
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'An unexpected error occurred.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendReset = async () => {
    if (!email.trim()) {
      setErrorMsg('Please enter your admin email address first.');
      return;
    }
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/admin/login`,
      });
      if (error) setErrorMsg(error.message);
      else if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
        setInfoMsg(`Local test mode: Reset email routed to local Mailpit (http://127.0.0.1:54324) for ${email.trim()}. No external email sent.`);
      } else {
        setInfoMsg(`Password reset email sent to ${email.trim()}. Open the link from your inbox.`);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSetNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setErrorMsg('Password must be at least 8 characters.');
      return;
    }
    setErrorMsg(null);
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setErrorMsg(error.message);
        setLoading(false);
        return;
      }
      router.push('/admin/dashboard');
      router.refresh();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update password.');
      setLoading(false);
    }
  };

  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#06183D] flex flex-col items-center justify-between px-4 py-4 sm:py-6 font-sans">
      {/* Scenic City/Fleet Backdrop + Bright-Top-to-Deep-Blue-Emerald Overlay (Sample 2 style) */}
      <div
        className="pointer-events-none fixed inset-0 bg-cover bg-center bg-no-repeat opacity-45"
        style={{ backgroundImage: "url('/fleet-hero-bg.webp')" }}
      />
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-[#F0F6FF]/95 via-[#CFE3FF]/70 via-30% to-[#073A7A]/88" />

      {/* Subtle Ambient Glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-20 left-1/4 h-72 w-72 rounded-full bg-sky-300/25 blur-3xl" />
        <div className="absolute bottom-12 right-1/5 h-80 w-80 rounded-full bg-emerald-400/25 blur-3xl" />
      </div>

      {/* Bottom Sweeping Blue-to-Green Wave (Sample 2 style) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-0 overflow-hidden leading-none">
        <svg
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
          className="h-20 w-full sm:h-28"
        >
          <defs>
            <linearGradient id="loginWave" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0B4CC4" stopOpacity="0.96" />
              <stop offset="55%" stopColor="#08729D" stopOpacity="0.94" />
              <stop offset="100%" stopColor="#059669" stopOpacity="0.96" />
            </linearGradient>
          </defs>
          <path
            d="M0,70 C360,150 960,0 1440,85 L1440,160 L0,160 Z"
            fill="url(#loginWave)"
          />
        </svg>
      </div>

      {/* Top Small Transparent Official Logo (Smaller than login card width) */}
      <div className="relative z-10 mt-1 mb-3 flex flex-col items-center">
        <img
          src="/crm-logo.png"
          alt="Urgent Taxis"
          style={{ width: '210px', height: 'auto', maxWidth: '58vw' }}
          className="object-contain select-none"
        />
      </div>

      {/* Centered Compact Floating Login Card */}
      <div className="relative z-10 w-full max-w-[390px] pt-5 my-auto">
        <div className="relative rounded-[24px] bg-white px-5 pt-9 pb-5 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.45)] ring-1 ring-white/80 sm:px-7 sm:pt-10 sm:pb-6">
          {/* Overlapping Circular Shield Badge */}
          <div className="absolute -top-7 left-1/2 -translate-x-1/2">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white p-1 shadow-lg ring-1 ring-slate-100">
              <div className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-emerald-500 text-white">
                <ShieldCheck className="h-6 w-6" />
              </div>
            </div>
          </div>

          <div className="text-center mb-5">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
              {recoveryMode ? 'Set New Password' : 'Welcome Back! 👋'}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-500">
              {recoveryMode
                ? 'Choose a strong password for your Super Admin account'
                : 'Login to your Urgent Taxis Finance CRM'}
            </p>
          </div>

          {errorMsg && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs sm:text-sm font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs sm:text-sm font-medium text-emerald-700">
              {infoMsg}
            </div>
          )}

          {recoveryMode ? (
            <form onSubmit={handleSetNewPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder-slate-400 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-500 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-700 hover:to-emerald-600 disabled:opacity-60"
              >
                {loading ? 'Updating Password...' : 'Save Password & Enter CRM'}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  setRecoveryMode(false);
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className="w-full text-center text-xs font-semibold text-slate-500 hover:text-slate-700"
              >
                Back to Admin Login
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="urgenttaxis@gmail.com"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder-slate-400 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  {isEmailValid && (
                    <CheckCircle2 className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-500" />
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-2.5 pl-10 pr-16 text-sm text-slate-900 placeholder-slate-400 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold text-blue-600 hover:bg-blue-50"
                  >
                    {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  Remember Me
                </label>
                <button
                  type="button"
                  onClick={handleSendReset}
                  disabled={loading}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline disabled:opacity-50"
                >
                  Forgot Password?
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-500 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-700 hover:to-emerald-600 active:scale-[0.99] disabled:opacity-60"
              >
                {loading ? 'Signing in...' : 'Login to Dashboard'}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
          )}

          <div className="mt-5 flex items-center justify-center gap-2 border-t border-slate-100 pt-3.5 text-xs font-medium text-slate-500">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            <span>Secure • Fast • Reliable</span>
          </div>
        </div>
      </div>

      {/* Bottom Copyright */}
      <div className="relative z-10 mt-5 text-center text-[11px] sm:text-xs font-medium text-white/90">
        © {new Date().getFullYear()} Urgent Taxis Finance CRM. All rights reserved.
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Moon,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sun,
  UserPlus,
} from 'lucide-react';
import { api, setStoredToken } from '../api';
import type { UserProfile } from '../types';
import { BrandLogo } from './ui/BrandLogo';

interface Props {
  user: UserProfile | null;
  theme: 'dark' | 'light';
  langUI: 'en' | 'bn';
  onToggleTheme: () => void;
  onToggleLang: (lang: 'en' | 'bn') => void;
  onAuthenticated: (user: UserProfile) => void;
  onRefreshMe: () => Promise<void>;
  onLogout: () => void;
}

export const AuthGate: React.FC<Props> = ({
  user,
  theme,
  langUI,
  onToggleTheme,
  onToggleLang,
  onAuthenticated,
  onRefreshMe,
  onLogout,
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'register' || params.get('invite') === '1' ? 'register' : 'login';
  });
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [submitting, setSubmitting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === 'reset') {
        if (resetStep === 'request') {
          const res = await api.requestPasswordReset(email);
          setInfo(res.message);
          setResetStep('confirm');
        } else {
          const res = await api.confirmPasswordReset({ email, code: resetCode, new_password: password });
          setInfo(res.message);
          setMode('login');
          setResetStep('request');
          setResetCode('');
          setPassword('');
        }
      } else if (mode === 'register') {
        const res = await api.register({ full_name: fullName, email, password });
        setStoredToken(res.token);
        setInfo(res.message);
        onAuthenticated(res.user);
      } else {
        const res = await api.login({ email, password });
        setStoredToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  // Pending / Rejected Admin Approval Lock Screen
  if (user && user.status !== 'approved') {
    const isRejected = user.status === 'rejected';
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#080A0F] bg-grid-pattern p-4">
        <div className="w-full max-w-lg rounded-3xl border border-slate-800 bg-[#10141F] p-8 shadow-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <BrandLogo size="md" />
              <span className="text-sm font-extrabold text-white">ReelForge</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={onToggleTheme}
                className="rounded-xl border border-slate-800 bg-[#0A0D14] p-2 text-slate-300 cursor-pointer"
                title="Switch theme"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4 text-[#C8FF00]" /> : <Moon className="h-4 w-4" />}
              </button>
              <button
                onClick={() => onToggleLang(langUI === 'en' ? 'bn' : 'en')}
                className="rounded-xl border border-slate-800 bg-[#0A0D14] px-2.5 py-1.5 text-xs font-bold text-slate-300 cursor-pointer"
              >
                {langUI === 'en' ? 'বাংলা' : 'EN'}
              </button>
            </div>
          </div>

          <div className="mt-7 flex flex-col items-center text-center">
            <div
              className={`flex h-16 w-16 items-center justify-center rounded-2xl border ${
                isRejected
                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-400'
                  : 'border-amber-500/40 bg-amber-500/15 text-amber-400'
              }`}
            >
              {isRejected ? <ShieldAlert className="h-8 w-8" /> : <Clock className="h-8 w-8 animate-pulse" />}
            </div>

            <span
              className={`mt-4 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${
                isRejected
                  ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                  : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
              }`}
            >
              {isRejected
                ? langUI === 'bn'
                  ? 'অ্যাডমিন কর্তৃক বাতিলকৃত'
                  : 'ACCESS REJECTED'
                : langUI === 'bn'
                ? 'অ্যাডমিন অ্যাপ্রুভালের অপেক্ষায়'
                : 'PENDING ADMIN APPROVAL'}
            </span>

            <h1 className="mt-3 text-2xl font-bold text-white">
              {isRejected
                ? langUI === 'bn'
                  ? 'আপনার অ্যাক্সেস অনুমোদিত হয়নি'
                  : 'Account Access Declined'
                : langUI === 'bn'
                ? 'আপনার অ্যাকাউন্ট তৈরি হয়েছে!'
                : 'Your Account Is Awaiting Approval'}
            </h1>

            <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-400">
              {isRejected
                ? langUI === 'bn'
                  ? 'দুঃখিত, এই স্টুডিওর অ্যাডমিন আপনার অ্যাকাউন্টটি অনুমোদন করেননি। অনুগ্রহ করে অ্যাডমিনের সাথে যোগাযোগ করুন।'
                  : 'An administrator has declined access for this account. Please contact your workspace administrator.'
                : langUI === 'bn'
                ? `স্বাগতম ${user.full_name} (${user.email})। নিরাপত্তার জন্য অ্যাডমিন আপনার অ্যাকাউন্ট অ্যাপ্রুভ না করা পর্যন্ত স্টুডিওর কোনো ফিচার ব্যবহার করা যাবে না।`
                : `Welcome ${user.full_name} (${user.email}). For workspace safety, all studio tools remain locked until an administrator approves your account.`}
            </p>

            {/* Security lock checklist */}
            <div className="mt-6 w-full space-y-2 rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 text-left text-xs">
              <div className="flex items-center gap-2 text-emerald-400">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{langUI === 'bn' ? 'রেজিস্ট্রেশন সম্পন্ন হয়েছে' : 'Registration verified & recorded'}</span>
              </div>
              <div className="flex items-center gap-2 text-amber-300">
                <Lock className="h-4 w-4 shrink-0" />
                <span>
                  {langUI === 'bn'
                    ? 'স্টুডিও, ভিডিও ক্রিয়েটর ও সেটিংস লক করা আছে'
                    : 'Studio tools & settings remain locked until approved'}
                </span>
              </div>
            </div>

            <div className="mt-6 flex w-full flex-col gap-2.5 sm:flex-row">
              {!isRejected && (
                <button
                  onClick={async () => {
                    setChecking(true);
                    await onRefreshMe();
                    setChecking(false);
                  }}
                  disabled={checking}
                  className="glow-lime flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#C8FF00] py-3 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                >
                  <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
                  {langUI === 'bn' ? 'অ্যাপ্রুভাল স্ট্যাটাস চেক করুন' : 'Check Approval Status'}
                </button>
              )}
              <button
                onClick={onLogout}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 py-3 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                {langUI === 'bn' ? 'লগআউট করুন' : 'Sign Out'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Login / Register Split Portal
  return (
    <div className="flex min-h-screen bg-[#080A0F] bg-grid-pattern">
      {/* Left Architectural Showcase */}
      <div className="hidden flex-1 flex-col justify-between border-r border-slate-800/80 bg-gradient-to-br from-[#101522] via-[#0B0F1A] to-[#080A0F] p-10 lg:flex">
        <div className="flex items-center gap-3">
          <BrandLogo size="lg" />
          <div>
            <div className="text-base font-extrabold text-white">ReelForge Studio</div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-[#C8FF00]">
              Smart Creator Workspace
            </div>
          </div>
        </div>

        <div className="my-auto max-w-lg space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#C8FF00]/30 bg-[#C8FF00]/10 px-3 py-1 text-xs font-semibold text-[#C8FF00]">
            <ShieldCheck className="h-3.5 w-3.5" />
            {langUI === 'bn' ? 'প্রাইভেট ও অ্যাডমিন-সুরক্ষিত স্টুডিও' : 'Private & Admin-Protected Studio'}
          </div>
          <h1 className="text-3xl font-extrabold leading-tight text-white">
            {langUI === 'bn'
              ? 'আপনার স্মার্ট ভিডিও ক্রিয়েটর — এখন আরও সহজ ও সুরক্ষিত'
              : 'Create, Review & Publish Short Videos Automatically'}
          </h1>
          <p className="text-sm leading-relaxed text-slate-400">
            {langUI === 'bn'
              ? 'ট্রেন্ডিং আইডিয়া খোঁজা, স্ক্রিপ্ট লেখা, ভয়েস ও ক্যাপশনসহ HD রিল তৈরি, ১-ট্যাপ অ্যাপ্রুভাল এবং গ্রোথ ট্র্যাকিং—সব এক জায়গায়।'
              : 'Find trending topics, write scripts, generate HD vertical videos with voice & captions, approve in 1 tap, and grow smarter every week.'}
          </p>

          {/* Theme-Aware Mini SVG Architecture Preview */}
          <div className="rounded-2xl border border-slate-800 bg-[#0B0E16]/90 p-5">
            <svg viewBox="0 0 460 120" className="w-full h-auto">
              <defs>
                <linearGradient id="authLine" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor={theme === 'light' ? '#0284C7' : '#38BDF8'} />
                  <stop offset="50%" stopColor={theme === 'light' ? '#65A30D' : '#C8FF00'} />
                  <stop offset="100%" stopColor={theme === 'light' ? '#059669' : '#10B981'} />
                </linearGradient>
              </defs>
              <line x1="55" y1="60" x2="405" y2="60" stroke="url(#authLine)" strokeWidth="3" strokeDasharray="6 4" className="animate-dash-flow" />
              {[
                { x: 20, label: 'Ideas', sub: '10× Viral' },
                { x: 112, label: 'Script', sub: 'Auto Check' },
                { x: 204, label: 'Video', sub: 'HD Vertical' },
                { x: 296, label: 'Approve', sub: '1-Tap Yes' },
                { x: 388, label: 'Grow', sub: 'Smart Loop' },
              ].map((n, i) => (
                <g key={i} transform={`translate(${n.x}, 28)`}>
                  <rect
                    width="74"
                    height="64"
                    rx="12"
                    fill={theme === 'light' ? (i === 2 ? '#F7FEE7' : '#FFFFFF') : '#121826'}
                    stroke={i === 2 ? (theme === 'light' ? '#65A30D' : '#C8FF00') : theme === 'light' ? '#CBD5E1' : '#2D3A54'}
                    strokeWidth="2"
                  />
                  <text x="37" y="29" textAnchor="middle" fill={theme === 'light' ? '#0F172A' : '#FFFFFF'} fontSize="10.5" fontWeight="700">
                    {n.label}
                  </text>
                  <text
                    x="37"
                    y="47"
                    textAnchor="middle"
                    fill={i === 2 ? (theme === 'light' ? '#4D7C0F' : '#C8FF00') : theme === 'light' ? '#64748B' : '#94A3B8'}
                    fontSize="8.5"
                    fontWeight="600"
                  >
                    {n.sub}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Private Admin-Protected Workspace</span>
          <span>Dark & Light Theme</span>
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex flex-1 flex-col items-center justify-center p-6 sm:p-10">
        <div className="mb-6 flex w-full max-w-md items-center justify-between">
          <div className="flex items-center gap-2 lg:hidden">
            <BrandLogo size="sm" />
            <span className="text-sm font-extrabold text-white">ReelForge</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={onToggleTheme}
              className="rounded-xl border border-slate-800 bg-[#10141F] p-2 text-slate-300 hover:border-[#C8FF00]/50 cursor-pointer"
              title="Toggle Light / Dark Mode"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-[#C8FF00]" /> : <Moon className="h-4 w-4 text-slate-700" />}
            </button>
            <div className="flex rounded-xl border border-slate-800 bg-[#10141F] p-0.5 text-xs">
              <button
                onClick={() => onToggleLang('en')}
                className={`rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
                  langUI === 'en' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400'
                }`}
              >
                EN
              </button>
              <button
                onClick={() => onToggleLang('bn')}
                className={`rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
                  langUI === 'bn' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400'
                }`}
              >
                বাংলা
              </button>
            </div>
          </div>
        </div>

        <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-[#10141F] p-7 shadow-2xl">
          {/* Mode Tabs */}
          <div className="grid grid-cols-2 rounded-xl border border-slate-800 bg-[#0A0D14] p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 transition cursor-pointer ${
                mode === 'login' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              {langUI === 'bn' ? 'সাইন ইন (Login)' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 transition cursor-pointer ${
                mode === 'register' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              {langUI === 'bn' ? 'রেজিস্ট্রেশন' : 'Request Access'}
            </button>
          </div>

          <div className="mt-5">
            <h2 className="text-xl font-bold text-white">
              {mode === 'login'
                ? langUI === 'bn'
                  ? 'স্টুডিওতে লগইন করুন'
                  : 'Welcome back to Studio'
                : langUI === 'bn'
                ? 'নতুন অ্যাকাউন্ট রেজিস্ট্রেশন'
                : 'Request Studio Account'}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {mode === 'login'
                ? langUI === 'bn'
                  ? 'আপনার অনুমোদিত ইমেইল ও পাসওয়ার্ড দিয়ে প্রবেশ করুন।'
                  : 'Sign in with your approved account credentials.'
                : langUI === 'bn'
                ? 'রেজিস্ট্রেশনের পর অ্যাডমিন অ্যাপ্রুভ করলেই আপনি স্টুডিও ব্যবহার করতে পারবেন।'
                : 'New accounts stay locked until an administrator approves access.'}
            </p>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-300">
              {error}
            </div>
          )}
          {info && (
            <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-300">
              {info}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  {langUI === 'bn' ? 'আপনার পূর্ণ নাম' : 'Full Name'}
                </label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Tariq Rahman"
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                {langUI === 'bn' ? 'ইমেইল অ্যাড্রেস' : 'Email Address'}
              </label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@yourdomain.com"
                className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#C8FF00] focus:outline-none"
              />
            </div>

            {mode === 'reset' && resetStep === 'confirm' && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  {langUI === 'bn' ? '৬-ডিজিট রিসেট কোড' : '6-Digit Reset Code'}
                </label>
                <input
                  required
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3.5 py-2.5 font-mono text-sm text-[#C8FF00] placeholder-slate-500 focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
            )}

            {(mode !== 'reset' || resetStep === 'confirm') && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-300">
                    {mode === 'reset'
                      ? langUI === 'bn'
                        ? 'নতুন পাসওয়ার্ড'
                        : 'New Password'
                      : langUI === 'bn'
                      ? 'পাসওয়ার্ড'
                      : 'Password'}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setResetStep('request');
                        setError(null);
                        setInfo(null);
                      }}
                      className="text-[11px] font-bold text-[#C8FF00] hover:underline cursor-pointer"
                    >
                      {langUI === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot password?'}
                    </button>
                  )}
                </div>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="glow-lime flex w-full items-center justify-center gap-2 rounded-xl bg-[#C8FF00] py-3 text-sm font-bold text-slate-950 transition hover:bg-[#d8ff40] disabled:opacity-60 cursor-pointer"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === 'reset'
                ? resetStep === 'request'
                  ? langUI === 'bn'
                    ? 'রিসেট কোড পাঠান'
                    : 'Request Reset Code'
                  : langUI === 'bn'
                  ? 'নতুন পাসওয়ার্ড সেট করুন'
                  : 'Set New Password'
                : mode === 'login'
                ? langUI === 'bn'
                  ? 'সাইন ইন করুন'
                  : 'Sign In to Studio'
                : langUI === 'bn'
                ? 'রেজিস্ট্রেশন সাবমিট করুন'
                : 'Submit Registration for Approval'}
            </button>
            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setResetStep('request');
                  setError(null);
                }}
                className="w-full text-center text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
              >
                ← {langUI === 'bn' ? 'সাইন ইন-এ ফিরে যান' : 'Back to Sign In'}
              </button>
            )}
          </form>

          <div className="mt-5 flex items-center justify-center gap-3 border-t border-slate-800/80 pt-4 text-[11px] font-semibold text-slate-400">
            <a href="/terms" target="_blank" rel="noreferrer" className="hover:text-[#C8FF00] transition">
              {langUI === 'bn' ? 'ব্যবহারের শর্তাবলী (Terms)' : 'Terms of Service'}
            </a>
            <span className="text-slate-600">·</span>
            <a href="/privacy" target="_blank" rel="noreferrer" className="hover:text-[#C8FF00] transition">
              {langUI === 'bn' ? 'গোপনীয়তা নীতি (Privacy)' : 'Privacy Policy'}
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

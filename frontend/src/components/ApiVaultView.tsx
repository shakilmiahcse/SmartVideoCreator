import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Bot,
  CheckCircle2,
  Clapperboard,
  Clock,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Mic,
  Palette,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Wand2,
  XCircle,
  Zap,
} from 'lucide-react';
import { api } from '../api';
import type { SettingItem } from '../types';
import { ConnectionGuideModal, type GuideProviderId } from './ui/ConnectionGuideModal';
import { PLATFORM_META, SocialBadgeIcon } from './ui/SocialIcons';
import { useSwal } from './ui/SweetAlert';

interface Props {
  settings: SettingItem[];
  langUI: 'en' | 'bn';
  onSaved: () => void;
}

const ACCENT_PRESETS = ['#C8FF00', '#38BDF8', '#A855F7', '#FB7185', '#F59E0B', '#10B981'];

type SettingsTab = 'social' | 'ai_voice' | 'video' | 'strategy' | 'automation';

export const ApiVaultView: React.FC<Props> = ({ settings, langUI, onSaved }) => {
  const swal = useSwal();
  const [subTab, setSubTab] = useState<SettingsTab>('social');
  const [form, setForm] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [testing, setTesting] = useState<Record<string, boolean>>({});
  const [testResult, setTestResult] = useState<Record<string, { ok: boolean; message: string }>>({});
  const [guideProvider, setGuideProvider] = useState<GuideProviderId | null>(null);

  useEffect(() => {
    const map: Record<string, string> = {};
    settings.forEach((s) => {
      map[s.key] = s.value;
    });
    setForm(map);
  }, [settings]);

  const metaByKey = React.useMemo(() => {
    const m: Record<string, SettingItem> = {};
    settings.forEach((s) => (m[s.key] = s));
    return m;
  }, [settings]);

  const setVal = (key: string, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const toggleDefaultPlatform = (platformId: string) => {
    const current = (form.default_platforms || 'instagram,tiktok,youtube_shorts')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const next = current.includes(platformId)
      ? current.filter((x) => x !== platformId)
      : [...current, platformId];
    setVal('default_platforms', next.length ? next.join(',') : 'instagram');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.updateSettings(form);
      swal.toast(
        langUI === 'bn' ? 'সব সেটিংস সফলভাবে সেভ হয়েছে ✓' : 'All settings saved ✓',
        'success'
      );
      onSaved();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Save failed', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleResetRecommended = async () => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'রেকমেন্ডেড ডিফল্ট রিস্টোর করবেন?' : 'Restore Recommended Defaults?',
      text:
        langUI === 'bn'
          ? 'সব স্টুডিও সেটিংস রেকমেন্ডেড মানে ফিরে যাবে (আপনার কানেক্টেড কীগুলো সুরক্ষিত থাকবে)।'
          : 'Resets studio preferences to recommended values while keeping all connected app keys safe.',
      variant: 'warning',
      confirmText: langUI === 'bn' ? 'হ্যাঁ, রিস্টোর করুন' : 'Yes, Restore',
    });
    if (!ok) return;
    setResetting(true);
    try {
      await api.resetSettingsDefaults();
      swal.toast(
        langUI === 'bn' ? 'রেকমেন্ডেড ডিফল্ট রিস্টোর হয়েছে ✓' : 'Recommended defaults restored ✓',
        'success'
      );
      onSaved();
    } finally {
      setResetting(false);
    }
  };

  const handleTest = async (provider: string) => {
    setTesting((p) => ({ ...p, [provider]: true }));
    try {
      await api.updateSettings(form);
      const res = await api.testConnection(provider);
      setTestResult((p) => ({ ...p, [provider]: res }));
      swal.toast(res.message, res.ok ? 'success' : 'warning');
      onSaved();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection failed';
      setTestResult((p) => ({ ...p, [provider]: { ok: false, message: msg } }));
      swal.toast(msg, 'danger');
    } finally {
      setTesting((p) => ({ ...p, [provider]: false }));
    }
  };

  const statusPill = (isConnected: boolean) => (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
        isConnected
          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
          : 'bg-slate-800 text-slate-400 border border-slate-700'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-slate-500'}`} />
      {isConnected ? (langUI === 'bn' ? 'কানেক্টেড' : 'CONNECTED') : langUI === 'bn' ? 'সেট নেই' : 'NOT SET'}
    </span>
  );

  const guideButton = (provider: GuideProviderId) => (
    <button
      type="button"
      onClick={() => setGuideProvider(provider)}
      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-300 transition hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
      title={langUI === 'bn' ? 'কীভাবে কানেক্ট করবেন?' : 'Step-by-step setup guide'}
    >
      <BookOpen className="h-3 w-3 text-[#C8FF00]" />
      <span>{langUI === 'bn' ? 'গাইড' : 'Guide'}</span>
    </button>
  );

  const renderSecretInput = (
    key: string,
    label: string,
    placeholder: string,
    testProvider?: string
  ) => {
    const isShown = !!revealed[key];
    const tRes = testProvider ? testResult[testProvider] : undefined;

    return (
      <div className="space-y-1.5">
        <label className="block text-xs font-semibold text-slate-300">{label}</label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <input
              type={isShown ? 'text' : 'password'}
              value={form[key] ?? ''}
              onChange={(e) => setVal(key, e.target.value)}
              placeholder={placeholder}
              className="w-full rounded-xl border border-slate-800 bg-[#080B12] py-2.5 pl-3.5 pr-10 font-mono text-xs text-white placeholder-slate-500 focus:border-[#C8FF00] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setRevealed((r) => ({ ...r, [key]: !r[key] }))}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200 cursor-pointer"
            >
              {isShown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {testProvider && (
            <button
              type="button"
              disabled={!!testing[testProvider]}
              onClick={() => handleTest(testProvider)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-200 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
            >
              {testing[testProvider] ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Zap className="h-3.5 w-3.5 text-[#C8FF00]" />
              )}
              Test
            </button>
          )}
        </div>
        {tRes && (
          <div className={`flex items-center gap-1.5 text-[11px] font-semibold ${tRes.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
            {tRes.ok ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <XCircle className="h-3.5 w-3.5 shrink-0" />}
            <span>{tRes.message}</span>
          </div>
        )}
      </div>
    );
  };

  const activeDefaultPlatforms = (form.default_platforms || 'instagram,tiktok,youtube_shorts')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div className="space-y-6 pb-10 animate-fade-up">
      {/* Top Sticky Action Header */}
      <div className="sticky top-14 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#0E1320]/95 px-5 py-3.5 backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#C8FF00]/15 text-[#C8FF00]">
            <Sliders className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white">
              {langUI === 'bn' ? 'সেটিংস ও সোশ্যাল চ্যানেল' : 'Settings & Social Channels'}
            </h1>
            <div className="text-[11px] font-semibold text-emerald-400">
              {langUI === 'bn' ? 'রেকমেন্ডেড ডিফল্ট চালু আছে ✓' : 'Recommended profile active ✓'}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetRecommended}
            disabled={resetting}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:border-[#C8FF00]/50 hover:text-white cursor-pointer"
          >
            {resetting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5 text-[#C8FF00]" />}
            {langUI === 'bn' ? 'ডিফল্ট রিস্টোর' : 'Reset Defaults'}
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="glow-lime inline-flex items-center gap-2 rounded-xl bg-[#C8FF00] px-5 py-2 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] disabled:opacity-60 cursor-pointer"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {langUI === 'bn' ? 'সেভ করুন' : 'Save Changes'}
          </button>
        </div>
      </div>

      {/* 5 Clean Visual Organization Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-2xl border border-slate-800 bg-[#10141F] p-1">
          {[
            { id: 'social', label: langUI === 'bn' ? 'সোশ্যাল মিডিয়া' : 'Social Channels', icon: Globe },
            { id: 'ai_voice', label: langUI === 'bn' ? 'AI ও ভয়েস অ্যাপস' : 'AI & Voice Apps', icon: KeyRound },
            { id: 'video', label: langUI === 'bn' ? 'ভিডিও ও ক্যাপশন' : 'Video & Captions', icon: Clapperboard },
            { id: 'strategy', label: langUI === 'bn' ? 'ব্র্যান্ড স্টাইল' : 'Brand Style', icon: Wand2 },
            { id: 'automation', label: langUI === 'bn' ? 'সময় ও অটো-গ্রোথ' : 'Schedule & Growth', icon: Clock },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id as SettingsTab)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                  subTab === t.id ? 'bg-[#C8FF00] text-slate-950 shadow-sm' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          {langUI === 'bn' ? 'নিরাপদে সংরক্ষিত' : 'Private & Encrypted'}
        </span>
      </div>

      {/* ================= TAB 1: DEDICATED PER-PLATFORM SOCIAL CHANNELS (WITH FACEBOOK + GUIDES + LIVE TEST!) ================= */}
      {subTab === 'social' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {/* 1. FACEBOOK PAGE REELS CARD */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden shadow-sm transition hover:border-blue-500/40">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <SocialBadgeIcon platform="facebook" />
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-extrabold text-white">Facebook Page Reels</h2>
                  <p className="truncate text-[11px] text-slate-400">Auto-publish reels directly to your Facebook Page</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {guideButton('facebook')}
                {statusPill(!!metaByKey.facebook_page_access_token?.configured)}
              </div>
            </div>
            <div className="space-y-4 p-5">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">Facebook Page ID</label>
                <input
                  value={form.facebook_page_id || ''}
                  onChange={(e) => setVal('facebook_page_id', e.target.value)}
                  placeholder="e.g. 1048291042..."
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3.5 py-2.5 font-mono text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
              {renderSecretInput('facebook_page_access_token', 'Facebook Page Access Token', 'Paste your Page token...', 'facebook')}
            </div>
          </div>

          {/* 2. INSTAGRAM CARD */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden shadow-sm transition hover:border-pink-500/40">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <SocialBadgeIcon platform="instagram" />
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-extrabold text-white">Instagram Reels & Auto-DM</h2>
                  <p className="truncate text-[11px] text-slate-400">Auto-post reels & reply to keyword comments safely</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {guideButton('instagram')}
                {statusPill(!!metaByKey.meta_access_token?.configured || !!metaByKey.manychat_api_key?.configured)}
              </div>
            </div>
            <div className="space-y-4 p-5">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">Instagram Business Account ID</label>
                <input
                  value={form.meta_ig_account_id || ''}
                  onChange={(e) => setVal('meta_ig_account_id', e.target.value)}
                  placeholder="e.g. 17841400..."
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3.5 py-2.5 font-mono text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
              {renderSecretInput('meta_access_token', 'Instagram / Meta Access Token', 'Paste your Meta token...', 'instagram')}
              {renderSecretInput('manychat_api_key', 'ManyChat Key (Safe Keyword Auto-DM)', 'Optional — sends guides to commenters', 'manychat')}
            </div>
          </div>

          {/* 3. YOUTUBE SHORTS CARD */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden shadow-sm transition hover:border-red-500/40">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <SocialBadgeIcon platform="youtube" />
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-extrabold text-white">YouTube Shorts</h2>
                  <p className="truncate text-[11px] text-slate-400">Find viral Shorts trends & publish Shorts</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {guideButton('youtube')}
                {statusPill(!!metaByKey.youtube_api_key?.configured)}
              </div>
            </div>
            <div className="space-y-4 p-5">
              {renderSecretInput('youtube_api_key', 'YouTube API Key', 'AIzaSy...', 'youtube')}
              <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3 text-[11px] text-slate-400">
                Powers the <strong className="text-white">Trending Ideas</strong> finder safely without risking account limits.
              </div>
            </div>
          </div>

          {/* 4. TIKTOK CARD */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden shadow-sm transition hover:border-slate-600">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <SocialBadgeIcon platform="tiktok" />
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-extrabold text-white">TikTok</h2>
                  <p className="truncate text-[11px] text-slate-400">Send vertical videos directly to TikTok drafts or feed</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {guideButton('tiktok')}
                {statusPill(!!metaByKey.tiktok_access_token?.configured)}
              </div>
            </div>
            <div className="space-y-4 p-5">
              {renderSecretInput('tiktok_access_token', 'TikTok Access Token', 'Paste your TikTok creator token...', 'tiktok')}
            </div>
          </div>

          {/* 5. TELEGRAM 1-TAP APPROVAL & DIRECT VIDEO UPLOAD CARD */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden shadow-sm transition hover:border-sky-500/40">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <SocialBadgeIcon platform="telegram" />
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-extrabold text-white">Telegram Approval & Direct Upload</h2>
                  <p className="truncate text-[11px] text-slate-400">1-Tap approve AI reels OR send videos straight from your phone</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {guideButton('telegram')}
                {statusPill(!!metaByKey.telegram_bot_token?.configured)}
              </div>
            </div>
            <div className="space-y-4 p-5">
              {renderSecretInput('telegram_bot_token', 'Telegram Bot Token (from @BotFather)', '123456789:AAH...', 'telegram')}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">Your Telegram Chat ID</label>
                <input
                  value={form.telegram_chat_id || ''}
                  onChange={(e) => setVal('telegram_chat_id', e.target.value)}
                  placeholder="e.g. 582910421"
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3.5 py-2.5 font-mono text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* 6. ALL-IN-ONE SCHEDULER (POSTIZ) CARD */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden shadow-sm transition hover:border-[#C8FF00]/40">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#C8FF00]/15 text-[#C8FF00]">
                  <Globe className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-extrabold text-white">All-in-One Publisher (Postiz)</h2>
                  <p className="truncate text-[11px] text-slate-400">
                    Connect once to publish across FB, IG, TikTok & YouTube together
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {guideButton('postiz')}
                {statusPill(!!metaByKey.postiz_api_key?.configured)}
              </div>
            </div>
            <div className="space-y-4 p-5">
              {renderSecretInput('postiz_api_key', 'Postiz Access Key', 'Paste your Postiz key...', 'postiz')}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">Publish URL</label>
                <input
                  value={form.postiz_endpoint || ''}
                  onChange={(e) => setVal('postiz_endpoint', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3.5 py-2.5 font-mono text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: AI WRITERS & VOICE APPS (WITH GUIDE MODALS!) ================= */}
      {subTab === 'ai_voice' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {/* Claude Card */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                  <Bot className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-extrabold text-white">Claude (Recommended Writer)</h2>
                  <p className="truncate text-[11px] text-slate-400">Best for human-sounding scripts & fact-checking</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {guideButton('claude')}
                {statusPill(!!metaByKey.anthropic_api_key?.configured)}
              </div>
            </div>
            <div className="p-5">
              {renderSecretInput('anthropic_api_key', 'Claude API Key', 'sk-ant-api03-...', 'claude')}
            </div>
          </div>

          {/* Google Gemini Card */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                  <Bot className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-extrabold text-white">Google Gemini</h2>
                  <p className="truncate text-[11px] text-slate-400">Great backup writer & optional AI artwork generator</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {guideButton('gemini')}
                {statusPill(!!metaByKey.gemini_api_key?.configured)}
              </div>
            </div>
            <div className="p-5">
              {renderSecretInput('gemini_api_key', 'Gemini API Key', 'AIzaSy...', 'gemini')}
            </div>
          </div>

          {/* OpenAI Card */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                  <Bot className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-extrabold text-white">OpenAI GPT</h2>
                  <p className="truncate text-[11px] text-slate-400">Optional script writer, voice & image support</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {guideButton('openai')}
                {statusPill(!!metaByKey.openai_api_key?.configured)}
              </div>
            </div>
            <div className="p-5">
              {renderSecretInput('openai_api_key', 'OpenAI API Key', 'sk-proj-...', 'openai')}
            </div>
          </div>

          {/* ElevenLabs Voice Card */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-purple-500/15 text-purple-400">
                  <Mic className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-extrabold text-white">ElevenLabs Studio Voice</h2>
                  <p className="truncate text-[11px] text-slate-400">Optional premium voice (built-in free voice already works)</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {guideButton('elevenlabs')}
                {statusPill(!!metaByKey.elevenlabs_api_key?.configured)}
              </div>
            </div>
            <div className="space-y-3 p-5">
              {renderSecretInput('elevenlabs_api_key', 'ElevenLabs API Key', 'sk_...', 'elevenlabs')}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Voice ID</label>
                <input
                  value={form.elevenlabs_voice_id || ''}
                  onChange={(e) => setVal('elevenlabs_voice_id', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 font-mono text-xs text-white"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 3: VIDEO, VOICE & CAPTIONS ================= */}
      {subTab === 'video' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
              <div className="rounded-xl bg-[#C8FF00]/15 p-2 text-[#C8FF00]">
                <Clapperboard className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">Video Format & Quality</h2>
                <p className="text-[11px] text-slate-400">Choose your video shape, smoothness & style</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                { id: '1080x1920', ratio: '9:16', label: 'Reels HD', box: 'h-9 w-5' },
                { id: '720x1280', ratio: '9:16', label: 'Fast 720p', box: 'h-8 w-4' },
                { id: '1080x1080', ratio: '1:1', label: 'Square', box: 'h-7 w-7' },
                { id: '1920x1080', ratio: '16:9', label: 'YouTube', box: 'h-5 w-9' },
              ].map((opt) => {
                const active = (form.video_resolution || '1080x1920') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setVal('video_resolution', opt.id)}
                    className={`flex flex-col items-center justify-center rounded-xl border p-2.5 transition cursor-pointer ${
                      active ? 'border-[#C8FF00] bg-[#C8FF00]/12' : 'border-slate-800 bg-[#0A0D14] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex h-10 items-center justify-center">
                      <div
                        className={`${opt.box} rounded border-2 ${
                          active ? 'border-[#C8FF00] bg-[#C8FF00]/20' : 'border-slate-500 bg-slate-800'
                        }`}
                      />
                    </div>
                    <span className="mt-1 font-mono text-[11px] font-bold text-white">{opt.ratio}</span>
                    <span className="text-[10px] text-slate-400">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Smoothness</label>
                <select
                  value={form.video_fps || '30'}
                  onChange={(e) => setVal('video_fps', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                >
                  <option value="24">24 FPS (Film)</option>
                  <option value="30">30 FPS (Rec)</option>
                  <option value="60">60 FPS (Ultra)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Quality</label>
                <select
                  value={form.video_crf || '21'}
                  onChange={(e) => setVal('video_crf', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                >
                  <option value="18">Ultra HD</option>
                  <option value="21">Balanced HD (Rec)</option>
                  <option value="25">Fast Light</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Default Look</label>
                <select
                  value={form.default_visual_style || 'motion_cards'}
                  onChange={(e) => setVal('default_visual_style', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                >
                  <option value="motion_cards">Motion Cards</option>
                  <option value="blocky_3d">Blocky 3D</option>
                  <option value="stick_figures">Stick Figures</option>
                  <option value="linocut">Linocut</option>
                  <option value="cats">Mascot Cats</option>
                </select>
              </div>
            </div>

            <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-3 text-xs font-semibold text-slate-200 cursor-pointer">
              <span>Smooth Zoom Motion Effect</span>
              <input
                type="checkbox"
                checked={(form.ken_burns_motion || 'true') === 'true'}
                onChange={(e) => setVal('ken_burns_motion', e.target.checked ? 'true' : 'false')}
                className="accent-[#C8FF00]"
              />
            </label>
          </div>

          {/* Captions & Brand */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
              <div className="rounded-xl bg-purple-500/15 p-2 text-purple-400">
                <Palette className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">Subtitles & Brand Look</h2>
                <p className="text-[11px] text-slate-400">Word-by-word captions, watermark & brand color</p>
              </div>
            </div>

            <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-xs font-semibold text-slate-200 cursor-pointer">
              <span>Show Animated Subtitles (Recommended)</span>
              <input
                type="checkbox"
                checked={(form.caption_enabled || 'true') === 'true'}
                onChange={(e) => setVal('caption_enabled', e.target.checked ? 'true' : 'false')}
                className="accent-[#C8FF00]"
              />
            </label>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">Words / Line</label>
                <select
                  value={form.caption_words_per_chunk || '4'}
                  onChange={(e) => setVal('caption_words_per_chunk', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-2.5 py-2 text-xs text-white"
                >
                  <option value="2">2 words</option>
                  <option value="3">3 words</option>
                  <option value="4">4 words (Rec)</option>
                  <option value="5">5 words</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">Text Size</label>
                <input
                  type="number"
                  min={36}
                  max={88}
                  value={form.caption_font_size || '62'}
                  onChange={(e) => setVal('caption_font_size', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 font-mono text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">Position</label>
                <select
                  value={form.caption_position || 'bottom'}
                  onChange={(e) => setVal('caption_position', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-2.5 py-2 text-xs text-white"
                >
                  <option value="bottom">Bottom (Rec)</option>
                  <option value="center">Center</option>
                  <option value="top">Top</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Brand Handle Watermark</label>
                <input
                  value={form.brand_handle || ''}
                  onChange={(e) => setVal('brand_handle', e.target.value)}
                  placeholder="@YOURBRAND"
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 font-mono text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">Brand Highlight Color</label>
                <div className="flex items-center gap-1.5">
                  {ACCENT_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setVal('accent_color', c)}
                      className={`h-7 w-7 rounded-lg border-2 transition cursor-pointer ${
                        form.accent_color === c ? 'border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Voiceover Selection */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4 xl:col-span-2">
            <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
              <div className="rounded-xl bg-sky-500/15 p-2 text-sky-400">
                <Mic className="h-5 w-5" />
              </div>
              <h2 className="text-sm font-bold text-white">Voice & Speaking Speed</h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Voice Engine</label>
                <select
                  value={form.tts_provider || 'edge_tts'}
                  onChange={(e) => setVal('tts_provider', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="edge_tts">Built-in Free Voice (Rec)</option>
                  <option value="elevenlabs">ElevenLabs Premium</option>
                  <option value="openai_tts">OpenAI Voice</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">English Voice</label>
                <select
                  value={form.edge_voice_en || 'en-GB-RyanNeural'}
                  onChange={(e) => setVal('edge_voice_en', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="en-GB-RyanNeural">Ryan (UK Creator · Rec)</option>
                  <option value="en-US-AndrewNeural">Andrew (US Male)</option>
                  <option value="en-US-AvaNeural">Ava (US Female)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Bengali Voice (বাংলা)</label>
                <select
                  value={form.edge_voice_bn || 'bn-BD-PradeepNeural'}
                  onChange={(e) => setVal('edge_voice_bn', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="bn-BD-PradeepNeural">Pradeep (BD Male · Rec)</option>
                  <option value="bn-BD-NabanitaNeural">Nabanita (BD Female)</option>
                  <option value="bn-IN-BashkarNeural">Bashkar (Kolkata Male)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Speaking Speed</label>
                <select
                  value={form.tts_speech_rate || '+4%'}
                  onChange={(e) => setVal('tts_speech_rate', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="-5%">Calm (-5%)</option>
                  <option value="+0%">Normal</option>
                  <option value="+4%">Energetic (+4% · Rec)</option>
                  <option value="+10%">Fast (+10%)</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 4: BRAND STYLE & WRITING ================= */}
      {subTab === 'strategy' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <h2 className="text-sm font-bold text-white">Writing Assistant & Quality Checks</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Preferred Writer</label>
                <select
                  value={form.primary_llm || 'claude'}
                  onChange={(e) => setVal('primary_llm', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="claude">Claude (Recommended)</option>
                  <option value="gemini">Google Gemini</option>
                  <option value="openai">OpenAI GPT</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Video Length (Scenes)</label>
                <select
                  value={form.scene_count || '5'}
                  onChange={(e) => setVal('scene_count', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="3">Short (~20 sec)</option>
                  <option value="5">Standard (~35-45 sec · Rec)</option>
                  <option value="7">Detailed (~60 sec)</option>
                </select>
              </div>
            </div>
            <div className="space-y-2.5">
              <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-3 text-xs text-slate-200 cursor-pointer">
                <span>Auto Fact-Check & Fix Overstatements</span>
                <input
                  type="checkbox"
                  checked={(form.enable_fact_check || 'true') === 'true'}
                  onChange={(e) => setVal('enable_fact_check', e.target.checked ? 'true' : 'false')}
                  className="accent-[#C8FF00]"
                />
              </label>
              <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-3 text-xs text-slate-200 cursor-pointer">
                <span>Auto Visual Quality Check</span>
                <input
                  type="checkbox"
                  checked={(form.enable_frame_check || 'true') === 'true'}
                  onChange={(e) => setVal('enable_frame_check', e.target.checked ? 'true' : 'false')}
                  className="accent-[#C8FF00]"
                />
              </label>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <h2 className="text-sm font-bold text-white">Your Brand Voice & Audience</h2>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Main Topic</label>
                <input
                  value={form.default_niche || ''}
                  onChange={(e) => setVal('default_niche', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Language</label>
                <select
                  value={form.default_language || 'en'}
                  onChange={(e) => setVal('default_language', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                >
                  <option value="en">English</option>
                  <option value="bn">বাংলা</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Comment Word</label>
                <input
                  value={form.default_cta_keyword || ''}
                  onChange={(e) => setVal('default_cta_keyword', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 font-mono text-xs text-[#C8FF00]"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">Speaking Tone</label>
              <input
                value={form.brand_tone || ''}
                onChange={(e) => setVal('brand_tone', e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">Custom Brand Rules</label>
              <textarea
                rows={2}
                value={form.custom_system_instructions || ''}
                onChange={(e) => setVal('custom_system_instructions', e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
              />
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 5: SCHEDULE & AUTO-GROWTH ================= */}
      {subTab === 'automation' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <h2 className="text-sm font-bold text-white">Default Posting Channels & Time</h2>
            <div className="grid grid-cols-2 gap-2.5">
              {PLATFORM_META.map((ch) => {
                const on = activeDefaultPlatforms.includes(ch.id);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => toggleDefaultPlatform(ch.id)}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition cursor-pointer ${
                      on
                        ? 'border-[#C8FF00]/60 bg-[#C8FF00]/12 text-white'
                        : 'border-slate-800 bg-[#0A0D14] text-slate-400'
                    }`}
                  >
                    <SocialBadgeIcon platform={ch.id} size="sm" />
                    <span className="truncate">{ch.name}</span>
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Daily Idea Scan Time</label>
                <input
                  type="time"
                  value={form.daily_research_time || '06:00'}
                  onChange={(e) => setVal('daily_research_time', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Best Posting Time</label>
                <input
                  type="time"
                  value={form.daily_publish_time || '19:00'}
                  onChange={(e) => setVal('daily_publish_time', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-xs font-semibold text-slate-200 cursor-pointer">
                <span>Auto-Pilot Daily Generation</span>
                <input
                  type="checkbox"
                  checked={(form.autopilot_enabled || 'true') === 'true'}
                  onChange={(e) => setVal('autopilot_enabled', e.target.checked ? 'true' : 'false')}
                  className="accent-[#C8FF00]"
                />
              </label>
              <select
                value={form.autopilot_frequency || 'daily'}
                onChange={(e) => setVal('autopilot_frequency', e.target.value)}
                className="rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
              >
                <option value="daily">Every Day (Rec)</option>
                <option value="every_2_days">Every 2 Days</option>
                <option value="weekdays">Weekdays Only</option>
              </select>
            </div>
            <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-3 text-xs text-slate-200 cursor-pointer">
              <span>Ask My Approval Before Posting (Recommended)</span>
              <input
                type="checkbox"
                checked={(form.require_human_approval || 'true') === 'true'}
                onChange={(e) => setVal('require_human_approval', e.target.checked ? 'true' : 'false')}
                className="accent-[#C8FF00]"
              />
            </label>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <h2 className="text-sm font-bold text-white">Viral & Growth Thresholds</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Viral Multiplier (×)</label>
                <input
                  type="number"
                  step="0.5"
                  value={form.outlier_multiplier_threshold || '10.0'}
                  onChange={(e) => setVal('outlier_multiplier_threshold', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 font-mono text-xs text-[#C8FF00]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">HIT Video Views Goal</label>
                <input
                  type="number"
                  step={1000}
                  value={form.hit_threshold_views || '50000'}
                  onChange={(e) => setVal('hit_threshold_views', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 font-mono text-xs text-[#C8FF00]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">New Hooks on HIT</label>
                <select
                  value={form.hit_ab_hooks_count || '3'}
                  onChange={(e) => setVal('hit_ab_hooks_count', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                >
                  <option value="2">2 New Openers</option>
                  <option value="3">3 New Openers (Rec)</option>
                  <option value="5">5 New Openers</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Lessons Used Per Video</label>
                <select
                  value={form.auto_inject_lessons_limit || '6'}
                  onChange={(e) => setVal('auto_inject_lessons_limit', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                >
                  <option value="3">Latest 3 Lessons</option>
                  <option value="6">Latest 6 Lessons (Rec)</option>
                  <option value="10">Latest 10 Lessons</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Step-by-step Setup Guide Modal for Every Platform & AI App */}
      <ConnectionGuideModal
        provider={guideProvider}
        langUI={langUI}
        onClose={() => setGuideProvider(null)}
      />
    </div>
  );
};

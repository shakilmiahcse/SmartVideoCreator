import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Clapperboard,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Mic,
  Palette,
  RotateCcw,
  Save,
  Send,
  Share2,
  ShieldCheck,
  Sliders,
  Smartphone,
  UploadCloud,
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

type SettingsTab = 'social' | 'telegram' | 'ai_voice' | 'video' | 'strategy' | 'automation';

const PROVIDER_FORM_KEYS: Record<string, string[]> = {
  claude: ['anthropic_api_key', 'claude_model'],
  gemini: ['gemini_api_key', 'gemini_model'],
  openai: ['openai_api_key', 'openai_model'],
  elevenlabs: ['elevenlabs_api_key', 'elevenlabs_voice_id'],
  telegram: ['telegram_bot_token', 'telegram_chat_id'],
  youtube: ['youtube_api_key'],
  facebook: ['facebook_page_id', 'facebook_page_access_token'],
  instagram: ['meta_ig_account_id', 'meta_access_token'],
  tiktok: ['tiktok_access_token'],
  postiz: ['postiz_api_key', 'postiz_endpoint'],
  manychat: ['manychat_api_key'],
};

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
    const current = (form.default_platforms || 'facebook,instagram,tiktok,youtube_shorts')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const next = current.includes(platformId)
      ? current.filter((x) => x !== platformId)
      : [...current, platformId];
    setVal('default_platforms', next.length ? next.join(',') : 'facebook');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.updateSettings(form);
      swal.toast(
        langUI === 'bn' ? 'সব সেটিংস ও ক্রেডেনশিয়াল ভেরিফাই হয়ে সেভ হয়েছে ✓' : 'Settings & credentials verified and saved ✓',
        'success'
      );
      onSaved();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save failed';
      await swal.confirm({
        title: langUI === 'bn' ? 'ক্রেডেনশিয়াল ভেরিফিকেশন ব্যর্থ হয়েছে' : 'Credential Verification Failed',
        text:
          langUI === 'bn'
            ? `ভুল বা অকার্যকর API কী/টোকেন সেভ করা হয়নি।\n\nকারণ: ${msg}`
            : `Invalid or unverified API credentials were NOT saved.\n\nReason: ${msg}`,
        variant: 'danger',
        confirmText: langUI === 'bn' ? 'ঠিক আছে' : 'Got It',
        cancelText: langUI === 'bn' ? 'বন্ধ করুন' : 'Close',
      });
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
      const overrides: Record<string, string> = {};
      (PROVIDER_FORM_KEYS[provider] || []).forEach((k) => {
        if (form[k] !== undefined) overrides[k] = form[k];
      });
      const res = await api.testConnection(provider, overrides);
      setTestResult((p) => ({ ...p, [provider]: res }));
      swal.toast(res.message, res.ok ? 'success' : 'danger');
      if (res.ok) {
        onSaved();
      }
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
    const hasVal = !!(form[key] || '').trim();

    return (
      <div className="space-y-1.5">
        <label className="block text-xs font-semibold text-slate-300">{label}</label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              name={`vault_secret_${key}`}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              data-bwignore="true"
              value={form[key] ?? ''}
              onChange={(e) => setVal(key, e.target.value)}
              placeholder={placeholder}
              className={`w-full rounded-xl border border-slate-800 bg-[#080B12] py-2.5 pl-3.5 pr-16 font-mono text-xs text-white placeholder-slate-500 focus:border-[#C8FF00] focus:outline-none ${
                isShown ? '' : 'secret-mask-input'
              }`}
            />
            <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
              {hasVal && (
                <button
                  type="button"
                  onClick={() => {
                    setVal(key, '');
                    if (testProvider) {
                      setTestResult((p) => {
                        const next = { ...p };
                        delete next[testProvider];
                        return next;
                      });
                    }
                  }}
                  title={langUI === 'bn' ? 'ক্লিয়ার / ডিসকানেক্ট করুন' : 'Clear / Disconnect'}
                  className="text-slate-500 hover:text-rose-400 cursor-pointer"
                >
                  <XCircle className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setRevealed((r) => ({ ...r, [key]: !r[key] }))}
                className="text-slate-500 hover:text-slate-200 cursor-pointer"
              >
                {isShown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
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
              {langUI === 'bn' ? 'টেস্ট ও কানেক্ট' : 'Verify & Connect'}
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

  const activeDefaultPlatforms = (form.default_platforms || 'facebook,instagram,tiktok,youtube_shorts')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const connectedSocialCount = [
    metaByKey.facebook_page_access_token?.configured,
    metaByKey.meta_access_token?.configured,
    metaByKey.youtube_api_key?.configured,
    metaByKey.tiktok_access_token?.configured,
    metaByKey.postiz_api_key?.configured,
  ].filter(Boolean).length;

  const connectedAiCount = [
    metaByKey.anthropic_api_key?.configured,
    metaByKey.gemini_api_key?.configured,
    metaByKey.openai_api_key?.configured,
    metaByKey.elevenlabs_api_key?.configured,
  ].filter(Boolean).length;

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
              {langUI === 'bn' ? 'সেটিংস ও কানেকশন সেন্টার' : 'Settings & Connections'}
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

      {/* 6 Clear, Purpose-Separated Organization Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-2xl border border-slate-800 bg-[#10141F] p-1">
          {[
            {
              id: 'social',
              label: langUI === 'bn' ? 'সোশ্যাল চ্যানেল' : 'Social Channels',
              icon: Share2,
              badge: connectedSocialCount > 0 ? `${connectedSocialCount}` : undefined,
            },
            {
              id: 'telegram',
              label: langUI === 'bn' ? 'টেলিগ্রাম রিমোট' : 'Telegram Remote',
              icon: Send,
              dot: !!metaByKey.telegram_bot_token?.configured,
            },
            {
              id: 'ai_voice',
              label: langUI === 'bn' ? 'AI ও ভয়েস মডেল' : 'AI & Voice Models',
              icon: KeyRound,
              badge: connectedAiCount > 0 ? `${connectedAiCount}` : undefined,
            },
            { id: 'video', label: langUI === 'bn' ? 'ভিডিও ও ক্যাপশন' : 'Video & Captions', icon: Clapperboard },
            { id: 'strategy', label: langUI === 'bn' ? 'ব্র্যান্ড স্টাইল' : 'Brand Style', icon: Wand2 },
            { id: 'automation', label: langUI === 'bn' ? 'সময় ও অটো-গ্রোথ' : 'Schedule & Growth', icon: Clock },
          ].map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id as SettingsTab)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                  active ? 'bg-[#C8FF00] text-slate-950 shadow-sm' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
                {t.badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                      active ? 'bg-slate-950/15 text-slate-950' : 'bg-emerald-500/20 text-emerald-400'
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
                {t.dot && (
                  <span className={`h-2 w-2 rounded-full ${active ? 'bg-slate-950' : 'bg-emerald-400'}`} />
                )}
              </button>
            );
          })}
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          {langUI === 'bn' ? 'নিরাপদে সংরক্ষিত' : 'Private & Encrypted'}
        </span>
      </div>

      {/* ================= TAB 1: SOCIAL PUBLISHING CHANNELS ONLY ================= */}
      {subTab === 'social' && (
        <div className="space-y-6">
          {/* Block 1 Header: Direct Publishing Channels */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-[#10141F] px-5 py-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                <Share2 className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-white">
                  {langUI === 'bn' ? '১. ডাইরেক্ট সোশ্যাল পাবলিশিং চ্যানেল' : '1. Direct Social Publishing Channels'}
                </h2>
                <p className="text-[11px] text-slate-400">
                  {langUI === 'bn'
                    ? 'আপনার অ্যাপ্রুভ করা রিলস যেসব প্ল্যাটফর্মে অটোমেটিক পাবলিশ হবে'
                    : 'Where your approved reels & uploaded videos automatically publish'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <SocialBadgeIcon platform="facebook" size="sm" />
              <SocialBadgeIcon platform="instagram" size="sm" />
              <SocialBadgeIcon platform="youtube" size="sm" />
              <SocialBadgeIcon platform="tiktok" size="sm" />
            </div>
          </div>

          {/* 4 Dedicated Social Channel Cards */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {/* FACEBOOK PAGE REELS */}
            <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden shadow-sm transition hover:border-blue-500/40">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-4">
                <div className="flex items-center gap-3 min-w-0">
                  <SocialBadgeIcon platform="facebook" />
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-extrabold text-white">Facebook Page Reels</h3>
                    <p className="truncate text-[11px] text-slate-400">
                      {langUI === 'bn' ? 'ফেসবুক পেজে সরাসরি রিলস অটো-পোস্ট' : 'Auto-publish reels directly to your Facebook Page'}
                    </p>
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
                    type="text"
                    name="vault_field_fb_page_num"
                    autoComplete="off"
                    spellCheck={false}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={form.facebook_page_id || ''}
                    onChange={(e) => setVal('facebook_page_id', e.target.value)}
                    placeholder="e.g. 1048291042..."
                    className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3.5 py-2.5 font-mono text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                  />
                </div>
                {renderSecretInput('facebook_page_access_token', 'Facebook Page Access Token', 'Paste your Page token...', 'facebook')}
              </div>
            </div>

            {/* INSTAGRAM REELS & AUTO-DM */}
            <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden shadow-sm transition hover:border-pink-500/40">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-4">
                <div className="flex items-center gap-3 min-w-0">
                  <SocialBadgeIcon platform="instagram" />
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-extrabold text-white">Instagram Reels & Auto-DM</h3>
                    <p className="truncate text-[11px] text-slate-400">
                      {langUI === 'bn' ? 'রিলস অটো-পোস্ট ও কমেন্টে নিরাপদ অটো-DM' : 'Auto-post reels & reply to keyword comments safely'}
                    </p>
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
                    type="text"
                    name="vault_field_ig_biz_num"
                    autoComplete="off"
                    spellCheck={false}
                    data-lpignore="true"
                    data-1p-ignore="true"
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

            {/* YOUTUBE SHORTS */}
            <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden shadow-sm transition hover:border-red-500/40">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-4">
                <div className="flex items-center gap-3 min-w-0">
                  <SocialBadgeIcon platform="youtube" />
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-extrabold text-white">YouTube Shorts</h3>
                    <p className="truncate text-[11px] text-slate-400">
                      {langUI === 'bn' ? 'ভাইরাল শর্টস ট্রেন্ড খোঁজা ও পাবলিশিং' : 'Find viral Shorts trends & publish Shorts'}
                    </p>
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
                  {langUI === 'bn'
                    ? 'নিরাপদে লাইভ ভাইরাল ট্রেন্ড খুঁজতে এই কী-টি কাজ করে (ফ্রি ডেইলি কোটা)।'
                    : 'Powers the Trending Ideas finder safely without risking account limits.'}
                </div>
              </div>
            </div>

            {/* TIKTOK */}
            <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden shadow-sm transition hover:border-slate-600">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-4">
                <div className="flex items-center gap-3 min-w-0">
                  <SocialBadgeIcon platform="tiktok" />
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-extrabold text-white">TikTok</h3>
                    <p className="truncate text-[11px] text-slate-400">
                      {langUI === 'bn' ? 'সরাসরি টিকটক ফিড বা ড্রাফটে ভিডিও পাঠান' : 'Send vertical videos directly to TikTok drafts or feed'}
                    </p>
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
          </div>

          {/* Block 2: All-in-One Multi-Publisher Shortcut (Clearly Separated) */}
          <div className="rounded-2xl border border-[#C8FF00]/30 bg-[#10141F] overflow-hidden shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C8FF00]/15 text-[#C8FF00]">
                  <Globe className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-sm font-extrabold text-white">
                      {langUI === 'bn' ? '২. সহজ শর্টকাট: All-in-One Publisher (Postiz)' : '2. Easy Shortcut: All-in-One Publisher (Postiz)'}
                    </h3>
                    <span className="rounded-full bg-[#C8FF00]/15 px-2 py-0.5 text-[10px] font-bold text-[#C8FF00]">
                      {langUI === 'bn' ? 'বিকল্প শর্টকাট' : 'OPTIONAL HUB'}
                    </span>
                  </div>
                  <p className="truncate text-[11px] text-slate-400">
                    {langUI === 'bn'
                      ? 'উপরের ৪টি আলাদা সেটআপ না করে, শুধু Postiz কানেক্ট করলেই একসাথে FB, IG, YouTube ও TikTok-এ পোস্ট হবে!'
                      : 'Skip setting up 4 separate social apps — connect Postiz once to publish across FB, IG, YouTube & TikTok together'}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {guideButton('postiz')}
                {statusPill(!!metaByKey.postiz_api_key?.configured)}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
              {renderSecretInput('postiz_api_key', 'Postiz Access Key', 'Paste your Postiz key...', 'postiz')}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">Publish URL</label>
                <input
                  type="text"
                  name="vault_field_postiz_url"
                  autoComplete="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  value={form.postiz_endpoint || ''}
                  onChange={(e) => setVal('postiz_endpoint', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3.5 py-2.5 font-mono text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: DEDICATED TELEGRAM 2-WAY PHONE REMOTE ================= */}
      {subTab === 'telegram' && (
        <div className="space-y-5">
          {/* Visual 2-Way Purpose Explainer (Why Telegram is Separate from Social Channels) */}
          <div className="rounded-2xl border border-sky-500/30 bg-[#10141F] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <SocialBadgeIcon platform="telegram" size="md" />
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-extrabold text-white">
                      {langUI === 'bn' ? 'টেলিগ্রাম — আপনার পকেট রিমোট কন্ট্রোল ও মোবাইল ইনবক্স' : 'Telegram — Your Pocket Remote Control & Video Inbox'}
                    </h2>
                  </div>
                  <p className="text-xs text-slate-400">
                    {langUI === 'bn'
                      ? 'এটি কোনো পাবলিক সোশ্যাল ফিড নয় — এটি দিয়ে আপনি ফোন থেকেই সব ভিডিও অ্যাপ্রুভ ও ডাইরেক্ট আপলোড করতে পারবেন।'
                      : 'Not a public social feed — Telegram is your private 2-way remote to approve AI reels and upload videos straight from your phone.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {guideButton('telegram')}
                {statusPill(!!metaByKey.telegram_bot_token?.configured)}
              </div>
            </div>

            {/* 2 Visual Workflow Lanes */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Lane 1: Mode 1 Auto-Pilot 1-Tap Approve */}
              <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C8FF00]/15 px-2.5 py-0.5 text-[10px] font-extrabold text-[#C8FF00]">
                    <Smartphone className="h-3 w-3" />
                    {langUI === 'bn' ? 'কাজ ১ · ১-ট্যাপ অ্যাপ্রুভাল (মোড ১)' : 'ROLE 1 · 1-TAP APPROVAL (MODE 1)'}
                  </span>
                  <span className="text-[10px] font-bold text-slate-400">Auto-Pilot</span>
                </div>
                <div className="flex items-center justify-between gap-1.5 text-[11px]">
                  <div className="flex-1 rounded-xl border border-slate-800 bg-[#10141F] px-2.5 py-2 text-center font-semibold text-slate-300">
                    {langUI === 'bn' ? 'AI রিল তৈরি' : 'AI Makes Reel'}
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                  <div className="flex-1 rounded-xl border border-sky-500/40 bg-sky-500/10 px-2.5 py-2 text-center font-bold text-sky-400">
                    {langUI === 'bn' ? 'ফোনে Yes ট্যাপ' : 'Tap ✅ on Phone'}
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <div className="flex-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-2 text-center font-bold text-emerald-400">
                    {langUI === 'bn' ? 'অটো শিডিউল' : 'Auto-Posted'}
                  </div>
                </div>
              </div>

              {/* Lane 2: Mode 2 Direct Phone Video Upload */}
              <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-sky-400">
                    <UploadCloud className="h-3 w-3" />
                    {langUI === 'bn' ? 'কাজ ২ · ফোন থেকে ডাইরেক্ট আপলোড (মোড ২)' : 'ROLE 2 · DIRECT PHONE UPLOAD (MODE 2)'}
                  </span>
                  <span className="text-[10px] font-bold text-slate-400">Any Video</span>
                </div>
                <div className="flex items-center justify-between gap-1.5 text-[11px]">
                  <div className="flex-1 rounded-xl border border-slate-800 bg-[#10141F] px-2.5 py-2 text-center font-semibold text-slate-300">
                    {langUI === 'bn' ? 'বটে ভিডিও পাঠান' : 'Send Video to Bot'}
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                  <div className="flex-1 rounded-xl border border-sky-500/40 bg-sky-500/10 px-2.5 py-2 text-center font-bold text-sky-400">
                    {langUI === 'bn' ? 'অটো ইনবক্স সিঙ্ক' : 'Studio Syncs It'}
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <div className="flex-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-2 text-center font-bold text-emerald-400">
                    {langUI === 'bn' ? 'সব চ্যানেলে পোস্ট' : 'All 4 Channels'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Telegram Credentials Form Card */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-8 rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
              <h3 className="text-sm font-extrabold text-white">
                {langUI === 'bn' ? 'টেলিগ্রাম বট কানেকশন সেটআপ' : 'Connect Your Personal Telegram Bot'}
              </h3>
              {renderSecretInput('telegram_bot_token', 'Telegram Bot Token (from @BotFather)', '123456789:AAH...', 'telegram')}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">Your Telegram Chat ID (from @userinfobot)</label>
                <input
                  type="text"
                  name="vault_field_tg_chat_num"
                  autoComplete="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  value={form.telegram_chat_id || ''}
                  onChange={(e) => setVal('telegram_chat_id', e.target.value)}
                  placeholder="e.g. 582910421"
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3.5 py-2.5 font-mono text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
            </div>

            {/* Quick KPI Fact Box */}
            <div className="lg:col-span-4 rounded-2xl border border-slate-800 bg-[#10141F] p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {langUI === 'bn' ? 'টেলিগ্রাম বট হাইলাইটস' : 'Quick Overview'}
                </h3>
                <div className="space-y-2">
                  {[
                    { k: langUI === 'bn' ? 'খরচ' : 'Cost', v: langUI === 'bn' ? 'আজীবন ফ্রি (১০০%)' : '100% Free Forever', c: 'text-emerald-400' },
                    { k: langUI === 'bn' ? 'সেটআপ সময়' : 'Setup Time', v: langUI === 'bn' ? '১ মিনিটের কম' : 'Under 60 Seconds', c: 'text-[#C8FF00]' },
                    { k: langUI === 'bn' ? 'সিকিউরিটি' : 'Privacy', v: langUI === 'bn' ? 'শুধু আপনার ব্যক্তিগত চ্যাট' : 'Private to Your Chat ID', c: 'text-sky-400' },
                  ].map((item, i) => (
                    <div key={i} className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs">
                      <span className="text-slate-400">{item.k}</span>
                      <span className={`font-bold ${item.c}`}>{item.v}</span>
                    </div>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideProvider('telegram')}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#C8FF00]/40 bg-[#C8FF00]/12 px-4 py-2.5 text-xs font-bold text-[#C8FF00] hover:bg-[#C8FF00]/20 cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5" />
                {langUI === 'bn' ? 'স্টেপ-বাই-স্টেপ গাইড দেখুন' : 'Open Step-by-Step Guide'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 3: AI & VOICE MODELS (WITH VISUAL ROLE MATRIX + KPI CARDS) ================= */}
      {subTab === 'ai_voice' && (
        <div className="space-y-5">
          {/* Visual KPI Role Map: Which Model Does What? */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-white">
                  {langUI === 'bn' ? 'কোন AI মডেল কী কাজের জন্য লাগবে?' : 'Which AI Model Does What?'}
                </h2>
                <p className="text-[11px] text-slate-400">
                  {langUI === 'bn'
                    ? 'সবগুলো কানেক্ট করা জরুরি নয় — শুরুতে যেকোনো ১টি (Claude অথবা ফ্রি Gemini) কানেক্ট করলেই চলবে!'
                    : 'You do NOT need all 4 — connecting just 1 writer (Claude or free Gemini) unlocks full automation.'}
                </p>
              </div>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[10px] font-bold text-emerald-400">
                {langUI === 'bn' ? 'যেকোনো ১টি হলেই যথেষ্ট ✓' : 'Pick Just 1 To Start ✓'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  id: 'claude' as GuideProviderId,
                  name: 'Claude',
                  tag: langUI === 'bn' ? 'সেরা স্ক্রিপ্ট ও ফ্যাক্ট-চেক' : 'Best Scripts & Fact-Check',
                  badge: langUI === 'bn' ? 'রেকমেন্ডেড' : 'BEST WRITER',
                  cost: '~$0.01 / reel',
                  icon: FileText,
                  color: 'text-amber-400 bg-amber-500/15 border-amber-500/30',
                  connected: !!metaByKey.anthropic_api_key?.configured,
                },
                {
                  id: 'gemini' as GuideProviderId,
                  name: 'Google Gemini',
                  tag: langUI === 'bn' ? 'ফ্রি স্ক্রিপ্ট + AI আর্টওয়ার্ক' : 'Free Writer + AI Artwork',
                  badge: langUI === 'bn' ? 'ফ্রি শুরু' : 'FREE TIER',
                  cost: langUI === 'bn' ? 'ফ্রি টিয়ার' : 'Free Tier',
                  icon: ImageIcon,
                  color: 'text-sky-400 bg-sky-500/15 border-sky-500/30',
                  connected: !!metaByKey.gemini_api_key?.configured,
                },
                {
                  id: 'openai' as GuideProviderId,
                  name: 'OpenAI GPT',
                  tag: langUI === 'bn' ? 'বিকল্প স্ক্রিপ্ট, ভয়েস ও ইমেজ' : 'Backup Writer, Voice & Art',
                  badge: langUI === 'bn' ? 'ঐচ্ছিক' : 'OPTIONAL',
                  cost: 'Pay-as-you-go',
                  icon: Bot,
                  color: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30',
                  connected: !!metaByKey.openai_api_key?.configured,
                },
                {
                  id: 'elevenlabs' as GuideProviderId,
                  name: 'ElevenLabs',
                  tag: langUI === 'bn' ? 'প্রিমিয়াম স্টুডিও ভয়েসওভার' : 'Pro Studio Voiceover',
                  badge: langUI === 'bn' ? 'ফ্রি ভয়েস আছে' : 'OPTIONAL VOICE',
                  cost: langUI === 'bn' ? 'ঐচ্ছিক আপগ্রেড' : 'Free TTS Built-in',
                  icon: Mic,
                  color: 'text-purple-400 bg-purple-500/15 border-purple-500/30',
                  connected: !!metaByKey.elevenlabs_api_key?.configured,
                },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setGuideProvider(m.id)}
                    className="group text-left rounded-2xl border border-slate-800 bg-[#0A0D14] p-3.5 transition hover:border-[#C8FF00]/50 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className={`flex h-8 w-8 items-center justify-center rounded-xl border ${m.color}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="rounded-full border border-slate-700 bg-[#10141F] px-2 py-0.5 text-[9px] font-bold text-slate-300">
                        {m.badge}
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between">
                      <span className="text-xs font-extrabold text-white">{m.name}</span>
                      {m.connected && <span className="h-2 w-2 rounded-full bg-emerald-400" />}
                    </div>
                    <p className="mt-0.5 text-[11px] font-medium text-slate-400">{m.tag}</p>
                    <div className="mt-2 flex items-center justify-between text-[10px]">
                      <span className="font-mono font-semibold text-emerald-400">{m.cost}</span>
                      <span className="font-bold text-[#C8FF00] group-hover:underline">
                        {langUI === 'bn' ? 'বিস্তারিত →' : 'Guide →'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4 Detailed Model Connection Cards */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {/* Claude Card */}
            <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-extrabold text-white">Claude (Recommended Writer)</h3>
                    <p className="truncate text-[11px] text-slate-400">
                      {langUI === 'bn' ? 'কাজ: ভাইরাল হুক, বাংলা/ইংরেজি স্ক্রিপ্ট ও অটো ফ্যাক্ট-চেক' : 'Used for: Viral hooks, human scripts & auto fact-check'}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {guideButton('claude')}
                  {statusPill(!!metaByKey.anthropic_api_key?.configured)}
                </div>
              </div>
              <div className="space-y-3 p-5">
                <div className="flex flex-wrap gap-1.5">
                  <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-400">Viral Scripts</span>
                  <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400">Fact-Check QA</span>
                  <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">~$0.01 / Reel</span>
                </div>
                {renderSecretInput('anthropic_api_key', 'Claude API Key', 'sk-ant-api03-...', 'claude')}
              </div>
            </div>

            {/* Google Gemini Card */}
            <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                    <ImageIcon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-extrabold text-white">Google Gemini (Free Tier & Art)</h3>
                    <p className="truncate text-[11px] text-slate-400">
                      {langUI === 'bn' ? 'কাজ: বিনা খরচে স্ক্রিপ্ট রাইটিং ও AI সিন আর্টওয়ার্ক' : 'Used for: Free-tier scripting & optional AI scene artwork'}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {guideButton('gemini')}
                  {statusPill(!!metaByKey.gemini_api_key?.configured)}
                </div>
              </div>
              <div className="space-y-3 p-5">
                <div className="flex flex-wrap gap-1.5">
                  <span className="rounded-md bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold text-sky-400">Free Script Writer</span>
                  <span className="rounded-md bg-purple-500/10 px-2 py-0.5 text-[10px] font-bold text-purple-400">AI Scene Art</span>
                  <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400">Free Tier</span>
                </div>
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
                    <h3 className="truncate text-sm font-extrabold text-white">OpenAI GPT (Optional Backup)</h3>
                    <p className="truncate text-[11px] text-slate-400">
                      {langUI === 'bn' ? 'কাজ: বিকল্প স্ক্রিপ্ট রাইটার, ভয়েস ও ইমেজ সাপোর্ট' : 'Used for: Alternative script writer, voice & image backup'}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {guideButton('openai')}
                  {statusPill(!!metaByKey.openai_api_key?.configured)}
                </div>
              </div>
              <div className="space-y-3 p-5">
                <div className="flex flex-wrap gap-1.5">
                  <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400">Backup Writer</span>
                  <span className="rounded-md bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold text-sky-400">OpenAI Voice</span>
                  <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">Optional</span>
                </div>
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
                    <h3 className="truncate text-sm font-extrabold text-white">ElevenLabs Studio Voice</h3>
                    <p className="truncate text-[11px] text-slate-400">
                      {langUI === 'bn' ? 'কাজ: আল্ট্রা-রিয়েলিস্টিক প্রিমিয়াম ভয়েস (ফ্রি ভয়েস আগে থেকেই চালু)' : 'Used for: Pro human voiceover (built-in free voice already active)'}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {guideButton('elevenlabs')}
                  {statusPill(!!metaByKey.elevenlabs_api_key?.configured)}
                </div>
              </div>
              <div className="space-y-3 p-5">
                <div className="flex flex-wrap gap-1.5">
                  <span className="rounded-md bg-purple-500/10 px-2 py-0.5 text-[10px] font-bold text-purple-400">Voice Cloning</span>
                  <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400">Optional Upgrade</span>
                </div>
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
        </div>
      )}

      {/* ================= TAB 4: VIDEO, VOICE & CAPTIONS ================= */}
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

            {/* Background Music (BGM + Auto-Ducking) Defaults */}
            <div className="grid grid-cols-1 gap-4 border-t border-slate-800 pt-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Default Background Music</label>
                <select
                  value={form.bgm_default_mood || 'tech_pulse'}
                  onChange={(e) => setVal('bgm_default_mood', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="none">No Music (Voice Only)</option>
                  <option value="tech_pulse">Tech Pulse (Recommended)</option>
                  <option value="lo_fi">Chill Lo-Fi</option>
                  <option value="cinematic">Cinematic Story</option>
                  <option value="upbeat">Upbeat Creator</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Music Volume Level</label>
                <select
                  value={form.bgm_volume || '0.14'}
                  onChange={(e) => setVal('bgm_volume', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="0.08">Subtle (8%)</option>
                  <option value="0.14">Balanced (14% · Rec)</option>
                  <option value="0.22">Present (22%)</option>
                </select>
              </div>
              <label className="flex items-center justify-between self-end rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-xs font-semibold text-slate-200 cursor-pointer">
                <span>Auto-Lower Music Under Voice</span>
                <input
                  type="checkbox"
                  checked={(form.bgm_auto_duck || 'true') === 'true'}
                  onChange={(e) => setVal('bgm_auto_duck', e.target.checked ? 'true' : 'false')}
                  className="accent-[#C8FF00]"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 5: BRAND STYLE & WRITING ================= */}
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

      {/* ================= TAB 6: SCHEDULE & AUTO-GROWTH ================= */}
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

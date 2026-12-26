import React, { useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Clapperboard,
  Clock,
  Eye,
  EyeOff,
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
  Sparkles,
  XCircle,
  Zap,
} from 'lucide-react';
import { api } from '../api';
import type { SettingItem } from '../types';
import { useSwal } from './ui/SweetAlert';

interface Props {
  settings: SettingItem[];
  langUI: 'en' | 'bn';
  onSaved: () => void;
}

const ACCENT_PRESETS = ['#C8FF00', '#38BDF8', '#A855F7', '#FB7185', '#F59E0B', '#10B981'];

type SettingsTab = 'api' | 'video' | 'strategy' | 'automation';

export const ApiVaultView: React.FC<Props> = ({ settings, langUI, onSaved }) => {
  const swal = useSwal();
  const [subTab, setSubTab] = useState<SettingsTab>('api');
  const [form, setForm] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [testing, setTesting] = useState<Record<string, boolean>>({});
  const [testResult, setTestResult] = useState<Record<string, { ok: boolean; message: string }>>({});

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
    setSaveToast(null);
    try {
      await api.updateSettings(form);
      const msg =
        langUI === 'bn'
          ? 'সব কনফিগারেশন ও API কী নিরাপদে সেভ হয়েছে!'
          : 'All business settings & API keys saved ✓';
      setSaveToast(msg);
      swal.toast(msg, 'success');
      onSaved();
    } catch (err) {
      const msg = `Error: ${err instanceof Error ? err.message : 'Save failed'}`;
      setSaveToast(msg);
      swal.toast(msg, 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleResetRecommended = async () => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'রেকমেন্ডেড ডিফল্ট রিস্টোর করবেন?' : 'Restore Recommended Defaults?',
      text:
        langUI === 'bn'
          ? 'সব স্টুডিও সেটিংস রেকমেন্ডেড মানে ফিরে যাবে (আপনার API কী সুরক্ষিত থাকবে)।'
          : 'Resets studio parameters to recommended business values while preserving your API keys.',
      variant: 'warning',
      confirmText: langUI === 'bn' ? 'হ্যাঁ, রিস্টোর করুন' : 'Yes, Restore',
    });
    if (!ok) return;
    setResetting(true);
    setSaveToast(null);
    try {
      await api.resetSettingsDefaults();
      const msg =
        langUI === 'bn'
          ? 'রেকমেন্ডেড ডিফল্ট সেটিংস রিস্টোর হয়েছে ✓'
          : 'Recommended Defaults restored (API keys preserved) ✓';
      setSaveToast(msg);
      swal.toast(msg, 'success');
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
      onSaved();
    } catch (err) {
      setTestResult((p) => ({
        ...p,
        [provider]: { ok: false, message: err instanceof Error ? err.message : 'Test failed' },
      }));
    } finally {
      setTesting((p) => ({ ...p, [provider]: false }));
    }
  };

  const recBadge = (key: string) => {
    const rec = metaByKey[key]?.recommended;
    if (!rec) return null;
    return (
      <span className="rounded bg-[#C8FF00]/12 px-1.5 py-0.5 text-[10px] font-semibold text-[#C8FF00]">
        Rec: {rec}
      </span>
    );
  };

  const renderSecretField = (key: string, placeholder: string, testProvider?: string) => {
    const meta = metaByKey[key];
    const isConfigured = meta?.configured;
    const isShown = !!revealed[key];
    const tRes = testProvider ? testResult[testProvider] : undefined;

    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-semibold text-slate-300">{meta?.label || key}</label>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
              isConfigured
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : 'bg-slate-800 text-slate-400 border border-slate-700'
            }`}
          >
            {isConfigured ? 'CONFIGURED' : 'NOT SET'}
          </span>
        </div>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <input
              type={isShown ? 'text' : 'password'}
              value={form[key] ?? ''}
              onChange={(e) => setVal(key, e.target.value)}
              placeholder={placeholder}
              className="w-full rounded-xl border border-slate-800 bg-[#080B12] py-2.5 pl-3.5 pr-10 font-mono text-xs text-white placeholder-slate-600 focus:border-[#C8FF00] focus:outline-none"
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
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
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
          <div className={`flex items-center gap-1.5 text-[11px] font-medium ${tRes.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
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
    <div className="space-y-6 pb-10">
      {/* Top Sticky Action Bar */}
      <div className="sticky top-14 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#0E1320]/95 px-5 py-3.5 backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#C8FF00]/15 text-[#C8FF00]">
            <Sliders className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white">
              {langUI === 'bn' ? 'সেটিংস ও API ভল্ট' : 'Settings & API Vault'}
            </h1>
            <div className="text-[11px] text-emerald-400 font-semibold">
              {langUI === 'bn' ? 'রেকমেন্ডেড ডিফল্ট অটো-সেভড ✓' : 'Recommended defaults auto-saved ✓'}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleResetRecommended}
            disabled={resetting}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-300 hover:border-[#C8FF00]/50 hover:text-white cursor-pointer"
            title="Restore all recommended studio settings without erasing API keys"
          >
            {resetting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5 text-[#C8FF00]" />}
            {langUI === 'bn' ? 'রেকমেন্ডেড ডিফল্ট' : 'Recommended Defaults'}
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="glow-lime inline-flex items-center gap-2 rounded-xl bg-[#C8FF00] px-5 py-2.5 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] disabled:opacity-60 cursor-pointer"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {langUI === 'bn' ? 'সব সেভ করুন' : 'Save Configuration'}
          </button>
        </div>
      </div>

      {saveToast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{saveToast}</span>
        </div>
      )}

      {/* Recommended Auto-Provision Notice + Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap rounded-xl border border-slate-800 bg-[#0E121C] p-1 gap-1">
          {[
            { id: 'api', label: langUI === 'bn' ? 'API কী ও ইন্টিগ্রেশন' : 'API Keys & Integrations', icon: KeyRound },
            { id: 'video', label: langUI === 'bn' ? 'ভিডিও, ভয়েস ও ক্যাপশন' : 'Video, Voice & Captions', icon: Clapperboard },
            { id: 'strategy', label: langUI === 'bn' ? 'AI ব্রেইন ও ব্র্যান্ড স্ট্র্যাটেজি' : 'AI Brain & Brand Strategy', icon: Sparkles },
            { id: 'automation', label: langUI === 'bn' ? 'অটোমেশন ও অ্যানালিটিক্স রুলস' : 'Automation & Analytics Rules', icon: Clock },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id as SettingsTab)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  subTab === t.id ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          {langUI === 'bn' ? 'পার-ইউজার রেকমেন্ডেড ডিফল্ট সক্রিয় ✓' : 'Per-User Recommended Profile Active ✓'}
        </div>
      </div>

      {/* ================= TAB 1: API KEYS & INTEGRATIONS ================= */}
      {subTab === 'api' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {/* AI Brain Keys */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
              <div className="rounded-xl bg-[#C8FF00]/15 p-2 text-[#C8FF00]">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">AI LLM Providers (Script, Fact-Check & Strategy)</h2>
                <p className="text-[11px] text-slate-400">Claude recommended primary; Gemini & OpenAI act as automatic fallback</p>
              </div>
            </div>
            {renderSecretField('anthropic_api_key', 'sk-ant-api03-...', 'claude')}
            {renderSecretField('gemini_api_key', 'AIzaSy...', 'gemini')}
            {renderSecretField('openai_api_key', 'sk-proj-...', 'openai')}
          </div>

          {/* Voice + Telegram Keys */}
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
                <div className="rounded-xl bg-sky-500/15 p-2 text-sky-400">
                  <Mic className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">ElevenLabs Voice API (Optional Upgrade)</h2>
                  <p className="text-[11px] text-slate-400">Free Edge-TTS neural voices work without any key</p>
                </div>
              </div>
              {renderSecretField('elevenlabs_api_key', 'sk_...', 'elevenlabs')}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">ElevenLabs Voice ID</label>
                <input
                  value={form.elevenlabs_voice_id || ''}
                  onChange={(e) => setVal('elevenlabs_voice_id', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 font-mono text-xs text-white"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
                <div className="rounded-xl bg-cyan-500/15 p-2 text-cyan-400">
                  <Send className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">Telegram Bot (1-Tap Phone Approval)</h2>
                  <p className="text-[11px] text-slate-400">Create a free bot with @BotFather to receive MP4 reels on mobile</p>
                </div>
              </div>
              {renderSecretField('telegram_bot_token', '123456789:AAH...', 'telegram')}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Telegram Chat ID</label>
                <input
                  value={form.telegram_chat_id || ''}
                  onChange={(e) => setVal('telegram_chat_id', e.target.value)}
                  placeholder="e.g. 582910421"
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 font-mono text-xs text-white"
                />
              </div>
            </div>
          </div>

          {/* Social Publishing & Research APIs */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4 xl:col-span-2">
            <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
              <div className="rounded-xl bg-amber-500/15 p-2 text-amber-400">
                <Share2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">Publishing, YouTube Research & Safe Auto-DM APIs</h2>
                <p className="text-[11px] text-slate-400">
                  Connect YouTube Data API v3 for safe outlier research, Postiz for unified publishing, or ManyChat for Meta-safe Auto-DM
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {renderSecretField('youtube_api_key', 'AIzaSy... (YouTube Data API v3)', 'youtube')}
              {renderSecretField('postiz_api_key', 'Postiz / Scheduler API Key')}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Postiz / Webhook Publish URL</label>
                <input
                  value={form.postiz_endpoint || ''}
                  onChange={(e) => setVal('postiz_endpoint', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 font-mono text-xs text-white"
                />
              </div>
              {renderSecretField('manychat_api_key', 'ManyChat API Key (Safe Auto-DM)')}
              {renderSecretField('meta_access_token', 'Meta Graph API Token')}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Instagram Business Account ID</label>
                <input
                  value={form.meta_ig_account_id || ''}
                  onChange={(e) => setVal('meta_ig_account_id', e.target.value)}
                  placeholder="17841400..."
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 font-mono text-xs text-white"
                />
              </div>
              {renderSecretField('tiktok_access_token', 'TikTok Content Posting API Token')}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: VIDEO, VOICE & CAPTIONS ENGINE ================= */}
      {subTab === 'video' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {/* Video Render Specs */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
              <div className="rounded-xl bg-[#C8FF00]/15 p-2 text-[#C8FF00]">
                <Clapperboard className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">FFmpeg Video Output Engine</h2>
                <p className="text-[11px] text-slate-400">Dynamically controls every exported MP4 resolution, FPS, quality & motion</p>
              </div>
            </div>

            {/* Visual Aspect Ratio / Resolution Picker */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-300">Aspect Ratio & Output Size</label>
                {recBadge('video_resolution')}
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
                        active
                          ? 'border-[#C8FF00] bg-[#C8FF00]/12'
                          : 'border-slate-800 bg-[#0A0D14] hover:border-slate-700'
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
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-300">Frame Rate</label>
                </div>
                <select
                  value={form.video_fps || '30'}
                  onChange={(e) => setVal('video_fps', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="24">24 FPS</option>
                  <option value="30">30 FPS (Rec)</option>
                  <option value="60">60 FPS</option>
                </select>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-300">Quality (CRF)</label>
                </div>
                <select
                  value={form.video_crf || '21'}
                  onChange={(e) => setVal('video_crf', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="18">CRF 18 (Master)</option>
                  <option value="21">CRF 21 (Rec)</option>
                  <option value="25">CRF 25 (Fast)</option>
                </select>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-300">Default Style</label>
                </div>
                <select
                  value={form.default_visual_style || 'motion_cards'}
                  onChange={(e) => setVal('default_visual_style', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="motion_cards">Motion Cards</option>
                  <option value="blocky_3d">Blocky 3D</option>
                  <option value="stick_figures">Stick Figures</option>
                  <option value="linocut">Linocut</option>
                  <option value="cats">Mascot Cats</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-3 text-xs text-slate-200 cursor-pointer">
                <span>Smooth Ken Burns Zoom Motion</span>
                <input
                  type="checkbox"
                  checked={(form.ken_burns_motion || 'true') === 'true'}
                  onChange={(e) => setVal('ken_burns_motion', e.target.checked ? 'true' : 'false')}
                  className="accent-[#C8FF00]"
                />
              </label>

              <div>
                <select
                  value={form.image_provider || 'motion_cards'}
                  onChange={(e) => setVal('image_provider', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-3 text-xs text-white"
                >
                  <option value="motion_cards">Renderer: Motion Vector Cards (Free)</option>
                  <option value="gemini_imagen">Renderer: Gemini Imagen 3</option>
                  <option value="openai_image">Renderer: OpenAI GPT Image</option>
                </select>
              </div>
            </div>
          </div>

          {/* Kinetic Captions + Brand Identity */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
              <div className="rounded-xl bg-purple-500/15 p-2 text-purple-400">
                <Palette className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">Kinetic Captions & Brand Identity</h2>
                <p className="text-[11px] text-slate-400">Customize word-by-word karaoke captions, handle watermark & accent color</p>
              </div>
            </div>

            <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-xs font-semibold text-slate-200 cursor-pointer">
              <span>Burn Kinetic Word-Synced Captions (Recommended)</span>
              <input
                type="checkbox"
                checked={(form.caption_enabled || 'true') === 'true'}
                onChange={(e) => setVal('caption_enabled', e.target.checked ? 'true' : 'false')}
                className="accent-[#C8FF00]"
              />
            </label>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">Words / Chunk</label>
                <select
                  value={form.caption_words_per_chunk || '4'}
                  onChange={(e) => setVal('caption_words_per_chunk', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-2.5 py-2 text-xs text-white"
                >
                  <option value="2">2 words (Ultra Fast)</option>
                  <option value="3">3 words (Punchy)</option>
                  <option value="4">4 words (Recommended)</option>
                  <option value="5">5 words</option>
                  <option value="6">6 words</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">Font Size (px)</label>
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
                  <option value="bottom">Bottom (Recommended)</option>
                  <option value="center">Center</option>
                  <option value="top">Top</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Brand Watermark Handle</label>
                <input
                  value={form.brand_handle || ''}
                  onChange={(e) => setVal('brand_handle', e.target.value)}
                  placeholder="@YOURBRAND"
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 font-mono text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">Brand Accent Color</label>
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
                  <input
                    value={form.accent_color || '#C8FF00'}
                    onChange={(e) => setVal('accent_color', e.target.value)}
                    className="w-20 rounded-lg border border-slate-800 bg-[#080B12] px-2 py-1.5 font-mono text-[11px] text-white"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Voiceover Engine */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4 xl:col-span-2">
            <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
              <div className="rounded-xl bg-sky-500/15 p-2 text-sky-400">
                <Mic className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">Voiceover Engine & Speech Pacing</h2>
                <p className="text-[11px] text-slate-400">Configure active TTS engine, English/বাংলা neural voices & speaking speed</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">TTS Provider</label>
                <select
                  value={form.tts_provider || 'edge_tts'}
                  onChange={(e) => setVal('tts_provider', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="edge_tts">Edge-TTS (Free EN + বাংলা · Rec)</option>
                  <option value="elevenlabs">ElevenLabs Studio</option>
                  <option value="openai_tts">OpenAI TTS-1</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">English Neural Voice</label>
                <select
                  value={form.edge_voice_en || 'en-GB-RyanNeural'}
                  onChange={(e) => setVal('edge_voice_en', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="en-GB-RyanNeural">Ryan (UK Creator · Rec)</option>
                  <option value="en-US-AndrewNeural">Andrew (US Warm Male)</option>
                  <option value="en-US-AvaNeural">Ava (US Expressive Female)</option>
                  <option value="en-US-BrianNeural">Brian (US Explainer)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Bengali Neural Voice</label>
                <select
                  value={form.edge_voice_bn || 'bn-BD-PradeepNeural'}
                  onChange={(e) => setVal('edge_voice_bn', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="bn-BD-PradeepNeural">Pradeep (BD Male · Rec)</option>
                  <option value="bn-BD-NabanitaNeural">Nabanita (BD Female)</option>
                  <option value="bn-IN-BashkarNeural">Bashkar (Kolkata Male)</option>
                  <option value="bn-IN-TanishaaNeural">Tanishaa (Kolkata Female)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Speech Speed Rate</label>
                <select
                  value={form.tts_speech_rate || '+4%'}
                  onChange={(e) => setVal('tts_speech_rate', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="-5%">-5% (Calm & Slow)</option>
                  <option value="+0%">0% (Natural)</option>
                  <option value="+4%">+4% (Crisp Reels · Recommended)</option>
                  <option value="+10%">+10% (High Energy)</option>
                  <option value="+15%">+15% (Ultra Fast)</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 3: AI BRAIN & BRAND STRATEGY ================= */}
      {subTab === 'strategy' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
              <div className="rounded-xl bg-[#C8FF00]/15 p-2 text-[#C8FF00]">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">LLM Model Selection & Quality Gates</h2>
                <p className="text-[11px] text-slate-400">Choose your preferred AI models, scene count & QA guardrails</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Primary LLM Brain</label>
                <select
                  value={form.primary_llm || 'claude'}
                  onChange={(e) => setVal('primary_llm', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="claude">Claude (Anthropic · Rec)</option>
                  <option value="gemini">Google Gemini</option>
                  <option value="openai">OpenAI GPT</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Scenes Per Reel</label>
                <select
                  value={form.scene_count || '5'}
                  onChange={(e) => setVal('scene_count', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="3">3 Scenes (Short ~20s)</option>
                  <option value="4">4 Scenes (~30s)</option>
                  <option value="5">5 Scenes (30-45s · Recommended)</option>
                  <option value="6">6 Scenes (~50s)</option>
                  <option value="7">7 Scenes (Deep Explainer ~60s)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Claude Model ID</label>
                <input
                  value={form.claude_model || ''}
                  onChange={(e) => setVal('claude_model', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 font-mono text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Gemini Model ID</label>
                <input
                  value={form.gemini_model || ''}
                  onChange={(e) => setVal('gemini_model', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 font-mono text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-3 text-xs text-slate-200 cursor-pointer">
                <span>Auto Fact-Check & Rewrite</span>
                <input
                  type="checkbox"
                  checked={(form.enable_fact_check || 'true') === 'true'}
                  onChange={(e) => setVal('enable_fact_check', e.target.checked ? 'true' : 'false')}
                  className="accent-[#C8FF00]"
                />
              </label>
              <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-3 text-xs text-slate-200 cursor-pointer">
                <span>AI Vision Frame QA Check</span>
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
            <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
              <div className="rounded-xl bg-emerald-500/15 p-2 text-emerald-400">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">Brand Persona & Prompt Guardrails</h2>
                <p className="text-[11px] text-slate-400">Automatically shapes every script, hook, CTA & caption across your Studio</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Default Niche</label>
                <input
                  value={form.default_niche || ''}
                  onChange={(e) => setVal('default_niche', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Default Language</label>
                <select
                  value={form.default_language || 'en'}
                  onChange={(e) => setVal('default_language', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                >
                  <option value="en">English</option>
                  <option value="bn">বাংলা (Bengali)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Default CTA Keyword</label>
                <input
                  value={form.default_cta_keyword || ''}
                  onChange={(e) => setVal('default_cta_keyword', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 font-mono text-xs text-[#C8FF00]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">Brand Voice & Tone</label>
              <input
                value={form.brand_tone || ''}
                onChange={(e) => setVal('brand_tone', e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">Target Audience Persona</label>
              <input
                value={form.target_audience || ''}
                onChange={(e) => setVal('target_audience', e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">Custom AI System Prompt Rules</label>
              <textarea
                rows={3}
                value={form.custom_system_instructions || ''}
                onChange={(e) => setVal('custom_system_instructions', e.target.value)}
                placeholder="Add brand rules, compliance constraints, or speaking style preferences..."
                className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 4: AUTOMATION & ANALYTICS RULES ================= */}
      {subTab === 'automation' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
              <div className="rounded-xl bg-[#C8FF00]/15 p-2 text-[#C8FF00]">
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">Schedule, Channels & Safety Gates</h2>
                <p className="text-[11px] text-slate-400">Controls default Reel Composer channels, peak publish hour & approval gates</p>
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-300">Default Publishing Channels</label>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'instagram', label: 'Instagram Reels' },
                  { id: 'tiktok', label: 'TikTok' },
                  { id: 'youtube_shorts', label: 'YouTube Shorts' },
                  { id: 'facebook_reels', label: 'Facebook Reels' },
                ].map((ch) => {
                  const on = activeDefaultPlatforms.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => toggleDefaultPlatform(ch.id)}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                        on
                          ? 'border-[#C8FF00]/60 bg-[#C8FF00]/15 text-[#C8FF00]'
                          : 'border-slate-800 bg-[#0A0D14] text-slate-400'
                      }`}
                    >
                      {on ? '✓ ' : '+ '}
                      {ch.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Daily Research Time</label>
                <input
                  type="time"
                  value={form.daily_research_time || '06:00'}
                  onChange={(e) => setVal('daily_research_time', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Optimal Peak Publish Time</label>
                <input
                  type="time"
                  value={form.daily_publish_time || '19:00'}
                  onChange={(e) => setVal('daily_publish_time', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-3 text-xs text-slate-200 cursor-pointer">
                <span>Require 1-Tap Human Approval Before Publishing (Recommended)</span>
                <input
                  type="checkbox"
                  checked={(form.require_human_approval || 'true') === 'true'}
                  onChange={(e) => setVal('require_human_approval', e.target.checked ? 'true' : 'false')}
                  className="accent-[#C8FF00]"
                />
              </label>
              <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-3 text-xs text-slate-200 cursor-pointer">
                <span>Auto-Send Rendered Video to Telegram Bot</span>
                <input
                  type="checkbox"
                  checked={(form.auto_send_telegram || 'true') === 'true'}
                  onChange={(e) => setVal('auto_send_telegram', e.target.checked ? 'true' : 'false')}
                  className="accent-[#C8FF00]"
                />
              </label>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
              <div className="rounded-xl bg-amber-500/15 p-2 text-amber-400">
                <Sliders className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">Outlier Detection & +3d Self-Learning Thresholds</h2>
                <p className="text-[11px] text-slate-400">Eliminates all hardcoded thresholds in Research Radar & Analytics Loop</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-300">Outlier Multiplier (×)</label>
                  {recBadge('outlier_multiplier_threshold')}
                </div>
                <input
                  type="number"
                  step="0.5"
                  min={2}
                  max={50}
                  value={form.outlier_multiplier_threshold || '10.0'}
                  onChange={(e) => setVal('outlier_multiplier_threshold', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 font-mono text-xs text-[#C8FF00]"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-300">HIT Views Threshold</label>
                  {recBadge('hit_threshold_views')}
                </div>
                <input
                  type="number"
                  step={1000}
                  min={1000}
                  value={form.hit_threshold_views || '50000'}
                  onChange={(e) => setVal('hit_threshold_views', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 font-mono text-xs text-[#C8FF00]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">A/B Hooks Spawned on HIT</label>
                <select
                  value={form.hit_ab_hooks_count || '3'}
                  onChange={(e) => setVal('hit_ab_hooks_count', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                >
                  <option value="1">1 Variant Hook</option>
                  <option value="2">2 Variant Hooks</option>
                  <option value="3">3 Variant Hooks (Recommended)</option>
                  <option value="4">4 Variant Hooks</option>
                  <option value="5">5 Variant Hooks</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Past Lessons Injected to Prompt</label>
                <select
                  value={form.auto_inject_lessons_limit || '6'}
                  onChange={(e) => setVal('auto_inject_lessons_limit', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                >
                  <option value="3">Latest 3 Lessons</option>
                  <option value="6">Latest 6 Lessons (Recommended)</option>
                  <option value="10">Latest 10 Lessons</option>
                  <option value="15">Latest 15 Lessons</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

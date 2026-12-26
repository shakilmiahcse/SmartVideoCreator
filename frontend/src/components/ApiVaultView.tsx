import React, { useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mic,
  Palette,
  Save,
  Send,
  Share2,
  ShieldCheck,
  XCircle,
  Zap,
} from 'lucide-react';
import { api } from '../api';
import type { SettingItem } from '../types';

interface Props {
  settings: SettingItem[];
  langUI: 'en' | 'bn';
  onSaved: () => void;
}

const ACCENT_PRESETS = ['#C8FF00', '#38BDF8', '#A855F7', '#FB7185', '#F59E0B', '#10B981'];

export const ApiVaultView: React.FC<Props> = ({ settings, langUI, onSaved }) => {
  const [form, setForm] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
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

  const handleSave = async () => {
    setSaving(true);
    setSaveToast(null);
    try {
      await api.updateSettings(form);
      setSaveToast(
        langUI === 'bn'
          ? 'সব API কী ও কনফিগারেশন নিরাপদে সেভ হয়েছে!'
          : 'All API keys & configurations saved securely to local SQLite Vault!'
      );
      onSaved();
    } catch (err) {
      setSaveToast(`Error: ${err instanceof Error ? err.message : 'Save failed'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (provider: string) => {
    setTesting((p) => ({ ...p, [provider]: true }));
    try {
      // Save first so newly typed keys are tested immediately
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

  const renderSecretField = (
    key: string,
    placeholder: string,
    testProvider?: string
  ) => {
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
          <div
            className={`flex items-center gap-1.5 text-[11px] font-medium ${
              tRes.ok ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {tRes.ok ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <XCircle className="h-3.5 w-3.5 shrink-0" />}
            <span>{tRes.message}</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Top Action Bar */}
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-[#0E1320]/95 px-5 py-4 backdrop-blur-md">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-white">
            <KeyRound className="h-5 w-5 text-[#C8FF00]" />
            {langUI === 'bn' ? 'API কী ও ইন্টিগ্রেশন ভল্ট' : 'API Keys & Integrations Vault'}
          </h1>
          <p className="text-xs text-slate-400">
            {langUI === 'bn'
              ? 'কোনো কোড বা .env ফাইল এডিট না করেই সরাসরি এখান থেকে সব API কী বসান এবং সাথে সাথে Test করুন।'
              : 'Configure all AI models, voiceover engines, Telegram bot, and social publishing keys right here — stored locally on your machine.'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {saveToast && (
            <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300">
              {saveToast}
            </span>
          )}
          <button
            onClick={handleSave}
            disabled={saving}
            className="glow-lime inline-flex items-center gap-2 rounded-xl bg-[#C8FF00] px-5 py-2.5 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] disabled:opacity-60 cursor-pointer"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {langUI === 'bn' ? 'সব সেভ করুন' : 'Save All Changes'}
          </button>
        </div>
      </div>

      {/* Security Notice */}
      <div className="flex items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-3 text-xs text-emerald-200/90">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
        <span>
          <strong>100% Local-First Security:</strong> All API keys stay inside your local{' '}
          <code className="rounded bg-slate-900 px-1.5 py-0.5 text-[#C8FF00]">backend/data/reelforge.db</code> SQLite database and are masked automatically in API responses.
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* 1. AI Brain Providers */}
        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl bg-[#C8FF00]/15 p-2 text-[#C8FF00]">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">AI Brain (Script, Fact-Check & Strategy)</h2>
                <p className="text-[11px] text-slate-400">Claude recommended as primary; Gemini & OpenAI supported as fallback</p>
              </div>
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
                <option value="claude">Claude (Anthropic) — Recommended</option>
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI GPT</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">Claude Model</label>
              <input
                value={form.claude_model || ''}
                onChange={(e) => setVal('claude_model', e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 font-mono text-xs text-white"
              />
            </div>
          </div>

          {renderSecretField('anthropic_api_key', 'sk-ant-api03-...', 'claude')}
          {renderSecretField('gemini_api_key', 'AIzaSy...', 'gemini')}
          {renderSecretField('openai_api_key', 'sk-proj-...', 'openai')}
        </div>

        {/* 2. Voiceover / TTS Engine */}
        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
            <div className="rounded-xl bg-sky-500/15 p-2 text-sky-400">
              <Mic className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Voiceover & Neural TTS Engine</h2>
              <p className="text-[11px] text-slate-400">Edge-TTS works 100% free out of the box for both English & Bengali</p>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">Active TTS Provider</label>
            <select
              value={form.tts_provider || 'edge_tts'}
              onChange={(e) => setVal('tts_provider', e.target.value)}
              className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
            >
              <option value="edge_tts">Edge-TTS (Free Neural EN + বাংলা · Word Timestamps)</option>
              <option value="elevenlabs">ElevenLabs Studio Voice (Requires Key)</option>
              <option value="openai_tts">OpenAI TTS-1 (Uses OpenAI Key)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">English Neural Voice</label>
              <select
                value={form.edge_voice_en || 'en-GB-RyanNeural'}
                onChange={(e) => setVal('edge_voice_en', e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
              >
                <option value="en-GB-RyanNeural">Ryan (UK Creator — Like Reel)</option>
                <option value="en-US-AndrewNeural">Andrew (US Warm Male)</option>
                <option value="en-US-AvaNeural">Ava (US Expressive Female)</option>
                <option value="en-US-BrianNeural">Brian (US Explainer)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">Bengali Neural Voice (বাংলা)</label>
              <select
                value={form.edge_voice_bn || 'bn-BD-PradeepNeural'}
                onChange={(e) => setVal('edge_voice_bn', e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
              >
                <option value="bn-BD-PradeepNeural">Pradeep (Bangladesh Male)</option>
                <option value="bn-BD-NabanitaNeural">Nabanita (Bangladesh Female)</option>
                <option value="bn-IN-BashkarNeural">Bashkar (Kolkata Male)</option>
                <option value="bn-IN-TanishaaNeural">Tanishaa (Kolkata Female)</option>
              </select>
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

        {/* 3. Visuals & Brand Identity */}
        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
            <div className="rounded-xl bg-purple-500/15 p-2 text-purple-400">
              <Palette className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Visual Engine & Brand Identity</h2>
              <p className="text-[11px] text-slate-400">Control 1080×1920 rendering engine, frame QA, handle watermark & accent color</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">Scene Visual Renderer</label>
              <select
                value={form.image_provider || 'motion_cards'}
                onChange={(e) => setVal('image_provider', e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
              >
                <option value="motion_cards">Motion Cards & Vector Art (Free / Ultra-Clean)</option>
                <option value="gemini_imagen">Gemini Imagen 3 (Uses Gemini Key)</option>
                <option value="openai_image">OpenAI GPT Image (Uses OpenAI Key)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">Brand Handle Watermark</label>
              <input
                value={form.brand_handle || ''}
                onChange={(e) => setVal('brand_handle', e.target.value)}
                placeholder="@YOURBRAND"
                className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 font-mono text-xs text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-300">Brand Accent Color</label>
              <div className="flex items-center gap-2">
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
                  className="w-24 rounded-lg border border-slate-800 bg-[#080B12] px-2.5 py-1.5 font-mono text-xs text-white"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={(form.enable_frame_check || 'true') === 'true'}
                onChange={(e) => setVal('enable_frame_check', e.target.checked ? 'true' : 'false')}
                className="accent-[#C8FF00]"
              />
              Enable Vision Frame QA
            </label>
          </div>
        </div>

        {/* 4. Telegram 1-Tap Approval */}
        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
            <div className="rounded-xl bg-cyan-500/15 p-2 text-cyan-400">
              <Send className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Telegram Bot (1-Tap Phone Approval)</h2>
              <p className="text-[11px] text-slate-400">Create a free bot with @BotFather and receive every rendered MP4 on your phone</p>
            </div>
          </div>

          {renderSecretField('telegram_bot_token', '123456789:AAH...', 'telegram')}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">Telegram Chat ID</label>
              <input
                value={form.telegram_chat_id || ''}
                onChange={(e) => setVal('telegram_chat_id', e.target.value)}
                placeholder="e.g. 582910421"
                className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 font-mono text-xs text-white"
              />
            </div>
            <div className="flex items-end">
              <label className="flex w-full items-center gap-2 rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={(form.auto_send_telegram || 'true') === 'true'}
                  onChange={(e) => setVal('auto_send_telegram', e.target.checked ? 'true' : 'false')}
                  className="accent-[#C8FF00]"
                />
                Auto-send after render
              </label>
            </div>
          </div>
        </div>

        {/* 5. Social Publishing, Research & ManyChat */}
        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4 xl:col-span-2">
          <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
            <div className="rounded-xl bg-amber-500/15 p-2 text-amber-400">
              <Share2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Publishing, YouTube Research & Safe Auto-DM APIs</h2>
              <p className="text-[11px] text-slate-400">
                Use Postiz (recommended unified publisher) or individual platform APIs + Meta-approved ManyChat for Auto-DM
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {renderSecretField('youtube_api_key', 'AIzaSy... (YouTube Data API v3)', 'youtube')}
            {renderSecretField('postiz_api_key', 'Postiz / Scheduler API Key')}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">Postiz / Webhook Publish Endpoint</label>
              <input
                value={form.postiz_endpoint || ''}
                onChange={(e) => setVal('postiz_endpoint', e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 font-mono text-xs text-white"
              />
            </div>
            {renderSecretField('manychat_api_key', 'ManyChat API Key (Safe Keyword DM)')}
            {renderSecretField('meta_access_token', 'Meta Graph API Long-Lived Token')}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">Instagram Business Account ID</label>
              <input
                value={form.meta_ig_account_id || ''}
                onChange={(e) => setVal('meta_ig_account_id', e.target.value)}
                placeholder="17841400..."
                className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 font-mono text-xs text-white"
              />
            </div>
          </div>
        </div>

        {/* 6. Daily Schedule Defaults */}
        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 xl:col-span-2">
          <div className="mb-4 flex items-center gap-2 text-sm font-bold text-white">
            <Clock className="h-4 w-4 text-[#C8FF00]" />
            Automation Schedule & Workspace Defaults
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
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
              <label className="mb-1 block text-xs font-semibold text-slate-300">Optimal Publish Time</label>
              <input
                type="time"
                value={form.daily_publish_time || '19:00'}
                onChange={(e) => setVal('daily_publish_time', e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
              />
            </div>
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
          </div>
        </div>
      </div>
    </div>
  );
};

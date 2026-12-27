import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Cpu,
  FileText,
  Mic,
  Radio,
  Settings2,
} from 'lucide-react';
import type { HealthData } from '../../types';

interface Props {
  health: HealthData | null;
  langUI: 'en' | 'bn';
  onOpenSettings: () => void;
}

const APP_MAP: Array<{ key: string; label: string; group: 'ai' | 'social' }> = [
  { key: 'anthropic_api_key', label: 'Claude', group: 'ai' },
  { key: 'gemini_api_key', label: 'Gemini', group: 'ai' },
  { key: 'openai_api_key', label: 'OpenAI', group: 'ai' },
  { key: 'elevenlabs_api_key', label: 'ElevenLabs', group: 'ai' },
  { key: 'facebook_page_access_token', label: 'Facebook', group: 'social' },
  { key: 'meta_access_token', label: 'Instagram', group: 'social' },
  { key: 'youtube_api_key', label: 'YouTube', group: 'social' },
  { key: 'tiktok_access_token', label: 'TikTok', group: 'social' },
  { key: 'telegram_bot_token', label: 'Telegram', group: 'social' },
  { key: 'postiz_api_key', label: 'Postiz', group: 'social' },
];

export const ActiveEnginesBar: React.FC<Props> = ({ health, langUI, onOpenSettings }) => {
  const [expanded, setExpanded] = useState(true);
  const configured = new Set(health?.configured_apis || []);
  const llmProv = (health?.active_llm?.provider || 'local_smart').toLowerCase();
  const hasLiveLlm = !llmProv.startsWith('local') && llmProv !== '';
  const hasProVoice = health?.tts_provider === 'elevenlabs' && configured.has('elevenlabs_api_key');
  const hasAiArt =
    (health?.image_provider === 'gemini_imagen' && configured.has('gemini_api_key')) ||
    (health?.image_provider === 'openai_image' && configured.has('openai_api_key'));

  const connectedApps = APP_MAP.filter((a) => configured.has(a.key));

  const llmName =
    llmProv === 'claude'
      ? 'Claude Live API'
      : llmProv === 'gemini'
      ? 'Google Gemini API'
      : llmProv === 'openai'
      ? 'OpenAI GPT API'
      : langUI === 'bn'
      ? 'বিল্ট-ইন স্মার্ট ইঞ্জিন (ফ্রি)'
      : 'Built-in Smart Engine (Free)';

  const voiceName = hasProVoice
    ? 'ElevenLabs Pro Voice + BGM'
    : langUI === 'bn'
    ? 'ফ্রি নিউরাল ভয়েস (EN/বাংলা) + BGM'
    : 'Free Neural Voice (EN/BN) + BGM';

  const visualName = hasAiArt
    ? langUI === 'bn'
      ? 'AI আর্টওয়ার্ক + HD ভিডিও'
      : 'AI Artwork + HD Studio'
    : langUI === 'bn'
    ? 'লোকাল HD মোশন গ্রাফিক্স (ফ্রি)'
    : 'Built-in HD Motion Graphics (Free)';

  const pubCount = connectedApps.filter((a) => a.group === 'social').length;

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden shadow-sm">
      {/* Compact Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#C8FF00]/15 text-[#C8FF00]">
            <Cpu className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-white">
                {langUI === 'bn' ? 'অ্যাক্টিভ ভিডিও ইঞ্জিন ও কানেক্টেড API স্ট্যাটাস' : 'Active Video Engines & Connected APIs'}
              </span>
              {hasLiveLlm ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  {langUI === 'bn' ? 'লাইভ API চালু' : 'LIVE API MODE'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[10px] font-bold text-amber-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                  {langUI === 'bn' ? 'API ছাড়াই বিল্ট-ইন ফ্রি মোড চালু' : 'ZERO-API BUILT-IN MODE'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {hasLiveLlm
                ? langUI === 'bn'
                  ? `আপনার কানেক্টেড API (${connectedApps.map((a) => a.label).join(', ')}) দিয়ে লাইভ জেনারেশন চলছে।`
                  : `Running live with your connected apps: ${connectedApps.map((a) => a.label).join(', ')}.`
                : langUI === 'bn'
                ? 'কোনো API ছাড়াই আপনার টপিক, হুক ব্যাংক, ফ্রি বাংলা/ইংরেজি ভয়েস ও লোকাল HD গ্রাফিক্স দিয়ে রিল তৈরি হচ্ছে। AI API যুক্ত করলে কাস্টম স্ক্রিপ্ট আরও স্মার্ট হবে।'
                : 'Works with zero APIs using your Topic, Hook Bank, Lessons, Free EN/BN Voice & Local HD Motion Graphics. Connect Claude/Gemini anytime to upgrade to live AI writing.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-[#C8FF00] hover:border-[#C8FF00]/60 cursor-pointer"
          >
            <Settings2 className="h-3.5 w-3.5" />
            {langUI === 'bn' ? 'API কানেক্ট' : 'Connect APIs'}
          </button>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="rounded-xl border border-slate-800 bg-[#0A0D14] p-1.5 text-slate-400 hover:text-white cursor-pointer"
            title={expanded ? 'Hide details' : 'Show engine details'}
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Visual 4-Engine Breakdown + Connected Apps Matrix */}
      {expanded && (
        <div className="border-t border-slate-800/80 bg-[#0A0D14] px-4 py-3.5 space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                title: langUI === 'bn' ? '১. স্ক্রিপ্ট ও হুক' : '1. Script & Hooks',
                engine: llmName,
                live: hasLiveLlm,
                sub: hasLiveLlm
                  ? langUI === 'bn'
                    ? 'লাইভ AI স্ক্রিপ্ট + ফ্যাক্ট-চেক'
                    : 'Live AI writer + fact-check'
                  : langUI === 'bn'
                  ? 'হুক ব্যাংক + লেসন টেমপ্লেট ভিত্তিক'
                  : 'Built-in Hook Bank + Lessons',
                icon: FileText,
              },
              {
                title: langUI === 'bn' ? '২. ভয়েস ও মিউজিক' : '2. Voice & BGM',
                engine: voiceName,
                live: true,
                sub: hasProVoice
                  ? 'ElevenLabs Studio'
                  : langUI === 'bn'
                  ? 'সম্পূর্ণ ফ্রি · অটো-ডাকিং মিউজিক'
                  : '100% Free · Auto-ducked BGM',
                icon: Mic,
              },
              {
                title: langUI === 'bn' ? '৩. ভিজুয়াল ও ভিডিও' : '3. Visuals & Export',
                engine: visualName,
                live: true,
                sub: hasAiArt
                  ? 'AI Artwork + HD Video'
                  : langUI === 'bn'
                  ? 'লোকাল 1080×1920 + ক্যাপশন'
                  : 'Local 1080×1920 + Captions',
                icon: Clapperboard,
              },
              {
                title: langUI === 'bn' ? '৪. পাবলিশ ও রিমোট' : '4. Publish & Remote',
                engine:
                  pubCount > 0
                    ? `${pubCount} ${langUI === 'bn' ? 'চ্যানেল কানেক্টেড' : 'Channels Live'}`
                    : langUI === 'bn'
                    ? 'প্রিভিউ ও কিউ মোড'
                    : 'Preview & Queue Mode',
                live: pubCount > 0,
                sub:
                  pubCount > 0
                    ? langUI === 'bn'
                      ? 'অটো-পোস্ট ও টেলিগ্রাম রেডি'
                      : 'Auto-post & remote ready'
                    : langUI === 'bn'
                    ? 'ডাউনলোড রেডি · API দিলে অটো-পোস্ট'
                    : 'MP4 ready · Connect API to auto-post',
                icon: Radio,
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="rounded-xl border border-slate-800 bg-[#10141F] p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <Icon className="h-3 w-3 text-[#C8FF00]" />
                      {card.title}
                    </span>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        card.live ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                    />
                  </div>
                  <div className="truncate text-xs font-extrabold text-white">{card.engine}</div>
                  <div className="truncate text-[10px] text-slate-400">{card.sub}</div>
                </div>
              );
            })}
          </div>

          {/* Visual Per-App Connection Status Strip */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {langUI === 'bn' ? 'অ্যাপ স্ট্যাটাস:' : 'Apps:'}
            </span>
            {APP_MAP.map((app) => {
              const on = configured.has(app.key);
              return (
                <button
                  key={app.key}
                  type="button"
                  onClick={onOpenSettings}
                  title={
                    on
                      ? `${app.label}: Connected & Active ✓`
                      : `${app.label}: Not connected yet — click to connect in Settings`
                  }
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                    on
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                      : 'border-slate-800 bg-[#10141F] text-slate-500 hover:border-slate-700 hover:text-slate-300'
                  }`}
                >
                  {on ? (
                    <CheckCircle2 className="h-2.5 w-2.5 text-emerald-400" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-slate-600" />
                  )}
                  <span>{app.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

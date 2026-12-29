import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Cpu,
  FileText,
  Film,
  Mic,
  Radio,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import type { HealthData } from '../../types';

interface Props {
  health: HealthData | null;
  langUI: 'en' | 'bn';
  onOpenSettings: () => void;
}

interface FallbackStep {
  name: string;
  state: 'active' | 'ready' | 'missing' | 'fallback';
  note?: string;
}

export const ActiveEnginesBar: React.FC<Props> = ({ health, langUI, onOpenSettings }) => {
  const [expanded, setExpanded] = useState(true);
  const configured = new Set(health?.configured_apis || []);
  const llmProv = (health?.active_llm?.provider || 'local_smart').toLowerCase();
  const llmModel = health?.active_llm?.model || '';
  const hasLiveLlm = !llmProv.startsWith('local') && llmProv !== '';

  const hasClaude = configured.has('anthropic_api_key');
  const hasGemini = configured.has('gemini_api_key');
  const hasOpenAI = configured.has('openai_api_key');
  const hasEleven = configured.has('elevenlabs_api_key');
  const hasYT = configured.has('youtube_refresh_token') || configured.has('youtube_api_key');
  const hasFB = configured.has('facebook_page_access_token');
  const hasIG = configured.has('meta_access_token');
  const hasTT = configured.has('tiktok_access_token');
  const hasTG = configured.has('telegram_bot_token');
  const hasHub = configured.has('upload_post_api_key') || configured.has('postiz_api_key') || configured.has('custom_webhook_url');

  const voiceProv = (health?.tts_provider || 'edge_tts').toLowerCase();
  const activeVoice =
    voiceProv === 'elevenlabs' && hasEleven
      ? 'elevenlabs'
      : voiceProv === 'openai_tts' && hasOpenAI
      ? 'openai_tts'
      : 'edge_tts';

  const imgProv = (health?.agent_models?.visual?.active_provider || health?.image_provider || 'motion_cards').toLowerCase();
  const activeVisual =
    imgProv === 'gemini_imagen' && hasGemini
      ? 'gemini_imagen'
      : imgProv === 'openai_image' && hasOpenAI
      ? 'openai_image'
      : 'local_vector';

  const am = health?.agent_models;
  const customAgentSummary = am
    ? [
        am.script?.requested_provider && am.script.requested_provider !== 'auto'
          ? `Script: ${am.script.active_provider}`
          : null,
        am.factcheck?.requested_provider && am.factcheck.requested_provider !== 'auto'
          ? `QA: ${am.factcheck.active_provider}`
          : null,
        am.analytics?.requested_provider && am.analytics.requested_provider !== 'auto'
          ? `Growth: ${am.analytics.active_provider}`
          : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  const stages: Array<{
    num: string;
    title: string;
    agent: string;
    icon: React.ComponentType<{ className?: string }>;
    chain: FallbackStep[];
    summary: string;
  }> = [
    {
      num: '01',
      title: langUI === 'bn' ? 'স্ক্রিপ্ট, হুক ও ফ্যাক্ট-চেক' : 'Script, Hook & Fact-Check',
      agent: 'Strategy + Writer + Fact-Check QA',
      icon: FileText,
      chain: [
        { name: 'Claude', state: llmProv === 'claude' ? 'active' : hasClaude ? 'ready' : 'missing' },
        {
          name: llmProv === 'gemini' && llmModel ? `Gemini (${llmModel})` : 'Gemini 3.5',
          state: llmProv === 'gemini' ? 'active' : hasGemini ? 'ready' : 'missing',
        },
        { name: 'OpenAI', state: llmProv === 'openai' ? 'active' : hasOpenAI ? 'ready' : 'missing' },
        {
          name: langUI === 'bn' ? 'বিল্ট-ইন স্মার্ট (ফ্রি)' : 'Built-in Smart (Free)',
          state: !hasLiveLlm ? 'active' : 'fallback',
        },
      ],
      summary: customAgentSummary
        ? `${customAgentSummary} (per-agent routing)`
        : hasLiveLlm
        ? langUI === 'bn'
          ? 'কানেক্টেড AI কাজ করছে; বন্ধ হলে পরেরটি অটো চলবে'
          : 'Live AI active; auto-falls back if quota/key fails'
        : langUI === 'bn'
        ? 'API ছাড়াই বিল্ট-ইন ফ্রি ইঞ্জিন কাজ করছে'
        : 'Running 100% free via built-in smart fallback',
    },
    {
      num: '02',
      title: langUI === 'bn' ? 'ভয়েসওভার ও ব্যাকগ্রাউন্ড মিউজিক' : 'Voiceover & Auto-Duck BGM',
      agent: 'Voiceover + Timing + BGM Agent',
      icon: Mic,
      chain: [
        { name: 'ElevenLabs', state: activeVoice === 'elevenlabs' ? 'active' : hasEleven ? 'ready' : 'missing' },
        { name: 'OpenAI TTS', state: activeVoice === 'openai_tts' ? 'active' : hasOpenAI ? 'ready' : 'missing' },
        {
          name: langUI === 'bn' ? 'Edge Neural (ফ্রি EN/বাংলা)' : 'Edge Neural (Free EN/BN)',
          state: activeVoice === 'edge_tts' ? 'active' : 'fallback',
        },
      ],
      summary:
        activeVoice === 'edge_tts'
          ? langUI === 'bn'
            ? 'ফ্রি নিউরাল ভয়েস + অটো-ডাকিং মিউজিক চালু'
            : 'Free Neural EN/BN voice + auto-ducked BGM active'
          : langUI === 'bn'
          ? 'প্রো ভয়েস চালু; এরর হলে ফ্রি Edge-TTS অটো চলবে'
          : 'Pro voice active; auto-falls back to free Edge-TTS',
    },
    {
      num: '03',
      title: langUI === 'bn' ? 'সিন ভিজুয়াল ও কভার ডিজাইন' : 'Scene Visuals & Cover Art',
      agent: 'Visual Designer + Frame QA Agent',
      icon: Clapperboard,
      chain: [
        { name: 'Gemini Imagen', state: activeVisual === 'gemini_imagen' ? 'active' : hasGemini ? 'ready' : 'missing' },
        { name: 'OpenAI Art', state: activeVisual === 'openai_image' ? 'active' : hasOpenAI ? 'ready' : 'missing' },
        {
          name: langUI === 'bn' ? 'লোকাল HD ভেক্টর (ফ্রি)' : 'Local HD Vector (Free)',
          state: activeVisual === 'local_vector' ? 'active' : 'fallback',
        },
      ],
      summary: langUI === 'bn'
        ? 'প্রতিটি সিন + ইউটিউব/রিলস কভার (1080×1920) তৈরি'
        : 'Renders 1080×1920 scenes + custom Cover Thumbnail',
    },
    {
      num: '04',
      title: langUI === 'bn' ? 'ভিডিও এডিটিং ও ক্যাপশন' : 'Video Render & Captions',
      agent: 'HD Video Studio Engine',
      icon: Film,
      chain: [
        { name: 'HD MP4 Engine', state: health?.ffmpeg_available ? 'active' : 'missing' },
        { name: 'Animated Subtitles', state: 'active' },
        { name: 'Auto-Duck Mix', state: 'active' },
      ],
      summary: langUI === 'bn'
        ? 'লোকাল সার্ভারে ফ্রি 1080×1920 @ 30fps MP4 রেন্ডার'
        : 'Always runs locally — zero render fees or watermarks',
    },
    {
      num: '05',
      title: langUI === 'bn' ? 'পাবলিশ ও ২৪/৭ রিকভারি' : 'Multi-Channel & 24/7 Watchdog',
      agent: 'Publisher + Telegram Watchdog',
      icon: Radio,
      chain: [
        { name: 'YouTube', state: hasYT ? 'active' : 'missing' },
        { name: 'Facebook', state: hasFB ? 'active' : 'missing' },
        { name: 'Instagram', state: hasIG ? 'active' : 'missing' },
        { name: 'TikTok', state: hasTT ? 'active' : 'missing' },
        { name: 'Telegram', state: hasTG ? 'active' : 'missing' },
        ...(hasHub ? [{ name: 'Auto-Post Hub', state: 'active' as const }] : []),
        { name: 'MP4 Download', state: 'fallback' },
      ],
      summary: langUI === 'bn'
        ? 'কোনো চ্যানেল ফেইল করলে টেলিগ্রামে অ্যালার্ট ও ১-ট্যাপ রিট্রাই'
        : 'Auto-publishes + alerts Telegram with 1-tap retry on failure',
    },
  ];

  const pillClass = (st: FallbackStep['state']) => {
    if (st === 'active') {
      return 'border-emerald-500/50 bg-emerald-500/15 text-emerald-400 font-extrabold';
    }
    if (st === 'ready') {
      return 'border-sky-500/40 bg-sky-500/10 text-sky-400 font-bold';
    }
    if (st === 'fallback') {
      return 'border-[#C8FF00]/45 bg-[#C8FF00]/10 text-[#C8FF00] font-bold';
    }
    return 'border-slate-800 bg-[#0A0D14] text-slate-500 line-through decoration-slate-600/60';
  };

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
              <span className="text-sm font-extrabold text-white">
                {langUI === 'bn'
                  ? 'ভিডিও জেনারেশন এজেন্ট ও অটো-ফলব্যাক ম্যাপ'
                  : 'AI Agents, Tools & Auto-Fallback Blueprint'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-400">
                <ShieldCheck className="h-3 w-3" />
                {hasLiveLlm
                  ? langUI === 'bn'
                    ? `লাইভ AI (${llmProv.toUpperCase()}) + অটো-ফলব্যাক`
                    : `LIVE AI (${llmProv.toUpperCase()}) + AUTO-FALLBACK`
                  : langUI === 'bn'
                  ? '১০০% ফ্রি বিল্ট-ইন অটো-ফলব্যাক চালু'
                  : '100% FREE BUILT-IN FALLBACK ACTIVE'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              {langUI === 'bn'
                ? 'কোন এজেন্ট কোন টুল ব্যবহার করছে এবং কোনো API না থাকলে বা ক্রেডিট শেষ হলে কোন বিকল্প (Fallback) অটোমেটিক কাজ করবে তা এখানে দেখুন।'
                : 'See which agent & tool runs each step — if any paid API is missing or out of credits, the next fallback takes over automatically.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-[#C8FF00] hover:border-[#C8FF00]/60 cursor-pointer"
          >
            <Settings2 className="h-3.5 w-3.5" />
            {langUI === 'bn' ? 'কনফিগার করুন' : 'Configure'}
          </button>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="rounded-xl border border-slate-800 bg-[#0A0D14] p-1.5 text-slate-400 hover:text-white cursor-pointer"
            title={expanded ? 'Collapse' : 'Expand'}
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-slate-800/80 bg-[#0A0D14] p-4 space-y-3">
          {/* Legend */}
          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-bold text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              {langUI === 'bn' ? 'এখন চলছে (Active)' : 'Active Now'}
            </span>
            <span className="inline-flex items-center gap-1.5 font-bold text-sky-400">
              <span className="h-2 w-2 rounded-full bg-sky-400" />
              {langUI === 'bn' ? 'কানেক্টেড ব্যাকআপ' : 'Ready Backup'}
            </span>
            <span className="inline-flex items-center gap-1.5 font-bold text-[#C8FF00]">
              <span className="h-2 w-2 rounded-full bg-[#C8FF00]" />
              {langUI === 'bn' ? 'অটো ফ্রি বিকল্প (Fallback)' : 'Guaranteed Free Fallback'}
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500">
              <span className="h-2 w-2 rounded-full bg-slate-600" />
              {langUI === 'bn' ? 'সেট নেই (স্কিপড)' : 'Not Set (Skipped)'}
            </span>
          </div>

          {/* 5-Stage Visual Fallback Blueprint Cards */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
            {stages.map((st) => {
              const Icon = st.icon;
              return (
                <div
                  key={st.num}
                  onClick={onOpenSettings}
                  className="flex flex-col justify-between gap-2.5 rounded-2xl border border-slate-800 bg-[#10141F] p-3.5 transition hover:border-[#C8FF00]/45 cursor-pointer"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-extrabold text-[#C8FF00]">
                        <Icon className="h-3.5 w-3.5" />
                        {st.num}
                      </span>
                      <span className="truncate text-[10px] font-semibold text-slate-400">{st.agent}</span>
                    </div>
                    <div className="text-xs font-extrabold text-white">{st.title}</div>

                    {/* Visual Primary -> Fallback Chain */}
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      {st.chain.map((step, idx) => (
                        <React.Fragment key={step.name}>
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] ${pillClass(
                              step.state
                            )}`}
                          >
                            {step.state === 'active' && <CheckCircle2 className="h-2.5 w-2.5 shrink-0" />}
                            <span>{step.name}</span>
                          </span>
                          {idx < st.chain.length - 1 && st.num !== '04' && st.num !== '05' && (
                            <ArrowRight className="h-2.5 w-2.5 shrink-0 text-slate-600" />
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-slate-800/80 pt-2 text-[10px] text-slate-400">{st.summary}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

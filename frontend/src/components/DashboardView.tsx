import React from 'react';
import {
  Activity,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clapperboard,
  Clock,
  Cpu,
  Flame,
  KeyRound,
  Layers,
  Play,
  Radar,
  Send,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { HealthData, ReelItem, TabKey } from '../types';

interface Props {
  health: HealthData | null;
  reels: ReelItem[];
  settingsMap: Record<string, string>;
  langUI: 'en' | 'bn';
  onNavigate: (tab: TabKey) => void;
  onOpenReel: (reelId: number) => void;
}

const WORKFLOW_NODES: Array<{
  step: string;
  title: string;
  bnTitle: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
  tab: TabKey;
  apiHint?: string;
}> = [
  { step: '01', title: 'Research Agent', bnTitle: 'রিসার্চ এজেন্ট', subtitle: '6:00 AM · 10x Outliers', icon: Radar, tab: 'strategy', apiHint: 'youtube_api_key' },
  { step: '02', title: 'Hook Bank', bnTitle: 'হুক ব্যাংক', subtitle: 'Saves winning openers', icon: Flame, tab: 'strategy' },
  { step: '03', title: 'Strategy Agent', bnTitle: 'স্ট্র্যাটেজি এজেন্ট', subtitle: 'Picks untouched topic', icon: Layers, tab: 'strategy' },
  { step: '04', title: 'Claude Script', bnTitle: 'ক্লড স্ক্রিপ্ট', subtitle: 'Writes with proven hook', icon: Sparkles, tab: 'studio', apiHint: 'anthropic_api_key' },
  { step: '05', title: 'Fact Check', bnTitle: 'ফ্যাক্ট-চেক', subtitle: 'Flags & rewrites claims', icon: ShieldCheck, tab: 'studio' },
  { step: '06', title: 'Video & Voice', bnTitle: 'ভিডিও ও ভয়েস', subtitle: 'TTS + Frames + Captions', icon: Clapperboard, tab: 'studio' },
  { step: '07', title: 'Frame QA', bnTitle: 'ফ্রেম কিউএ', subtitle: 'Vision defect check', icon: Cpu, tab: 'studio' },
  { step: '08', title: '1-Tap Approval', bnTitle: 'টেলিগ্রাম অ্যাপ্রুভাল', subtitle: 'Telegram + Studio Inbox', icon: Send, tab: 'approvals', apiHint: 'telegram_bot_token' },
  { step: '09', title: 'Multi-Post', bnTitle: 'মাল্টি-প্ল্যাটফর্ম পোস্ট', subtitle: '7:00 PM · IG / TT / YT', icon: Clock, tab: 'approvals', apiHint: 'postiz_api_key' },
  { step: '10', title: 'Analytics Loop', bnTitle: 'অ্যানালিটিক্স লুপ', subtitle: '+3d Hit A/B or Flop Lesson', icon: TrendingUp, tab: 'analytics' },
];

export const DashboardView: React.FC<Props> = ({ health, reels, settingsMap, langUI, onNavigate, onOpenReel }) => {
  const configured = new Set(health?.configured_apis || []);
  const stats = health?.stats;
  const researchTime = settingsMap.daily_research_time || '06:00';
  const publishTime = settingsMap.daily_publish_time || '19:00';
  const outlierMult = settingsMap.outlier_multiplier_threshold || '10';
  const resolution = settingsMap.video_resolution || '1080x1920';
  const abCount = settingsMap.hit_ab_hooks_count || '3';

  const dynamicSubtitle = (step: string, fallback: string) => {
    if (step === '01') return `${researchTime} · ${outlierMult}× Outliers`;
    if (step === '06') return `${resolution} · TTS + Captions`;
    if (step === '09') return `${publishTime} · Multi-Channel`;
    if (step === '10') return `+3d ${abCount}× A/B or Lesson`;
    return fallback;
  };

  const kpis = [
    {
      label: langUI === 'bn' ? 'মোট তৈরি রিল' : 'Reels Produced',
      value: stats?.total_reels ?? 0,
      sub: `${stats?.published_reels ?? 0} published`,
      icon: Clapperboard,
      accent: 'text-[#C8FF00]',
    },
    {
      label: langUI === 'bn' ? 'অ্যাপ্রুভালের অপেক্ষায়' : 'Awaiting Approval',
      value: stats?.ready_approval ?? 0,
      sub: '1-tap review ready',
      icon: CheckCircle2,
      accent: 'text-emerald-400',
    },
    {
      label: langUI === 'bn' ? 'হুক ও কনটেন্ট ম্যাপ' : 'Hooks & Pending Topics',
      value: `${stats?.hooks_count ?? 0} / ${stats?.topics_pending ?? 0}`,
      sub: `${stats?.lessons_count ?? 0} lessons active`,
      icon: Flame,
      accent: 'text-amber-400',
    },
    {
      label: langUI === 'bn' ? 'কানেক্টেড API কী' : 'Connected API Vault',
      value: `${health?.configured_api_count ?? 0} / 9`,
      sub: health?.active_llm.provider === 'local_smart_demo' ? 'Local Free Mode' : `Active: ${health?.active_llm.provider}`,
      icon: KeyRound,
      accent: 'text-sky-400',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-800/80 bg-gradient-to-br from-[#101522] via-[#0D111C] to-[#0A0D14] p-6 lg:p-8">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#C8FF00]/10 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#C8FF00]/30 bg-[#C8FF00]/10 px-3 py-1 text-xs font-semibold text-[#C8FF00]">
              <Bot className="h-3.5 w-3.5" />
              {langUI === 'bn'
                ? 'লোকাল কোড + AI অটোনোমাস রিল ফ্যাক্টরি (পদ্ধতি A)'
                : 'LOCAL-FIRST AUTONOMOUS REEL FACTORY · METHOD A'}
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white lg:text-3xl">
              {langUI === 'bn'
                ? 'আপনার AI রিল অটোমেশন কমান্ড সেন্টার'
                : 'Autonomous Short-Form Content Pipeline'}
            </h1>
            <p className="text-sm leading-relaxed text-slate-400">
              {langUI === 'bn'
                ? 'রিসার্চ থেকে শুরু করে ক্লড স্ক্রিপ্ট, ফ্যাক্ট-চেক, ফ্রি নিউরাল ভয়েসওভার, ৯:১৬ FFmpeg ভিডিও রেন্ডার, টেলিগ্রাম অ্যাপ্রুভাল এবং সেলফ-লার্নিং অ্যানালিটিক্স—সব এক ড্যাশবোর্ডে।'
                : 'End-to-end local multi-agent studio: Outlier research, Claude scripting, claim fact-checking, neural voiceovers, 1080×1920 FFmpeg rendering with kinetic captions, Telegram 1-tap approval, and a +3 day self-learning loop.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => onNavigate('studio')}
              className="glow-lime inline-flex items-center gap-2 rounded-xl bg-[#C8FF00] px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-[#d8ff40] cursor-pointer"
            >
              <Play className="h-4 w-4 fill-slate-950" />
              {langUI === 'bn' ? 'নতুন রিল তৈরি করুন' : 'Generate New Reel'}
            </button>
            <button
              onClick={() => onNavigate('settings')}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-3 text-sm font-semibold text-slate-200 transition hover:border-[#C8FF00]/50 hover:text-white cursor-pointer"
            >
              <KeyRound className="h-4 w-4 text-[#C8FF00]" />
              {langUI === 'bn' ? 'API কী সেটআপ করুন' : 'Configure API Vault'}
            </button>
          </div>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-2xl border border-slate-800/80 bg-[#10141F]/90 p-5 transition hover:border-slate-700"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-400">{kpi.label}</span>
                <div className="rounded-lg bg-slate-900 p-2 border border-slate-800">
                  <Icon className={`h-4 w-4 ${kpi.accent}`} />
                </div>
              </div>
              <div className="mt-3 text-2xl font-bold text-white">{kpi.value}</div>
              <div className="mt-1 text-xs text-slate-500">{kpi.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Interactive 10-Node Autonomous Workflow Map */}
      <div className="rounded-2xl border border-slate-800/80 bg-[#0E121C] p-6 bg-grid-pattern">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <Activity className="h-4 w-4 text-[#C8FF00]" />
              {langUI === 'bn' ? '১০-ধাপের অটোনোমাস এজেন্ট ওয়ার্কফ্লো ম্যাপ' : '10-Agent Autonomous Workflow Architecture'}
            </h2>
            <p className="text-xs text-slate-400">
              {langUI === 'bn'
                ? 'যেকোনো এজেন্ট কার্ডে ক্লিক করে সরাসরি সেই মডিউল ওপেন করুন'
                : 'Click any agent node to inspect or operate that stage directly'}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              FFmpeg {health?.ffmpeg_available ? 'Ready' : 'Missing'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-300">
              TTS: {health?.tts_provider || 'edge_tts'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {WORKFLOW_NODES.map((node) => {
            const Icon = node.icon;
            const apiConnected = !node.apiHint || configured.has(node.apiHint);
            return (
              <button
                key={node.step}
                onClick={() => onNavigate(node.tab)}
                className="group relative flex flex-col justify-between rounded-xl border border-slate-800 bg-[#121725]/95 p-4 text-left transition hover:border-[#C8FF00]/60 hover:bg-[#151b2b] cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-semibold text-[#C8FF00]">{node.step}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      apiConnected
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                        : 'bg-amber-500/10 text-amber-300 border border-amber-500/20'
                    }`}
                  >
                    {apiConnected ? 'READY' : 'OPTIONAL API'}
                  </span>
                </div>
                <div className="mt-3 flex items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900 text-slate-200 group-hover:border-[#C8FF00]/40 group-hover:text-[#C8FF00]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-white">
                      {langUI === 'bn' ? node.bnTitle : node.title}
                    </div>
                    <div className="truncate text-[11px] text-slate-400">
                      {dynamicSubtitle(node.step, node.subtitle)}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Recent Reels Productions */}
      <div className="rounded-2xl border border-slate-800/80 bg-[#10141F] p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-white">
            {langUI === 'bn' ? 'সাম্প্রতিক তৈরি রিলসমূহ' : 'Recent Reel Productions'}
          </h2>
          <button
            onClick={() => onNavigate('studio')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#C8FF00] hover:underline cursor-pointer"
          >
            {langUI === 'bn' ? 'স্টুডিওতে যান' : 'Open Studio'}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {reels.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-[#0B0E17] py-12 text-center">
            <Clapperboard className="h-10 w-10 text-slate-600" />
            <p className="mt-3 text-sm font-medium text-slate-300">
              {langUI === 'bn' ? 'এখনো কোনো রিল তৈরি করা হয়নি' : 'No reels generated yet'}
            </p>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              {langUI === 'bn'
                ? 'কোনো পেইড API কী ছাড়াই এখনই ফ্রি লোকাল ইঞ্জিন দিয়ে আপনার প্রথম ৯:১৬ MP4 রিল টেস্ট করতে পারেন, অথবা API Vault-এ Claude কী বসিয়ে শুরু করুন।'
                : 'Test your first 1080×1920 MP4 reel immediately using the free local neural TTS + FFmpeg engine, or paste your Claude API key in API Vault first.'}
            </p>
            <button
              onClick={() => onNavigate('studio')}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-slate-950" />
              {langUI === 'bn' ? 'প্রথম রিল তৈরি করুন' : 'Create First Reel'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {reels.slice(0, 6).map((reel) => (
              <div
                key={reel.id}
                onClick={() => onOpenReel(reel.id)}
                className="group flex gap-4 rounded-xl border border-slate-800 bg-[#0C101A] p-3.5 transition hover:border-[#C8FF00]/50 cursor-pointer"
              >
                <div className="relative h-24 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-800 bg-slate-900">
                  {reel.cover_path ? (
                    <img src={reel.cover_path} alt={reel.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-600">
                      <Clapperboard className="h-5 w-5" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-300">
                      {reel.language === 'bn' ? 'বাংলা' : 'EN'} · {reel.style.replace('_', ' ')}
                    </span>
                    <StatusPill status={reel.status} />
                  </div>
                  <h3 className="mt-1.5 truncate text-sm font-semibold text-white group-hover:text-[#C8FF00]">
                    {reel.title}
                  </h3>
                  <p className="mt-1 line-clamp-1 text-xs text-slate-400">{reel.hook_used}</p>
                  <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-500">
                    <span>{reel.duration_sec ? `${reel.duration_sec}s` : `${reel.progress}%`}</span>
                    <span>•</span>
                    <span>{reel.scheduled_time}</span>
                    {reel.views > 0 && (
                      <>
                        <span>•</span>
                        <span className="text-emerald-400">{reel.views.toLocaleString()} views</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const StatusPill: React.FC<{ status: string }> = ({ status }) => {
  const styles: Record<string, string> = {
    queued: 'bg-slate-800 text-slate-300 border-slate-700',
    running: 'bg-sky-500/15 text-sky-300 border-sky-500/30 animate-pulse',
    ready_for_approval: 'bg-[#C8FF00]/15 text-[#C8FF00] border-[#C8FF00]/35',
    published: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    rejected: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    failed: 'bg-red-500/15 text-red-300 border-red-500/30',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
        styles[status] || styles.queued
      }`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
};

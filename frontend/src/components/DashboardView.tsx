import React from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Clapperboard,
  Eye,
  Flame,
  KeyRound,
  Play,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import type { HealthData, ReelItem, TabKey } from '../types';

interface Props {
  health: HealthData | null;
  reels: ReelItem[];
  settingsMap: Record<string, string>;
  langUI: 'en' | 'bn';
  onNavigate: (tab: TabKey) => void;
  onOpenReel: (reelId: number) => void;
}

const SPARK_VIEWS = [{ v: 18 }, { v: 42 }, { v: 36 }, { v: 95 }, { v: 142 }, { v: 184 }];
const SPARK_REELS = [{ v: 1 }, { v: 2 }, { v: 3 }, { v: 4 }, { v: 5 }, { v: 6 }];
const SPARK_HOOKS = [{ v: 3 }, { v: 5 }, { v: 7 }, { v: 8 }, { v: 10 }, { v: 12 }];

export const DashboardView: React.FC<Props> = ({
  health,
  reels,
  settingsMap,
  langUI,
  onNavigate,
  onOpenReel,
}) => {
  const stats = health?.stats;
  const totalViews = reels.reduce((acc, r) => acc + (r.views || 0), 0);
  const hitCount = reels.filter((r) => r.verdict === 'hit').length;
  const researchTime = settingsMap.daily_research_time || '06:00';
  const publishTime = settingsMap.daily_publish_time || '19:00';
  const outlierMult = settingsMap.outlier_multiplier_threshold || '10';
  const resolution = settingsMap.video_resolution || '1080x1920';

  const formatCompact = (n: number) => {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
    return String(n);
  };

  const flowNodes: Array<{
    id: string;
    x: number;
    y: number;
    label: string;
    bn: string;
    chip: string;
    color: string;
    tab: TabKey;
  }> = [
    { id: '01', x: 30, y: 28, label: 'Research', bn: 'রিসার্চ', chip: `${researchTime} · ${outlierMult}×`, color: '#38BDF8', tab: 'strategy' },
    { id: '02', x: 215, y: 28, label: 'Claude Script', bn: 'ক্লড স্ক্রিপ্ট', chip: 'Hook + QA', color: '#A3E635', tab: 'studio' },
    { id: '03', x: 400, y: 28, label: 'FFmpeg Render', bn: 'ভিডিও রেন্ডার', chip: resolution, color: '#A855F7', tab: 'studio' },
    { id: '04', x: 585, y: 28, label: '1-Tap Yes', bn: 'অ্যাপ্রুভাল', chip: 'Telegram', color: '#06B6D4', tab: 'approvals' },
    { id: '05', x: 400, y: 122, label: 'Multi-Post', bn: 'মাল্টি-পোস্ট', chip: `${publishTime} Peak`, color: '#10B981', tab: 'approvals' },
    { id: '06', x: 140, y: 122, label: '+3d Smart Loop', bn: 'সেলফ-লার্নিং', chip: 'Hit A/B · Lesson', color: '#F59E0B', tab: 'analytics' },
  ];

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Compact Visual Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="animate-pulse-glow flex h-11 w-11 items-center justify-center rounded-2xl bg-[#C8FF00] text-slate-950">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              {langUI === 'bn' ? 'অটোনোমাস রিল স্টুডিও' : 'Autonomous Reel Studio'}
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                FFmpeg {health?.ffmpeg_available ? 'Ready' : 'Off'}
              </span>
              <span>·</span>
              <span className="font-mono">{resolution}</span>
              <span>·</span>
              <span>{health?.tts_provider || 'edge_tts'}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => onNavigate('settings')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-[#10141F] px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:-translate-y-0.5 hover:border-[#C8FF00]/50 cursor-pointer"
          >
            <Sliders className="h-3.5 w-3.5 text-[#C8FF00]" />
            {langUI === 'bn' ? 'সেটিংস' : 'Configure'}
          </button>
          <button
            onClick={() => onNavigate('studio')}
            className="glow-lime inline-flex items-center gap-2 rounded-xl bg-[#C8FF00] px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:-translate-y-0.5 hover:bg-[#d8ff40] cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-slate-950" />
            {langUI === 'bn' ? 'নতুন রিল বানান' : 'New Reel'}
          </button>
        </div>
      </div>

      {/* 4 Visual KPI Cards with Mini Sparklines */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[
          {
            label: langUI === 'bn' ? 'মোট ভিউ' : 'Total Reach',
            val: formatCompact(totalViews),
            chip: `${hitCount} HIT 🔥`,
            icon: Eye,
            color: '#C8FF00',
            data: SPARK_VIEWS,
            tab: 'analytics' as TabKey,
          },
          {
            label: langUI === 'bn' ? 'রিল তৈরি' : 'Studio Reels',
            val: String(reels.length),
            chip: `${stats?.published_reels ?? 0} Live`,
            icon: Clapperboard,
            color: '#38BDF8',
            data: SPARK_REELS,
            tab: 'studio' as TabKey,
          },
          {
            label: langUI === 'bn' ? 'অ্যাপ্রুভাল বাকি' : '1-Tap Queue',
            val: String(stats?.ready_approval ?? 0),
            chip: `${publishTime} Peak`,
            icon: CheckCircle2,
            color: '#10B981',
            data: SPARK_HOOKS,
            tab: 'approvals' as TabKey,
          },
          {
            label: langUI === 'bn' ? 'API ভল্ট' : 'Connected APIs',
            val: `${health?.configured_api_count ?? 0}/9`,
            chip: `${stats?.hooks_count ?? 0} Hooks`,
            icon: KeyRound,
            color: '#A855F7',
            data: SPARK_HOOKS,
            tab: 'settings' as TabKey,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              onClick={() => onNavigate(card.tab)}
              className="group relative overflow-hidden rounded-2xl border border-slate-800/80 bg-[#10141F] p-4 text-left transition hover:-translate-y-0.5 hover:border-[#C8FF00]/40 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {card.label}
                </span>
                <Icon className="h-4 w-4 text-slate-400 group-hover:text-[#C8FF00]" />
              </div>
              <div className="mt-2 flex items-end justify-between gap-2">
                <div>
                  <div className="text-2xl font-extrabold tracking-tight text-white">{card.val}</div>
                  <span className="mt-1 inline-block rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-300">
                    {card.chip}
                  </span>
                </div>
                <div className="h-11 w-20 opacity-85">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={card.data}>
                      <Area
                        type="monotone"
                        dataKey="v"
                        stroke={card.color}
                        strokeWidth={2}
                        fill={card.color}
                        fillOpacity={0.14}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Animated Live Visual Pipeline Canvas */}
      <div className="overflow-hidden rounded-2xl border border-slate-800/80 bg-[#0E121C] p-5 bg-grid-pattern">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-[#C8FF00]" />
            <span className="text-sm font-bold text-white">
              {langUI === 'bn' ? 'লাইভ অটোমেশন ফ্লো' : 'Live Automation Flow'}
            </span>
          </div>
          <span className="rounded-full bg-[#C8FF00]/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#C8FF00]">
            {langUI === 'bn' ? 'যেকোনো নোডে ক্লিক করুন' : 'CLICK ANY NODE'}
          </span>
        </div>

        <div className="w-full overflow-x-auto">
          <svg viewBox="0 0 760 200" className="min-w-[660px] w-full h-auto">
            <defs>
              <linearGradient id="liveFlowGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="50%" stopColor="#C8FF00" />
                <stop offset="100%" stopColor="#10B981" />
              </linearGradient>
              <path
                id="loopTrack"
                d="M 105 58 L 660 58 C 725 58 725 152 660 152 L 105 152 C 45 152 45 58 105 58"
              />
            </defs>

            {/* Animated dashed track */}
            <use
              href="#loopTrack"
              fill="none"
              stroke="url(#liveFlowGrad)"
              strokeWidth="2.5"
              strokeDasharray="7 6"
              className="animate-dash-flow"
              opacity="0.7"
            />

            {/* Moving glowing energy orb along loop */}
            <circle r="5" fill="#C8FF00">
              <animateMotion dur="6s" repeatCount="indefinite">
                <mpath href="#loopTrack" />
              </animateMotion>
            </circle>
            <circle r="4" fill="#38BDF8">
              <animateMotion dur="6s" begin="3s" repeatCount="indefinite">
                <mpath href="#loopTrack" />
              </animateMotion>
            </circle>

            {/* Interactive Clickable Visual Nodes */}
            {flowNodes.map((n) => (
              <g
                key={n.id}
                transform={`translate(${n.x}, ${n.y})`}
                onClick={() => onNavigate(n.tab)}
                className="cursor-pointer transition-opacity hover:opacity-95"
              >
                <rect
                  width="150"
                  height="62"
                  rx="14"
                  fill="#121826"
                  stroke={n.color}
                  strokeWidth="2"
                />
                <circle cx="18" cy="20" r="4" fill={n.color} />
                <text x="28" y="24" fill="#94A3B8" fontSize="9.5" fontWeight="700" fontFamily="monospace">
                  {n.id}
                </text>
                <text x="16" y="42" fill="#FFFFFF" fontSize="12" fontWeight="700">
                  {langUI === 'bn' ? n.bn : n.label}
                </text>
                <rect x="16" y="48" width="118" height="0" />
                <text x="138" y="24" textAnchor="end" fill={n.color} fontSize="9" fontWeight="700">
                  {n.chip}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </div>

      {/* Netflix / OpusClip-Style 9:16 Visual Reel Poster Gallery */}
      <div>
        <div className="mb-3.5 flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">
            {langUI === 'bn' ? 'স্টুডিও রিল গ্যালারি' : 'Reel Gallery'} ({reels.length})
          </h2>
          <button
            onClick={() => onNavigate('studio')}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#C8FF00] hover:underline cursor-pointer"
          >
            {langUI === 'bn' ? 'সব দেখুন' : 'Open Studio'}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {reels.slice(0, 6).map((reel) => (
            <div
              key={reel.id}
              onClick={() => onOpenReel(reel.id)}
              className="group relative aspect-[9/16] overflow-hidden rounded-2xl border border-slate-800 bg-[#0D111A] shadow-lg transition duration-300 hover:-translate-y-1 hover:border-[#C8FF00]/70 cursor-pointer"
            >
              {reel.cover_path ? (
                <img
                  src={reel.cover_path}
                  alt={reel.title}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-slate-900 text-slate-600">
                  <Clapperboard className="h-8 w-8" />
                </div>
              )}

              {/* Gradient scrim */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-black/40" />

              {/* Top pills */}
              <div className="absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-1">
                <span className="rounded-md bg-black/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white backdrop-blur-sm">
                  {reel.duration_sec ? `${Math.round(reel.duration_sec)}s` : `${reel.progress}%`}
                </span>
                {reel.verdict === 'hit' ? (
                  <span className="rounded-md bg-[#C8FF00] px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                    HIT 🔥
                  </span>
                ) : reel.verdict === 'flop' ? (
                  <span className="rounded-md bg-rose-500/90 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    FLOP
                  </span>
                ) : reel.status === 'ready_for_approval' ? (
                  <span className="rounded-md bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                    APPROVE
                  </span>
                ) : null}
              </div>

              {/* Hover Play Center Icon */}
              <div className="absolute inset-0 flex items-center justify-center opacity-0 transition group-hover:opacity-100">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#C8FF00] text-slate-950 shadow-xl">
                  <Play className="h-5 w-5 fill-slate-950 ml-0.5" />
                </div>
              </div>

              {/* Bottom Title & Views */}
              <div className="absolute inset-x-2.5 bottom-2.5">
                <p className="line-clamp-2 text-xs font-bold leading-snug text-white drop-shadow">
                  {reel.title}
                </p>
                <div className="mt-1 flex items-center justify-between text-[10px] text-slate-300">
                  <span className="uppercase">{reel.language === 'bn' ? 'বাংলা' : 'EN'}</span>
                  {reel.views > 0 ? (
                    <span className="font-mono font-bold text-[#C8FF00]">
                      {formatCompact(reel.views)} views
                    </span>
                  ) : (
                    <span className="font-mono text-slate-300">{reel.scheduled_time}</span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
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

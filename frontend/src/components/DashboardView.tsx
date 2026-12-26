import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Clapperboard,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Film,
  Flame,
  Play,
  Search,
  Sliders,
  Trash2,
} from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import { api } from '../api';
import type { HealthData, ReelItem, TabKey } from '../types';
import { BrandLogo } from './ui/BrandLogo';
import { DetailModal } from './ui/DetailModal';
import { PaginationBar } from './ui/PaginationBar';
import { SectionBlock } from './ui/SectionBlock';
import { Select2 } from './ui/Select2';
import { PLATFORM_META, SocialBadgeIcon } from './ui/SocialIcons';
import { useSwal } from './ui/SweetAlert';

interface Props {
  health: HealthData | null;
  reels: ReelItem[];
  settingsMap: Record<string, string>;
  theme: 'dark' | 'light';
  langUI: 'en' | 'bn';
  onNavigate: (tab: TabKey) => void;
  onOpenReel: (reelId: number) => void;
  onRefreshAll: () => void;
}

const SPARK_VIEWS = [{ v: 18 }, { v: 42 }, { v: 36 }, { v: 95 }, { v: 142 }, { v: 184 }];
const SPARK_REELS = [{ v: 1 }, { v: 2 }, { v: 3 }, { v: 4 }, { v: 5 }, { v: 6 }];
const SPARK_HOOKS = [{ v: 3 }, { v: 5 }, { v: 7 }, { v: 8 }, { v: 10 }, { v: 12 }];

export const DashboardView: React.FC<Props> = ({
  health,
  reels,
  settingsMap,
  theme,
  langUI,
  onNavigate,
  onOpenReel,
  onRefreshAll,
}) => {
  const swal = useSwal();
  const isLight = theme === 'light';
  const stats = health?.stats;
  const totalViews = reels.reduce((acc, r) => acc + (r.views || 0), 0);
  const hitCount = reels.filter((r) => r.verdict === 'hit').length;
  const researchTime = settingsMap.daily_research_time || '06:00';
  const publishTime = settingsMap.daily_publish_time || '19:00';
  const outlierMult = settingsMap.outlier_multiplier_threshold || '10';
  const resolution = settingsMap.video_resolution || '1080x1920';

  // Server-side Paginated + Filtered Gallery state
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [styleFilter, setStyleFilter] = useState('');
  const activeFilterCount = (search.trim() ? 1 : 0) + (statusFilter ? 1 : 0) + (styleFilter ? 1 : 0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);
  const [pagedReels, setPagedReels] = useState<ReelItem[]>(reels.slice(0, 6));
  const [totalReels, setTotalReels] = useState(reels.length);

  // Reel Quick-View Detail Modal
  const [modalReel, setModalReel] = useState<ReelItem | null>(null);

  useEffect(() => {
    let active = true;
    const loadPage = async () => {
      try {
        const res = await api.getReels({
          page,
          page_size: pageSize,
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          style: styleFilter || undefined,
        });
        if (!active) return;
        setPagedReels(res.items);
        setTotalReels(res.total);
      } catch {
        if (!active) return;
        setPagedReels(reels.slice(0, pageSize));
        setTotalReels(reels.length);
      }
    };
    loadPage();
    return () => {
      active = false;
    };
  }, [page, pageSize, search, statusFilter, styleFilter, reels]);

  const formatCompact = (n: number) => {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
    return String(n);
  };

  // Theme-aware Live Automation Flow Nodes (Crisp white cards in Light Mode!)
  const flowNodes: Array<{
    id: string;
    x: number;
    y: number;
    label: string;
    bn: string;
    chip: string;
    color: string;
    lightTint: string;
    tab: TabKey;
  }> = [
    { id: '01', x: 30, y: 28, label: 'Trending Ideas', bn: 'ট্রেন্ডিং আইডিয়া', chip: `${researchTime} · ${outlierMult}×`, color: isLight ? '#0284C7' : '#38BDF8', lightTint: '#F0F9FF', tab: 'strategy' },
    { id: '02', x: 215, y: 28, label: 'Smart Script', bn: 'স্মার্ট স্ক্রিপ্ট', chip: 'Auto Check', color: isLight ? '#65A30D' : '#A3E635', lightTint: '#F7FEE7', tab: 'studio' },
    { id: '03', x: 400, y: 28, label: 'Auto Video', bn: 'অটো ভিডিও', chip: 'HD Vertical', color: isLight ? '#7C3AED' : '#A855F7', lightTint: '#FAF5FF', tab: 'studio' },
    { id: '04', x: 585, y: 28, label: '1-Tap Approve', bn: '১-ট্যাপ অ্যাপ্রুভ', chip: 'Phone & Web', color: isLight ? '#0891B2' : '#06B6D4', lightTint: '#ECFEFF', tab: 'approvals' },
    { id: '05', x: 400, y: 122, label: 'Auto Publish', bn: 'অটো পাবলিশ', chip: `${publishTime} Peak`, color: isLight ? '#059669' : '#10B981', lightTint: '#ECFDF5', tab: 'approvals' },
    { id: '06', x: 140, y: 122, label: 'Smart Growth', bn: 'স্মার্ট গ্রোথ', chip: 'Learn & Scale', color: isLight ? '#D97706' : '#F59E0B', lightTint: '#FFFBEB', tab: 'analytics' },
  ];

  const handleModalApprove = async (reel: ReelItem) => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'রিলটি অ্যাপ্রুভ করবেন?' : 'Approve & Schedule Reel?',
      text: `${reel.title} (${reel.scheduled_time})`,
      variant: 'question',
      confirmText: 'Approve ✓',
    });
    if (!ok) return;
    await api.approveReel(reel.id, { action: 'approve', scheduled_time: reel.scheduled_time });
    swal.toast('Reel approved & scheduled ✓', 'success');
    setModalReel(null);
    onRefreshAll();
  };

  const handleModalDelete = async (reel: ReelItem) => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'রিলটি ডিলিট করবেন?' : 'Delete This Reel?',
      text: langUI === 'bn' ? 'ডিলিট করলে ভিডিও ফাইল ও লগ স্থায়ীভাবে মুছে যাবে।' : 'This will permanently delete the rendered MP4 and logs.',
      variant: 'danger',
      confirmText: langUI === 'bn' ? 'হ্যাঁ, ডিলিট করুন' : 'Yes, Delete',
    });
    if (!ok) return;
    await api.deleteReel(reel.id);
    swal.toast('Reel deleted', 'info');
    setModalReel(null);
    onRefreshAll();
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Compact Visual Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <BrandLogo size="lg" animated />
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              {langUI === 'bn' ? 'স্মার্ট রিল ক্রিয়েটর স্টুডিও' : 'Smart Reel Creator Studio'}
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                {langUI === 'bn' ? 'ভিডিও ইঞ্জিন প্রস্তুত' : 'Video Studio Ready'}
              </span>
              <span>·</span>
              <span>HD {resolution === '1080x1920' ? 'Vertical' : resolution}</span>
              <span>·</span>
              <span>{langUI === 'bn' ? 'ফ্রি ভয়েস সক্রিয়' : 'Natural Voice Active'}</span>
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
            color: isLight ? '#65A30D' : '#C8FF00',
            data: SPARK_VIEWS,
            tab: 'analytics' as TabKey,
          },
          {
            label: langUI === 'bn' ? 'রিল তৈরি' : 'Studio Reels',
            val: String(reels.length),
            chip: `${stats?.published_reels ?? 0} Live`,
            icon: Clapperboard,
            color: isLight ? '#0284C7' : '#38BDF8',
            data: SPARK_REELS,
            tab: 'studio' as TabKey,
          },
          {
            label: langUI === 'bn' ? 'অ্যাপ্রুভাল বাকি' : '1-Tap Queue',
            val: String(stats?.ready_approval ?? 0),
            chip: `${publishTime} Peak`,
            icon: CheckCircle2,
            color: isLight ? '#059669' : '#10B981',
            data: SPARK_HOOKS,
            tab: 'approvals' as TabKey,
          },
          {
            label: langUI === 'bn' ? 'কানেক্টেড অ্যাপস' : 'Connected Apps',
            val: `${health?.configured_api_count ?? 0}/9`,
            chip: `${stats?.hooks_count ?? 0} Openers`,
            icon: Sliders,
            color: isLight ? '#7C3AED' : '#A855F7',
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

      {/* Dedicated Social Media Channels Strip */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {PLATFORM_META.map((ch) => {
          const count = reels.filter((r) => (r.platforms || []).includes(ch.id)).length;
          const apis = new Set(health?.configured_apis || []);
          const connected =
            apis.has('postiz_api_key') ||
            (ch.id === 'instagram' && apis.has('meta_access_token')) ||
            (ch.id === 'facebook_reels' && apis.has('facebook_page_access_token')) ||
            (ch.id === 'youtube_shorts' && apis.has('youtube_api_key')) ||
            (ch.id === 'tiktok' && apis.has('tiktok_access_token'));
          return (
            <button
              key={ch.id}
              onClick={() => onNavigate('settings')}
              className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-800/80 bg-[#10141F] p-3.5 text-left transition hover:-translate-y-0.5 hover:border-[#C8FF00]/40 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <SocialBadgeIcon platform={ch.id} />
                <div className="min-w-0">
                  <div className="truncate text-xs font-extrabold text-white">
                    {langUI === 'bn' ? ch.bnName : ch.shortName}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {count} {langUI === 'bn' ? 'ভিডিও' : 'videos'}
                  </div>
                </div>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${
                  connected
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'bg-slate-900 text-slate-400 border border-slate-800 group-hover:text-[#C8FF00]'
                }`}
              >
                {connected ? 'Live' : 'Setup'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Theme-Aware Animated Live Visual Pipeline Canvas */}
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
                <stop offset="0%" stopColor={isLight ? '#0284C7' : '#38BDF8'} />
                <stop offset="50%" stopColor={isLight ? '#65A30D' : '#C8FF00'} />
                <stop offset="100%" stopColor={isLight ? '#059669' : '#10B981'} />
              </linearGradient>
              <filter id="nodeSoftShadow" x="-10%" y="-10%" width="120%" height="130%">
                <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor={isLight ? '#0F172A' : '#000000'} floodOpacity={isLight ? '0.08' : '0.35'} />
              </filter>
              <path
                id="loopTrack"
                d="M 105 58 L 660 58 C 725 58 725 152 660 152 L 105 152 C 45 152 45 58 105 58"
              />
            </defs>

            <use
              href="#loopTrack"
              fill="none"
              stroke="url(#liveFlowGrad)"
              strokeWidth="2.5"
              strokeDasharray="7 6"
              className="animate-dash-flow"
              opacity={isLight ? '0.85' : '0.7'}
            />

            <circle r="5" fill={isLight ? '#65A30D' : '#C8FF00'}>
              <animateMotion dur="6s" repeatCount="indefinite">
                <mpath href="#loopTrack" />
              </animateMotion>
            </circle>
            <circle r="4" fill={isLight ? '#0284C7' : '#38BDF8'}>
              <animateMotion dur="6s" begin="3s" repeatCount="indefinite">
                <mpath href="#loopTrack" />
              </animateMotion>
            </circle>

            {flowNodes.map((n) => (
              <g
                key={n.id}
                transform={`translate(${n.x}, ${n.y})`}
                onClick={() => onNavigate(n.tab)}
                filter="url(#nodeSoftShadow)"
                className="cursor-pointer transition-opacity hover:opacity-90"
              >
                <rect
                  width="150"
                  height="62"
                  rx="14"
                  fill={isLight ? n.lightTint : '#121826'}
                  stroke={n.color}
                  strokeWidth={isLight ? '1.8' : '2'}
                />
                <circle cx="18" cy="20" r="4" fill={n.color} />
                <text
                  x="28"
                  y="24"
                  fill={isLight ? '#64748B' : '#94A3B8'}
                  fontSize="9.5"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  {n.id}
                </text>
                <text
                  x="16"
                  y="44"
                  fill={isLight ? '#0F172A' : '#FFFFFF'}
                  fontSize="12"
                  fontWeight="800"
                >
                  {langUI === 'bn' ? n.bn : n.label}
                </text>
                <text x="138" y="24" textAnchor="end" fill={n.color} fontSize="9" fontWeight="700">
                  {n.chip}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </div>

      {/* BLOCK: Self-Contained Reel Gallery with Inline Filter Drawer */}
      <SectionBlock
        title={langUI === 'bn' ? 'আপনার তৈরি ভিডিও গ্যালারি' : 'Your Video Gallery'}
        count={totalReels}
        icon={<Film className="h-4 w-4" />}
        filterLabel={langUI === 'bn' ? 'ফিল্টার' : 'Filter'}
        filterOpen={filtersOpen}
        onToggleFilter={() => setFiltersOpen((o) => !o)}
        activeFilterCount={activeFilterCount}
        onResetFilters={() => {
          setSearch('');
          setStatusFilter('');
          setStyleFilter('');
          setPage(1);
        }}
        headerRight={
          <button
            onClick={() => onNavigate('studio')}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-1.5 text-xs font-bold text-[#C8FF00] hover:border-[#C8FF00]/50 cursor-pointer"
          >
            {langUI === 'bn' ? 'স্টুডিও' : 'Open Studio'}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        }
        filterContent={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={langUI === 'bn' ? 'ভিডিও খুঁজুন...' : 'Search videos...'}
                className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] py-2 pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:border-[#C8FF00] focus:outline-none"
              />
            </div>

            <Select2
              className="w-44"
              value={statusFilter}
              onChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
              placeholder="All Status"
              searchPlaceholder="Filter status..."
              options={[
                { value: 'ready_for_approval', label: 'Ready to Post', badge: '1-TAP' },
                { value: 'published', label: 'Published', badge: 'LIVE' },
                { value: 'running', label: 'Creating', badge: 'RUN' },
                { value: 'rejected', label: 'Declined', badge: 'OFF' },
              ]}
            />

            <Select2
              className="w-44"
              value={styleFilter}
              onChange={(v) => {
                setStyleFilter(v);
                setPage(1);
              }}
              placeholder="All Styles"
              searchPlaceholder="Filter style..."
              options={[
                { value: 'motion_cards', label: 'Motion Cards', badge: 'UI' },
                { value: 'blocky_3d', label: 'Blocky 3D', badge: '3D' },
                { value: 'stick_figures', label: 'Stick Figures', badge: 'DRAW' },
                { value: 'linocut', label: 'Linocut', badge: 'ART' },
                { value: 'cats', label: 'Mascot Cats', badge: 'CAT' },
              ]}
            />
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {pagedReels.map((reel) => (
              <div
                key={reel.id}
                onClick={() => setModalReel(reel)}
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

                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/15 to-black/35" />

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
                      LOW
                    </span>
                  ) : reel.status === 'ready_for_approval' ? (
                    <span className="rounded-md bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                      READY
                    </span>
                  ) : null}
                </div>

                <div className="absolute inset-0 flex items-center justify-center opacity-0 transition group-hover:opacity-100">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#C8FF00] text-slate-950 shadow-xl">
                    <Eye className="h-5 w-5" />
                  </div>
                </div>

                <div className="absolute inset-x-2.5 bottom-2.5">
                  <p className="line-clamp-2 text-xs font-bold leading-snug text-white drop-shadow">
                    {reel.title}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-slate-300">
                    <span className="uppercase">{reel.language === 'bn' ? 'বাংলা' : 'EN'}</span>
                    {reel.views > 0 ? (
                      <span className="font-mono font-bold text-[#C8FF00]">
                        {formatCompact(reel.views)}
                      </span>
                    ) : (
                      <span className="font-mono text-slate-300">{reel.scheduled_time}</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <PaginationBar
            page={page}
            pageSize={pageSize}
            total={totalReels}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            pageSizeOptions={[6, 12, 18]}
          />
        </div>
      </SectionBlock>

      {/* Reel Quick-View Detail Modal */}
      <DetailModal
        open={!!modalReel}
        onClose={() => setModalReel(null)}
        badge={modalReel ? `REEL #${modalReel.id} · ${modalReel.style.replace('_', ' ')}` : ''}
        title={modalReel?.title || ''}
        subtitle={modalReel ? `Hook: “${modalReel.hook_used}”` : ''}
        footer={
          modalReel && (
            <>
              <button
                onClick={() => handleModalDelete(modalReel)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-bold text-rose-400 hover:bg-rose-500/20 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
              {modalReel.video_path && (
                <a
                  href={modalReel.video_path}
                  download={`reelforge_${modalReel.id}.mp4`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-200 hover:text-white"
                >
                  <Download className="h-3.5 w-3.5 text-[#C8FF00]" /> MP4
                </a>
              )}
              <button
                onClick={() => {
                  const id = modalReel.id;
                  setModalReel(null);
                  onOpenReel(id);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:border-[#C8FF00]/60 cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open in Studio
              </button>
              {modalReel.status === 'ready_for_approval' && (
                <button
                  onClick={() => handleModalApprove(modalReel)}
                  className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Schedule
                </button>
              )}
            </>
          )
        }
      >
        {modalReel && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
            <div className="flex justify-center md:col-span-5">
              <div className="aspect-[9/16] w-full max-w-[235px] overflow-hidden rounded-2xl border-2 border-slate-800 bg-black shadow-xl">
                {modalReel.video_path ? (
                  <video
                    src={modalReel.video_path}
                    poster={modalReel.cover_path || undefined}
                    controls
                    playsInline
                    className="h-full w-full object-cover"
                  />
                ) : modalReel.cover_path ? (
                  <img src={modalReel.cover_path} alt={modalReel.title} className="h-full w-full object-cover" />
                ) : null}
              </div>
            </div>

            <div className="space-y-4 md:col-span-7">
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-2.5">
                  <div className="font-mono text-base font-extrabold text-white">{modalReel.duration_sec}s</div>
                  <div className="text-[10px] text-slate-400">DURATION</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-2.5">
                  <div className="font-mono text-base font-extrabold text-[#C8FF00]">
                    {modalReel.views > 0 ? formatCompact(modalReel.views) : modalReel.scheduled_time}
                  </div>
                  <div className="text-[10px] text-slate-400">{modalReel.views > 0 ? 'VIEWS' : 'PUBLISH'}</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-2.5">
                  <div className="font-mono text-base font-extrabold text-emerald-400">
                    {modalReel.verdict.toUpperCase()}
                  </div>
                  <div className="text-[10px] text-slate-400">VERDICT</div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-slate-400">Caption</span>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(modalReel.caption || '');
                      swal.toast('Caption copied ✓', 'info');
                    }}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-[#C8FF00] cursor-pointer"
                  >
                    <Copy className="h-3 w-3" /> Copy
                  </button>
                </div>
                <p className="mt-1.5 whitespace-pre-wrap text-xs text-slate-200">{modalReel.caption}</p>
              </div>

              {modalReel.fact_checks.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Fact-Check QA</div>
                  {modalReel.fact_checks.map((fc, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0A0D14] px-3 py-2 text-[11px]">
                      <span className="truncate text-slate-300">{fc.rewritten_claim || fc.claim}</span>
                      <span className={fc.status === 'verified' ? 'font-bold text-emerald-400' : 'font-bold text-amber-400'}>
                        {fc.status === 'verified' ? '✓' : '↺'}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {modalReel.script?.scenes && modalReel.script.scenes.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase text-slate-400">
                    Scenes ({modalReel.script.scenes.length})
                  </div>
                  <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                    {modalReel.script.scenes.map((sc, i) => (
                      <div key={i} className="rounded-lg border border-slate-800 bg-[#0A0D14] px-3 py-2 text-[11px]">
                        <span className="font-mono font-bold text-[#C8FF00]">{sc.step_label}</span>
                        <span className="ml-2 font-semibold text-white">{sc.headline}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </DetailModal>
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

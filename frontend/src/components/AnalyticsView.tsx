import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  BarChart3,
  Bookmark,
  Brain,
  CheckCircle2,
  Eye,
  Flame,
  Globe,
  Lightbulb,
  Percent,
  Plus,
  Share2,
  Sliders,
  Trash2,
  TrendingUp,
  Trophy,
  UserPlus,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api';
import type { LessonItem, ReelItem } from '../types';
import { ChartTooltip } from './ui/ChartTooltip';
import { DetailModal } from './ui/DetailModal';
import { InfoTip } from './ui/InfoTip';
import { IntelligenceEvolutionHub } from './ui/IntelligenceEvolutionHub';
import { Select2 } from './ui/Select2';
import { PLATFORM_META, SocialBadgeIcon } from './ui/SocialIcons';
import { useSwal } from './ui/SweetAlert';

interface Props {
  reels: ReelItem[];
  lessons: LessonItem[];
  settingsMap: Record<string, string>;
  theme: 'dark' | 'light';
  langUI: 'en' | 'bn';
  onRefreshAll: () => void;
  onGenerateFromTopic?: (topic: string, hook?: string) => void;
  onOpenReel?: (reelId: number) => void;
}

export const AnalyticsView: React.FC<Props> = ({
  reels,
  lessons,
  settingsMap,
  theme,
  langUI,
  onRefreshAll,
  onGenerateFromTopic,
  onOpenReel,
}) => {
  const swal = useSwal();
  const isLight = theme === 'light';
  const configuredHit = settingsMap.hit_threshold_views || '50000';

  const [openModal, setOpenModal] = useState<null | 'leaderboard' | 'lessons' | 'evaluate' | 'deep_charts'>(null);

  const [selectedId, setSelectedId] = useState<string>(reels[0] ? String(reels[0].id) : '');
  const [views, setViews] = useState('182000');
  const [shares, setShares] = useState('1900');
  const [saves, setSaves] = useState('3300');
  const [follows, setFollows] = useState('367');
  const [threshold, setThreshold] = useState(configuredHit);
  const [saving, setSaving] = useState(false);
  const [resultReel, setResultReel] = useState<ReelItem | null>(null);

  const [newLesson, setNewLesson] = useState('');
  const [lessonCat, setLessonCat] = useState('hook');

  React.useEffect(() => {
    if (settingsMap.hit_threshold_views) setThreshold(settingsMap.hit_threshold_views);
  }, [settingsMap.hit_threshold_views]);

  const totals = reels.reduce(
    (acc, r) => ({
      views: acc.views + (r.views || 0),
      shares: acc.shares + (r.shares || 0),
      saves: acc.saves + (r.saves || 0),
      follows: acc.follows + (r.follows || 0),
    }),
    { views: 0, shares: 0, saves: 0, follows: 0 }
  );

  const chartReels = reels
    .filter((r) => r.views > 0)
    .slice(0, 6)
    .map((r) => ({
      name: `#${r.id} ${r.title.slice(0, 12)}`,
      views: r.views,
      verdict: r.verdict,
    }));

  const deepMetrics = useMemo(() => {
    const scored = reels.filter((r) => (r.views || 0) > 0);
    const hits = reels.filter((r) => r.verdict === 'hit').length;
    const flops = reels.filter((r) => r.verdict === 'flop').length;
    const hitRate = hits + flops > 0 ? Math.round((hits / (hits + flops)) * 100) : 0;
    const saveRate = totals.views > 0 ? ((totals.saves / totals.views) * 100).toFixed(2) : '0.00';
    const shareRate = totals.views > 0 ? ((totals.shares / totals.views) * 100).toFixed(2) : '0.00';
    const followRate = totals.views > 0 ? ((totals.follows / totals.views) * 100).toFixed(2) : '0.00';

    const engagementTrend = scored
      .slice(0, 8)
      .reverse()
      .map((r) => ({
        name: `#${r.id}`,
        saves: r.saves || 0,
        shares: r.shares || 0,
      }));

    const brandColor: Record<string, string> = {
      facebook_reels: '#1877F2',
      instagram: '#E1306C',
      youtube_shorts: '#FF0000',
      tiktok: '#06B6D4',
    };
    const channelStats = PLATFORM_META.map((ch) => {
      const chReels = reels.filter((r) => (r.platforms || []).includes(ch.id));
      const chViews = chReels.reduce((s, r) => s + (r.views || 0), 0);
      return {
        ...ch,
        color: brandColor[ch.id] || '#38BDF8',
        count: chReels.length,
        views: chViews,
      };
    }).sort((a, b) => b.views - a.views);
    const maxChViews = Math.max(1, ...channelStats.map((c) => c.views));

    const styleMap: Record<string, { views: number; count: number }> = {};
    for (const r of scored) {
      const k = r.style || 'motion_cards';
      if (!styleMap[k]) styleMap[k] = { views: 0, count: 0 };
      styleMap[k].views += r.views || 0;
      styleMap[k].count += 1;
    }
    const styleStats = Object.entries(styleMap)
      .map(([style, d]) => ({
        style,
        label: style.replace('_', ' '),
        avgViews: Math.round(d.views / Math.max(1, d.count)),
        count: d.count,
      }))
      .sort((a, b) => b.avgViews - a.avgViews);
    const maxStyleViews = Math.max(1, ...styleStats.map((s) => s.avgViews));

    const enReels = scored.filter((r) => r.language !== 'bn');
    const bnReels = scored.filter((r) => r.language === 'bn');
    const avgEn = enReels.length ? Math.round(enReels.reduce((s, r) => s + r.views, 0) / enReels.length) : 0;
    const avgBn = bnReels.length ? Math.round(bnReels.reduce((s, r) => s + r.views, 0) / bnReels.length) : 0;

    const leaderboard = scored
      .slice()
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, 8);

    return {
      hitRate,
      saveRate,
      shareRate,
      followRate,
      engagementTrend,
      channelStats,
      maxChViews,
      styleStats,
      maxStyleViews,
      avgEn,
      avgBn,
      enCount: enReels.length,
      bnCount: bnReels.length,
      leaderboard,
    };
  }, [reels, totals]);

  const reelOptions = reels.map((r) => ({
    value: String(r.id),
    label: `#${r.id} · ${r.title}`,
    badge: r.verdict.toUpperCase(),
    sublabel: r.views > 0 ? `${r.views.toLocaleString()} views` : r.status,
  }));

  const handleRunAnalytics = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = Number(selectedId) || reels[0]?.id;
    if (!targetId) return;
    setSaving(true);
    try {
      const updated = await api.submitAnalytics(targetId, {
        views: parseInt(views, 10) || 0,
        shares: parseInt(shares, 10) || 0,
        saves: parseInt(saves, 10) || 0,
        follows: parseInt(follows, 10) || 0,
        hit_threshold_views: parseInt(threshold, 10) || 50000,
      });
      setResultReel(updated);
      swal.toast(
        updated.verdict === 'hit'
          ? 'HIT detected! New A/B hooks added to Hook Bank'
          : 'Analyzed — Growth rule saved for next video',
        updated.verdict === 'hit' ? 'success' : 'info'
      );
      onRefreshAll();
    } finally {
      setSaving(false);
    }
  };

  const handleAddLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLesson.trim()) return;
    await api.createLesson({ lesson_text: newLesson, category: lessonCat, impact: 'high' });
    setNewLesson('');
    swal.toast(langUI === 'bn' ? 'নতুন গ্রোথ রুল সেভ হয়েছে' : 'Growth rule saved', 'success');
    onRefreshAll();
  };

  const handleDeleteLesson = async (l: LessonItem) => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'রুলটি ডিলিট করবেন?' : 'Delete This Rule?',
      text: l.lesson_text,
      variant: 'danger',
      confirmText: langUI === 'bn' ? 'ডিলিট করুন' : 'Delete',
    });
    if (!ok) return;
    await api.deleteLesson(l.id);
    swal.toast(langUI === 'bn' ? 'রুল মুছে ফেলা হয়েছে' : 'Rule removed', 'info');
    onRefreshAll();
  };

  const topReel = deepMetrics.leaderboard[0];

  return (
    <div className="space-y-5 animate-fade-up">
      {/* 1. ANIMATED VISUAL 5-STAGE SMART GROWTH HUB */}
      <IntelligenceEvolutionHub
        theme={theme}
        langUI={langUI}
        onCompleted={onRefreshAll}
        onCreateFromScript={onGenerateFromTopic}
        onOpenReel={onOpenReel}
      />

      {/* 2. 4 BIG GLANCEABLE KPI CARDS */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          {
            label: langUI === 'bn' ? 'মোট ভিউ' : 'Total Views',
            val: totals.views.toLocaleString(),
            sub: `${deepMetrics.hitRate}% HIT Rate`,
            tip:
              langUI === 'bn'
                ? 'মূল্যায়ন করা ভিডিওগুলোর মধ্যে কত শতাংশ আপনার টার্গেট ভিউ পার করে HIT হয়েছে।'
                : 'Percentage of evaluated videos that crossed your HIT view target.',
            icon: Eye,
            color: 'text-[#C8FF00]',
          },
          {
            label: langUI === 'bn' ? 'মোট সেভ' : 'Total Saves',
            val: totals.saves.toLocaleString(),
            sub: `${deepMetrics.saveRate}% Save Rate`,
            tip:
              langUI === 'bn'
                ? 'মোট ভিউয়ের কত শতাংশ দর্শক ভিডিওটি পরে দেখার জন্য সেভ (Bookmark) করেছে।'
                : 'Percentage of total viewers who saved/bookmarked your videos.',
            icon: Bookmark,
            color: 'text-emerald-400',
          },
          {
            label: langUI === 'bn' ? 'মোট শেয়ার' : 'Total Shares',
            val: totals.shares.toLocaleString(),
            sub: `${deepMetrics.shareRate}% Share Rate`,
            tip:
              langUI === 'bn'
                ? 'মোট ভিউয়ের কত শতাংশ দর্শক ভিডিওটি অন্যদের সাথে শেয়ার করেছে।'
                : 'Percentage of total viewers who shared your videos with others.',
            icon: Share2,
            color: 'text-sky-400',
          },
          {
            label: langUI === 'bn' ? 'নতুন ফলোয়ার' : 'New Follows',
            val: `+${totals.follows.toLocaleString()}`,
            sub: `${deepMetrics.followRate}% Conv.`,
            tip:
              langUI === 'bn'
                ? 'ফলোয়ার কনভার্সন রেট: কত শতাংশ দর্শক ভিডিও দেখে আপনার পেজ/চ্যানেল ফলো করেছে।'
                : 'Follower Conversion Rate: percentage of viewers who followed your page after watching.',
            icon: UserPlus,
            color: 'text-purple-400',
          },
        ].map((m) => {
          const Icon = m.icon;
          return (
            <div key={m.label} className="flex items-center justify-between rounded-2xl border border-slate-800 bg-[#10141F] p-4">
              <div>
                <div className="text-[11px] font-bold uppercase text-slate-400">{m.label}</div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-white">{m.val}</div>
                <InfoTip side="bottom" text={m.tip}>
                  <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-[#0A0D14] px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-400 cursor-help">
                    <Percent className="h-2.5 w-2.5" /> {m.sub}
                  </div>
                </InfoTip>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-2.5">
                <Icon className={`h-5 w-5 ${m.color}`} />
              </div>
            </div>
          );
        })}
      </div>

      {/* 3. CLEAN 2-CHART VISUAL ROW (REACH + CHANNELS) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Visual Reach Bar Chart */}
        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-white">
                <TrendingUp className="h-4 w-4 text-[#C8FF00]" />
                {langUI === 'bn' ? 'ভিডিও রিচ পারফরম্যান্স' : 'Video Reach Performance'}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-[10px] font-semibold text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#A3E635]" />
                  {langUI === 'bn' ? 'হিট (HIT)' : 'HIT'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-sky-400" />
                  {langUI === 'bn' ? 'নতুন / ট্র্যাকিং' : 'New / Tracking'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  {langUI === 'bn' ? 'কম রিচ' : 'Low Reach'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpenModal('deep_charts')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0A0D14] px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
            >
              <BarChart3 className="h-3 w-3" />
              {langUI === 'bn' ? 'বিস্তারিত চার্ট' : 'More Charts'}
            </button>
          </div>
          {chartReels.length === 0 ? (
            <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-slate-800 bg-[#0A0D14] px-4 text-center text-xs text-slate-400">
              {langUI === 'bn'
                ? 'ভিডিও পাবলিশ হয়ে ভিউ আসা শুরু হলে এখানে প্রতিটি ভিডিওর রিচ তুলনা দেখাবে।'
                : 'Once published videos collect views, their reach comparison appears here.'}
            </div>
          ) : (
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartReels}>
                  <XAxis dataKey="name" tick={{ fill: isLight ? '#475569' : '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: isLight ? 'rgba(132, 204, 22, 0.14)' : 'rgba(200, 255, 0, 0.08)', radius: 8 }}
                    content={<ChartTooltip isLight={isLight} valueLabel="Views" />}
                  />
                  <Bar dataKey="views" radius={[8, 8, 0, 0]}>
                    {chartReels.map((entry, idx) => (
                      <Cell
                        key={idx}
                        fill={
                          entry.verdict === 'hit'
                            ? isLight
                              ? '#84CC16'
                              : '#C8FF00'
                            : entry.verdict === 'flop'
                            ? '#F43F5E'
                            : isLight
                            ? '#0EA5E9'
                            : '#38BDF8'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Right: Channel Reach Bars */}
        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 lg:col-span-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-white">
              <Globe className="h-4 w-4 text-sky-400" />
              {langUI === 'bn' ? 'চ্যানেল অনুযায়ী রিচ' : 'Reach by Channel'}
            </h2>
            <span className="font-mono text-[10px] font-bold text-slate-400">4 CHANNELS</span>
          </div>
          <div className="space-y-3">
            {deepMetrics.channelStats.map((ch) => {
              const pct = Math.max(8, Math.round((ch.views / deepMetrics.maxChViews) * 100));
              return (
                <div key={ch.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <SocialBadgeIcon platform={ch.id} size="sm" />
                      <span className="truncate font-bold text-white">{langUI === 'bn' ? ch.bnName : ch.shortName}</span>
                    </div>
                    <span className="font-mono text-xs font-extrabold text-[#C8FF00]">
                      {ch.views >= 1000 ? `${(ch.views / 1000).toFixed(1)}K` : ch.views}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${pct}%`, backgroundColor: ch.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4. 3 CLEAN VISUAL SHORTCUT CARDS (DETAILS OPEN IN MODALS — ZERO CLUTTER!) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Modal Shortcut 1: Top Videos Leaderboard */}
        <button
          type="button"
          onClick={() => setOpenModal('leaderboard')}
          className="group flex flex-col justify-between gap-3 rounded-2xl border border-slate-800 bg-[#10141F] p-4 text-left transition hover:border-amber-400/60 cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-extrabold text-white">
              <Trophy className="h-4 w-4 text-amber-400" />
              {langUI === 'bn' ? 'সেরা ভিডিও লিডারবোর্ড' : 'Top Videos Leaderboard'}
            </span>
            <ArrowUpRight className="h-4 w-4 text-slate-500 group-hover:text-amber-400" />
          </div>
          {topReel ? (
            <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-[#0A0D14] p-2.5">
              {topReel.cover_path && (
                <img src={topReel.cover_path} alt="" className="h-11 w-7 rounded object-cover bg-black shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-bold text-white">{topReel.title}</div>
                <div className="mt-0.5 font-mono text-[10px] font-bold text-[#C8FF00]">
                  #1 · {topReel.views.toLocaleString()} views
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-400">{langUI === 'bn' ? 'র‍্যাংকিং দেখতে ক্লিক করুন' : 'Click to view rankings'}</div>
          )}
          <span className="text-[10.5px] font-bold text-[#C8FF00] group-hover:underline">
            {langUI === 'bn' ? `সব (${deepMetrics.leaderboard.length}) →` : `View all (${deepMetrics.leaderboard.length}) →`}
          </span>
        </button>

        {/* Modal Shortcut 2: Self-Learning Growth Rules */}
        <button
          type="button"
          onClick={() => setOpenModal('lessons')}
          className="group flex flex-col justify-between gap-3 rounded-2xl border border-slate-800 bg-[#10141F] p-4 text-left transition hover:border-[#C8FF00]/60 cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-extrabold text-white">
              <Brain className="h-4 w-4 text-[#C8FF00]" />
              {langUI === 'bn' ? `গ্রোথ রুলস (${lessons.length})` : `Growth Rules (${lessons.length})`}
            </span>
            <ArrowUpRight className="h-4 w-4 text-slate-500 group-hover:text-[#C8FF00]" />
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-2.5 text-xs text-slate-300 line-clamp-1">
            {lessons[0]?.lesson_text || (langUI === 'bn' ? 'অটো-লার্নিং রুল চালু' : 'Auto-learning active')}
          </div>
          <span className="text-[10.5px] font-bold text-[#C8FF00] group-hover:underline">
            {langUI === 'bn' ? 'ম্যানেজ করুন →' : 'Manage rules →'}
          </span>
        </button>

        {/* Modal Shortcut 3: Manual +3d Video Evaluator */}
        <button
          type="button"
          onClick={() => setOpenModal('evaluate')}
          className="group flex flex-col justify-between gap-3 rounded-2xl border border-slate-800 bg-[#10141F] p-4 text-left transition hover:border-emerald-400/60 cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-extrabold text-white">
              <Sliders className="h-4 w-4 text-emerald-400" />
              {langUI === 'bn' ? 'রিল স্কোর (+3d)' : 'Evaluate Video (+3d)'}
            </span>
            <ArrowUpRight className="h-4 w-4 text-slate-500 group-hover:text-emerald-400" />
          </div>
          <InfoTip
            side="top"
            block
            title={langUI === 'bn' ? '+৩ দিন অটো লার্নিং রুল' : '+3 Day Auto-Learning Formula'}
            text={
              langUI === 'bn'
                ? 'ভিডিও হিট (HIT) হলে AI ওই স্টাইলে ৩টি নতুন ভাইরাল হুক বানায়; আর কম ভিউ (LOW) হলে পরের ভিডিওর জন্য ১টি সংশোধনী রুল সেভ করে।'
                : 'When a video is a HIT, AI crafts 3 new sibling hooks in that winning style; when LOW, AI saves 1 improvement rule for future videos.'
            }
          >
            <div className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2.5 text-[11px]">
              <span className="inline-flex items-center gap-1 font-extrabold text-emerald-400">
                <Flame className="h-3.5 w-3.5" /> HIT → 3 Hooks
              </span>
              <span className="text-slate-600">|</span>
              <span className="font-bold text-rose-400">LOW → 1 Rule</span>
            </div>
          </InfoTip>
          <span className="text-[10.5px] font-bold text-[#C8FF00] group-hover:underline">
            {langUI === 'bn' ? 'স্কোর টেস্ট →' : 'Run test →'}
          </span>
        </button>
      </div>

      {/* ================= MODAL A: FULL LEADERBOARD ================= */}
      <DetailModal
        open={openModal === 'leaderboard'}
        onClose={() => setOpenModal(null)}
        maxWidthClass="max-w-4xl"
        badge="TOP PERFORMERS"
        title={langUI === 'bn' ? 'সেরা পারফর্মিং ভিডিও লিডারবোর্ড' : 'Top Performing Videos Leaderboard'}
        subtitle={langUI === 'bn' ? 'ভিউ, সেভ, শেয়ার ও ভাইরাল রেট অনুযায়ী র‍্যাংকিং' : 'Ranked by views, saves, shares & virality'}
      >
        <div className="overflow-x-auto rounded-2xl border border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-[#0A0D14] text-[10px] uppercase text-slate-400">
              <tr>
                <th className="px-4 py-2.5">#</th>
                <th className="px-4 py-2.5">Video</th>
                <th className="px-4 py-2.5 text-right">Views</th>
                <th className="px-4 py-2.5 text-right">Saves</th>
                <th className="px-4 py-2.5 text-right">Shares</th>
                <th className="px-4 py-2.5 text-right">Virality</th>
                <th className="px-4 py-2.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 bg-[#10141F]">
              {deepMetrics.leaderboard.map((r, idx) => {
                const virality = r.views > 0 ? (((r.saves + r.shares) / r.views) * 100).toFixed(2) : '0.00';
                return (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono font-extrabold text-[#C8FF00]">#{idx + 1}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        {r.cover_path && <img src={r.cover_path} alt="" className="h-9 w-6 rounded object-cover bg-black shrink-0" />}
                        <span className="font-bold text-white">{r.title}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-extrabold text-white">{r.views.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-400">{r.saves.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right font-mono text-sky-400">{r.shares.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-[#C8FF00]">{virality}%</td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                          r.verdict === 'hit'
                            ? 'bg-[#C8FF00]/15 text-[#C8FF00] border border-[#C8FF00]/40'
                            : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                        }`}
                      >
                        {r.verdict === 'hit' ? (
                          <>
                            <Flame className="h-3 w-3" /> HIT
                          </>
                        ) : (
                          'LOW'
                        )}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </DetailModal>

      {/* ================= MODAL B: SELF-LEARNING RULES (CLEAR NON-TECH LABELS!) ================= */}
      <DetailModal
        open={openModal === 'lessons'}
        onClose={() => setOpenModal(null)}
        maxWidthClass="max-w-2xl"
        badge="AI LEARNING MEMORY"
        title={langUI === 'bn' ? 'সেলফ-লার্নিং গ্রোথ নিয়ম' : 'Self-Learning Growth Rules'}
        subtitle={
          langUI === 'bn'
            ? 'সিস্টেম এই নিয়মগুলো মনে রাখে এবং পরের প্রতিটি ভিডিও বানানোর সময় কাজে লাগায়। আপনি নিজেও নতুন নিয়ম যোগ করতে পারেন।'
            : 'Automatically applied when writing future videos. Add your own custom rule anytime.'
        }
      >
        <div className="space-y-4">
          <form onSubmit={handleAddLesson} className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-7">
                <label className="mb-1 block text-[11px] font-bold text-slate-300">
                  {langUI === 'bn' ? 'নতুন নিয়ম / শিক্ষা লিখুন' : 'Write a New Growth Rule'}
                </label>
                <input
                  value={newLesson}
                  onChange={(e) => setNewLesson(e.target.value)}
                  placeholder={langUI === 'bn' ? 'যেমন: প্রথম ২ সেকেন্ডে প্রশ্ন দিয়ে শুরু করুন...' : 'e.g. Open first 2 seconds with a bold question...'}
                  className="w-full rounded-xl border border-slate-800 bg-[#10141F] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-5">
                <label className="mb-1 block text-[11px] font-bold text-slate-300">
                  {langUI === 'bn' ? 'কোন অংশের নিয়ম? (ক্যাটাগরি)' : 'Which Part? (Category)'}
                </label>
                <select
                  value={lessonCat}
                  onChange={(e) => setLessonCat(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#10141F] px-3 py-2 text-xs text-white"
                >
                  <option value="hook">{langUI === 'bn' ? 'ওপেনিং হুক (Hook)' : 'Opening Hook'}</option>
                  <option value="pacing">{langUI === 'bn' ? 'ভিডিওর গতি (Speed / Pacing)' : 'Video Speed (Pacing)'}</option>
                  <option value="visual">{langUI === 'bn' ? 'ডিজাইন ও ভিজুয়াল (Visual)' : 'Visual & Design'}</option>
                  <option value="topic">{langUI === 'bn' ? 'টপিক বাছাই (Topic)' : 'Topic Choice'}</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {langUI === 'bn' ? 'নিয়ম যোগ করুন' : 'Add Growth Rule'}
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {lessons.map((l) => (
              <div key={l.id} className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-[#0A0D14] p-3">
                <div className="flex items-start gap-2.5">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#C8FF00]" />
                  <div>
                    <span className="mr-2 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase text-slate-300">
                      {l.category}
                    </span>
                    <span className="text-xs text-slate-200">{l.lesson_text}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteLesson(l)}
                  className="rounded-lg p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </DetailModal>

      {/* ================= MODAL C: MANUAL +3D EVALUATOR ================= */}
      <DetailModal
        open={openModal === 'evaluate'}
        onClose={() => setOpenModal(null)}
        maxWidthClass="max-w-lg"
        badge="VIDEO EVALUATOR"
        title={langUI === 'bn' ? 'রিল পারফরম্যান্স মূল্যায়ন (+৩ দিন)' : 'Evaluate Video Performance (+3d)'}
        subtitle={langUI === 'bn' ? 'ভিউ, সেভ ও শেয়ার বসিয়ে অটো A/B হুক বা নতুন শিক্ষা তৈরি করুন' : 'Enter views & engagement to auto-generate A/B hooks or lessons'}
      >
        <form onSubmit={handleRunAnalytics} className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-300">{langUI === 'bn' ? 'দ্রুত টেস্ট প্রিসেট:' : 'Quick Preset:'}</span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setViews('182000');
                  setShares('1900');
                  setSaves('3300');
                  setFollows('367');
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-400 cursor-pointer"
              >
                <Flame className="h-3 w-3" /> HIT
              </button>
              <button
                type="button"
                onClick={() => {
                  setViews('4200');
                  setShares('18');
                  setSaves('45');
                  setFollows('9');
                }}
                className="rounded-lg bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-400 cursor-pointer"
              >
                LOW
              </button>
            </div>
          </div>

          <Select2 value={selectedId} onChange={setSelectedId} placeholder="Select a video..." options={reelOptions} />

          <div className="grid grid-cols-2 gap-3">
            {[
              { label: 'Views', val: views, set: setViews },
              { label: 'Saves', val: saves, set: setSaves },
              { label: 'Shares', val: shares, set: setShares },
              { label: 'Follows', val: follows, set: setFollows },
            ].map((f) => (
              <div key={f.label}>
                <label className="mb-1 block text-[11px] font-bold text-slate-400">{f.label}</label>
                <input
                  type="number"
                  value={f.val}
                  onChange={(e) => f.set(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 font-mono text-xs text-white"
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="glow-lime w-full rounded-xl bg-[#C8FF00] py-2.5 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
          >
            {saving ? 'Analyzing...' : langUI === 'bn' ? 'ফলাফল বিশ্লেষণ করুন' : 'Analyze & Update Learning Loop'}
          </button>

          {resultReel && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                #{resultReel.id} → <strong>{resultReel.verdict.toUpperCase()}</strong> ({resultReel.views.toLocaleString()} views)
              </span>
            </div>
          )}
        </form>
      </DetailModal>

      {/* ================= MODAL D: DEEP CHARTS (MOMENTUM, STYLE & LANGUAGE) ================= */}
      <DetailModal
        open={openModal === 'deep_charts'}
        onClose={() => setOpenModal(null)}
        maxWidthClass="max-w-3xl"
        badge="DEEP ANALYTICS"
        title={langUI === 'bn' ? 'সেভ/শেয়ার ট্রেন্ড, স্টাইল ও ভাষা বিশ্লেষণ' : 'Engagement Trend, Style & Language Split'}
      >
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-2">
            <div className="text-xs font-extrabold text-white">Saves & Shares Momentum</div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={deepMetrics.engagementTrend} margin={{ top: 6, right: 6, left: -20, bottom: 0 }}>
                  <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip isLight={isLight} />} />
                  <Area type="monotone" dataKey="saves" stroke="#10B981" strokeWidth={2} fill="#10B981" fillOpacity={0.18} />
                  <Area type="monotone" dataKey="shares" stroke="#38BDF8" strokeWidth={2} fill="#38BDF8" fillOpacity={0.14} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
              <Award className="h-4 w-4 text-amber-400" />
              <span>Style & Language Impact</span>
            </div>
            <div className="space-y-2">
              {deepMetrics.styleStats.slice(0, 4).map((st) => (
                <div key={st.style} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="capitalize font-bold text-slate-200">{st.label}</span>
                    <span className="font-mono text-[#C8FF00]">{(st.avgViews / 1000).toFixed(1)}K avg</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-[#C8FF00]"
                      style={{ width: `${Math.max(12, Math.round((st.avgViews / deepMetrics.maxStyleViews) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-slate-800 pt-2.5 text-xs">
              <div className="rounded-lg bg-[#10141F] p-2">
                <div className="text-[10px] text-slate-400">English ({deepMetrics.enCount})</div>
                <div className="font-mono font-extrabold text-white">{deepMetrics.avgEn.toLocaleString()} avg</div>
              </div>
              <div className="rounded-lg bg-[#10141F] p-2">
                <div className="text-[10px] text-slate-400">বাংলা ({deepMetrics.bnCount})</div>
                <div className="font-mono font-extrabold text-[#C8FF00]">{deepMetrics.avgBn.toLocaleString()} avg</div>
              </div>
            </div>
          </div>
        </div>
      </DetailModal>
    </div>
  );
};

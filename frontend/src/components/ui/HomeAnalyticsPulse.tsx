import React, { useMemo } from 'react';
import {
  ArrowUpRight,
  Award,
  BarChart3,
  Bookmark,
  Flame,
  Lightbulb,
  Share2,
  TrendingUp,
  UserPlus,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { LessonItem, ReelItem, TabKey } from '../../types';
import { ChartTooltip } from './ChartTooltip';
import { InfoTip } from './InfoTip';

interface Props {
  reels: ReelItem[];
  lessons: LessonItem[];
  theme: 'dark' | 'light';
  langUI: 'en' | 'bn';
  onNavigate: (tab: TabKey) => void;
  onInspectReel: (reel: ReelItem) => void;
}

const STYLE_LABELS: Record<string, string> = {
  motion_cards: 'Motion Cards',
  blocky_3d: 'Blocky 3D',
  stick_figures: 'Stick Figures',
  linocut: 'Linocut',
  cats: 'Mascot Cats',
  direct_upload: 'Direct Upload',
};

const formatCompact = (n: number) => {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
};

export const HomeAnalyticsPulse: React.FC<Props> = ({
  reels,
  lessons,
  theme,
  langUI,
  onNavigate,
  onInspectReel,
}) => {
  const isLight = theme === 'light';

  const analytics = useMemo(() => {
    const scoredReels = reels.filter((r) => (r.views || 0) > 0);
    const totalViews = scoredReels.reduce((s, r) => s + (r.views || 0), 0);
    const totalSaves = scoredReels.reduce((s, r) => s + (r.saves || 0), 0);
    const totalFollows = scoredReels.reduce((s, r) => s + (r.follows || 0), 0);
    const totalShares = scoredReels.reduce((s, r) => s + (r.shares || 0), 0);
    const avgViews = scoredReels.length ? Math.round(totalViews / scoredReels.length) : 0;
    const engagementRate =
      totalViews > 0 ? (((totalSaves + totalShares + totalFollows) / totalViews) * 100).toFixed(1) : '0.0';

    const hitReels = reels.filter((r) => r.verdict === 'hit');
    const flopReels = reels.filter((r) => r.verdict === 'flop');
    const neutralReels = reels.filter((r) => r.verdict !== 'hit' && r.verdict !== 'flop');

    const decidedCount = hitReels.length + flopReels.length;
    const hitRate = decidedCount > 0 ? Math.round((hitReels.length / decidedCount) * 100) : 0;

    // Bar chart data (latest 8 reels with views, or latest 6 overall)
    const chartSource = (scoredReels.length >= 3 ? scoredReels : reels).slice(0, 8).reverse();
    const barData = chartSource.map((r) => ({
      id: r.id,
      name: `#${r.id}`,
      fullTitle: r.title,
      views: r.views || 0,
      verdict: r.verdict,
      reel: r,
    }));

    // Style performance breakdown
    const styleAcc: Record<string, { views: number; count: number }> = {};
    for (const r of scoredReels) {
      const key = r.style || 'motion_cards';
      if (!styleAcc[key]) styleAcc[key] = { views: 0, count: 0 };
      styleAcc[key].views += r.views || 0;
      styleAcc[key].count += 1;
    }
    const styleRanking = Object.entries(styleAcc)
      .map(([style, d]) => ({
        style,
        label: STYLE_LABELS[style] || style,
        avgViews: Math.round(d.views / Math.max(d.count, 1)),
        count: d.count,
      }))
      .sort((a, b) => b.avgViews - a.avgViews)
      .slice(0, 4);

    const maxStyleViews = styleRanking[0]?.avgViews || 1;
    const bestReel = scoredReels.slice().sort((a, b) => (b.views || 0) - (a.views || 0))[0] || null;
    const topStyle = styleRanking[0] || null;

    const donutData = [
      {
        name: langUI === 'bn' ? 'হিট ভিডিও' : 'HIT',
        value: Math.max(hitReels.length, 0),
        color: isLight ? '#84CC16' : '#C8FF00',
      },
      {
        name: langUI === 'bn' ? 'চলমান / অন্যান্য' : 'Active',
        value: Math.max(neutralReels.length, 0),
        color: isLight ? '#0284C7' : '#38BDF8',
      },
      {
        name: langUI === 'bn' ? 'কম ভিউ' : 'Low',
        value: Math.max(flopReels.length, 0),
        color: isLight ? '#E11D48' : '#FB7185',
      },
    ].filter((d) => d.value > 0);

    return {
      totalViews,
      totalSaves,
      totalFollows,
      totalShares,
      avgViews,
      engagementRate,
      hitRate,
      hitCount: hitReels.length,
      barData,
      styleRanking,
      maxStyleViews,
      bestReel,
      topStyle,
      donutData,
    };
  }, [reels, isLight, langUI]);

  const latestLesson = lessons[0];

  return (
    <div className="space-y-4">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <BarChart3 className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-extrabold text-white">
                {langUI === 'bn' ? 'লাইভ পারফরম্যান্স অ্যানালিটিক্স' : 'Live Performance Analytics'}
              </h2>
              <InfoTip
                side="bottom"
                title={langUI === 'bn' ? 'অটো পারফরম্যান্স ট্র্যাকিং' : 'Auto Performance Tracking'}
                text={
                  langUI === 'bn'
                    ? 'আপনার পাবলিশ হওয়া ভিডিওর ভিউ, সেভ ও শেয়ার অটোমেটিক বিশ্লেষণ করে সেরা স্টাইল ও হুক শিখে নেয়।'
                    : 'Continuously tracks views, saves & shares of your live videos to learn which hooks and styles perform best.'
                }
              >
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400 cursor-help">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  {langUI === 'bn' ? 'অটো-বিশ্লেষণ চালু' : 'Auto-Analyzing'}
                </span>
              </InfoTip>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('analytics')}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-[#10141F] px-3 py-1.5 text-xs font-bold text-[#C8FF00] transition hover:border-[#C8FF00]/50 cursor-pointer"
        >
          {langUI === 'bn' ? 'সম্পূর্ণ গ্রোথ রিপোর্ট' : 'Full Growth Report'}
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 3-Card Analytical Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* CARD 1: REEL REACH MOMENTUM BAR CHART */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-800/80 bg-[#10141F] p-5 flex flex-col justify-between space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                {langUI === 'bn' ? 'ভিডিও অনুযায়ী ভিউ ট্রেন্ড' : 'Views Per Video'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {langUI === 'bn' ? 'প্রতি ভিডিও গড় ভিউ:' : 'Avg Reach / Video:'}{' '}
                <strong className="font-mono text-[#C8FF00]">{formatCompact(analytics.avgViews)}</strong>
              </p>
            </div>
            <div className="flex items-center gap-2 text-[10px] font-bold">
              <InfoTip
                side="top"
                text={langUI === 'bn' ? 'টার্গেট ভিউ ছাড়িয়ে যাওয়া ভাইরাল ভিডিও' : 'Viral videos that crossed your HIT view target'}
              >
                <span className="inline-flex items-center gap-1 text-emerald-400 cursor-help">
                  <span className="h-2 w-2 rounded-full bg-[#C8FF00]" /> HIT
                </span>
              </InfoTip>
              <InfoTip
                side="top"
                text={langUI === 'bn' ? 'নতুন ভিডিও যেগুলোর রিচ এখনো সংগ্রহ হচ্ছে' : 'Recent videos currently collecting views'}
              >
                <span className="inline-flex items-center gap-1 text-sky-400 cursor-help">
                  <span className="h-2 w-2 rounded-full bg-sky-400" /> Active
                </span>
              </InfoTip>
              <InfoTip
                side="top"
                text={langUI === 'bn' ? 'কম রিচ পাওয়া ভিডিও — AI এগুলো থেকে উন্নতির রুল শেখে' : 'Lower-reach videos — AI learns improvement rules from these'}
              >
                <span className="inline-flex items-center gap-1 text-rose-400 cursor-help">
                  <span className="h-2 w-2 rounded-full bg-rose-400" /> Low
                </span>
              </InfoTip>
            </div>
          </div>

          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.barData} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
                <XAxis
                  dataKey="name"
                  tick={{ fill: isLight ? '#475569' : '#94a3b8', fontSize: 10, fontWeight: 700 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatCompact(Number(v))}
                  tick={{ fill: isLight ? '#64748b' : '#64748b', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: isLight ? 'rgba(132, 204, 22, 0.12)' : 'rgba(200, 255, 0, 0.08)', radius: 8 }}
                  content={
                    <ChartTooltip
                      isLight={isLight}
                      valueLabel={langUI === 'bn' ? 'মোট ভিউ' : 'Views'}
                    />
                  }
                />
                <Bar
                  dataKey="views"
                  radius={[8, 8, 2, 2]}
                  onClick={(entry) => {
                    const r = entry?.payload?.reel as ReelItem | undefined;
                    if (r) onInspectReel(r);
                  }}
                  className="cursor-pointer"
                >
                  {analytics.barData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={
                        entry.verdict === 'hit'
                          ? isLight
                            ? '#84CC16'
                            : '#C8FF00'
                          : entry.verdict === 'flop'
                          ? isLight
                            ? '#E11D48'
                            : '#FB7185'
                          : isLight
                          ? '#0284C7'
                          : '#38BDF8'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Engagement Mini Strip */}
          <div className="grid grid-cols-3 gap-2 border-t border-slate-800/80 pt-3">
            <div className="flex items-center gap-1.5 text-[11px]">
              <Share2 className="h-3.5 w-3.5 text-sky-400" />
              <span className="font-mono font-bold text-white">{formatCompact(analytics.totalShares)}</span>
              <span className="text-[10px] text-slate-400">{langUI === 'bn' ? 'শেয়ার' : 'Shares'}</span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px]">
              <Bookmark className="h-3.5 w-3.5 text-amber-400" />
              <span className="font-mono font-bold text-white">{formatCompact(analytics.totalSaves)}</span>
              <span className="text-[10px] text-slate-400">{langUI === 'bn' ? 'সেভ' : 'Saves'}</span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px]">
              <UserPlus className="h-3.5 w-3.5 text-emerald-400" />
              <span className="font-mono font-bold text-white">+{formatCompact(analytics.totalFollows)}</span>
              <span className="text-[10px] text-slate-400">{langUI === 'bn' ? 'ফলোয়ার' : 'Follows'}</span>
            </div>
          </div>
        </div>

        {/* CARD 2: HIT RATE DONUT + WINNING VISUAL STYLES */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-800/80 bg-[#10141F] p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
              {langUI === 'bn' ? 'হিট রেট ও সেরা স্টাইল' : 'Hit Rate & Top Styles'}
            </h3>
            <span className="rounded-full bg-[#C8FF00]/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#C8FF00]">
              {analytics.hitRate}% HIT
            </span>
          </div>

          <div className="grid grid-cols-12 items-center gap-3">
            {/* Donut Chart */}
            <div className="relative col-span-5 h-32">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.donutData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={36}
                    outerRadius={54}
                    paddingAngle={4}
                    stroke="none"
                  >
                    {analytics.donutData.map((d, i) => (
                      <Cell key={i} fill={d.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip isLight={isLight} valueLabel="Reels" />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono text-lg font-black text-white">{analytics.hitRate}%</span>
                <span className="text-[9px] font-bold uppercase text-slate-400">HIT RATE</span>
              </div>
            </div>

            {/* Style Performance Progress Bars */}
            <div className="col-span-7 space-y-2.5">
              {analytics.styleRanking.length > 0 ? (
                analytics.styleRanking.map((st, i) => {
                  const pct = Math.max(12, Math.round((st.avgViews / analytics.maxStyleViews) * 100));
                  return (
                    <div key={st.style} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="truncate font-bold text-slate-200">{st.label}</span>
                        <span className="font-mono text-[10px] font-bold text-[#C8FF00]">
                          {formatCompact(st.avgViews)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${pct}%`,
                            backgroundColor:
                              i === 0
                                ? isLight
                                  ? '#84CC16'
                                  : '#C8FF00'
                                : i === 1
                                ? isLight
                                  ? '#0284C7'
                                  : '#38BDF8'
                                : isLight
                                ? '#7C3AED'
                                : '#A855F7',
                          }}
                        />
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="text-xs text-slate-400">
                  {langUI === 'bn' ? 'ভিউ ডাটা এলে স্টাইল র‍্যাংকিং দেখাবে' : 'Style ranking appears as views roll in'}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-400">
              <Award className="h-3.5 w-3.5 text-[#C8FF00]" />
              {langUI === 'bn' ? 'সেরা স্টাইল' : 'Winning Style'}
            </span>
            <span className="font-extrabold text-white">
              {analytics.topStyle ? analytics.topStyle.label : 'Motion Cards'}
            </span>
          </div>
        </div>

        {/* CARD 3: LIVE AI INSIGHTS & STUDIO LEARNINGS */}
        <div className="lg:col-span-3 rounded-2xl border border-slate-800/80 bg-[#10141F] p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-300">
              <Lightbulb className="h-3.5 w-3.5 text-amber-400" />
              {langUI === 'bn' ? 'স্টুডিও ইনসাইট' : 'Smart Insights'}
            </h3>
            <span className="font-mono text-[10px] font-bold text-amber-400">{lessons.length} Rules</span>
          </div>

          <div className="space-y-2.5">
            {/* Best Performing Video */}
            {analytics.bestReel && (
              <button
                type="button"
                onClick={() => onInspectReel(analytics.bestReel!)}
                className="w-full text-left rounded-xl border border-slate-800 bg-[#0A0D14] p-3 transition hover:border-[#C8FF00]/50 cursor-pointer"
              >
                <div className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-400">
                  <span className="inline-flex items-center gap-1 text-amber-400">
                    <Flame className="h-3 w-3" /> {langUI === 'bn' ? 'টপ হিট ভিডিও' : 'Top Performer'}
                  </span>
                  <span className="font-mono text-[#C8FF00]">{formatCompact(analytics.bestReel.views)}</span>
                </div>
                <div className="mt-1 line-clamp-1 text-xs font-bold text-white">{analytics.bestReel.title}</div>
              </button>
            )}

            {/* Latest Auto-Learned Lesson */}
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-emerald-400">
                <TrendingUp className="h-3 w-3" />
                {langUI === 'bn' ? 'সিস্টেম যা শিখেছে' : 'Latest Auto-Lesson'}
              </div>
              <p className="line-clamp-3 text-[11px] leading-relaxed text-slate-200">
                {latestLesson
                  ? latestLesson.lesson_text
                  : langUI === 'bn'
                  ? 'প্রথম ২ সেকেন্ডে কৌতূহল তৈরি করা হুক দিলে রিটেনশন সবচেয়ে বেশি থাকে।'
                  : 'Curiosity-gap openers in the first 2 seconds drive the highest 3-second hold rate.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('analytics')}
            className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] py-2 text-center text-[11px] font-bold text-[#C8FF00] transition hover:border-[#C8FF00]/50 cursor-pointer"
          >
            {langUI === 'bn' ? 'সব ইনসাইট ও লুপ দেখুন →' : 'View All Insights & Loop →'}
          </button>
        </div>
      </div>
    </div>
  );
};

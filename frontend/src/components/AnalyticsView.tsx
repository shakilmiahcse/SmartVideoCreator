import React, { useState } from 'react';
import {
  Bookmark,
  Brain,
  Eye,
  Flame,
  Lightbulb,
  Plus,
  RefreshCw,
  Share2,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserPlus,
} from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api';
import type { LessonItem, ReelItem } from '../types';
import { ChartTooltip } from './ui/ChartTooltip';
import { Select2 } from './ui/Select2';
import { useSwal } from './ui/SweetAlert';

interface Props {
  reels: ReelItem[];
  lessons: LessonItem[];
  settingsMap: Record<string, string>;
  theme: 'dark' | 'light';
  langUI: 'en' | 'bn';
  onRefreshAll: () => void;
}

export const AnalyticsView: React.FC<Props> = ({ reels, lessons, settingsMap, theme, langUI, onRefreshAll }) => {
  const swal = useSwal();
  const isLight = theme === 'light';
  const configuredHit = settingsMap.hit_threshold_views || '50000';
  const configuredAbCount = settingsMap.hit_ab_hooks_count || '3';

  const [selectedId, setSelectedId] = useState<string>(reels[0] ? String(reels[0].id) : '');
  const [views, setViews] = useState('182000');
  const [shares, setShares] = useState('1900');
  const [saves, setSaves] = useState('3300');
  const [follows, setFollows] = useState('367');
  const [threshold, setThreshold] = useState(configuredHit);
  const [saving, setSaving] = useState(false);
  const [syncingLive, setSyncingLive] = useState(false);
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
        updated.verdict === 'hit' ? 'HIT detected! A/B hooks added to Hook Bank 🔥' : 'FLOP analyzed — Lesson saved to prompt loop ✓',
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
    swal.toast('Lesson added to AI prompt loop ✓', 'success');
    onRefreshAll();
  };

  const handleDeleteLesson = async (l: LessonItem) => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'লেসনটি ডিলিট করবেন?' : 'Delete This Lesson?',
      text: l.lesson_text,
      variant: 'danger',
      confirmText: 'Delete',
    });
    if (!ok) return;
    await api.deleteLesson(l.id);
    swal.toast('Lesson removed', 'info');
    onRefreshAll();
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Live Social Metrics Auto-Sync Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#10141F] px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
          <div>
            <div className="text-xs font-extrabold text-white">
              {langUI === 'bn' ? 'লাইভ সোশ্যাল অ্যানালিটিক্স সিঙ্ক (+3d Auto-Loop)' : 'Live Social Metrics Auto-Sync (+3d Smart Loop)'}
            </div>
            <div className="text-[11px] text-slate-400">
              {langUI === 'bn'
                ? 'কানেক্টেড Facebook, Instagram ও YouTube থেকে লাইভ ভিউ, শেয়ার ও লেসন টেনে আনে'
                : 'Pulls live views & engagement from connected Facebook, Instagram & YouTube channels automatically'}
            </div>
          </div>
        </div>
        <button
          type="button"
          disabled={syncingLive}
          onClick={async () => {
            setSyncingLive(true);
            try {
              const res = await api.syncLiveMetrics();
              swal.toast(res.message, res.connected_sources.length ? 'success' : 'info');
              onRefreshAll();
            } catch (err) {
              swal.toast(err instanceof Error ? err.message : 'Sync failed', 'danger');
            } finally {
              setSyncingLive(false);
            }
          }}
          className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncingLive ? 'animate-spin' : ''}`} />
          {syncingLive
            ? langUI === 'bn'
              ? 'সিঙ্ক হচ্ছে...'
              : 'Syncing...'
            : langUI === 'bn'
            ? 'লাইভ মেট্রিক্স সিঙ্ক করুন'
            : 'Sync Live Metrics'}
        </button>
      </div>

      {/* Top 4 Visual Metric Pills */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: 'Views', val: totals.views.toLocaleString(), icon: Eye, color: 'text-[#C8FF00]' },
          { label: 'Saves', val: totals.saves.toLocaleString(), icon: Bookmark, color: 'text-emerald-400' },
          { label: 'Shares', val: totals.shares.toLocaleString(), icon: Share2, color: 'text-sky-400' },
          { label: 'Follows', val: `+${totals.follows.toLocaleString()}`, icon: UserPlus, color: 'text-purple-400' },
        ].map((m) => {
          const Icon = m.icon;
          return (
            <div key={m.label} className="flex items-center justify-between rounded-2xl border border-slate-800 bg-[#10141F] p-4">
              <div>
                <div className="text-[11px] font-semibold uppercase text-slate-400">{m.label}</div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-white">{m.val}</div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-2.5">
                <Icon className={`h-5 w-5 ${m.color}`} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Visual Performance Bar Chart + Theme-Aware Loop Graphic */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <TrendingUp className="h-4 w-4 text-[#C8FF00]" />
              {langUI === 'bn' ? 'রিল পারফরম্যান্স (HIT বনাম FLOP)' : 'Reel Reach Performance'}
            </h2>
            <span className="rounded-full bg-[#C8FF00]/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#C8FF00]">
              HIT ≥ {parseInt(threshold || '50000', 10).toLocaleString()}
            </span>
          </div>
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
                      fill={entry.verdict === 'hit' ? (isLight ? '#A3E635' : '#C8FF00') : '#F43F5E'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Theme-Aware Animated Loop Card */}
        <div className="rounded-2xl border border-slate-800 bg-[#0E121C] p-5 lg:col-span-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-white">
              {langUI === 'bn' ? '+৩ দিন স্মার্ট লুপ' : '+3d Learning Engine'}
            </span>
            <span className="font-mono text-[10px] font-bold text-[#C8FF00]">{configuredAbCount}× A/B AUTO</span>
          </div>
          <svg viewBox="0 0 340 140" className="my-2 w-full h-auto">
            <rect
              x="8"
              y="42"
              width="84"
              height="54"
              rx="12"
              fill={isLight ? '#F0F9FF' : '#131928'}
              stroke={isLight ? '#0284C7' : '#38BDF8'}
              strokeWidth="1.8"
            />
            <text x="50" y="66" textAnchor="middle" fill={isLight ? '#0F172A' : '#FFFFFF'} fontSize="10" fontWeight="800">
              +3 DAYS
            </text>
            <text x="50" y="82" textAnchor="middle" fill={isLight ? '#0284C7' : '#38BDF8'} fontSize="8.5" fontWeight="700">
              Metrics Check
            </text>

            <path d="M 94 56 L 154 32" stroke="#10B981" strokeWidth="2" strokeDasharray="4 3" className="animate-dash-flow" />
            <path d="M 94 82 L 154 106" stroke="#F43F5E" strokeWidth="2" strokeDasharray="4 3" className="animate-dash-flow" />

            <rect
              x="158"
              y="10"
              width="174"
              height="48"
              rx="12"
              fill={isLight ? '#ECFDF5' : '#10251C'}
              stroke={isLight ? '#059669' : '#10B981'}
              strokeWidth="1.8"
            />
            <text x="172" y="31" fill={isLight ? '#047857' : '#34D399'} fontSize="10" fontWeight="800">
              🔥 HIT VERDICT
            </text>
            <text x="172" y="47" fill={isLight ? '#065F46' : '#D1FAE5'} fontSize="9">
              Spawns {configuredAbCount}× A/B Hooks
            </text>

            <rect
              x="158"
              y="82"
              width="174"
              height="48"
              rx="12"
              fill={isLight ? '#FFF1F2' : '#26131A'}
              stroke={isLight ? '#E11D48' : '#F43F5E'}
              strokeWidth="1.8"
            />
            <text x="172" y="103" fill={isLight ? '#BE123C' : '#FB7185'} fontSize="10" fontWeight="800">
              📝 FLOP VERDICT
            </text>
            <text x="172" y="119" fill={isLight ? '#9F1239' : '#FFE4E6'} fontSize="9">
              Saves 1 Lesson → Smarter
            </text>
          </svg>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Compact Evaluator with Select2 */}
        <div className="space-y-4 lg:col-span-6">
          <form onSubmit={handleRunAnalytics} className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                {langUI === 'bn' ? 'রিল মূল্যায়ন করুন' : 'Evaluate Reel (+3d)'}
              </h3>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setViews('182000');
                    setShares('1900');
                    setSaves('3300');
                    setFollows('367');
                  }}
                  className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300 cursor-pointer"
                >
                  HIT 🔥
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setViews('4200');
                    setShares('18');
                    setSaves('45');
                    setFollows('9');
                  }}
                  className="rounded-lg bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-300 cursor-pointer"
                >
                  FLOP
                </button>
              </div>
            </div>

            <Select2
              value={selectedId}
              onChange={setSelectedId}
              allowClear={false}
              placeholder="Select a reel to evaluate..."
              searchPlaceholder="Search reels..."
              options={reelOptions}
            />

            <div className="grid grid-cols-4 gap-2.5">
              {[
                { label: 'Views', val: views, set: setViews },
                { label: 'Shares', val: shares, set: setShares },
                { label: 'Saves', val: saves, set: setSaves },
                { label: 'Follows', val: follows, set: setFollows },
              ].map((f) => (
                <div key={f.label}>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">{f.label}</label>
                  <input
                    type="number"
                    value={f.val}
                    onChange={(e) => f.set(e.target.value)}
                    className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-2.5 py-2 font-mono text-xs text-white"
                  />
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="glow-lime w-full rounded-xl bg-[#C8FF00] py-2.5 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
            >
              {saving ? 'Analyzing...' : 'Run Analytics Loop'}
            </button>
          </form>

          {resultReel && (
            <div
              className={`rounded-2xl border p-4 ${
                resultReel.verdict === 'hit'
                  ? 'border-emerald-500/40 bg-emerald-500/10'
                  : 'border-rose-500/40 bg-rose-500/10'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                {resultReel.verdict === 'hit' ? (
                  <>
                    <Flame className="h-4 w-4 text-[#C8FF00]" /> HIT! New A/B Hooks Added
                  </>
                ) : (
                  <>
                    <TrendingDown className="h-4 w-4 text-rose-400" /> FLOP — Lesson Logged
                  </>
                )}
              </div>
              {resultReel.ab_hooks.length > 0 && (
                <div className="mt-2.5 space-y-1.5">
                  {resultReel.ab_hooks.map((h, i) => (
                    <div key={i} className="rounded-lg bg-[#0A0D14]/90 px-3 py-1.5 text-xs text-slate-200">
                      <span className="mr-2 font-mono font-bold text-[#C8FF00]">{String.fromCharCode(65 + i)}</span>“{h}”
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Lessons Chips Vault */}
        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 lg:col-span-6 space-y-3.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Brain className="h-4 w-4 text-[#C8FF00]" />
            {langUI === 'bn' ? 'সেলফ-লার্নিং লেসন' : 'Active Lessons'} ({lessons.length})
          </h3>

          <form onSubmit={handleAddLesson} className="flex gap-2">
            <input
              value={newLesson}
              onChange={(e) => setNewLesson(e.target.value)}
              placeholder="Add growth rule..."
              className="flex-1 rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
            />
            <select
              value={lessonCat}
              onChange={(e) => setLessonCat(e.target.value)}
              className="rounded-xl border border-slate-800 bg-[#0A0D14] px-2 py-2 text-xs text-slate-200"
            >
              <option value="hook">Hook</option>
              <option value="pacing">Pacing</option>
              <option value="visual">Visual</option>
            </select>
            <button type="submit" className="rounded-xl bg-[#C8FF00] px-3 py-2 text-xs font-bold text-slate-950 cursor-pointer">
              <Plus className="h-4 w-4" />
            </button>
          </form>

          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
            {lessons.map((l) => (
              <div key={l.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0B0E17] px-3.5 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Lightbulb className="h-4 w-4 shrink-0 text-[#C8FF00]" />
                  <div className="min-w-0">
                    <span className="mr-2 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#C8FF00]">
                      {l.category}
                    </span>
                    <span className="text-xs text-slate-200">{l.lesson_text}</span>
                  </div>
                </div>
                <button
                  onClick={() => handleDeleteLesson(l)}
                  className="text-slate-500 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

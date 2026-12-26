import React, { useState } from 'react';
import {
  Bookmark,
  Brain,
  Eye,
  Flame,
  Lightbulb,
  Plus,
  Share2,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserPlus,
} from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api';
import type { LessonItem, ReelItem } from '../types';

interface Props {
  reels: ReelItem[];
  lessons: LessonItem[];
  settingsMap: Record<string, string>;
  langUI: 'en' | 'bn';
  onRefreshAll: () => void;
}

export const AnalyticsView: React.FC<Props> = ({ reels, lessons, settingsMap, langUI, onRefreshAll }) => {
  const configuredHit = settingsMap.hit_threshold_views || '50000';
  const configuredAbCount = settingsMap.hit_ab_hooks_count || '3';

  const [selectedId, setSelectedId] = useState<number>(reels[0]?.id || 0);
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

  const handleRunAnalytics = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = selectedId || reels[0]?.id;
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
    onRefreshAll();
  };

  return (
    <div className="space-y-6 animate-fade-up">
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

      {/* Visual Performance Bar Chart + Animated Loop Graphic */}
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
                <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0E1320', border: '1px solid #1E293B', borderRadius: 10, fontSize: 12 }}
                />
                <Bar dataKey="views" radius={[8, 8, 0, 0]}>
                  {chartReels.map((entry, idx) => (
                    <Cell key={idx} fill={entry.verdict === 'hit' ? '#C8FF00' : '#F43F5E'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Visual Animated Loop Card */}
        <div className="rounded-2xl border border-slate-800 bg-[#0E121C] p-5 lg:col-span-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-white">
              {langUI === 'bn' ? '+৩ দিন স্মার্ট লুপ' : '+3d Learning Engine'}
            </span>
            <span className="font-mono text-[10px] font-bold text-[#C8FF00]">{configuredAbCount}× A/B AUTO</span>
          </div>
          <svg viewBox="0 0 340 140" className="my-2 w-full h-auto">
            <rect x="8" y="42" width="84" height="54" rx="12" fill="#131928" stroke="#38BDF8" strokeWidth="1.8" />
            <text x="50" y="66" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700">+3 DAYS</text>
            <text x="50" y="82" textAnchor="middle" fill="#38BDF8" fontSize="8.5">Metrics Check</text>

            <path d="M 94 56 L 154 32" stroke="#10B981" strokeWidth="2" strokeDasharray="4 3" className="animate-dash-flow" />
            <path d="M 94 82 L 154 106" stroke="#F43F5E" strokeWidth="2" strokeDasharray="4 3" className="animate-dash-flow" />

            <rect x="158" y="10" width="174" height="48" rx="12" fill="#10251C" stroke="#10B981" strokeWidth="1.8" />
            <text x="172" y="31" fill="#34D399" fontSize="10" fontWeight="800">🔥 HIT VERDICT</text>
            <text x="172" y="47" fill="#D1FAE5" fontSize="9">Spawns {configuredAbCount}× A/B Hooks</text>

            <rect x="158" y="82" width="174" height="48" rx="12" fill="#26131A" stroke="#F43F5E" strokeWidth="1.8" />
            <text x="172" y="103" fill="#FB7185" fontSize="10" fontWeight="800">📝 FLOP VERDICT</text>
            <text x="172" y="119" fill="#FFE4E6" fontSize="9">Saves 1 Lesson → Smarter</text>
          </svg>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Compact Evaluator */}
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

            <select
              value={selectedId || reels[0]?.id}
              onChange={(e) => setSelectedId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2.5 text-xs text-white"
            >
              {reels.map((r) => (
                <option key={r.id} value={r.id}>
                  #{r.id} · {r.title} ({r.verdict.toUpperCase()})
                </option>
              ))}
            </select>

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
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <Brain className="h-4 w-4 text-[#C8FF00]" />
              {langUI === 'bn' ? 'সেলফ-লার্নিং লেসন' : 'Active Lessons'} ({lessons.length})
            </h3>
          </div>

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
            <button
              type="submit"
              className="rounded-xl bg-[#C8FF00] px-3 py-2 text-xs font-bold text-slate-950 cursor-pointer"
            >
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
                  onClick={async () => {
                    await api.deleteLesson(l.id);
                    onRefreshAll();
                  }}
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

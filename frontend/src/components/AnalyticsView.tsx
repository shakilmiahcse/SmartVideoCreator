import React, { useState } from 'react';
import { Brain, Flame, Lightbulb, Plus, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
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

  React.useEffect(() => {
    if (settingsMap.hit_threshold_views) {
      setThreshold(settingsMap.hit_threshold_views);
    }
  }, [settingsMap.hit_threshold_views]);

  const [newLesson, setNewLesson] = useState('');
  const [lessonCat, setLessonCat] = useState('hook');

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
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* LEFT: +3 Day Analytics & HIT/FLOP Evaluator */}
      <div className="space-y-5 lg:col-span-6">
        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-white">
                <TrendingUp className="h-4 w-4 text-[#C8FF00]" />
                {langUI === 'bn' ? '+৩ দিন অ্যানালিটিক্স ও হিট/ফ্লপ লুপ' : '+3 Day Analytics & Hit/Flop Evaluator'}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Hits automatically spawn {configuredAbCount} fresh A/B hooks into your Hook Bank. Flops log a concrete lesson into tomorrow’s prompt.
              </p>
            </div>
          </div>

          {reels.length === 0 ? (
            <p className="mt-6 rounded-xl border border-dashed border-slate-800 py-8 text-center text-xs text-slate-500">
              Generate at least 1 reel in the Studio first to evaluate its +3 day performance.
            </p>
          ) : (
            <form onSubmit={handleRunAnalytics} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Select Reel to Evaluate</label>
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
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Views', val: views, set: setViews },
                  { label: 'Shares', val: shares, set: setShares },
                  { label: 'Saves', val: saves, set: setSaves },
                  { label: 'Follows', val: follows, set: setFollows },
                ].map((f) => (
                  <div key={f.label}>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-400">{f.label}</label>
                    <input
                      type="number"
                      value={f.val}
                      onChange={(e) => f.set(e.target.value)}
                      className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 font-mono text-xs text-white"
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span>HIT Threshold (Views):</span>
                  <input
                    type="number"
                    value={threshold}
                    onChange={(e) => setThreshold(e.target.value)}
                    className="w-28 rounded-lg border border-slate-800 bg-[#0A0D14] px-2.5 py-1.5 font-mono text-xs text-[#C8FF00]"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setViews('182000');
                      setShares('1900');
                      setSaves('3300');
                      setFollows('367');
                    }}
                    className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 cursor-pointer"
                  >
                    Simulate HIT 🔥
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setViews('4200');
                      setShares('18');
                      setSaves('45');
                      setFollows('9');
                    }}
                    className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300 cursor-pointer"
                  >
                    Simulate FLOP
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="glow-lime w-full rounded-xl bg-[#C8FF00] py-2.5 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
              >
                {saving ? 'Analyzing Performance & Updating Loop...' : 'Run +3 Day Analytics Agent'}
              </button>
            </form>
          )}
        </div>

        {/* Verdict Result Card */}
        {resultReel && (
          <div
            className={`rounded-2xl border p-5 ${
              resultReel.verdict === 'hit'
                ? 'border-emerald-500/40 bg-emerald-500/10'
                : 'border-rose-500/40 bg-rose-500/10'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              {resultReel.verdict === 'hit' ? (
                <>
                  <Flame className="h-5 w-5 text-[#C8FF00]" /> IT’S A HIT! 3 A/B Hooks Added to Hook Bank
                </>
              ) : (
                <>
                  <TrendingDown className="h-5 w-5 text-rose-400" /> IT FLOPPED — New Lesson Fed Into Content Map
                </>
              )}
            </div>
            {resultReel.ab_hooks.length > 0 && (
              <div className="mt-3 space-y-2">
                {resultReel.ab_hooks.map((h, i) => (
                  <div key={i} className="rounded-xl border border-slate-800 bg-[#0A0D14]/90 px-3 py-2 text-xs text-slate-200">
                    <span className="mr-2 font-mono font-bold text-[#C8FF00]">
                      {String.fromCharCode(65 + i)}
                    </span>
                    “{h}”
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* RIGHT: Self-Learning Lessons Vault */}
      <div className="space-y-5 lg:col-span-6">
        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-white">
                <Brain className="h-4 w-4 text-[#C8FF00]" />
                {langUI === 'bn' ? 'সেলফ-লার্নিং লেসন ভল্ট ("Tomorrow Starts Smarter")' : 'Self-Learning Lessons Vault'}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Every active lesson below is automatically injected into Claude’s system prompt on your next reel.
              </p>
            </div>
            <span className="rounded-full bg-[#C8FF00]/15 px-2.5 py-0.5 text-xs font-bold text-[#C8FF00]">
              {lessons.length} Active
            </span>
          </div>

          <form onSubmit={handleAddLesson} className="mt-4 flex gap-2">
            <input
              value={newLesson}
              onChange={(e) => setNewLesson(e.target.value)}
              placeholder="Add manual growth lesson (e.g. Question hooks beat list hooks)..."
              className="flex-1 rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
            />
            <select
              value={lessonCat}
              onChange={(e) => setLessonCat(e.target.value)}
              className="rounded-xl border border-slate-800 bg-[#0A0D14] px-2.5 py-2 text-xs text-slate-200"
            >
              <option value="hook">Hook</option>
              <option value="pacing">Pacing</option>
              <option value="visual">Visual</option>
              <option value="fact_check">Fact Check</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-[#C8FF00] px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>

          <div className="mt-4 space-y-2.5 max-h-[430px] overflow-y-auto pr-1">
            {lessons.map((l) => (
              <div
                key={l.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-[#0B0E17] p-3.5"
              >
                <div className="flex items-start gap-2.5">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#C8FF00]" />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#C8FF00]">
                        {l.category}
                      </span>
                      {l.source_reel_id && (
                        <span className="text-[10px] text-slate-500">From Reel #{l.source_reel_id}</span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-200">{l.lesson_text}</p>
                  </div>
                </div>
                <button
                  onClick={async () => {
                    await api.deleteLesson(l.id);
                    onRefreshAll();
                  }}
                  className="rounded-lg p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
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

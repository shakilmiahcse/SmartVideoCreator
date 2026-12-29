import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Filter,
  Globe,
  Layers,
  Loader2,
  Play,
  Plus,
  Radio,
  RotateCcw,
  TrendingUp,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { api } from '../../api';
import type {
  CompetitorBrand,
  IntelligenceOverview,
  IntelligenceRun,
  IntelligenceStage,
  SkillEvolutionItem,
} from '../../types';
import { useSwal } from './SweetAlert';

interface Props {
  theme: 'dark' | 'light';
  langUI: 'en' | 'bn';
  onCompleted?: () => void;
}

const DEFAULT_STAGES: IntelligenceStage[] = [
  { key: 'own_channels', num: '01', label: 'Own Reach', bn: 'নিজের চ্যানেল', status: 'pending', metric: 'YT · FB · IG', detail: '' },
  { key: 'growing_brands', num: '02', label: 'Growing Brands', bn: 'গ্রোয়িং ব্র্যান্ড', status: 'pending', metric: '3x–10x Scan', detail: '' },
  { key: 'zero_token_filter', num: '03', label: '0-Token Filter', bn: '০-টোকেন ফিল্টার', status: 'pending', metric: '~85% Saved', detail: '' },
  { key: 'batch_ai_brain', num: '04', label: '1-Call AI', bn: '১-কল ব্যাচ AI', status: 'pending', metric: '1 Batch Call', detail: '' },
  { key: 'hermes_skill_evolve', num: '05', label: 'Auto-Skill', bn: 'অটো স্কিল', status: 'pending', metric: 'Auto-Apply', detail: '' },
];

const STAGE_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  own_channels: Radio,
  growing_brands: Globe,
  zero_token_filter: Filter,
  batch_ai_brain: Cpu,
  hermes_skill_evolve: Layers,
};

function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n || 0);
}

const DonutGauge: React.FC<{
  percent: number;
  color: string;
  trackColor: string;
  centerTop: string;
  centerSub: string;
}> = ({ percent, color, trackColor, centerTop, centerSub }) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = 36;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  return (
    <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
      <svg viewBox="0 0 88 88" className="h-24 w-24 -rotate-90">
        <circle cx="44" cy="44" r={r} fill="none" stroke={trackColor} strokeWidth="7" />
        <circle
          cx="44"
          cy="44"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 600ms ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono text-base font-black text-white leading-none">{centerTop}</span>
        <span className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-400">{centerSub}</span>
      </div>
    </div>
  );
};

export const IntelligenceEvolutionHub: React.FC<Props> = ({ theme, langUI, onCompleted }) => {
  const swal = useSwal();
  const isLight = theme === 'light';
  const [overview, setOverview] = useState<IntelligenceOverview | null>(null);
  const [activeRun, setActiveRun] = useState<IntelligenceRun | null>(null);
  const [running, setRunning] = useState(false);
  const [selectedStageIdx, setSelectedStageIdx] = useState<number>(0);
  const [addingBrand, setAddingBrand] = useState(false);
  const [brandHandle, setBrandHandle] = useState('');
  const [brandFocus, setBrandFocus] = useState('');
  const [rollingBackId, setRollingBackId] = useState<number | null>(null);
  const pollRef = useRef<number | null>(null);

  const loadOverview = async () => {
    try {
      const data = await api.getIntelligenceOverview();
      setOverview(data);
      if (data.latest_run) {
        setActiveRun(data.latest_run);
        if (data.latest_run.status === 'running') {
          setRunning(true);
          startPolling(data.latest_run.id);
        }
      }
    } catch {
      // ignore initial load error
    }
  };

  useEffect(() => {
    loadOverview();
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, []);

  const startPolling = (runId: number) => {
    if (pollRef.current) window.clearInterval(pollRef.current);
    pollRef.current = window.setInterval(async () => {
      try {
        const st = await api.getIntelligenceRun(runId);
        setActiveRun(st);
        const runningIdx = (st.steps || []).findIndex((s) => s.status === 'running');
        if (runningIdx >= 0) setSelectedStageIdx(runningIdx);
        if (st.status === 'completed' || st.status === 'failed') {
          if (pollRef.current) window.clearInterval(pollRef.current);
          pollRef.current = null;
          setRunning(false);
          setSelectedStageIdx(4);
          await loadOverview();
          onCompleted?.();
          if (st.status === 'completed') {
            swal.toast(
              langUI === 'bn'
                ? '৩-দিনের ডুয়াল অ্যানালাইসিস ও অটো-স্কিল আপডেট সম্পন্ন হয়েছে'
                : '3-Day Dual Intelligence & Auto-Skill Evolution complete',
              'success'
            );
          }
        }
      } catch {
        // ignore transient poll error
      }
    }, 420);
  };

  const handleRunNow = async () => {
    if (running) return;
    setRunning(true);
    setSelectedStageIdx(0);
    try {
      const res = await api.startIntelligenceRun();
      setActiveRun({
        id: res.run_id,
        status: 'running',
        current_stage: 1,
        progress: 10,
        steps: DEFAULT_STAGES.map((s, i) => ({ ...s, status: i === 0 ? 'running' : 'pending' })),
        summary: {},
        tokens_in: 0,
        tokens_out: 0,
        tokens_saved_pct: 0,
        estimated_cost_usd: 0,
        engine_used: '',
        skipped_unchanged: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      startPolling(res.run_id);
    } catch (err) {
      setRunning(false);
      swal.toast(err instanceof Error ? err.message : 'Failed to start intelligence run', 'danger');
    }
  };

  const handleAddBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandHandle.trim()) return;
    const current = overview?.brands || [];
    const next: CompetitorBrand[] = [
      ...current,
      {
        id: `brand_${Date.now()}`,
        handle: brandHandle.trim(),
        platform: 'YouTube Shorts',
        focus: brandFocus.trim() || 'Growing Brand',
        enabled: true,
      },
    ];
    try {
      const res = await api.saveCompetitorBrands(next);
      setOverview((prev) => (prev ? { ...prev, brands: res.brands } : prev));
      setBrandHandle('');
      setBrandFocus('');
      setAddingBrand(false);
      swal.toast(langUI === 'bn' ? 'গ্রোয়িং ব্র্যান্ড যুক্ত হয়েছে' : 'Growing brand added to watchlist', 'success');
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Failed to save brand', 'danger');
    }
  };

  const handleRemoveBrand = async (id: string) => {
    const next = (overview?.brands || []).filter((b) => b.id !== id);
    try {
      const res = await api.saveCompetitorBrands(next);
      setOverview((prev) => (prev ? { ...prev, brands: res.brands } : prev));
    } catch {
      // ignore
    }
  };

  const handleRollback = async (evo: SkillEvolutionItem) => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'স্কিলটি আগের ভার্সনে ফেরাবেন?' : 'Rollback Auto-Evolved Skill?',
      text: `${evo.skill_name} (v${evo.version_after} → v${evo.version_before || 0})`,
      variant: 'question',
      confirmText: langUI === 'bn' ? 'হ্যাঁ, রোলব্যাক করুন' : 'Rollback',
    });
    if (!ok) return;
    setRollingBackId(evo.id);
    try {
      const res = await api.rollbackSkillEvolution(evo.id);
      swal.toast(res.message, 'info');
      await loadOverview();
      onCompleted?.();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Rollback failed', 'danger');
    } finally {
      setRollingBackId(null);
    }
  };

  const steps = activeRun?.steps?.length === 5 ? activeRun.steps : DEFAULT_STAGES;
  const activeStage = steps[Math.min(selectedStageIdx, steps.length - 1)] || steps[0];
  const sum = (activeRun?.summary || {}) as Record<string, any>;
  const savedPct = activeRun?.tokens_saved_pct || 86;
  const totalTok = (activeRun?.tokens_in || 0) + (activeRun?.tokens_out || 0);
  const gapScore = Number(sum.gap_score || 0);
  const ownAvg = Number(sum.own_avg_views || 0);
  const brandAvg = Number(sum.brand_avg_views || 0);
  const maxBench = Math.max(1, ownAvg, brandAvg);
  const trackColor = isLight ? '#E2E8F0' : '#1E293B';
  const limeStroke = isLight ? '#65A30D' : '#C8FF00';
  const brands = overview?.brands || [];
  const evolutions = overview?.evolutions || [];

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden shadow-sm">
      {/* Compact Header with Live Progress Strip */}
      <div className="border-b border-slate-800/80 px-5 py-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C8FF00]/15 text-[#C8FF00]">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-extrabold text-white">
                  {langUI === 'bn'
                    ? '৩-দিন ডুয়াল অ্যানালাইসিস ও হার্মেস অটো-স্কিল ইঞ্জিন'
                    : '3-Day Dual Intelligence & Hermes Auto-Skill Engine'}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-400">
                  <Zap className="h-2.5 w-2.5" />
                  Auto-Apply ON
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                {langUI === 'bn'
                  ? 'নিজের চ্যানেল + গ্রোয়িং ব্র্যান্ডস → ০-টোকেন ফিল্টার → ১-কল AI → অটো স্কিল আপগ্রেড'
                  : 'Own Channels + Growing Brands → 0-Token Filter → 1-Call Batch AI → Auto-Skill Upgrade'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={running}
            onClick={handleRunNow}
            className="glow-lime inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 text-xs font-extrabold whitespace-nowrap text-slate-950 hover:bg-[#d8ff40] disabled:opacity-60 cursor-pointer"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5 fill-slate-950" />}
            <span>
              {running
                ? `${langUI === 'bn' ? 'চলছে' : 'Running'} · ${activeRun?.progress || 10}%`
                : langUI === 'bn'
                ? 'এখনই ৩-দিন লুপ চালান'
                : 'Run 3-Day Loop & Evolve'}
            </span>
          </button>
        </div>

        {/* Sleek Live Progress Bar */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/80">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              activeRun?.status === 'failed' ? 'bg-rose-500' : 'bg-[#C8FF00]'
            }`}
            style={{ width: `${activeRun ? Math.max(running ? 12 : 0, activeRun.progress) : 0}%` }}
          />
        </div>
      </div>

      <div className="p-5 space-y-5">
        {/* ================= 5-NODE LIVE GRAPHICAL PIPELINE ================= */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {steps.map((st, idx) => {
            const Icon = STAGE_ICON[st.key] || Cpu;
            const isRun = st.status === 'running';
            const isDone = st.status === 'completed';
            const isFail = st.status === 'failed';
            const isSel = selectedStageIdx === idx;
            return (
              <button
                key={st.key}
                type="button"
                onClick={() => setSelectedStageIdx(idx)}
                className={`relative flex flex-col items-center rounded-2xl border p-3 text-center transition cursor-pointer ${
                  isRun
                    ? 'border-[#C8FF00] bg-[#C8FF00]/12 animate-node-blink'
                    : isDone
                    ? isSel
                      ? 'border-emerald-400 bg-emerald-500/15'
                      : 'border-emerald-500/35 bg-[#0A0D14]'
                    : isFail
                    ? 'border-rose-500/60 bg-rose-500/10'
                    : isSel
                    ? 'border-slate-600 bg-[#0A0D14]'
                    : 'border-slate-800 bg-[#0A0D14]/70'
                }`}
              >
                {/* Connector Arrow to Next Node on Desktop */}
                {idx < steps.length - 1 && (
                  <ArrowRight
                    className={`pointer-events-none absolute -right-2.5 top-1/2 hidden h-3.5 w-3.5 -translate-y-1/2 sm:block z-10 ${
                      isDone ? 'text-emerald-400' : isRun ? 'text-[#C8FF00]' : 'text-slate-600'
                    }`}
                  />
                )}

                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                    isRun
                      ? 'border-[#C8FF00] bg-[#C8FF00] text-slate-950'
                      : isDone
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                      : isFail
                      ? 'border-rose-500/40 bg-rose-500/15 text-rose-400'
                      : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                >
                  {isRun ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : isDone ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : isFail ? (
                    <XCircle className="h-4 w-4" />
                  ) : (
                    <Icon className="h-4 w-4" />
                  )}
                </div>

                <span className="mt-2 font-mono text-[9px] font-extrabold text-slate-500">STEP {st.num}</span>
                <span className="mt-0.5 text-[11px] font-extrabold text-white leading-tight">
                  {langUI === 'bn' ? st.bn : st.label}
                </span>
                <span
                  className={`mt-1.5 rounded-md px-2 py-0.5 font-mono text-[9.5px] font-bold truncate max-w-full ${
                    isRun
                      ? 'bg-[#C8FF00]/20 text-[#C8FF00]'
                      : isDone
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-slate-800/80 text-slate-400'
                  }`}
                >
                  {st.metric || (isRun ? 'Live...' : 'Ready')}
                </span>
              </button>
            );
          })}
        </div>

        {/* Active Node Live Micro-Inspector (1 clean line — zero clutter!) */}
        {activeStage.detail && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="rounded bg-[#C8FF00]/15 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[#C8FF00]">
                {activeStage.num}
              </span>
              <span className="truncate font-semibold text-slate-200">{activeStage.detail}</span>
            </div>
            {activeRun?.engine_used && (
              <span className="rounded-md border border-slate-800 bg-[#10141F] px-2 py-0.5 font-mono text-[10px] font-bold text-sky-400">
                {activeRun.engine_used}
              </span>
            )}
          </div>
        )}

        {/* ================= 3 GRAPHICAL TELEMETRY & BENCHMARK CARDS ================= */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Card 1: Token Efficiency Donut Gauge */}
          <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 lg:col-span-4 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-white">
                {langUI === 'bn' ? 'টোকেন সাশ্রয় মিটার' : 'Token Efficiency'}
              </span>
              <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-extrabold text-emerald-400">
                1 BATCH CALL
              </span>
            </div>

            <div className="flex items-center gap-4">
              <DonutGauge
                percent={savedPct}
                color={limeStroke}
                trackColor={trackColor}
                centerTop={`${savedPct}%`}
                centerSub="SAVED"
              />
              <div className="flex-1 space-y-2 text-[11px]">
                <div className="space-y-1">
                  <div className="flex justify-between font-mono text-[10px]">
                    <span className="text-slate-400">Naive (N calls)</span>
                    <span className="text-rose-400">~10,000 tok</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-rose-500/30">
                    <div className="h-full w-full rounded-full bg-rose-500/70" />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between font-mono text-[10px]">
                    <span className="text-slate-300 font-bold">Optimized (1 call)</span>
                    <span className="text-[#C8FF00] font-bold">{totalTok > 0 ? `${totalTok} tok` : '~1,100 tok'}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-800">
                    <div className="h-full rounded-full bg-[#C8FF00]" style={{ width: `${Math.max(10, 100 - savedPct)}%` }} />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1 font-mono text-[10px] text-slate-400">
                  <span>Run Cost</span>
                  <span className="font-extrabold text-emerald-400">
                    ${(activeRun?.estimated_cost_usd || 0).toFixed(4)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Own Reach vs Growing Brands Visual Benchmark + Watchlist */}
          <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 lg:col-span-4 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-white">
                {langUI === 'bn' ? 'নিজস্ব বনাম গ্রোয়িং ব্র্যান্ড' : 'Own vs Growing Brands'}
              </span>
              <button
                type="button"
                onClick={() => setAddingBrand((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#10141F] px-2 py-1 text-[10px] font-bold text-[#C8FF00] hover:border-[#C8FF00]/60 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                {langUI === 'bn' ? 'ব্র্যান্ড' : 'Brand'}
              </button>
            </div>

            {addingBrand && (
              <form onSubmit={handleAddBrand} className="flex gap-1.5">
                <input
                  value={brandHandle}
                  onChange={(e) => setBrandHandle(e.target.value)}
                  placeholder="@BrandHandle"
                  className="w-1/2 rounded-lg border border-slate-700 bg-[#10141F] px-2.5 py-1.5 text-[11px] text-white focus:border-[#C8FF00] focus:outline-none"
                />
                <input
                  value={brandFocus}
                  onChange={(e) => setBrandFocus(e.target.value)}
                  placeholder="Niche"
                  className="w-1/3 rounded-lg border border-slate-700 bg-[#10141F] px-2 py-1.5 text-[11px] text-white focus:border-[#C8FF00] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#C8FF00] px-2.5 text-[11px] font-extrabold text-slate-950 cursor-pointer"
                >
                  Add
                </button>
              </form>
            )}

            <div className="flex items-center gap-3.5">
              <DonutGauge
                percent={gapScore || 72}
                color="#38BDF8"
                trackColor={trackColor}
                centerTop={String(gapScore || 72)}
                centerSub="MATCH"
              />
              <div className="flex-1 space-y-2 text-[11px]">
                <div className="space-y-1">
                  <div className="flex justify-between font-mono text-[10px]">
                    <span className="text-slate-300 font-bold">Own Avg</span>
                    <span className="text-[#C8FF00] font-bold">{fmtCompact(ownAvg)}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-[#C8FF00] transition-all duration-500"
                      style={{ width: `${Math.max(12, Math.round((ownAvg / maxBench) * 100))}%` }}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between font-mono text-[10px]">
                    <span className="text-slate-300 font-bold">Growing Brands</span>
                    <span className="text-sky-400 font-bold">{fmtCompact(brandAvg)}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-sky-400 transition-all duration-500"
                      style={{ width: `${Math.max(12, Math.round((brandAvg / maxBench) * 100))}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Tracked Growing Brand Chips */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {brands.map((b) => (
                <span
                  key={b.id}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#10141F] px-2 py-0.5 text-[10px] font-bold text-slate-300"
                >
                  <TrendingUp className="h-2.5 w-2.5 text-sky-400" />
                  <span>{b.handle}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveBrand(b.id)}
                    className="text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* Card 3: Hermes Auto-Skill Evolution Timeline + 1-Click Rollback */}
          <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 lg:col-span-4 flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                <Layers className="h-3.5 w-3.5 text-[#C8FF00]" />
                {langUI === 'bn' ? 'অটো-স্কিল ইভোলিউশন' : 'Auto-Skill Evolutions'}
              </span>
              <span className="font-mono text-[10px] font-bold text-slate-400">{evolutions.length} LOGS</span>
            </div>

            {evolutions.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 py-5 text-center">
                <Layers className="h-5 w-5 text-slate-600" />
                <span className="mt-1.5 text-[11px] font-semibold text-slate-400">
                  {langUI === 'bn' ? 'প্রথম রান করলে অটো স্কিল তৈরি হবে' : 'Run loop to auto-evolve skills'}
                </span>
              </div>
            ) : (
              <div className="max-h-36 space-y-2 overflow-y-auto pr-1">
                {evolutions.slice(0, 4).map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-slate-800 bg-[#10141F] p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-extrabold uppercase ${
                            ev.action === 'rolled_back'
                              ? 'bg-slate-800 text-slate-400'
                              : ev.action === 'create'
                              ? 'bg-[#C8FF00]/20 text-[#C8FF00]'
                              : 'bg-emerald-500/15 text-emerald-400'
                          }`}
                        >
                          {ev.action === 'create'
                            ? 'NEW v1'
                            : ev.action === 'rolled_back'
                            ? 'UNDO'
                            : `v${ev.version_before}→v${ev.version_after}`}
                        </span>
                        <span className="truncate text-[11px] font-bold text-white">{ev.skill_name}</span>
                      </div>
                      {ev.applied ? (
                        <button
                          type="button"
                          disabled={rollingBackId === ev.id}
                          onClick={() => handleRollback(ev)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-700 bg-[#0A0D14] px-1.5 py-0.5 text-[9.5px] font-bold text-slate-300 hover:border-amber-400 hover:text-amber-300 cursor-pointer"
                          title="Rollback this skill update"
                        >
                          <RotateCcw className="h-2.5 w-2.5" />
                          Undo
                        </button>
                      ) : null}
                    </div>
                    <p className="line-clamp-2 text-[10.5px] text-slate-300">{ev.new_instruction}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Winning Pattern Chips from Latest Run */}
        {Array.isArray(sum.winning_patterns) && sum.winning_patterns.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C8FF00]/25 bg-[#C8FF00]/8 px-3.5 py-2.5">
            <span className="text-xs font-semibold text-white">{sum.own_vs_brand_insight}</span>
            <div className="flex flex-wrap gap-1.5">
              {sum.winning_patterns.map((p: string) => (
                <span
                  key={p}
                  className="rounded-lg border border-[#C8FF00]/35 bg-[#0A0D14] px-2.5 py-0.5 text-[10px] font-extrabold text-[#C8FF00]"
                >
                  {p}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

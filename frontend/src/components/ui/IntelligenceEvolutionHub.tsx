import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Award,
  CalendarClock,
  CheckCircle2,
  Cpu,
  ExternalLink,
  FileText,
  Filter,
  Flame,
  Globe,
  Layers,
  ListOrdered,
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
  GeneratedScriptItem,
  IntelligenceOverview,
  IntelligenceRun,
  IntelligenceStage,
  PipelineQueueResponse,
  SkillEvolutionItem,
} from '../../types';
import { DetailModal } from './DetailModal';
import { InfoTip } from './InfoTip';
import { ScriptPipelineModal } from './ScriptPipelineBoard';
import { useSwal } from './SweetAlert';

interface Props {
  theme: 'dark' | 'light';
  langUI: 'en' | 'bn';
  onCompleted?: () => void;
  onCreateFromScript?: (topic: string, hook?: string) => void;
  onOpenReel?: (reelId: number) => void;
}

const DEFAULT_STAGES: IntelligenceStage[] = [
  { key: 'own_channels', num: '01', label: 'Own Reach', bn: 'নিজের চ্যানেল', status: 'pending', metric: 'YT · FB · IG', detail: '' },
  { key: 'growing_brands', num: '02', label: 'Top Brands', bn: 'গ্রোয়িং ব্র্যান্ড', status: 'pending', metric: 'Viral Scan', detail: '' },
  { key: 'zero_token_filter', num: '03', label: 'Smart Filter', bn: 'স্মার্ট ফিল্টার', status: 'pending', metric: '86% Saved', detail: '' },
  { key: 'batch_ai_brain', num: '04', label: 'AI Insights', bn: 'স্মার্ট বিশ্লেষণ', status: 'pending', metric: '1-Step AI', detail: '' },
  { key: 'auto_skill_evolve', num: '05', label: 'Auto-Skills', bn: 'অটো স্কিল', status: 'pending', metric: 'Auto-Apply', detail: '' },
];

const STAGE_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  own_channels: Radio,
  growing_brands: Globe,
  zero_token_filter: Filter,
  batch_ai_brain: Cpu,
  auto_skill_evolve: Layers,
  hermes_skill_evolve: Layers,
};

function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n || 0);
}

const MiniRing: React.FC<{
  percent: number;
  color: string;
  trackColor: string;
  center: string;
}> = ({ percent, color, trackColor, center }) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = 24;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  return (
    <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
      <svg viewBox="0 0 60 60" className="h-14 w-14 -rotate-90">
        <circle cx="30" cy="30" r={r} fill="none" stroke={trackColor} strokeWidth="5.5" />
        <circle
          cx="30"
          cy="30"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 650ms ease' }}
        />
      </svg>
      <span className="absolute font-mono text-[11px] font-black text-white">{center}</span>
    </div>
  );
};

export const IntelligenceEvolutionHub: React.FC<Props> = ({
  theme,
  langUI,
  onCompleted,
  onCreateFromScript,
  onOpenReel,
}) => {
  const swal = useSwal();
  const isLight = theme === 'light';
  const [overview, setOverview] = useState<IntelligenceOverview | null>(null);
  const [pipeline, setPipeline] = useState<PipelineQueueResponse | null>(null);
  const [activeRun, setActiveRun] = useState<IntelligenceRun | null>(null);
  const [running, setRunning] = useState(false);
  const [activeModal, setActiveModal] = useState<null | 'brands' | 'skills' | 'efficiency' | 'analysis_log' | 'pipeline' | 'cycle'>(null);
  const [pipelineFocusId, setPipelineFocusId] = useState<number | null>(null);
  const [reorderingId, setReorderingId] = useState<number | null>(null);
  const [logSection, setLogSection] = useState<'all' | 'scripts' | 'sources'>('all');
  const [selectedLogRunId, setSelectedLogRunId] = useState<number | null>(null);
  const [brandHandle, setBrandHandle] = useState('');
  const [brandFocus, setBrandFocus] = useState('');
  const [minOwnViewsInput, setMinOwnViewsInput] = useState('5000');
  const [maxAgeDaysInput, setMaxAgeDaysInput] = useState('90');
  const [targetRegionInput, setTargetRegionInput] = useState('BD');
  const [savingFilters, setSavingFilters] = useState(false);
  const [cycleIntervalInput, setCycleIntervalInput] = useState('3');
  const [cycleTimeInput, setCycleTimeInput] = useState('21:00');
  const [savingCycle, setSavingCycle] = useState(false);
  const [rollingBackId, setRollingBackId] = useState<number | null>(null);
  const pollRef = useRef<number | null>(null);
  const pollInFlightRef = useRef(false);
  const notifiedRunIdRef = useRef<number | null>(null);

  const loadOverview = async () => {
    try {
      const data = await api.getIntelligenceOverview();
      setOverview(data);
      if (data.analysis_filters) {
        setMinOwnViewsInput(String(data.analysis_filters.min_own_views ?? 5000));
        setMaxAgeDaysInput(String(data.analysis_filters.max_video_age_days ?? 90));
        setTargetRegionInput(data.analysis_filters.target_region || 'GLOBAL');
      }
      if (data.schedule_cycle) {
        setCycleIntervalInput(String(data.schedule_cycle.interval_days ?? 3));
        setCycleTimeInput(data.schedule_cycle.run_time || '21:00');
      }
      if (data.pipeline_queue) {
        setPipeline(data.pipeline_queue);
      } else {
        api.getScriptPipeline().then(setPipeline).catch(() => {});
      }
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

  const handleReorderPipeline = async (topicId: number, action: 'top' | 'up' | 'down') => {
    setReorderingId(topicId);
    try {
      const res = await api.reorderPipelineTopic(topicId, action);
      if (res.pipeline) {
        setPipeline(res.pipeline);
      }
      await loadOverview();
      onCompleted?.();
      swal.toast(
        langUI === 'bn' ? 'পাইপলাইনের সিরিয়াল আপডেট হয়েছে ✓' : 'Pipeline queue order updated ✓',
        'success'
      );
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Reorder failed', 'danger');
    } finally {
      setReorderingId(null);
    }
  };

  const handleDragReorderPipeline = async (orderedIds: number[]) => {
    setReorderingId(-1);
    try {
      const res = await api.setPipelineOrder(orderedIds);
      if (res.pipeline) setPipeline(res.pipeline);
      onCompleted?.();
      swal.toast(
        langUI === 'bn' ? 'ড্র্যাগ করে সিরিয়াল সেভ হয়েছে ✓' : 'Pipeline order saved ✓',
        'success'
      );
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Drag reorder failed', 'danger');
    } finally {
      setReorderingId(null);
    }
  };

  const handleUpdatePipelineScript = async (
    topicId: number,
    data: { title?: string; topic?: string; hook?: string; script_beats?: string[]; cta_keyword?: string; language?: string }
  ) => {
    setReorderingId(topicId);
    try {
      const res = await api.updatePipelineTopic(topicId, data);
      if (res.pipeline) setPipeline(res.pipeline);
      await loadOverview();
      onCompleted?.();
      swal.toast(langUI === 'bn' ? 'স্ক্রিপ্ট আপডেট হয়েছে ✓' : 'Script updated ✓', 'success');
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Update failed', 'danger');
      throw err;
    } finally {
      setReorderingId(null);
    }
  };

  const handleDeletePipelineScript = async (topicId: number, title: string) => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'স্ক্রিপ্টটি পাইপলাইন থেকে মুছে ফেলবেন?' : 'Remove Script From Pipeline?',
      text: title,
      variant: 'danger',
      confirmText: langUI === 'bn' ? 'হ্যাঁ, ডিলিট করুন' : 'Delete Script',
    });
    if (!ok) return;
    setReorderingId(topicId);
    try {
      const res = await api.deletePipelineTopic(topicId);
      if (res.pipeline) setPipeline(res.pipeline);
      await loadOverview();
      onCompleted?.();
      swal.toast(langUI === 'bn' ? 'স্ক্রিপ্ট পাইপলাইন থেকে সরানো হয়েছে' : 'Script removed from pipeline', 'info');
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Delete failed', 'danger');
    } finally {
      setReorderingId(null);
    }
  };

  useEffect(() => {
    loadOverview();
    return () => {
      if (pollRef.current) window.clearTimeout(pollRef.current);
      pollRef.current = null;
    };
  }, []);

  const stopPolling = () => {
    if (pollRef.current) window.clearTimeout(pollRef.current);
    pollRef.current = null;
    pollInFlightRef.current = false;
  };

  const startPolling = (runId: number) => {
    stopPolling();
    const tick = async () => {
      if (pollInFlightRef.current) return;
      pollInFlightRef.current = true;
      try {
        const st = await api.getIntelligenceRun(runId);
        setActiveRun(st);
        if (st.status === 'completed' || st.status === 'failed') {
          stopPolling();
          setRunning(false);
          if (notifiedRunIdRef.current !== runId) {
            notifiedRunIdRef.current = runId;
            await loadOverview();
            onCompleted?.();
            if (st.status === 'completed') {
              swal.toast(
                langUI === 'bn'
                  ? 'স্মার্ট গ্রোথ বিশ্লেষণ ও অটো-স্কিল আপডেট সম্পন্ন হয়েছে'
                  : 'Smart growth analysis & auto-skill update complete',
                'success'
              );
            }
          }
          return;
        }
      } catch {
        // ignore transient poll error
      } finally {
        pollInFlightRef.current = false;
      }
      pollRef.current = window.setTimeout(tick, 900);
    };
    pollRef.current = window.setTimeout(tick, 750);
  };

  const handleRunNow = async () => {
    if (running) return;
    setRunning(true);
    try {
      const res = await api.startIntelligenceRun();
      setActiveRun({
        id: res.run_id,
        status: 'running',
        current_stage: 1,
        progress: 12,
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
      swal.toast(err instanceof Error ? err.message : 'Failed to start analysis', 'danger');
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
      swal.toast(langUI === 'bn' ? 'গ্রোয়িং ব্র্যান্ড যুক্ত হয়েছে' : 'Growing brand added', 'success');
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Save failed', 'danger');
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
      title: langUI === 'bn' ? 'স্কিলটি আগের ভার্সনে ফেরাবেন?' : 'Restore Previous Skill Version?',
      text: `${evo.skill_name} (v${evo.version_after} → v${evo.version_before || 0})`,
      variant: 'question',
      confirmText: langUI === 'bn' ? 'হ্যাঁ, রিস্টোর করুন' : 'Restore',
    });
    if (!ok) return;
    setRollingBackId(evo.id);
    try {
      const res = await api.rollbackSkillEvolution(evo.id);
      swal.toast(res.message, 'info');
      await loadOverview();
      onCompleted?.();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Restore failed', 'danger');
    } finally {
      setRollingBackId(null);
    }
  };

  const steps = activeRun?.steps?.length === 5 ? activeRun.steps : DEFAULT_STAGES;
  const sum = (activeRun?.summary || {}) as Record<string, any>;
  const savedPct = activeRun?.tokens_saved_pct || 86;
  const gapScore = Number(sum.gap_score || 72);
  const ownAvg = Number(sum.own_avg_views || 0);
  const brandAvg = Number(sum.brand_avg_views || 0);
  const maxBench = Math.max(1, ownAvg, brandAvg);
  const trackColor = isLight ? '#E2E8F0' : '#1E293B';
  const limeStroke = isLight ? '#65A30D' : '#C8FF00';
  const brands = overview?.brands || [];
  const evolutions = overview?.evolutions || [];
  const latestEvo = evolutions[0];

  return (
    <>
      <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden shadow-sm">
        {/* Sleek Top Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-5 py-3.5">
          <div className="flex min-w-[240px] flex-1 items-center gap-3">
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#C8FF00]/15 text-[#C8FF00]">
              <Activity className="h-4.5 w-4.5" />
              {running && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#C8FF00] animate-ping" />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-extrabold text-white">
                  {langUI === 'bn' ? 'স্মার্ট গ্রোথ ও অটো-লার্নিং ইঞ্জিন' : 'Smart Growth Engine'}
                </h2>
                <InfoTip
                  side="bottom"
                  title={langUI === 'bn' ? 'স্বয়ংক্রিয় গ্রোথ লুপ চালু' : 'Automated Self-Learning Loop'}
                  text={
                    langUI === 'bn'
                      ? 'আপনার সেট করা দিন পর পর নিজে থেকেই আপনার ভিডিও ও গ্রোয়িং ব্র্যান্ড বিশ্লেষণ করে নতুন হুক, স্ক্রিপ্ট ও স্কিল আপডেট করে।'
                      : 'Automatically compares your reels vs. growing brands on your set interval and upgrades your scripts & AI skills.'
                  }
                >
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-400 cursor-help">
                    <Zap className="h-2.5 w-2.5" />
                    {langUI === 'bn' ? 'অটো চালু' : 'Auto ON'}
                  </span>
                </InfoTip>
              </div>
            </div>
          </div>

          <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setPipelineFocusId(null);
                setActiveModal('pipeline');
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0A0D14] px-3 text-xs font-bold whitespace-nowrap text-slate-200 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
            >
              <ListOrdered className="h-3.5 w-3.5 text-[#C8FF00]" />
              <span>{langUI === 'bn' ? 'স্ক্রিপ্ট পাইপলাইন' : 'Script Pipeline'}</span>
              <span className="rounded-full bg-[#C8FF00]/15 px-1.5 py-0.5 font-mono text-[10px] font-black text-[#C8FF00]">
                {pipeline?.queued_count ?? 0}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedLogRunId(activeRun?.id || null);
                setLogSection('all');
                setActiveModal('analysis_log');
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0A0D14] px-3 text-xs font-bold whitespace-nowrap text-slate-200 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5 text-[#C8FF00]" />
              <span>{langUI === 'bn' ? 'বিশ্লেষণ লগ' : 'Analysis Log'}</span>
            </button>

            <button
              type="button"
              disabled={running}
              onClick={handleRunNow}
              className="glow-lime inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 text-xs font-extrabold whitespace-nowrap text-slate-950 hover:bg-[#d8ff40] disabled:opacity-60 cursor-pointer"
            >
              {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5 fill-slate-950" />}
              <span>
                {running
                  ? `${langUI === 'bn' ? 'বিশ্লেষণ চলছে' : 'Analyzing'} · ${activeRun?.progress || 12}%`
                  : langUI === 'bn'
                  ? 'এখনই অ্যানালাইসিস চালান'
                  : 'Run Smart Analysis'}
              </span>
            </button>
          </div>
        </div>

        {/* Animated Progress Ribbon */}
        <div className="h-1 w-full overflow-hidden bg-slate-800/70">
          <div
            className="h-full bg-[#C8FF00] transition-all duration-500"
            style={{ width: `${activeRun ? Math.max(running ? 14 : 0, activeRun.progress) : 0}%` }}
          />
        </div>

        <div className="p-5 space-y-4">
          {/* Animated 5-Step Graphical Pipeline Track */}
          <div className="relative">
            {/* Animated Connector SVG Track behind nodes on desktop */}
            <svg viewBox="0 0 1000 12" className="pointer-events-none absolute left-0 right-0 top-[26px] hidden h-3 w-full sm:block">
              <line x1="90" y1="6" x2="910" y2="6" stroke={trackColor} strokeWidth="2.5" strokeDasharray="6 6" />
              <line
                x1="90"
                y1="6"
                x2={90 + ((activeRun ? activeRun.progress : 0) / 100) * 820}
                y2="6"
                stroke={limeStroke}
                strokeWidth="3"
                strokeDasharray={running ? '8 5' : 'none'}
                className={running ? 'animate-dash-flow' : ''}
                style={{ transition: 'x2 500ms ease' }}
              />
            </svg>

            <div className="relative z-10 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {steps.map((st, idx) => {
                const Icon = STAGE_ICON[st.key] || Cpu;
                const isRun = st.status === 'running';
                const isDone = st.status === 'completed';
                const isFail = st.status === 'failed';
                const cleanLabel =
                  idx === 4
                    ? langUI === 'bn'
                      ? 'অটো স্কিল'
                      : 'Auto-Skills'
                    : langUI === 'bn'
                    ? st.bn
                    : st.label;

                return (
                  <div
                    key={st.key}
                    onClick={() => {
                      if (idx === 0 || idx === 1) {
                        setSelectedLogRunId(activeRun?.id || null);
                        setActiveModal('analysis_log');
                      } else if (idx === 4) {
                        setActiveModal('skills');
                      } else if (idx === 2 || idx === 3) {
                        setActiveModal('efficiency');
                      }
                    }}
                    title={langUI === 'bn' ? 'বিস্তারিত লগ দেখতে ক্লিক করুন' : 'Click to inspect details'}
                    className={`flex flex-col items-center rounded-2xl border px-2.5 py-3 text-center transition cursor-pointer hover:border-[#C8FF00]/60 ${
                      isRun
                        ? 'border-[#C8FF00] bg-[#C8FF00]/12 animate-node-blink shadow-lg'
                        : isDone
                        ? 'border-emerald-500/35 bg-[#0A0D14]'
                        : isFail
                        ? 'border-rose-500/50 bg-rose-500/10'
                        : 'border-slate-800 bg-[#0A0D14]/80'
                    }`}
                  >
                    <div
                      className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 transition ${
                        isRun
                          ? 'border-[#C8FF00] bg-[#C8FF00] text-slate-950 scale-110'
                          : isDone
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-400'
                          : isFail
                          ? 'border-rose-400 bg-rose-500/20 text-rose-400'
                          : 'border-slate-700 bg-[#10141F] text-slate-400'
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
                    <span className="mt-2 text-[11px] font-extrabold text-white">{cleanLabel}</span>
                    <span
                      className={`mt-1 rounded-full px-2 py-0.5 font-mono text-[9.5px] font-bold truncate max-w-full ${
                        isRun
                          ? 'bg-[#C8FF00]/20 text-[#C8FF00]'
                          : isDone
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-slate-800/80 text-slate-400'
                      }`}
                    >
                      {st.metric || (isRun ? 'Live...' : 'Ready')}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4 Clean Visual Metric Rings (Zero Text Clutter — Click Any Card for Modal!) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {/* Ring 0: Analysis Cycle Schedule Progress Circle (Last Analyzed + Next Auto-Run Date!) */}
            {(() => {
              const cyc = overview?.schedule_cycle;
              const cycPct = cyc ? cyc.progress_pct : 0;
              const cycCenter = cyc?.manual_only
                ? 'OFF'
                : cyc?.due_now
                ? 'NOW'
                : cyc && cyc.interval_days > 0
                ? `${Math.min(cyc.interval_days, cyc.elapsed_days)}/${cyc.interval_days}d`
                : '0/3d';
              const cycColor = cyc?.manual_only
                ? '#64748B'
                : cyc?.due_now
                ? '#F59E0B'
                : '#10B981';
              const remText = cyc?.manual_only
                ? langUI === 'bn'
                  ? 'শুধু ম্যানুয়াল মোড চালু'
                  : 'Manual mode only'
                : cyc?.due_now
                ? langUI === 'bn'
                  ? 'পরবর্তী অ্যানালাইসিসের সময় হয়ে গেছে'
                  : 'Next analysis is due now'
                : cyc
                ? langUI === 'bn'
                  ? `আর ${cyc.remaining_days} দিন ${cyc.remaining_hours} ঘণ্টা বাকি`
                  : `${cyc.remaining_days}d ${cyc.remaining_hours}h remaining`
                : '';

              return (
                <InfoTip
                  side="top"
                  block
                  title={langUI === 'bn' ? 'অ্যানালাইসিস সাইকেল ও পরবর্তী তারিখ' : 'Analysis Cycle & Next Run Date'}
                  text={
                    cyc
                      ? langUI === 'bn'
                        ? `শেষ অ্যানালাইসিস: ${cyc.last_run_date || 'এখনো হয়নি'}${cyc.last_time ? ` (${cyc.last_time})` : ''} · পরবর্তী: ${cyc.manual_only ? 'ম্যানুয়াল' : `${cyc.next_run_date} (${cyc.next_run_time})`} · ${remText}। সময় বদলাতে ক্লিক করুন।`
                        : `Last analyzed: ${cyc.last_run_date || 'Not yet'}${cyc.last_time ? ` (${cyc.last_time})` : ''} · Next: ${cyc.manual_only ? 'Manual' : `${cyc.next_run_date} at ${cyc.next_run_time}`} · ${remText}. Click to adjust.`
                      : 'Click to view analysis cycle schedule'
                  }
                >
                  <button
                    type="button"
                    onClick={() => setActiveModal('cycle')}
                    className="group flex w-full items-center gap-3.5 rounded-2xl border border-slate-800 bg-[#0A0D14] px-3.5 py-3 text-left transition hover:border-emerald-400/60 cursor-pointer"
                  >
                    <MiniRing percent={cycPct} color={cycColor} trackColor={trackColor} center={cycCenter} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-extrabold text-white">
                          {langUI === 'bn' ? 'অ্যানালাইসিস সাইকেল' : 'Analysis Cycle'}
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-500 group-hover:text-emerald-400" />
                      </div>
                      <div className="mt-1 space-y-0.5 font-mono text-[10px]">
                        <div className="truncate text-slate-400">
                          {langUI === 'bn' ? 'শেষ:' : 'Last:'}{' '}
                          <span className="font-bold text-white">
                            {cyc?.last_label || (langUI === 'bn' ? '—' : 'None')}
                          </span>
                        </div>
                        <div className="truncate text-slate-400">
                          {langUI === 'bn' ? 'পরবর্তী:' : 'Next:'}{' '}
                          <span className={`font-bold ${cyc?.due_now ? 'text-amber-400' : 'text-emerald-400'}`}>
                            {cyc?.manual_only
                              ? langUI === 'bn'
                                ? 'ম্যানুয়াল'
                                : 'Manual'
                              : cyc?.next_label
                              ? `${cyc.next_label} · ${cyc.next_run_time}`
                              : '—'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                </InfoTip>
              );
            })()}

            {/* Ring 1: Own vs Growing Brands Match */}
            <InfoTip
              side="top"
              block
              title={langUI === 'bn' ? 'গ্রোয়িং ব্র্যান্ডের সাথে তুলনা' : 'Growing Brands Benchmark'}
              text={
                langUI === 'bn'
                  ? 'আপনার চ্যানেলের গড় ভিউ বনাম ইন্ডাস্ট্রির গ্রোয়িং ব্র্যান্ডগুলোর গড় ভিউয়ের অনুপাত। ব্র্যান্ড লিস্ট এডিট করতে ক্লিক করুন।'
                  : 'Compares your channel average reach against tracked growing brands in your niche. Click to manage tracked brands.'
              }
            >
              <button
                type="button"
                onClick={() => setActiveModal('brands')}
                className="group flex w-full items-center gap-3.5 rounded-2xl border border-slate-800 bg-[#0A0D14] px-3.5 py-3 text-left transition hover:border-sky-400/60 cursor-pointer"
              >
                <MiniRing percent={gapScore} color="#38BDF8" trackColor={trackColor} center={`${gapScore}%`} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-xs font-extrabold text-white">
                      {langUI === 'bn' ? 'ব্র্যান্ডস ম্যাচ' : 'Brands Match'}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-500 group-hover:text-sky-400" />
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-mono text-[10.5px]">
                    <span className="text-[#C8FF00] font-bold">{fmtCompact(ownAvg)}</span>
                    <span className="text-slate-500">vs</span>
                    <span className="text-sky-400 font-bold">{fmtCompact(brandAvg)}</span>
                    <span className="text-slate-500">· {brands.length}</span>
                  </div>
                </div>
              </button>
            </InfoTip>

            {/* Ring 2: Auto-Learning Skills */}
            <InfoTip
              side="top"
              block
              title={langUI === 'bn' ? 'অটো-আপডেটেড AI স্কিলস' : 'Self-Updating AI Skills'}
              text={
                langUI === 'bn'
                  ? 'প্রতি অ্যানালাইসিসের পর AI নিজে থেকেই হুক ও স্ক্রিপ্টের নিয়ম উন্নত করে। হিস্ট্রি দেখতে বা ১ ক্লিকে Undo করতে ক্লিক করুন।'
                  : 'AI automatically refines hook and script rules after every growth cycle. Click to view version history or 1-click Undo.'
              }
            >
              <button
                type="button"
                onClick={() => setActiveModal('skills')}
                className="group flex w-full items-center gap-3.5 rounded-2xl border border-slate-800 bg-[#0A0D14] px-3.5 py-3 text-left transition hover:border-[#C8FF00]/60 cursor-pointer"
              >
                <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl border border-[#C8FF00]/35 bg-[#C8FF00]/12 text-[#C8FF00]">
                  <Layers className="h-4.5 w-4.5" />
                  <span className="mt-0.5 font-mono text-[10px] font-black">{evolutions.length}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-xs font-extrabold text-white">
                      {langUI === 'bn' ? 'অটো স্কিল' : 'Auto-Skills'}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-500 group-hover:text-[#C8FF00]" />
                  </div>
                  <div className="mt-1 truncate text-[11px] font-bold text-emerald-400">
                    {latestEvo
                      ? `${latestEvo.skill_name} · v${latestEvo.version_after}`
                      : langUI === 'bn'
                      ? 'রেডি'
                      : 'Ready'}
                  </div>
                </div>
              </button>
            </InfoTip>

            {/* Ring 3: Smart Cost Saver */}
            <InfoTip
              side="top"
              block
              title={langUI === 'bn' ? 'টোকেন ও খরচ সাশ্রয়' : 'Token & Cost Efficiency'}
              text={
                langUI === 'bn'
                  ? 'লোকাল ডাটা কম্প্রেশন ও ১-কল ব্যাচ AI ব্যবহার করে কত শতাংশ টোকেন খরচ বাঁচানো হয়েছে। বিস্তারিত দেখতে ক্লিক করুন।'
                  : 'Percentage of AI token cost saved via local 0-token compression & single-call batching. Click for breakdown.'
              }
            >
              <button
                type="button"
                onClick={() => setActiveModal('efficiency')}
                className="group flex w-full items-center gap-3.5 rounded-2xl border border-slate-800 bg-[#0A0D14] px-3.5 py-3 text-left transition hover:border-emerald-400/60 cursor-pointer"
              >
                <MiniRing percent={savedPct} color={limeStroke} trackColor={trackColor} center={`${savedPct}%`} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-xs font-extrabold text-white">
                      {langUI === 'bn' ? 'খরচ সাশ্রয়' : 'Cost Saver'}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-500 group-hover:text-emerald-400" />
                  </div>
                  <div className="mt-1 font-mono text-[11px] font-extrabold text-emerald-400">
                    ${(activeRun?.estimated_cost_usd || 0).toFixed(4)} / run
                  </div>
                </div>
              </button>
            </InfoTip>
          </div>

          {/* Ultra-Compact 1-Line Next-Up Strip (Full Queue & AI Insights Open Cleanly in Modals!) */}
          {(() => {
            const nextItem = pipeline?.queued?.[0];
            return (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <InfoTip
                    side="top"
                    title={langUI === 'bn' ? 'পরবর্তী অটো-ভিডিও সিরিয়াল' : 'Next Auto-Pilot Video'}
                    text={
                      langUI === 'bn'
                        ? 'অটো-পাইলট শিডিউল অনুযায়ী এই স্ক্রিপ্টটি সবার আগে ভিডিও হিসেবে রেন্ডার হবে। সিরিয়াল বদলাতে Queue বাটনে ক্লিক করুন।'
                        : 'This script is #1 in queue and will render next on Auto-Pilot. Click Queue to reorder or edit scripts.'
                    }
                  >
                    <span className="shrink-0 rounded-md bg-[#C8FF00] px-2 py-0.5 font-mono text-[10px] font-black text-slate-950 cursor-help">
                      #1 NEXT
                    </span>
                  </InfoTip>
                  <span className="truncate text-xs font-extrabold text-white">
                    {nextItem
                      ? nextItem.title
                      : langUI === 'bn'
                      ? 'নতুন স্ক্রিপ্টের জন্য Run Smart Analysis চাপুন'
                      : 'Run Smart Analysis to queue next videos'}
                  </span>
                  {nextItem?.estimated_generate_time && (
                    <span className="hidden sm:inline shrink-0 font-mono text-[10px] font-bold text-slate-400">
                      · {nextItem.estimated_generate_time}
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {nextItem && onCreateFromScript && (
                    <button
                      type="button"
                      onClick={() => onCreateFromScript(nextItem.topic, nextItem.hook || undefined)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#C8FF00]/15 px-2.5 py-1 text-[11px] font-extrabold text-[#C8FF00] hover:bg-[#C8FF00] hover:text-slate-950 cursor-pointer"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      {langUI === 'bn' ? 'বানান' : 'Create'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPipelineFocusId(nextItem?.id || null);
                      setActiveModal('pipeline');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#10141F] px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
                  >
                    <span>{langUI === 'bn' ? `সব (${pipeline?.queued_count ?? 0})` : `Queue (${pipeline?.queued_count ?? 0})`}</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* ================= MODAL 0: FULL AUTO-PILOT SCRIPT PIPELINE ================= */}
      <ScriptPipelineModal
        open={activeModal === 'pipeline'}
        onClose={() => setActiveModal(null)}
        pipeline={pipeline}
        langUI={langUI}
        reorderingId={reorderingId}
        initialFocusId={pipelineFocusId}
        onReorder={handleReorderPipeline}
        onDragReorder={handleDragReorderPipeline}
        onUpdateScript={handleUpdatePipelineScript}
        onDeleteScript={handleDeletePipelineScript}
        onCreateNow={onCreateFromScript}
        onOpenReel={onOpenReel}
      />

      {/* ================= MODAL 1: GROWING BRANDS WATCHLIST & BENCHMARK ================= */}
      <DetailModal
        open={activeModal === 'brands'}
        onClose={() => setActiveModal(null)}
        maxWidthClass="max-w-lg"
        badge="GROWING BRANDS BENCHMARK"
        title={langUI === 'bn' ? 'নিজস্ব বনাম গ্রোয়িং ব্র্যান্ডস' : 'Own Reach vs Growing Brands'}
        subtitle={
          langUI === 'bn'
            ? 'আপনার ইন্ডাস্ট্রির সফল ব্র্যান্ডগুলো এখানে যোগ করুন — প্রতি ৩ দিন পরপর এদের সেরা আইডিয়া বিশ্লেষণ হবে'
            : 'Track growing brands in your niche — analyzed alongside your own videos every 3 days'
        }
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-3">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-white">{langUI === 'bn' ? 'আপনার গড় ভিউ' : 'Your Avg Reach'}</span>
                <span className="font-mono text-[#C8FF00]">{ownAvg.toLocaleString()}</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div className="h-full rounded-full bg-[#C8FF00]" style={{ width: `${Math.max(10, Math.round((ownAvg / maxBench) * 100))}%` }} />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-white">{langUI === 'bn' ? 'গ্রোয়িং ব্র্যান্ডস ব্রেকআউট' : 'Growing Brands Breakout'}</span>
                <span className="font-mono text-sky-400">{brandAvg.toLocaleString()}</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div className="h-full rounded-full bg-sky-400" style={{ width: `${Math.max(10, Math.round((brandAvg / maxBench) * 100))}%` }} />
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold text-white">
                {langUI === 'bn' ? 'স্মার্ট অ্যানালাইসিস ফিল্টার রুলস' : 'Smart Analysis Filter Rules'}
              </span>
              <span className="rounded-full bg-[#C8FF00]/15 px-2 py-0.5 font-mono text-[9.5px] font-bold text-[#C8FF00]">
                {langUI === 'bn' ? 'প্রতিবার নতুন ডাটা' : 'Fresh Unseen Data'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-[10px] font-bold text-slate-400">
                  {langUI === 'bn' ? 'নিজের ন্যূনতম ভিউ' : 'Min Own Views'}
                </label>
                <select
                  value={minOwnViewsInput}
                  onChange={(e) => setMinOwnViewsInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#10141F] px-2 py-1.5 text-[11px] font-bold text-white focus:border-[#C8FF00] focus:outline-none cursor-pointer"
                >
                  <option value="1000">1,000+</option>
                  <option value="5000">5,000+ (Default)</option>
                  <option value="10000">10,000+</option>
                  <option value="25000">25,000+</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold text-slate-400">
                  {langUI === 'bn' ? 'সর্বোচ্চ ভিডিও বয়স' : 'Recent Window'}
                </label>
                <select
                  value={maxAgeDaysInput}
                  onChange={(e) => setMaxAgeDaysInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#10141F] px-2 py-1.5 text-[11px] font-bold text-white focus:border-[#C8FF00] focus:outline-none cursor-pointer"
                >
                  <option value="30">{langUI === 'bn' ? 'শেষ ৩০ দিন' : 'Last 30 Days'}</option>
                  <option value="90">{langUI === 'bn' ? 'শেষ ৯০ দিন' : 'Last 90 Days'}</option>
                  <option value="180">{langUI === 'bn' ? 'শেষ ৬ মাস' : 'Last 6 Months'}</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold text-slate-400">
                  {langUI === 'bn' ? 'টার্গেট মার্কেট' : 'Target Region'}
                </label>
                <select
                  value={targetRegionInput}
                  onChange={(e) => setTargetRegionInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#10141F] px-2 py-1.5 text-[11px] font-bold text-white focus:border-[#C8FF00] focus:outline-none cursor-pointer"
                >
                  <option value="AUTO">{langUI === 'bn' ? 'অটো (ব্র্যান্ড অনুযায়ী)' : 'Auto (From Brand)'}</option>
                  <option value="BD">Bangladesh (BD)</option>
                  <option value="IN">India (IN)</option>
                  <option value="PK">Pakistan (PK)</option>
                  <option value="AE">UAE (AE)</option>
                  <option value="US">USA (US)</option>
                  <option value="GB">UK (GB)</option>
                  <option value="GLOBAL">Global</option>
                </select>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[10px] text-slate-400">
                {langUI === 'bn'
                  ? 'কম ভিউয়ের নিজের ভিডিও ও পুরোনো বছরের ভিডিও অটো বাদ যাবে।'
                  : 'Skips low-view own reels & outdated multi-year videos automatically.'}
              </span>
              <button
                type="button"
                disabled={savingFilters}
                onClick={async () => {
                  setSavingFilters(true);
                  try {
                    await api.updateSettings({
                      analysis_min_own_views: minOwnViewsInput,
                      analysis_max_video_age_days: maxAgeDaysInput,
                      analysis_target_region: targetRegionInput === 'AUTO' ? '' : targetRegionInput,
                    });
                    await loadOverview();
                    swal.toast(
                      langUI === 'bn' ? 'অ্যানালাইসিস ফিল্টার রুলস সেভ হয়েছে ✓' : 'Analysis filter rules saved ✓',
                      'success'
                    );
                  } finally {
                    setSavingFilters(false);
                  }
                }}
                className="shrink-0 rounded-lg bg-[#C8FF00] px-3 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-[#d8ff40] disabled:opacity-60 cursor-pointer"
              >
                {savingFilters ? '...' : langUI === 'bn' ? 'রুলস সেভ' : 'Save Rules'}
              </button>
            </div>
          </div>

          <form onSubmit={handleAddBrand} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <input
              value={brandHandle}
              onChange={(e) => setBrandHandle(e.target.value)}
              placeholder="@BrandHandle"
              className="sm:col-span-5 rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
            />
            <input
              value={brandFocus}
              onChange={(e) => setBrandFocus(e.target.value)}
              placeholder={langUI === 'bn' ? 'টপিক / ফোকাস' : 'Topic / Niche focus'}
              className="sm:col-span-5 rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
            />
            <button
              type="submit"
              className="sm:col-span-2 inline-flex h-9 items-center justify-center gap-1 rounded-xl bg-[#C8FF00] px-3 text-xs font-extrabold text-slate-950 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>

          <div className="space-y-2">
            {brands.map((b) => (
              <div key={b.id} className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <TrendingUp className="h-4 w-4 text-sky-400" />
                  <div>
                    <div className="text-xs font-extrabold text-white">{b.handle}</div>
                    <div className="text-[10px] text-slate-400">{b.focus} · {b.platform}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveBrand(b.id)}
                  className="rounded-lg p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </DetailModal>

      {/* ================= MODAL 2: AUTO-LEARNING SKILL EVOLUTION HISTORY & UNDO ================= */}
      <DetailModal
        open={activeModal === 'skills'}
        onClose={() => setActiveModal(null)}
        maxWidthClass="max-w-xl"
        badge="SELF-LEARNING SKILLS"
        title={langUI === 'bn' ? 'অটো-লার্নিং স্কিল আপডেট হিস্ট্রি' : 'Auto-Learning Skill Updates'}
        subtitle={
          langUI === 'bn'
            ? 'ফলাফল দেখে সিস্টেম নিজেই স্কিল আপগ্রেড করে — পছন্দ না হলে যেকোনো সময় ১ ক্লিকে Undo করুন'
            : 'Skills evolve automatically from real results — undo any change in 1 click'
        }
      >
        {evolutions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0A0D14] py-10 text-center">
            <Layers className="mx-auto h-7 w-7 text-slate-500" />
            <p className="mt-2 text-xs text-slate-400">
              {langUI === 'bn' ? 'প্রথমবার অ্যানালাইসিস চালালেই অটো-স্কিল আপডেট এখানে দেখা যাবে।' : 'Run Smart Analysis to see automatic skill upgrades here.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {evolutions.map((ev) => (
              <div key={ev.id} className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase ${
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
                        ? 'RESTORED'
                        : `v${ev.version_before} → v${ev.version_after}`}
                    </span>
                    <span className="text-xs font-extrabold text-white">{ev.skill_name}</span>
                  </div>
                  {ev.applied ? (
                    <button
                      type="button"
                      disabled={rollingBackId === ev.id}
                      onClick={() => handleRollback(ev)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#10141F] px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:border-amber-400 hover:text-amber-300 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      {langUI === 'bn' ? 'আগের ভার্সন' : 'Undo'}
                    </button>
                  ) : null}
                </div>
                <p className="text-xs text-slate-200">{ev.new_instruction}</p>
                {ev.reason && <p className="text-[11px] text-slate-400">{ev.reason}</p>}
              </div>
            ))}
          </div>
        )}
      </DetailModal>

      {/* ================= MODAL 3: SMART COST SAVER DETAILS ================= */}
      <DetailModal
        open={activeModal === 'efficiency'}
        onClose={() => setActiveModal(null)}
        maxWidthClass="max-w-md"
        badge="SMART COST OPTIMIZATION"
        title={langUI === 'bn' ? 'স্মার্ট খরচ সাশ্রয় রিপোর্ট' : 'Smart Cost Optimization Report'}
        subtitle={
          langUI === 'bn'
            ? 'প্রতি ভিডিওর জন্য আলাদা কল না করে একবারেই সব ডেটা ফিল্টার করে বিশ্লেষণ করা হয়'
            : 'Pre-filters all data locally so AI runs in 1 single optimized call'
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3">
              <div className="text-[10px] font-bold uppercase text-slate-400">Saved vs Standard</div>
              <div className="mt-1 font-mono text-2xl font-black text-[#C8FF00]">{savedPct}%</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3">
              <div className="text-[10px] font-bold uppercase text-slate-400">Est. Cost / Run</div>
              <div className="mt-1 font-mono text-2xl font-black text-emerald-400">
                ${(activeRun?.estimated_cost_usd || 0).toFixed(4)}
              </div>
            </div>
          </div>
          {activeRun?.engine_used && (
            <div className="rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-xs flex justify-between">
              <span className="text-slate-400">Active Engine</span>
              <span className="font-mono font-bold text-sky-400">{activeRun.engine_used}</span>
            </div>
          )}
        </div>
      </DetailModal>

      {/* ================= MODAL 3B: ANALYSIS CYCLE SCHEDULE & PROGRESS RING ================= */}
      {(() => {
        const cyc = overview?.schedule_cycle;
        const cycPct = cyc ? cyc.progress_pct : 0;
        const cycColor = cyc?.manual_only ? '#64748B' : cyc?.due_now ? '#F59E0B' : '#10B981';
        const rBig = 42;
        const cBig = 2 * Math.PI * rBig;
        const offBig = cBig - (Math.min(100, Math.max(0, cycPct)) / 100) * cBig;

        return (
          <DetailModal
            open={activeModal === 'cycle'}
            onClose={() => setActiveModal(null)}
            maxWidthClass="max-w-md"
            badge="SMART ANALYSIS SCHEDULE"
            title={langUI === 'bn' ? 'অ্যানালাইসিস সাইকেল ও পরবর্তী সময়সূচি' : 'Analysis Cycle & Next Run Schedule'}
            subtitle={
              langUI === 'bn'
                ? 'শেষ কবে অ্যানালাইসিস হয়েছে এবং আবার কবে অটোমেটিক চলবে তা এখানে দেখুন ও পরিবর্তন করুন'
                : 'Track when your last analysis ran, when the next cycle triggers automatically, and adjust the interval'
            }
          >
            <div className="space-y-4">
              {/* Large Visual Progress Circle Banner */}
              <div className="flex items-center gap-4 rounded-2xl border border-slate-800 bg-[#0A0D14] p-4">
                <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                  <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
                    <circle cx="48" cy="48" r={rBig} fill="none" stroke={trackColor} strokeWidth="7" />
                    <circle
                      cx="48"
                      cy="48"
                      r={rBig}
                      fill="none"
                      stroke={cycColor}
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={cBig}
                      strokeDashoffset={offBig}
                      style={{ transition: 'stroke-dashoffset 650ms ease' }}
                    />
                  </svg>
                  <div className="absolute text-center">
                    <div className="font-mono text-base font-black text-white">
                      {cyc?.manual_only ? 'OFF' : `${cycPct}%`}
                    </div>
                    <div className="font-mono text-[9px] font-bold text-slate-400">
                      {cyc?.manual_only
                        ? 'Manual'
                        : cyc
                        ? `${Math.min(cyc.interval_days, cyc.elapsed_days)}/${cyc.interval_days}d`
                        : '0/3d'}
                    </div>
                  </div>
                </div>

                <div className="min-w-0 flex-1 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#10141F] px-3 py-2">
                    <span className="text-slate-400">{langUI === 'bn' ? 'শেষ অ্যানালাইসিস' : 'Last Analyzed'}</span>
                    <span className="font-mono font-extrabold text-white">
                      {cyc?.last_run_date ? `${cyc.last_run_date} · ${cyc.last_time}` : langUI === 'bn' ? 'এখনো হয়নি' : 'Not yet'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#10141F] px-3 py-2">
                    <span className="text-slate-400">{langUI === 'bn' ? 'পরবর্তী অটো-রান' : 'Next Auto-Run'}</span>
                    <span className={`font-mono font-extrabold ${cyc?.due_now ? 'text-amber-400' : 'text-emerald-400'}`}>
                      {cyc?.manual_only
                        ? langUI === 'bn'
                          ? 'শুধু ম্যানুয়াল'
                          : 'Manual Only'
                        : cyc?.next_run_date
                        ? `${cyc.next_run_date} · ${cyc.next_run_time}`
                        : '—'}
                    </span>
                  </div>
                  {cyc && !cyc.manual_only && (
                    <div className="flex items-center justify-between px-1 text-[11px] font-semibold">
                      <span className="text-slate-400">
                        {cyc.due_now
                          ? langUI === 'bn'
                            ? 'সময় পূর্ণ হয়েছে — যেকোনো সময় রান হবে'
                            : 'Cycle complete — ready to run'
                          : langUI === 'bn'
                          ? `বাকি: ${cyc.remaining_days} দিন ${cyc.remaining_hours} ঘণ্টা`
                          : `Remaining: ${cyc.remaining_days}d ${cyc.remaining_hours}h`}
                      </span>
                      <span className="font-mono text-[#C8FF00]">
                        {cyc.planned_scripts} {langUI === 'bn' ? 'স্ক্রিপ্ট/রান' : 'scripts/run'}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Quick Schedule Editor */}
              <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-3.5 space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[10px] font-bold text-slate-400">
                      {langUI === 'bn' ? 'কত দিন পরপর চলবে' : 'Run Interval'}
                    </label>
                    <select
                      value={cycleIntervalInput}
                      onChange={(e) => setCycleIntervalInput(e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-[#10141F] px-2.5 py-2 text-xs font-bold text-white focus:border-[#C8FF00] focus:outline-none cursor-pointer"
                    >
                      <option value="1">{langUI === 'bn' ? 'প্রতিদিন (১ দিন)' : 'Every 1 Day'}</option>
                      <option value="2">{langUI === 'bn' ? 'প্রতি ২ দিন' : 'Every 2 Days'}</option>
                      <option value="3">{langUI === 'bn' ? 'প্রতি ৩ দিন (Rec)' : 'Every 3 Days (Rec)'}</option>
                      <option value="5">{langUI === 'bn' ? 'প্রতি ৫ দিন' : 'Every 5 Days'}</option>
                      <option value="7">{langUI === 'bn' ? 'প্রতি ৭ দিন' : 'Every 7 Days'}</option>
                      <option value="0">{langUI === 'bn' ? 'শুধু ম্যানুয়াল' : 'Manual Only'}</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-bold text-slate-400">
                      {langUI === 'bn' ? 'অটো-রান সময়' : 'Auto-Run Time'}
                    </label>
                    <input
                      type="time"
                      disabled={cycleIntervalInput === '0'}
                      value={cycleTimeInput}
                      onChange={(e) => setCycleTimeInput(e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-[#10141F] px-2.5 py-2 text-xs font-bold text-white disabled:opacity-40 focus:border-[#C8FF00] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={savingCycle}
                    onClick={async () => {
                      setSavingCycle(true);
                      try {
                        await api.updateSettings({
                          growth_analysis_interval_days: cycleIntervalInput,
                          growth_analysis_time: cycleTimeInput,
                        });
                        await loadOverview();
                        swal.toast(
                          langUI === 'bn' ? 'অ্যানালাইসিস শিডিউল আপডেট হয়েছে ✓' : 'Analysis schedule updated ✓',
                          'success'
                        );
                      } finally {
                        setSavingCycle(false);
                      }
                    }}
                    className="rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] disabled:opacity-60 cursor-pointer"
                  >
                    {savingCycle ? '...' : langUI === 'bn' ? 'শিডিউল সেভ করুন' : 'Save Schedule'}
                  </button>
                </div>
              </div>
            </div>
          </DetailModal>
        );
      })()}

      {/* ================= MODAL 4: TRANSPARENT ANALYSIS LOG (GENERATED SCRIPTS + PIPELINE ORDER + SOURCES) ================= */}
      {(() => {
        const recentRuns = overview?.recent_runs || (activeRun ? [activeRun] : []);
        const logRun =
          recentRuns.find((r) => r.id === selectedLogRunId) || activeRun || recentRuns[0] || null;
        const logSum = (logRun?.summary || {}) as Record<string, any>;
        const generatedScripts: GeneratedScriptItem[] = Array.isArray(logSum.generated_scripts)
          ? logSum.generated_scripts
          : [];
        const ownAnalyzed: Array<Record<string, any>> = Array.isArray(logSum.analyzed_own_reels)
          ? logSum.analyzed_own_reels
          : Array.isArray(logSum.own_top_hits)
          ? logSum.own_top_hits.map((h: any, idx: number) => ({
              id: idx + 1,
              title: h.t || 'Own Video',
              hook: h.h || '',
              style: h.s || '',
              views: h.v || 0,
              eng_pct: h.eng || 0,
              priority: 'top_performer',
              reason: 'Selected top-performing video',
            }))
          : [];
        const brandPostsAnalyzed: Array<Record<string, any>> = Array.isArray(logSum.analyzed_brand_posts)
          ? logSum.analyzed_brand_posts
          : Array.isArray(logSum.top_brand_outliers)
          ? logSum.top_brand_outliers.map((b: any) => ({
              channel: b.ch || '@creator',
              title: b.t || '',
              views: b.v || 0,
              multiplier: b.x || 1,
              platform: 'YouTube Shorts',
              extracted_hook: '',
            }))
          : [];
        const trackedList: Array<Record<string, any>> = Array.isArray(logSum.analyzed_brands_list)
          ? logSum.analyzed_brands_list
          : brands;
        const liveQueue = pipeline?.queued || [];
        const runTopicIds = new Set(
          generatedScripts.map((s) => s.topic_id).filter((id): id is number => typeof id === 'number')
        );

        return (
          <DetailModal
            open={activeModal === 'analysis_log'}
            onClose={() => setActiveModal(null)}
            maxWidthClass="max-w-5xl"
            badge="TRANSPARENT ANALYSIS LOG"
            title={
              langUI === 'bn'
                ? 'গ্রোথ অ্যানালাইসিস লগ (জেনারেটেড স্ক্রিপ্ট, পাইপলাইন ও সোর্স)'
                : 'Growth Analysis Log (Generated Scripts, Pipeline Order & Sources)'
            }
            subtitle={
              langUI === 'bn'
                ? 'যেকোনো দিনের অ্যানালাইসিসে কী কী স্ক্রিপ্ট, টাইটেল ও হুক তৈরি হয়েছে, পাইপলাইনে কোনটার পর কোনটা আছে এবং কোন সোর্স ব্যবহার হয়েছে তা ওয়ান-বাই-ওয়ান দেখুন।'
                : 'Inspect every script, title & hook generated by any day’s analysis, their exact pipeline sequence, and the source resources analyzed.'
            }
          >
            <div className="space-y-4">
              {/* Recent Runs / Dates Switcher + Section Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {recentRuns.length === 0 ? (
                    <span className="text-xs text-slate-400">
                      {langUI === 'bn' ? 'এখনো কোনো অ্যানালাইসিস রান নেই' : 'No analysis runs yet'}
                    </span>
                  ) : (
                    recentRuns.slice(0, 8).map((r) => {
                      const sel = logRun?.id === r.id;
                      const scCnt = Array.isArray((r.summary as any)?.generated_scripts)
                        ? (r.summary as any).generated_scripts.length
                        : Number((r.summary as any)?.added_topics || 0);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setSelectedLogRunId(r.id)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                            sel
                              ? 'border-[#C8FF00] bg-[#C8FF00]/15 text-[#C8FF00]'
                              : 'border-slate-800 bg-[#10141F] text-slate-400 hover:text-white'
                          }`}
                        >
                          <span>Run #{r.id}</span>
                          <span className="font-mono opacity-80">{(r.created_at || '').slice(0, 10)}</span>
                          {scCnt > 0 && (
                            <span
                              className={`rounded px-1 py-0.2 font-mono text-[9.5px] font-black ${
                                sel ? 'bg-[#C8FF00] text-slate-950' : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {scCnt}
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-slate-800 bg-[#10141F] p-0.5 text-[10.5px]">
                    {(
                      [
                        { id: 'all', en: 'All', bn: 'সব' },
                        { id: 'scripts', en: `Scripts (${generatedScripts.length})`, bn: `স্ক্রিপ্ট (${generatedScripts.length})` },
                        { id: 'sources', en: 'Sources', bn: 'সোর্স' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setLogSection(t.id)}
                        className={`rounded-md px-2.5 py-1 font-bold transition cursor-pointer ${
                          logSection === t.id
                            ? 'bg-[#C8FF00] text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {langUI === 'bn' ? t.bn : t.en}
                      </button>
                    ))}
                  </div>
                  {logRun?.engine_used && (
                    <span className="font-mono text-[10px] font-bold text-sky-400">
                      {logRun.engine_used}
                    </span>
                  )}
                </div>
              </div>

              {/* ================= SECTION A: GENERATED SCRIPTS, TITLES & HOOKS (ONE-BY-ONE) ================= */}
              {(logSection === 'all' || logSection === 'scripts') && (
                <div className="rounded-2xl border border-[#C8FF00]/30 bg-[#0A0D14] p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#C8FF00]/15 text-[#C8FF00]">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="text-xs font-extrabold text-white">
                          {langUI === 'bn'
                            ? `এই অ্যানালাইসিসে তৈরি স্ক্রিপ্ট, টাইটেল ও হুক (${generatedScripts.length}টি · ওয়ান বাই ওয়ান)`
                            : `Scripts, Titles & Hooks Generated in This Analysis (${generatedScripts.length} · One-by-One)`}
                        </div>
                        <div className="text-[10.5px] text-slate-400">
                          {langUI === 'bn'
                            ? 'প্রতিটি স্ক্রিপ্টের টাইটেল, ২-সেকেন্ড হুক, ধাপে ধাপে স্ক্রিপ্ট এবং বর্তমানে পাইপলাইনে কত নম্বরে আছে তা এখানে দেখুন'
                            : 'Each generated title, opening hook, step-by-step script outline, and its live position in the Auto-Pilot queue'}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setPipelineFocusId(null);
                        setActiveModal('pipeline');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#C8FF00]/45 bg-[#C8FF00]/12 px-3 py-1.5 text-[11px] font-extrabold text-[#C8FF00] hover:bg-[#C8FF00] hover:text-slate-950 cursor-pointer"
                    >
                      <ListOrdered className="h-3.5 w-3.5" />
                      {langUI === 'bn'
                        ? `পূর্ণ পাইপলাইন দেখুন (${liveQueue.length})`
                        : `Full Pipeline (${liveQueue.length})`}
                    </button>
                  </div>

                  {generatedScripts.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-800 bg-[#10141F]/60 p-5 text-center text-xs text-slate-400">
                      {langUI === 'bn'
                        ? 'এই রানে কোনো নতুন স্ক্রিপ্ট লগ করা নেই — নতুন স্মার্ট অ্যানালাইসিস চালালে স্ক্রিপ্ট, টাইটেল ও হুক এখানে ওয়ান-বাই-ওয়ান দেখা যাবে।'
                        : 'No generated scripts recorded for this run yet — run Smart Analysis to generate and inspect scripts one by one.'}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {generatedScripts.map((sc, idx) => {
                        const isLast = idx === generatedScripts.length - 1;
                        const isQueued = sc.pipeline_status === 'queued';
                        const isMade = sc.pipeline_status === 'made';
                        const beats = Array.isArray(sc.script_beats) ? sc.script_beats : [];

                        return (
                          <div key={`${sc.order}-${idx}`} className="flex gap-3">
                            {/* Vertical 1-by-1 Connector */}
                            <div className="flex flex-col items-center pt-1">
                              <div
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 font-mono text-xs font-black ${
                                  isQueued && sc.pipeline_position === 1
                                    ? 'border-[#C8FF00] bg-[#C8FF00] text-slate-950'
                                    : isMade
                                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-400'
                                    : 'border-sky-400/60 bg-sky-500/15 text-sky-300'
                                }`}
                              >
                                {sc.order}
                              </div>
                              {!isLast && (
                                <div className="my-1 flex flex-1 flex-col items-center">
                                  <div className="w-0.5 flex-1 bg-slate-800" />
                                  <ArrowDown className="h-3 w-3 -mt-1 text-slate-600" />
                                </div>
                              )}
                            </div>

                            {/* Script Detail Card */}
                            <div className="flex-1 rounded-2xl border border-slate-800 bg-[#10141F] p-3.5 space-y-2.5">
                              {/* Top Status & Pipeline Order Row */}
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {isQueued && sc.pipeline_position ? (
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                                        sc.pipeline_position === 1
                                          ? 'bg-[#C8FF00] text-slate-950'
                                          : 'border border-[#C8FF00]/40 bg-[#C8FF00]/15 text-[#C8FF00]'
                                      }`}
                                    >
                                      <ListOrdered className="h-3 w-3" />
                                      {langUI === 'bn'
                                        ? `পাইপলাইনে #${sc.pipeline_position}${sc.pipeline_position === 1 ? ' · পরবর্তী' : ''}`
                                        : `Pipeline #${sc.pipeline_position}${sc.pipeline_position === 1 ? ' · Next Up' : ''}`}
                                    </span>
                                  ) : isMade ? (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-400">
                                      <CheckCircle2 className="h-3 w-3" />
                                      {sc.linked_reel
                                        ? `Video Created · Reel #${sc.linked_reel.id}`
                                        : langUI === 'bn'
                                        ? 'ভিডিও তৈরি হয়ে গেছে'
                                        : 'Video Created'}
                                    </span>
                                  ) : (
                                    <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-400">
                                      {langUI === 'bn' ? 'আর্কাইভড' : 'Archived'}
                                    </span>
                                  )}

                                  {isQueued && sc.estimated_date && (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-400">
                                      <CalendarClock className="h-3 w-3" />
                                      {sc.estimated_date} · {sc.estimated_generate_time || '06:00'}
                                    </span>
                                  )}

                                  {sc.cta_keyword && (
                                    <span className="rounded-md bg-[#0A0D14] px-2 py-0.5 font-mono text-[9.5px] font-bold text-slate-300">
                                      CTA: {sc.cta_keyword}
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5">
                                  {isMade && sc.linked_reel && onOpenReel && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveModal(null);
                                        onOpenReel(sc.linked_reel!.id);
                                      }}
                                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/12 px-2.5 py-1 text-[10.5px] font-bold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                                    >
                                      <ExternalLink className="h-3 w-3" />
                                      {langUI === 'bn' ? 'ভিডিও দেখুন' : 'Open Video'}
                                    </button>
                                  )}
                                  {!isMade && onCreateFromScript && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveModal(null);
                                        onCreateFromScript(sc.topic || sc.title, sc.hook || undefined);
                                      }}
                                      className="inline-flex items-center gap-1 rounded-lg bg-[#C8FF00] px-2.5 py-1 text-[10.5px] font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                                    >
                                      <Play className="h-2.5 w-2.5 fill-slate-950" />
                                      {langUI === 'bn' ? 'এখনই বানান' : 'Create Now'}
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Title */}
                              <div>
                                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                  {langUI === 'bn' ? 'টাইটেল' : 'Title'}
                                </div>
                                <div className="mt-0.5 text-sm font-extrabold text-white">
                                  {sc.title || sc.topic}
                                </div>
                                {sc.topic && sc.title && sc.topic !== sc.title && (
                                  <div className="mt-0.5 text-[11px] text-slate-400">{sc.topic}</div>
                                )}
                              </div>

                              {/* Hook */}
                              {sc.hook && (
                                <div className="rounded-xl border border-[#C8FF00]/25 bg-[#C8FF00]/8 px-3 py-2">
                                  <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase text-[#C8FF00]">
                                    <Flame className="h-3 w-3" />
                                    {langUI === 'bn' ? 'ওপেনিং হুক' : 'Opening Hook'}
                                  </div>
                                  <div className="mt-0.5 text-xs font-semibold text-white">
                                    “{sc.hook}”
                                  </div>
                                </div>
                              )}

                              {/* One-by-One Script Beats */}
                              {beats.length > 0 && (
                                <div className="space-y-1.5 pt-0.5">
                                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                    {langUI === 'bn' ? 'স্ক্রিপ্ট (ধাপে ধাপে)' : 'Script Breakdown (One-by-One)'}
                                  </div>
                                  <div className="grid grid-cols-1 gap-1.5">
                                    {beats.map((b, bIdx) => (
                                      <div
                                        key={bIdx}
                                        className="flex items-start gap-2 rounded-lg border border-slate-800/80 bg-[#0A0D14] px-2.5 py-1.5 text-[11.5px] text-slate-200"
                                      >
                                        <span className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded bg-[#C8FF00]/15 font-mono text-[9.5px] font-black text-[#C8FF00]">
                                          {String(bIdx + 1).padStart(2, '0')}
                                        </span>
                                        <span className="leading-snug">{b}</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* VISUAL PIPELINE SEQUENCE CHAIN: WHICH SCRIPT COMES AFTER WHICH */}
                  {liveQueue.length > 0 && (
                    <div className="rounded-xl border border-slate-800 bg-[#10141F] p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-white">
                          <ListOrdered className="h-3.5 w-3.5 text-[#C8FF00]" />
                          {langUI === 'bn'
                            ? 'পাইপলাইনে কোনটার পর কোনটা আছে (অটো-ভিডিও সিরিয়াল)'
                            : 'Live Pipeline Sequence (Which Script Runs Next)'}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {langUI === 'bn'
                            ? 'হাইলাইট করা কার্ডগুলো এই রানের স্ক্রিপ্ট'
                            : 'Highlighted cards are from this analysis run'}
                        </span>
                      </div>

                      <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
                        {liveQueue.slice(0, 6).map((q, qIdx) => {
                          const fromThisRun =
                            (logRun && q.source_run_id === logRun.id) || runTopicIds.has(q.id);
                          return (
                            <React.Fragment key={q.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setPipelineFocusId(q.id);
                                  setActiveModal('pipeline');
                                }}
                                className={`flex w-44 shrink-0 flex-col justify-between rounded-xl border p-2.5 text-left transition cursor-pointer ${
                                  fromThisRun
                                    ? 'border-[#C8FF00]/65 bg-[#C8FF00]/10 hover:border-[#C8FF00]'
                                    : 'border-slate-800 bg-[#0A0D14] hover:border-slate-700'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span
                                    className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-black ${
                                      q.position === 1
                                        ? 'bg-[#C8FF00] text-slate-950'
                                        : 'bg-slate-800 text-slate-200'
                                    }`}
                                  >
                                    #{q.position}
                                  </span>
                                  <span className="font-mono text-[9px] text-slate-400">
                                    {q.estimated_date ? q.estimated_date.slice(5) : ''} {q.estimated_generate_time}
                                  </span>
                                </div>
                                <div className="mt-1.5 line-clamp-2 text-[11px] font-bold text-white leading-snug">
                                  {q.title}
                                </div>
                                <div className="mt-1 text-[9.5px] font-semibold text-sky-400 truncate">
                                  {q.source_badge}
                                </div>
                              </button>
                              {qIdx < Math.min(liveQueue.length, 6) - 1 && (
                                <div className="flex items-center text-[#C8FF00]/60">
                                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                                </div>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ================= SECTION B: SOURCE RESOURCES USED FOR ANALYSIS ================= */}
              {(logSection === 'all' || logSection === 'sources') && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {/* BLOCK 1: OWN PRIORITIZED CONTENT */}
                  <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                        <Award className="h-4 w-4 text-[#C8FF00]" />
                        <span>
                          {langUI === 'bn'
                            ? `নিজের যে কন্টেন্টগুলোতে গুরুত্ব দেওয়া হয়েছে (${ownAnalyzed.length})`
                            : `Your Prioritized Videos (${ownAnalyzed.length})`}
                        </span>
                      </div>
                      <span className="rounded-full bg-[#10141F] px-2 py-0.5 font-mono text-[10px] font-bold text-slate-300">
                        ≥ {fmtCompact(Number(logSum.own_min_views_threshold || overview?.analysis_filters?.min_own_views || 5000))} min
                      </span>
                    </div>

                    {ownAnalyzed.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-800 bg-[#10141F]/60 p-4 text-center space-y-1.5">
                        <div className="text-xs font-bold text-amber-300">
                          {langUI === 'bn'
                            ? `নিজের কোনো ভিডিও এখনো ${Number(logSum.own_min_views_threshold || 5000).toLocaleString()}+ ভিউ পার করেনি`
                            : `No own videos reached ${Number(logSum.own_min_views_threshold || 5000).toLocaleString()}+ views yet`}
                        </div>
                        <p className="text-[11px] text-slate-400">
                          {langUI === 'bn'
                            ? 'কম ভিউয়ের ভিডিও অ্যানালাইসিস না করে ১০০% ফোকাস আপনার রিজিয়নের গ্রোয়িং ব্র্যান্ডের নতুন ভিডিওগুলোতে দেওয়া হয়েছে।'
                            : logSum.own_skipped_reason ||
                              'Low-view early videos are skipped so 100% of learning comes from fresh regional growing brands.'}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                        {ownAnalyzed.map((item, idx) => {
                          const isTop = item.priority === 'top_performer';
                          const isLow = item.priority === 'needs_improvement';
                          return (
                            <div
                              key={`${item.id}-${idx}`}
                              className="rounded-xl border border-slate-800 bg-[#10141F] p-3 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                    isTop
                                      ? 'bg-emerald-500/15 text-emerald-400'
                                      : isLow
                                      ? 'bg-amber-500/15 text-amber-300'
                                      : 'bg-sky-500/15 text-sky-400'
                                  }`}
                                >
                                  {isTop
                                    ? langUI === 'bn'
                                      ? 'সেরা পারফর্মার'
                                      : 'TOP PRIORITY'
                                    : isLow
                                    ? langUI === 'bn'
                                      ? 'উন্নতির সুযোগ'
                                      : 'IMPROVE NEXT'
                                    : langUI === 'bn'
                                    ? 'বেসলাইন রিল'
                                    : 'BASELINE'}
                                </span>
                                <span className="font-mono text-[11px] font-bold text-[#C8FF00]">
                                  {fmtCompact(Number(item.views || 0))} views · {item.eng_pct || 0}% eng
                                </span>
                              </div>
                              <div className="text-xs font-extrabold text-white">
                                #{item.id} · {item.title}
                              </div>
                              {item.hook && (
                                <div className="text-[11px] text-slate-300 line-clamp-2">
                                  Hook: “{item.hook}”
                                </div>
                              )}
                              {item.reason && (
                                <div className="text-[10.5px] text-slate-400">{item.reason}</div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* BLOCK 2: GROWING BRANDS CONTENT ANALYZED */}
                  <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                        <Globe className="h-4 w-4 text-sky-400" />
                        <span>
                          {langUI === 'bn'
                            ? `যে গ্রোয়িং ব্র্যান্ডের কন্টেন্ট বিশ্লেষণ হয়েছে (${brandPostsAnalyzed.length})`
                            : `Growing Brand Content Analyzed (${brandPostsAnalyzed.length})`}
                        </span>
                      </div>
                      <span className="rounded-full bg-[#10141F] px-2 py-0.5 font-mono text-[10px] font-bold text-sky-400">
                        {logSum.target_region || overview?.analysis_filters?.target_region || 'BD'} · ≤{logSum.max_video_age_days || overview?.analysis_filters?.max_video_age_days || 90}d · {trackedList.length} brands
                      </span>
                    </div>

                    {trackedList.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {trackedList.map((b: any, i: number) => (
                          <span
                            key={i}
                            className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-[10px] font-bold text-sky-300"
                          >
                            {b.handle} {b.focus ? `· ${b.focus}` : ''}
                          </span>
                        ))}
                      </div>
                    )}

                    {brandPostsAnalyzed.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-400">
                        {langUI === 'bn'
                          ? 'এই রানে কোনো গ্রোয়িং ব্র্যান্ডের ব্রেকআউট পোস্ট ছিল না — নতুন অ্যানালাইসিস চালান।'
                          : 'No growing brand posts logged for this run yet — click Run Smart Analysis.'}
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                        {brandPostsAnalyzed.map((bp, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-slate-800 bg-[#10141F] p-3 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-extrabold text-sky-400 truncate">
                                {bp.channel}
                              </span>
                              <span className="shrink-0 rounded-md bg-[#C8FF00]/15 px-2 py-0.5 font-mono text-[10px] font-black text-[#C8FF00]">
                                {bp.multiplier}× · {fmtCompact(Number(bp.views || 0))} views
                              </span>
                            </div>
                            <div className="text-xs font-bold text-white">{bp.title}</div>
                            {bp.extracted_hook && (
                              <div className="text-[11px] text-slate-300 line-clamp-2">
                                Hook: “{bp.extracted_hook}”
                              </div>
                            )}
                            <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                              <span>
                                {bp.platform || 'YouTube Shorts'}
                                {bp.published_at ? ` · ${bp.published_at}` : ''}
                                {typeof bp.age_days === 'number' ? ` (${bp.age_days}d ago)` : ''}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {bp.fresh_unseen && (
                                  <span className="rounded bg-[#C8FF00]/15 px-1.5 py-0.2 font-bold text-[#C8FF00]">
                                    Fresh New
                                  </span>
                                )}
                                {bp.live_scanned && (
                                  <span className="font-bold text-emerald-400">Live Scanned ✓</span>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Generated Insight & Lesson Summary */}
              {(logSum.own_vs_brand_insight || logSum.lesson) && (
                <div className="rounded-2xl border border-[#C8FF00]/25 bg-[#C8FF00]/8 p-3.5 space-y-1.5 text-xs">
                  {logSum.own_vs_brand_insight && (
                    <div className="font-bold text-white">{logSum.own_vs_brand_insight}</div>
                  )}
                  {logSum.lesson && (
                    <div className="text-[11px] text-slate-300">
                      <strong className="text-emerald-400">Saved Lesson:</strong> {logSum.lesson}
                    </div>
                  )}
                </div>
              )}
            </div>
          </DetailModal>
        );
      })()}
    </>
  );
};

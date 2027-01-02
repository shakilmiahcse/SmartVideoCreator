import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  CopyPlus,
  ExternalLink,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
  Terminal,
  Workflow,
  Wrench,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import type { SchedulerRunItem, SystemWorkflowNode, SystemWorkflowResponse, TabKey, WorkflowExecution } from '../types';
import { ActivityAuditPanel } from './ui/ActivityAuditPanel';
import { WorkflowNodeCanvas } from './ui/WorkflowNodeCanvas';
import { useSwal } from './ui/SweetAlert';

interface Props {
  theme: 'dark' | 'light';
  langUI: 'en' | 'bn';
  onOpenReel: (reelId: number) => void;
  onNavigate: (tab: TabKey) => void;
  onRefreshAll: () => void;
}

// Ultra-compact 6-node 24/7 Master Workflow coordinates (2 rows of 3) inside viewBox="0 0 660 132"
const SYS_W = 166;
const SYS_H = 44;
const SYS_POS = [
  { x: 24, y: 12 },   // 01 Daily Viral Scan
  { x: 247, y: 12 },  // 02 Auto-Pilot Reels
  { x: 470, y: 12 },  // 03 Telegram Remote
  { x: 470, y: 76 },  // 04 Peak Auto-Publish
  { x: 247, y: 76 },  // 05 +3d Growth Loop
  { x: 24, y: 76 },   // 06 Auto DB Backup
];

const JOB_LABELS: Record<string, { en: string; bn: string }> = {
  daily_research: { en: 'Daily Viral Scan', bn: 'দৈনিক ভাইরাল স্ক্যান' },
  daily_autopilot: { en: 'Auto-Pilot Video', bn: 'অটো-পাইলট ভিডিও' },
  autopilot_slot: { en: 'Auto-Pilot Slot', bn: 'অটো-পাইলট স্লট' },
  telegram_sync: { en: 'Telegram Remote Sync', bn: 'টেলিগ্রাম রিমোট সিঙ্ক' },
  peak_publish: { en: 'Scheduled Auto-Publish', bn: 'শিডিউল অটো-পাবলিশ' },
  publish_due_reels: { en: 'Scheduled Auto-Publish', bn: 'শিডিউল অটো-পাবলিশ' },
  growth_3day_loop: { en: 'Smart Growth Loop', bn: 'স্মার্ট গ্রোথ লুপ' },
  growth_analysis: { en: 'Smart Growth Analysis', bn: 'স্মার্ট গ্রোথ অ্যানালাইসিস' },
  db_backup: { en: 'Auto DB Backup', bn: 'অটো ডেটাবেজ ব্যাকআপ' },
  daily_backup: { en: 'Auto DB Backup', bn: 'অটো ডেটাবেজ ব্যাকআপ' },
  daily_publish_digest: { en: 'Telegram Daily Report', bn: 'টেলিগ্রাম দৈনিক রিপোর্ট' },
};

const STEP_LABELS: Record<string, { en: string; bn: string }> = {
  strategy_lock: { en: 'Topic & Hook', bn: 'টপিক ও হুক' },
  script_writer: { en: 'Script Writer', bn: 'স্ক্রিপ্ট রাইটার' },
  fact_check: { en: 'Fact-Check QA', bn: 'ফ্যাক্ট-চেক QA' },
  voice_tts: { en: 'Voice & Timing', bn: 'ভয়েস ও টাইমিং' },
  visual_render: { en: 'Scene Visuals', bn: 'সিন ভিজুয়াল' },
  frame_qa: { en: 'Visual QA', bn: 'ভিজুয়াল QA' },
  ffmpeg_render: { en: 'Video & BGM', bn: 'ভিডিও ও মিউজিক' },
  awaiting_approval: { en: 'Approve & Post', bn: 'অ্যাপ্রুভ ও পোস্ট' },
};

function humanExecStatus(status: string, langUI: 'en' | 'bn'): string {
  const map: Record<string, { en: string; bn: string }> = {
    queued: { en: 'Queued', bn: 'কিউতে আছে' },
    running: { en: 'Creating Video', bn: 'ভিডিও তৈরি হচ্ছে' },
    ready_for_approval: { en: 'Ready to Post', bn: 'অ্যাপ্রুভালের জন্য প্রস্তুত' },
    published: { en: 'Scheduled / Live', bn: 'শিডিউল / লাইভ' },
    rejected: { en: 'Declined', bn: 'বাতিল' },
    failed: { en: 'Failed', bn: 'ব্যর্থ' },
  };
  return map[status]?.[langUI] || status.replace(/_/g, ' ');
}

function humanStepName(step: string, langUI: 'en' | 'bn'): string {
  return STEP_LABELS[step]?.[langUI] || step.replace(/_/g, ' ');
}

function humanJobName(job: string, langUI: 'en' | 'bn'): string {
  if (JOB_LABELS[job]) return JOB_LABELS[job][langUI];
  for (const [k, v] of Object.entries(JOB_LABELS)) {
    if (job.startsWith(k)) return v[langUI];
  }
  return job.replace(/_/g, ' ');
}

export const ExecutionsView: React.FC<Props> = ({
  theme,
  langUI,
  onOpenReel,
  onNavigate,
  onRefreshAll,
}) => {
  const swal = useSwal();
  const isLight = theme === 'light';
  const [subView, setSubView] = useState<'workflows' | 'system' | 'audit'>('workflows');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSynced, setLastSynced] = useState('');

  const [executions, setExecutions] = useState<WorkflowExecution[]>([]);
  const [schedRuns, setSchedRuns] = useState<SchedulerRunItem[]>([]);
  const [summary, setSummary] = useState({ total: 0, success: 0, failed: 0, running: 0 });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [retryingId, setRetryingId] = useState<number | null>(null);
  const [cloningId, setCloningId] = useState<number | null>(null);

  // 24/7 Master Site Workflow state
  const [sysWorkflow, setSysWorkflow] = useState<SystemWorkflowResponse | null>(null);
  const [selectedSysKey, setSelectedSysKey] = useState<string>('daily_research');
  const [runningSysKey, setRunningSysKey] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState<'all' | 'issues'>('all');
  const [schedFilter, setSchedFilter] = useState<'all' | 'failed'>('all');

  const loadExecutions = async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const [res, sys] = await Promise.all([
        api.getExecutions({
          status: statusFilter || undefined,
          search: search.trim() || undefined,
          limit: 40,
        }),
        api.getSystemWorkflow().catch(() => null),
      ]);
      setExecutions(res.items);
      setSchedRuns(res.scheduler_runs);
      setSummary(res.summary);
      if (sys) {
        setSysWorkflow(sys);
        const failedSys = sys.nodes.find((n) => n.status === 'failed');
        if (failedSys && !manual) setSelectedSysKey(failedSys.key);
      }
      if (res.items.length > 0 && !res.items.some((e) => e.id === selectedId)) {
        const failed = res.items.find((e) => e.status === 'failed');
        setSelectedId((failed || res.items[0]).id);
      }
      setLastSynced(new Date().toLocaleTimeString());
      if (manual) {
        swal.toast(
          langUI === 'bn'
            ? `রিফ্রেশ সম্পন্ন · ${res.summary.total}টি রান আপডেট হয়েছে ✓`
            : `Refreshed · ${res.summary.total} runs & 24/7 engine synced ✓`,
          'success'
        );
      }
    } catch (err) {
      if (manual) swal.toast(err instanceof Error ? err.message : 'Refresh failed', 'danger');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadExecutions(false);
  }, [statusFilter, search]);

  useEffect(() => {
    if (summary.running <= 0) return;
    const t = window.setInterval(() => loadExecutions(false), 3000);
    return () => window.clearInterval(t);
  }, [summary.running, statusFilter, search]);

  const activeExec = executions.find((e) => e.id === selectedId) || executions[0] || null;
  const activeSysNode: SystemWorkflowNode | null =
    sysWorkflow?.nodes.find((n) => n.key === selectedSysKey) || sysWorkflow?.nodes[0] || null;

  const handleRetry = async (id: number) => {
    setRetryingId(id);
    try {
      await api.retryReel(id);
      swal.toast(langUI === 'bn' ? `ভিডিও #${id} আবার রান করা হচ্ছে ↻` : `Retrying workflow #${id} ↻`, 'success');
      await loadExecutions(false);
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Retry failed', 'danger');
    } finally {
      setRetryingId(null);
    }
  };

  const handleClone = async (id: number) => {
    setCloningId(id);
    try {
      const created = await api.duplicateReel(id);
      swal.toast(langUI === 'bn' ? `নতুন ক্লোন #${created.id} তৈরি হচ্ছে ✓` : `Cloned into fresh Run #${created.id} ✓`, 'success');
      setSelectedId(created.id);
      await loadExecutions(false);
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Clone failed', 'danger');
    } finally {
      setCloningId(null);
    }
  };

  const handleTriggerSysNode = async (jobKey: string) => {
    setRunningSysKey(jobKey);
    try {
      const res = await api.triggerSystemNode(jobKey);
      swal.toast(res.message, res.ok ? 'success' : 'warning');
      await loadExecutions(false);
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Trigger failed', 'danger');
    } finally {
      setRunningSysKey(null);
    }
  };

  const sysColor = (status: SystemWorkflowNode['status']) => {
    if (status === 'failed') {
      return {
        stroke: isLight ? '#E11D48' : '#FB7185',
        bg: isLight ? '#FFF1F2' : '#2A1118',
        badgeBg: isLight ? '#FFE4E6' : '#881337',
        badgeText: isLight ? '#BE123C' : '#FDA4AF',
      };
    }
    if (status === 'running') {
      return {
        stroke: isLight ? '#65A30D' : '#C8FF00',
        bg: isLight ? '#F7FEE7' : '#1A240E',
        badgeBg: isLight ? '#ECFCCB' : '#365314',
        badgeText: isLight ? '#4D7C0F' : '#C8FF00',
      };
    }
    if (status === 'skipped') {
      return {
        stroke: isLight ? '#94A3B8' : '#475569',
        bg: isLight ? '#F8FAFC' : '#111622',
        badgeBg: isLight ? '#E2E8F0' : '#1E293B',
        badgeText: isLight ? '#475569' : '#94A3B8',
      };
    }
    return {
      stroke: isLight ? '#059669' : '#10B981',
      bg: isLight ? '#ECFDF5' : '#0E1F1B',
      badgeBg: isLight ? '#D1FAE5' : '#064E3B',
      badgeText: isLight ? '#047857' : '#34D399',
    };
  };

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-[#10141F] p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C8FF00]/15 text-[#C8FF00]">
            <Workflow className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-extrabold text-white">
              {langUI === 'bn' ? 'ওয়ার্কফ্লো রান ও ২৪/৭ লগ' : 'Workflow Runs & 24/7 Logs'}
            </h1>
            <p className="text-[11px] text-slate-400">
              {langUI === 'bn'
                ? 'ভিডিও পাইপলাইন ও ২৪/৭ অটোমেশন স্ট্যাটাস'
                : 'Live video pipelines & 24/7 background tasks'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-slate-800 bg-[#0A0D14] p-1 text-xs">
            <button
              type="button"
              onClick={() => setSubView('workflows')}
              className={`rounded-lg px-3 py-1.5 font-bold cursor-pointer ${
                subView === 'workflows' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              {langUI === 'bn' ? `ভিডিও রান (${summary.total})` : `Video Runs (${summary.total})`}
            </button>
            <button
              type="button"
              onClick={() => setSubView('system')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold cursor-pointer ${
                subView === 'system' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              {langUI === 'bn' ? '২৪/৭ সিস্টেম ওয়ার্কফ্লো' : '24/7 Master Workflow'}
              {sysWorkflow && sysWorkflow.failed_count > 0 && (
                <span className="rounded-full bg-rose-500 px-1.5 py-0.2 text-[9px] font-black text-white">
                  {sysWorkflow.failed_count}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSubView('audit')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold cursor-pointer ${
                subView === 'audit' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {langUI === 'bn' ? 'টিম অডিট লগ' : 'Team Activity & Audit'}
            </button>
          </div>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => loadExecutions(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0A0D14] px-3 text-[11px] font-bold whitespace-nowrap text-slate-300 transition hover:border-[#C8FF00]/60 hover:text-white disabled:opacity-70 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#C8FF00] ${refreshing ? 'animate-spin' : ''}`} />
            <span>
              {refreshing
                ? langUI === 'bn'
                  ? 'সিঙ্ক হচ্ছে...'
                  : 'Syncing...'
                : langUI === 'bn'
                ? 'রিফ্রেশ'
                : 'Refresh'}
            </span>
            {lastSynced && !refreshing && (
              <span className="hidden sm:inline font-mono text-[9px] text-slate-500">· {lastSynced}</span>
            )}
          </button>
        </div>
      </div>

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        {[
          { k: '', label: langUI === 'bn' ? 'মোট ভিডিও রান' : 'Total Runs', val: summary.total, c: 'text-white', icon: Activity },
          { k: 'success', label: langUI === 'bn' ? 'সফল সম্পন্ন' : 'Succeeded', val: summary.success, c: 'text-emerald-400', icon: CheckCircle2 },
          { k: 'failed', label: langUI === 'bn' ? 'এরর / আটকেছে' : 'Failed / Stuck', val: summary.failed, c: 'text-rose-400', icon: AlertTriangle },
          { k: 'running', label: langUI === 'bn' ? 'চলমান' : 'Running Now', val: summary.running, c: 'text-[#C8FF00]', icon: Clock },
        ].map((item) => {
          const Icon = item.icon;
          const active = statusFilter === item.k && subView === 'workflows';
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                setSubView('workflows');
                setStatusFilter(item.k);
              }}
              className={`flex items-center justify-between rounded-2xl border p-4 text-left transition cursor-pointer ${
                active
                  ? 'border-[#C8FF00] bg-[#C8FF00]/10'
                  : 'border-slate-800 bg-[#10141F] hover:border-slate-700'
              }`}
            >
              <div>
                <div className="text-[11px] font-bold uppercase text-slate-400">{item.label}</div>
                <div className={`mt-1 font-mono text-2xl font-black ${item.c}`}>{item.val}</div>
              </div>
              <Icon className={`h-5 w-5 ${item.c}`} />
            </button>
          );
        })}
      </div>

      {subView === 'workflows' ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* LEFT: Filterable Executions History List */}
          <div className="xl:col-span-4 rounded-2xl border border-slate-800 bg-[#10141F] p-4 space-y-3 h-fit">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={langUI === 'bn' ? 'রান বা এরর খুঁজুন...' : 'Search runs or errors...'}
                className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] py-2 pl-8 pr-3 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              />
            </div>

            {loading ? (
              <div className="flex justify-center py-10">
                <Loader2 className="h-6 w-6 animate-spin text-[#C8FF00]" />
              </div>
            ) : executions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 py-10 text-center text-xs text-slate-400">
                {langUI === 'bn' ? 'এই ফিল্টারে কোনো রান পাওয়া যায়নি' : 'No executions match this filter'}
              </div>
            ) : (
              <div className="max-h-[560px] space-y-2 overflow-y-auto pr-1">
                {executions.map((ex) => {
                  const isSel = activeExec?.id === ex.id;
                  const isErr = ex.status === 'failed';
                  const isRun = ex.status === 'running' || ex.status === 'queued';
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => setSelectedId(ex.id)}
                      className={`w-full rounded-xl border p-3 text-left transition cursor-pointer ${
                        isSel
                          ? isErr
                            ? 'border-rose-500 bg-rose-500/12'
                            : 'border-[#C8FF00] bg-[#C8FF00]/10'
                          : isErr
                          ? 'border-rose-500/35 bg-rose-500/5 hover:border-rose-500/60'
                          : 'border-slate-800 bg-[#0A0D14] hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-extrabold text-white">
                          {isErr ? (
                            <XCircle className="h-3.5 w-3.5 text-rose-500" />
                          ) : isRun ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C8FF00]" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          )}
                          #{ex.id}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          {ex.total_duration_ms > 0 ? `${(ex.total_duration_ms / 1000).toFixed(1)}s` : `${ex.progress}%`}
                        </span>
                      </div>
                      <div className="mt-1 truncate text-xs font-bold text-white">{ex.title}</div>
                      <div className="mt-1 flex items-center justify-between text-[10px]">
                        <span className={isErr ? 'font-bold text-rose-500 dark:text-rose-400' : 'text-slate-400'}>
                          {isErr
                            ? `${langUI === 'bn' ? 'আটকেছে:' : 'Stopped at'} ${humanStepName(ex.failed_node || ex.current_step, langUI)}`
                            : humanExecStatus(ex.status, langUI)}
                        </span>
                        <span className="text-slate-500">
                          {ex.updated_at ? new Date(ex.updated_at).toLocaleDateString() : ''}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT: Compact Interactive Workflow Graph + Timeline Logs */}
          <div className="xl:col-span-8 space-y-4">
            {activeExec ? (
              <>
                <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-extrabold text-[#C8FF00]">RUN #{activeExec.id}</span>
                        <span className="rounded-md bg-[#0A0D14] px-2 py-0.5 font-mono text-[10px] uppercase text-slate-400">
                          {activeExec.style.replace('_', ' ')} · {activeExec.language}
                        </span>
                      </div>
                      <h2 className="mt-1 truncate text-base font-extrabold text-white">{activeExec.title}</h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={retryingId === activeExec.id}
                        onClick={() => handleRetry(activeExec.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-[#C8FF00] hover:border-[#C8FF00]/60 cursor-pointer"
                      >
                        <RotateCcw className={`h-3.5 w-3.5 ${retryingId === activeExec.id ? 'animate-spin' : ''}`} />
                        {langUI === 'bn' ? 'রি-রান' : 'Retry'}
                      </button>
                      <button
                        type="button"
                        disabled={cloningId === activeExec.id}
                        onClick={() => handleClone(activeExec.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-sky-400/60 cursor-pointer"
                      >
                        <CopyPlus className="h-3.5 w-3.5 text-sky-400" />
                        {langUI === 'bn' ? 'ক্লোন' : 'Clone V2'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenReel(activeExec.id)}
                        className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-3.5 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        {langUI === 'bn' ? 'স্টুডিওতে খুলুন' : 'Open Studio'}
                      </button>
                    </div>
                  </div>

                  <WorkflowNodeCanvas
                    reelId={activeExec.id}
                    title={activeExec.title}
                    nodes={activeExec.nodes}
                    failedNode={activeExec.failed_node}
                    errorMessage={activeExec.error_message}
                    diagnosis={activeExec.error_diagnosis}
                    totalDurationMs={activeExec.total_duration_ms}
                    theme={theme}
                    langUI={langUI}
                    retrying={retryingId === activeExec.id}
                    onRetry={() => handleRetry(activeExec.id)}
                    onFixNavigate={onNavigate}
                  />
                </div>

                {/* Chronological Step-by-Step Execution Log Trail */}
                {(() => {
                  const issueLogs = activeExec.logs.filter(
                    (l) => l.status === 'failed' || /fail|error|fallback|timeout|401|503|429/i.test(l.message || '')
                  );
                  const shownLogs = logFilter === 'issues' ? issueLogs : activeExec.logs;
                  return (
                    <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-300">
                          <Terminal className="h-4 w-4 text-[#C8FF00]" />
                          {langUI === 'bn' ? 'বিস্তারিত স্টেপ লগ ট্রেইল' : 'Detailed Execution Log Trail'} ({activeExec.logs.length})
                        </h3>
                        <div className="inline-flex rounded-xl border border-slate-800 bg-[#0A0D14] p-1 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setLogFilter('all')}
                            className={`rounded-lg px-2.5 py-0.5 font-bold cursor-pointer ${
                              logFilter === 'all' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {langUI === 'bn' ? `সব (${activeExec.logs.length})` : `All (${activeExec.logs.length})`}
                          </button>
                          <button
                            type="button"
                            onClick={() => setLogFilter('issues')}
                            className={`rounded-lg px-2.5 py-0.5 font-bold cursor-pointer ${
                              logFilter === 'issues' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {langUI === 'bn' ? `এরর / ফলব্যাক (${issueLogs.length})` : `Errors / Fallbacks (${issueLogs.length})`}
                          </button>
                        </div>
                      </div>
                      <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-slate-800 bg-[#0A0D14] p-3 font-mono text-[11px]">
                        {shownLogs.length === 0 ? (
                          <div className="py-3 text-center text-slate-400">
                            {logFilter === 'issues'
                              ? langUI === 'bn'
                                ? 'কোনো এরর বা ফলব্যাক ছাড়াই রান সম্পন্ন হয়েছে ✓'
                                : 'No errors or fallbacks in this run ✓'
                              : 'No raw events logged for this item yet.'}
                          </div>
                        ) : (
                          shownLogs.map((l) => {
                            const isErr = l.status === 'failed';
                            const isWarn = !isErr && /fallback|failover|401|503|429/i.test(l.message || '');
                            return (
                              <div key={l.id} className="flex items-start justify-between gap-3 border-b border-slate-800/50 pb-1.5 last:border-none">
                                <div className="flex items-start gap-2 min-w-0">
                                  <span
                                    className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                      isErr
                                        ? 'bg-rose-500/20 text-rose-500 dark:text-rose-400'
                                        : isWarn
                                        ? 'bg-amber-500/20 text-amber-500 dark:text-amber-400'
                                        : l.status === 'skipped'
                                        ? 'bg-slate-800 text-slate-400'
                                        : 'bg-emerald-500/15 text-emerald-500 dark:text-emerald-400'
                                    }`}
                                  >
                                    {l.agent_name}
                                  </span>
                                  <span className="text-slate-200 break-words whitespace-pre-wrap">{l.message}</span>
                                </div>
                                <span className="shrink-0 text-[10px] text-slate-500">
                                  {l.created_at ? new Date(l.created_at).toLocaleTimeString() : ''}
                                </span>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })()}
              </>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-[#10141F] p-12 text-center text-xs text-slate-400">
                Select any workflow run on the left to inspect its visual node flow & logs.
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ================= 24/7 MASTER SITE-WIDE AUTOMATION WORKFLOW MONITOR ================= */
        <div className="space-y-5">
          {sysWorkflow && (
            <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-400">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      {sysWorkflow.engine_running ? '24/7 ENGINE ONLINE' : 'STANDBY'}
                    </span>
                    <h2 className="text-sm font-extrabold text-white">
                      {langUI === 'bn'
                        ? 'পুরো সাইটের ২৪/৭ অটোমেশন ওয়ার্কফ্লো (ডেইলি রিল · পাবলিশ · +৩ দিন অ্যানালাইসিস)'
                        : 'Site-Wide 24/7 Automation Workflow (Daily Reels · Publish · +3d Analysis)'}
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {langUI === 'bn'
                      ? 'যেকোনো নোডে ক্লিক করে তার প্রগ্রেস, এরর লগ দেখুন অথবা এখনই ম্যানুয়ালি রান করুন'
                      : 'Click any system node to inspect its live progress, error history, or trigger it immediately'}
                  </p>
                </div>
                {sysWorkflow.last_tick_at && (
                  <span className="rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-1.5 font-mono text-[10px] font-bold text-slate-400">
                    Heartbeat: {new Date(sysWorkflow.last_tick_at).toLocaleTimeString()}
                  </span>
                )}
              </div>

              {/* 6-Node Interactive System Workflow Canvas (Compact, Edges Static Unless Running!) */}
              <div
                className="overflow-hidden rounded-2xl border border-slate-800 bg-[#0A0D14] p-3"
                style={{
                  backgroundImage: isLight
                    ? 'radial-gradient(#CBD5E1 1px, transparent 1px)'
                    : 'radial-gradient(#1E293B 1px, transparent 1px)',
                  backgroundSize: '16px 16px',
                }}
              >
                <svg viewBox="0 0 660 132" className="mx-auto max-w-[640px] w-full h-auto select-none">
                  <defs>
                    {[
                      { key: 'done', color: isLight ? '#059669' : '#10B981' },
                      { key: 'run', color: isLight ? '#65A30D' : '#C8FF00' },
                      { key: 'err', color: isLight ? '#E11D48' : '#FB7185' },
                      { key: 'wait', color: isLight ? '#94A3B8' : '#475569' },
                    ].map((m) => (
                      <marker
                        key={m.key}
                        id={`sys-arrow-${m.key}`}
                        viewBox="0 0 10 10"
                        refX="6"
                        refY="5"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto-start-reverse"
                      >
                        <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill={m.color} />
                      </marker>
                    ))}
                  </defs>

                  {sysWorkflow.nodes.slice(0, -1).map((fromN, idx) => {
                    const toN = sysWorkflow.nodes[idx + 1];
                    const p1 = SYS_POS[idx];
                    const p2 = SYS_POS[idx + 1];
                    let d = '';
                    if (idx < 2) {
                      d = `M ${p1.x + SYS_W + 2} ${p1.y + SYS_H / 2} L ${p2.x - 6} ${p2.y + SYS_H / 2}`;
                    } else if (idx === 2) {
                      d = `M ${p1.x + SYS_W / 2} ${p1.y + SYS_H + 2} L ${p2.x + SYS_W / 2} ${p2.y - 6}`;
                    } else {
                      d = `M ${p1.x - 2} ${p1.y + SYS_H / 2} L ${p2.x + SYS_W + 6} ${p2.y + SYS_H / 2}`;
                    }
                    const isRun = toN.status === 'running' || runningSysKey === toN.key;
                    const isErr = toN.status === 'failed';
                    const stateKey = isErr ? 'err' : isRun ? 'run' : fromN.status === 'completed' ? 'done' : 'wait';
                    const color = isErr
                      ? isLight
                        ? '#E11D48'
                        : '#FB7185'
                      : isRun
                      ? isLight
                        ? '#65A30D'
                        : '#C8FF00'
                      : fromN.status === 'completed'
                      ? isLight
                        ? '#059669'
                        : '#10B981'
                      : isLight
                      ? '#CBD5E1'
                      : '#334155';
                    return (
                      <g key={`sys-edge-${idx}`}>
                        <path
                          id={`sys-edge-p-${idx}`}
                          d={d}
                          fill="none"
                          stroke={color}
                          strokeWidth={isRun || isErr ? '2' : '1.6'}
                          strokeDasharray={isRun ? '4 3' : isErr ? '3 3' : 'none'}
                          className={isRun ? 'animate-dash-flow' : ''}
                          markerEnd={`url(#sys-arrow-${stateKey})`}
                          opacity="0.92"
                        />
                        {isRun && (
                          <circle r="3" fill={isLight ? '#65A30D' : '#C8FF00'}>
                            <animateMotion dur="1.1s" repeatCount="indefinite">
                              <mpath href={`#sys-edge-p-${idx}`} />
                            </animateMotion>
                          </circle>
                        )}
                      </g>
                    );
                  })}

                  {sysWorkflow.nodes.map((nd, idx) => {
                    const pos = SYS_POS[idx];
                    const liveStatus = runningSysKey === nd.key ? 'running' : nd.status;
                    const isRunning = liveStatus === 'running';
                    const col = sysColor(liveStatus);
                    const isSel = activeSysNode?.key === nd.key;
                    const badge =
                      liveStatus === 'failed'
                        ? '✕'
                        : isRunning
                        ? '●'
                        : liveStatus === 'skipped'
                        ? '–'
                        : '✓';
                    return (
                      <g
                        key={nd.key}
                        transform={`translate(${pos.x}, ${pos.y})`}
                        onClick={() => setSelectedSysKey(nd.key)}
                        className="cursor-pointer"
                      >
                        <g className={isRunning ? 'animate-node-blink' : ''}>
                          {(isSel || isRunning) && (
                            <rect
                              x="-2.5"
                              y="-2.5"
                              width={SYS_W + 5}
                              height={SYS_H + 5}
                              rx="12"
                              fill="none"
                              stroke={col.stroke}
                              strokeWidth={isRunning ? '1.8' : '1.4'}
                              strokeDasharray={isRunning ? 'none' : '3 2.5'}
                            />
                          )}
                          <rect
                            width={SYS_W}
                            height={SYS_H}
                            rx="10"
                            fill={col.bg}
                            stroke={col.stroke}
                            strokeWidth={isSel || liveStatus === 'failed' || isRunning ? '1.8' : '1.2'}
                          />
                        </g>

                        <text x="9" y="14" fill={isLight ? '#64748B' : '#94A3B8'} fontSize="7.3" fontWeight="800" fontFamily="monospace">
                          {nd.num} · {nd.schedule}
                        </text>
                        <circle cx={SYS_W - 12} cy="11.5" r="6" fill={col.badgeBg} className={isRunning ? 'animate-pulse' : ''} />
                        <text x={SYS_W - 12} y="14" textAnchor="middle" fill={col.badgeText} fontSize="7.5" fontWeight="900">
                          {badge}
                        </text>
                        <text x="9" y="27.5" fill={isLight ? '#0F172A' : '#FFFFFF'} fontSize="9.8" fontWeight="800">
                          {langUI === 'bn' ? nd.bn : nd.label}
                        </text>
                        <text x="9" y="38.5" fill={col.badgeText} fontSize="7.4" fontWeight="700" fontFamily="monospace">
                          {nd.metric}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Selected System Node Inspector + Error Diagnosis + Run Now + Node Logs */}
              {activeSysNode && (
                <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-extrabold text-[#C8FF00]">
                          SYSTEM NODE {activeSysNode.num}
                        </span>
                        <span className="text-sm font-extrabold text-white">
                          {langUI === 'bn' ? activeSysNode.bn : activeSysNode.label}
                        </span>
                        <span className="rounded-md border border-slate-800 bg-[#10141F] px-2 py-0.5 font-mono text-[10px] font-bold text-slate-400">
                          {activeSysNode.schedule}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-300">{activeSysNode.message}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      {activeSysNode.diagnosis && (
                        <button
                          type="button"
                          onClick={() => onNavigate(activeSysNode.diagnosis!.fix_tab)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                        >
                          <Settings2 className="h-3.5 w-3.5 text-[#C8FF00]" />
                          {langUI === 'bn' ? 'সমাধান করুন' : 'Fix in Settings'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={runningSysKey === activeSysNode.key}
                        onClick={() => handleTriggerSysNode(activeSysNode.key)}
                        className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] disabled:opacity-60 cursor-pointer"
                      >
                        {runningSysKey === activeSysNode.key ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Play className="h-3.5 w-3.5 fill-slate-950" />
                        )}
                        {langUI === 'bn' ? 'এখনই রান করুন' : 'Run This Node Now'}
                      </button>
                    </div>
                  </div>

                  {activeSysNode.diagnosis && (
                    <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs">
                      <div className="font-extrabold text-rose-600 dark:text-rose-400">
                        <Wrench className="mr-1 inline h-3.5 w-3.5" />
                        {langUI === 'bn' ? activeSysNode.diagnosis.title_bn : activeSysNode.diagnosis.title_en}
                      </div>
                      <p className="mt-1 text-slate-200">
                        {langUI === 'bn' ? activeSysNode.diagnosis.fix_bn : activeSysNode.diagnosis.fix_en}
                      </p>
                    </div>
                  )}

                  {/* Per-Node Execution History */}
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {langUI === 'bn' ? 'এই নোডের সাম্প্রতিক লগ' : 'Recent Logs For This Node'} ({activeSysNode.logs.length})
                    </div>
                    {activeSysNode.logs.length === 0 ? (
                      <div className="rounded-xl border border-slate-800 bg-[#10141F] px-3 py-2 text-[11px] text-slate-400">
                        {langUI === 'bn'
                          ? 'এখনো কোনো ম্যানুয়াল বা শিডিউল লগ জমা হয়নি — উপরের "এখনই রান করুন" চাপলে লাইভ লগ দেখতে পাবেন।'
                          : 'No runs logged yet for this node — click "Run This Node Now" above to test & record a live log.'}
                      </div>
                    ) : (
                      <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-slate-800 bg-[#10141F] p-2.5 font-mono text-[11px]">
                        {activeSysNode.logs.map((l) => (
                          <div key={l.id} className="flex items-start justify-between gap-2 border-b border-slate-800/50 pb-1 last:border-none">
                            <div className="flex items-start gap-2 min-w-0">
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                  l.status === 'failed'
                                    ? 'bg-rose-500/20 text-rose-500 dark:text-rose-400'
                                    : 'bg-emerald-500/15 text-emerald-500 dark:text-emerald-400'
                                }`}
                              >
                                {l.status}
                              </span>
                              <span className="text-slate-200 break-words">{l.summary}</span>
                            </div>
                            <span className="shrink-0 text-[10px] text-slate-500">{l.run_date}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Full 24/7 Scheduler Activity Table */}
          {(() => {
            const failedSched = schedRuns.filter((sr) => sr.status === 'failed');
            const shownSched = schedFilter === 'failed' ? failedSched : schedRuns;
            return (
              <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-5 py-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                    {langUI === 'bn' ? 'সকল ব্যাকগ্রাউন্ড সেশন লগ' : 'All 24/7 Background Engine Logs'} ({shownSched.length})
                  </h3>
                  <div className="inline-flex rounded-xl border border-slate-800 bg-[#0A0D14] p-1 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSchedFilter('all')}
                      className={`rounded-lg px-2.5 py-0.5 font-bold cursor-pointer ${
                        schedFilter === 'all' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {langUI === 'bn' ? `সব (${schedRuns.length})` : `All (${schedRuns.length})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSchedFilter('failed')}
                      className={`rounded-lg px-2.5 py-0.5 font-bold cursor-pointer ${
                        schedFilter === 'failed' ? 'bg-rose-500 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {langUI === 'bn' ? `এরর (${failedSched.length})` : `Errors (${failedSched.length})`}
                    </button>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 bg-[#0A0D14] text-[10px] uppercase text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5">{langUI === 'bn' ? 'অটোমেশন কাজ' : 'Automation Task'}</th>
                        <th className="px-4 py-2.5">{langUI === 'bn' ? 'তারিখ' : 'Date'}</th>
                        <th className="px-4 py-2.5">{langUI === 'bn' ? 'স্ট্যাটাস' : 'Status'}</th>
                        <th className="px-4 py-2.5">{langUI === 'bn' ? 'ফলাফল' : 'Summary'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {shownSched.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                            {schedFilter === 'failed'
                              ? langUI === 'bn'
                                ? 'কোনো ব্যাকগ্রাউন্ড এরর নেই ✓'
                                : 'No background engine errors ✓'
                              : 'Engine active — click any node above and hit "Run This Node Now" to test live!'}
                          </td>
                        </tr>
                      ) : (
                        shownSched.map((sr) => (
                          <tr key={sr.id} className="hover:bg-slate-900/40">
                            <td className="px-4 py-2.5">
                              <div className="font-bold text-white">{humanJobName(sr.job_name, langUI)}</div>
                            </td>
                            <td className="px-4 py-2.5 font-mono text-slate-400">{sr.run_date}</td>
                            <td className="px-4 py-2.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  sr.status === 'failed'
                                    ? 'bg-rose-500/15 text-rose-500 dark:text-rose-400'
                                    : 'bg-emerald-500/15 text-emerald-500 dark:text-emerald-400'
                                }`}
                              >
                                {sr.status === 'failed'
                                  ? langUI === 'bn'
                                    ? 'ব্যর্থ'
                                    : 'Failed'
                                  : langUI === 'bn'
                                  ? 'সফল'
                                  : 'Success'}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-slate-200">{sr.summary}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {subView === 'audit' && <ActivityAuditPanel langUI={langUI} onOpenReel={onOpenReel} />}
    </div>
  );
};

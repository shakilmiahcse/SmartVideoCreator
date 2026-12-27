import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  CopyPlus,
  ExternalLink,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Terminal,
  Workflow,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import type { SchedulerRunItem, TabKey, WorkflowExecution } from '../types';
import { WorkflowNodeCanvas } from './ui/WorkflowNodeCanvas';
import { useSwal } from './ui/SweetAlert';

interface Props {
  theme: 'dark' | 'light';
  langUI: 'en' | 'bn';
  onOpenReel: (reelId: number) => void;
  onNavigate: (tab: TabKey) => void;
  onRefreshAll: () => void;
}

export const ExecutionsView: React.FC<Props> = ({
  theme,
  langUI,
  onOpenReel,
  onNavigate,
  onRefreshAll,
}) => {
  const swal = useSwal();
  const [subView, setSubView] = useState<'workflows' | 'background'>('workflows');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [executions, setExecutions] = useState<WorkflowExecution[]>([]);
  const [schedRuns, setSchedRuns] = useState<SchedulerRunItem[]>([]);
  const [summary, setSummary] = useState({ total: 0, success: 0, failed: 0, running: 0 });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [retryingId, setRetryingId] = useState<number | null>(null);
  const [cloningId, setCloningId] = useState<number | null>(null);

  const loadExecutions = async () => {
    try {
      const res = await api.getExecutions({
        status: statusFilter || undefined,
        search: search.trim() || undefined,
        limit: 40,
      });
      setExecutions(res.items);
      setSchedRuns(res.scheduler_runs);
      setSummary(res.summary);
      if (res.items.length > 0 && !res.items.some((e) => e.id === selectedId)) {
        // Prioritize selecting any failed run first so errors jump out immediately!
        const failed = res.items.find((e) => e.status === 'failed');
        setSelectedId((failed || res.items[0]).id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadExecutions();
  }, [statusFilter, search]);

  // Auto-poll every 3s whenever any execution is currently running
  useEffect(() => {
    if (summary.running <= 0) return;
    const t = window.setInterval(loadExecutions, 3000);
    return () => window.clearInterval(t);
  }, [summary.running, statusFilter, search]);

  const activeExec = executions.find((e) => e.id === selectedId) || executions[0] || null;

  const handleRetry = async (id: number) => {
    setRetryingId(id);
    try {
      await api.retryReel(id);
      swal.toast(langUI === 'bn' ? `ভিডিও #${id} আবার রান করা হচ্ছে ↻` : `Retrying workflow #${id} ↻`, 'success');
      await loadExecutions();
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
      await loadExecutions();
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Clone failed', 'danger');
    } finally {
      setCloningId(null);
    }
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
              {langUI === 'bn' ? 'ওয়ার্কফ্লো রান ও এরর লগস (n8n স্টাইল)' : 'Workflow Runs & Error Debugger'}
            </h1>
            <p className="text-xs text-slate-400">
              {langUI === 'bn'
                ? 'কোন নোডের পর কোন নোড চলেছে, কোথাও এরর হলে কেন আটকেছে এবং কীভাবে ঠিক করবেন—সব এক জায়গায়'
                : 'Inspect every node-to-node execution, pinpoint exact failures with fix guides, and retry in 1 click'}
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
              onClick={() => setSubView('background')}
              className={`rounded-lg px-3 py-1.5 font-bold cursor-pointer ${
                subView === 'background' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              {langUI === 'bn' ? `২৪/৭ ইঞ্জিন লগ (${schedRuns.length})` : `24/7 Engine Logs (${schedRuns.length})`}
            </button>
          </div>

          <button
            type="button"
            onClick={() => loadExecutions()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs font-bold text-slate-300 hover:border-[#C8FF00]/50 hover:text-white cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#C8FF00]" />
            {langUI === 'bn' ? 'রিফ্রেশ' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        {[
          { k: '', label: langUI === 'bn' ? 'মোট সেশন' : 'Total Runs', val: summary.total, c: 'text-white', icon: Activity },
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
          {/* LEFT: Filterable Executions History List (like n8n sidebar) */}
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
                            <XCircle className="h-3.5 w-3.5 text-rose-400" />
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
                        <span className={isErr ? 'font-bold text-rose-400' : 'text-slate-400'}>
                          {isErr
                            ? `Stopped at ${ex.failed_node || ex.current_step}`
                            : ex.status.replace(/_/g, ' ')}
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

          {/* RIGHT: Interactive n8n Visual Graph + Full Timeline Logs */}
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
                        {langUI === 'bn' ? 'ক্লোন করুন' : 'Clone V2'}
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

                  {/* Interactive n8n Visual Node Flow */}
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
                <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-300">
                      <Terminal className="h-4 w-4 text-[#C8FF00]" />
                      {langUI === 'bn' ? 'বিস্তারিত স্টেপ লগ ট্রেইল' : 'Detailed Execution Log Trail'} ({activeExec.logs.length})
                    </h3>
                  </div>
                  <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-slate-800 bg-[#0A0D14] p-3 font-mono text-[11px]">
                    {activeExec.logs.length === 0 ? (
                      <div className="text-slate-500">No raw events logged for this demo/uploaded item yet.</div>
                    ) : (
                      activeExec.logs.map((l) => (
                        <div key={l.id} className="flex items-start justify-between gap-3 border-b border-slate-800/50 pb-1.5 last:border-none">
                          <div className="flex items-start gap-2 min-w-0">
                            <span
                              className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                l.status === 'failed'
                                  ? 'bg-rose-500/20 text-rose-400'
                                  : l.status === 'skipped'
                                  ? 'bg-slate-800 text-slate-400'
                                  : 'bg-emerald-500/15 text-emerald-400'
                              }`}
                            >
                              {l.agent_name}
                            </span>
                            <span className="text-slate-200 break-words">{l.message}</span>
                          </div>
                          <span className="shrink-0 text-[10px] text-slate-500">
                            {l.created_at ? new Date(l.created_at).toLocaleTimeString() : ''}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-[#10141F] p-12 text-center text-xs text-slate-400">
                Select any workflow run on the left to inspect its visual node flow & logs.
              </div>
            )}
          </div>
        </div>
      ) : (
        /* 24/7 Background Scheduler Runs Table */
        <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden">
          <div className="border-b border-slate-800 px-5 py-3.5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <Activity className="h-4 w-4 text-emerald-400" />
              {langUI === 'bn' ? '২৪/৭ ব্যাকগ্রাউন্ড অটোমেশন লগস' : '24/7 Background Engine Logs'}
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-[#0A0D14] text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Job</th>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {schedRuns.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                      Background engine is active — scheduled runs & daily backups will appear here automatically.
                    </td>
                  </tr>
                ) : (
                  schedRuns.map((sr) => (
                    <tr key={sr.id} className="hover:bg-slate-900/40">
                      <td className="px-4 py-3 font-mono font-bold text-[#C8FF00]">{sr.job_name}</td>
                      <td className="px-4 py-3 font-mono text-slate-400">{sr.run_date}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            sr.status === 'failed'
                              ? 'bg-rose-500/15 text-rose-400'
                              : 'bg-emerald-500/15 text-emerald-400'
                          }`}
                        >
                          {sr.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-200">{sr.summary}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

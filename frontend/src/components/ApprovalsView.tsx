import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, ExternalLink, Eye, Lightbulb, Loader2, RefreshCw, Search, Send, ThumbsDown, UploadCloud, Video, XCircle } from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { api } from '../api';
import type { ReelItem } from '../types';
import { StatusPill } from './DashboardView';
import { ChartTooltip } from './ui/ChartTooltip';
import { DetailModal } from './ui/DetailModal';
import { PaginationBar } from './ui/PaginationBar';
import { ReelChannelPreview } from './ui/ReelChannelPreview';
import { SectionBlock } from './ui/SectionBlock';
import { Select2 } from './ui/Select2';
import { PLATFORM_META, SocialBadgeIcon } from './ui/SocialIcons';
import { useSwal } from './ui/SweetAlert';

interface Props {
  reels: ReelItem[];
  settingsMap: Record<string, string>;
  theme: 'dark' | 'light';
  langUI: 'en' | 'bn';
  onRefreshAll: () => void;
}

const PEAK_HOURS = [
  { hour: '12p', hr24: 12, active: 28 },
  { hour: '1p', hr24: 13, active: 34 },
  { hour: '2p', hr24: 14, active: 30 },
  { hour: '3p', hr24: 15, active: 36 },
  { hour: '4p', hr24: 16, active: 44 },
  { hour: '5p', hr24: 17, active: 58 },
  { hour: '6p', hr24: 18, active: 76 },
  { hour: '7p', hr24: 19, active: 98 },
  { hour: '8p', hr24: 20, active: 84 },
  { hour: '9p', hr24: 21, active: 62 },
];

export const ApprovalsView: React.FC<Props> = ({ reels, settingsMap, theme, langUI, onRefreshAll }) => {
  const swal = useSwal();
  const isLight = theme === 'light';
  const [busyId, setBusyId] = useState<number | null>(null);
  const [syncingTg, setSyncingTg] = useState(false);
  const [sendingReport, setSendingReport] = useState(false);
  const [retryingKey, setRetryingKey] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [platformTab, setPlatformTab] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [langFilter, setLangFilter] = useState('');
  const activeFilterCount = (search.trim() ? 1 : 0) + (langFilter ? 1 : 0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(4);
  const [inspectReel, setInspectReel] = useState<ReelItem | null>(null);

  const configuredPublish = settingsMap.daily_publish_time || '19:00';
  const configuredHour = parseInt(configuredPublish.split(':')[0] || '19', 10);

  const allPending = reels.filter((r) => r.status === 'ready_for_approval');
  const publishedReels = reels.filter((r) => r.status === 'published');

  const filteredPending = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allPending.filter((r) => {
      if (platformTab !== 'all' && !(r.platforms || []).includes(platformTab)) return false;
      if (langFilter && r.language !== langFilter) return false;
      if (q && !r.title.toLowerCase().includes(q) && !r.caption.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allPending, platformTab, search, langFilter]);

  const pagedPending = filteredPending.slice((page - 1) * pageSize, page * pageSize);

  const handleAction = async (reel: ReelItem, action: 'approve' | 'reject') => {
    const ok = await swal.confirm({
      title:
        action === 'approve'
          ? langUI === 'bn'
            ? 'রিলটি অ্যাপ্রুভ করবেন?'
            : 'Approve & Schedule Reel?'
          : langUI === 'bn'
          ? 'রিলটি বাতিল করবেন?'
          : 'Reject This Reel?',
      text: `${reel.title} · ${reel.scheduled_time}`,
      variant: action === 'approve' ? 'question' : 'danger',
      confirmText: action === 'approve' ? 'Approve ✓' : 'Yes, Reject',
    });
    if (!ok) return;

    setBusyId(reel.id);
    try {
      await api.approveReel(reel.id, { action, scheduled_date: reel.scheduled_date, scheduled_time: reel.scheduled_time, platforms: reel.platforms });
      swal.toast(
        action === 'approve' ? `Reel #${reel.id} Approved for ${reel.scheduled_time} ✓` : `Reel #${reel.id} Rejected`,
        action === 'approve' ? 'success' : 'info'
      );
      setInspectReel(null);
      onRefreshAll();
    } finally {
      setBusyId(null);
    }
  };

  const handlePublishNow = async (reel: ReelItem) => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'এখনই লাইভ পাবলিশ করবেন?' : 'Publish Live Right Now?',
      text:
        langUI === 'bn'
          ? `"${reel.title}" সরাসরি আপনার কানেক্টেড ইউটিউব/ফেসবুক চ্যানেলে আপলোড হবে।`
          : `"${reel.title}" will upload live immediately to your connected YouTube / Facebook channels.`,
      variant: 'question',
      confirmText: langUI === 'bn' ? 'হ্যাঁ, এখনই আপলোড করুন' : 'Upload Live Now',
    });
    if (!ok) return;
    setBusyId(reel.id);
    try {
      const updated = await api.publishReelNow(reel.id);
      const pub = (updated.publish_result || {}) as Record<string, any>;
      if (pub.mode === 'live_published') {
        swal.toast(langUI === 'bn' ? 'ভিডিও সফলভাবে লাইভ আপলোড হয়েছে' : 'Video uploaded live successfully', 'success');
      } else if (pub.errors && Object.keys(pub.errors).length > 0) {
        const firstErr = Object.values(pub.errors)[0] as string;
        swal.toast(firstErr, 'warning');
      } else {
        swal.toast(langUI === 'bn' ? 'পাবলিশ স্ট্যাটাস আপডেট হয়েছে' : 'Publish status updated', 'info');
      }
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Publish failed', 'danger');
    } finally {
      setBusyId(null);
    }
  };

  const handleRetryChannels = async (reel: ReelItem, channels?: string[]) => {
    const key = `${reel.id}:${channels ? channels.join(',') : 'failed'}`;
    setRetryingKey(key);
    try {
      const updated = await api.retryReelPublish(reel.id, channels);
      const pub = (updated.publish_result || {}) as Record<string, any>;
      if (pub.mode === 'live_published') {
        swal.toast(
          langUI === 'bn'
            ? 'সব ফেইল্ড চ্যানেল এখন লাইভ আপলোড হয়েছে'
            : 'All failed channels are now live',
          'success'
        );
      } else if (pub.errors && Object.keys(pub.errors).length > 0) {
        const firstErr = Object.values(pub.errors)[0] as string;
        swal.toast(firstErr, 'warning');
      } else {
        swal.toast(langUI === 'bn' ? 'রিট্রাই সম্পন্ন হয়েছে ✓' : 'Retry finished ✓', 'info');
      }
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Retry failed', 'danger');
    } finally {
      setRetryingKey(null);
    }
  };

  const handleDismissErrors = async (reel: ReelItem) => {
    setBusyId(reel.id);
    try {
      await api.dismissPublishErrors(reel.id);
      swal.toast(langUI === 'bn' ? 'বাকি এররগুলো স্কিপ করা হয়েছে' : 'Remaining channel errors dismissed', 'info');
      onRefreshAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleSendDailyTelegramReport = async () => {
    setSendingReport(true);
    try {
      const res = await api.sendTelegramDailyReport();
      swal.toast(res.message, res.ok ? 'success' : 'warning');
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Report send failed', 'danger');
    } finally {
      setSendingReport(false);
    }
  };

  const handleResendTelegram = async (reelId: number) => {
    setBusyId(reelId);
    try {
      const res = await api.sendTelegram(reelId);
      swal.toast(res.sent ? `Reel #${reelId} sent to Telegram ✓` : `Telegram: ${res.reason}`, res.sent ? 'success' : 'warning');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Compact Visual Peak Bar */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-3 lg:col-span-4">
          <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#10141F] p-5">
            <span className="text-[11px] font-bold uppercase text-slate-400">
              {langUI === 'bn' ? 'অপেক্ষমাণ' : 'Pending'}
            </span>
            <div className="mt-2 font-mono text-4xl font-black text-[#C8FF00]">{allPending.length}</div>
            <span className="mt-2 text-[11px] text-slate-500">1-Tap Ready</span>
          </div>
          <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#10141F] p-5">
            <span className="text-[11px] font-bold uppercase text-slate-400">
              {langUI === 'bn' ? 'পাবলিশড' : 'Published'}
            </span>
            <div className="mt-2 font-mono text-4xl font-black text-emerald-400">{publishedReels.length}</div>
            <span className="mt-2 text-[11px] text-slate-500">Live Reels</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-4 lg:col-span-8">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-bold text-white">
              <Clock className="h-3.5 w-3.5 text-[#C8FF00]" />
              {langUI === 'bn' ? 'অডিয়েন্স পিক আওয়ার' : 'Audience Peak Hours'}
            </span>
            <span className="rounded-full bg-[#C8FF00] px-2.5 py-0.5 font-mono text-[10px] font-black text-slate-950">
              {configuredPublish}
            </span>
          </div>
          <div className="h-28 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={PEAK_HOURS}>
                <XAxis dataKey="hour" tick={{ fill: isLight ? '#475569' : '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: isLight ? 'rgba(132, 204, 22, 0.14)' : 'rgba(200, 255, 0, 0.08)', radius: 6 }}
                  content={<ChartTooltip isLight={isLight} unit="%" valueLabel="Audience Online" />}
                />
                <Bar dataKey="active" radius={[6, 6, 0, 0]}>
                  {PEAK_HOURS.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={
                        entry.hr24 === configuredHour
                          ? isLight
                            ? '#A3E635'
                            : '#C8FF00'
                          : isLight
                          ? '#CBD5E1'
                          : '#293449'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Self-Contained Pending Approval Block with Inline Filter Drawer */}
      <SectionBlock
        title={langUI === 'bn' ? 'পোস্টের জন্য প্রস্তুত ভিডিও' : 'Videos Ready for Approval'}
        count={filteredPending.length}
        icon={<CheckCircle2 className="h-4 w-4" />}
        filterLabel={langUI === 'bn' ? 'ফিল্টার' : 'Filter'}
        filterOpen={filtersOpen}
        onToggleFilter={() => setFiltersOpen((o) => !o)}
        activeFilterCount={activeFilterCount}
        onResetFilters={() => {
          setSearch('');
          setLangFilter('');
          setPage(1);
        }}
        headerRight={
          <button
            type="button"
            disabled={syncingTg}
            onClick={async () => {
              setSyncingTg(true);
              try {
                const res = await api.syncTelegram();
                swal.toast(res.message, res.ok ? 'success' : 'warning');
                if (res.imported_videos > 0 || res.approvals_processed > 0) onRefreshAll();
              } finally {
                setSyncingTg(false);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-bold text-sky-300 hover:bg-sky-500/20 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingTg ? 'animate-spin' : ''}`} />
            {langUI === 'bn' ? 'টেলিগ্রাম সিঙ্ক' : 'Sync Telegram'}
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
                placeholder={langUI === 'bn' ? 'ভিডিও খুঁজুন...' : 'Search ready videos...'}
                className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] py-2 pl-8 pr-3 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              />
            </div>
            <Select2
              className="w-40"
              value={langFilter}
              onChange={(v) => {
                setLangFilter(v);
                setPage(1);
              }}
              placeholder="Language"
              options={[
                { value: 'en', label: 'English', badge: 'EN' },
                { value: 'bn', label: 'বাংলা', badge: 'BN' },
              ]}
            />
          </div>
        }
      >
        <div className="space-y-4">
          {/* Per-Platform Organization Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPlatformTab('all');
                setPage(1);
              }}
              className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                platformTab === 'all'
                  ? 'border-[#C8FF00] bg-[#C8FF00] text-slate-950'
                  : 'border-slate-800 bg-[#0A0D14] text-slate-400 hover:text-white'
              }`}
            >
              All ({allPending.length})
            </button>
            {PLATFORM_META.map((ch) => {
              const cnt = allPending.filter((r) => (r.platforms || []).includes(ch.id)).length;
              const active = platformTab === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setPlatformTab(ch.id);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'border-[#C8FF00] bg-[#C8FF00]/15 text-[#C8FF00]'
                      : 'border-slate-800 bg-[#0A0D14] text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <SocialBadgeIcon platform={ch.id} size="sm" />
                  <span>{langUI === 'bn' ? ch.bnName : ch.shortName}</span>
                  <span className="font-mono text-[10px] opacity-75">({cnt})</span>
                </button>
              );
            })}
          </div>

          {pagedPending.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0A0D14] py-12 text-center">
              <Video className="mx-auto h-9 w-9 text-slate-600" />
              <p className="mt-2 text-xs font-semibold text-slate-400">All Caught Up ✓</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {pagedPending.map((reel) => (
                <div
                  key={reel.id}
                  className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 sm:flex-row transition hover:border-[#C8FF00]/40"
                >
                  <div className="aspect-[9/16] w-full shrink-0 overflow-hidden rounded-2xl border border-slate-800 bg-black sm:w-40">
                    {reel.video_path ? (
                      <video src={`${reel.video_path}#t=0.1`} preload="metadata" controls playsInline className="h-full w-full bg-black object-contain" />
                    ) : reel.cover_path ? (
                      <img src={reel.cover_path} alt={reel.title} className="h-full w-full object-cover" />
                    ) : null}
                  </div>
                  <div className="flex flex-1 flex-col justify-between space-y-3">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#C8FF00]">#{reel.id} · {reel.duration_sec}s</span>
                        <StatusPill status={reel.status} />
                      </div>
                      <h4 className="mt-1.5 text-base font-bold text-white">{reel.title}</h4>
                      <p className="mt-1.5 line-clamp-3 text-xs text-slate-400">{reel.caption}</p>
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        {reel.platforms.map((p) => (
                          <span key={p} className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2 py-1 text-[10px] font-bold text-slate-300 border border-slate-800">
                            <SocialBadgeIcon platform={p} size="sm" />
                            <span>{p.replace('_shorts', '').replace('_reels', '')}</span>
                          </span>
                        ))}
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#C8FF00]/15 px-2 py-1 font-mono text-[10px] font-bold text-[#C8FF00]">
                          <Clock className="h-3 w-3" /> {reel.scheduled_time}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        disabled={busyId === reel.id}
                        onClick={() => handleAction(reel, 'approve')}
                        className="glow-lime inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-[#C8FF00] px-3 text-[11px] font-extrabold whitespace-nowrap text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                      </button>
                      <button
                        onClick={() => setInspectReel(reel)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white cursor-pointer"
                        title="View details"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        disabled={busyId === reel.id}
                        onClick={() => handleResendTelegram(reel.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                        title="Send to Telegram"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                      <button
                        disabled={busyId === reel.id}
                        onClick={() => handleAction(reel, 'reject')}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                        title="Decline"
                      >
                        <ThumbsDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {filteredPending.length > pageSize && (
            <PaginationBar
              page={page}
              pageSize={pageSize}
              total={filteredPending.length}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              pageSizeOptions={[4, 8, 12]}
            />
          )}
        </div>
      </SectionBlock>

      {/* Block 3: Scheduled, Partial & Failed Publish Recovery Monitor */}
      {publishedReels.length > 0 && (
        <SectionBlock
          icon={<UploadCloud className="h-4 w-4" />}
          title={langUI === 'bn' ? 'শিডিউল, পার্শিয়াল ও ফেইল্ড রিকভারি মনিটর' : 'Scheduled, Partial & Failed Publish Recovery'}
          count={publishedReels.length}
          headerRight={
            <button
              type="button"
              disabled={sendingReport}
              onClick={handleSendDailyTelegramReport}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-bold text-sky-400 hover:bg-sky-500/20 disabled:opacity-50 cursor-pointer"
              title="Send today's publishing report & 1-tap retry button to Telegram"
            >
              {sendingReport ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              {langUI === 'bn' ? 'টেলিগ্রামে ডেইলি রিপোর্ট পাঠান' : 'Send Daily Report to Telegram'}
            </button>
          }
        >
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {publishedReels.slice(0, 10).map((reel) => {
              const pub = (reel.publish_result || {}) as Record<string, any>;
              const liveUrls = (pub.live_urls || {}) as Record<string, string>;
              const pubErrors = (pub.errors || {}) as Record<string, string>;
              const pubHints = (pub.error_hints || {}) as Record<string, string>;
              const succeededChs = (pub.succeeded_channels || Object.keys(liveUrls)) as string[];
              const failedChs = (pub.failed_channels || Object.keys(pubErrors)) as string[];
              const isWaiting = pub.mode === 'scheduled_waiting' || pub.dispatched === false;
              const isAllLive = pub.mode === 'live_published' && failedChs.length === 0;
              const isPartial = pub.mode === 'partial_published' || (succeededChs.length > 0 && failedChs.length > 0);
              const isFailed = !isPartial && (pub.mode === 'publish_failed' || pub.mode === 'publish_needs_setup' || failedChs.length > 0);

              return (
                <div
                  key={reel.id}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border bg-[#0A0D14] p-4 ${
                    isPartial
                      ? 'border-amber-500/45'
                      : isFailed
                      ? 'border-rose-500/45'
                      : isAllLive
                      ? 'border-emerald-500/35'
                      : 'border-slate-800'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#C8FF00]">
                        #{reel.id} · {reel.scheduled_date || 'Today'} {reel.scheduled_time}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          isAllLive
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                            : isPartial
                            ? 'bg-amber-500/15 text-amber-400 border border-amber-500/40'
                            : isFailed
                            ? 'bg-rose-500/15 text-rose-400 border border-rose-500/40'
                            : isWaiting
                            ? 'bg-sky-500/15 text-sky-400 border border-sky-500/30'
                            : 'bg-slate-800 text-slate-300 border border-slate-700'
                        }`}
                      >
                        {isAllLive
                          ? langUI === 'bn'
                            ? 'সব চ্যানেলে লাইভ ✓'
                            : 'ALL LIVE ✓'
                          : isPartial
                          ? langUI === 'bn'
                            ? `আংশিক: ${succeededChs.length} লাইভ · ${failedChs.length} ফেইল্ড`
                            : `PARTIAL: ${succeededChs.length} LIVE · ${failedChs.length} FAILED`
                          : isFailed
                          ? langUI === 'bn'
                            ? `পাবলিশ ফেইল্ড (${failedChs.length})`
                            : `PUBLISH FAILED (${failedChs.length})`
                          : isWaiting
                          ? langUI === 'bn'
                            ? 'শিডিউলের অপেক্ষায়'
                            : 'WAITING FOR SCHEDULE'
                          : langUI === 'bn'
                          ? 'স্টুডিওতে রেডি'
                          : 'READY IN STUDIO'}
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-white">{reel.title}</h4>

                    {/* Already Succeeded Channels (Protected from duplicate uploads!) */}
                    {Object.keys(liveUrls).length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(liveUrls).map(([ch, url]) => (
                          <a
                            key={ch}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-400 hover:bg-emerald-500/20"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            <span>{ch.replace('_', ' ')}</span>
                            <ExternalLink className="h-3 w-3 opacity-80" />
                          </a>
                        ))}
                      </div>
                    )}

                    {/* Failed Channels with Exact Error Reason + Fix Hint + Per-Channel 1-Click Retry */}
                    {Object.keys(pubErrors).length > 0 && (
                      <div className="space-y-2">
                        {Object.entries(pubErrors).map(([ch, err]) => {
                          const rKey = `${reel.id}:${ch}`;
                          return (
                            <div key={ch} className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-2.5 text-xs space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1 font-extrabold uppercase text-rose-400">
                                  <XCircle className="h-3.5 w-3.5 shrink-0" />
                                  <span>{ch.replace('_', ' ')}</span>
                                </span>
                                <button
                                  type="button"
                                  disabled={retryingKey === rKey}
                                  onClick={() => handleRetryChannels(reel, [ch])}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#C8FF00]/50 bg-[#C8FF00] px-2.5 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-[#d8ff40] disabled:opacity-50 cursor-pointer"
                                >
                                  {retryingKey === rKey ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                                  {langUI === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry Channel'}
                                </button>
                              </div>
                              <div className="text-[11px] text-rose-300 break-words">{err}</div>
                              {pubHints[ch] && (
                                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                                  <Lightbulb className="h-3.5 w-3.5 shrink-0" />
                                  <span>{pubHints[ch]}</span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Card Action Bar */}
                  {!isAllLive && (
                    <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                      {failedChs.length > 0 ? (
                        <>
                          <button
                            type="button"
                            disabled={busyId === reel.id}
                            onClick={() => handleDismissErrors(reel)}
                            className="inline-flex h-8 items-center rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-[11px] font-bold whitespace-nowrap text-slate-300 hover:text-white cursor-pointer"
                          >
                            {langUI === 'bn' ? 'স্কিপ' : 'Dismiss'}
                          </button>
                          <button
                            type="button"
                            disabled={retryingKey === `${reel.id}:failed`}
                            onClick={() => handleRetryChannels(reel)}
                            className="glow-lime inline-flex h-8 items-center gap-1 rounded-lg bg-[#C8FF00] px-3 text-[11px] font-extrabold whitespace-nowrap text-slate-950 hover:bg-[#d8ff40] disabled:opacity-50 cursor-pointer"
                          >
                            {retryingKey === `${reel.id}:failed` ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3 w-3" />
                            )}
                            {langUI === 'bn'
                              ? `ফেইল্ড রিট্রাই (${failedChs.length})`
                              : `Retry Failed (${failedChs.length})`}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === reel.id}
                          onClick={() => handlePublishNow(reel)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#C8FF00]/50 bg-[#C8FF00]/15 px-3 text-[11px] font-extrabold whitespace-nowrap text-[#C8FF00] hover:bg-[#C8FF00]/25 disabled:opacity-50 cursor-pointer"
                        >
                          {busyId === reel.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <UploadCloud className="h-3 w-3" />}
                          {langUI === 'bn' ? 'লাইভ পাবলিশ' : 'Publish Now'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </SectionBlock>
      )}

      {/* Detail Inspection Modal (Full Video + Cover + Per-Channel Titles & Fact-Check) */}
      <DetailModal
        open={!!inspectReel}
        onClose={() => setInspectReel(null)}
        maxWidthClass="max-w-4xl"
        badge={inspectReel ? `APPROVAL REVIEW · #${inspectReel.id}` : ''}
        title={inspectReel?.title || ''}
        subtitle={inspectReel ? `Scheduled: ${inspectReel.scheduled_date || 'Today'} ${inspectReel.scheduled_time}` : ''}
        footer={
          inspectReel && (
            <>
              <button
                onClick={() => handleAction(inspectReel, 'reject')}
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-bold text-rose-400 cursor-pointer"
              >
                Reject
              </button>
              <button
                onClick={() => handleAction(inspectReel, 'approve')}
                className="glow-lime rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer"
              >
                Approve & Schedule ✓
              </button>
            </>
          )
        }
      >
        {inspectReel && (
          <div className="space-y-5">
            <ReelChannelPreview
              reel={inspectReel}
              langUI={langUI}
              compact
              onUpdated={(updated) => {
                setInspectReel(updated);
                onRefreshAll();
              }}
            />
            {inspectReel.fact_checks.length > 0 && (
              <div className="space-y-2 border-t border-slate-800 pt-4">
                <div className="text-[10px] font-bold uppercase text-slate-400">Fact-Check Audit</div>
                {inspectReel.fact_checks.map((fc, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs">
                    <span className="text-slate-300">{fc.rewritten_claim || fc.claim}</span>
                    <span className={fc.status === 'verified' ? 'font-bold text-emerald-400' : 'font-bold text-amber-400'}>
                      {fc.status.toUpperCase()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </DetailModal>
    </div>
  );
};

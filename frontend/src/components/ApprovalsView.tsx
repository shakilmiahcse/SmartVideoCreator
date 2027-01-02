import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  Lightbulb,
  Link2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Share2,
  ThumbsDown,
  Trash2,
  UploadCloud,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { api } from '../api';
import type { ReelItem } from '../types';
import { StatusPill } from './DashboardView';
import { ChartTooltip } from './ui/ChartTooltip';
import { DetailModal } from './ui/DetailModal';
import { InfoTip } from './ui/InfoTip';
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
  const [approvingAll, setApprovingAll] = useState(false);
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
  const [shareReel, setShareReel] = useState<ReelItem | null>(null);
  const [shareClientName, setShareClientName] = useState('');
  const [shareExpiresDays, setShareExpiresDays] = useState(7);
  const [shareLinks, setShareLinks] = useState<
    Array<{
      id: number;
      token: string;
      share_path: string;
      client_name: string;
      expires_at: string;
      expired: boolean;
      status: string;
      client_comment: string;
      responded_at: string;
    }>
  >([]);
  const [shareLoading, setShareLoading] = useState(false);
  const [creatingShare, setCreatingShare] = useState(false);
  const [scheduleFilter, setScheduleFilter] = useState<'all' | 'upcoming' | 'attention' | 'live'>('all');

  const openClientShareModal = async (reel: ReelItem) => {
    setShareReel(reel);
    setShareClientName('');
    setShareExpiresDays(7);
    setShareLinks([]);
    setShareLoading(true);
    try {
      const res = await api.listReelShareLinks(reel.id);
      setShareLinks(res.items || []);
    } catch {
      // ignore
    } finally {
      setShareLoading(false);
    }
  };

  const handleGenerateShareLink = async () => {
    if (!shareReel) return;
    setCreatingShare(true);
    try {
      const res = await api.createReelShareLink(shareReel.id, {
        client_name: shareClientName.trim(),
        expires_days: shareExpiresDays,
      });
      const list = await api.listReelShareLinks(shareReel.id);
      setShareLinks(list.items || []);
      const fullUrl = `${window.location.origin}${res.share_path}`;
      try {
        await navigator.clipboard.writeText(fullUrl);
        swal.toast(
          langUI === 'bn' ? 'ক্লায়েন্ট শেয়ার লিংক তৈরি ও কপি হয়েছে ✓' : 'Client Review Link created & copied ✓',
          'success'
        );
      } catch {
        swal.toast(langUI === 'bn' ? 'ক্লায়েন্ট শেয়ার লিংক তৈরি হয়েছে ✓' : 'Client Review Link created ✓', 'success');
      }
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Failed to create share link', 'danger');
    } finally {
      setCreatingShare(false);
    }
  };

  const copyShareUrl = async (sharePath: string, withMessage = false) => {
    const fullUrl = `${window.location.origin}${sharePath}`;
    const txt = withMessage
      ? `Hi! Please review and approve our upcoming video "${shareReel?.title || ''}" here (no login needed):\n${fullUrl}`
      : fullUrl;
    try {
      await navigator.clipboard.writeText(txt);
      swal.toast(
        withMessage
          ? langUI === 'bn'
            ? 'WhatsApp/ইমেইল মেসেজ কপি হয়েছে ✓'
            : 'Share message copied ✓'
          : langUI === 'bn'
          ? 'লিংক কপি হয়েছে ✓'
          : 'Link copied ✓',
        'success'
      );
    } catch {
      swal.toast(fullUrl, 'info');
    }
  };
  const [statusNotice, setStatusNotice] = useState<{ type: 'success' | 'info' | 'warning'; text: string } | null>(null);

  const configuredPublish = settingsMap.daily_publish_time || '19:00';
  const configuredHour = parseInt(configuredPublish.split(':')[0] || '19', 10);

  const allPending = reels.filter((r) => r.status === 'ready_for_approval');
  const publishedReels = reels.filter((r) => r.status === 'published');

  // Auto-poll while any approved reel is actively uploading live in background!
  const hasUploadingLive = publishedReels.some(
    (r) => ((r.publish_result || {}) as Record<string, any>).mode === 'publishing_live'
  );
  useEffect(() => {
    if (!hasUploadingLive) return;
    const t = window.setInterval(() => {
      onRefreshAll();
    }, 3000);
    return () => window.clearInterval(t);
  }, [hasUploadingLive, onRefreshAll]);

  // Chronological Time-Ordered Schedule Pipeline sorting & filtering
  const schedulePipeline = useMemo(() => {
    const classify = (r: ReelItem) => {
      const pub = (r.publish_result || {}) as Record<string, any>;
      const liveUrls = (pub.live_urls || {}) as Record<string, string>;
      const pubErrors = (pub.errors || {}) as Record<string, string>;
      const succeededChs = (pub.succeeded_channels || Object.keys(liveUrls)) as string[];
      const failedChs = (pub.failed_channels || Object.keys(pubErrors)) as string[];
      const isPublishing = pub.mode === 'publishing_live';
      const isWaiting = !isPublishing && (pub.mode === 'scheduled_waiting' || pub.dispatched === false);
      const isPartial = pub.mode === 'partial_published' || (succeededChs.length > 0 && failedChs.length > 0);
      const isFailed = !isPublishing && !isPartial && (pub.mode === 'publish_failed' || pub.mode === 'publish_needs_setup' || failedChs.length > 0);
      const isAllLive = !isPublishing && !isWaiting && !isPartial && !isFailed && (pub.mode === 'live_published' || succeededChs.length > 0);
      // Group rank: 0 = Uploading Now, 1 = Upcoming Scheduled (chronological ASC!), 2 = Needs Retry/Failed, 3 = Live History (newest first)
      const rank = isPublishing ? 0 : isWaiting ? 1 : isPartial || isFailed ? 2 : 3;
      const dtKey = `${r.scheduled_date || '9999-12-31'} ${r.scheduled_time || '23:59'}`;
      return { r, pub, liveUrls, pubErrors, pubHints: (pub.error_hints || {}) as Record<string, string>, succeededChs, failedChs, isPublishing, isWaiting, isPartial, isFailed, isAllLive, rank, dtKey };
    };

    const items = publishedReels.map(classify);
    items.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (a.rank === 1) return a.dtKey.localeCompare(b.dtKey); // Upcoming: soonest first!
      return b.dtKey.localeCompare(a.dtKey) || b.r.id - a.r.id; // Live/Others: latest first!
    });

    return {
      all: items,
      upcomingCount: items.filter((x) => x.isWaiting || x.isPublishing).length,
      attentionCount: items.filter((x) => x.isPartial || x.isFailed).length,
      liveCount: items.filter((x) => x.isAllLive).length,
      filtered: items.filter((x) => {
        if (scheduleFilter === 'upcoming') return x.isWaiting || x.isPublishing;
        if (scheduleFilter === 'attention') return x.isPartial || x.isFailed;
        if (scheduleFilter === 'live') return x.isAllLive;
        return true;
      }),
    };
  }, [publishedReels, scheduleFilter]);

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

  const handleAction = async (reel: ReelItem, action: 'approve' | 'reject' | 'unschedule') => {
    const ok = await swal.confirm({
      title:
        action === 'approve'
          ? langUI === 'bn'
            ? 'রিলটি অ্যাপ্রুভ ও শিডিউল করবেন?'
            : 'Approve & Schedule Reel?'
          : action === 'unschedule'
          ? langUI === 'bn'
            ? 'শিডিউল বাতিল করে পেন্ডিংয়ে ফেরাবেন?'
            : 'Decline / Cancel This Schedule?'
          : langUI === 'bn'
          ? 'রিলটি বাতিল করবেন?'
          : 'Reject This Reel?',
      text: `${reel.title} · ${reel.scheduled_date || 'Today'} ${reel.scheduled_time}`,
      variant: action === 'approve' ? 'question' : 'danger',
      confirmText:
        action === 'approve'
          ? 'Approve ✓'
          : action === 'unschedule'
          ? langUI === 'bn'
            ? 'হ্যাঁ, আনশিডিউল করুন'
            : 'Yes, Unschedule'
          : 'Yes, Reject',
    });
    if (!ok) return;

    setBusyId(reel.id);
    try {
      const res = await api.approveReel(reel.id, {
        action,
        scheduled_date: reel.scheduled_date,
        scheduled_time: reel.scheduled_time,
        platforms: reel.platforms,
      });
      const pubMode = ((res?.publish_result || {}) as Record<string, any>).mode;
      if (action === 'approve') {
        const msg =
          pubMode === 'publishing_live'
            ? langUI === 'bn'
              ? `রিল #${reel.id} অ্যাপ্রুভ হয়েছে ✓ এখন ব্যাকগ্রাউন্ডে লাইভ আপলোড চলছে — নিচে শিডিউল পাইপলাইনে লাইভ স্ট্যাটাস দেখুন।`
              : `Reel #${reel.id} Approved ✓ Uploading live in background — watch live status in the Schedule Pipeline below.`
            : langUI === 'bn'
            ? `রিল #${reel.id} অ্যাপ্রুভ হয়ে ${reel.scheduled_date || 'Today'} ${reel.scheduled_time}-এর শিডিউল পাইপলাইনে যুক্ত হয়েছে ✓`
            : `Reel #${reel.id} Approved & queued in Schedule Pipeline for ${reel.scheduled_date || 'Today'} ${reel.scheduled_time} ✓`;
        setStatusNotice({ type: 'success', text: msg });
        swal.toast(msg, 'success');
      } else if (action === 'unschedule') {
        const msg =
          langUI === 'bn'
            ? `রিল #${reel.id} শিডিউল থেকে সরিয়ে আবার "Ready for Approval"-এ নেওয়া হয়েছে।`
            : `Reel #${reel.id} unscheduled and moved back to Ready for Approval.`;
        setStatusNotice({ type: 'info', text: msg });
        swal.toast(msg, 'info');
      } else {
        const msg = langUI === 'bn' ? `রিল #${reel.id} ডিক্লাইন করা হয়েছে` : `Reel #${reel.id} Rejected`;
        setStatusNotice({ type: 'warning', text: msg });
        swal.toast(msg, 'info');
      }
      setInspectReel(null);
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Action failed', 'danger');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteReel = async (reel: ReelItem) => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'ভিডিওটি স্থায়ীভাবে ডিলিট করবেন?' : 'Permanently Delete This Video?',
      text: `#${reel.id} · ${reel.title}`,
      variant: 'danger',
      confirmText: langUI === 'bn' ? 'হ্যাঁ, ডিলিট করুন' : 'Delete Permanently',
    });
    if (!ok) return;
    setBusyId(reel.id);
    try {
      await api.deleteReel(reel.id);
      const msg = langUI === 'bn' ? `রিল #${reel.id} ডিলিট করা হয়েছে` : `Reel #${reel.id} deleted`;
      setStatusNotice({ type: 'info', text: msg });
      swal.toast(msg, 'info');
      if (inspectReel?.id === reel.id) setInspectReel(null);
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Delete failed', 'danger');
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

  const handleApproveAllVisible = async () => {
    const targets = filteredPending;
    if (targets.length === 0) return;
    const ok = await swal.confirm({
      title:
        langUI === 'bn'
          ? `সব ${targets.length}টি ভিডিও একসাথে অ্যাপ্রুভ করবেন?`
          : `Approve All ${targets.length} Videos?`,
      text:
        langUI === 'bn'
          ? 'প্রতিটি ভিডিও তার নির্ধারিত সময় অনুযায়ী সব সিলেক্টেড চ্যানেলে (FB, YT, IG, TikTok) শিডিউল/পাবলিশ হয়ে যাবে।'
          : 'Each video will be scheduled or published live across all its selected channels (FB, YT, IG, TikTok).',
      variant: 'question',
      confirmText: langUI === 'bn' ? `সব অ্যাপ্রুভ করুন (${targets.length}) ✓` : `Approve All (${targets.length}) ✓`,
    });
    if (!ok) return;
    setApprovingAll(true);
    let doneCount = 0;
    try {
      for (const r of targets) {
        await api.approveReel(r.id, { action: 'approve', scheduled_time: r.scheduled_time || configuredPublish });
        doneCount += 1;
      }
      const msg =
        langUI === 'bn'
          ? `${doneCount}টি ভিডিও একসাথে অ্যাপ্রুভ ও শিডিউল পাইপলাইনে পাঠানো হয়েছে ✓`
          : `${doneCount} videos approved & moved to the Schedule Pipeline ✓`;
      setStatusNotice({ type: 'success', text: msg });
      swal.toast(msg, 'success');
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : `Approved ${doneCount}/${targets.length}`, 'warning');
      onRefreshAll();
    } finally {
      setApprovingAll(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Instant Prominent Confirmation / Live Status Banner (Eliminates Approve confusion!) */}
      {statusNotice && (
        <div
          className={`animate-fade-up flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-bold shadow-sm ${
            statusNotice.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-400'
              : statusNotice.type === 'warning'
              ? 'border-amber-500/40 bg-amber-500/12 text-amber-300'
              : 'border-sky-500/40 bg-sky-500/12 text-sky-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {hasUploadingLive ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{statusNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="rounded-lg p-1 opacity-75 hover:opacity-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Compact Visual Peak Bar */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-3 lg:col-span-4">
          <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#10141F] p-5">
            <span className="text-[11px] font-bold uppercase text-slate-400">
              {langUI === 'bn' ? 'অপেক্ষমাণ' : 'Pending'}
            </span>
            <div className="mt-2 font-mono text-4xl font-black text-[#C8FF00]">{allPending.length}</div>
            <InfoTip
              side="bottom"
              text={
                langUI === 'bn'
                  ? 'মাত্র ১ ক্লিকেই (অথবা টেলিগ্রাম থেকে) অ্যাপ্রুভ করে সব সিলেক্টেড চ্যানেলে শিডিউল/পোস্ট করার জন্য প্রস্তুত ভিডিও।'
                  : 'Videos ready to publish or schedule across all selected channels in 1 click (or via Telegram).'
              }
            >
              <span className="mt-2 text-[11px] text-slate-500 cursor-help border-b border-dotted border-slate-500/40">
                1-Tap Ready
              </span>
            </InfoTip>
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
            <InfoTip
              side="top"
              title={langUI === 'bn' ? 'অডিয়েন্স পিক আওয়ার' : 'Audience Peak Hours'}
              text={
                langUI === 'bn'
                  ? 'দিনের কোন সময়ে আপনার দর্শকরা সোশ্যাল মিডিয়ায় সবচেয়ে বেশি অনলাইনে থাকে — সবুজ বারটি আপনার সেট করা পোস্ট টাইম।'
                  : 'Shows when your audience is most active online — the highlighted lime bar marks your configured posting time.'
              }
            >
              <span className="flex items-center gap-2 text-xs font-bold text-white cursor-help">
                <Clock className="h-3.5 w-3.5 text-[#C8FF00]" />
                {langUI === 'bn' ? 'অডিয়েন্স পিক আওয়ার' : 'Audience Peak Hours'}
              </span>
            </InfoTip>
            <InfoTip
              side="top"
              text={
                langUI === 'bn'
                  ? 'আপনার ডিফল্ট ডেইলি পাবলিশ টাইম (Settings থেকে পরিবর্তন করা যাবে)'
                  : 'Your default daily publish time (configurable in Settings)'
              }
            >
              <span className="rounded-full bg-[#C8FF00] px-2.5 py-0.5 font-mono text-[10px] font-black text-slate-950 cursor-help">
                {configuredPublish}
              </span>
            </InfoTip>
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
          <div className="flex flex-wrap items-center gap-2">
            {filteredPending.length > 1 && (
              <button
                type="button"
                disabled={approvingAll || busyId !== null}
                onClick={handleApproveAllVisible}
                className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] disabled:opacity-60 cursor-pointer"
                title={
                  langUI === 'bn'
                    ? 'তালিকার সব ভিডিও একসাথে অ্যাপ্রুভ ও শিডিউল করুন'
                    : 'Approve & schedule all waiting videos across all channels in one click'
                }
              >
                {approvingAll ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                {approvingAll
                  ? langUI === 'bn'
                    ? 'অ্যাপ্রুভ হচ্ছে...'
                    : 'Approving...'
                  : langUI === 'bn'
                  ? `সব অ্যাপ্রুভ (${filteredPending.length})`
                  : `Approve All (${filteredPending.length})`}
              </button>
            )}
            <InfoTip
              side="bottom"
              title={langUI === 'bn' ? 'কিউ সিঙ্ক ও রিফ্রেশ' : 'Sync & Refresh Queue'}
              text={
                langUI === 'bn'
                  ? 'নতুন ভিডিও, সব চ্যানেলের লাইভ স্ট্যাটাস এবং টেলিগ্রাম বট থেকে করা অ্যাপ্রুভাল একসাথে সিঙ্ক করে।'
                  : 'Refreshes live status across all channels and pulls any approvals or video uploads from your Telegram Bot.'
              }
            >
              <button
                type="button"
                disabled={syncingTg}
                onClick={async () => {
                  setSyncingTg(true);
                  try {
                    const res = await api.syncTelegram().catch(() => null);
                    onRefreshAll();
                    if (res && (res.imported_videos > 0 || res.approvals_processed > 0)) {
                      swal.toast(res.message, 'success');
                    } else {
                      swal.toast(
                        langUI === 'bn'
                          ? 'সব চ্যানেল ও রিমোট কিউ রিফ্রেশ হয়েছে ✓'
                          : 'Approval queue & remote actions refreshed ✓',
                        'success'
                      );
                    }
                  } finally {
                    setSyncingTg(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0A0D14] px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 text-[#C8FF00] ${syncingTg ? 'animate-spin' : ''}`} />
                {langUI === 'bn' ? 'কিউ সিঙ্ক ও রিফ্রেশ' : 'Sync & Refresh'}
              </button>
            </InfoTip>
          </div>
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
                        className="glow-lime inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#C8FF00] px-3 text-[11px] font-extrabold whitespace-nowrap text-slate-950 hover:bg-[#d8ff40] disabled:opacity-70 cursor-pointer"
                      >
                        {busyId === reel.id ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>{langUI === 'bn' ? 'অ্যাপ্রুভ হচ্ছে...' : 'Approving...'}</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{langUI === 'bn' ? 'অ্যাপ্রুভ ও শিডিউল' : 'Approve'}</span>
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => openClientShareModal(reel)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#C8FF00]/40 bg-[#C8FF00]/10 text-[#C8FF00] hover:bg-[#C8FF00]/20 cursor-pointer"
                        title={langUI === 'bn' ? 'ক্লায়েন্ট অ্যাপ্রুভাল শেয়ার লিংক' : 'Client Approval Share Link (No Login)'}
                      >
                        <Share2 className="h-3.5 w-3.5" />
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

      {/* Block 3: Chronological Time-Ordered Visual Schedule & Publish Pipeline */}
      {publishedReels.length > 0 && (
        <SectionBlock
          icon={<CalendarClock className="h-4 w-4" />}
          title={langUI === 'bn' ? 'শিডিউল ও লাইভ পাবলিশ পাইপলাইন (সময় অনুযায়ী)' : 'Scheduled & Live Publish Pipeline (Chronological)'}
          count={schedulePipeline.filtered.length}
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
          <div className="space-y-4">
            {/* Pipeline Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'all' as const, label: langUI === 'bn' ? 'সবগুলো' : 'All', cnt: schedulePipeline.all.length },
                { id: 'upcoming' as const, label: langUI === 'bn' ? 'শিডিউলড / আপলোডিং' : 'Scheduled / Uploading', cnt: schedulePipeline.upcomingCount },
                { id: 'attention' as const, label: langUI === 'bn' ? 'রিট্রাই প্রয়োজন' : 'Needs Retry', cnt: schedulePipeline.attentionCount },
                { id: 'live' as const, label: langUI === 'bn' ? 'লাইভ পাবলিশড' : 'Live History', cnt: schedulePipeline.liveCount },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setScheduleFilter(t.id)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    scheduleFilter === t.id
                      ? 'border-[#C8FF00] bg-[#C8FF00] text-slate-950'
                      : 'border-slate-800 bg-[#0A0D14] text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {t.label} <span className="ml-1 font-mono text-[10px] opacity-80">({t.cnt})</span>
                </button>
              ))}
            </div>

            {/* Connected Time-Ordered Vertical Pipeline Rail */}
            {schedulePipeline.filtered.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0A0D14] py-8 text-center text-xs text-slate-400">
                {langUI === 'bn' ? 'এই ফিল্টারে কোনো ভিডিও নেই।' : 'No videos in this schedule filter.'}
              </div>
            ) : (
              <div className="relative space-y-3">
                {schedulePipeline.filtered.slice(0, 16).map((entry, idx, arr) => {
                  const {
                    r: reel,
                    liveUrls,
                    pubErrors,
                    pubHints,
                    succeededChs,
                    failedChs,
                    isPublishing,
                    isWaiting,
                    isPartial,
                    isFailed,
                    isAllLive,
                  } = entry;
                  const isLast = idx === arr.length - 1;

                  return (
                    <div key={reel.id} className="relative flex gap-3">
                      {/* Left Chronological Timeline Node + Connector */}
                      <div className="flex flex-col items-center pt-1">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 transition ${
                            isPublishing
                              ? 'border-[#C8FF00] bg-[#C8FF00] text-slate-950 animate-pulse'
                              : isWaiting
                              ? 'border-sky-400 bg-sky-500/15 text-sky-400'
                              : isPartial
                              ? 'border-amber-400 bg-amber-500/15 text-amber-400'
                              : isFailed
                              ? 'border-rose-400 bg-rose-500/15 text-rose-400'
                              : 'border-emerald-400 bg-emerald-500/15 text-emerald-400'
                          }`}
                        >
                          {isPublishing ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : isWaiting ? (
                            <Clock className="h-4 w-4" />
                          ) : isAllLive ? (
                            <CheckCircle2 className="h-4 w-4" />
                          ) : (
                            <XCircle className="h-4 w-4" />
                          )}
                        </div>
                        {!isLast && (
                          <div className="my-1 flex flex-1 flex-col items-center">
                            <div className="w-0.5 flex-1 bg-gradient-to-b from-[#C8FF00]/45 via-slate-700 to-slate-800" />
                            <ArrowDown className="h-3.5 w-3.5 -mt-1 text-slate-500" />
                          </div>
                        )}
                      </div>

                      {/* Right Chronological Card */}
                      <div
                        className={`flex-1 rounded-2xl border bg-[#0A0D14] p-4 space-y-3 transition ${
                          isPublishing
                            ? 'border-[#C8FF00]/70 shadow-sm'
                            : isWaiting
                            ? 'border-sky-500/40'
                            : isPartial
                            ? 'border-amber-500/45'
                            : isFailed
                            ? 'border-rose-500/45'
                            : 'border-emerald-500/35'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/12 px-2.5 py-0.5 font-mono text-[10.5px] font-extrabold text-sky-400">
                              <Clock className="h-3 w-3" />
                              {reel.scheduled_date || 'Today'} · {reel.scheduled_time}
                            </span>
                            <span className="font-mono text-xs font-bold text-slate-400">#{reel.id}</span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                isPublishing
                                  ? 'bg-[#C8FF00] text-slate-950'
                                  : isAllLive
                                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                  : isPartial
                                  ? 'bg-amber-500/15 text-amber-400 border border-amber-500/40'
                                  : isFailed
                                  ? 'bg-rose-500/15 text-rose-400 border border-rose-500/40'
                                  : 'bg-sky-500/15 text-sky-400 border border-sky-500/30'
                              }`}
                            >
                              {isPublishing
                                ? langUI === 'bn'
                                  ? 'লাইভ আপলোড হচ্ছে...'
                                  : 'UPLOADING LIVE...'
                                : isAllLive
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
                                : langUI === 'bn'
                                ? 'শিডিউলের অপেক্ষায়'
                                : 'SCHEDULED · WAITING'}
                            </span>
                          </div>

                          {/* Quick Pipeline Actions: Inspect + Unschedule/Decline + Delete */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setInspectReel(reel)}
                              title={langUI === 'bn' ? 'প্রিভিউ দেখুন' : 'Inspect Video'}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-[#10141F] text-slate-300 hover:border-[#C8FF00] hover:text-[#C8FF00] cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>

                            {!isAllLive && !isPublishing && (
                              <button
                                type="button"
                                disabled={busyId === reel.id}
                                onClick={() => handleAction(reel, 'unschedule')}
                                title={langUI === 'bn' ? 'শিডিউল বাতিল করে পেন্ডিংয়ে ফেরান' : 'Decline / Cancel Schedule'}
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 text-[10.5px] font-bold text-amber-400 hover:bg-amber-500/20 disabled:opacity-50 cursor-pointer"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>{langUI === 'bn' ? 'ডিক্লাইন' : 'Unschedule'}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={busyId === reel.id}
                              onClick={() => handleDeleteReel(reel)}
                              title={langUI === 'bn' ? 'ভিডিও ডিলিট করুন' : 'Delete Video'}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="flex items-start gap-3">
                          {reel.cover_path && (
                            <img
                              src={reel.cover_path}
                              alt=""
                              className="h-14 w-9 shrink-0 rounded-lg border border-slate-800 bg-black object-cover"
                            />
                          )}
                          <div className="min-w-0 flex-1 space-y-2">
                            <h4 className="text-sm font-extrabold text-white">{reel.title}</h4>

                            {/* Target / Live Channels Row */}
                            <div className="flex flex-wrap gap-1.5">
                              {Object.keys(liveUrls).length > 0
                                ? Object.entries(liveUrls).map(([ch, url]) => (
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
                                  ))
                                : (reel.platforms || []).map((p) => (
                                    <span
                                      key={p}
                                      className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#10141F] px-2 py-0.5 text-[10.5px] font-bold text-slate-300"
                                    >
                                      <SocialBadgeIcon platform={p} size="sm" />
                                      <span>{p.replace('_shorts', '').replace('_reels', '')}</span>
                                    </span>
                                  ))}
                            </div>
                          </div>
                        </div>

                        {/* Failed Channels with Error Reason + Per-Channel Retry */}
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

                        {/* Action Bar for Scheduled / Failed items */}
                        {!isAllLive && !isPublishing && (
                          <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-slate-800/80 pt-2.5">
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
                                {langUI === 'bn' ? 'এখনই লাইভ পাবলিশ' : 'Publish Now'}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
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

      {/* Client Approval Share Link Modal (Zero Login Required for Client) */}
      <DetailModal
        open={!!shareReel}
        onClose={() => setShareReel(null)}
        badge={shareReel ? `CLIENT REVIEW LINK · #${shareReel.id}` : ''}
        title={langUI === 'bn' ? 'ক্লায়েন্ট অ্যাপ্রুভাল শেয়ার লিংক (লগইন ছাড়াই)' : 'Client Approval Share Link (No Login)'}
        subtitle={
          shareReel
            ? langUI === 'bn'
              ? `"${shareReel.title}" — ক্লায়েন্ট ভিডিও, কভার ও ক্যাপশন দেখে ১-ক্লিকে Approve বা Comment করতে পারবে।`
              : `"${shareReel.title}" — Clients watch, read caption & 1-click Approve or Request Changes without logging in.`
            : ''
        }
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <label className="mb-1 block text-xs font-bold text-slate-300">
                {langUI === 'bn' ? 'ক্লায়েন্টের নাম (অপশনাল)' : 'Client / Reviewer Name (Optional)'}
              </label>
              <input
                type="text"
                value={shareClientName}
                onChange={(e) => setShareClientName(e.target.value)}
                placeholder="e.g. Client Marketing Lead"
                className="w-full rounded-xl border border-slate-700 bg-[#0A0D14] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-5">
              <label className="mb-1 block text-xs font-bold text-slate-300">
                {langUI === 'bn' ? 'লিংকের মেয়াদ' : 'Link Expires In'}
              </label>
              <select
                value={shareExpiresDays}
                onChange={(e) => setShareExpiresDays(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-[#0A0D14] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              >
                <option value={3}>3 {langUI === 'bn' ? 'দিন' : 'Days'}</option>
                <option value={7}>7 {langUI === 'bn' ? 'দিন (Recommended)' : 'Days (Recommended)'}</option>
                <option value={14}>14 {langUI === 'bn' ? 'দিন' : 'Days'}</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            disabled={creatingShare}
            onClick={handleGenerateShareLink}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#C8FF00] px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-95 disabled:opacity-60 cursor-pointer"
          >
            {creatingShare ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
            <span>{langUI === 'bn' ? 'নতুন ক্লায়েন্ট শেয়ার লিংক তৈরি ও কপি করুন' : 'Generate & Copy Client Review Link'}</span>
          </button>

          {/* Existing Share Links & Client Responses */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {langUI === 'bn' ? `তৈরি করা শেয়ার লিংক (${shareLinks.length})` : `Generated Review Links (${shareLinks.length})`}
            </div>
            {shareLoading ? (
              <div className="flex items-center gap-2 py-4 text-xs text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C8FF00]" />
                <span>Loading...</span>
              </div>
            ) : shareLinks.length === 0 ? (
              <p className="text-xs text-slate-400">
                {langUI === 'bn'
                  ? 'এখনো কোনো শেয়ার লিংক তৈরি করা হয়নি — উপরের বাটনে ক্লিক করুন।'
                  : 'No share links generated for this video yet.'}
              </p>
            ) : (
              <div className="space-y-2">
                {shareLinks.map((lnk) => {
                  const fullUrl = `${window.location.origin}${lnk.share_path}`;
                  return (
                    <div key={lnk.id} className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-white">{lnk.client_name || 'Client Link'}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                              lnk.status === 'approved'
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : lnk.status === 'changes_requested'
                                ? 'bg-amber-500/15 text-amber-400'
                                : lnk.expired
                                ? 'bg-rose-500/15 text-rose-400'
                                : 'bg-sky-500/15 text-sky-400'
                            }`}
                          >
                            {lnk.status === 'approved'
                              ? 'Approved ✓'
                              : lnk.status === 'changes_requested'
                              ? 'Changes Requested'
                              : lnk.expired
                              ? 'Expired'
                              : 'Pending Review'}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-slate-500">
                          Exp: {lnk.expires_at ? lnk.expires_at.slice(0, 10) : '—'}
                        </span>
                      </div>

                      {lnk.client_comment && (
                        <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-2.5 py-1.5 text-[11px] text-amber-200">
                          "{lnk.client_comment}"
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          readOnly
                          value={fullUrl}
                          className="flex-1 min-w-[160px] rounded-lg border border-slate-800 bg-[#10141F] px-2.5 py-1.5 font-mono text-[10px] text-slate-300"
                        />
                        <button
                          type="button"
                          onClick={() => copyShareUrl(lnk.share_path, false)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#10141F] px-2.5 py-1.5 text-[10px] font-bold text-slate-200 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                          <span>{langUI === 'bn' ? 'কপি' : 'Copy'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => copyShareUrl(lnk.share_path, true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-[10px] font-bold text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
                        >
                          <span>{langUI === 'bn' ? 'মেসেজ কপি' : 'Copy Msg'}</span>
                        </button>
                        <a
                          href={fullUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-[#10141F] p-1.5 text-slate-300 hover:text-[#C8FF00]"
                          title="Open Preview"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </DetailModal>
    </div>
  );
};

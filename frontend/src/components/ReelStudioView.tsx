import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clapperboard,
  CopyPlus,
  Cpu,
  Download,
  Edit3,
  FileText,
  Film,
  Image as ImageIcon,
  Info,
  Loader2,
  Music,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Terminal,
  Trash2,
  UploadCloud,
  Workflow,
} from 'lucide-react';
import { api } from '../api';
import type { HealthData, HookItem, ReelItem, TabKey, TopicItem } from '../types';
import { StatusPill } from './DashboardView';
import { ActiveEnginesBar } from './ui/ActiveEnginesBar';
import { InfoTip } from './ui/InfoTip';
import { BGM_OPTIONS, QuickEditReelModal } from './ui/QuickEditReelModal';
import { ReelChannelPreview } from './ui/ReelChannelPreview';
import { Select2 } from './ui/Select2';
import { PLATFORM_META, SocialBadgeIcon } from './ui/SocialIcons';
import { useSwal } from './ui/SweetAlert';
import { WorkflowNodeCanvas } from './ui/WorkflowNodeCanvas';

interface Props {
  health: HealthData | null;
  reels: ReelItem[];
  hooks: HookItem[];
  topics: TopicItem[];
  settingsMap: Record<string, string>;
  theme: 'dark' | 'light';
  selectedReelId: number | null;
  prefillTopic?: string;
  prefillHook?: string;
  prefillSchedule?: { date: string; time: string; mode: 'autopilot' | 'direct_upload'; nonce: number } | null;
  langUI: 'en' | 'bn';
  onSelectReel: (id: number | null) => void;
  onNavigate: (tab: TabKey) => void;
  onRefreshAll: () => void;
}

const renderStyleCards = (isLight: boolean) => {
  const bg = isLight ? '#F8FAFC' : '#0F172A';
  const stroke = isLight ? '#CBD5E1' : '#334155';
  const accent = isLight ? '#84CC16' : '#C8FF00';
  const ink = isLight ? '#0F172A' : '#FFFFFF';
  const barDim = isLight ? '#CBD5E1' : '#334155';

  return [
    {
      id: 'motion_cards',
      label: 'Motion Cards',
      svg: (
        <svg viewBox="0 0 64 40" className="h-9 w-full">
          <rect x="4" y="4" width="56" height="32" rx="6" fill={bg} stroke={stroke} />
          <rect x="14" y="22" width="7" height="10" rx="2" fill={barDim} />
          <rect x="25" y="10" width="7" height="22" rx="2" fill={accent} />
          <rect x="36" y="18" width="7" height="14" rx="2" fill={barDim} />
          <rect x="47" y="15" width="7" height="17" rx="2" fill="#38BDF8" />
        </svg>
      ),
    },
    {
      id: 'blocky_3d',
      label: 'Blocky 3D',
      svg: (
        <svg viewBox="0 0 64 40" className="h-9 w-full">
          <rect x="4" y="4" width="56" height="32" rx="6" fill={bg} stroke={stroke} />
          <polygon points="32,8 44,14 32,20 20,14" fill={accent} />
          <polygon points="20,14 32,20 32,32 20,26" fill="#38BDF8" />
          <polygon points="44,14 32,20 32,32 44,26" fill="#A855F7" />
        </svg>
      ),
    },
    {
      id: 'stick_figures',
      label: 'Stick Figures',
      svg: (
        <svg viewBox="0 0 64 40" className="h-9 w-full">
          <rect x="4" y="4" width="56" height="32" rx="6" fill={bg} stroke={stroke} />
          <circle cx="22" cy="14" r="4" fill="none" stroke={ink} strokeWidth="1.8" />
          <line x1="22" y1="18" x2="22" y2="27" stroke={ink} strokeWidth="1.8" />
          <line x1="16" y1="21" x2="28" y2="21" stroke={ink} strokeWidth="1.8" />
          <path d="M 34 28 L 42 20 L 47 23 L 54 12" fill="none" stroke={accent} strokeWidth="2.2" />
        </svg>
      ),
    },
    {
      id: 'linocut',
      label: 'Linocut',
      svg: (
        <svg viewBox="0 0 64 40" className="h-9 w-full">
          <rect x="4" y="4" width="56" height="32" rx="6" fill={bg} stroke={stroke} />
          <polygon points="32,8 48,32 16,32" fill={isLight ? '#1E293B' : '#F8FAFC'} stroke={accent} strokeWidth="1.5" />
          <line x1="24" y1="22" x2="40" y2="22" stroke={isLight ? '#FFFFFF' : '#0F172A'} strokeWidth="2" />
          <line x1="20" y1="27" x2="44" y2="27" stroke={isLight ? '#FFFFFF' : '#0F172A'} strokeWidth="2" />
        </svg>
      ),
    },
    {
      id: 'cats',
      label: 'Mascot Cats',
      svg: (
        <svg viewBox="0 0 64 40" className="h-9 w-full">
          <rect x="4" y="4" width="56" height="32" rx="6" fill={bg} stroke={stroke} />
          <polygon points="22,16 25,8 30,14" fill="none" stroke={accent} strokeWidth="1.5" />
          <polygon points="42,16 39,8 34,14" fill="none" stroke={accent} strokeWidth="1.5" />
          <circle cx="32" cy="22" r="10" fill={isLight ? '#FFFFFF' : '#1E293B'} stroke={ink} strokeWidth="1.5" />
          <circle cx="28" cy="21" r="1.8" fill={accent} />
          <circle cx="36" cy="21" r="1.8" fill={accent} />
        </svg>
      ),
    },
  ];
};

export const ReelStudioView: React.FC<Props> = ({
  health,
  reels,
  hooks,
  topics,
  settingsMap,
  theme,
  selectedReelId,
  prefillTopic,
  prefillHook,
  prefillSchedule,
  langUI,
  onSelectReel,
  onNavigate,
  onRefreshAll,
}) => {
  const swal = useSwal();
  const isLight = theme === 'light';
  const styleCards = renderStyleCards(isLight);
  const configuredApis = new Set(health?.configured_apis || []);
  const [channelTipOpen, setChannelTipOpen] = useState(false);
  const [autoRuleTipOpen, setAutoRuleTipOpen] = useState(false);
  const [showEnginesDrawer, setShowEnginesDrawer] = useState(false);
  const [showRecentStrip, setShowRecentStrip] = useState(false);

  const [topic, setTopic] = useState(prefillTopic || '');
  const [customHook, setCustomHook] = useState('');
  const [niche, setNiche] = useState(settingsMap.default_niche || 'AI Automation & Tech');
  const [language, setLanguage] = useState<'en' | 'bn'>(settingsMap.default_language === 'bn' ? 'bn' : 'en');
  const [style, setStyle] = useState(settingsMap.default_visual_style || 'auto_adaptive');
  const [videoTone, setVideoTone] = useState<'auto_mix' | 'light' | 'dark'>(
    (settingsMap.video_theme_mode as 'auto_mix' | 'light' | 'dark') || 'auto_mix'
  );
  const [customStylePrompt, setCustomStylePrompt] = useState('');
  const [showPresetStyles, setShowPresetStyles] = useState(false);
  const [ctaKeyword, setCtaKeyword] = useState(settingsMap.default_cta_keyword || 'AGENT');
  const [scheduledDate, setScheduledDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [scheduledTime, setScheduledTime] = useState(settingsMap.daily_publish_time || '19:00');
  const [bgmMood, setBgmMood] = useState(settingsMap.bgm_default_mood || 'tech_pulse');
  const [quickEditOpen, setQuickEditOpen] = useState(false);
  const [platforms, setPlatforms] = useState<string[]>([
    'instagram',
    'facebook_reels',
    'tiktok',
    'youtube_shorts',
  ]);
  const [autoTelegram, setAutoTelegram] = useState((settingsMap.auto_send_telegram || 'true') === 'true');
  const [lastSettingsSig, setLastSettingsSig] = useState('');

  const [launching, setLaunching] = useState(false);
  const [studioMode, setStudioMode] = useState<'autopilot' | 'direct_upload'>('autopilot');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadCover, setUploadCover] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadMode, setUploadMode] = useState<'schedule_now' | 'send_approval'>('schedule_now');
  const [uploading, setUploading] = useState(false);
  const [syncingTg, setSyncingTg] = useState(false);

  const [activeReel, setActiveReel] = useState<ReelItem | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'preview' | 'flow' | 'script' | 'qa' | 'logs'>('preview');
  const [previewMode, setPreviewMode] = useState<'video' | 'cover'>('video');
  const [retrying, setRetrying] = useState(false);
  const [cloning, setCloning] = useState(false);
  const [approving, setApproving] = useState(false);
  const [logFilter, setLogFilter] = useState<'all' | 'issues'>('all');

  useEffect(() => {
    if (!selectedReelId && reels.length > 0) {
      onSelectReel(reels[0].id);
    }
  }, [selectedReelId, reels, onSelectReel]);

  useEffect(() => {
    if (prefillTopic) setTopic(prefillTopic);
  }, [prefillTopic]);

  useEffect(() => {
    if (prefillHook !== undefined) setCustomHook(prefillHook);
  }, [prefillHook]);

  useEffect(() => {
    if (!prefillSchedule) return;
    setScheduledDate(prefillSchedule.date);
    setScheduledTime(prefillSchedule.time);
    setStudioMode(prefillSchedule.mode);
  }, [prefillSchedule]);

  useEffect(() => {
    if (!Object.keys(settingsMap).length) return;
    const sig = [
      settingsMap.brand_name || '',
      settingsMap.default_niche || '',
      settingsMap.default_language || '',
      settingsMap.default_visual_style || '',
      settingsMap.default_cta_keyword || '',
      settingsMap.daily_publish_time || '',
      settingsMap.bgm_default_mood || '',
      settingsMap.default_platforms || '',
      settingsMap.auto_send_telegram || '',
    ].join('|');
    if (sig === lastSettingsSig) return;
    if (settingsMap.default_niche) setNiche(settingsMap.default_niche);
    if (settingsMap.default_language === 'bn' || settingsMap.default_language === 'en') setLanguage(settingsMap.default_language);
    if (settingsMap.default_visual_style) setStyle(settingsMap.default_visual_style);
    if (settingsMap.default_cta_keyword) setCtaKeyword(settingsMap.default_cta_keyword);
    if (settingsMap.daily_publish_time) setScheduledTime(settingsMap.daily_publish_time);
    if (settingsMap.bgm_default_mood) setBgmMood(settingsMap.bgm_default_mood);
    if (settingsMap.default_platforms) {
      const pList = settingsMap.default_platforms.split(',').map((s) => s.trim()).filter(Boolean);
      if (pList.length >= 4) {
        setPlatforms(pList);
      } else {
        setPlatforms(['instagram', 'facebook_reels', 'tiktok', 'youtube_shorts']);
      }
    }
    if (settingsMap.auto_send_telegram) setAutoTelegram(settingsMap.auto_send_telegram === 'true');
    setLastSettingsSig(sig);
  }, [settingsMap, lastSettingsSig]);

  useEffect(() => {
    if (!selectedReelId) {
      setActiveReel(null);
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const loadDetail = async () => {
      try {
        const detail = await api.getReel(selectedReelId);
        if (cancelled) return;
        setActiveReel(detail);
        if (detail.status === 'queued' || detail.status === 'running') {
          timer = setTimeout(loadDetail, 1400);
        } else {
          onRefreshAll();
        }
      } catch {
        // ignore transient
      }
    };
    loadDetail();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [selectedReelId]);

  const togglePlatform = (p: string) => {
    setPlatforms((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  };

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLaunching(true);
    try {
      const effectiveStyle =
        style === 'custom' && customStylePrompt.trim()
          ? `custom:${customStylePrompt.trim()}`
          : style === 'custom'
          ? 'auto_adaptive'
          : style;
      const created = await api.generateReel({
        topic: topic.trim() || undefined,
        custom_hook: customHook.trim() || undefined,
        niche,
        language,
        style: effectiveStyle,
        cta_keyword: ctaKeyword.trim() || 'AGENT',
        platforms: platforms.length ? platforms : ['instagram'],
        scheduled_date: scheduledDate,
        scheduled_time: scheduledTime,
        bgm_mood: bgmMood,
        auto_send_telegram: autoTelegram,
      });
      setActiveReel(created);
      onSelectReel(created.id);
      setInspectorTab('preview');
      setPreviewMode('video');
      swal.toast(`Pipeline launched for Reel #${created.id}!`, 'success');
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Failed to start pipeline', 'danger');
    } finally {
      setLaunching(false);
    }
  };

  const handleApprove = async () => {
    if (!activeReel) return;
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'রিলটি অ্যাপ্রুভ ও শিডিউল করবেন?' : 'Approve & Schedule Reel?',
      text: `${activeReel.title} · ${activeReel.scheduled_time}`,
      variant: 'question',
      confirmText: 'Approve ✓',
    });
    if (!ok) return;
    setApproving(true);
    try {
      const updated = await api.approveReel(activeReel.id, { action: 'approve', scheduled_time: activeReel.scheduled_time });
      setActiveReel(updated);
      const prMode = String(((updated.publish_result || {}) as Record<string, unknown>).mode || '');
      swal.toast(
        prMode === 'publishing_live'
          ? langUI === 'bn'
            ? `রিল #${activeReel.id} অ্যাপ্রুভ হয়েছে! এখন ব্যাকগ্রাউন্ডে লাইভ আপলোড হচ্ছে ✓`
            : `Reel #${activeReel.id} approved! Uploading live in background ✓`
          : langUI === 'bn'
          ? `রিল #${activeReel.id} অ্যাপ্রুভ ও ${activeReel.scheduled_time}-এ শিডিউল হয়েছে ✓`
          : `Reel #${activeReel.id} approved & scheduled for ${activeReel.scheduled_time} ✓`,
        'success'
      );
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Approve failed', 'danger');
    } finally {
      setApproving(false);
    }
  };

  const handleSendTelegram = async () => {
    if (!activeReel) return;
    const res = await api.sendTelegram(activeReel.id);
    swal.toast(res.sent ? 'Sent video to Telegram ✓' : `Telegram: ${res.reason}`, res.sent ? 'success' : 'warning');
    onRefreshAll();
  };

  const handleDelete = async (id: number) => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'ভিডিওটি ডিলিট করবেন?' : 'Delete This Video?',
      text: langUI === 'bn' ? 'ভিডিওটি এবং এর সব তথ্য স্থায়ীভাবে মুছে যাবে।' : 'This video and its details will be permanently removed.',
      variant: 'danger',
      confirmText: langUI === 'bn' ? 'হ্যাঁ, ডিলিট করুন' : 'Yes, Delete',
    });
    if (!ok) return;
    await api.deleteReel(id);
    if (selectedReelId === id) {
      onSelectReel(null);
      setActiveReel(null);
    }
    swal.toast('Reel deleted', 'info');
    onRefreshAll();
  };

  const handleDirectUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      swal.toast(langUI === 'bn' ? 'প্রথমে একটি ভিডিও ফাইল বেছে নিন' : 'Please select a video file first', 'warning');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('video', uploadFile);
      if (uploadCover) fd.append('cover', uploadCover);
      fd.append('title', uploadTitle.trim() || uploadFile.name.replace(/\.[^.]+$/, ''));
      fd.append('caption', uploadCaption.trim());
      fd.append('platforms', (platforms.length ? platforms : ['instagram']).join(','));
      fd.append('scheduled_date', scheduledDate);
      fd.append('scheduled_time', scheduledTime);
      fd.append('publish_mode', uploadMode);
      fd.append('auto_send_telegram', autoTelegram ? 'true' : 'false');

      const created = await api.uploadDirectVideo(fd);
      setActiveReel(created);
      onSelectReel(created.id);
      setUploadFile(null);
      setUploadCover(null);
      setUploadTitle('');
      setUploadCaption('');
      swal.toast(
        uploadMode === 'schedule_now'
          ? `Uploaded & scheduled for ${scheduledTime} across ${platforms.length} channels ✓`
          : 'Uploaded & sent to Ready-to-Post queue ✓',
        'success'
      );
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Upload failed', 'danger');
    } finally {
      setUploading(false);
    }
  };

  const handleSyncTelegram = async () => {
    setSyncingTg(true);
    try {
      const res = await api.syncTelegram();
      swal.toast(res.message, res.ok ? 'success' : 'warning');
      if (res.imported_videos > 0 || res.approvals_processed > 0) {
        onRefreshAll();
      }
    } finally {
      setSyncingTg(false);
    }
  };

  const handleRetryActive = async () => {
    if (!activeReel) return;
    setRetrying(true);
    try {
      const updated = await api.retryReel(activeReel.id);
      setActiveReel(updated);
      setInspectorTab('flow');
      swal.toast(langUI === 'bn' ? `ভিডিও #${activeReel.id} আবার রান হচ্ছে ↻` : `Retrying Reel #${activeReel.id} ↻`, 'success');
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Retry failed', 'danger');
    } finally {
      setRetrying(false);
    }
  };

  const handleCloneActive = async () => {
    if (!activeReel) return;
    setCloning(true);
    try {
      const created = await api.duplicateReel(activeReel.id);
      setActiveReel(created);
      onSelectReel(created.id);
      setInspectorTab('flow');
      swal.toast(langUI === 'bn' ? `নতুন ক্লোন #${created.id} তৈরি হচ্ছে ✓` : `Cloned into Reel #${created.id} ✓`, 'success');
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Clone failed', 'danger');
    } finally {
      setCloning(false);
    }
  };

  // Show ALL workspace topics (never hide newly scanned EN/BN brand topics when toggling language!).
  // Sort priority: Brand/Analysis NEW topics first -> matching video language -> highest score -> newest ID.
  const effectiveTopics = useMemo(() => {
    const brandNicheL = (settingsMap.default_niche || '').trim().toLowerCase();
    return topics.slice().sort((a, b) => {
      const aNew = a.status === 'not_yet' ? 1 : 0;
      const bNew = b.status === 'not_yet' ? 1 : 0;
      if (aNew !== bNew) return bNew - aNew;

      const aBrand =
        (a.notes || '').toLowerCase().includes('brand scan') ||
        (a.notes || '').toLowerCase().includes('dual analytics') ||
        (brandNicheL && (a.niche || '').toLowerCase() === brandNicheL)
          ? 1
          : 0;
      const bBrand =
        (b.notes || '').toLowerCase().includes('brand scan') ||
        (b.notes || '').toLowerCase().includes('dual analytics') ||
        (brandNicheL && (b.niche || '').toLowerCase() === brandNicheL)
          ? 1
          : 0;
      if (aBrand !== bBrand) return bBrand - aBrand;

      const aLang = (a.language || 'en') === language ? 1 : 0;
      const bLang = (b.language || 'en') === language ? 1 : 0;
      if (aLang !== bLang) return bLang - aLang;

      if ((b.outlier_score || 0) !== (a.outlier_score || 0)) return (b.outlier_score || 0) - (a.outlier_score || 0);
      return (b.id || 0) - (a.id || 0);
    });
  }, [topics, language, settingsMap.default_niche]);

  const topicOptions = effectiveTopics.map((t) => ({
    value: t.topic,
    label: t.topic,
    badge: t.status === 'not_yet' ? 'NEW' : 'DONE',
    sublabel: `${t.niche} · ${t.language === 'bn' ? 'বাংলা' : 'EN'} · ${t.outlier_score}×`,
  }));

  // Dynamic Topic -> Relevant Hook ranking (shows ALL brand hooks, ranking topic matches & active language first!)
  const { hookOptions, bestMatchedHook } = useMemo(() => {
    const tokenize = (txt: string) =>
      new Set(
        (txt || '')
          .toLowerCase()
          .match(/[\w\u0980-\u09FF]{2,}/g) || []
      );
    const topicTokens = tokenize(topic);
    const pool = hooks;

    const scored = pool.map((h) => {
      const cat = (h.category || '').trim();
      const isPair = cat.toLowerCase().startsWith('pair:');
      const pairTokens = isPair ? tokenize(cat.slice(5)) : new Set<string>();
      const hookTokens = tokenize(`${h.hook_text} ${cat}`);

      let shared = 0;
      let pairShared = 0;
      topicTokens.forEach((tok) => {
        if (hookTokens.has(tok)) shared += 1;
        if (pairTokens.has(tok)) pairShared += 1;
      });

      const isMatched = topic.trim().length > 0 && (pairShared >= 2 || shared >= 2 || (isPair && pairShared >= 1));
      const langBonus = (h.language || 'en') === language ? 12 : 0;
      const brandBonus = isPair || cat.toLowerCase().includes('brand') || cat.toLowerCase().includes('dual') ? 16 : 0;
      const score =
        (isMatched ? 120 : 0) +
        pairShared * 35 +
        shared * 18 +
        brandBonus +
        langBonus +
        (h.outlier_multiplier || 0) -
        Math.min(10, (h.times_used || 0) * 2);
      return { h, score, isMatched };
    });

    scored.sort((a, b) => b.score - a.score || (b.h.id || 0) - (a.h.id || 0));
    const topMatch = scored.find((x) => x.isMatched)?.h || null;

    const opts = [
      {
        value: '__auto__',
        label:
          langUI === 'bn'
            ? 'অটো-ম্যাচ (এই টপিক ও ক্যাপশনের জন্য সেরা হুক তৈরি)'
            : 'Auto-Match (Craft best hook specifically for this topic)',
        badge: 'AUTO',
        sublabel:
          langUI === 'bn'
            ? 'টপিকের সাথে মিল থাকা হুক নেয়, না থাকলে নতুন রিলেভ্যান্ট হুক লিখে দেয়'
            : 'Matches topic hook first; otherwise writes a fresh cohesive hook',
      },
      ...scored.map(({ h, isMatched }) => ({
        value: h.hook_text,
        label: h.hook_text,
        badge: isMatched ? 'MATCH' : `${h.outlier_multiplier}×`,
        sublabel: `${h.category.replace(/^Pair:\s*/i, 'Topic: ')} · ${h.language === 'bn' ? 'বাংলা' : 'EN'}`,
      })),
    ];

    return { hookOptions: opts, bestMatchedHook: topMatch };
  }, [hooks, language, topic, langUI]);

  const isChannelConnected = (chId: string) =>
    configuredApis.has('postiz_api_key') ||
    (chId === 'facebook_reels' && configuredApis.has('facebook_page_access_token')) ||
    (chId === 'instagram' && configuredApis.has('meta_access_token')) ||
    (chId === 'youtube_shorts' && configuredApis.has('youtube_api_key')) ||
    (chId === 'tiktok' && configuredApis.has('tiktok_access_token'));

  const renderChannelSelector = () => (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="relative flex items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-300">
            {langUI === 'bn' ? 'পাবলিশিং চ্যানেল (সব সিলেক্টেড)' : 'Publish Channels (All Selected)'}
          </span>
          <button
            type="button"
            onClick={() => setChannelTipOpen((v) => !v)}
            onMouseEnter={() => setChannelTipOpen(true)}
            onMouseLeave={() => setChannelTipOpen(false)}
            className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-slate-700 bg-[#0A0D14] text-slate-400 hover:border-[#C8FF00] hover:text-[#C8FF00] cursor-pointer"
            aria-label="Channel selection help"
          >
            <Info className="h-2.5 w-2.5" />
          </button>

          {channelTipOpen && (
            <div className="animate-fade-up absolute bottom-full left-0 z-30 mb-2 w-72 rounded-xl border border-slate-700 bg-[#10141F] p-3 text-[11px] leading-relaxed text-slate-200 shadow-2xl">
              <div className="font-extrabold text-[#C8FF00]">
                {langUI === 'bn' ? 'এগুলো কেন সিলেক্ট করবেন?' : 'Why select these channels?'}
              </div>
              <p className="mt-1 text-slate-300">
                {langUI === 'bn'
                  ? 'ভিডিওটি অ্যাপ্রুভ হওয়ার পর নির্ধারিত সময়ে সিলেক্ট করা সব প্ল্যাটফর্মে একসাথে অটো-পাবলিশ হবে। কোনো চ্যানেল বাদ দিতে চাইলে সেটিতে ক্লিক করুন।'
                  : 'Once approved, this video will automatically publish at your scheduled time to every selected channel. Click any channel to toggle it on or off.'}
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() =>
            setPlatforms(
              platforms.length === PLATFORM_META.length
                ? ['instagram']
                : PLATFORM_META.map((p) => p.id)
            )
          }
          className="text-[10px] font-bold text-[#C8FF00] hover:underline cursor-pointer"
        >
          {platforms.length === PLATFORM_META.length
            ? langUI === 'bn'
              ? 'সব ৪টি চালু ✓'
              : 'All 4 Active ✓'
            : langUI === 'bn'
            ? 'সবগুলো সিলেক্ট করুন'
            : 'Select All'}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {PLATFORM_META.map((p) => {
          const active = platforms.includes(p.id);
          const connected = isChannelConnected(p.id);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => togglePlatform(p.id)}
              title={
                connected
                  ? `${p.name}: Live API Connected — will auto-publish when approved`
                  : `${p.name}: Selected for multi-channel schedule (Connect API in Settings for live auto-post)`
              }
              className={`flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                active
                  ? 'border-[#C8FF00]/60 bg-[#C8FF00]/12 text-white'
                  : 'border-slate-800 bg-[#0A0D14] text-slate-400'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <SocialBadgeIcon platform={p.id} size="sm" />
                <span className="truncate">{langUI === 'bn' ? p.bnName : p.shortName}</span>
              </span>
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  connected ? 'bg-emerald-400' : active ? 'bg-[#C8FF00]' : 'bg-slate-600'
                }`}
              />
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Compact Optional Toolbar (Engines & Recent Videos tucked cleanly behind toggle buttons!) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowEnginesDrawer((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
              showEnginesDrawer
                ? 'border-[#C8FF00] bg-[#C8FF00]/15 text-[#C8FF00]'
                : 'border-slate-800 bg-[#10141F] text-slate-300 hover:border-[#C8FF00]/50'
            }`}
          >
            <Cpu className="h-3.5 w-3.5 text-[#C8FF00]" />
            <span>{langUI === 'bn' ? 'অ্যাক্টিভ ইঞ্জিন ও API' : 'Engines & APIs'}</span>
            <span className="rounded-full bg-[#0A0D14] px-1.5 py-0.5 font-mono text-[10px] text-emerald-400">
              {health?.configured_api_count ?? 0}
            </span>
          </button>

          {reels.length > 0 && (
            <button
              type="button"
              onClick={() => setShowRecentStrip((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                showRecentStrip
                  ? 'border-[#C8FF00] bg-[#C8FF00]/15 text-[#C8FF00]'
                  : 'border-slate-800 bg-[#10141F] text-slate-300 hover:border-[#C8FF00]/50'
              }`}
            >
              <Film className="h-3.5 w-3.5 text-[#C8FF00]" />
              <span>{langUI === 'bn' ? 'সাম্প্রতিক ভিডিও' : 'Recent Videos'}</span>
              <span className="rounded-full bg-[#0A0D14] px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                {reels.length}
              </span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => onNavigate('executions')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#10141F] px-3 py-1.5 text-xs font-bold text-slate-300 hover:border-[#C8FF00]/50 hover:text-[#C8FF00] cursor-pointer"
        >
          <Workflow className="h-3.5 w-3.5 text-[#C8FF00]" />
          <span>{langUI === 'bn' ? 'সব রান ও ২৪/৭ লগস →' : 'All Runs & 24/7 Logs →'}</span>
        </button>
      </div>

      {/* Expandable Active Video Engines & Connected APIs Panel */}
      {showEnginesDrawer && (
        <div className="animate-fade-up">
          <ActiveEnginesBar
            health={health}
            langUI={langUI}
            onOpenSettings={() => onNavigate('settings')}
          />
        </div>
      )}

      {/* Expandable Horizontal 9:16 Filmstrip */}
      {showRecentStrip && reels.length > 0 && (
        <div className="animate-fade-up flex items-center gap-3 overflow-x-auto pb-1">
          {reels.map((r) => {
            const selected = selectedReelId === r.id;
            return (
              <div
                key={r.id}
                onClick={() => onSelectReel(r.id)}
                className={`group relative flex shrink-0 items-center gap-2.5 rounded-2xl border p-2 pr-3 transition cursor-pointer ${
                  selected
                    ? 'border-[#C8FF00] bg-[#C8FF00]/10 shadow-md'
                    : 'border-slate-800 bg-[#10141F] hover:border-slate-700'
                }`}
              >
                <div className="h-14 w-9 shrink-0 overflow-hidden rounded-lg bg-black">
                  {r.cover_path ? (
                    <img src={r.cover_path} alt={r.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-600">
                      <Clapperboard className="h-3.5 w-3.5" />
                    </div>
                  )}
                </div>
                <div className="w-36 min-w-0">
                  <div className="truncate text-xs font-bold text-white">{r.title}</div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <StatusPill status={r.status} />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(r.id);
                  }}
                  className="rounded-lg p-1 text-slate-500 opacity-0 transition group-hover:opacity-100 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* LEFT: Dual-Mode Studio Switcher (Mode 1: Auto-Pilot AI | Mode 2: Direct Upload & Schedule) */}
        <div className="space-y-4 xl:col-span-5">
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-800 bg-[#10141F] p-1.5 shadow-sm">
            <button
              type="button"
              onClick={() => setStudioMode('autopilot')}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-extrabold transition cursor-pointer ${
                studioMode === 'autopilot'
                  ? 'bg-[#C8FF00] text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              {langUI === 'bn' ? 'মোড ১: অটো-জেনারেট' : 'Mode 1 · Auto AI'}
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('direct_upload')}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-extrabold transition cursor-pointer ${
                studioMode === 'direct_upload'
                  ? 'bg-[#C8FF00] text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <UploadCloud className="h-3.5 w-3.5" />
              {langUI === 'bn' ? 'মোড ২: ডাইরেক্ট আপলোড' : 'Mode 2 · Direct Upload'}
            </button>
          </div>

          {studioMode === 'autopilot' ? (
            <form
              onSubmit={handleLaunch}
              className="rounded-2xl border border-slate-800/80 bg-[#10141F] p-5 space-y-4 h-fit"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                    <Cpu className="h-4 w-4 shrink-0 text-[#C8FF00]" />
                    <span className="truncate">
                      {langUI === 'bn' ? 'অটোমেটিক AI ভিডিও + অ্যাপ্রুভাল' : 'Auto-Pilot Video Creator'}
                    </span>
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                    <span className="text-emerald-400">
                      {settingsMap.autopilot_enabled !== 'false'
                        ? `● Auto-Pilot (${settingsMap.autopilot_frequency || 'daily'})`
                        : 'On-Demand AI Mode'}
                    </span>
                    {settingsMap.brand_name && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold text-sky-400">
                        <Building2 className="h-2.5 w-2.5" />
                        {settingsMap.brand_name}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setLanguage('en')}
                    className={`rounded-md px-2.5 py-1 font-bold cursor-pointer ${
                      language === 'en' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400'
                    }`}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => setLanguage('bn')}
                    className={`rounded-md px-2.5 py-1 font-bold cursor-pointer ${
                      language === 'bn' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400'
                    }`}
                  >
                    বাংলা
                  </button>
                </div>
              </div>

          {/* Topic Input + Select2 Content Map Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-300">
                {langUI === 'bn' ? '১. টপিক বাছুন (অথবা অটো রাখুন)' : '1. Video Topic (or leave blank for Smart Auto)'}
              </span>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAutoRuleTipOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-[#0A0D14] px-2 py-0.5 text-[10px] font-bold text-slate-300 hover:border-[#C8FF00] hover:text-[#C8FF00] cursor-pointer"
                >
                  <Info className="h-3 w-3" />
                  <span>{langUI === 'bn' ? 'অটো রুলস' : 'Auto Rules'}</span>
                </button>
                {autoRuleTipOpen && (
                  <div className="animate-fade-up absolute right-0 top-full z-30 mt-2 w-80 rounded-xl border border-slate-700 bg-[#10141F] p-3.5 text-[11px] leading-relaxed text-slate-200 shadow-2xl space-y-1.5">
                    <div className="font-extrabold text-[#C8FF00]">
                      {langUI === 'bn' ? 'স্মার্ট অটো-সিলেকশন কীভাবে কাজ করে?' : 'How Smart Auto-Selection Works'}
                    </div>
                    <p>
                      <strong className="text-white">{langUI === 'bn' ? '১. টপিক:' : '1. Topic:'}</strong>{' '}
                      {langUI === 'bn'
                        ? 'আপনার অ্যাক্টিভ ব্র্যান্ডের অব্যবহৃত (NEW) টপিক আগে বাছে এবং সর্বশেষ ৫টি ভিডিওর টপিক রিপিট করে না।'
                        : 'Picks the highest brand-relevant unused (NEW) topic and skips the last 5 used topics.'}
                    </p>
                    <p>
                      <strong className="text-white">{langUI === 'bn' ? '২. হুক ও ক্যাপশন ম্যাচ:' : '2. Topic-Matched Hook:'}</strong>{' '}
                      {langUI === 'bn'
                        ? 'আগে টপিকের সাথে সরাসরি মিল থাকা হুক খোঁজে। মিল না থাকলে অপ্রাসঙ্গিক পুরোনো হুক না বসিয়ে, ওই টপিক ও ক্যাপশনের জন্য নতুন মানানসই হুক অটো তৈরি করে।'
                        : 'Finds a hook directly paired/matched to your topic first. If none matches, AI crafts a brand-new hook tailored to that exact topic & caption — never an unrelated hook.'}
                    </p>
                  </div>
                )}
              </div>
            </div>
            <Select2
              value={topicOptions.some((o) => o.value === topic) ? topic : ''}
              onChange={(v) => {
                setTopic(v);
                // Clear unrelated previous hook so topic↔hook stays cohesive
                setCustomHook('');
              }}
              placeholder={langUI === 'bn' ? 'টপিক প্ল্যানার থেকে বেছে নিন...' : 'Choose a topic from your planner...'}
              searchPlaceholder="Search topics..."
              options={topicOptions}
            />
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={language === 'bn' ? 'অথবা নিজে টপিক লিখুন (ফাঁকা = ব্র্যান্ড অটো-পিক)' : 'Or type custom topic (blank = Smart Brand Auto-Pick)'}
              className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-[#C8FF00] focus:outline-none"
            />
          </div>

          {/* Dynamic Topic-Matched Hook Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-300">
                {langUI === 'bn' ? '২. ওপেনিং হুক (টপিক অনুযায়ী ডায়নামিক)' : '2. Opening Hook (Topic-Matched)'}
              </span>
              <span className="text-[10px] font-bold text-emerald-400">
                {customHook.trim()
                  ? langUI === 'bn'
                    ? 'কাস্টম হুক সেট'
                    : 'Custom Hook Set'
                  : bestMatchedHook
                  ? langUI === 'bn'
                    ? 'ম্যাচিং হুক পাওয়া গেছে ✓'
                    : 'Matched Hook Ready ✓'
                  : langUI === 'bn'
                  ? 'টপিক অনুযায়ী অটো তৈরি হবে'
                  : 'AI Auto-Craft for Topic'}
              </span>
            </div>
            <Select2
              value={customHook ? (hookOptions.some((o) => o.value === customHook) ? customHook : '') : '__auto__'}
              onChange={(v) => setCustomHook(v === '__auto__' ? '' : v)}
              placeholder={langUI === 'bn' ? 'টপিকের সাথে মানানসই হুক বেছে নিন...' : 'Choose a topic-matched opening line...'}
              searchPlaceholder="Search opening lines..."
              options={hookOptions}
            />
            {topic.trim() && bestMatchedHook && !customHook.trim() && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[11px]">
                <span className="truncate text-emerald-300">
                  <strong>{langUI === 'bn' ? 'ম্যাচড হুক:' : 'Matched:'}</strong> {bestMatchedHook.hook_text}
                </span>
                <button
                  type="button"
                  onClick={() => setCustomHook(bestMatchedHook.hook_text)}
                  className="shrink-0 rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                >
                  {langUI === 'bn' ? 'অ্যাপ্লাই' : 'Use'}
                </button>
              </div>
            )}
            <input
              value={customHook}
              onChange={(e) => setCustomHook(e.target.value)}
              placeholder={
                language === 'bn'
                  ? 'ফাঁকা রাখলে টপিক ও ক্যাপশনের সাথে মানানসই হুক অটো তৈরি হবে'
                  : 'Leave blank to auto-match or craft a hook tailored to this topic'
              }
              className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-[#C8FF00] focus:outline-none"
            />
          </div>

          {/* Dynamic Trend-Adaptive Visual Direction */}
          <div className="space-y-2 rounded-2xl border border-slate-800 bg-[#0A0D14] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold text-white">
                {langUI === 'bn' ? '৩. ভিজুয়াল স্টাইল' : '3. Visual Look'}
              </span>
              <div className="flex items-center gap-2">
                {/* Video Brightness / Theme Mode Toggle (Auto Mix | Bright Light | Dark) */}
                <InfoTip
                  side="top"
                  title={langUI === 'bn' ? 'ভিডিও ব্যাকগ্রাউন্ড টোন' : 'Video Background Tone'}
                  text={
                    langUI === 'bn'
                      ? 'Auto Mix: প্রতিটি ভিডিওতে আলাদা লাইট/ডার্ক কালার মিক্স করবে। Light: উজ্জ্বল সাদা/ডে-লাইট। Dark: ডার্ক সিনেমাটিক।'
                      : 'Auto Mix rotates bright & dark themes per video for variety. Light uses bright editorial themes; Dark uses moody themes.'
                  }
                >
                  <div className="inline-flex rounded-lg border border-slate-800 bg-[#10141F] p-0.5 text-[10px]">
                    {(
                      [
                        { id: 'auto_mix', label: langUI === 'bn' ? 'অটো মিক্স' : 'Auto Mix' },
                        { id: 'light', label: langUI === 'bn' ? 'লাইট' : 'Light' },
                        { id: 'dark', label: langUI === 'bn' ? 'ডার্ক' : 'Dark' },
                      ] as const
                    ).map((tm) => (
                      <button
                        key={tm.id}
                        type="button"
                        onClick={() => {
                          setVideoTone(tm.id);
                          api.updateSettings({ video_theme_mode: tm.id }).catch(() => {});
                        }}
                        className={`rounded-md px-2 py-0.5 font-bold transition cursor-pointer ${
                          videoTone === tm.id ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {tm.label}
                      </button>
                    ))}
                  </div>
                </InfoTip>
                <button
                  type="button"
                  onClick={() => setShowPresetStyles((s) => !s)}
                  className="text-[10.5px] font-bold text-[#C8FF00] hover:underline cursor-pointer"
                >
                  {showPresetStyles
                    ? langUI === 'bn'
                      ? 'প্রিসেট লুকান'
                      : 'Hide Presets'
                    : langUI === 'bn'
                    ? 'প্রিসেট'
                    : 'Presets'}
                </button>
              </div>
            </div>

            {/* Top 3 Freedom Modes: Auto-Adaptive (Trend AI) | Human Realistic | Custom Direction */}
            <div className="grid grid-cols-3 gap-1.5">
              {[
                {
                  id: 'auto_adaptive',
                  title: langUI === 'bn' ? 'অটো-ট্রেন্ড AI' : 'Auto-Adaptive',
                  sub: langUI === 'bn' ? 'কম্পিটিটর অনুযায়ী ফ্রি' : 'Follows Viral DNA',
                },
                {
                  id: 'cinematic_human',
                  title: langUI === 'bn' ? 'হিউম্যান / রিয়েল' : 'Human / Real',
                  sub: langUI === 'bn' ? 'ফটোরিয়েলিস্টিক সিন' : 'Cinematic Photo',
                },
                {
                  id: 'custom',
                  title: langUI === 'bn' ? 'কাস্টম স্টাইল' : 'Custom Style',
                  sub: langUI === 'bn' ? 'নিজের মতো লিখুন' : 'Free Direction',
                },
              ].map((m) => {
                const active = style === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setStyle(m.id)}
                    className={`rounded-xl border px-2.5 py-2 text-left transition cursor-pointer ${
                      active
                        ? 'border-[#C8FF00] bg-[#C8FF00]/15'
                        : 'border-slate-800 bg-[#10141F] hover:border-slate-700'
                    }`}
                  >
                    <div className={`truncate text-[11px] font-extrabold ${active ? 'text-[#C8FF00]' : 'text-white'}`}>
                      {m.title}
                    </div>
                    <div className="truncate text-[9.5px] text-slate-400">{m.sub}</div>
                  </button>
                );
              })}
            </div>

            {style === 'custom' && (
              <input
                value={customStylePrompt}
                onChange={(e) => setCustomStylePrompt(e.target.value)}
                placeholder={
                  langUI === 'bn'
                    ? 'যেকোনো ভিজুয়াল স্টাইল লিখুন (যেমন: আধুনিক ঢাকা অফিসে ফাউন্ডার + ক্লিন সফটওয়্যার ডেমো)...'
                    : 'Describe any visual look (e.g. Modern Dhaka founder in office + crisp SaaS demo, moody cinema)...'
                }
                className="w-full rounded-xl border border-slate-700 bg-[#10141F] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-[#C8FF00] focus:outline-none"
              />
            )}

            {/* Optional Classic Graphic Presets (Collapsed by default unless picked or expanded!) */}
            {(showPresetStyles || styleCards.some((c) => c.id === style)) && (
              <div className="grid grid-cols-5 gap-1.5 pt-1">
                {styleCards.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStyle(opt.id)}
                    title={opt.label}
                    className={`rounded-xl border p-1.5 text-center transition hover:-translate-y-0.5 cursor-pointer ${
                      style === opt.id
                        ? 'border-[#C8FF00] bg-[#C8FF00]/12'
                        : 'border-slate-800 bg-[#0B0E17] hover:border-slate-700'
                    }`}
                  >
                    <div className="mx-auto max-h-8 overflow-hidden flex items-center justify-center [&>svg]:h-7 [&>svg]:w-auto">
                      {opt.svg}
                    </div>
                    <div className="mt-1 truncate text-[10px] font-bold leading-tight text-white">{opt.label}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Compact Branded Channels & Schedule Row */}
          <div className="space-y-2.5">
            {renderChannelSelector()}
            {/* Background Music (Auto-Ducked BGM) Picker */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px]">
                <InfoTip
                  side="top"
                  title={langUI === 'bn' ? 'অটো-ডাকিং মিউজিক (Auto-Duck)' : 'Auto-Duck Background Music'}
                  text={
                    langUI === 'bn'
                      ? 'ভয়েসওভার বলার সময় ব্যাকগ্রাউন্ড মিউজিক অটো হালকা হয়ে যায়, যাতে কথা পরিষ্কার শোনা যায় এবং কপিরাইট ফ্রি থাকে।'
                      : 'Royalty-free background music that automatically lowers volume while narration speaks.'
                  }
                >
                  <span className="inline-flex items-center gap-1 font-bold text-slate-400 cursor-help border-b border-dotted border-slate-500/40">
                    <Music className="h-3 w-3 text-[#C8FF00]" />
                    {langUI === 'bn' ? 'ব্যাকগ্রাউন্ড মিউজিক (অটো-ডাকিং)' : 'Background Music (Auto-Duck)'}
                  </span>
                </InfoTip>
                <span className="font-semibold text-emerald-400">Royalty-Free ✓</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {BGM_OPTIONS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setBgmMood(m.id)}
                    className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold transition cursor-pointer ${
                      bgmMood === m.id
                        ? 'border-[#C8FF00] bg-[#C8FF00] text-slate-950'
                        : 'border-slate-800 bg-[#0A0D14] text-slate-400 hover:text-white'
                    }`}
                  >
                    {langUI === 'bn' ? m.bn : m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <InfoTip
                  side="top"
                  title={langUI === 'bn' ? 'CTA কমেন্ট কীওয়ার্ড' : 'Call-To-Action (CTA) Keyword'}
                  text={
                    langUI === 'bn'
                      ? 'ভিডিওর শেষে দর্শকদের কোন শব্দটি কমেন্ট করতে বলা হবে (যেমন: DEMO, POS বা INFO) যাতে লিড বা মেসেজ বাড়ে।'
                      : 'The exact word viewers are asked to comment at the end of the reel (e.g. DEMO, POS, INFO) to drive leads.'
                  }
                >
                  <span className="text-[10px] font-bold text-slate-400 cursor-help border-b border-dotted border-slate-500/40">
                    CTA:
                  </span>
                </InfoTip>
                <input
                  value={ctaKeyword}
                  onChange={(e) => setCtaKeyword(e.target.value)}
                  className="w-20 rounded-lg border border-slate-800 bg-[#0A0D14] px-2 py-1 font-mono text-[11px] text-[#C8FF00]"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="rounded-lg border border-slate-800 bg-[#0A0D14] px-2 py-1 text-[11px] text-white"
                />
                <input
                  type="time"
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                  className="rounded-lg border border-slate-800 bg-[#0A0D14] px-2 py-1 text-[11px] text-white"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={launching}
            className="glow-lime flex w-full items-center justify-center gap-2 rounded-xl bg-[#C8FF00] py-3 text-sm font-bold text-slate-950 transition hover:-translate-y-0.5 hover:bg-[#d8ff40] disabled:opacity-60 cursor-pointer"
          >
            {launching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4 fill-slate-950" />}
            {launching ? 'Creating Video...' : langUI === 'bn' ? 'ভিডিও তৈরি করুন' : 'Create Short Video'}
          </button>
        </form>
          ) : (
            <div className="space-y-4">
              {/* Direct Web Upload & Multi-Channel Schedule Form */}
              <form
                onSubmit={handleDirectUpload}
                className="rounded-2xl border border-slate-800/80 bg-[#10141F] p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                    <UploadCloud className="h-4 w-4 text-[#C8FF00]" />
                    {langUI === 'bn' ? 'সরাসরি ভিডিও আপলোড ও শিডিউল' : 'Direct Video Upload & Schedule'}
                  </h2>
                </div>

                {/* Video File Dropzone */}
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-700 bg-[#0A0D14] p-5 text-center transition hover:border-[#C8FF00]">
                  <UploadCloud className="h-8 w-8 text-[#C8FF00]" />
                  <span className="mt-2 text-xs font-bold text-white">
                    {uploadFile
                      ? `${uploadFile.name} (${(uploadFile.size / (1024 * 1024)).toFixed(1)} MB)`
                      : langUI === 'bn'
                      ? 'MP4 / MOV ভিডিও সিলেক্ট বা ড্রপ করুন'
                      : 'Click to upload MP4 / MOV / WEBM video'}
                  </span>
                  <span className="mt-0.5 text-[10px] text-slate-400">
                    {langUI === 'bn' ? 'কভার না দিলে অটো থাম্বনেইল তৈরি হবে' : 'Auto-generates thumbnail if cover is blank'}
                  </span>
                  <input
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  />
                </label>

                <input
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder={langUI === 'bn' ? 'ভিডিওর শিরোনাম...' : 'Video title...'}
                  className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />

                <textarea
                  rows={3}
                  value={uploadCaption}
                  onChange={(e) => setUploadCaption(e.target.value)}
                  placeholder={langUI === 'bn' ? 'সব চ্যানেলের জন্য ক্যাপশন ও হ্যাশট্যাগ লিখুন...' : 'Caption & hashtags for all selected channels...'}
                  className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />

                {/* Optional Cover Image */}
                <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs">
                  <span className="truncate text-slate-400">
                    {uploadCover ? `Cover: ${uploadCover.name}` : 'Optional Custom Cover Image'}
                  </span>
                  <label className="cursor-pointer rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-[#C8FF00]">
                    Choose
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => setUploadCover(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>

                {/* Target Channels */}
                {renderChannelSelector()}

                {/* Schedule Date, Time & Mode */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">Schedule Date</label>
                    <input
                      type="date"
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">Schedule Time</label>
                    <input
                      type="time"
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                      className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">Action</label>
                  <select
                    value={uploadMode}
                      onChange={(e) => setUploadMode(e.target.value as 'schedule_now' | 'send_approval')}
                      className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-2.5 py-2 text-xs text-white"
                    >
                      <option value="schedule_now">Schedule All Channels Now</option>
                      <option value="send_approval">Send to Ready-to-Post Queue</option>
                    </select>
                </div>

                <button
                  type="submit"
                  disabled={uploading}
                  className="glow-lime flex w-full items-center justify-center gap-2 rounded-xl bg-[#C8FF00] py-3 text-sm font-bold text-slate-950 transition hover:-translate-y-0.5 hover:bg-[#d8ff40] disabled:opacity-60 cursor-pointer"
                >
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
                  {uploading
                    ? 'Uploading...'
                    : langUI === 'bn'
                    ? 'আপলোড ও সব চ্যানেলে শিডিউল করুন'
                    : 'Upload & Schedule Everywhere'}
                </button>
              </form>

              {/* Telegram Direct Video Upload Receiver Box */}
              <div className="rounded-2xl border border-sky-500/30 bg-[#10141F] p-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  <SocialBadgeIcon platform="telegram" size="sm" />
                  <div className="text-xs font-extrabold text-white">
                    {langUI === 'bn' ? 'টেলিগ্রাম থেকে সরাসরি ভিডিও আপলোড' : 'Upload Directly via Telegram Bot'}
                  </div>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-400">
                  {langUI === 'bn'
                    ? 'মোবাইল থেকে সরাসরি আপনার টেলিগ্রাম বটে ক্যাপশনসহ যেকোনো ভিডিও পাঠান, তারপর নিচের বাটনে ক্লিক করলেই সব চ্যানেলে শিডিউল হয়ে যাবে!'
                    : 'Send any video with a caption to your Telegram Bot from your phone, then sync to auto-schedule it across all channels.'}
                </p>
                <button
                  type="button"
                  disabled={syncingTg}
                  onClick={handleSyncTelegram}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/10 py-2.5 text-xs font-bold text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncingTg ? 'animate-spin' : ''}`} />
                  {syncingTg
                    ? 'Checking Telegram...'
                    : langUI === 'bn'
                    ? 'টেলিগ্রাম ভিডিও ও অ্যাপ্রুভাল সিঙ্ক করুন'
                    : 'Sync Telegram Uploads & Approvals'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT: Visual Preview Stage */}
        <div className="xl:col-span-7">
          {!activeReel ? (
            <div className="flex h-full min-h-[480px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-[#0D111A] p-8 text-center">
              <Clapperboard className="h-10 w-10 text-[#C8FF00]" />
              <p className="mt-3 text-sm font-bold text-white">Select or Generate a Reel</p>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-800/80 bg-[#10141F] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#C8FF00]">#{activeReel.id}</span>
                    <StatusPill status={activeReel.status} />
                    <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-slate-400">
                      {activeReel.style.replace('_', ' ')}
                    </span>
                  </div>
                  <h2 className="mt-1 truncate text-base font-bold text-white">{activeReel.title}</h2>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setQuickEditOpen(true)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-[11px] font-bold whitespace-nowrap text-[#C8FF00] hover:border-[#C8FF00]/60 cursor-pointer"
                  >
                    <Edit3 className="h-3 w-3" />
                    {langUI === 'bn' ? 'এডিট' : 'Edit'}
                  </button>
                  <button
                    type="button"
                    disabled={cloning}
                    onClick={handleCloneActive}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-[11px] font-bold whitespace-nowrap text-slate-200 hover:border-sky-400/60 cursor-pointer"
                    title={langUI === 'bn' ? 'একই সেটিংসে নতুন ভার্সন বানান' : 'Clone settings into a fresh V2 video'}
                  >
                    <CopyPlus className="h-3 w-3 text-sky-400" />
                    {langUI === 'bn' ? 'ক্লোন' : 'Clone'}
                  </button>
                  {activeReel.status === 'failed' && (
                    <button
                      type="button"
                      disabled={retrying}
                      onClick={handleRetryActive}
                      className="glow-lime inline-flex h-8 items-center gap-1 rounded-lg bg-[#C8FF00] px-3 text-[11px] font-extrabold whitespace-nowrap text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                    >
                      <RotateCcw className={`h-3 w-3 ${retrying ? 'animate-spin' : ''}`} />
                      {langUI === 'bn' ? 'রিট্রাই' : 'Retry'}
                    </button>
                  )}
                  {activeReel.status === 'ready_for_approval' && (
                    <>
                      <button
                        onClick={handleSendTelegram}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                        title="Send to Telegram"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                      <button
                        disabled={approving}
                        onClick={handleApprove}
                        className="glow-lime inline-flex h-8 items-center gap-1 rounded-lg bg-[#C8FF00] px-3 text-[11px] font-extrabold whitespace-nowrap text-slate-950 hover:bg-[#d8ff40] disabled:opacity-65 cursor-pointer"
                      >
                        {approving ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
                        {approving
                          ? langUI === 'bn'
                            ? 'অ্যাপ্রুভ হচ্ছে...'
                            : 'Approving...'
                          : `Approve · ${activeReel.scheduled_time}`}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Live n8n-Style Node Flow automatically expands when Running or Failed! */}
              {(activeReel.status === 'running' || activeReel.status === 'queued' || activeReel.status === 'failed') &&
                activeReel.execution_nodes &&
                activeReel.execution_nodes.length > 0 && (
                  <WorkflowNodeCanvas
                    reelId={activeReel.id}
                    title={activeReel.title}
                    nodes={activeReel.execution_nodes}
                    failedNode={activeReel.failed_node}
                    errorMessage={activeReel.error_message}
                    diagnosis={activeReel.error_diagnosis}
                    totalDurationMs={activeReel.total_duration_ms}
                    theme={theme}
                    langUI={langUI}
                    retrying={retrying}
                    onRetry={handleRetryActive}
                    onFixNavigate={onNavigate}
                  />
                )}

              <div className="flex flex-wrap gap-1 border-b border-slate-800 pb-2">
                {[
                  { id: 'preview', label: 'Preview', icon: Play },
                  { id: 'flow', label: langUI === 'bn' ? 'নোড ফ্লো' : 'Node Flow', icon: Workflow },
                  { id: 'script', label: `Scenes (${activeReel.script?.scenes?.length || 0})`, icon: FileText },
                  { id: 'qa', label: 'QA Audit', icon: ShieldCheck },
                  { id: 'logs', label: `Logs (${activeReel.logs?.length || 0})`, icon: Terminal },
                ].map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setInspectorTab(t.id as typeof inspectorTab)}
                      className={`inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                        inspectorTab === t.id
                          ? 'bg-[#C8FF00] text-slate-950'
                          : 'text-slate-400 hover:bg-slate-900 hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {inspectorTab === 'flow' && activeReel.execution_nodes && activeReel.execution_nodes.length > 0 && (
                <WorkflowNodeCanvas
                  reelId={activeReel.id}
                  title={activeReel.title}
                  nodes={activeReel.execution_nodes}
                  failedNode={activeReel.failed_node}
                  errorMessage={activeReel.error_message}
                  diagnosis={activeReel.error_diagnosis}
                  totalDurationMs={activeReel.total_duration_ms}
                  theme={theme}
                  langUI={langUI}
                  retrying={retrying}
                  onRetry={handleRetryActive}
                  onFixNavigate={onNavigate}
                />
              )}

              {inspectorTab === 'preview' && (
                <ReelChannelPreview
                  reel={activeReel}
                  langUI={langUI}
                  onUpdated={(updated) => {
                    setActiveReel(updated);
                    onRefreshAll();
                  }}
                />
              )}

              {inspectorTab === 'script' && (
                <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                  {(activeReel.script?.scenes || []).length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-800 bg-[#0A0D14] py-10 text-center text-xs text-slate-400">
                      {langUI === 'bn'
                        ? 'এই ভিডিওর কোনো আলাদা সিন ব্রেকডাউন নেই।'
                        : 'No scene storyboard available for this video.'}
                    </div>
                  ) : (
                    (activeReel.script?.scenes || []).map((sc, i) => {
                      const frameMeta = activeReel.frame_checks?.find((f) => f.scene === i + 1);
                      const frameUrl = `/media/reel_${activeReel.id}/frame_${i + 1}.png`;
                      return (
                        <div
                          key={i}
                          className="flex items-start gap-3 rounded-xl border border-slate-800 bg-[#0A0D14] p-3 transition hover:border-slate-700"
                        >
                          <div className="relative h-24 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-800 bg-slate-900">
                            <img
                              src={frameUrl}
                              alt={`Scene ${i + 1}`}
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                              }}
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute left-1 top-1 rounded bg-black/75 px-1 py-0.5 font-mono text-[9px] font-black text-[#C8FF00]">
                              {String(i + 1).padStart(2, '0')}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="font-mono text-[10.5px] font-extrabold text-[#C8FF00]">
                                {sc.step_label || `SCENE ${i + 1}`}
                              </span>
                              <div className="flex flex-wrap items-center gap-1">
                                {sc.metric_badge && (
                                  <span className="rounded bg-slate-900 border border-slate-800 px-1.5 py-0.5 text-[9.5px] font-bold text-slate-300">
                                    {sc.metric_badge}
                                  </span>
                                )}
                                {frameMeta?.status && (
                                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-400">
                                    {frameMeta.engine?.includes('gemini') ? 'AI Visual ✓' : 'Frame ✓'}
                                  </span>
                                )}
                              </div>
                            </div>
                            <h4 className="text-xs font-extrabold text-white leading-snug">{sc.headline}</h4>
                            <p className="text-[11px] leading-relaxed text-slate-300">“{sc.narration}”</p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {inspectorTab === 'qa' && (
                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {activeReel.fact_checks.map((fc, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0A0D14] p-3 text-xs">
                      <span className="text-slate-200">{fc.rewritten_claim || fc.claim}</span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          fc.status === 'verified' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'
                        }`}
                      >
                        {fc.status === 'verified' ? 'VERIFIED ✓' : 'REWRITTEN ↺'}
                      </span>
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-2">
                    {activeReel.frame_checks.map((fr, idx) => (
                      <span key={idx} className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-400">
                        Frame #{fr.scene} ✓
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {inspectorTab === 'logs' && (() => {
                const allLogs = activeReel.logs || [];
                const issueLogs = allLogs.filter(
                  (l) =>
                    l.status === 'failed' ||
                    /fail|error|fallback|timeout|401|503|429/i.test(l.message || '')
                );
                const visibleLogs = logFilter === 'issues' ? issueLogs : allLogs;
                return (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex rounded-xl border border-slate-800 bg-[#0A0D14] p-1 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setLogFilter('all')}
                          className={`rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
                            logFilter === 'all' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {langUI === 'bn' ? `সব লগ (${allLogs.length})` : `All Logs (${allLogs.length})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setLogFilter('issues')}
                          className={`rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
                            logFilter === 'issues' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {langUI === 'bn'
                            ? `এরর / ফলব্যাক (${issueLogs.length})`
                            : `Errors & Fallbacks (${issueLogs.length})`}
                        </button>
                      </div>
                      <span className="text-[10px] text-slate-400">
                        {langUI === 'bn' ? 'পূর্ণ মেসেজ দৃশ্যমান' : 'Full untruncated messages'}
                      </span>
                    </div>

                    <div className="max-h-[400px] space-y-2 overflow-y-auto rounded-xl border border-slate-800 bg-[#07090F] p-3 font-mono text-[11px]">
                      {visibleLogs.length === 0 ? (
                        <div className="py-6 text-center text-slate-400">
                          {logFilter === 'issues'
                            ? langUI === 'bn'
                              ? 'কোনো এরর বা ফলব্যাক ছাড়াই সফল হয়েছে ✓'
                              : 'Clean run — no errors or fallbacks ✓'
                            : langUI === 'bn'
                            ? 'কোনো লগ নেই'
                            : 'No logs yet'}
                        </div>
                      ) : (
                        visibleLogs.map((log) => {
                          const isErr = log.status === 'failed';
                          const isWarn = !isErr && /fallback|failover|401|503|429/i.test(log.message || '');
                          const badgeCls = isErr
                            ? 'bg-rose-500/20 text-rose-400 border border-rose-500/35'
                            : isWarn
                            ? 'bg-amber-500/20 text-amber-400 border border-amber-500/35'
                            : log.status === 'skipped'
                            ? 'bg-slate-800 text-slate-400 border border-slate-700'
                            : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30';
                          return (
                            <div
                              key={log.id}
                              className="flex items-start justify-between gap-2.5 border-b border-slate-800/60 pb-2 last:border-none last:pb-0"
                            >
                              <div className="flex items-start gap-2 min-w-0 flex-1">
                                <span className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-extrabold ${badgeCls}`}>
                                  {log.agent_name}
                                </span>
                                <span className="min-w-0 flex-1 break-words whitespace-pre-wrap text-slate-200 leading-relaxed">
                                  {log.message}
                                </span>
                              </div>
                              {log.created_at && (
                                <span className="shrink-0 text-[9.5px] text-slate-500">
                                  {new Date(log.created_at).toLocaleTimeString()}
                                </span>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </div>

      {/* Quick Video, Caption, Schedule & Script Editor */}
      <QuickEditReelModal
        reel={quickEditOpen ? activeReel : null}
        langUI={langUI}
        onClose={() => setQuickEditOpen(false)}
        onSaved={(updated) => {
          setActiveReel(updated);
          onRefreshAll();
        }}
      />
    </div>
  );
};

import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  Maximize2,
  Music,
  RefreshCw,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { api } from '../../api';
import type { ReelItem } from '../../types';
import { DetailModal } from './DetailModal';
import { PLATFORM_META, SocialBadgeIcon } from './SocialIcons';
import { useSwal } from './SweetAlert';

interface Props {
  reel: ReelItem;
  langUI: 'en' | 'bn';
  onUpdated?: (updated: ReelItem) => void;
  compact?: boolean;
}

function formatYouTubeTitle(raw: string): string {
  const t = (raw || 'Short Video').trim();
  if (t.toLowerCase().includes('#shorts')) return t.slice(0, 100);
  if (t.length <= 91) return `${t} #Shorts`;
  return `${t.slice(0, 91).trimEnd()} #Shorts`;
}

export const ReelChannelPreview: React.FC<Props> = ({ reel, langUI, onUpdated, compact = false }) => {
  const swal = useSwal();
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const initialChannel =
    (reel.platforms && reel.platforms.length > 0 ? reel.platforms[0] : 'youtube_shorts') || 'youtube_shorts';
  const [channelTab, setChannelTab] = useState<string>(initialChannel);
  const [coverZoomOpen, setCoverZoomOpen] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [publishingNow, setPublishingNow] = useState(false);
  const [retryingChannel, setRetryingChannel] = useState<string | null>(null);
  const [inspectEngine, setInspectEngine] = useState<{ prefix: string; raw: string } | null>(null);

  const pub = (reel.publish_result || {}) as Record<string, any>;
  const liveUrls = (pub.live_urls || {}) as Record<string, string>;
  const pubErrors = (pub.errors || {}) as Record<string, string>;
  const pubHints = (pub.error_hints || {}) as Record<string, string>;
  const channelsState = (pub.channels || {}) as Record<string, string>;
  const failedChs = (pub.failed_channels || Object.keys(pubErrors)) as string[];

  const cacheBust = encodeURIComponent(reel.updated_at || String(reel.id));
  const coverSrc = reel.cover_path ? `${reel.cover_path}?t=${cacheBust}` : '';
  const videoSrc = reel.video_path ? `${reel.video_path}?t=${cacheBust}#t=0.1` : '';

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text);
    swal.toast(`${label} ${langUI === 'bn' ? 'কপি হয়েছে ✓' : 'copied ✓'}`, 'success');
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    try {
      const updated = await api.uploadReelCover(reel.id, file);
      swal.toast(langUI === 'bn' ? 'নতুন কভার ইমেজ আপলোড হয়েছে ✓' : 'Custom cover image updated ✓', 'success');
      onUpdated?.(updated);
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Cover upload failed', 'danger');
    } finally {
      setUploadingCover(false);
      if (coverInputRef.current) coverInputRef.current.value = '';
    }
  };

  const handlePublishNow = async () => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'এখনই লাইভ পাবলিশ করবেন?' : 'Publish Live Right Now?',
      text:
        langUI === 'bn'
          ? `"${reel.title}" আপনার কানেক্টেড চ্যানেলগুলোতে এখনই আপলোড হবে।`
          : `"${reel.title}" will upload immediately to your connected channels.`,
      variant: 'question',
      confirmText: langUI === 'bn' ? 'হ্যাঁ, আপলোড করুন' : 'Upload Live Now',
    });
    if (!ok) return;
    setPublishingNow(true);
    try {
      const updated = await api.publishReelNow(reel.id);
      const p = (updated.publish_result || {}) as Record<string, any>;
      if (p.mode === 'live_published') {
        swal.toast(langUI === 'bn' ? 'সব চ্যানেলে লাইভ আপলোড হয়েছে' : 'Uploaded live across all channels', 'success');
      } else if (p.errors && Object.keys(p.errors).length > 0) {
        swal.toast(String(Object.values(p.errors)[0]), 'warning');
      }
      onUpdated?.(updated);
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Publish failed', 'danger');
    } finally {
      setPublishingNow(false);
    }
  };

  const handleRetrySingle = async (ch: string) => {
    setRetryingChannel(ch);
    try {
      const updated = await api.retryReelPublish(reel.id, [ch]);
      const p = (updated.publish_result || {}) as Record<string, any>;
      if (p.live_urls?.[ch]) {
        swal.toast(`${ch.replace('_', ' ')} live ✓`, 'success');
      } else if (p.errors?.[ch]) {
        swal.toast(p.errors[ch], 'warning');
      }
      onUpdated?.(updated);
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Retry failed', 'danger');
    } finally {
      setRetryingChannel(null);
    }
  };

  // Per-channel tailored title, caption, specs, and cover delivery info
  const ytTitle = formatYouTubeTitle(reel.title);
  const ytDesc = (reel.caption || reel.title || '').includes('#Shorts')
    ? reel.caption || reel.title
    : `${reel.caption || reel.title}\n\n#Shorts`;

  const channelPreviewMap: Record<
    string,
    {
      label: string;
      titleLabel: string;
      titleValue: string;
      titleMax?: number;
      bodyLabel: string;
      bodyValue: string;
      bodyMax: number;
      coverNote: string;
      extraChips: string[];
    }
  > = {
    youtube_shorts: {
      label: 'YouTube Shorts',
      titleLabel: langUI === 'bn' ? 'YouTube শর্টস টাইটেল (অটো #Shorts)' : 'YouTube Shorts Title (Auto #Shorts)',
      titleValue: ytTitle,
      titleMax: 100,
      bodyLabel: langUI === 'bn' ? 'YouTube ডেসক্রিপশন ও হ্যাশট্যাগ' : 'YouTube Description & Hashtags',
      bodyValue: ytDesc,
      bodyMax: 5000,
      coverNote: langUI === 'bn' ? 'কভার থাম্বনেইল (YouTube Thumbnails API দিয়ে অটো-আপলোড হবে)' : 'Cover sent via YouTube Thumbnails API (<2MB JPEG)',
      extraChips: ['9:16 Shorts', 'Public', 'Made for Kids: No'],
    },
    facebook_reels: {
      label: 'Facebook Page Reels',
      titleLabel: langUI === 'bn' ? 'ফেসবুক রিল শিরোনাম' : 'Facebook Reel Headline',
      titleValue: reel.title || 'Short Video',
      titleMax: 255,
      bodyLabel: langUI === 'bn' ? 'ফেসবুক রিল ক্যাপশন' : 'Facebook Reel Caption',
      bodyValue: reel.caption || reel.title || '',
      bodyMax: 2200,
      coverNote: langUI === 'bn' ? 'পেজ রিল কভার (Meta Thumbnails API দিয়ে অটো-সেট হবে)' : 'Preferred Page Reel thumbnail set automatically',
      extraChips: ['Page Reels', 'HD 1080×1920', reel.cta_keyword ? `CTA: ${reel.cta_keyword}` : 'Direct Post'],
    },
    instagram: {
      label: 'Instagram Reels',
      titleLabel: langUI === 'bn' ? 'ইনস্টাগ্রাম কভার ও হুক' : 'Instagram Cover & Hook',
      titleValue: reel.hook_used || reel.title || '',
      bodyLabel: langUI === 'bn' ? 'ইনস্টাগ্রাম ক্যাপশন ও হ্যাশট্যাগ' : 'Instagram Caption & Hashtags',
      bodyValue: reel.caption || reel.title || '',
      bodyMax: 2200,
      coverNote: langUI === 'bn' ? 'রিলস কভার (সাইনড HTTPS cover_url দিয়ে অটো-যুক্ত হবে)' : 'Custom cover attached via signed HTTPS cover_url',
      extraChips: ['Share to Feed: ON', reel.cta_keyword ? `Auto-DM: ${reel.cta_keyword}` : 'Reels Grid'],
    },
    tiktok: {
      label: 'TikTok',
      titleLabel: langUI === 'bn' ? 'টিকটক ওপেনিং হুক' : 'TikTok Opening Hook',
      titleValue: reel.hook_used || reel.title || '',
      bodyLabel: langUI === 'bn' ? 'টিকটক ক্যাপশন' : 'TikTok Video Caption',
      bodyValue: reel.caption || reel.title || '',
      bodyMax: 2200,
      coverNote: langUI === 'bn' ? '৯:১৬ ভার্টিকাল কভার রেডি (ডাইরেক্ট পোস্ট / ড্রাফটস ইনবক্স)' : '9:16 vertical ready (Direct Post or Drafts Inbox)',
      extraChips: ['Duet: ON', 'Comments: ON', '9:16 Vertical'],
    },
  };

  const activeSpec = channelPreviewMap[channelTab] || channelPreviewMap.youtube_shorts;
  const activeChannelUrl = liveUrls[channelTab];
  const activeChannelErr = pubErrors[channelTab];
  const activeChannelHint = pubHints[channelTab];
  const activeChannelStatus = channelsState[channelTab];
  const isTargetChannel = (reel.platforms || []).includes(channelTab);

  // Extract real executed engines from pipeline logs / nodes so user ALWAYS knows if Gemini / ElevenLabs ran!
  const executedEngines = (() => {
    const logs = reel.logs || [];
    const nodes = reel.execution_nodes || [];
    const findEngine = (agentName: string, nodeKey: string) => {
      const nodeHit = nodes.find((n) => n.key === nodeKey && n.engine);
      if (nodeHit?.engine) return String(nodeHit.engine);
      const hit = [...logs].reverse().find((l) => l.agent_name === agentName && l.meta?.engine);
      return hit ? String(hit.meta.engine) : '';
    };
    const scriptEng = findEngine('Script Agent', 'script_agent');
    const visualEng = findEngine('Visual Agent', 'visual_agent');
    const voiceEng = findEngine('Voiceover Agent', 'voiceover_agent');
    const fmt = (raw: string, kind: 'script' | 'visual' | 'voice') => {
      if (!raw) return null;
      const low = raw.toLowerCase();
      const isFallback = low.includes('local') || low.includes('procedural') || low.includes('fallback') || low.includes('edge_tts');
      let label = raw;
      if (low.startsWith('gemini_image:') || low.startsWith('gemini_imagen:')) {
        label = `Gemini AI Art`;
      } else if (low.startsWith('gemini:')) {
        label = raw.replace(/^gemini:/i, '').slice(0, 22);
      } else if (low.startsWith('openai_image:')) {
        label = 'OpenAI AI Art';
      } else if (low.includes('elevenlabs')) {
        label = 'ElevenLabs';
      } else if (low.includes('gemini_tts')) {
        label = 'Gemini Voice';
      } else if (low.includes('edge_tts')) {
        label = langUI === 'bn' ? 'ফ্রি ভয়েস' : 'Free Voice';
      } else if (low.includes('procedural_vector')) {
        label = langUI === 'bn' ? 'লোকাল কার্ড' : 'Local Cards';
      } else if (low.includes('local_smart_demo')) {
        label = langUI === 'bn' ? 'লোকাল ইঞ্জিন' : 'Local Engine';
      }
      const prefix =
        kind === 'script'
          ? langUI === 'bn'
            ? 'স্ক্রিপ্ট'
            : 'Script'
          : kind === 'visual'
          ? langUI === 'bn'
            ? 'ভিজ্যুয়াল'
            : 'Visual'
          : langUI === 'bn'
          ? 'ভয়েস'
          : 'Voice';
      return { prefix, label, raw, isCloud: !isFallback };
    };
    return [fmt(scriptEng, 'script'), fmt(visualEng, 'visual'), fmt(voiceEng, 'voice')].filter(
      (x): x is { prefix: string; label: string; raw: string; isCloud: boolean } => !!x
    );
  })();

  return (
    <div className="space-y-4">
      <div className={`grid grid-cols-1 gap-5 ${compact ? 'md:grid-cols-12' : 'lg:grid-cols-12'}`}>
        {/* LEFT COLUMN: Real MP4 Video + Live Cover Thumbnail Side-by-Side / Stacked */}
        <div className={`space-y-3 ${compact ? 'md:col-span-5' : 'lg:col-span-5'}`}>
          <div className="flex items-start justify-center gap-3">
            {/* 9:16 Video Player */}
            <div className="relative aspect-[9/16] w-full max-w-[215px] overflow-hidden rounded-[22px] border-4 border-slate-800 bg-black shadow-2xl">
              {videoSrc ? (
                <video
                  key={videoSrc}
                  src={videoSrc}
                  preload="metadata"
                  controls
                  playsInline
                  className="h-full w-full bg-black object-contain"
                />
              ) : coverSrc ? (
                <img src={coverSrc} alt={reel.title} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <Loader2 className="h-7 w-7 animate-spin text-[#C8FF00]" />
                </div>
              )}
            </div>

            {/* Live Cover Preview Card (Always visible right beside the video!) */}
            <div className="flex w-24 shrink-0 flex-col gap-2">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                {langUI === 'bn' ? 'কভার প্রিভিউ' : 'Cover'}
              </div>
              <div
                onClick={() => coverSrc && setCoverZoomOpen(true)}
                title={langUI === 'bn' ? 'বড় করে দেখুন' : 'Click to zoom cover'}
                className="group relative aspect-[9/16] w-full overflow-hidden rounded-xl border border-slate-700 bg-black shadow-md cursor-pointer"
              >
                {coverSrc ? (
                  <>
                    <img src={coverSrc} alt="Cover thumbnail" className="h-full w-full object-cover transition group-hover:scale-105" />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition group-hover:opacity-100">
                      <Maximize2 className="h-4 w-4 text-white" />
                    </div>
                  </>
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-slate-600">
                    <ImageIcon className="h-5 w-5" />
                  </div>
                )}
              </div>

              <input
                ref={coverInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleCoverUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingCover}
                onClick={() => coverInputRef.current?.click()}
                className="inline-flex h-7 w-full items-center justify-center gap-1 rounded-lg border border-slate-700 bg-[#0A0D14] px-1.5 text-[10px] font-bold whitespace-nowrap text-slate-200 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
              >
                {uploadingCover ? <Loader2 className="h-3 w-3 animate-spin" /> : <ImageIcon className="h-3 w-3 text-[#C8FF00]" />}
                <span>{langUI === 'bn' ? 'বদলান' : 'Change'}</span>
              </button>
            </div>
          </div>

          {/* Uniform Single-Line Compact Action Bar (Zero 2-line wrapping!) */}
          <div className="flex items-center gap-1.5">
            {reel.video_path && (
              <a
                href={reel.video_path}
                download={`reelforge_${reel.id}.mp4`}
                className="inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg border border-slate-700 bg-[#0A0D14] px-2.5 text-[11px] font-bold whitespace-nowrap text-slate-200 hover:border-[#C8FF00]/50"
              >
                <Download className="h-3 w-3 text-[#C8FF00]" />
                MP4
              </a>
            )}
            {reel.cover_path && (
              <a
                href={reel.cover_path}
                download={`reelforge_cover_${reel.id}.png`}
                className="inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg border border-slate-700 bg-[#0A0D14] px-2.5 text-[11px] font-bold whitespace-nowrap text-slate-200 hover:border-[#C8FF00]/50"
              >
                <ImageIcon className="h-3 w-3 text-[#C8FF00]" />
                Cover
              </a>
            )}
            {(reel.status === 'published' || reel.status === 'ready_for_approval') && (
              <button
                type="button"
                disabled={publishingNow}
                onClick={handlePublishNow}
                className="glow-lime inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-[#C8FF00] px-2.5 text-[11px] font-extrabold whitespace-nowrap text-slate-950 hover:bg-[#d8ff40] disabled:opacity-50 cursor-pointer"
              >
                {publishingNow ? <Loader2 className="h-3 w-3 animate-spin" /> : <UploadCloud className="h-3 w-3" />}
                {langUI === 'bn' ? 'লাইভ পোস্ট' : 'Publish Now'}
              </button>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Per-Channel Title, Caption, Cover & Live Details Inspector */}
        <div className={`space-y-3 ${compact ? 'md:col-span-7' : 'lg:col-span-7'}`}>
          {/* Compact Inline Metadata Strip (Never truncates Date or BGM!) */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0A0D14] px-2.5 py-1 text-[11px] whitespace-nowrap">
              <span className="font-semibold text-slate-400">{langUI === 'bn' ? 'দৈর্ঘ্য:' : 'Len:'}</span>
              <span className="font-mono font-extrabold text-white">
                {reel.duration_sec ? `${reel.duration_sec}s` : `${reel.progress}%`}
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0A0D14] px-2.5 py-1 text-[11px] whitespace-nowrap">
              <Calendar className="h-3 w-3 text-[#C8FF00]" />
              <span className="font-mono font-bold text-white">{reel.scheduled_date || 'Today'}</span>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0A0D14] px-2.5 py-1 text-[11px] whitespace-nowrap">
              <Clock className="h-3 w-3 text-[#C8FF00]" />
              <span className="font-mono font-extrabold text-[#C8FF00]">{reel.scheduled_time || '19:00'}</span>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0A0D14] px-2.5 py-1 text-[11px] whitespace-nowrap">
              <Music className="h-3 w-3 text-[#C8FF00]" />
              <span className="font-bold text-white capitalize">{(reel.bgm_mood || 'tech_pulse').replace('_', ' ')}</span>
            </div>
          </div>

          {/* Real Executed AI Engines Strip (Click any badge to inspect exact model or fallback reason!) */}
          {executedEngines.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {executedEngines.map((eng) => (
                  <button
                    key={eng.prefix}
                    type="button"
                    onClick={() =>
                      setInspectEngine((cur) => (cur?.prefix === eng.prefix ? null : { prefix: eng.prefix, raw: eng.raw }))
                    }
                    title={eng.raw}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                      eng.isCloud
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                        : 'border-amber-500/40 bg-amber-500/12 text-amber-300 hover:bg-amber-500/20'
                    }`}
                  >
                    <span className="opacity-75">{eng.prefix}:</span>
                    <span>{eng.label}</span>
                    <span>{eng.isCloud ? '✓' : 'ⓘ'}</span>
                  </button>
                ))}
              </div>
              {inspectEngine && (
                <div className="flex items-start justify-between gap-2 rounded-xl border border-slate-700 bg-[#0A0D14] px-3 py-2 text-[11px] text-slate-300">
                  <div className="min-w-0 break-words">
                    <strong className="text-white">{inspectEngine.prefix} Engine Detail:</strong>{' '}
                    <span className="font-mono text-[10.5px] text-amber-300">{inspectEngine.raw}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectEngine(null)}
                    className="shrink-0 text-[10px] font-bold text-slate-400 hover:text-white cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Per-Channel Preview Selector Tabs */}
          <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                {langUI === 'bn' ? 'চ্যানেল অনুযায়ী প্রিভিউ (টাইটেল, ক্যাপশন ও কভার)' : 'Per-Channel Output Preview'}
              </span>
              <span className="rounded-md border border-slate-800 bg-[#10141F] px-2 py-0.5 font-mono text-[10px] font-bold text-slate-300">
                {reel.language === 'bn' ? 'বাংলা' : 'EN'} · 1080×1920
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {PLATFORM_META.map((ch) => {
                  const active = channelTab === ch.id;
                  const isLive = !!liveUrls[ch.id];
                  const isErr = !!pubErrors[ch.id];
                  const targeted = (reel.platforms || []).includes(ch.id);
                  const chLabel = langUI === 'bn' ? ch.bnName : ch.name;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setChannelTab(ch.id)}
                      title={chLabel}
                      aria-label={chLabel}
                      className={`relative inline-flex h-8 w-9 items-center justify-center rounded-lg border transition cursor-pointer ${
                        active
                          ? 'border-[#C8FF00] bg-[#C8FF00]/18 shadow-sm scale-[1.03]'
                          : 'border-slate-800 bg-[#10141F] opacity-80 hover:opacity-100 hover:border-slate-600'
                      }`}
                    >
                      <SocialBadgeIcon platform={ch.id} size="sm" />
                      <span
                        className={`absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full ring-2 ring-[#0A0D14] ${
                          isLive
                            ? 'bg-emerald-400'
                            : isErr
                            ? 'bg-rose-400'
                            : targeted
                            ? 'bg-[#C8FF00]'
                            : 'bg-slate-600'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              <span className="truncate text-[11px] font-bold text-slate-300">
                {activeSpec.label}
              </span>
            </div>

            {/* Only show compact Live Link or Error/Retry banner when actionable — zero redundant status row! */}
            {activeChannelUrl && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {langUI === 'bn' ? 'লাইভ পাবলিশ হয়েছে ✓' : 'Published Live ✓'}
                </span>
                <a
                  href={activeChannelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/30"
                >
                  <span>{langUI === 'bn' ? 'লাইভ দেখুন' : 'View Live'}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}

            {activeChannelErr && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-2.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 font-bold text-rose-400">
                    <XCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{activeChannelErr}</span>
                  </div>
                  <button
                    type="button"
                    disabled={retryingChannel === channelTab}
                    onClick={() => handleRetrySingle(channelTab)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#C8FF00] px-2.5 py-1 text-[11px] font-extrabold text-slate-950 cursor-pointer"
                  >
                    {retryingChannel === channelTab ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                    {langUI === 'bn' ? 'রিট্রাই' : 'Retry'}
                  </button>
                </div>
                {activeChannelHint && (
                  <div className="inline-flex items-center gap-1.5 text-[11px] text-amber-300">
                    <Lightbulb className="h-3.5 w-3.5 shrink-0" />
                    <span>{activeChannelHint}</span>
                  </div>
                )}
              </div>
            )}

            {/* Channel Title Field */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-slate-400">{activeSpec.titleLabel}</span>
                <div className="flex items-center gap-2">
                  {activeSpec.titleMax && (
                    <span className="font-mono text-[10px] text-slate-500">
                      {activeSpec.titleValue.length}/{activeSpec.titleMax}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => copyText(activeSpec.titleValue, 'Title')}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-[#C8FF00] hover:underline cursor-pointer"
                  >
                    <Copy className="h-3 w-3" /> Copy
                  </button>
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#10141F] px-3 py-2 text-xs font-bold text-white">
                {activeSpec.titleValue || '—'}
              </div>
            </div>

            {/* Channel Full Caption / Description */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-slate-400">{activeSpec.bodyLabel}</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-slate-500">
                    {activeSpec.bodyValue.length}/{activeSpec.bodyMax}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(activeSpec.bodyValue, 'Caption')}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-[#C8FF00] hover:underline cursor-pointer"
                  >
                    <Copy className="h-3 w-3" /> Copy
                  </button>
                </div>
              </div>
              <div className="max-h-32 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-800 bg-[#10141F] px-3 py-2 text-xs text-slate-200">
                {activeSpec.bodyValue || '—'}
              </div>
            </div>

            {/* Cover & Specs Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
                <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{activeSpec.coverNote}</span>
              </span>
              <div className="flex flex-wrap gap-1">
                {activeSpec.extraChips.map((c) => (
                  <span key={c} className="rounded-md border border-slate-800 bg-[#10141F] px-2 py-0.5 text-[10px] font-bold text-slate-300">
                    {c}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {failedChs.length > 0 && !activeChannelErr && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                {langUI === 'bn' ? 'ফেইল্ড চ্যানেল:' : 'Failed channels:'}{' '}
                <strong>{failedChs.map((c) => c.replace('_', ' ')).join(', ')}</strong> —{' '}
                {langUI === 'bn' ? 'উপরের ওই চ্যানেল ট্যাবে ক্লিক করে এরর দেখুন ও রিট্রাই করুন।' : 'click that tab above to inspect & retry.'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Full-Size Cover Zoom Modal */}
      <DetailModal
        open={coverZoomOpen}
        onClose={() => setCoverZoomOpen(false)}
        maxWidthClass="max-w-md"
        badge="COVER THUMBNAIL · 1080×1920"
        title={reel.title}
        subtitle={langUI === 'bn' ? 'YouTube, Facebook ও Instagram-এ এই কভারটি আপলোড হবে' : 'Uploaded automatically as custom cover to YouTube, Facebook & Instagram'}
      >
        <div className="flex flex-col items-center gap-4">
          {coverSrc && (
            <img
              src={coverSrc}
              alt={reel.title}
              className="aspect-[9/16] max-h-[62vh] rounded-2xl border border-slate-700 object-cover shadow-2xl"
            />
          )}
          <div className="flex w-full gap-2">
            <button
              type="button"
              onClick={() => coverInputRef.current?.click()}
              className="flex-1 rounded-xl border border-slate-700 bg-[#0A0D14] py-2.5 text-xs font-bold text-white hover:border-[#C8FF00]/60 cursor-pointer"
            >
              {langUI === 'bn' ? 'কাস্টম কভার আপলোড করুন' : 'Upload Custom Cover'}
            </button>
            {reel.cover_path && (
              <a
                href={reel.cover_path}
                download={`reelforge_cover_${reel.id}.png`}
                className="glow-lime flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#C8FF00] py-2.5 text-xs font-extrabold text-slate-950"
              >
                <Download className="h-3.5 w-3.5" />
                {langUI === 'bn' ? 'কভার ডাউনলোড' : 'Download PNG'}
              </a>
            )}
          </div>
        </div>
      </DetailModal>
    </div>
  );
};

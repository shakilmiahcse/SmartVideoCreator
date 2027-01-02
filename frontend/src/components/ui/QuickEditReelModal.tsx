import React, { useEffect, useRef, useState } from 'react';
import { Calendar, CheckCircle2, Clock, FileText, Image as ImageIcon, Loader2, Music, RefreshCw, RotateCcw, Save } from 'lucide-react';
import { api } from '../../api';
import type { ReelItem, ReelScene } from '../../types';
import { DetailModal } from './DetailModal';
import { PLATFORM_META, SocialBadgeIcon } from './SocialIcons';
import { useSwal } from './SweetAlert';

export const BGM_OPTIONS = [
  { id: 'none', label: 'No Music', bn: 'মিউজিক ছাড়া' },
  { id: 'tech_pulse', label: 'Tech Pulse', bn: 'টেক পালস' },
  { id: 'lo_fi', label: 'Chill Lo-Fi', bn: 'চিল লো-ফাই' },
  { id: 'cinematic', label: 'Cinematic', bn: 'সিনেম্যাটিক' },
  { id: 'upbeat', label: 'Upbeat', bn: 'আপবিট' },
];

interface Props {
  reel: ReelItem | null;
  langUI: 'en' | 'bn';
  onClose: () => void;
  onSaved: (updated: ReelItem) => void;
}

export const QuickEditReelModal: React.FC<Props> = ({ reel, langUI, onClose, onSaved }) => {
  const swal = useSwal();
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [hookUsed, setHookUsed] = useState('');
  const [ctaKeyword, setCtaKeyword] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('19:00');
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [bgmMood, setBgmMood] = useState('tech_pulse');
  const [scenes, setScenes] = useState<ReelScene[]>([]);
  const [tab, setTab] = useState<'details' | 'script'>('details');
  const [saving, setSaving] = useState(false);
  const [rerendering, setRerendering] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverVersion, setCoverVersion] = useState(0);
  const coverFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!reel) return;
    setTitle(reel.title || '');
    setCaption(reel.caption || '');
    setHookUsed(reel.hook_used || '');
    setCtaKeyword(reel.cta_keyword || '');
    setScheduledDate(reel.scheduled_date || new Date().toISOString().slice(0, 10));
    setScheduledTime(reel.scheduled_time || '19:00');
    setPlatforms(reel.platforms || ['instagram', 'facebook_reels']);
    setBgmMood(reel.bgm_mood || 'tech_pulse');
    setScenes(reel.script?.scenes ? reel.script.scenes.map((s) => ({ ...s })) : []);
    setTab('details');
  }, [reel]);

  if (!reel) return null;

  const togglePlatform = (id: string) => {
    setPlatforms((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const updateScene = (idx: number, field: 'headline' | 'narration', val: string) => {
    setScenes((prev) => prev.map((sc, i) => (i === idx ? { ...sc, [field]: val } : sc)));
  };

  const handleSave = async (triggerRerender: boolean) => {
    if (triggerRerender) setRerendering(true);
    else setSaving(true);
    try {
      const updated = await api.editReel(reel.id, {
        title: title.trim() || reel.title,
        caption,
        hook_used: hookUsed,
        cta_keyword: ctaKeyword,
        scheduled_date: scheduledDate,
        scheduled_time: scheduledTime,
        platforms: platforms.length ? platforms : ['instagram'],
        bgm_mood: bgmMood,
        scenes: scenes.length ? scenes : undefined,
      });

      if (triggerRerender && scenes.length > 0 && !isLivePublished) {
        await api.rerenderReel(reel.id);
        swal.toast(
          langUI === 'bn'
            ? 'সেভ হয়েছে! নতুন স্ক্রিপ্ট ও মিউজিকসহ ভিডিও রি-রেন্ডার হচ্ছে...'
            : 'Saved! Re-rendering video with updated script & music...',
          'success'
        );
      } else {
        const ss = updated.social_sync;
        if (ss?.attempted) {
          const syncedNames = (ss.synced || []).map((c) => c.replace('_shorts', '').replace('_reels', '')).join(', ');
          const unsupNames = Object.keys(ss.unsupported || {}).join(', ');
          const failEntries = Object.entries(ss.failed || {});
          if (syncedNames && failEntries.length === 0) {
            swal.toast(
              langUI === 'bn'
                ? `সেভ ও লাইভ সিঙ্ক হয়েছে (${syncedNames}) ✓${unsupNames ? ` · নোট: ${unsupNames} অ্যাপ থেকে এডিট করতে হবে` : ''}`
                : `Saved & synced live to ${syncedNames} ✓${unsupNames ? ` (Note: edit ${unsupNames} in-app)` : ''}`,
              'success'
            );
          } else if (failEntries.length > 0) {
            swal.toast(
              `Saved locally${syncedNames ? ` & synced ${syncedNames}` : ''}, sync issue: ${failEntries.map(([k, v]) => `${k}: ${v}`).join(' | ')}`,
              'warning'
            );
          } else if (unsupNames) {
            swal.toast(
              langUI === 'bn'
                ? `স্টুডিওতে সেভ হয়েছে (${unsupNames}-এর অফিসিয়াল API রিমোট এডিট সাপোর্ট করে না)`
                : `Saved in Studio (${unsupNames} API does not allow remote post editing)`,
              'info'
            );
          } else {
            swal.toast(langUI === 'bn' ? 'পরিবর্তনগুলো সেভ হয়েছে ✓' : 'Changes saved ✓', 'success');
          }
        } else {
          swal.toast(langUI === 'bn' ? 'পরিবর্তনগুলো সেভ হয়েছে ✓' : 'Changes saved ✓', 'success');
        }
      }
      onSaved(updated);
      onClose();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Save failed', 'danger');
    } finally {
      setSaving(false);
      setRerendering(false);
    }
  };

  const handleCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !reel) return;
    setUploadingCover(true);
    try {
      const updated = await api.uploadReelCover(reel.id, file);
      setCoverVersion((v) => v + 1);
      onSaved(updated);
      const syncedCover = (updated.social_sync?.synced || []).map((c) => c.replace('_shorts', '').replace('_reels', '')).join(', ');
      swal.toast(
        syncedCover
          ? langUI === 'bn'
            ? `কভার আপডেট ও লাইভ সিঙ্ক হয়েছে (${syncedCover}) ✓`
            : `Cover updated & synced live to ${syncedCover} ✓`
          : langUI === 'bn'
          ? 'কাস্টম কভার আপডেট হয়েছে ✓'
          : 'Custom cover thumbnail updated ✓',
        'success'
      );
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Cover upload failed', 'danger');
    } finally {
      setUploadingCover(false);
      if (coverFileRef.current) coverFileRef.current.value = '';
    }
  };

  const handleQuickApprove = async () => {
    setStatusBusy(true);
    try {
      const updated = await api.approveReel(reel.id, { action: 'approve', scheduled_time: scheduledTime || reel.scheduled_time });
      const prMode = String(((updated.publish_result || {}) as Record<string, unknown>).mode || '');
      swal.toast(
        prMode === 'publishing_live'
          ? langUI === 'bn'
            ? `রিল #${reel.id} অ্যাপ্রুভ হয়েছে! ব্যাকগ্রাউন্ডে লাইভ আপলোড হচ্ছে ✓`
            : `Reel #${reel.id} approved! Uploading live in background ✓`
          : langUI === 'bn'
          ? `রিল #${reel.id} অ্যাপ্রুভ ও শিডিউল হয়েছে ✓`
          : `Reel #${reel.id} approved & scheduled ✓`,
        'success'
      );
      onSaved(updated);
      onClose();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Approve failed', 'danger');
    } finally {
      setStatusBusy(false);
    }
  };

  const handleQuickUnschedule = async () => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'শিডিউল বাতিল করবেন?' : 'Decline & Unschedule?',
      text:
        langUI === 'bn'
          ? 'ভিডিওটি আবার Ready to Post তালিকায় ফেরত যাবে।'
          : 'This moves the video back to Ready to Post so you can reschedule later.',
      variant: 'warning',
      confirmText: langUI === 'bn' ? 'হ্যাঁ, বাতিল করুন' : 'Yes, Unschedule',
    });
    if (!ok) return;
    setStatusBusy(true);
    try {
      const updated = await api.approveReel(reel.id, { action: 'unschedule' });
      swal.toast(
        langUI === 'bn' ? `রিল #${reel.id} শিডিউল থেকে সরানো হয়েছে` : `Reel #${reel.id} unscheduled`,
        'info'
      );
      onSaved(updated);
      onClose();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Unschedule failed', 'danger');
    } finally {
      setStatusBusy(false);
    }
  };

  const pubObj = (reel.publish_result || {}) as Record<string, any>;
  const prMode = String(pubObj.mode || '');
  const liveUrlsObj = (pubObj.live_urls || {}) as Record<string, string>;
  const liveChs = Object.keys(liveUrlsObj);
  const isLivePublished = reel.status === 'published' && liveChs.length > 0;
  const syncableLiveChs = liveChs.filter((c) => c === 'youtube_shorts' || c === 'facebook_reels');
  const unsupLiveChs = liveChs.filter((c) => c === 'instagram' || c === 'tiktok');
  const canUnschedule = reel.status === 'published' && !isLivePublished;

  return (
    <DetailModal
      open={!!reel}
      onClose={onClose}
      maxWidthClass="max-w-3xl"
      badge={isLivePublished ? `LIVE SYNC EDITOR · VIDEO #${reel.id}` : `QUICK EDITOR · VIDEO #${reel.id}`}
      title={
        isLivePublished
          ? langUI === 'bn'
            ? 'লাইভ পোস্ট এডিট ও সোশ্যাল সিঙ্ক করুন'
            : 'Edit Live Post & Sync to Social Channels'
          : langUI === 'bn'
          ? 'ভিডিও, ক্যাপশন ও শিডিউল এডিট করুন'
          : 'Quick Edit Video, Caption & Schedule'
      }
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
          >
            {langUI === 'bn' ? 'বাতিল' : 'Cancel'}
          </button>
          {reel.status === 'ready_for_approval' && (
            <button
              type="button"
              disabled={saving || rerendering || statusBusy}
              onClick={handleQuickApprove}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-400 hover:bg-emerald-500/25 disabled:opacity-60 cursor-pointer"
            >
              {statusBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              {langUI === 'bn' ? 'অ্যাপ্রুভ ও শিডিউল' : 'Approve & Schedule'}
            </button>
          )}
          {canUnschedule && (
            <button
              type="button"
              disabled={saving || rerendering || statusBusy}
              onClick={handleQuickUnschedule}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-400 hover:bg-amber-500/25 disabled:opacity-60 cursor-pointer"
            >
              {statusBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
              {langUI === 'bn' ? 'শিডিউল বাতিল' : 'Unschedule'}
            </button>
          )}
          {scenes.length > 0 && !isLivePublished && (
            <button
              type="button"
              disabled={saving || rerendering || statusBusy}
              onClick={() => handleSave(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3.5 py-2 text-xs font-bold text-sky-400 hover:bg-sky-500/25 disabled:opacity-60 cursor-pointer"
            >
              {rerendering ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              {langUI === 'bn' ? 'সেভ ও রি-রেন্ডার' : 'Save & Re-Render'}
            </button>
          )}
          <button
            type="button"
            disabled={saving || rerendering || statusBusy}
            onClick={() => handleSave(false)}
            className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] disabled:opacity-60 cursor-pointer"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            {isLivePublished
              ? langUI === 'bn'
                ? 'সেভ ও লাইভ সিঙ্ক করুন'
                : 'Save & Sync Live'
              : langUI === 'bn'
              ? 'সেভ করুন'
              : 'Save Changes'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {isLivePublished && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300 space-y-1">
            <div className="font-extrabold text-white">
              {langUI === 'bn'
                ? `লাইভ সোশ্যাল সিঙ্ক চালু: ${syncableLiveChs.map((c) => c.replace('_shorts', '').replace('_reels', '')).join(', ')}`
                : `Live Social Sync Active: ${syncableLiveChs.map((c) => c.replace('_shorts', '').replace('_reels', '')).join(', ')}`}
            </div>
            <div className="text-[11px] text-slate-300">
              {langUI === 'bn'
                ? 'টাইটেল, ক্যাপশন বা কভার পরিবর্তন করে সেভ করলেই সরাসরি পাবলিশ করা YouTube / Facebook পোস্ট আপডেট হয়ে যাবে।'
                : 'Saving Title, Caption, or Custom Cover updates your already-published YouTube / Facebook post automatically.'}
              {unsupLiveChs.length > 0 && (
                <span className="ml-1 text-amber-300">
                  {langUI === 'bn'
                    ? `(${unsupLiveChs.join(', ')}-এর অফিসিয়াল API রিমোট এডিট সাপোর্ট করে না)`
                    : `(Note: ${unsupLiveChs.join(', ')} official API does not support remote editing)`}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Tabs: Post Details vs Scene Script (Hide Scene Script Re-render tab for already-live posts) */}
        {scenes.length > 0 && !isLivePublished && (
          <div className="flex gap-1.5 rounded-xl border border-slate-800 bg-[#0A0D14] p-1 w-fit">
            <button
              type="button"
              onClick={() => setTab('details')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                tab === 'details' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              {langUI === 'bn' ? 'ক্যাপশন, সময় ও মিউজিক' : 'Caption, Schedule & Music'}
            </button>
            <button
              type="button"
              onClick={() => setTab('script')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                tab === 'script' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              {langUI === 'bn' ? `স্ক্রিপ্ট এডিট (${scenes.length} সিন)` : `Edit Script (${scenes.length} Scenes)`}
            </button>
          </div>
        )}

        {tab === 'details' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  {langUI === 'bn' ? 'ভিডিও শিরোনাম' : 'Video Title'}
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  {langUI === 'bn' ? 'কমেন্ট অটো-DM শব্দ (CTA)' : 'Comment CTA Keyword'}
                </label>
                <input
                  value={ctaKeyword}
                  onChange={(e) => setCtaKeyword(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2 font-mono text-xs text-[#C8FF00] focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                {langUI === 'bn' ? 'ওপেনিং হুক লাইন' : 'Opening Hook'}
              </label>
              <input
                value={hookUsed}
                onChange={(e) => setHookUsed(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                {langUI === 'bn' ? 'ক্যাপশন ও হ্যাশট্যাগ' : 'Caption & Hashtags'}
              </label>
              <textarea
                rows={4}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              />
            </div>

            {/* Schedule Date & Time + Target Channels (Only before publishing live) */}
            {!isLivePublished && (
              <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <Calendar className="h-3.5 w-3.5 text-[#C8FF00]" />
                  {langUI === 'bn' ? 'পোস্টের তারিখ' : 'Scheduled Date'}
                </label>
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <Clock className="h-3.5 w-3.5 text-[#C8FF00]" />
                  {langUI === 'bn' ? 'পোস্টের সময়' : 'Scheduled Time'}
                </label>
                <input
                  type="time"
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
            </div>

            {/* Target Channels */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                {langUI === 'bn' ? 'পোস্টিং চ্যানেল' : 'Target Social Channels'}
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {PLATFORM_META.map((ch) => {
                  const on = platforms.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => togglePlatform(ch.id)}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                        on
                          ? 'border-[#C8FF00]/70 bg-[#C8FF00]/12 text-white'
                          : 'border-slate-800 bg-[#0A0D14] text-slate-400'
                      }`}
                    >
                      <SocialBadgeIcon platform={ch.id} size="sm" />
                      <span className="truncate">{langUI === 'bn' ? ch.bnName : ch.shortName}</span>
                    </button>
                  );
                })}
              </div>
            </div>
              </>
            )}

            {/* Custom Cover Thumbnail Uploader */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#0A0D14] p-3">
              <div className="flex items-center gap-3">
                <div className="h-14 w-9 shrink-0 overflow-hidden rounded-lg border border-slate-700 bg-black">
                  {reel.cover_path ? (
                    <img
                      src={`${reel.cover_path}?v=${coverVersion}&t=${encodeURIComponent(reel.updated_at || '')}`}
                      alt="Cover"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-600">
                      <ImageIcon className="h-4 w-4" />
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-xs font-bold text-white">
                    {langUI === 'bn' ? 'কভার থাম্বনেইল (YouTube / FB / IG)' : 'Cover Thumbnail (YouTube / FB / IG)'}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {langUI === 'bn' ? 'নিজের তৈরি কাস্টম PNG/JPG কভার আপলোড করুন' : 'Replace with your own Canva/Photoshop PNG or JPG cover'}
                  </div>
                </div>
              </div>
              <input
                ref={coverFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleCoverFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingCover}
                onClick={() => coverFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#C8FF00]/50 bg-[#C8FF00]/15 px-3.5 py-2 text-xs font-bold text-[#C8FF00] hover:bg-[#C8FF00]/25 cursor-pointer"
              >
                {uploadingCover ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImageIcon className="h-3.5 w-3.5" />}
                {langUI === 'bn' ? 'নতুন কভার আপলোড' : 'Upload Cover'}
              </button>
            </div>

            {/* Background Music Mood (Only before publishing live) */}
            {!isLivePublished && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <Music className="h-3.5 w-3.5 text-[#C8FF00]" />
                  {langUI === 'bn' ? 'ব্যাকগ্রাউন্ড মিউজিক' : 'Background Music'}
                </label>
                {bgmMood !== 'none' && (
                  <span className="text-[10px] font-semibold text-emerald-400">
                    {langUI === 'bn' ? 'কথার সময় সাউন্ড অটো কমবে ✓' : 'Auto-lowers under voice ✓'}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {BGM_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBgmMood(opt.id)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      bgmMood === opt.id
                        ? 'border-[#C8FF00] bg-[#C8FF00] text-slate-950'
                        : 'border-slate-800 bg-[#0A0D14] text-slate-400 hover:text-white'
                    }`}
                  >
                    {langUI === 'bn' ? opt.bn : opt.label}
                  </button>
                ))}
              </div>
            </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2.5 text-[11px] font-medium text-sky-400">
              {langUI === 'bn'
                ? 'টিপস: স্ক্রিপ্টের লেখা বা মিউজিক বদলানোর পর নিচের "সেভ ও রি-রেন্ডার" বাটনে চাপলে নতুন ভয়েস ও ক্যাপশনসহ MP4 তৈরি হবে।'
                : 'Tip: After editing scene lines or music, click "Save & Re-Render MP4" to rebuild voiceover, visuals & captions automatically.'}
            </div>
            {scenes.map((sc, idx) => (
              <div key={idx} className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-extrabold text-[#C8FF00]">
                    SCENE {idx + 1} · {sc.step_label}
                  </span>
                  <span className="rounded bg-[#10141F] px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                    {sc.metric_badge}
                  </span>
                </div>
                <input
                  value={sc.headline}
                  onChange={(e) => updateScene(idx, 'headline', e.target.value)}
                  placeholder="On-screen headline..."
                  className="w-full rounded-lg border border-slate-800 bg-[#10141F] px-3 py-1.5 text-xs font-bold text-white focus:border-[#C8FF00] focus:outline-none"
                />
                <textarea
                  rows={2}
                  value={sc.narration}
                  onChange={(e) => updateScene(idx, 'narration', e.target.value)}
                  placeholder="Spoken narration..."
                  className="w-full rounded-lg border border-slate-800 bg-[#10141F] px-3 py-1.5 text-xs text-slate-200 focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </DetailModal>
  );
};

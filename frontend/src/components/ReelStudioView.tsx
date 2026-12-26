import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clapperboard,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  Play,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  Wand2,
} from 'lucide-react';
import { api } from '../api';
import type { HookItem, ReelItem, TopicItem } from '../types';
import { StatusPill } from './DashboardView';

interface Props {
  reels: ReelItem[];
  hooks: HookItem[];
  topics: TopicItem[];
  settingsMap: Record<string, string>;
  selectedReelId: number | null;
  prefillTopic?: string;
  langUI: 'en' | 'bn';
  onSelectReel: (id: number | null) => void;
  onRefreshAll: () => void;
}

const STYLE_OPTIONS = [
  { id: 'motion_cards', label: 'Motion Cards', desc: 'Neon dark flowchart & bar charts', badge: 'BEST' },
  { id: 'blocky_3d', label: 'Blocky 3D', desc: 'Isometric geometric 3D blocks', badge: '3D' },
  { id: 'stick_figures', label: 'Stick Figures', desc: 'Viral hand-drawn explainer vibe', badge: 'VIRAL' },
  { id: 'linocut', label: 'Linocut', desc: 'Editorial high-contrast print art', badge: 'ART' },
  { id: 'cats', label: 'Mascot Cats', desc: 'Playful neon character cards', badge: 'FUN' },
];

const PIPELINE_STEPS = [
  { key: 'strategy_hook', label: 'Strategy' },
  { key: 'script_agent', label: 'Script' },
  { key: 'fact_check', label: 'Fact Check' },
  { key: 'voiceover_agent', label: 'Voiceover' },
  { key: 'visual_agent', label: 'Frames' },
  { key: 'frame_check', label: 'Frame QA' },
  { key: 'ffmpeg_render', label: 'FFmpeg' },
  { key: 'awaiting_approval', label: 'Approval' },
];

export const ReelStudioView: React.FC<Props> = ({
  reels,
  hooks,
  topics,
  settingsMap,
  selectedReelId,
  prefillTopic,
  langUI,
  onSelectReel,
  onRefreshAll,
}) => {
  const [topic, setTopic] = useState(prefillTopic || '');
  const [customHook, setCustomHook] = useState('');
  const [niche, setNiche] = useState(settingsMap.default_niche || 'AI Automation & Tech');
  const [language, setLanguage] = useState<'en' | 'bn'>(settingsMap.default_language === 'bn' ? 'bn' : 'en');
  const [style, setStyle] = useState(settingsMap.default_visual_style || 'motion_cards');
  const [ctaKeyword, setCtaKeyword] = useState(settingsMap.default_cta_keyword || 'AGENT');
  const [scheduledTime, setScheduledTime] = useState(settingsMap.daily_publish_time || '19:00');
  const [platforms, setPlatforms] = useState<string[]>(
    (settingsMap.default_platforms || 'instagram,tiktok,youtube_shorts')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  const [autoTelegram, setAutoTelegram] = useState((settingsMap.auto_send_telegram || 'true') === 'true');
  const [settingsSynced, setSettingsSynced] = useState(false);

  // Hydrate composer defaults dynamically once user settings load
  useEffect(() => {
    if (settingsSynced || !Object.keys(settingsMap).length) return;
    if (settingsMap.default_niche) setNiche(settingsMap.default_niche);
    if (settingsMap.default_language === 'bn' || settingsMap.default_language === 'en') {
      setLanguage(settingsMap.default_language);
    }
    if (settingsMap.default_visual_style) setStyle(settingsMap.default_visual_style);
    if (settingsMap.default_cta_keyword) setCtaKeyword(settingsMap.default_cta_keyword);
    if (settingsMap.daily_publish_time) setScheduledTime(settingsMap.daily_publish_time);
    if (settingsMap.default_platforms) {
      const pList = settingsMap.default_platforms.split(',').map((s) => s.trim()).filter(Boolean);
      if (pList.length) setPlatforms(pList);
    }
    if (settingsMap.auto_send_telegram) {
      setAutoTelegram(settingsMap.auto_send_telegram === 'true');
    }
    setSettingsSynced(true);
  }, [settingsMap, settingsSynced]);

  const [launching, setLaunching] = useState(false);
  const [activeReel, setActiveReel] = useState<ReelItem | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'preview' | 'script' | 'qa' | 'logs'>('preview');
  const [previewMode, setPreviewMode] = useState<'video' | 'cover'>('video');
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  useEffect(() => {
    if (prefillTopic) setTopic(prefillTopic);
  }, [prefillTopic]);

  // Fetch full reel detail + poll while running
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
        // ignore transient poll error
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
    setActionMsg(null);
    try {
      const created = await api.generateReel({
        topic: topic.trim() || undefined,
        custom_hook: customHook.trim() || undefined,
        niche,
        language,
        style,
        cta_keyword: ctaKeyword.trim() || 'AGENT',
        platforms: platforms.length ? platforms : ['instagram'],
        scheduled_time: scheduledTime,
        auto_send_telegram: autoTelegram,
      });
      setActiveReel(created);
      onSelectReel(created.id);
      setInspectorTab('preview');
      onRefreshAll();
    } catch (err) {
      setActionMsg(`Error: ${err instanceof Error ? err.message : 'Failed to start pipeline'}`);
    } finally {
      setLaunching(false);
    }
  };

  const handleApprove = async () => {
    if (!activeReel) return;
    const updated = await api.approveReel(activeReel.id, { action: 'approve', scheduled_time: activeReel.scheduled_time });
    setActiveReel(updated);
    setActionMsg('Approved & scheduled for multi-platform publishing!');
    onRefreshAll();
  };

  const handleSendTelegram = async () => {
    if (!activeReel) return;
    const res = await api.sendTelegram(activeReel.id);
    setActionMsg(res.sent ? 'Sent video to Telegram Bot!' : `Telegram: ${res.reason}`);
    onRefreshAll();
  };

  const handleDelete = async (id: number) => {
    await api.deleteReel(id);
    if (selectedReelId === id) {
      onSelectReel(null);
      setActiveReel(null);
    }
    onRefreshAll();
  };

  const filteredHooks = hooks.filter((h) => h.language === language);
  const filteredTopics = topics.filter((t) => t.status === 'not_yet');

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* LEFT: Composer + Reel History */}
      <div className="space-y-5 xl:col-span-5">
        <form
          onSubmit={handleLaunch}
          className="rounded-2xl border border-slate-800/80 bg-[#10141F] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-white">
                <Wand2 className="h-4 w-4 text-[#C8FF00]" />
                {langUI === 'bn' ? 'অটোনোমাস রিল কম্পোজার' : 'Autonomous Reel Composer'}
              </h2>
              <p className="text-xs text-slate-400">
                {langUI === 'bn'
                  ? 'টপিক ফাঁকা রাখলে Strategy Agent নিজেই সেরা টপিক বেছে নেবে'
                  : 'Leave topic empty to let Strategy Agent auto-pick from Content Map'}
              </p>
            </div>
            {/* Language Switch */}
            <div className="flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`rounded-md px-2.5 py-1 font-semibold transition cursor-pointer ${
                  language === 'en' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLanguage('bn')}
                className={`rounded-md px-2.5 py-1 font-semibold transition cursor-pointer ${
                  language === 'bn' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                বাংলা
              </button>
            </div>
          </div>

          {/* Topic Input + Quick Pick */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {langUI === 'bn' ? 'ভিডিওর টপিক (ঐচ্ছিক)' : 'Reel Topic (Optional — Auto-picks if blank)'}
            </label>
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={
                language === 'bn'
                  ? 'যেমন: কম খরচে AI এজেন্ট দিয়ে রিল অটোমেশন'
                  : 'e.g. AI Agent That Edits & Posts Your Reels Automatically'
              }
              className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#C8FF00] focus:outline-none"
            />
            {filteredTopics.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {filteredTopics.slice(0, 3).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTopic(t.topic);
                      setLanguage(t.language === 'bn' ? 'bn' : 'en');
                    }}
                    className="max-w-full truncate rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1 text-[11px] text-slate-300 hover:border-[#C8FF00]/50 hover:text-[#C8FF00] cursor-pointer"
                  >
                    + {t.topic}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Hook Selector */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {langUI === 'bn' ? 'ওপেনিং হুক (হুক ব্যাংক থেকে বা নিজের)' : 'Opening Hook (Auto-picks Winner if blank)'}
            </label>
            <input
              value={customHook}
              onChange={(e) => setCustomHook(e.target.value)}
              placeholder={
                language === 'bn'
                  ? 'ফাঁকা রাখলে সেরা হুক অটো সিলেক্ট হবে...'
                  : 'Leave blank to use highest-multiplier hook from Hook Bank...'
              }
              className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#C8FF00] focus:outline-none"
            />
            {filteredHooks.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {filteredHooks.slice(0, 2).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setCustomHook(h.hook_text)}
                    className="max-w-full truncate rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1 text-[11px] text-slate-400 hover:border-[#C8FF00]/40 hover:text-white cursor-pointer"
                  >
                    🔥 {h.outlier_multiplier}× · {h.hook_text}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Visual Style Grid */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {langUI === 'bn' ? 'ভিজ্যুয়াল স্টাইল বেছে নিন' : 'Visual Style Preset'}
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {STYLE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStyle(opt.id)}
                  className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                    style === opt.id
                      ? 'border-[#C8FF00] bg-[#C8FF00]/10'
                      : 'border-slate-800 bg-[#0B0E17] hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{opt.label}</span>
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-bold text-[#C8FF00]">
                      {opt.badge}
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] leading-tight text-slate-400">{opt.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Niche, CTA & Time */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-400">Niche</label>
              <input
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-[#0A0D14] px-2.5 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-400">CTA Keyword</label>
              <input
                value={ctaKeyword}
                onChange={(e) => setCtaKeyword(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-[#0A0D14] px-2.5 py-2 text-xs font-mono text-[#C8FF00] focus:border-[#C8FF00] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-400">Publish Time</label>
              <input
                type="time"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-[#0A0D14] px-2.5 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              />
            </div>
          </div>

          {/* Target Platforms + Telegram Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'instagram', label: 'Instagram' },
                { id: 'tiktok', label: 'TikTok' },
                { id: 'youtube_shorts', label: 'YT Shorts' },
                { id: 'facebook_reels', label: 'FB Reels' },
              ].map((p) => {
                const active = platforms.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePlatform(p.id)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      active
                        ? 'border-[#C8FF00]/60 bg-[#C8FF00]/15 text-[#C8FF00]'
                        : 'border-slate-800 bg-slate-900 text-slate-400'
                    }`}
                  >
                    {active ? '✓ ' : ''}
                    {p.label}
                  </button>
                );
              })}
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoTelegram}
                onChange={(e) => setAutoTelegram(e.target.checked)}
                className="accent-[#C8FF00]"
              />
              Auto-send Telegram
            </label>
          </div>

          <button
            type="submit"
            disabled={launching}
            className="glow-lime flex w-full items-center justify-center gap-2 rounded-xl bg-[#C8FF00] py-3 text-sm font-bold text-slate-950 transition hover:bg-[#d8ff40] disabled:opacity-60 cursor-pointer"
          >
            {launching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {launching
              ? 'Starting Multi-Agent Pipeline...'
              : langUI === 'bn'
              ? 'AI পাইপলাইন চালু করুন ও ভিডিও বানান'
              : 'Launch Autonomous Pipeline & Render MP4'}
          </button>
        </form>

        {/* Saved Reels List */}
        <div className="rounded-2xl border border-slate-800/80 bg-[#10141F] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Production History ({reels.length})
            </h3>
          </div>
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {reels.map((r) => (
              <div
                key={r.id}
                onClick={() => onSelectReel(r.id)}
                className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition cursor-pointer ${
                  selectedReelId === r.id
                    ? 'border-[#C8FF00]/70 bg-[#C8FF00]/10'
                    : 'border-slate-800/80 bg-[#0B0E17] hover:border-slate-700'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-white">
                    #{r.id} · {r.title}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[10px] text-slate-400">
                    <span>{r.language.toUpperCase()}</span>
                    <span>•</span>
                    <span>{r.style}</span>
                    {r.duration_sec > 0 && <span>• {r.duration_sec}s</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill status={r.status} />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(r.id);
                    }}
                    className="rounded-lg p-1 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
                    title="Delete reel"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {reels.length === 0 && (
              <p className="py-6 text-center text-xs text-slate-500">
                Your generated reels will appear here.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* RIGHT: Live Pipeline Monitor + 9:16 Video Preview */}
      <div className="xl:col-span-7">
        {!activeReel ? (
          <div className="flex h-full min-h-[540px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-[#0D111A] p-8 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#C8FF00]/30 bg-[#C8FF00]/10 text-[#C8FF00]">
              <Clapperboard className="h-8 w-8" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-white">
              {langUI === 'bn' ? 'রিল প্রোডাকশন স্টুডিও প্রস্তুত' : 'Reel Production Monitor Ready'}
            </h3>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-400">
              {langUI === 'bn'
                ? 'বাম দিক থেকে টপিক ও স্টাইল দিয়ে "AI পাইপলাইন চালু করুন" বাটনে ক্লিক করুন। স্ক্রিপ্ট, ফ্যাক্ট-চেক, ভয়েসওভার এবং ৯:১৬ MP4 ভিডিও এখানে লাইভ দেখতে পারবেন।'
                : 'Configure a topic on the left and click Launch. You can watch every agent execute live, inspect fact-checks, preview the 9:16 MP4 with kinetic captions, and approve in 1 click.'}
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-800/80 bg-[#10141F] p-5 space-y-5">
            {/* Header & Progress */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-[#C8FF00]">REEL #{activeReel.id}</span>
                  <StatusPill status={activeReel.status} />
                </div>
                <h2 className="mt-1 text-lg font-bold text-white">{activeReel.title}</h2>
                <p className="text-xs text-slate-400">Hook: “{activeReel.hook_used}”</p>
              </div>
              {activeReel.status === 'ready_for_approval' && (
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={handleSendTelegram}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Telegram
                  </button>
                  <button
                    onClick={handleApprove}
                    className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Tap Yes · Approve ({activeReel.scheduled_time})
                  </button>
                </div>
              )}
            </div>

            {actionMsg && (
              <div className="rounded-xl border border-[#C8FF00]/30 bg-[#C8FF00]/10 px-3.5 py-2 text-xs font-medium text-[#C8FF00]">
                {actionMsg}
              </div>
            )}

            {activeReel.error_message && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                Pipeline Error: {activeReel.error_message}
              </div>
            )}

            {/* Stepper Progress Bar */}
            <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3.5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300">
                  {activeReel.status === 'running' || activeReel.status === 'queued'
                    ? `Running: ${activeReel.current_step.replace(/_/g, ' ')}...`
                    : `Stage: ${activeReel.current_step.replace(/_/g, ' ')}`}
                </span>
                <span className="font-mono font-bold text-[#C8FF00]">{activeReel.progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-[#C8FF00] transition-all duration-500"
                  style={{ width: `${activeReel.progress}%` }}
                />
              </div>
              <div className="mt-3 grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                {PIPELINE_STEPS.map((st, idx) => {
                  const pct = ((idx + 1) / PIPELINE_STEPS.length) * 100;
                  const done = activeReel.progress >= pct - 4;
                  const current = activeReel.current_step === st.key;
                  return (
                    <div
                      key={st.key}
                      className={`rounded-lg border px-1.5 py-1 text-center text-[10px] font-semibold ${
                        current
                          ? 'border-[#C8FF00] bg-[#C8FF00]/15 text-[#C8FF00]'
                          : done
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          : 'border-slate-800 bg-slate-900/60 text-slate-500'
                      }`}
                    >
                      {st.label}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Inspector Sub-tabs */}
            <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
              {[
                { id: 'preview', label: '9:16 Video & Cover', icon: Play },
                { id: 'script', label: 'Script & Scenes', icon: FileText },
                { id: 'qa', label: 'Fact-Check & Frame QA', icon: ShieldCheck },
                { id: 'logs', label: `Agent Logs (${activeReel.logs?.length || 0})`, icon: Terminal },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    onClick={() => setInspectorTab(t.id as typeof inspectorTab)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      inspectorTab === t.id
                        ? 'bg-slate-800 text-[#C8FF00]'
                        : 'text-slate-400 hover:bg-slate-900 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Tab Content */}
            {inspectorTab === 'preview' && (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
                {/* 9:16 Phone Mockup */}
                <div className="flex flex-col items-center md:col-span-6">
                  <div className="mb-2 flex gap-2">
                    <button
                      onClick={() => setPreviewMode('video')}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        previewMode === 'video' ? 'bg-[#C8FF00] text-slate-950' : 'bg-slate-900 text-slate-400'
                      }`}
                    >
                      MP4 Video
                    </button>
                    <button
                      onClick={() => setPreviewMode('cover')}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        previewMode === 'cover' ? 'bg-[#C8FF00] text-slate-950' : 'bg-slate-900 text-slate-400'
                      }`}
                    >
                      Cover Thumbnail
                    </button>
                  </div>
                  <div className="relative aspect-[9/16] w-full max-w-[270px] overflow-hidden rounded-[28px] border-4 border-slate-800 bg-black shadow-2xl">
                    {activeReel.video_path && previewMode === 'video' ? (
                      <video
                        key={activeReel.video_path}
                        src={`${activeReel.video_path}?t=${activeReel.updated_at}`}
                        controls
                        playsInline
                        className="h-full w-full object-cover"
                      />
                    ) : activeReel.cover_path && previewMode === 'cover' ? (
                      <img
                        src={`${activeReel.cover_path}?t=${activeReel.updated_at}`}
                        alt="Cover"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center">
                        <Loader2 className="h-8 w-8 animate-spin text-[#C8FF00]" />
                        <p className="mt-3 text-xs font-medium text-slate-300">Rendering 1080×1920 Reel...</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Caption & Metadata */}
                <div className="space-y-3 md:col-span-6">
                  <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Generated Social Caption
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-200">
                      {activeReel.caption || 'Generating caption...'}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3">
                      <span className="text-[10px] text-slate-500">DURATION</span>
                      <div className="mt-0.5 font-mono font-bold text-white">
                        {activeReel.duration_sec ? `${activeReel.duration_sec}s` : 'Rendering...'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3">
                      <span className="text-[10px] text-slate-500">PLATFORMS</span>
                      <div className="mt-0.5 truncate font-semibold text-[#C8FF00]">
                        {activeReel.platforms.join(', ')}
                      </div>
                    </div>
                  </div>
                  {activeReel.video_path && (
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={activeReel.video_path}
                        download={`reelforge_${activeReel.id}.mp4`}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs font-semibold text-white hover:border-[#C8FF00]/60"
                      >
                        <Download className="h-3.5 w-3.5 text-[#C8FF00]" />
                        Download 1080p MP4
                      </a>
                      {activeReel.cover_path && (
                        <a
                          href={activeReel.cover_path}
                          download={`reelforge_${activeReel.id}_cover.png`}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs font-semibold text-slate-300 hover:text-white"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                          Cover
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {inspectorTab === 'script' && (
              <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                {(activeReel.script?.scenes || []).map((sc, i) => (
                  <div key={i} className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[#C8FF00]">{sc.step_label}</span>
                      <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-300 border border-slate-800">
                        {sc.metric_badge}
                      </span>
                    </div>
                    <h4 className="mt-1 text-sm font-bold text-white">{sc.headline}</h4>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">“{sc.narration}”</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(sc.bullet_points || []).map((bp, bi) => (
                        <span key={bi} className="rounded bg-slate-900 px-2 py-0.5 text-[11px] text-slate-400">
                          • {bp}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {inspectorTab === 'qa' && (
              <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1">
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                    Fact-Check Claim Audit ({activeReel.fact_checks.length})
                  </h4>
                  <div className="space-y-2">
                    {activeReel.fact_checks.map((fc, idx) => (
                      <div key={idx} className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white">{fc.claim}</span>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              fc.status === 'verified'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {fc.status === 'verified' ? 'SOURCE ✓' : 'REWRITTEN ↺'}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400">{fc.reason}</p>
                        {fc.status === 'rewritten' && (
                          <p className="mt-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-200">
                            Updated: {fc.rewritten_claim}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                    Vision Frame QA ({activeReel.frame_checks.length})
                  </h4>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {activeReel.frame_checks.map((fr, idx) => (
                      <div key={idx} className="rounded-xl border border-slate-800 bg-[#0A0D14] p-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-white">Scene #{fr.scene}</span>
                          <span className="text-[10px] font-bold uppercase text-emerald-400">{fr.status} ✓</span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400">{fr.note}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {inspectorTab === 'logs' && (
              <div className="max-h-[460px] space-y-2 overflow-y-auto rounded-xl border border-slate-800 bg-[#07090F] p-3.5 font-mono text-xs">
                {(activeReel.logs || []).map((log) => (
                  <div key={log.id} className="flex items-start gap-2.5 border-b border-slate-800/60 pb-2 last:border-none">
                    <span
                      className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                        log.status === 'completed'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : log.status === 'failed'
                          ? 'bg-red-500/20 text-red-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {log.agent_name}
                    </span>
                    <span className="text-slate-300">{log.message}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

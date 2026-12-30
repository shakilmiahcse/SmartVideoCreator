import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Clock,
  Edit3,
  Flame,
  GripVertical,
  Play,
  Plus,
  UploadCloud,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { ReelItem, TabKey } from '../types';
import { QuickEditReelModal } from './ui/QuickEditReelModal';
import { useSwal } from './ui/SweetAlert';

export interface CalendarScheduleSelection {
  date: string;
  time: string;
  mode: 'autopilot' | 'direct_upload';
}

interface Props {
  reels: ReelItem[];
  defaultPublishTime?: string;
  langUI: 'en' | 'bn';
  onNavigate: (tab: TabKey) => void;
  onScheduleCreate: (sel: CalendarScheduleSelection) => void;
  onRefreshAll: () => void;
}

const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_BN = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];

const PLAT_DOT_COLOR: Record<string, string> = {
  facebook_reels: '#1877F2',
  instagram: '#E1306C',
  youtube_shorts: '#FF0000',
  tiktok: '#22D3EE',
};

const QUICK_TIMES = [
  { val: '09:00', label: '9:00 AM', tag: 'Morning', peak: false },
  { val: '13:00', label: '1:00 PM', tag: 'Lunch', peak: false },
  { val: '19:00', label: '7:00 PM', tag: 'Peak', peak: true },
  { val: '21:00', label: '9:00 PM', tag: 'Night', peak: false },
];

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const CalendarView: React.FC<Props> = ({
  reels,
  defaultPublishTime = '19:00',
  langUI,
  onScheduleCreate,
  onRefreshAll,
}) => {
  const swal = useSwal();
  const today = new Date();
  const todayIso = toISODate(today);

  const [cursor, setCursor] = useState<Date>(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [viewMode, setViewMode] = useState<'month' | 'week' | 'agenda'>('month');
  const [expandedDays, setExpandedDays] = useState<Record<string, boolean>>({});
  const [dragReelId, setDragReelId] = useState<number | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);
  const [editingReel, setEditingReel] = useState<ReelItem | null>(null);

  // Facebook Content Calendar-style SweetAlert Time Picker Dialog
  const [scheduleDate, setScheduleDate] = useState<string | null>(null);
  const [pickedTime, setPickedTime] = useState(defaultPublishTime);
  const [pickedMode, setPickedMode] = useState<'autopilot' | 'direct_upload'>('autopilot');

  useEffect(() => {
    if (!scheduleDate) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setScheduleDate(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [scheduleDate]);

  const reelsByDate = useMemo(() => {
    const map: Record<string, ReelItem[]> = {};
    for (const r of reels) {
      const dt = r.scheduled_date || (r.created_at ? r.created_at.slice(0, 10) : todayIso);
      if (!map[dt]) map[dt] = [];
      map[dt].push(r);
    }
    Object.values(map).forEach((arr) =>
      arr.sort((a, b) => (a.scheduled_time || '').localeCompare(b.scheduled_time || ''))
    );
    return map;
  }, [reels, todayIso]);

  const calendarCells = useMemo(() => {
    if (viewMode === 'week') {
      const start = new Date(today);
      start.setDate(today.getDate() - today.getDay());
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        return { date: d, iso: toISODate(d), inMonth: true };
      });
    }
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    return Array.from({ length: totalCells }, (_, i) => {
      const d = new Date(year, month, 1 - startOffset + i);
      return {
        date: d,
        iso: toISODate(d),
        inMonth: d.getMonth() === month,
      };
    });
  }, [cursor, viewMode, today]);

  const handleDropOnDate = async (targetIso: string) => {
    setDragOverDate(null);
    if (!dragReelId) return;
    const targetReel = reels.find((r) => r.id === dragReelId);
    setDragReelId(null);
    if (!targetReel || targetReel.scheduled_date === targetIso) return;
    try {
      await api.editReel(targetReel.id, { scheduled_date: targetIso });
      swal.toast(
        langUI === 'bn'
          ? `"${targetReel.title}" → ${targetIso} তারিখে শিডিউল হয়েছে ✓`
          : `Rescheduled "${targetReel.title}" to ${targetIso} ✓`,
        'success'
      );
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Reschedule failed', 'danger');
    }
  };

  const openDaySchedulePopup = (isoDate: string) => {
    setPickedTime(defaultPublishTime || '19:00');
    setScheduleDate(isoDate);
  };

  const confirmScheduleAndRedirect = () => {
    if (!scheduleDate) return;
    const sel: CalendarScheduleSelection = {
      date: scheduleDate,
      time: pickedTime || '19:00',
      mode: pickedMode,
    };
    setScheduleDate(null);
    onScheduleCreate(sel);
  };

  const formatNiceDate = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    return dt.toLocaleDateString(langUI === 'bn' ? 'bn-BD' : 'en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const monthTitle = cursor.toLocaleDateString(langUI === 'bn' ? 'bn-BD' : 'en-US', {
    month: 'long',
    year: 'numeric',
  });

  const upcomingCount = reels.filter((r) => (r.scheduled_date || '') >= todayIso && r.status !== 'rejected').length;
  const readyCount = reels.filter((r) => r.status === 'ready_for_approval').length;
  const publishedCount = reels.filter((r) => r.status === 'published').length;

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Header & KPI Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-[#10141F] p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C8FF00]/15 text-[#C8FF00]">
            <CalendarIcon className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-extrabold text-white">
              {langUI === 'bn' ? 'ভিজুয়াল কনটেন্ট ক্যালেন্ডার' : 'Visual Content Calendar'}
            </h1>
            <p className="text-xs text-slate-400">
              {langUI === 'bn'
                ? 'যেকোনো তারিখের ঘরে ক্লিক করে সময় সিলেক্ট করুন ও নতুন ভিডিও বানান — অথবা ড্র্যাগ করে তারিখ বদলান'
                : 'Click any date cell to pick a time & create a post (like Meta Planner), or drag videos to reschedule'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 text-[11px] font-bold">
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-400">
              {publishedCount} Live
            </span>
            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-amber-400">
              {readyCount} Ready
            </span>
            <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-sky-400">
              {upcomingCount} Scheduled
            </span>
          </div>

          <button
            type="button"
            onClick={() => openDaySchedulePopup(todayIso)}
            className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {langUI === 'bn' ? 'শিডিউল করুন' : 'Schedule Video'}
          </button>
        </div>
      </div>

      {/* Calendar Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#10141F] px-5 py-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
            className="rounded-xl border border-slate-800 bg-[#0A0D14] p-2 text-slate-300 hover:border-[#C8FF00]/50 hover:text-white cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[155px] text-center text-sm font-extrabold text-white">{monthTitle}</span>
          <button
            type="button"
            onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
            className="rounded-xl border border-slate-800 bg-[#0A0D14] p-2 text-slate-300 hover:border-[#C8FF00]/50 hover:text-white cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setCursor(new Date(today.getFullYear(), today.getMonth(), 1))}
            className="ml-1 rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-1.5 text-xs font-bold text-[#C8FF00] hover:border-[#C8FF00]/50 cursor-pointer"
          >
            {langUI === 'bn' ? 'আজ' : 'Today'}
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2.5 text-[10px] font-bold text-slate-400">
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#1877F2]" /> FB</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#E1306C]" /> IG</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#FF0000]" /> YT</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#22D3EE]" /> TT</span>
          </div>

          <div className="flex rounded-xl border border-slate-800 bg-[#0A0D14] p-1 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`rounded-lg px-3 py-1 font-bold cursor-pointer ${
                viewMode === 'month' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              {langUI === 'bn' ? 'মাস' : 'Month'}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`rounded-lg px-3 py-1 font-bold cursor-pointer ${
                viewMode === 'week' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              {langUI === 'bn' ? 'সপ্তাহ' : 'Week'}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('agenda')}
              className={`rounded-lg px-3 py-1 font-bold cursor-pointer ${
                viewMode === 'agenda' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              {langUI === 'bn' ? 'টাইমলাইন' : 'Agenda'}
            </button>
          </div>
        </div>
      </div>

      {/* Calendar Grid OR Chronological Agenda Timeline */}
      {viewMode === 'agenda' ? (
        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
          {Object.keys(reelsByDate).length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 py-10 text-center text-xs text-slate-400">
              {langUI === 'bn' ? 'কোনো শিডিউল করা ভিডিও নেই — উপরে "শিডিউল করুন" চাপুন।' : 'No scheduled videos yet — click "Schedule Video" above.'}
            </div>
          ) : (
            Object.entries(reelsByDate)
              .sort(([a], [b]) => b.localeCompare(a))
              .map(([iso, dayReels]) => (
                <div key={iso} className="space-y-2">
                  <div className="flex items-center justify-between border-b border-slate-800/80 pb-1.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-lg px-2.5 py-0.5 font-mono text-[11px] font-extrabold ${
                          iso === todayIso ? 'bg-[#C8FF00] text-slate-950' : 'bg-[#0A0D14] text-white border border-slate-800'
                        }`}
                      >
                        {formatNiceDate(iso)}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400">
                        {dayReels.length} {langUI === 'bn' ? 'টি ভিডিও' : dayReels.length === 1 ? 'video' : 'videos'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openDaySchedulePopup(iso)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0A0D14] px-2.5 py-1 text-[10.5px] font-bold text-[#C8FF00] hover:border-[#C8FF00]/60 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" /> {langUI === 'bn' ? 'যোগ করুন' : 'Add'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {dayReels.map((reel) => {
                      const prMode = String(((reel.publish_result || {}) as Record<string, unknown>).mode || '');
                      const statusLabel =
                        reel.status === 'published'
                          ? prMode === 'scheduled_waiting'
                            ? langUI === 'bn'
                              ? 'শিডিউল করা'
                              : 'Scheduled'
                            : langUI === 'bn'
                            ? 'লাইভ ✓'
                            : 'Live ✓'
                          : reel.status === 'ready_for_approval'
                          ? langUI === 'bn'
                            ? 'অ্যাপ্রুভাল বাকি'
                            : 'Ready to Post'
                          : reel.status === 'failed'
                          ? langUI === 'bn'
                            ? 'ব্যর্থ'
                            : 'Failed'
                          : reel.status.replace(/_/g, ' ');
                      return (
                        <div
                          key={reel.id}
                          onClick={() => setEditingReel(reel)}
                          className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0A0D14] p-3 transition hover:border-[#C8FF00]/60 cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {reel.cover_path ? (
                              <img src={reel.cover_path} alt="" className="h-12 w-8 shrink-0 rounded object-cover bg-black" />
                            ) : (
                              <div className="flex h-12 w-8 shrink-0 items-center justify-center rounded bg-black text-[#C8FF00]">
                                <Play className="h-3.5 w-3.5" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                <span className="font-mono font-extrabold text-[#C8FF00]">{reel.scheduled_time}</span>
                                <span
                                  className={`rounded-full px-2 py-0.5 font-bold ${
                                    reel.status === 'published'
                                      ? 'bg-emerald-500/15 text-emerald-400'
                                      : reel.status === 'ready_for_approval'
                                      ? 'bg-amber-500/15 text-amber-400'
                                      : 'bg-rose-500/15 text-rose-400'
                                  }`}
                                >
                                  {statusLabel}
                                </span>
                              </div>
                              <div className="mt-0.5 truncate text-xs font-extrabold text-white">{reel.title}</div>
                              <div className="mt-1 flex items-center gap-1">
                                {(reel.platforms || []).slice(0, 4).map((p) => (
                                  <span
                                    key={p}
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: PLAT_DOT_COLOR[p] || '#94A3B8' }}
                                  />
                                ))}
                              </div>
                            </div>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-700 bg-[#10141F] px-2.5 py-1 text-[10.5px] font-bold text-[#C8FF00]">
                            <Edit3 className="h-3 w-3" /> {langUI === 'bn' ? 'এডিট' : 'Edit'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
          )}
        </div>
      ) : (
      <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-[#10141F]">
        <div className="min-w-[780px]">
          <div className="grid grid-cols-7 border-b border-slate-800 bg-[#0A0D14]">
            {(langUI === 'bn' ? WEEKDAYS_BN : WEEKDAYS_EN).map((day) => (
              <div key={day} className="px-3 py-2.5 text-center text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-800/70">
            {calendarCells.map((cell) => {
              const items = reelsByDate[cell.iso] || [];
              const isToday = cell.iso === todayIso;
              const isDropTarget = dragOverDate === cell.iso;

              return (
                <div
                  key={cell.iso}
                  onClick={() => openDaySchedulePopup(cell.iso)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverDate(cell.iso);
                  }}
                  onDragLeave={() => setDragOverDate((cur) => (cur === cell.iso ? null : cur))}
                  onDrop={() => handleDropOnDate(cell.iso)}
                  className={`group/cell min-h-[136px] p-2 transition cursor-pointer hover:bg-[#C8FF00]/5 ${
                    viewMode === 'week' ? 'min-h-[260px]' : ''
                  } ${
                    isDropTarget
                      ? 'bg-[#C8FF00]/15 ring-2 ring-inset ring-[#C8FF00]'
                      : !cell.inMonth
                      ? 'bg-[#0A0D14]/60 opacity-60'
                      : ''
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-1">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                        isToday ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 group-hover/cell:text-white'
                      }`}
                    >
                      {cell.date.getDate()}
                    </span>

                    {/* Meta-style "+ Schedule" pill on cell hover */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openDaySchedulePopup(cell.iso);
                      }}
                      className="inline-flex items-center gap-0.5 rounded-lg border border-[#C8FF00]/45 bg-[#C8FF00]/15 px-1.5 py-0.5 text-[9px] font-extrabold text-[#C8FF00] opacity-0 transition group-hover/cell:opacity-100 hover:bg-[#C8FF00] hover:text-slate-950 cursor-pointer"
                    >
                      <Plus className="h-2.5 w-2.5" />
                      {langUI === 'bn' ? 'শিডিউল' : 'Schedule'}
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {(viewMode === 'month' && !expandedDays[cell.iso] ? items.slice(0, 2) : items).map((reel) => {
                      const prMode = String(((reel.publish_result || {}) as Record<string, unknown>).mode || '');
                      const statusColor =
                        reel.status === 'published'
                          ? 'border-emerald-500/40 bg-emerald-500/10'
                          : reel.status === 'ready_for_approval'
                          ? 'border-amber-500/40 bg-amber-500/10'
                          : reel.status === 'failed'
                          ? 'border-rose-500/40 bg-rose-500/10'
                          : 'border-sky-500/40 bg-sky-500/10';
                      const shortStatus =
                        reel.status === 'published'
                          ? prMode === 'scheduled_waiting'
                            ? 'Scheduled'
                            : 'Live'
                          : reel.status === 'ready_for_approval'
                          ? 'Ready'
                          : reel.status === 'failed'
                          ? 'Failed'
                          : reel.status.replace(/_/g, ' ');
                      return (
                        <div
                          key={reel.id}
                          draggable
                          onDragStart={(e) => {
                            e.stopPropagation();
                            setDragReelId(reel.id);
                          }}
                          onDragEnd={() => {
                            setDragReelId(null);
                            setDragOverDate(null);
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingReel(reel);
                          }}
                          className={`group rounded-xl border p-1.5 transition hover:border-[#C8FF00] cursor-pointer ${statusColor}`}
                        >
                          <div className="flex items-start gap-1.5">
                            <GripVertical className="mt-0.5 h-3 w-3 shrink-0 text-slate-500 opacity-60 group-hover:opacity-100" />
                            {reel.cover_path ? (
                              <img
                                src={reel.cover_path}
                                alt=""
                                className="h-8 w-5 shrink-0 rounded object-cover bg-black"
                              />
                            ) : (
                              <div className="flex h-8 w-5 shrink-0 items-center justify-center rounded bg-black text-[#C8FF00]">
                                <Play className="h-2.5 w-2.5" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[10px] font-extrabold text-white">{reel.title}</div>
                              <div className="mt-0.5 flex items-center justify-between gap-1">
                                <span className="inline-flex items-center gap-0.5 font-mono text-[9px] font-bold text-slate-400">
                                  <Clock className="h-2.5 w-2.5" /> {reel.scheduled_time}
                                </span>
                                <div className="flex items-center gap-0.5">
                                  {(reel.platforms || []).slice(0, 4).map((p) => (
                                    <span
                                      key={p}
                                      className="h-1.5 w-1.5 rounded-full"
                                      style={{ backgroundColor: PLAT_DOT_COLOR[p] || '#94A3B8' }}
                                    />
                                  ))}
                                </div>
                              </div>
                            </div>
                          </div>
                          <div className="mt-1 flex items-center justify-between border-t border-slate-800/40 pt-1 text-[9px] font-bold">
                            <span className="inline-flex items-center gap-0.5 text-slate-400">
                              {reel.status === 'published' ? (
                                <CheckCircle2 className="h-2.5 w-2.5 text-emerald-400" />
                              ) : null}
                              {shortStatus}
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-[#C8FF00] opacity-0 transition group-hover:opacity-100">
                              <Edit3 className="h-2.5 w-2.5" /> Edit
                            </span>
                          </div>
                        </div>
                      );
                    })}
                    {viewMode === 'month' && items.length > 2 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedDays((prev) => ({ ...prev, [cell.iso]: !prev[cell.iso] }));
                        }}
                        className="w-full rounded-lg border border-slate-800 bg-[#0A0D14] py-1 text-center text-[10px] font-extrabold text-[#C8FF00] hover:border-[#C8FF00]/50 cursor-pointer"
                      >
                        {expandedDays[cell.iso]
                          ? langUI === 'bn'
                            ? 'কম দেখান'
                            : 'Show less'
                          : `+${items.length - 2} ${langUI === 'bn' ? 'আরও' : 'more'}`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      )}

      {/* Facebook Content Calendar-Style SweetAlert Schedule Time Picker */}
      {scheduleDate &&
        createPortal(
          <div
            onClick={() => setScheduleDate(null)}
            className="macos-glass-backdrop fixed inset-0 z-[9998] flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="macos-glass-sheet animate-pop-in relative w-full max-w-md rounded-3xl border border-white/60 dark:border-slate-700/80 bg-[#10141F] p-6 space-y-5"
            >
              <button
                type="button"
                onClick={() => setScheduleDate(null)}
                className="absolute right-4 top-4 rounded-xl border border-slate-800 bg-[#0A0D14] p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>

              {/* SweetAlert-style Top Icon Halo & Date Heading */}
              <div className="flex flex-col items-center text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#C8FF00]/50 bg-[#C8FF00]/15 text-[#C8FF00]">
                  <CalendarIcon className="h-7 w-7" />
                </div>
                <span className="mt-3 rounded-full bg-[#C8FF00]/15 px-3 py-0.5 font-mono text-[10px] font-extrabold uppercase text-[#C8FF00]">
                  {langUI === 'bn' ? 'পোস্ট শিডিউল করুন' : 'SCHEDULE CONTENT'}
                </span>
                <h3 className="mt-1.5 text-lg font-extrabold text-white">{formatNiceDate(scheduleDate)}</h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  {langUI === 'bn'
                    ? 'সময় ও মোড বেছে নিন — সাথে সাথে Create Video পেজে নিয়ে যাবে'
                    : 'Pick your posting time & mode — we’ll pre-fill it in Create Video'}
                </p>
              </div>

              {/* Quick Peak Time Preset Chips */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-[#C8FF00]" />
                    {langUI === 'bn' ? 'পোস্ট করার সময় বেছে নিন' : 'Choose Posting Time'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
                    <Flame className="h-3 w-3" /> 7:00 PM Peak
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {QUICK_TIMES.map((qt) => {
                    const active = pickedTime === qt.val;
                    return (
                      <button
                        key={qt.val}
                        type="button"
                        onClick={() => setPickedTime(qt.val)}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                          active
                            ? 'border-[#C8FF00] bg-[#C8FF00]/15 text-white'
                            : 'border-slate-800 bg-[#0A0D14] text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <span className="font-mono">{qt.label}</span>
                        <span className={`inline-flex items-center gap-0.5 text-[10px] ${active ? 'text-[#C8FF00]' : 'text-slate-500'}`}>
                          {qt.peak && <Flame className="h-2.5 w-2.5 text-amber-400" />}
                          <span>{qt.tag}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2">
                  <span className="text-[11px] font-semibold text-slate-400">
                    {langUI === 'bn' ? 'কাস্টম সময়:' : 'Custom Time:'}
                  </span>
                  <input
                    type="time"
                    value={pickedTime}
                    onChange={(e) => setPickedTime(e.target.value)}
                    className="ml-auto rounded-lg border border-slate-700 bg-[#10141F] px-2.5 py-1 font-mono text-xs font-bold text-white focus:border-[#C8FF00] focus:outline-none"
                  />
                </div>
              </div>

              {/* Creation Mode Picker */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPickedMode('autopilot')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-extrabold transition cursor-pointer ${
                    pickedMode === 'autopilot'
                      ? 'border-[#C8FF00] bg-[#C8FF00]/15 text-white'
                      : 'border-slate-800 bg-[#0A0D14] text-slate-400 hover:text-white'
                  }`}
                >
                  <Clapperboard className="h-3.5 w-3.5 text-[#C8FF00]" />
                  {langUI === 'bn' ? 'অটো AI ভিডিও' : 'Auto AI Video'}
                </button>
                <button
                  type="button"
                  onClick={() => setPickedMode('direct_upload')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-extrabold transition cursor-pointer ${
                    pickedMode === 'direct_upload'
                      ? 'border-[#C8FF00] bg-[#C8FF00]/15 text-white'
                      : 'border-slate-800 bg-[#0A0D14] text-slate-400 hover:text-white'
                  }`}
                >
                  <UploadCloud className="h-3.5 w-3.5 text-sky-400" />
                  {langUI === 'bn' ? 'ডাইরেক্ট আপলোড' : 'Direct Upload'}
                </button>
              </div>

              {/* SweetAlert Action Footer */}
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setScheduleDate(null)}
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-900 py-2.5 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
                >
                  {langUI === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={confirmScheduleAndRedirect}
                  className="glow-lime flex-[1.5] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C8FF00] py-2.5 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                >
                  <span>{langUI === 'bn' ? 'ক্রিয়েট পেজে যান' : 'Create & Schedule'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Quick Video Editor Modal */}
      <QuickEditReelModal
        reel={editingReel}
        langUI={langUI}
        onClose={() => setEditingReel(null)}
        onSaved={() => onRefreshAll()}
      />
    </div>
  );
};

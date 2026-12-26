import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  GripVertical,
  Play,
  Plus,
} from 'lucide-react';
import { api } from '../api';
import type { ReelItem, TabKey } from '../types';
import { QuickEditReelModal } from './ui/QuickEditReelModal';
import { useSwal } from './ui/SweetAlert';

interface Props {
  reels: ReelItem[];
  langUI: 'en' | 'bn';
  onNavigate: (tab: TabKey) => void;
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

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const CalendarView: React.FC<Props> = ({ reels, langUI, onNavigate, onRefreshAll }) => {
  const swal = useSwal();
  const today = new Date();
  const todayIso = toISODate(today);

  const [cursor, setCursor] = useState<Date>(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');
  const [dragReelId, setDragReelId] = useState<number | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);
  const [editingReel, setEditingReel] = useState<ReelItem | null>(null);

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
                ? 'যেকোনো ভিডিও ড্র্যাগ করে অন্য তারিখে সরান অথবা ক্লিক করে ক্যাপশন ও সময় এডিট করুন'
                : 'Drag any video to reschedule onto another date, or click to quick-edit caption, music & time'}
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
            onClick={() => onNavigate('studio')}
            className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {langUI === 'bn' ? 'নতুন ভিডিও' : 'Add Video'}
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
          {/* Legend */}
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
          </div>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-[#10141F]">
        <div className="min-w-[780px]">
          {/* Weekday Headers */}
          <div className="grid grid-cols-7 border-b border-slate-800 bg-[#0A0D14]">
            {(langUI === 'bn' ? WEEKDAYS_BN : WEEKDAYS_EN).map((day) => (
              <div key={day} className="px-3 py-2.5 text-center text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                {day}
              </div>
            ))}
          </div>

          {/* Day Cells */}
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-800/70">
            {calendarCells.map((cell) => {
              const items = reelsByDate[cell.iso] || [];
              const isToday = cell.iso === todayIso;
              const isDropTarget = dragOverDate === cell.iso;

              return (
                <div
                  key={cell.iso}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverDate(cell.iso);
                  }}
                  onDragLeave={() => setDragOverDate((cur) => (cur === cell.iso ? null : cur))}
                  onDrop={() => handleDropOnDate(cell.iso)}
                  className={`min-h-[130px] p-2 transition ${
                    viewMode === 'week' ? 'min-h-[260px]' : ''
                  } ${
                    isDropTarget
                      ? 'bg-[#C8FF00]/15 ring-2 ring-inset ring-[#C8FF00]'
                      : !cell.inMonth
                      ? 'bg-[#0A0D14]/60 opacity-55'
                      : ''
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                        isToday ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400'
                      }`}
                    >
                      {cell.date.getDate()}
                    </span>
                    {items.length > 0 && (
                      <span className="font-mono text-[10px] font-bold text-slate-500">{items.length}</span>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {items.map((reel) => {
                      const statusColor =
                        reel.status === 'published'
                          ? 'border-emerald-500/40 bg-emerald-500/10'
                          : reel.status === 'ready_for_approval'
                          ? 'border-amber-500/40 bg-amber-500/10'
                          : 'border-sky-500/40 bg-sky-500/10';
                      return (
                        <div
                          key={reel.id}
                          draggable
                          onDragStart={() => setDragReelId(reel.id)}
                          onDragEnd={() => {
                            setDragReelId(null);
                            setDragOverDate(null);
                          }}
                          onClick={() => setEditingReel(reel)}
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
                              {reel.status === 'published'
                                ? 'Live'
                                : reel.status === 'ready_for_approval'
                                ? 'Ready'
                                : reel.status}
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-[#C8FF00] opacity-0 transition group-hover:opacity-100">
                              <Edit3 className="h-2.5 w-2.5" /> Edit
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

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

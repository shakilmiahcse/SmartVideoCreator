import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarDays,
  CheckCircle2,
  Clapperboard,
  Compass,
  Flame,
  LayoutDashboard,
  Moon,
  RefreshCw,
  Search,
  Sliders,
  Sun,
  TrendingUp,
  Workflow,
  X,
} from 'lucide-react';
import type { ReelItem, TabKey } from '../../types';

interface Props {
  open: boolean;
  theme: 'dark' | 'light';
  langUI: 'en' | 'bn';
  reels: ReelItem[];
  onClose: () => void;
  onNavigate: (tab: TabKey) => void;
  onOpenReel: (id: number) => void;
  onToggleTheme: () => void;
  onOpenTour: () => void;
  onSyncTelegram: () => void;
}

export const CommandPalette: React.FC<Props> = ({
  open,
  theme,
  langUI,
  reels,
  onClose,
  onNavigate,
  onOpenReel,
  onToggleTheme,
  onOpenTour,
  onSyncTelegram,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    setTimeout(() => inputRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const actions = useMemo(
    () => [
      { id: 'nav-home', group: 'Navigate', label: langUI === 'bn' ? 'হোম ড্যাশবোর্ড' : 'Go to Home Dashboard', icon: LayoutDashboard, run: () => onNavigate('dashboard') },
      { id: 'nav-studio', group: 'Navigate', label: langUI === 'bn' ? 'নতুন ভিডিও বানান / আপলোড' : 'Create or Upload Video', icon: Clapperboard, run: () => onNavigate('studio') },
      { id: 'nav-cal', group: 'Navigate', label: langUI === 'bn' ? 'কনটেন্ট ক্যালেন্ডার' : 'Open Content Calendar', icon: CalendarDays, run: () => onNavigate('calendar') },
      { id: 'nav-exec', group: 'Navigate', label: langUI === 'bn' ? 'ওয়ার্কফ্লো রান ও এরর লগস' : 'Workflow Runs & Error Debugger', icon: Workflow, run: () => onNavigate('executions') },
      { id: 'nav-ideas', group: 'Navigate', label: langUI === 'bn' ? 'ট্রেন্ডিং আইডিয়া ও হুক' : 'Trending Ideas & Hooks', icon: Flame, run: () => onNavigate('strategy') },
      { id: 'nav-approve', group: 'Navigate', label: langUI === 'bn' ? 'পোস্টের জন্য প্রস্তুত (অ্যাপ্রুভ)' : 'Ready to Post Queue', icon: CheckCircle2, run: () => onNavigate('approvals') },
      { id: 'nav-analytics', group: 'Navigate', label: langUI === 'bn' ? 'গ্রোথ ও অ্যানালিটিক্স' : 'Growth & Insights', icon: TrendingUp, run: () => onNavigate('analytics') },
      { id: 'nav-settings', group: 'Navigate', label: langUI === 'bn' ? 'সেটিংস ও API কানেক্ট' : 'Settings & Connect APIs', icon: Sliders, run: () => onNavigate('settings') },
      { id: 'act-tg', group: 'Quick Action', label: langUI === 'bn' ? 'টেলিগ্রাম ইনবক্স সিঙ্ক করুন' : 'Sync Telegram Approvals & Uploads', icon: RefreshCw, run: onSyncTelegram },
      { id: 'act-theme', group: 'Quick Action', label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode', icon: theme === 'dark' ? Sun : Moon, run: onToggleTheme },
      { id: 'act-tour', group: 'Quick Action', label: langUI === 'bn' ? 'কুইক গাইড ট্যুর দেখুন' : 'Launch Interactive Quick Guide', icon: Compass, run: onOpenTour },
    ],
    [langUI, theme, onNavigate, onSyncTelegram, onToggleTheme, onOpenTour]
  );

  const q = query.trim().toLowerCase();
  const filteredActions = actions.filter((a) => !q || a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q));
  const filteredReels = reels
    .filter((r) => !q || r.title.toLowerCase().includes(q) || String(r.id) === q)
    .slice(0, 6);

  if (!open) return null;

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[9999] flex items-start justify-center bg-slate-900/25 dark:bg-black/50 p-4 pt-20 backdrop-blur-[1.5px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-pop-in w-full max-w-xl overflow-hidden rounded-3xl border border-slate-800 bg-[#10141F] shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-800 px-4 py-3.5">
          <Search className="h-4 w-4 text-[#C8FF00]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={langUI === 'bn' ? 'যেকোনো পেজ, অ্যাকশন বা ভিডিও খুঁজুন...' : 'Jump to any page, action, or video...'}
            className="flex-1 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-800 bg-[#0A0D14] p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto overscroll-contain p-3 space-y-3">
          {filteredActions.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {langUI === 'bn' ? 'কুইক অ্যাকশন ও মেনু' : 'Pages & Quick Actions'}
              </div>
              {filteredActions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      act.run();
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-bold text-slate-200 transition hover:bg-[#0A0D14] hover:text-[#C8FF00] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 text-[#C8FF00]" />
                      {act.label}
                    </span>
                    <span className="rounded bg-[#0A0D14] px-2 py-0.5 text-[9px] font-semibold uppercase text-slate-400">
                      {act.group}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {filteredReels.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {langUI === 'bn' ? 'আপনার ভিডিওসমূহ' : 'Your Videos'}
              </div>
              {filteredReels.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenReel(r.id);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition hover:bg-[#0A0D14] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-[10px] font-extrabold text-[#C8FF00]">#{r.id}</span>
                    <span className="truncate font-bold text-white">{r.title}</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-[#0A0D14] px-2 py-0.5 text-[9px] font-bold uppercase text-slate-400">
                    {r.status.replace(/_/g, ' ')}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

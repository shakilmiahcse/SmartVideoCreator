import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Clapperboard,
  Compass,
  Flame,
  HelpCircle,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Moon,
  PauseCircle,
  Plus,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  Sliders,
  Sun,
  TrendingUp,
  Workflow,
  X,
} from 'lucide-react';
import { api, getStoredToken, getStoredWorkspaceId, setStoredToken, setStoredWorkspaceId } from './api';
import { AdminUsersView } from './components/AdminUsersView';
import { AnalyticsView } from './components/AnalyticsView';
import { ApiVaultView } from './components/ApiVaultView';
import { ApprovalsView } from './components/ApprovalsView';
import { AuthGate } from './components/AuthGate';
import { CalendarView, type CalendarScheduleSelection } from './components/CalendarView';
import { DashboardView } from './components/DashboardView';
import { ExecutionsView } from './components/ExecutionsView';
import { ReelStudioView } from './components/ReelStudioView';
import { StrategyView } from './components/StrategyView';
import { TechTourModal } from './components/TechTourModal';
import { BrandLogo } from './components/ui/BrandLogo';
import { CommandPalette } from './components/ui/CommandPalette';
import { DetailModal } from './components/ui/DetailModal';
import { InfoTip } from './components/ui/InfoTip';
import { useSwal } from './components/ui/SweetAlert';
import type {
  HealthData,
  HookItem,
  LessonItem,
  ReelItem,
  ResearchOutlier,
  SchedulerStatus,
  SettingItem,
  TabKey,
  TopicItem,
  UserProfile,
  WorkspaceItem,
} from './types';

export default function App() {
  const swal = useSwal();
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [langUI, setLangUI] = useState<'en' | 'bn'>('en');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('reelforge_theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [mobileMenu, setMobileMenu] = useState(false);

  // Auth state
  const [authChecking, setAuthChecking] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [pendingUsersCount, setPendingUsersCount] = useState(0);

  // Tech Tour & Global Ctrl+K Command Palette state
  const [tourOpen, setTourOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Studio data
  const [health, setHealth] = useState<HealthData | null>(null);
  const [settings, setSettings] = useState<SettingItem[]>([]);
  const [reels, setReels] = useState<ReelItem[]>([]);
  const [hooks, setHooks] = useState<HookItem[]>([]);
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [research, setResearch] = useState<ResearchOutlier[]>([]);
  const [workspaces, setWorkspaces] = useState<WorkspaceItem[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<number | null>(() => getStoredWorkspaceId());
  const [wsModalOpen, setWsModalOpen] = useState(false);
  const [newWsName, setNewWsName] = useState('');
  const [newWsNiche, setNewWsNiche] = useState('AI Automation & Tech');
  const [newWsHandle, setNewWsHandle] = useState('@MYBRAND');
  const [creatingWs, setCreatingWs] = useState(false);
  const [schedulerStatus, setSchedulerStatus] = useState<SchedulerStatus | null>(null);
  const [selectedReelId, setSelectedReelId] = useState<number | null>(null);
  const [prefillTopic, setPrefillTopic] = useState<string | undefined>(undefined);
  const [prefillHook, setPrefillHook] = useState<string | undefined>(undefined);
  const [prefillSchedule, setPrefillSchedule] = useState<(CalendarScheduleSelection & { nonce: number }) | null>(null);
  const [loading, setLoading] = useState(false);
  const [backendError, setBackendError] = useState<string | null>(null);

  const settingsMap = React.useMemo(() => {
    const m: Record<string, string> = {};
    settings.forEach((s) => {
      m[s.key] = s.value;
    });
    return m;
  }, [settings]);

  // Sync dark/light class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'light') {
      root.classList.remove('dark');
      root.classList.add('light');
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
    }
    localStorage.setItem('reelforge_theme', theme);
  }, [theme]);

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  const checkSession = useCallback(async () => {
    if (!getStoredToken()) {
      setUser(null);
      setAuthChecking(false);
      return;
    }
    try {
      const res = await api.me();
      setUser(res.user);
      setPendingUsersCount(res.pending_users || 0);
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setAuthChecking(false);
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const refreshAll = useCallback(async () => {
    if (!user || user.status !== 'approved') return;
    setLoading(true);
    try {
      const [wsRes, h, s, r, hk, tp, ls, rs, sched] = await Promise.all([
        api.getWorkspaces(),
        api.getHealth(),
        api.getSettings(),
        api.getReels(),
        api.getHooks(),
        api.getTopics(),
        api.getLessons(),
        api.getResearch(),
        api.getSchedulerStatus().catch(() => null),
      ]);
      setWorkspaces(wsRes.items);
      if (!getStoredWorkspaceId() && wsRes.items[0]) {
        setStoredWorkspaceId(wsRes.items[0].id);
        setActiveWorkspaceId(wsRes.items[0].id);
      }
      setHealth(h);
      setPendingUsersCount(h.stats.pending_users || 0);
      setSettings(s.items);
      setReels(r.items);
      setHooks(hk.items);
      setTopics(tp.items);
      setLessons(ls.items);
      setResearch(rs.items);
      setSchedulerStatus(sched);
      setBackendError(null);
    } catch (err) {
      setBackendError(err instanceof Error ? err.message : 'Backend connection failed');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user && user.status === 'approved') {
      refreshAll();
      // Handle Google YouTube OAuth callback return (?tab=settings&yt_oauth=ok|error)
      const params = new URLSearchParams(window.location.search);
      const ytStatus = params.get('yt_oauth');
      if (params.get('tab') === 'settings') {
        setActiveTab('settings');
      }
      if (ytStatus === 'ok') {
        const ch = params.get('channel') || 'YouTube Channel';
        swal.toast(`YouTube Channel "${ch}" connected for auto-uploads ✓`, 'success');
        window.history.replaceState({}, '', '/');
      } else if (ytStatus === 'error') {
        const msg = params.get('msg') || 'YouTube OAuth failed';
        swal.toast(`YouTube connect error: ${msg}`, 'danger');
        window.history.replaceState({}, '', '/');
      }
      const metaStatus = params.get('meta_oauth');
      if (metaStatus === 'ok') {
        const sum = params.get('summary') || 'Facebook & Instagram';
        swal.toast(`Connected (${sum}) ✓`, 'success');
        window.history.replaceState({}, '', '/');
      } else if (metaStatus === 'error') {
        const msg = params.get('msg') || 'Meta OAuth failed';
        swal.toast(`Meta connect error: ${msg}`, 'danger');
        window.history.replaceState({}, '', '/');
      }
      const igStatus = params.get('ig_oauth');
      if (igStatus === 'ok') {
        const uname = params.get('username') || 'Instagram';
        swal.toast(`Instagram @${uname} connected ✓`, 'success');
        window.history.replaceState({}, '', '/');
      } else if (igStatus === 'error') {
        const msg = params.get('msg') || 'Instagram OAuth failed';
        swal.toast(`Instagram connect error: ${msg}`, 'danger');
        window.history.replaceState({}, '', '/');
      }
      const ttStatus = params.get('tt_oauth');
      if (ttStatus === 'ok') {
        const name = params.get('name') || 'TikTok';
        swal.toast(`TikTok (${name}) connected ✓`, 'success');
        window.history.replaceState({}, '', '/');
      } else if (ttStatus === 'error') {
        const msg = params.get('msg') || 'TikTok OAuth failed';
        swal.toast(`TikTok connect error: ${msg}`, 'danger');
        window.history.replaceState({}, '', '/');
      }
      if (params.get('gdrive_connected') === '1') {
        const acc = params.get('account') || 'Google Drive';
        setActiveTab('admin');
        swal.toast(`Google Drive (${acc}) connected for automatic cloud backups`, 'success');
        window.history.replaceState({}, '', '/');
      }
      const oauthErr = params.get('oauth_error');
      if (oauthErr) {
        swal.toast(oauthErr, 'danger');
        window.history.replaceState({}, '', '/');
      }
      // Auto-launch Graphical Tech Tour on first visit
      if (!localStorage.getItem('reelforge_tour_seen')) {
        setTourOpen(true);
        localStorage.setItem('reelforge_tour_seen', '1');
      }
    }
  }, [user, refreshAll]);

  const handleLogout = async () => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'সাইন আউট করবেন?' : 'Sign Out?',
      text: langUI === 'bn' ? 'আপনার বর্তমান সেশন বন্ধ হয়ে লগইন পেজে ফিরে যাবে।' : 'Your current studio session will be closed.',
      variant: 'question',
      confirmText: langUI === 'bn' ? 'হ্যাঁ, সাইন আউট' : 'Sign Out',
      cancelText: langUI === 'bn' ? 'বাতিল' : 'Cancel',
    });
    if (!ok) return;
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setStoredToken(null);
    setUser(null);
    setHealth(null);
    setActiveTab('dashboard');
    swal.toast(langUI === 'bn' ? 'সফলভাবে লগআউট হয়েছে' : 'Signed out successfully', 'info');
  };

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080A0F]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-[#C8FF00]" />
          <span className="text-xs font-semibold text-slate-400">Opening your studio...</span>
        </div>
      </div>
    );
  }

  // Strictly gate access unless logged in AND admin-approved
  if (!user || user.status !== 'approved') {
    return (
      <AuthGate
        user={user}
        theme={theme}
        langUI={langUI}
        onToggleTheme={toggleTheme}
        onToggleLang={setLangUI}
        onAuthenticated={(u) => setUser(u)}
        onRefreshMe={checkSession}
        onLogout={handleLogout}
      />
    );
  }

  const activeWorkspaceObj =
    workspaces.find((w) => w.id === (activeWorkspaceId || workspaces[0]?.id)) || workspaces[0] || null;
  const isCurrentBrandActive = activeWorkspaceObj ? activeWorkspaceObj.is_active !== 0 : true;

  const handleToggleBrandActive = async () => {
    if (!activeWorkspaceObj) return;
    const nextState = !isCurrentBrandActive;
    const ok = await swal.confirm({
      title: nextState
        ? langUI === 'bn'
          ? `'${activeWorkspaceObj.name}' অটোমেশন চালু করবেন?`
          : `Activate '${activeWorkspaceObj.name}' 24/7 Engine?`
        : langUI === 'bn'
        ? `'${activeWorkspaceObj.name}' ব্র্যান্ডটি বিরতিতে রাখবেন?`
        : `Pause '${activeWorkspaceObj.name}' Automation?`,
      text: nextState
        ? langUI === 'bn'
          ? 'এই ব্র্যান্ডের দৈনিক অটো-ভিডিও, শিডিউল পোস্ট ও গ্রোথ অ্যানালাইসিস আবার শুরু হবে।'
          : 'Resumes daily Auto-Pilot videos, scheduled publishing & growth analysis for this brand.'
        : langUI === 'bn'
        ? 'শুধুমাত্র এই ব্র্যান্ডের অটো-ভিডিও, শিডিউল পোস্ট ও গ্রোথ অ্যানালাইসিস বন্ধ থাকবে (অন্য ব্র্যান্ড চালু থাকলে সেগুলো চলবে)।'
        : 'Pauses Auto-Pilot videos, scheduled publishing & growth analysis for this brand only. Other active brands keep running.',
      variant: nextState ? 'question' : 'warning',
      confirmText: nextState
        ? langUI === 'bn'
          ? 'হ্যাঁ, চালু করুন'
          : 'Activate Brand'
        : langUI === 'bn'
        ? 'হ্যাঁ, বিরতিতে রাখুন'
        : 'Pause Brand',
    });
    if (!ok) return;
    try {
      const res = await api.toggleWorkspaceActive(activeWorkspaceObj.id, nextState);
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === activeWorkspaceObj.id ? { ...w, is_active: res.is_active ? 1 : 0 } : w))
      );
      swal.toast(res.message, res.is_active ? 'success' : 'warning');
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Failed to update brand status', 'danger');
    }
  };

  const navItems: Array<{
    key: TabKey;
    label: string;
    bnLabel: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }> = [
    { key: 'dashboard', label: 'Home', bnLabel: 'হোম', icon: LayoutDashboard },
    { key: 'studio', label: 'Create Video', bnLabel: 'ভিডিও বানান', icon: Clapperboard, badge: reels.length || undefined },
    { key: 'calendar', label: 'Calendar', bnLabel: 'কনটেন্ট ক্যালেন্ডার', icon: CalendarDays },
    {
      key: 'executions',
      label: 'Runs & Logs',
      bnLabel: 'রান ও এরর লগস',
      icon: Workflow,
      badge: reels.filter((r) => r.status === 'failed').length || undefined,
    },
    { key: 'strategy', label: 'Trending Ideas', bnLabel: 'ট্রেন্ডিং আইডিয়া', icon: Flame },
    {
      key: 'approvals',
      label: 'Ready to Post',
      bnLabel: 'পোস্টের জন্য প্রস্তুত',
      icon: CheckCircle2,
      badge: health?.stats.ready_approval || undefined,
    },
    { key: 'analytics', label: 'Growth & Insights', bnLabel: 'গ্রোথ ও ফলাফল', icon: TrendingUp },
    {
      key: 'settings',
      label: 'Settings & Apps',
      bnLabel: 'সেটিংস ও অ্যাপস',
      icon: Sliders,
      badge: health ? health.configured_api_count : undefined,
    },
    ...(user.role === 'admin'
      ? [
          {
            key: 'admin' as TabKey,
            label: 'Team & Access',
            bnLabel: 'টিম ও অনুমোদন',
            icon: ShieldCheck,
            badge: pendingUsersCount || undefined,
          },
        ]
      : []),
  ];

  const openReelInStudio = (id: number) => {
    setSelectedReelId(id);
    setActiveTab('studio');
  };

  const generateFromTopic = (topicText: string, hookText?: string) => {
    setPrefillTopic(topicText);
    setPrefillHook(hookText || '');
    setActiveTab('studio');
  };

  return (
    <div className="flex min-h-screen bg-[#080A0F] text-slate-100">
      {/* Sidebar — sticky full viewport height so top nav & bottom status/user stay pinned */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-screen w-64 shrink-0 flex-col border-r border-slate-800/80 bg-[#0B0E16] transition-transform lg:sticky lg:top-0 lg:translate-x-0 ${
          mobileMenu ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
          <button
            type="button"
            onClick={() => {
              setActiveTab('dashboard');
              setMobileMenu(false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 text-left transition hover:opacity-85 cursor-pointer"
            title={langUI === 'bn' ? 'হোম ড্যাশবোর্ডে যান' : 'Go to Home Dashboard'}
          >
            <BrandLogo size="md" />
            <div>
              <div className="text-sm font-extrabold tracking-tight text-white">ReelForge</div>
              <div className="text-[10px] font-semibold uppercase tracking-widest text-[#C8FF00]">
                Creator Studio
              </div>
            </div>
          </button>
          <button onClick={() => setMobileMenu(false)} className="lg:hidden text-slate-400">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Brand Workspace Switcher */}
        <div className="border-b border-slate-800/70 px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Briefcase className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#C8FF00]" />
              <select
                value={activeWorkspaceId || workspaces[0]?.id || ''}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  setStoredWorkspaceId(id);
                  setActiveWorkspaceId(id);
                  setSelectedReelId(null);
                  setTimeout(() => refreshAll(), 30);
                }}
                className="w-full truncate rounded-xl border border-slate-800 bg-[#0A0D14] py-1.5 pl-8 pr-2 text-xs font-bold text-white focus:border-[#C8FF00] focus:outline-none cursor-pointer"
                title={langUI === 'bn' ? 'ব্র্যান্ড ওয়ার্কস্পেস পরিবর্তন করুন' : 'Switch Brand Workspace'}
              >
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.is_active === 0 ? `${ws.name} (Paused)` : ws.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => setWsModalOpen(true)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-[#0A0D14] text-[#C8FF00] hover:border-[#C8FF00]/60 cursor-pointer"
              title={langUI === 'bn' ? 'নতুন ব্র্যান্ড ওয়ার্কস্পেস তৈরি করুন' : 'Create Brand Workspace'}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          {schedulerStatus?.running && (
            <div className="mt-2 flex items-center justify-between gap-1 px-1 text-[10px] font-semibold">
              <InfoTip
                side="right"
                title={
                  isCurrentBrandActive
                    ? langUI === 'bn'
                      ? 'এই ব্র্যান্ডের ২৪/৭ ইঞ্জিন চালু আছে'
                      : '24/7 Brand Automation Active'
                    : langUI === 'bn'
                    ? 'এই ব্র্যান্ডটি বিরতিতে (Paused) আছে'
                    : 'This Brand Is Paused (Deactivated)'
                }
                text={
                  isCurrentBrandActive
                    ? langUI === 'bn'
                      ? `'${activeWorkspaceObj?.name || 'Brand'}'-এর অটো ভিডিও, শিডিউল পোস্ট ও গ্রোথ অ্যানালাইসিস চালু আছে। শুধু এই ব্র্যান্ডটি ডিঅ্যাক্টিভ/পজ করতে ক্লিক করুন।`
                      : `Auto-Pilot videos, scheduled publishing & growth checks are active for '${activeWorkspaceObj?.name || 'this brand'}'. Click to pause/deactivate this brand.`
                    : langUI === 'bn'
                    ? `'${activeWorkspaceObj?.name || 'Brand'}'-এর সব অটোমেশন সাময়িকভাবে বন্ধ আছে। আবার চালু করতে ক্লিক করুন।`
                    : `All background automation is paused for '${activeWorkspaceObj?.name || 'this brand'}'. Click to re-activate anytime.`
                }
              >
                <button
                  type="button"
                  onClick={handleToggleBrandActive}
                  className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 transition cursor-pointer ${
                    isCurrentBrandActive
                      ? 'text-emerald-400 hover:bg-emerald-500/15'
                      : 'bg-amber-500/15 text-amber-400 hover:bg-amber-500/25'
                  }`}
                >
                  {isCurrentBrandActive ? (
                    <Activity className="h-3 w-3 animate-pulse" />
                  ) : (
                    <PauseCircle className="h-3 w-3" />
                  )}
                  <span>
                    {isCurrentBrandActive
                      ? langUI === 'bn'
                        ? '২৪/৭ চালু'
                        : '24/7 Active'
                      : langUI === 'bn'
                      ? 'ব্র্যান্ড পজড'
                      : 'Brand Paused'}
                  </span>
                  <Power className="h-2.5 w-2.5 opacity-70" />
                </button>
              </InfoTip>

              {(() => {
                const tgConn = !!schedulerStatus.telegram_connected;
                const tgErr = (schedulerStatus.telegram_last_error || '').trim();
                const tgSynced = Number(schedulerStatus.telegram_synced_events || 0);
                const label = !tgConn
                  ? 'TG: Off'
                  : tgErr
                  ? 'TG: Alert'
                  : tgSynced > 0
                  ? `TG: Live (${tgSynced})`
                  : 'TG: Live';
                const tipTitle = !tgConn
                  ? langUI === 'bn'
                    ? 'টেলিগ্রাম বট কানেক্ট করা নেই'
                    : 'Telegram Remote Not Connected'
                  : tgErr
                  ? langUI === 'bn'
                    ? 'টেলিগ্রাম সিঙ্কে সমস্যা হয়েছে'
                    : 'Telegram Listener Alert'
                  : langUI === 'bn'
                  ? 'টেলিগ্রাম রিমোট লাইভ চলছে'
                  : 'Telegram Remote Listening Live';
                const tipText = !tgConn
                  ? langUI === 'bn'
                    ? 'ফোন থেকে ১-ট্যাপ অ্যাপ্রুভাল ও ভিডিও পাঠাতে ক্লিক করে Settings → Telegram Remote কানেক্ট করুন।'
                    : 'Click to connect your Telegram Bot in Settings for 1-tap phone approvals & uploads.'
                  : tgErr
                  ? `${tgErr}`
                  : langUI === 'bn'
                  ? `আপনার টেলিগ্রাম বট রিয়েল-টাইমে যুক্ত আছে (সার্ভার চালুর পর থেকে ${tgSynced}টি অ্যাপ্রুভাল/ভিডিও সিঙ্ক হয়েছে)। সেটিংস খুলতে ক্লিক করুন।`
                  : `Your Telegram bot is connected & listening in real time (${tgSynced} real approval/upload action${tgSynced === 1 ? '' : 's'} synced since restart). Click to manage.`;
                return (
                  <InfoTip side="right" title={tipTitle} text={tipText}>
                    <button
                      type="button"
                      onClick={() => setActiveTab('settings')}
                      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold transition cursor-pointer ${
                        !tgConn
                          ? 'text-slate-500 hover:text-slate-300'
                          : tgErr
                          ? 'text-rose-400 hover:bg-rose-500/15'
                          : 'text-sky-400 hover:bg-sky-500/15'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          !tgConn ? 'bg-slate-500' : tgErr ? 'bg-rose-400' : 'bg-emerald-400 animate-pulse'
                        }`}
                      />
                      <span>{label}</span>
                    </button>
                  </InfoTip>
                );
              })()}
            </div>
          )}
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                data-tour={`nav-${item.key}`}
                onClick={() => {
                  setActiveTab(item.key);
                  setMobileMenu(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[#C8FF00] text-slate-950 shadow-lg'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {langUI === 'bn' ? item.bnLabel : item.label}
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                      active
                        ? 'bg-slate-950 text-[#C8FF00]'
                        : item.key === 'admin'
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* System Status + User Profile Footer */}
        <div className="border-t border-slate-800/80 p-3.5 space-y-2.5">
          <div className="rounded-xl border border-slate-800 bg-[#0E1320] p-3 text-[11px] space-y-1.5">
            <InfoTip
              side="right"
              block
              title={langUI === 'bn' ? 'স্টুডিও ইঞ্জিন স্ট্যাটাস' : 'Studio Engine Status'}
              text={
                backendError
                  ? langUI === 'bn'
                    ? 'সার্ভারের সাথে সংযোগ বিচ্ছিন্ন রয়েছে। পেজ রিফ্রেশ করুন অথবা সার্ভার চেক করুন।'
                    : 'Backend API connection is offline. Refresh the page or check the server.'
                  : langUI === 'bn'
                  ? 'সার্ভার, ডাটাবেস ও FFmpeg ভিডিও রেন্ডারার পুরোপুরি সচল এবং নতুন ভিডিও বানানোর জন্য প্রস্তুত।'
                  : 'Backend server, database, and FFmpeg video renderer are online and ready to render videos.'
              }
            >
              <div className="flex w-full items-center justify-between cursor-help">
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <span>{langUI === 'bn' ? 'স্টুডিও ইঞ্জিন' : 'Studio'}</span>
                  <HelpCircle className="h-3 w-3 opacity-60" />
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 font-semibold ${
                    backendError ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      backendError ? 'bg-rose-400' : 'bg-emerald-400 animate-pulse'
                    }`}
                  />
                  {backendError ? 'Offline' : 'Ready'}
                </span>
              </div>
            </InfoTip>

            <InfoTip
              side="right"
              block
              title={langUI === 'bn' ? 'অ্যাক্টিভ প্রাইমারি AI ব্রেইন' : 'Active Primary AI Brain'}
              text={
                health?.active_llm.provider === 'local_smart_demo'
                  ? langUI === 'bn'
                    ? 'এখন বিল্ট-ইন ফ্রি লোকাল ইঞ্জিন চলছে। ক্লাউড AI (Gemini/OpenRouter) যুক্ত করতে ক্লিক করুন।'
                    : 'Running on the built-in local fallback engine. Click to connect Gemini, OpenRouter, or Claude.'
                  : langUI === 'bn'
                  ? `স্ক্রিপ্ট, হুক ও বিশ্লেষণের জন্য এখন ${health?.active_llm.provider?.toUpperCase() || 'AI'} প্রাইমারি মডেল হিসেবে কাজ করছে। পরিবর্তন করতে ক্লিক করুন।`
                  : `${health?.active_llm.provider?.toUpperCase() || 'AI'} is currently active as your #1 AI engine for scripts & insights. Click to manage AI models.`
              }
            >
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="flex w-full items-center justify-between text-slate-400 hover:text-white transition cursor-pointer"
              >
                <span className="inline-flex items-center gap-1">
                  <span>{langUI === 'bn' ? 'AI মোড' : 'Mode'}</span>
                  <HelpCircle className="h-3 w-3 opacity-60" />
                </span>
                <span className="font-mono text-[10px] font-bold text-[#C8FF00]">
                  {health?.active_llm.provider === 'local_smart_demo'
                    ? 'Built-in Smart'
                    : health?.active_llm.provider.toUpperCase() || '...'}
                </span>
              </button>
            </InfoTip>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0E1320] px-3 py-2.5">
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-white">{user.full_name}</div>
              <div className="truncate font-mono text-[10px] text-slate-400">
                {user.role.toUpperCase()} · {user.email}
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-800/80 bg-[#080A0F]/90 px-4 py-3 backdrop-blur-md lg:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenu(true)}
              className="rounded-lg border border-slate-800 p-2 text-slate-300 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h2 className="text-sm font-bold text-white">
                {langUI === 'bn'
                  ? navItems.find((n) => n.key === activeTab)?.bnLabel
                  : navItems.find((n) => n.key === activeTab)?.label}
              </h2>
              <p className="hidden text-[11px] text-slate-500 sm:block">
                {langUI === 'bn'
                  ? 'স্মার্ট ভিডিও ক্রিয়েটর ও অটো-পাবলিশার'
                  : 'Smart Video Creator & Auto-Publisher'}
              </p>
            </div>
          </div>

          <div data-tour="topbar-controls" className="flex items-center gap-2">
            {/* Global Ctrl+K Command Palette Trigger */}
            <InfoTip
              side="bottom"
              title={langUI === 'bn' ? 'কুইক সার্চ (Ctrl+K)' : 'Quick Command Search (Ctrl+K)'}
              text={
                langUI === 'bn'
                  ? 'যেকোনো পেজ, ভিডিও বা অ্যাকশনে মুহূর্তেই যেতে ক্লিক করুন বা Ctrl+K চাপুন।'
                  : 'Press Ctrl+K or click to jump instantly to any page, video, or action.'
              }
            >
              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                className="hidden items-center gap-2 rounded-xl border border-slate-800 bg-[#10141F] px-3 py-1.5 text-xs font-semibold text-slate-400 transition hover:border-[#C8FF00]/50 hover:text-white md:inline-flex cursor-pointer"
              >
                <Search className="h-3.5 w-3.5 text-[#C8FF00]" />
                <span>{langUI === 'bn' ? 'কুইক সার্চ...' : 'Quick Jump...'}</span>
                <kbd className="rounded bg-[#0A0D14] px-1.5 py-0.5 font-mono text-[9px] text-slate-400">Ctrl K</kbd>
              </button>
            </InfoTip>

            {/* Quick Guide Tour Button */}
            <InfoTip
              side="bottom"
              title={langUI === 'bn' ? 'স্টেপ-বাই-স্টেপ গাইড' : 'Interactive Quick Guide'}
              text={
                langUI === 'bn'
                  ? 'নতুন ইউজারদের জন্য পুরো অ্যাপের সহজ ট্যুর ও কাজের ধাপ দেখুন।'
                  : 'Open a step-by-step walkthrough explaining how the studio works.'
              }
            >
              <button
                onClick={() => setTourOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#C8FF00]/40 bg-[#C8FF00]/10 px-3 py-1.5 text-xs font-bold text-[#C8FF00] hover:bg-[#C8FF00]/20 cursor-pointer"
              >
                <Compass className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{langUI === 'bn' ? 'সহজ গাইড' : 'Quick Guide'}</span>
              </button>
            </InfoTip>

            {/* Quick Settings shortcut */}
            <InfoTip
              side="bottom"
              title={langUI === 'bn' ? 'কানেক্টেড অ্যাপস ও API' : 'Connected Apps & APIs'}
              text={
                langUI === 'bn'
                  ? `বর্তমানে ${health?.configured_api_count ?? 0}টি সার্ভিস (AI মডেল, ভয়েস, টেলিগ্রাম ও সোশ্যাল চ্যানেল) কানেক্ট করা আছে। ম্যানেজ করতে ক্লিক করুন।`
                  : `${health?.configured_api_count ?? 0} services (AI models, Voice, Telegram & Social channels) are currently connected. Click to manage.`
              }
            >
              <button
                onClick={() => setActiveTab('settings')}
                className="hidden items-center gap-1.5 rounded-xl border border-slate-800 bg-[#10141F] px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-[#C8FF00]/50 hover:text-[#C8FF00] md:inline-flex cursor-pointer"
              >
                <Sliders className="h-3.5 w-3.5 text-[#C8FF00]" />
                {langUI === 'bn' ? 'অ্যাপস' : 'Apps'} ({health?.configured_api_count ?? 0})
              </button>
            </InfoTip>

            {/* Dark / Light Theme Toggle */}
            <button
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#10141F] px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:border-[#C8FF00]/50 cursor-pointer"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-[#C8FF00]" />
                  <span className="hidden lg:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-slate-700" />
                  <span className="hidden lg:inline">Dark</span>
                </>
              )}
            </button>

            {/* UI Language Toggle */}
            <div className="flex rounded-xl border border-slate-800 bg-[#10141F] p-0.5 text-[11px]">
              <button
                onClick={() => setLangUI('en')}
                className={`rounded-lg px-2 py-1 font-semibold transition cursor-pointer ${
                  langUI === 'en' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                EN
              </button>
              <button
                onClick={() => setLangUI('bn')}
                className={`rounded-lg px-2 py-1 font-semibold transition cursor-pointer ${
                  langUI === 'bn' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                বাংলা
              </button>
            </div>

            <button
              onClick={refreshAll}
              className="rounded-xl border border-slate-800 bg-[#10141F] p-2 text-slate-400 hover:text-white cursor-pointer"
              title="Refresh data"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-[#C8FF00]' : ''}`} />
            </button>
          </div>
        </header>

        {/* Page Workspace */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 lg:p-8">
          {backendError && (
            <div className="mb-5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-300">
              Unable to reach backend API ({backendError}).
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              health={health}
              reels={reels}
              lessons={lessons}
              schedulerStatus={schedulerStatus}
              brandActive={isCurrentBrandActive}
              onToggleBrandActive={handleToggleBrandActive}
              settingsMap={settingsMap}
              theme={theme}
              langUI={langUI}
              onNavigate={setActiveTab}
              onOpenReel={openReelInStudio}
              onRefreshAll={refreshAll}
            />
          )}

          {activeTab === 'calendar' && (
            <CalendarView
              reels={reels}
              defaultPublishTime={settingsMap.daily_publish_time || '19:00'}
              langUI={langUI}
              onNavigate={setActiveTab}
              onScheduleCreate={(sel) => {
                setPrefillSchedule({ ...sel, nonce: Date.now() });
                setActiveTab('studio');
                swal.toast(
                  langUI === 'bn'
                    ? `তারিখ ও সময় সেট হয়েছে: ${sel.date} · ${sel.time} ✓`
                    : `Schedule pre-filled: ${sel.date} at ${sel.time} ✓`,
                  'success'
                );
              }}
              onRefreshAll={refreshAll}
            />
          )}

          {activeTab === 'executions' && (
            <ExecutionsView
              theme={theme}
              langUI={langUI}
              onOpenReel={openReelInStudio}
              onNavigate={setActiveTab}
              onRefreshAll={refreshAll}
            />
          )}

          {activeTab === 'studio' && (
            <ReelStudioView
              health={health}
              reels={reels}
              hooks={hooks}
              topics={topics}
              settingsMap={settingsMap}
              theme={theme}
              selectedReelId={selectedReelId}
              prefillTopic={prefillTopic}
              prefillHook={prefillHook}
              prefillSchedule={prefillSchedule}
              langUI={langUI}
              onSelectReel={setSelectedReelId}
              onNavigate={setActiveTab}
              onRefreshAll={refreshAll}
            />
          )}

          {activeTab === 'strategy' && (
            <StrategyView
              research={research}
              hooks={hooks}
              topics={topics}
              settingsMap={settingsMap}
              theme={theme}
              langUI={langUI}
              onRefreshAll={refreshAll}
              onGenerateFromTopic={generateFromTopic}
            />
          )}

          {activeTab === 'approvals' && (
            <ApprovalsView reels={reels} settingsMap={settingsMap} theme={theme} langUI={langUI} onRefreshAll={refreshAll} />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView
              reels={reels}
              lessons={lessons}
              settingsMap={settingsMap}
              theme={theme}
              langUI={langUI}
              onRefreshAll={refreshAll}
              onGenerateFromTopic={generateFromTopic}
              onOpenReel={openReelInStudio}
            />
          )}

          {activeTab === 'settings' && (
            <ApiVaultView settings={settings} langUI={langUI} onSaved={refreshAll} />
          )}

          {activeTab === 'admin' && user.role === 'admin' && (
            <AdminUsersView currentUser={user} langUI={langUI} onRefreshAll={refreshAll} />
          )}
        </main>
      </div>

      {/* Interactive Spotlight Graphical Tech Tour */}
      <TechTourModal
        open={tourOpen}
        theme={theme}
        langUI={langUI}
        isAdmin={user.role === 'admin'}
        onClose={() => setTourOpen(false)}
        onSwitchTab={setActiveTab}
        onOpenMobileMenu={setMobileMenu}
      />

      {/* Global Ctrl+K Command Palette */}
      <CommandPalette
        open={cmdOpen}
        theme={theme}
        langUI={langUI}
        reels={reels}
        onClose={() => setCmdOpen(false)}
        onNavigate={setActiveTab}
        onOpenReel={openReelInStudio}
        onToggleTheme={toggleTheme}
        onOpenTour={() => setTourOpen(true)}
        onSyncTelegram={async () => {
          const res = await api.syncTelegram();
          swal.toast(res.message, res.ok ? 'success' : 'warning');
          if (res.imported_videos > 0 || res.approvals_processed > 0) refreshAll();
        }}
      />

      {/* Create Brand Workspace Modal */}
      <DetailModal
        open={wsModalOpen}
        onClose={() => setWsModalOpen(false)}
        maxWidthClass="max-w-md"
        badge="MULTI-BRAND WORKSPACE"
        title={langUI === 'bn' ? 'নতুন ব্র্যান্ড ওয়ার্কস্পেস তৈরি করুন' : 'Create Brand Workspace'}
        subtitle={
          langUI === 'bn'
            ? 'প্রতিটি ব্র্যান্ড বা ক্লায়েন্ট পেজের ভিডিও, হুক ও অ্যানালিটিক্স সম্পূর্ণ আলাদা থাকবে।'
            : 'Keep videos, hooks, topics & lessons cleanly isolated per brand or client.'
        }
        footer={
          <>
            <button
              type="button"
              onClick={() => setWsModalOpen(false)}
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-bold text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={creatingWs || !newWsName.trim()}
              onClick={async () => {
                setCreatingWs(true);
                try {
                  const created = await api.createWorkspace({
                    name: newWsName.trim(),
                    niche: newWsNiche.trim() || 'Creator Brand',
                    brand_handle: newWsHandle.trim() || '@BRAND',
                    accent_color: '#C8FF00',
                  });
                  setStoredWorkspaceId(created.id);
                  setActiveWorkspaceId(created.id);
                  setNewWsName('');
                  setWsModalOpen(false);
                  swal.toast(`Workspace "${created.name}" created ✓`, 'success');
                  setTimeout(() => refreshAll(), 40);
                } catch (err) {
                  swal.toast(err instanceof Error ? err.message : 'Failed to create workspace', 'danger');
                } finally {
                  setCreatingWs(false);
                }
              }}
              className="glow-lime rounded-xl bg-[#C8FF00] px-5 py-2 text-xs font-extrabold text-slate-950 disabled:opacity-50 cursor-pointer"
            >
              {creatingWs ? 'Creating...' : langUI === 'bn' ? 'তৈরি করুন' : 'Create Workspace'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              {langUI === 'bn' ? 'ব্র্যান্ডের নাম' : 'Brand / Workspace Name'}
            </label>
            <input
              value={newWsName}
              onChange={(e) => setNewWsName(e.target.value)}
              placeholder="e.g. Bangla Tech Page / Client Fitness"
              className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              {langUI === 'bn' ? 'মূল বিষয় (Niche)' : 'Main Niche'}
            </label>
            <input
              value={newWsNiche}
              onChange={(e) => setNewWsNiche(e.target.value)}
              className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              {langUI === 'bn' ? 'ব্র্যান্ড হ্যান্ডেল' : 'Brand Handle'}
            </label>
            <input
              value={newWsHandle}
              onChange={(e) => setNewWsHandle(e.target.value)}
              className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2 font-mono text-xs text-[#C8FF00] focus:border-[#C8FF00] focus:outline-none"
            />
          </div>
        </div>
      </DetailModal>
    </div>
  );
}

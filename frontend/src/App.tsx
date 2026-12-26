import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clapperboard,
  Compass,
  Flame,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sun,
  TrendingUp,
  X,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken } from './api';
import { AdminUsersView } from './components/AdminUsersView';
import { AnalyticsView } from './components/AnalyticsView';
import { ApiVaultView } from './components/ApiVaultView';
import { ApprovalsView } from './components/ApprovalsView';
import { AuthGate } from './components/AuthGate';
import { DashboardView } from './components/DashboardView';
import { ReelStudioView } from './components/ReelStudioView';
import { StrategyView } from './components/StrategyView';
import { TechTourModal } from './components/TechTourModal';
import { BrandLogo } from './components/ui/BrandLogo';
import { useSwal } from './components/ui/SweetAlert';
import type {
  HealthData,
  HookItem,
  LessonItem,
  ReelItem,
  ResearchOutlier,
  SettingItem,
  TabKey,
  TopicItem,
  UserProfile,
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

  // Tech Tour state
  const [tourOpen, setTourOpen] = useState(false);

  // Studio data
  const [health, setHealth] = useState<HealthData | null>(null);
  const [settings, setSettings] = useState<SettingItem[]>([]);
  const [reels, setReels] = useState<ReelItem[]>([]);
  const [hooks, setHooks] = useState<HookItem[]>([]);
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [research, setResearch] = useState<ResearchOutlier[]>([]);
  const [selectedReelId, setSelectedReelId] = useState<number | null>(null);
  const [prefillTopic, setPrefillTopic] = useState<string | undefined>(undefined);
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
      const [h, s, r, hk, tp, ls, rs] = await Promise.all([
        api.getHealth(),
        api.getSettings(),
        api.getReels(),
        api.getHooks(),
        api.getTopics(),
        api.getLessons(),
        api.getResearch(),
      ]);
      setHealth(h);
      setPendingUsersCount(h.stats.pending_users || 0);
      setSettings(s.items);
      setReels(r.items);
      setHooks(hk.items);
      setTopics(tp.items);
      setLessons(ls.items);
      setResearch(rs.items);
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

  const navItems: Array<{
    key: TabKey;
    label: string;
    bnLabel: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }> = [
    { key: 'dashboard', label: 'Home', bnLabel: 'হোম', icon: LayoutDashboard },
    { key: 'studio', label: 'Create Video', bnLabel: 'ভিডিও বানান', icon: Clapperboard, badge: reels.length || undefined },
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

  const generateFromTopic = (topicText: string) => {
    setPrefillTopic(topicText);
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
                    : 'text-slate-400 hover:bg-slate-900 hover:text-white'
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
          <div className="rounded-xl border border-slate-800 bg-[#0E1320] p-3 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Studio</span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                {backendError ? 'Offline' : 'Ready'}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-slate-400">
              <span>Mode</span>
              <span className="font-mono text-[10px] text-[#C8FF00]">
                {health?.active_llm.provider === 'local_smart_demo'
                  ? 'Built-in Smart'
                  : health?.active_llm.provider.toUpperCase() || '...'}
              </span>
            </div>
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
            {/* Quick Guide Tour Button */}
            <button
              onClick={() => setTourOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C8FF00]/40 bg-[#C8FF00]/10 px-3 py-1.5 text-xs font-bold text-[#C8FF00] hover:bg-[#C8FF00]/20 cursor-pointer"
            >
              <Compass className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{langUI === 'bn' ? 'সহজ গাইড' : 'Quick Guide'}</span>
            </button>

            {/* Quick Settings shortcut */}
            <button
              onClick={() => setActiveTab('settings')}
              className="hidden items-center gap-1.5 rounded-xl border border-slate-800 bg-[#10141F] px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-[#C8FF00]/50 hover:text-[#C8FF00] md:inline-flex cursor-pointer"
            >
              <Sliders className="h-3.5 w-3.5 text-[#C8FF00]" />
              {langUI === 'bn' ? 'অ্যাপস' : 'Apps'} ({health?.configured_api_count ?? 0})
            </button>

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
              settingsMap={settingsMap}
              theme={theme}
              langUI={langUI}
              onNavigate={setActiveTab}
              onOpenReel={openReelInStudio}
              onRefreshAll={refreshAll}
            />
          )}

          {activeTab === 'studio' && (
            <ReelStudioView
              reels={reels}
              hooks={hooks}
              topics={topics}
              settingsMap={settingsMap}
              theme={theme}
              selectedReelId={selectedReelId}
              prefillTopic={prefillTopic}
              langUI={langUI}
              onSelectReel={setSelectedReelId}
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
            <AnalyticsView reels={reels} lessons={lessons} settingsMap={settingsMap} theme={theme} langUI={langUI} onRefreshAll={refreshAll} />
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
    </div>
  );
}

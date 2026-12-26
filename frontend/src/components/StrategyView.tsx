import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Eye,
  Flame,
  Layers,
  Loader2,
  Plus,
  Radar,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api';
import type { HookItem, ResearchOutlier, TopicItem } from '../types';
import { ChartTooltip } from './ui/ChartTooltip';
import { DetailModal } from './ui/DetailModal';
import { PaginationBar } from './ui/PaginationBar';
import { Select2 } from './ui/Select2';
import { useSwal } from './ui/SweetAlert';

interface Props {
  research: ResearchOutlier[];
  hooks: HookItem[];
  topics: TopicItem[];
  settingsMap: Record<string, string>;
  theme: 'dark' | 'light';
  langUI: 'en' | 'bn';
  onRefreshAll: () => void;
  onGenerateFromTopic: (topic: string) => void;
}

export const StrategyView: React.FC<Props> = ({
  research,
  hooks,
  topics,
  settingsMap,
  theme,
  langUI,
  onRefreshAll,
  onGenerateFromTopic,
}) => {
  const swal = useSwal();
  const isLight = theme === 'light';
  const outlierThreshold = parseFloat(settingsMap.outlier_multiplier_threshold || '10') || 10;
  const defaultNiche = settingsMap.default_niche || 'AI Automation & Tech';
  const defaultLang = settingsMap.default_language === 'bn' ? 'bn' : 'en';

  const [subTab, setSubTab] = useState<'outliers' | 'hooks' | 'topics'>('outliers');
  const [ytQuery, setYtQuery] = useState(defaultNiche);
  const [scanning, setScanning] = useState(false);

  // Search, Select2 Filter & Pagination per sub-tab
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [platformFilter, setPlatformFilter] = useState('');
  const [langFilter, setLangFilter] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const activeFilterCount =
    (search.trim() ? 1 : 0) +
    (subTab === 'outliers' ? (platformFilter ? 1 : 0) : 0) +
    (subTab !== 'outliers' ? (langFilter ? 1 : 0) : 0) +
    (subTab === 'hooks' ? (catFilter ? 1 : 0) : 0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);

  const [pagedOutliers, setPagedOutliers] = useState<ResearchOutlier[]>(research);
  const [totalOutliers, setTotalOutliers] = useState(research.length);

  const [pagedHooks, setPagedHooks] = useState<HookItem[]>(hooks);
  const [totalHooks, setTotalHooks] = useState(hooks.length);

  const [pagedTopics, setPagedTopics] = useState<TopicItem[]>(topics);
  const [totalTopics, setTotalTopics] = useState(topics.length);

  // Detail Modal for Outlier
  const [detailOutlier, setDetailOutlier] = useState<ResearchOutlier | null>(null);

  // Add forms
  const [newHook, setNewHook] = useState('');
  const [hookCat, setHookCat] = useState('Question Hook');
  const [hookLang, setHookLang] = useState<string>(defaultLang);
  const [hookMult, setHookMult] = useState(String(outlierThreshold));

  const [newTopic, setNewTopic] = useState('');
  const [topicNiche, setTopicNiche] = useState(defaultNiche);
  const [topicLang, setTopicLang] = useState<string>(defaultLang);

  // Reset pagination when switching tab
  useEffect(() => {
    setPage(1);
    setSearch('');
  }, [subTab]);

  // Server-side paginated fetch for active sub-tab
  useEffect(() => {
    let active = true;
    const fetchTab = async () => {
      try {
        if (subTab === 'outliers') {
          const r = await api.getResearch({ page, page_size: pageSize, search, platform: platformFilter });
          if (active) {
            setPagedOutliers(r.items);
            setTotalOutliers(r.total);
          }
        } else if (subTab === 'hooks') {
          const r = await api.getHooks({ page, page_size: pageSize, search, language: langFilter, category: catFilter });
          if (active) {
            setPagedHooks(r.items);
            setTotalHooks(r.total);
          }
        } else {
          const r = await api.getTopics({ page, page_size: pageSize, search, language: langFilter });
          if (active) {
            setPagedTopics(r.items);
            setTotalTopics(r.total);
          }
        }
      } catch {
        // fallback handled by props
      }
    };
    fetchTab();
    return () => {
      active = false;
    };
  }, [subTab, page, pageSize, search, platformFilter, langFilter, catFilter, research, hooks, topics]);

  const handleScanYouTube = async (e: React.FormEvent) => {
    e.preventDefault();
    setScanning(true);
    try {
      const res = await api.scanYouTube(ytQuery, 6);
      swal.toast(
        res.ok ? `Found ${res.items.length} live outliers ✓` : res.message || 'Add YouTube API key in Settings.',
        res.ok ? 'success' : 'warning'
      );
      if (res.ok) onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Scan failed', 'danger');
    } finally {
      setScanning(false);
    }
  };

  const handlePromote = async (item: ResearchOutlier) => {
    await api.promoteOutlier(item.id);
    swal.toast('Promoted to Hook Bank & Content Map ✓', 'success');
    setDetailOutlier(null);
    onRefreshAll();
  };

  const handleDeleteHook = async (h: HookItem) => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'হুকটি ডিলিট করবেন?' : 'Delete This Hook?',
      text: `“${h.hook_text}”`,
      variant: 'danger',
      confirmText: 'Delete',
    });
    if (!ok) return;
    await api.deleteHook(h.id);
    swal.toast('Hook deleted', 'info');
    onRefreshAll();
  };

  const handleAddHook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHook.trim()) return;
    await api.createHook({
      hook_text: newHook,
      category: hookCat,
      language: hookLang,
      outlier_multiplier: parseFloat(hookMult) || 10,
      is_winner: true,
    });
    setNewHook('');
    swal.toast('Hook saved to Hook Bank ✓', 'success');
    onRefreshAll();
  };

  const handleAddTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopic.trim()) return;
    await api.createTopic({
      topic: newTopic,
      niche: topicNiche,
      language: topicLang,
      outlier_score: outlierThreshold,
      notes: '',
    });
    setNewTopic('');
    swal.toast('Topic added to Content Map ✓', 'success');
    onRefreshAll();
  };

  const chartData = research.slice(0, 10).map((r) => ({
    name: r.account_handle.slice(0, 12),
    multiplier: r.multiplier,
  }));

  const pendingTopics = pagedTopics.filter((t) => t.status === 'not_yet');
  const doneTopics = pagedTopics.filter((t) => t.status !== 'not_yet');

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Compact 3-Pill Bar + Scanner */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-xl border border-slate-800 bg-[#0E121C] p-1">
          {[
            { id: 'outliers', label: langUI === 'bn' ? `রাডার (${research.length})` : `Radar (${research.length})`, icon: Radar },
            { id: 'hooks', label: langUI === 'bn' ? `হুক (${hooks.length})` : `Hooks (${hooks.length})`, icon: Flame },
            { id: 'topics', label: langUI === 'bn' ? `ম্যাপ (${topics.length})` : `Map (${topics.length})`, icon: Layers },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id as typeof subTab)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
                  subTab === t.id ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFiltersOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
              filtersOpen || activeFilterCount > 0
                ? 'border-[#C8FF00] bg-[#C8FF00]/15 text-[#C8FF00]'
                : 'border-slate-800 bg-[#10141F] text-slate-300 hover:border-slate-700'
            }`}
            title="Toggle Search & Filters"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{langUI === 'bn' ? 'ফিল্টার' : 'Filter'}</span>
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-[#C8FF00] px-1.5 py-0.5 font-mono text-[10px] font-black text-slate-950">
                {activeFilterCount}
              </span>
            )}
          </button>

          {subTab === 'outliers' && (
            <form onSubmit={handleScanYouTube} className="flex items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  value={ytQuery}
                  onChange={(e) => setYtQuery(e.target.value)}
                  placeholder="Scan YouTube Shorts..."
                  className="rounded-xl border border-slate-800 bg-[#10141F] py-2 pl-8 pr-3 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={scanning}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-3.5 py-2 text-xs font-bold text-slate-950 cursor-pointer"
              >
                {scanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Radar className="h-3.5 w-3.5" />}
                Scan
              </button>
            </form>
          )}
        </div>
      </div>

      {/* OUTLIER RADAR */}
      {subTab === 'outliers' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-bold text-white">Outlier Breakout Multipliers</span>
              <span className="rounded-full bg-[#C8FF00]/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#C8FF00]">
                ≥ {outlierThreshold}×
              </span>
            </div>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <XAxis dataKey="name" tick={{ fill: isLight ? '#475569' : '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: isLight ? '#64748b' : '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} unit="×" />
                  <Tooltip
                    cursor={{ fill: isLight ? 'rgba(132, 204, 22, 0.14)' : 'rgba(200, 255, 0, 0.08)', radius: 8 }}
                    content={<ChartTooltip isLight={isLight} unit="×" valueLabel="Outlier" />}
                  />
                  <Bar dataKey="multiplier" radius={[7, 7, 0, 0]}>
                    {chartData.map((entry, idx) => (
                      <Cell
                        key={idx}
                        fill={
                          entry.multiplier >= outlierThreshold
                            ? isLight
                              ? '#A3E635'
                              : '#C8FF00'
                            : isLight
                            ? '#CBD5E1'
                            : '#334155'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Collapsible Search + Select2 Platform Filter */}
          {filtersOpen && (
            <div className="animate-fade-up flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-800 bg-[#10141F] p-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search outliers by handle, title or hook..."
                  className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] py-2 pl-8 pr-3 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
              <Select2
                className="w-48"
                value={platformFilter}
                onChange={(v) => {
                  setPlatformFilter(v);
                  setPage(1);
                }}
                placeholder="All Platforms"
                searchPlaceholder="Filter platform..."
                options={[
                  { value: 'Instagram', label: 'Instagram', badge: 'IG' },
                  { value: 'YouTube', label: 'YouTube Shorts', badge: 'YT' },
                  { value: 'TikTok', label: 'TikTok', badge: 'TT' },
                ]}
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
            {pagedOutliers.map((item) => (
              <div
                key={item.id}
                onClick={() => setDetailOutlier(item)}
                className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#10141F] p-4 transition hover:-translate-y-0.5 hover:border-[#C8FF00]/50 cursor-pointer"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-300">{item.account_handle}</span>
                    <span className="rounded-full bg-[#C8FF00] px-2.5 py-0.5 font-mono text-[11px] font-black text-slate-950">
                      {item.multiplier}×
                    </span>
                  </div>
                  <h4 className="mt-2 line-clamp-2 text-sm font-bold text-white">{item.title}</h4>
                  <p className="mt-1.5 line-clamp-2 text-xs text-slate-400">“{item.extracted_hook}”</p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3 text-[11px]">
                  <span className="font-mono text-slate-400">
                    {(item.views / 1000).toFixed(0)}K <span className="text-slate-600">/ {(item.avg_views / 1000).toFixed(0)}K</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <Eye className="h-3 w-3" /> Details
                    </span>
                    {item.imported_to_bank ? (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Saved
                      </span>
                    ) : (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePromote(item);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#C8FF00]/15 px-2.5 py-1 font-bold text-[#C8FF00] hover:bg-[#C8FF00]/25 cursor-pointer"
                      >
                        Save <ArrowUpRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <PaginationBar
            page={page}
            pageSize={pageSize}
            total={totalOutliers}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      )}

      {/* HOOK BANK */}
      {subTab === 'hooks' && (
        <div className="space-y-4">
          {filtersOpen && (
            <div className="animate-fade-up flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-800 bg-[#10141F] p-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search hooks..."
                  className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] py-2 pl-8 pr-3 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
              <Select2
                className="w-36"
                value={langFilter}
                onChange={(v) => {
                  setLangFilter(v);
                  setPage(1);
                }}
                placeholder="All Languages"
                options={[
                  { value: 'en', label: 'English', badge: 'EN' },
                  { value: 'bn', label: 'বাংলা', badge: 'BN' },
                ]}
              />
              <Select2
                className="w-44"
                value={catFilter}
                onChange={(v) => {
                  setCatFilter(v);
                  setPage(1);
                }}
                placeholder="All Categories"
                options={[
                  { value: 'Question Hook', label: 'Question Hook' },
                  { value: 'Story / Experiment', label: 'Story / Experiment' },
                  { value: 'Contrarian / Stop', label: 'Contrarian / Stop' },
                  { value: 'Curiosity Gap', label: 'Curiosity Gap' },
                  { value: 'Listicle / Value', label: 'Listicle / Value' },
                ]}
              />
            </div>
          )}

          <form onSubmit={handleAddHook} className="flex flex-wrap gap-2 rounded-2xl border border-slate-800 bg-[#10141F] p-3.5">
            <input
              value={newHook}
              onChange={(e) => setNewHook(e.target.value)}
              placeholder="Add new viral hook (EN or বাংলা)..."
              className="min-w-[220px] flex-1 rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
            />
            <select
              value={hookCat}
              onChange={(e) => setHookCat(e.target.value)}
              className="rounded-xl border border-slate-800 bg-[#0A0D14] px-2.5 py-2 text-xs text-white"
            >
              <option>Question Hook</option>
              <option>Story / Experiment</option>
              <option>Contrarian / Stop</option>
              <option>Curiosity Gap</option>
            </select>
            <select
              value={hookLang}
              onChange={(e) => setHookLang(e.target.value)}
              className="rounded-xl border border-slate-800 bg-[#0A0D14] px-2.5 py-2 text-xs text-white"
            >
              <option value="en">EN</option>
              <option value="bn">বাংলা</option>
            </select>
            <input
              value={hookMult}
              onChange={(e) => setHookMult(e.target.value)}
              type="number"
              step="0.5"
              className="w-16 rounded-xl border border-slate-800 bg-[#0A0D14] px-2 py-2 font-mono text-xs text-[#C8FF00]"
            />
            <button type="submit" className="rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer">
              <Plus className="h-4 w-4" />
            </button>
          </form>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {pagedHooks.map((h) => (
              <div key={h.id} className="flex items-start justify-between gap-3 rounded-2xl border border-slate-800 bg-[#10141F] p-4 hover:border-[#C8FF00]/40">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-[#C8FF00] px-2 py-0.5 font-mono text-[10px] font-black text-slate-950">
                      {h.outlier_multiplier}×
                    </span>
                    <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                      {h.category}
                    </span>
                    <span className="text-[10px] text-slate-500">{h.language === 'bn' ? 'বাংলা' : 'EN'}</span>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-white">“{h.hook_text}”</p>
                </div>
                <button
                  onClick={() => handleDeleteHook(h)}
                  className="text-slate-500 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <PaginationBar
            page={page}
            pageSize={pageSize}
            total={totalHooks}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      )}

      {/* CONTENT MAP */}
      {subTab === 'topics' && (
        <div className="space-y-4">
          {filtersOpen && (
            <div className="animate-fade-up flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-800 bg-[#10141F] p-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search content map topics..."
                  className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] py-2 pl-8 pr-3 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
              <Select2
                className="w-36"
                value={langFilter}
                onChange={(v) => {
                  setLangFilter(v);
                  setPage(1);
                }}
                placeholder="All Languages"
                options={[
                  { value: 'en', label: 'English', badge: 'EN' },
                  { value: 'bn', label: 'বাংলা', badge: 'BN' },
                ]}
              />
            </div>
          )}

          <form onSubmit={handleAddTopic} className="flex flex-wrap gap-2 rounded-2xl border border-slate-800 bg-[#10141F] p-3.5">
            <input
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="Add topic to Content Map..."
              className="min-w-[220px] flex-1 rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
            />
            <input
              value={topicNiche}
              onChange={(e) => setTopicNiche(e.target.value)}
              className="w-40 rounded-xl border border-slate-800 bg-[#0A0D14] px-2.5 py-2 text-xs text-white"
            />
            <select
              value={topicLang}
              onChange={(e) => setTopicLang(e.target.value)}
              className="rounded-xl border border-slate-800 bg-[#0A0D14] px-2.5 py-2 text-xs text-white"
            >
              <option value="en">EN</option>
              <option value="bn">বাংলা</option>
            </select>
            <button type="submit" className="rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer">
              <Plus className="h-4 w-4" />
            </button>
          </form>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#C8FF00]/30 bg-[#10141F] p-4 space-y-2.5">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#C8FF00]">
                ⚡ Up Next ({pendingTopics.length})
              </span>
              {pendingTopics.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0A0D14] p-3">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-white">{t.topic}</div>
                    <div className="mt-0.5 text-[10px] text-slate-400">
                      {t.language === 'bn' ? 'বাংলা' : 'EN'} · {t.outlier_score}×
                    </div>
                  </div>
                  <button
                    onClick={() => onGenerateFromTopic(t.topic)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#C8FF00] px-2.5 py-1.5 text-[11px] font-bold text-slate-950 cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" /> Make
                  </button>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-4 space-y-2.5">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                ✓ Completed ({doneTopics.length})
              </span>
              {doneTopics.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/70 bg-[#0B0E17] p-3 opacity-85">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-200">{t.topic}</div>
                    <div className="mt-0.5 text-[10px] text-slate-500">
                      {t.language === 'bn' ? 'বাংলা' : 'EN'} · {t.outlier_score}×
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      await api.patchTopicStatus(t.id, 'not_yet');
                      swal.toast('Topic moved back to Up Next', 'info');
                      onRefreshAll();
                    }}
                    className="rounded-lg border border-slate-700 px-2 py-1 text-[10px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    Re-Queue
                  </button>
                </div>
              ))}
            </div>
          </div>

          <PaginationBar
            page={page}
            pageSize={pageSize}
            total={totalTopics}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      )}

      {/* Outlier Detail Modal */}
      <DetailModal
        open={!!detailOutlier}
        onClose={() => setDetailOutlier(null)}
        maxWidthClass="max-w-lg"
        badge={detailOutlier ? `${detailOutlier.platform} · ${detailOutlier.multiplier}× OUTLIER` : ''}
        title={detailOutlier?.title || ''}
        subtitle={detailOutlier?.account_handle || ''}
        footer={
          detailOutlier && !detailOutlier.imported_to_bank ? (
            <button
              onClick={() => handlePromote(detailOutlier)}
              className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer"
            >
              Promote to Hook Bank & Content Map <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          ) : undefined
        }
      >
        {detailOutlier && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3">
                <div className="font-mono text-lg font-extrabold text-[#C8FF00]">
                  {detailOutlier.multiplier}×
                </div>
                <div className="text-[10px] text-slate-400">MULTIPLIER</div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3">
                <div className="font-mono text-lg font-extrabold text-white">
                  {detailOutlier.views.toLocaleString()}
                </div>
                <div className="text-[10px] text-slate-400">VIEWS</div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3">
                <div className="font-mono text-lg font-extrabold text-slate-300">
                  {detailOutlier.avg_views.toLocaleString()}
                </div>
                <div className="text-[10px] text-slate-400">CHANNEL AVG</div>
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-4">
              <div className="text-[10px] font-bold uppercase text-slate-400">Extracted Viral Hook</div>
              <p className="mt-1.5 text-sm font-semibold text-white">“{detailOutlier.extracted_hook}”</p>
            </div>
          </div>
        )}
      </DetailModal>
    </div>
  );
};

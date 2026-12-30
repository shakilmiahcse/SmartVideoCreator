import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  CheckCircle2,
  Edit3,
  Eye,
  Film,
  Flame,
  GripVertical,
  Layers,
  Loader2,
  Plus,
  Save,
  Search,
  Trash2,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api';
import type { HookItem, ResearchOutlier, TopicItem } from '../types';
import { ChartTooltip } from './ui/ChartTooltip';
import { DetailModal } from './ui/DetailModal';
import { PaginationBar } from './ui/PaginationBar';
import { SectionBlock } from './ui/SectionBlock';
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
  onGenerateFromTopic: (topic: string, hook?: string) => void;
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

  // Independent block filter states
  const [outlierFilterOpen, setOutlierFilterOpen] = useState(false);
  const [hookFilterOpen, setHookFilterOpen] = useState(false);
  const [topicFilterOpen, setTopicFilterOpen] = useState(false);

  const [search, setSearch] = useState('');
  const [platformFilter, setPlatformFilter] = useState('');
  const [langFilter, setLangFilter] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);

  const [pagedOutliers, setPagedOutliers] = useState<ResearchOutlier[]>(research);
  const [totalOutliers, setTotalOutliers] = useState(research.length);

  const [pagedHooks, setPagedHooks] = useState<HookItem[]>(hooks);
  const [totalHooks, setTotalHooks] = useState(hooks.length);

  const [pagedTopics, setPagedTopics] = useState<TopicItem[]>(topics);
  const [totalTopics, setTotalTopics] = useState(topics.length);

  const [detailOutlier, setDetailOutlier] = useState<ResearchOutlier | null>(null);

  // Add forms
  const [newHook, setNewHook] = useState('');
  const [hookCat, setHookCat] = useState('Question Hook');
  const [hookLang, setHookLang] = useState<string>(defaultLang);
  const [hookMult, setHookMult] = useState(String(outlierThreshold));

  const [newTopic, setNewTopic] = useState('');
  const [topicNiche, setTopicNiche] = useState(defaultNiche);
  const [topicLang, setTopicLang] = useState<string>(defaultLang);

  // Inline Edit & Reorder states for Hooks and Topics
  const [editingHookId, setEditingHookId] = useState<number | null>(null);
  const [editHookText, setEditHookText] = useState('');
  const [editHookCat, setEditHookCat] = useState('Question Hook');
  const [editHookLang, setEditHookLang] = useState('en');
  const [editHookMult, setEditHookMult] = useState('10');
  const [savingHook, setSavingHook] = useState(false);

  const [editingTopicId, setEditingTopicId] = useState<number | null>(null);
  const [editTopicTitle, setEditTopicTitle] = useState('');
  const [editTopicDesc, setEditTopicDesc] = useState('');
  const [editTopicHook, setEditTopicHook] = useState('');
  const [editTopicLang, setEditTopicLang] = useState('en');
  const [savingTopic, setSavingTopic] = useState(false);
  const [dragTopicId, setDragTopicId] = useState<number | null>(null);
  const [dragOverTopicId, setDragOverTopicId] = useState<number | null>(null);
  const [reorderingTopicId, setReorderingTopicId] = useState<number | null>(null);

  useEffect(() => {
    setPage(1);
    setSearch('');
  }, [subTab]);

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
        res.ok ? `Found ${res.items.length} trending videos ✓` : res.message || 'Connect YouTube in Settings & Apps.',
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
    swal.toast('Saved to Winning Openers & Topic Planner ✓', 'success');
    setDetailOutlier(null);
    onRefreshAll();
  };

  const handleDeleteHook = async (h: HookItem) => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'ওপেনিং লাইনটি মুছবেন?' : 'Delete This Opening Line?',
      text: `“${h.hook_text}”`,
      variant: 'danger',
      confirmText: 'Delete',
    });
    if (!ok) return;
    await api.deleteHook(h.id);
    swal.toast('Removed from library', 'info');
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
    swal.toast('Saved to Opening Lines ✓', 'success');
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
    swal.toast('Added to Topic Planner ✓', 'success');
    onRefreshAll();
  };

  const startEditHook = (h: HookItem) => {
    setEditingHookId(h.id);
    setEditHookText(h.hook_text);
    setEditHookCat(h.category || 'Question Hook');
    setEditHookLang(h.language || 'en');
    setEditHookMult(String(h.outlier_multiplier || 10));
  };

  const handleSaveHook = async (id: number) => {
    if (!editHookText.trim()) return;
    setSavingHook(true);
    try {
      await api.updateHook(id, {
        hook_text: editHookText.trim(),
        category: editHookCat,
        language: editHookLang,
        outlier_multiplier: parseFloat(editHookMult) || 10,
      });
      setEditingHookId(null);
      swal.toast(langUI === 'bn' ? 'ওপেনিং লাইন আপডেট হয়েছে ✓' : 'Opening line updated ✓', 'success');
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Update failed', 'danger');
    } finally {
      setSavingHook(false);
    }
  };

  const startEditTopic = (t: TopicItem) => {
    setEditingTopicId(t.id);
    setEditTopicTitle(t.title || t.topic);
    setEditTopicDesc(t.topic);
    setEditTopicHook(t.hook_text || '');
    setEditTopicLang(t.language || 'en');
  };

  const handleSaveTopic = async (id: number) => {
    if (!editTopicTitle.trim() && !editTopicDesc.trim()) return;
    setSavingTopic(true);
    try {
      await api.updatePipelineTopic(id, {
        title: editTopicTitle.trim() || editTopicDesc.trim(),
        topic: editTopicDesc.trim() || editTopicTitle.trim(),
        hook: editTopicHook.trim(),
        language: editTopicLang,
      });
      setEditingTopicId(null);
      swal.toast(langUI === 'bn' ? 'টপিক ও হুক আপডেট হয়েছে ✓' : 'Topic & hook updated ✓', 'success');
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Update failed', 'danger');
    } finally {
      setSavingTopic(false);
    }
  };

  const handleDeleteTopic = async (t: TopicItem) => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'টপিকটি মুছে ফেলবেন?' : 'Delete This Topic?',
      text: t.title || t.topic,
      variant: 'danger',
      confirmText: langUI === 'bn' ? 'হ্যাঁ, মুছুন' : 'Yes, Delete',
    });
    if (!ok) return;
    await api.deletePipelineTopic(t.id);
    swal.toast(langUI === 'bn' ? 'টপিক মুছে ফেলা হয়েছে' : 'Topic deleted', 'info');
    onRefreshAll();
  };

  const handleReorderTopic = async (topicId: number, action: 'up' | 'down') => {
    setReorderingTopicId(topicId);
    try {
      await api.reorderPipelineTopic(topicId, action);
      swal.toast(langUI === 'bn' ? 'সিরিয়াল আপডেট হয়েছে ✓' : 'Queue order updated ✓', 'success');
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Reorder failed', 'danger');
    } finally {
      setReorderingTopicId(null);
    }
  };

  const handleDropTopic = async (targetId: number) => {
    setDragOverTopicId(null);
    if (!dragTopicId || dragTopicId === targetId) {
      setDragTopicId(null);
      return;
    }
    const ids = pendingTopics.map((t) => t.id);
    const fromIdx = ids.indexOf(dragTopicId);
    const toIdx = ids.indexOf(targetId);
    setDragTopicId(null);
    if (fromIdx < 0 || toIdx < 0) return;
    const next = [...ids];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setReorderingTopicId(moved);
    try {
      await api.setPipelineOrder(next);
      swal.toast(langUI === 'bn' ? 'ড্র্যাগ করে সিরিয়াল সেভ হয়েছে ✓' : 'New topic order saved ✓', 'success');
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Reorder failed', 'danger');
    } finally {
      setReorderingTopicId(null);
    }
  };

  const chartData = research.slice(0, 10).map((r) => ({
    name: r.account_handle.slice(0, 12),
    multiplier: r.multiplier,
  }));

  const pendingTopics = pagedTopics.filter((t) => t.status === 'not_yet');
  const doneTopics = pagedTopics.filter((t) => t.status !== 'not_yet');

  const outlierActiveCount = (search.trim() ? 1 : 0) + (platformFilter ? 1 : 0);
  const hookActiveCount = (search.trim() ? 1 : 0) + (langFilter ? 1 : 0) + (catFilter ? 1 : 0);
  const topicActiveCount = (search.trim() ? 1 : 0) + (langFilter ? 1 : 0);

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Clean Top Sub-Section Switcher (Pure Navigation — No detached filters here!) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl border border-slate-800 bg-[#10141F] p-1 shadow-sm">
          {[
            { id: 'outliers', label: langUI === 'bn' ? `ভাইরাল ট্রেন্ড (${research.length})` : `Viral Trends (${research.length})`, icon: TrendingUp },
            { id: 'hooks', label: langUI === 'bn' ? `সেরা ওপেনার (${hooks.length})` : `Winning Openers (${hooks.length})`, icon: Flame },
            { id: 'topics', label: langUI === 'bn' ? `টপিক প্ল্যানার (${topics.length})` : `Topic Planner (${topics.length})`, icon: Layers },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id as typeof subTab)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                  subTab === t.id ? 'bg-[#C8FF00] text-slate-950 shadow-sm' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= TAB 1: VIRAL TRENDS (2 CLEAN ISOLATED BLOCKS) ================= */}
      {subTab === 'outliers' && (
        <div className="space-y-6">
          {/* BLOCK 1: Performance Chart + Direct Scanner inside its own header */}
          <SectionBlock
            title={langUI === 'bn' ? 'টপ ভাইরাল ভিডিও পারফরম্যান্স' : 'Top Trending Videos'}
            icon={<TrendingUp className="h-4 w-4" />}
            headerRight={
              <form onSubmit={handleScanYouTube} className="flex items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={ytQuery}
                    onChange={(e) => setYtQuery(e.target.value)}
                    placeholder={langUI === 'bn' ? 'নিশ লিখুন...' : 'Find trends in niche...'}
                    className="w-40 rounded-xl border border-slate-800 bg-[#0A0D14] py-1.5 pl-8 pr-3 text-xs text-white focus:border-[#C8FF00] focus:outline-none sm:w-48"
                  />
                </div>
                <button
                  type="submit"
                  disabled={scanning}
                  className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-3.5 py-1.5 text-xs font-bold text-slate-950 cursor-pointer"
                >
                  {scanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <TrendingUp className="h-3.5 w-3.5" />}
                  {langUI === 'bn' ? 'খুঁজুন' : 'Find'}
                </button>
              </form>
            }
          >
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <XAxis dataKey="name" tick={{ fill: isLight ? '#475569' : '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} unit="×" />
                  <Tooltip
                    cursor={{ fill: isLight ? 'rgba(132, 204, 22, 0.14)' : 'rgba(200, 255, 0, 0.08)', radius: 8 }}
                    content={<ChartTooltip isLight={isLight} unit="×" valueLabel="Viral Score" />}
                  />
                  <Bar dataKey="multiplier" radius={[8, 8, 0, 0]}>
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
          </SectionBlock>

          {/* BLOCK 2: Viral Video Cards — Filter toggle & Filter drawer live RIGHT INSIDE this block! */}
          <SectionBlock
            title={langUI === 'bn' ? 'ভাইরাল ভিডিও আইডিয়া' : 'Viral Video Library'}
            count={totalOutliers}
            icon={<Flame className="h-4 w-4" />}
            filterLabel={langUI === 'bn' ? 'ফিল্টার' : 'Filter'}
            filterOpen={outlierFilterOpen}
            onToggleFilter={() => setOutlierFilterOpen((o) => !o)}
            activeFilterCount={outlierActiveCount}
            onResetFilters={() => {
              setSearch('');
              setPlatformFilter('');
              setPage(1);
            }}
            filterContent={
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder={langUI === 'bn' ? 'ক্রিয়েটর বা শিরোনাম খুঁজুন...' : 'Search by creator, title or opening line...'}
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
                  searchPlaceholder="Search platform..."
                  options={[
                    { value: 'Instagram', label: 'Instagram', badge: 'IG' },
                    { value: 'YouTube', label: 'YouTube Shorts', badge: 'YT' },
                    { value: 'TikTok', label: 'TikTok', badge: 'TT' },
                  ]}
                />
              </div>
            }
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                {pagedOutliers.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => setDetailOutlier(item)}
                    className="group flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 transition hover:-translate-y-0.5 hover:border-[#C8FF00]/50 cursor-pointer"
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
                        {(item.views / 1000).toFixed(0)}K views
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-slate-400 group-hover:text-white">
                          <Eye className="h-3 w-3" /> View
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
          </SectionBlock>
        </div>
      )}

      {/* ================= TAB 2: WINNING OPENERS (2 CLEAN ISOLATED BLOCKS) ================= */}
      {subTab === 'hooks' && (
        <div className="space-y-6">
          {/* BLOCK 1: Quick Add Opener */}
          <SectionBlock
            title={langUI === 'bn' ? 'নতুন ওপেনিং লাইন যোগ করুন' : 'Add Winning Opening Line'}
            icon={<Plus className="h-4 w-4" />}
          >
            <form onSubmit={handleAddHook} className="flex flex-wrap gap-2.5">
              <input
                value={newHook}
                onChange={(e) => setNewHook(e.target.value)}
                placeholder={langUI === 'bn' ? 'আকর্ষণীয় শুরুর লাইন লিখুন...' : 'Type a catchy opening line...'}
                className="min-w-[220px] flex-1 rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              />
              <Select2
                className="w-44"
                allowClear={false}
                value={hookCat}
                onChange={setHookCat}
                options={[
                  { value: 'Question Hook', label: 'Question' },
                  { value: 'Story / Experiment', label: 'Story' },
                  { value: 'Contrarian / Stop', label: 'Bold Stop' },
                  { value: 'Curiosity Gap', label: 'Curiosity' },
                ]}
              />
              <Select2
                className="w-28"
                allowClear={false}
                value={hookLang}
                onChange={setHookLang}
                options={[
                  { value: 'en', label: 'EN' },
                  { value: 'bn', label: 'বাংলা' },
                ]}
              />
              <input
                value={hookMult}
                onChange={(e) => setHookMult(e.target.value)}
                type="number"
                step="0.5"
                className="w-16 rounded-xl border border-slate-800 bg-[#0A0D14] px-2 py-2 font-mono text-xs text-[#C8FF00]"
                title="Viral Score"
              />
              <button type="submit" className="glow-lime rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer">
                Add
              </button>
            </form>
          </SectionBlock>

          {/* BLOCK 2: Saved Openers Library with its OWN Inline Filter */}
          <SectionBlock
            title={langUI === 'bn' ? 'সংরক্ষিত ওপেনিং লাইন' : 'Saved Opening Lines'}
            count={totalHooks}
            icon={<Flame className="h-4 w-4" />}
            filterLabel={langUI === 'bn' ? 'ফিল্টার' : 'Filter'}
            filterOpen={hookFilterOpen}
            onToggleFilter={() => setHookFilterOpen((o) => !o)}
            activeFilterCount={hookActiveCount}
            onResetFilters={() => {
              setSearch('');
              setLangFilter('');
              setCatFilter('');
              setPage(1);
            }}
            filterContent={
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search opening lines..."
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
                  placeholder="Language"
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
                  placeholder="Style"
                  options={[
                    { value: 'Question Hook', label: 'Question Hook' },
                    { value: 'Story / Experiment', label: 'Story / Experiment' },
                    { value: 'Contrarian / Stop', label: 'Contrarian / Stop' },
                    { value: 'Curiosity Gap', label: 'Curiosity Gap' },
                    { value: 'Listicle / Value', label: 'Listicle / Value' },
                  ]}
                />
              </div>
            }
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {pagedHooks.map((h) => {
                  const isEditing = editingHookId === h.id;
                  return (
                    <div key={h.id} className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 hover:border-[#C8FF00]/40">
                      {isEditing ? (
                        <div className="space-y-2.5">
                          <textarea
                            rows={2}
                            value={editHookText}
                            onChange={(e) => setEditHookText(e.target.value)}
                            className="w-full rounded-xl border border-slate-700 bg-[#10141F] px-3 py-2 text-xs font-semibold text-white focus:border-[#C8FF00] focus:outline-none"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={editHookCat}
                              onChange={(e) => setEditHookCat(e.target.value)}
                              className="rounded-lg border border-slate-700 bg-[#10141F] px-2.5 py-1.5 text-[11px] text-white"
                            >
                              <option value="Question Hook">Question Hook</option>
                              <option value="Story / Experiment">Story / Experiment</option>
                              <option value="Contrarian / Stop">Contrarian / Stop</option>
                              <option value="Curiosity Gap">Curiosity Gap</option>
                              <option value="Listicle / Value">Listicle / Value</option>
                            </select>
                            <select
                              value={editHookLang}
                              onChange={(e) => setEditHookLang(e.target.value)}
                              className="rounded-lg border border-slate-700 bg-[#10141F] px-2 py-1.5 text-[11px] text-white"
                            >
                              <option value="en">EN</option>
                              <option value="bn">বাংলা</option>
                            </select>
                            <input
                              type="number"
                              step="0.5"
                              value={editHookMult}
                              onChange={(e) => setEditHookMult(e.target.value)}
                              className="w-16 rounded-lg border border-slate-700 bg-[#10141F] px-2 py-1.5 font-mono text-[11px] text-[#C8FF00]"
                            />
                            <div className="ml-auto flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingHookId(null)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:text-white cursor-pointer"
                              >
                                <X className="h-3 w-3" /> {langUI === 'bn' ? 'বাতিল' : 'Cancel'}
                              </button>
                              <button
                                type="button"
                                disabled={savingHook}
                                onClick={() => handleSaveHook(h.id)}
                                className="glow-lime inline-flex items-center gap-1 rounded-lg bg-[#C8FF00] px-3 py-1 text-[11px] font-extrabold text-slate-950 cursor-pointer"
                              >
                                {savingHook ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                                {langUI === 'bn' ? 'সেভ' : 'Save'}
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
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
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEditHook(h)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-[#C8FF00] cursor-pointer"
                              title={langUI === 'bn' ? 'এডিট করুন' : 'Edit opening line'}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteHook(h)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
                              title={langUI === 'bn' ? 'মুছুন' : 'Delete'}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <PaginationBar
                page={page}
                pageSize={pageSize}
                total={totalHooks}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
              />
            </div>
          </SectionBlock>
        </div>
      )}

      {/* ================= TAB 3: TOPIC PLANNER (2 CLEAN ISOLATED BLOCKS) ================= */}
      {subTab === 'topics' && (
        <div className="space-y-6">
          {/* BLOCK 1: Quick Add Topic */}
          <SectionBlock
            title={langUI === 'bn' ? 'নতুন ভিডিও টপিক যোগ করুন' : 'Add New Video Topic'}
            icon={<Plus className="h-4 w-4" />}
          >
            <form onSubmit={handleAddTopic} className="flex flex-wrap gap-2.5">
              <input
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                placeholder={langUI === 'bn' ? 'নতুন ভিডিওর বিষয় লিখুন...' : 'Enter a new video topic...'}
                className="min-w-[220px] flex-1 rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              />
              <input
                value={topicNiche}
                onChange={(e) => setTopicNiche(e.target.value)}
                className="w-44 rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs text-white"
                placeholder="Category"
              />
              <Select2
                className="w-28"
                allowClear={false}
                value={topicLang}
                onChange={setTopicLang}
                options={[
                  { value: 'en', label: 'EN' },
                  { value: 'bn', label: 'বাংলা' },
                ]}
              />
              <button type="submit" className="glow-lime rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer">
                Add
              </button>
            </form>
          </SectionBlock>

          {/* BLOCK 2: Topic Board with its OWN Inline Filter */}
          <SectionBlock
            title={langUI === 'bn' ? 'আপনার টপিক বোর্ড' : 'Your Topic Board'}
            count={totalTopics}
            icon={<Layers className="h-4 w-4" />}
            filterLabel={langUI === 'bn' ? 'ফিল্টার' : 'Filter'}
            filterOpen={topicFilterOpen}
            onToggleFilter={() => setTopicFilterOpen((o) => !o)}
            activeFilterCount={topicActiveCount}
            onResetFilters={() => {
              setSearch('');
              setLangFilter('');
              setPage(1);
            }}
            filterContent={
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search topics..."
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
                  placeholder="Language"
                  options={[
                    { value: 'en', label: 'English', badge: 'EN' },
                    { value: 'bn', label: 'বাংলা', badge: 'BN' },
                  ]}
                />
              </div>
            }
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="rounded-2xl border border-[#C8FF00]/30 bg-[#0A0D14] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#C8FF00]">
                      <Zap className="h-3.5 w-3.5" />
                      <span>Up Next ({pendingTopics.length})</span>
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {langUI === 'bn' ? 'ড্র্যাগ করে সিরিয়াল বদলান · এডিট/ডিলিট করুন' : 'Drag to reorder · Edit or Delete'}
                    </span>
                  </div>
                  {pendingTopics.map((t, idx) => {
                    const isEditing = editingTopicId === t.id;
                    const isDragTarget = dragOverTopicId === t.id && dragTopicId !== t.id;
                    return (
                      <div
                        key={t.id}
                        draggable={!isEditing}
                        onDragStart={() => setDragTopicId(t.id)}
                        onDragEnd={() => {
                          setDragTopicId(null);
                          setDragOverTopicId(null);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragTopicId !== t.id) setDragOverTopicId(t.id);
                        }}
                        onDrop={() => handleDropTopic(t.id)}
                        className={`rounded-xl border bg-[#10141F] p-3 transition ${
                          isDragTarget
                            ? 'border-[#C8FF00] ring-2 ring-[#C8FF00]/40'
                            : 'border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        {isEditing ? (
                          <div className="space-y-2">
                            <input
                              value={editTopicTitle}
                              onChange={(e) => setEditTopicTitle(e.target.value)}
                              placeholder={langUI === 'bn' ? 'ভিডিও শিরোনাম...' : 'Video title...'}
                              className="w-full rounded-lg border border-slate-700 bg-[#0A0D14] px-2.5 py-1.5 text-xs font-bold text-white focus:border-[#C8FF00] focus:outline-none"
                            />
                            <input
                              value={editTopicDesc}
                              onChange={(e) => setEditTopicDesc(e.target.value)}
                              placeholder={langUI === 'bn' ? 'টপিক...' : 'Topic...'}
                              className="w-full rounded-lg border border-slate-700 bg-[#0A0D14] px-2.5 py-1.5 text-[11px] text-slate-200 focus:border-[#C8FF00] focus:outline-none"
                            />
                            <textarea
                              rows={2}
                              value={editTopicHook}
                              onChange={(e) => setEditTopicHook(e.target.value)}
                              placeholder={langUI === 'bn' ? 'ওপেনিং হুক...' : 'Opening hook...'}
                              className="w-full rounded-lg border border-slate-700 bg-[#0A0D14] px-2.5 py-1.5 text-[11px] text-slate-200 focus:border-[#C8FF00] focus:outline-none"
                            />
                            <div className="flex items-center justify-between gap-2">
                              <select
                                value={editTopicLang}
                                onChange={(e) => setEditTopicLang(e.target.value)}
                                className="rounded-lg border border-slate-700 bg-[#0A0D14] px-2 py-1 text-[11px] text-white"
                              >
                                <option value="en">EN</option>
                                <option value="bn">বাংলা</option>
                              </select>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingTopicId(null)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:text-white cursor-pointer"
                                >
                                  <X className="h-3 w-3" /> {langUI === 'bn' ? 'বাতিল' : 'Cancel'}
                                </button>
                                <button
                                  type="button"
                                  disabled={savingTopic}
                                  onClick={() => handleSaveTopic(t.id)}
                                  className="glow-lime inline-flex items-center gap-1 rounded-lg bg-[#C8FF00] px-3 py-1 text-[11px] font-extrabold text-slate-950 cursor-pointer"
                                >
                                  {savingTopic ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                                  {langUI === 'bn' ? 'সেভ' : 'Save'}
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="flex items-start gap-2 min-w-0 flex-1">
                              <span
                                className="mt-0.5 shrink-0 cursor-grab text-slate-500 hover:text-[#C8FF00]"
                                title={langUI === 'bn' ? 'ড্র্যাগ করে সিরিয়াল বদলান' : 'Drag to reorder'}
                              >
                                <GripVertical className="h-3.5 w-3.5" />
                              </span>
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-black ${
                                      idx === 0 ? 'bg-[#C8FF00] text-slate-950' : 'bg-slate-800 text-slate-300'
                                    }`}
                                  >
                                    #{idx + 1}{idx === 0 ? ' NEXT' : ''}
                                  </span>
                                  <span className="text-[10px] text-slate-400">
                                    {t.language === 'bn' ? 'বাংলা' : 'EN'} · {t.outlier_score}×
                                  </span>
                                  {t.source_run_id ? (
                                    <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-sky-400">
                                      Analysis #{t.source_run_id}
                                    </span>
                                  ) : null}
                                </div>
                                <div className="text-xs font-bold text-white leading-snug">{t.title || t.topic}</div>
                                {t.hook_text && (
                                  <div className="text-[11px] text-slate-400 line-clamp-2">
                                    Hook: “{t.hook_text}”
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="flex shrink-0 flex-col items-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => onGenerateFromTopic(t.topic, t.hook_text || undefined)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#C8FF00] px-2.5 py-1 text-[11px] font-bold text-slate-950 cursor-pointer"
                              >
                                <Film className="h-3 w-3" /> Create
                              </button>
                              <div className="flex items-center gap-0.5">
                                <button
                                  type="button"
                                  disabled={idx === 0 || reorderingTopicId === t.id}
                                  onClick={() => handleReorderTopic(t.id, 'up')}
                                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30 cursor-pointer"
                                  title="Move Up"
                                >
                                  <ArrowUp className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === pendingTopics.length - 1 || reorderingTopicId === t.id}
                                  onClick={() => handleReorderTopic(t.id, 'down')}
                                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30 cursor-pointer"
                                  title="Move Down"
                                >
                                  <ArrowDown className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => startEditTopic(t)}
                                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-[#C8FF00] cursor-pointer"
                                  title={langUI === 'bn' ? 'এডিট করুন' : 'Edit'}
                                >
                                  <Edit3 className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTopic(t)}
                                  className="rounded p-1 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
                                  title={langUI === 'bn' ? 'ডিলিট করুন' : 'Delete'}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-2.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-400">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Completed ({doneTopics.length})</span>
                  </span>
                  {doneTopics.map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/70 bg-[#10141F] p-3 opacity-90">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-200">{t.title || t.topic}</div>
                        <div className="mt-0.5 text-[10px] text-slate-500">
                          {t.language === 'bn' ? 'বাংলা' : 'EN'} · {t.outlier_score}×
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.patchTopicStatus(t.id, 'not_yet');
                            swal.toast('Topic moved back to Up Next', 'info');
                            onRefreshAll();
                          }}
                          className="rounded-lg border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:text-white cursor-pointer"
                        >
                          Re-Use
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTopic(t)}
                          className="rounded-lg p-1 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
                          title={langUI === 'bn' ? 'ডিলিট করুন' : 'Delete'}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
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
          </SectionBlock>
        </div>
      )}

      {/* Viral Video Detail Modal */}
      <DetailModal
        open={!!detailOutlier}
        onClose={() => setDetailOutlier(null)}
        maxWidthClass="max-w-lg"
        badge={detailOutlier ? `${detailOutlier.platform} · ${detailOutlier.multiplier}× VIRAL` : ''}
        title={detailOutlier?.title || ''}
        subtitle={detailOutlier?.account_handle || ''}
        footer={
          detailOutlier && !detailOutlier.imported_to_bank ? (
            <button
              onClick={() => handlePromote(detailOutlier)}
              className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer"
            >
              Save to Openers & Topics <ArrowUpRight className="h-3.5 w-3.5" />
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
                <div className="text-[10px] text-slate-400">VIRAL SCORE</div>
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
                <div className="text-[10px] text-slate-400">NORMAL AVG</div>
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-4">
              <div className="text-[10px] font-bold uppercase text-slate-400">Winning Opening Line</div>
              <p className="mt-1.5 text-sm font-semibold text-white">“{detailOutlier.extracted_hook}”</p>
            </div>
          </div>
        )}
      </DetailModal>
    </div>
  );
};

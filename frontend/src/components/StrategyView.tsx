import React, { useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Flame,
  Layers,
  Loader2,
  Plus,
  Radar,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api';
import type { HookItem, ResearchOutlier, TopicItem } from '../types';

interface Props {
  research: ResearchOutlier[];
  hooks: HookItem[];
  topics: TopicItem[];
  settingsMap: Record<string, string>;
  langUI: 'en' | 'bn';
  onRefreshAll: () => void;
  onGenerateFromTopic: (topic: string) => void;
}

export const StrategyView: React.FC<Props> = ({
  research,
  hooks,
  topics,
  settingsMap,
  langUI,
  onRefreshAll,
  onGenerateFromTopic,
}) => {
  const outlierThreshold = parseFloat(settingsMap.outlier_multiplier_threshold || '10') || 10;
  const defaultNiche = settingsMap.default_niche || 'AI Automation & Tech';
  const defaultLang = settingsMap.default_language === 'bn' ? 'bn' : 'en';

  const [subTab, setSubTab] = useState<'outliers' | 'hooks' | 'topics'>('outliers');

  // YouTube scanner state
  const [ytQuery, setYtQuery] = useState(defaultNiche);
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState<string | null>(null);

  // Add Hook form
  const [newHook, setNewHook] = useState('');
  const [hookCat, setHookCat] = useState('Question Hook');
  const [hookLang, setHookLang] = useState<string>(defaultLang);
  const [hookMult, setHookMult] = useState(String(outlierThreshold));

  // Add Topic form
  const [newTopic, setNewTopic] = useState('');
  const [topicNiche, setTopicNiche] = useState(defaultNiche);
  const [topicLang, setTopicLang] = useState<string>(defaultLang);
  const [topicNotes, setTopicNotes] = useState('');

  const handleScanYouTube = async (e: React.FormEvent) => {
    e.preventDefault();
    setScanning(true);
    setScanMsg(null);
    try {
      const res = await api.scanYouTube(ytQuery, 6);
      if (res.ok) {
        setScanMsg(`Fetched ${res.items.length} live Shorts outliers from YouTube Data API v3!`);
        onRefreshAll();
      } else {
        setScanMsg(res.message || 'YouTube API key required in API Vault for live scanning.');
      }
    } catch (err) {
      setScanMsg(err instanceof Error ? err.message : 'Scan failed');
    } finally {
      setScanning(false);
    }
  };

  const handlePromote = async (id: number) => {
    await api.promoteOutlier(id);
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
    onRefreshAll();
  };

  const handleAddTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopic.trim()) return;
    await api.createTopic({
      topic: newTopic,
      niche: topicNiche,
      language: topicLang,
      outlier_score: 10.5,
      notes: topicNotes,
    });
    setNewTopic('');
    setTopicNotes('');
    onRefreshAll();
  };

  const chartData = research.slice(0, 8).map((r) => ({
    name: r.account_handle.slice(0, 14),
    multiplier: r.multiplier,
  }));

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-xl border border-slate-800 bg-[#0E121C] p-1">
          {[
            { id: 'outliers', label: langUI === 'bn' ? 'আউটলায়ার রাডার (১০×)' : 'Outlier Radar (10×)', icon: Radar },
            { id: 'hooks', label: langUI === 'bn' ? `হুক ব্যাংক (${hooks.length})` : `Hook Bank (${hooks.length})`, icon: Flame },
            { id: 'topics', label: langUI === 'bn' ? `কনটেন্ট ম্যাপ (${topics.length})` : `Content Map (${topics.length})`, icon: Layers },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id as typeof subTab)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                  subTab === t.id ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* OUTLIER RADAR */}
      {subTab === 'outliers' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Live YouTube Safe Outlier Scanner */}
            <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 lg:col-span-5">
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <Search className="h-4 w-4 text-[#C8FF00]" />
                Safe Outlier Scanner (YouTube Data API v3)
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Uses the official YouTube API (no risky IG scraping) to find breakout Shorts in your niche.
              </p>
              <form onSubmit={handleScanYouTube} className="mt-4 flex gap-2">
                <input
                  value={ytQuery}
                  onChange={(e) => setYtQuery(e.target.value)}
                  placeholder="Niche keyword..."
                  className="flex-1 rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={scanning}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                >
                  {scanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Radar className="h-3.5 w-3.5" />}
                  Scan
                </button>
              </form>
              {scanMsg && (
                <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  {scanMsg}
                </div>
              )}
            </div>

            {/* Outlier Bar Chart */}
            <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 lg:col-span-7">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Outlier Multiplier Distribution</h3>
                <span className="rounded-full bg-[#C8FF00]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#C8FF00]">
                  Threshold: {outlierThreshold}× Normal Views
                </span>
              </div>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} unit="×" />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0E1320', border: '1px solid #1E293B', borderRadius: 10, fontSize: 12 }}
                    />
                    <Bar dataKey="multiplier" radius={[6, 6, 0, 0]}>
                      {chartData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.multiplier >= outlierThreshold ? '#C8FF00' : '#334155'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Outliers Table */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#0B0E17] text-[11px] uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Account</th>
                    <th className="px-4 py-3">Title & Extracted Hook</th>
                    <th className="px-4 py-3">Views / Avg</th>
                    <th className="px-4 py-3">Outlier</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {research.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-900/40">
                      <td className="px-4 py-3 font-semibold text-white">
                        <div>{item.account_handle}</div>
                        <div className="text-[10px] text-slate-500">{item.platform}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-200">{item.title}</div>
                        <div className="mt-0.5 text-[11px] text-slate-400">“{item.extracted_hook}”</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-300">
                        {item.views.toLocaleString()} <span className="text-slate-500">/ {item.avg_views.toLocaleString()}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-[#C8FF00]/15 px-2.5 py-0.5 font-mono font-bold text-[#C8FF00]">
                          {item.multiplier}×
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {item.imported_to_bank ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                            <CheckCircle2 className="h-3.5 w-3.5" /> In Bank
                          </span>
                        ) : (
                          <button
                            onClick={() => handlePromote(item.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#C8FF00]/40 bg-[#C8FF00]/10 px-3 py-1.5 text-[11px] font-semibold text-[#C8FF00] hover:bg-[#C8FF00]/20 cursor-pointer"
                          >
                            Promote to Bank <ArrowUpRight className="h-3 w-3" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* HOOK BANK */}
      {subTab === 'hooks' && (
        <div className="space-y-5">
          <form onSubmit={handleAddHook} className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-800 bg-[#10141F] p-5 md:grid-cols-12">
            <input
              value={newHook}
              onChange={(e) => setNewHook(e.target.value)}
              placeholder="Add a winning opening hook (EN or বাংলা)..."
              className="rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-sm text-white md:col-span-6 focus:border-[#C8FF00] focus:outline-none"
            />
            <select
              value={hookCat}
              onChange={(e) => setHookCat(e.target.value)}
              className="rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2.5 text-xs text-white md:col-span-2"
            >
              <option>Question Hook</option>
              <option>Story / Experiment</option>
              <option>Contrarian / Stop</option>
              <option>Curiosity Gap</option>
              <option>Listicle / Value</option>
            </select>
            <select
              value={hookLang}
              onChange={(e) => setHookLang(e.target.value)}
              className="rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2.5 text-xs text-white md:col-span-1"
            >
              <option value="en">EN</option>
              <option value="bn">বাংলা</option>
            </select>
            <input
              value={hookMult}
              onChange={(e) => setHookMult(e.target.value)}
              type="number"
              step="0.5"
              className="rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2.5 text-xs text-white md:col-span-1"
              title="Outlier multiplier"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2.5 text-xs font-bold text-slate-950 md:col-span-2 hover:bg-[#d8ff40] cursor-pointer"
            >
              <Plus className="h-4 w-4" /> Save Hook
            </button>
          </form>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {hooks.map((h) => (
              <div
                key={h.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-[#10141F] p-4 hover:border-[#C8FF00]/40"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#C8FF00]/15 px-2 py-0.5 font-mono text-[11px] font-bold text-[#C8FF00]">
                      {h.outlier_multiplier}×
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                      {h.category}
                    </span>
                    <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] text-slate-400">
                      {h.language === 'bn' ? 'বাংলা' : 'EN'} · Used {h.times_used}×
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-medium text-white">“{h.hook_text}”</p>
                </div>
                <button
                  onClick={async () => {
                    await api.deleteHook(h.id);
                    onRefreshAll();
                  }}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CONTENT MAP */}
      {subTab === 'topics' && (
        <div className="space-y-5">
          <form onSubmit={handleAddTopic} className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-800 bg-[#10141F] p-5 md:grid-cols-12">
            <input
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="New topic for your Content Map..."
              className="rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-sm text-white md:col-span-5 focus:border-[#C8FF00] focus:outline-none"
            />
            <input
              value={topicNiche}
              onChange={(e) => setTopicNiche(e.target.value)}
              placeholder="Niche"
              className="rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2.5 text-xs text-white md:col-span-3"
            />
            <select
              value={topicLang}
              onChange={(e) => setTopicLang(e.target.value)}
              className="rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2.5 text-xs text-white md:col-span-2"
            >
              <option value="en">English</option>
              <option value="bn">বাংলা</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2.5 text-xs font-bold text-slate-950 md:col-span-2 hover:bg-[#d8ff40] cursor-pointer"
            >
              <Plus className="h-4 w-4" /> Add Topic
            </button>
          </form>

          <div className="space-y-2.5">
            {topics.map((t) => (
              <div
                key={t.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 transition ${
                  t.status === 'not_yet'
                    ? 'border-[#C8FF00]/35 bg-[#10141F]'
                    : 'border-slate-800/70 bg-[#0B0E17] opacity-80'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        t.status === 'not_yet'
                          ? 'bg-[#C8FF00]/15 text-[#C8FF00]'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {t.status === 'not_yet' ? 'NOT YET' : 'MADE'}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {t.niche} · {t.language === 'bn' ? 'বাংলা' : 'EN'} · {t.outlier_score}× score
                    </span>
                  </div>
                  <h4 className="mt-1.5 text-sm font-bold text-white">{t.topic}</h4>
                  {t.notes && <p className="mt-0.5 text-xs text-slate-400">{t.notes}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onGenerateFromTopic(t.topic)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#C8FF00] px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Generate Reel
                  </button>
                  <button
                    onClick={async () => {
                      await api.patchTopicStatus(t.id, t.status === 'not_yet' ? 'made' : 'not_yet');
                      onRefreshAll();
                    }}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] text-slate-300 hover:text-white cursor-pointer"
                  >
                    Toggle Status
                  </button>
                  <button
                    onClick={async () => {
                      await api.deleteTopic(t.id);
                      onRefreshAll();
                    }}
                    className="rounded-lg p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

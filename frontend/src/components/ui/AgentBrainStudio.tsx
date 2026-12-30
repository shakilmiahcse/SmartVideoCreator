import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../../api';
import type { LiveProviderModelItem } from '../../types';
import { Select2 } from './Select2';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Cpu,
  Database,
  FileText,
  Globe,
  KeyRound,
  Layers,
  Lightbulb,
  Mic,
  Palette,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type {
  AgentRoleRouting,
  DynamicAiCredential,
  ProviderCatalogEntry,
  SettingItem,
  TtsVoicesCatalog,
} from '../../types';

interface SkillEntry {
  id: string;
  name: string;
  enabled: boolean;
  instruction: string;
  version?: number;
  origin?: string;
  win_rate_pct?: number;
  previous_instruction?: string;
}

interface SourceEntry {
  id: string;
  title: string;
  type: 'fact' | 'url' | 'channel' | 'rule';
  enabled: boolean;
  content: string;
}

interface Props {
  form: Record<string, string>;
  metaByKey: Record<string, SettingItem>;
  credentials?: DynamicAiCredential[];
  catalog?: Record<string, ProviderCatalogEntry>;
  ttsVoices?: TtsVoicesCatalog | null;
  langUI: 'en' | 'bn';
  onChange: (key: string, value: string) => void;
  onJumpToCredentials?: () => void;
}

type AgentRoleId = 'script' | 'factcheck' | 'visual' | 'voice' | 'analytics';

const AGENT_ROLES: Array<{
  roleId: AgentRoleId;
  promptKey?: string;
  capability: 'text' | 'image' | 'voice';
  localLabelEn: string;
  localLabelBn: string;
  label: string;
  bnLabel: string;
  role: string;
  bnRole: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    roleId: 'script',
    promptKey: 'agent_prompt_script',
    capability: 'text',
    localLabelEn: 'Local Smart Script Engine (Free)',
    localLabelBn: 'লোকাল স্মার্ট স্ক্রিপ্ট ইঞ্জিন (ফ্রি)',
    label: 'Script & Hook Agent',
    bnLabel: 'স্ক্রিপ্ট ও হুক এজেন্ট',
    role: 'Writes the 2-second hook, spoken scenes, cover headline & social captions',
    bnRole: '২-সেকেন্ড হুক, দৃশ্যভিত্তিক ভয়েসওভার স্ক্রিপ্ট, কভার টেক্সট ও ক্যাপশন লেখে',
    icon: FileText,
  },
  {
    roleId: 'factcheck',
    promptKey: 'agent_prompt_factcheck',
    capability: 'text',
    localLabelEn: 'Local Deterministic Claim Verifier (Free)',
    localLabelBn: 'লোকাল ফ্যাক্ট-চেক ভেরিফায়ার (ফ্রি)',
    label: 'Fact-Check QA Agent',
    bnLabel: 'ফ্যাক্ট-চেক QA এজেন্ট',
    role: 'Verifies numbers & claims against your Knowledge Sources before rendering',
    bnRole: 'রেন্ডারের আগে প্রতিটি তথ্য আপনার Knowledge Sources অনুযায়ী যাচাই ও সংশোধন করে',
    icon: ShieldCheck,
  },
  {
    roleId: 'visual',
    promptKey: 'agent_prompt_visual',
    capability: 'image',
    localLabelEn: 'Built-in HD Vector Motion Cards (Free)',
    localLabelBn: 'বিল্ট-ইন HD ভেক্টর মোশন কার্ড (ফ্রি)',
    label: 'Visual & Cover Agent',
    bnLabel: 'ভিজুয়াল ও কভার এজেন্ট',
    role: 'Directs 9:16 scene visuals, art style & thumbnail composition',
    bnRole: '৯:১৬ সিন ভিজুয়াল, আর্ট ডিরেকশন ও কভার থাম্বনেইল স্টাইল নিয়ন্ত্রণ করে',
    icon: Palette,
  },
  {
    roleId: 'voice',
    capability: 'voice',
    localLabelEn: 'Built-in Edge-TTS Neural EN/বাংলা (Free)',
    localLabelBn: 'বিল্ট-ইন ফ্রি Edge-TTS নিউরাল ভয়েস (EN/বাংলা)',
    label: 'Voiceover / TTS Agent',
    bnLabel: 'ভয়েসওভার / TTS এজেন্ট',
    role: 'Synthesizes synced voice narration & word-level timing for captions',
    bnRole: 'সিন অনুযায়ী ভয়েসওভার এবং ক্যাপশনের জন্য শব্দভিত্তিক টাইমিং তৈরি করে',
    icon: Mic,
  },
  {
    roleId: 'analytics',
    promptKey: 'agent_prompt_analytics',
    capability: 'text',
    localLabelEn: 'Local Growth Heuristics Engine (Free)',
    localLabelBn: 'লোকাল গ্রোথ এনালিটিক্স ইঞ্জিন (ফ্রি)',
    label: 'Growth Coach Agent',
    bnLabel: 'গ্রোথ ও এনালিটিক্স এজেন্ট',
    role: 'Extracts weekly lessons & 3 A/B hooks from views, saves & shares',
    bnRole: 'ভিউ, সেভ ও শেয়ার বিশ্লেষণ করে নতুন লেসন ও ৩টি A/B হুক তৈরি করে',
    icon: TrendingUp,
  },
];

const DEFAULT_ROLE_ROUTE: AgentRoleRouting = {
  primary_cred: 'auto',
  primary_model: '',
  fallback_cred: 'local',
  fallback_model: '',
  use_local_fallback: true,
};

const CAP_LABEL: Record<'text' | 'image' | 'voice', { en: string; bn: string }> = {
  text: { en: 'Writing & Reasoning AI', bn: 'শুধু লেখা ও বিশ্লেষণ AI' },
  image: { en: 'Image Models Only', bn: 'শুধু ইমেজ জেনারেশন মডেল' },
  voice: { en: 'Voice Models Only', bn: 'শুধু ভয়েস মডেল' },
};

export const AgentBrainStudio: React.FC<Props> = ({
  form,
  metaByKey,
  credentials = [],
  catalog = {},
  ttsVoices = null,
  langUI,
  onChange,
  onJumpToCredentials,
}) => {
  const [section, setSection] = useState<'prompts' | 'skills' | 'sources'>('prompts');
  const [activeRoleId, setActiveRoleId] = useState<AgentRoleId>('script');

  // New Skill form state
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillInst, setNewSkillInst] = useState('');

  // New Source form state
  const [newSrcTitle, setNewSrcTitle] = useState('');
  const [newSrcType, setNewSrcType] = useState<SourceEntry['type']>('fact');
  const [newSrcContent, setNewSrcContent] = useState('');

  const skills: SkillEntry[] = useMemo(() => {
    try {
      const parsed = JSON.parse(form.agent_skills_json || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [form.agent_skills_json]);

  const sources: SourceEntry[] = useMemo(() => {
    try {
      const parsed = JSON.parse(form.agent_sources_json || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [form.agent_sources_json]);

  const routingMap: Record<AgentRoleId, AgentRoleRouting> = useMemo(() => {
    const out: Record<AgentRoleId, AgentRoleRouting> = {
      script: { ...DEFAULT_ROLE_ROUTE },
      factcheck: { ...DEFAULT_ROLE_ROUTE },
      visual: { ...DEFAULT_ROLE_ROUTE },
      voice: { ...DEFAULT_ROLE_ROUTE },
      analytics: { ...DEFAULT_ROLE_ROUTE },
    };
    try {
      const parsed = JSON.parse(form.agent_routing_json || '{}') as Record<string, Partial<AgentRoleRouting>>;
      (Object.keys(out) as AgentRoleId[]).forEach((r) => {
        if (parsed && parsed[r]) {
          out[r] = { ...DEFAULT_ROLE_ROUTE, ...parsed[r] };
        }
      });
    } catch {
      // ignore
    }
    return out;
  }, [form.agent_routing_json]);

  const updateRoleRouting = (roleId: AgentRoleId, patch: Partial<AgentRoleRouting>) => {
    const next = {
      ...routingMap,
      [roleId]: { ...routingMap[roleId], ...patch },
    };
    onChange('agent_routing_json', JSON.stringify(next));
  };

  const saveSkills = (next: SkillEntry[]) => {
    onChange('agent_skills_json', JSON.stringify(next));
  };

  const saveSources = (next: SourceEntry[]) => {
    onChange('agent_sources_json', JSON.stringify(next));
  };

  const handleAddSkill = () => {
    if (!newSkillName.trim() || !newSkillInst.trim()) return;
    const next: SkillEntry[] = [
      ...skills,
      {
        id: `custom_${Date.now()}`,
        name: newSkillName.trim(),
        enabled: true,
        instruction: newSkillInst.trim(),
      },
    ];
    saveSkills(next);
    setNewSkillName('');
    setNewSkillInst('');
  };

  const handleAddSource = () => {
    if (!newSrcTitle.trim() || !newSrcContent.trim()) return;
    const next: SourceEntry[] = [
      ...sources,
      {
        id: `src_${Date.now()}`,
        title: newSrcTitle.trim(),
        type: newSrcType,
        enabled: true,
        content: newSrcContent.trim(),
      },
    ];
    saveSources(next);
    setNewSrcTitle('');
    setNewSrcContent('');
  };

  const activeAgentMeta = AGENT_ROLES.find((a) => a.roleId === activeRoleId) || AGENT_ROLES[0];
  const activeCountSkills = skills.filter((s) => s.enabled).length;
  const activeCountSources = sources.filter((s) => s.enabled).length;

  const getCapableCreds = (cap: 'text' | 'image' | 'voice') =>
    credentials.filter((c) => c.enabled && c.configured && c.capabilities.includes(cap));

  const [liveByProvider, setLiveByProvider] = useState<
    Record<string, { text?: LiveProviderModelItem[]; image?: LiveProviderModelItem[]; voice?: LiveProviderModelItem[] }>
  >({});

  useEffect(() => {
    const typesToFetch = Array.from(
      new Set(
        credentials
          .filter((c) => c.enabled && c.configured && ['openrouter', 'groq', 'deepseek', 'openai_compatible'].includes(c.provider_type))
          .map((c) => c.provider_type)
      )
    );
    typesToFetch.forEach((pt) => {
      if (liveByProvider[pt]) return;
      api
        .getLiveProviderModels({ provider_type: pt })
        .then((res) => {
          if (res.ok && res.models) {
            setLiveByProvider((prev) => ({ ...prev, [pt]: res.models }));
          }
        })
        .catch(() => {});
    });
  }, [credentials]);

  const getModelsForCred = (credId: string, cap: 'text' | 'image' | 'voice'): LiveProviderModelItem[] => {
    const cred = credentials.find((c) => c.id === credId);
    if (!cred) return [];
    const live = liveByProvider[cred.provider_type]?.[cap];
    if (live && live.length > 0) return live;
    const cat = catalog[cred.provider_type];
    return (cat?.models?.[cap] || []).map((m) => ({ id: m.id, label: m.label, sublabel: m.id }));
  };

  const badgeLabelForRole = (roleId: AgentRoleId) => {
    const r = routingMap[roleId];
    if (!r || r.primary_cred === 'auto') return 'Auto';
    if (r.primary_cred === 'local') return 'Local';
    const found = credentials.find((c) => c.id === r.primary_cred);
    return found ? found.name.split(' ')[0] : 'Auto';
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden shadow-sm">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#C8FF00]/15 text-[#C8FF00]">
            <Cpu className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-white">
              {langUI === 'bn'
                ? 'ডায়নামিক AI এজেন্ট মডেল রাউটার, ফেইলব্যাক ও প্রম্পট স্টুডিও'
                : 'Dynamic AI Agent Model Router, Failover & Prompt Studio'}
            </h2>
            <p className="text-[11px] text-slate-400">
              {langUI === 'bn'
                ? 'একই API Key একাধিক এজেন্টে ব্যবহার করুন, প্রতি কাজে শুধু পারদর্শী মডেল বাছুন এবং ফেইল হলে বিকল্প মডেল বা লোকাল টুল সেট করুন।'
                : 'Reuse 1 credential across multiple agents, pick only role-capable models, and configure automatic cloud or local failover.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-[#0A0D14] p-1">
          {[
            {
              id: 'prompts' as const,
              label: langUI === 'bn' ? 'এজেন্ট মডেল ও প্রম্পট (৫)' : 'Agents, Failover & Prompts (5)',
              icon: BookOpen,
            },
            {
              id: 'skills' as const,
              label: langUI === 'bn' ? `স্কিলস (${activeCountSkills})` : `Skills (${activeCountSkills})`,
              icon: Layers,
            },
            {
              id: 'sources' as const,
              label: langUI === 'bn' ? `সোর্স ও নলেজ (${activeCountSources})` : `Sources (${activeCountSources})`,
              icon: Database,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                  active ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-5">
        {/* ================= 1. DYNAMIC MODULAR SKILLS ================= */}
        {section === 'skills' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {skills.map((sk) => (
                <div
                  key={sk.id}
                  className={`rounded-2xl border p-3.5 space-y-2 transition ${
                    sk.enabled
                      ? 'border-emerald-500/35 bg-[#0A0D14]'
                      : 'border-slate-800 bg-[#0A0D14]/60 opacity-70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={sk.enabled}
                        onChange={(e) =>
                          saveSkills(skills.map((item) => (item.id === sk.id ? { ...item, enabled: e.target.checked } : item)))
                        }
                        className="h-4 w-4 accent-[#C8FF00]"
                      />
                      <span className="truncate text-xs font-extrabold text-white">{sk.name}</span>
                      {(sk.version || 1) > 1 && (
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[9px] font-extrabold text-emerald-400">
                          v{sk.version}
                        </span>
                      )}
                      {sk.origin === 'auto_evolved' && (
                        <span className="rounded bg-[#C8FF00]/15 px-1.5 py-0.5 text-[9px] font-extrabold text-[#C8FF00]">
                          Auto-Evolved
                        </span>
                      )}
                    </label>
                    <button
                      type="button"
                      onClick={() => saveSkills(skills.filter((item) => item.id !== sk.id))}
                      className="rounded-lg p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                      title="Delete skill"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={sk.instruction}
                    onChange={(e) =>
                      saveSkills(skills.map((item) => (item.id === sk.id ? { ...item, instruction: e.target.value } : item)))
                    }
                    className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-slate-200 focus:border-[#C8FF00] focus:outline-none"
                  />
                </div>
              ))}
            </div>

            {/* Add New Dynamic Skill */}
            <div className="rounded-2xl border border-dashed border-slate-700 bg-[#0A0D14] p-4 space-y-3">
              <div className="text-xs font-extrabold text-white">
                {langUI === 'bn' ? '+ নতুন কাস্টম স্কিল যোগ করুন' : '+ Add a New Dynamic Skill'}
              </div>
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
                <input
                  value={newSkillName}
                  onChange={(e) => setNewSkillName(e.target.value)}
                  placeholder={langUI === 'bn' ? 'স্কিলের নাম (যেমন: স্টোরিটেলিং মোড)' : 'Skill name (e.g. Case-Study Storytelling)'}
                  className="md:col-span-4 rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
                <input
                  value={newSkillInst}
                  onChange={(e) => setNewSkillInst(e.target.value)}
                  placeholder={
                    langUI === 'bn'
                      ? 'এজেন্টের জন্য স্পষ্ট নির্দেশনা লিখুন...'
                      : 'Exact rule the AI agent should follow when this skill is enabled...'
                  }
                  className="md:col-span-6 rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddSkill}
                  className="md:col-span-2 inline-flex h-9 items-center justify-center gap-1 rounded-xl bg-[#C8FF00] px-3 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {langUI === 'bn' ? 'যোগ করুন' : 'Add'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================= 2. KNOWLEDGE SOURCES & BRAND FACTS ================= */}
        {section === 'sources' && (
          <div className="space-y-4">
            <div className="space-y-2.5">
              {sources.map((src) => (
                <div
                  key={src.id}
                  className={`rounded-2xl border p-3.5 space-y-2 transition ${
                    src.enabled ? 'border-sky-500/35 bg-[#0A0D14]' : 'border-slate-800 bg-[#0A0D14]/60 opacity-70'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={src.enabled}
                        onChange={(e) =>
                          saveSources(sources.map((item) => (item.id === src.id ? { ...item, enabled: e.target.checked } : item)))
                        }
                        className="h-4 w-4 accent-[#C8FF00]"
                      />
                      <span className="rounded-md bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-sky-400">
                        {src.type}
                      </span>
                      <span className="text-xs font-extrabold text-white">{src.title}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => saveSources(sources.filter((item) => item.id !== src.id))}
                      className="rounded-lg p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={src.content}
                    onChange={(e) =>
                      saveSources(sources.map((item) => (item.id === src.id ? { ...item, content: e.target.value } : item)))
                    }
                    className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-slate-200 focus:border-[#C8FF00] focus:outline-none"
                  />
                </div>
              ))}
            </div>

            {/* Add New Knowledge Source */}
            <div className="rounded-2xl border border-dashed border-slate-700 bg-[#0A0D14] p-4 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                <Globe className="h-3.5 w-3.5 text-[#C8FF00]" />
                <span>
                  {langUI === 'bn'
                    ? '+ নতুন সোর্স / ব্র্যান্ড ফ্যাক্ট / রেফারেন্স লিংক যোগ করুন'
                    : '+ Add Brand Fact, Reference URL, Competitor Channel or Do-Not-Say Rule'}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
                <select
                  value={newSrcType}
                  onChange={(e) => setNewSrcType(e.target.value as SourceEntry['type'])}
                  className="md:col-span-2 rounded-xl border border-slate-800 bg-[#080B12] px-2.5 py-2 text-xs text-white"
                >
                  <option value="fact">Brand Fact</option>
                  <option value="url">Website / Doc URL</option>
                  <option value="channel">Reference Channel</option>
                  <option value="rule">Do-Not-Say Rule</option>
                </select>
                <input
                  value={newSrcTitle}
                  onChange={(e) => setNewSrcTitle(e.target.value)}
                  placeholder={langUI === 'bn' ? 'শিরোনাম (যেমন: প্রোডাক্ট প্রাইসিং / ওয়েবসাইট)' : 'Title (e.g. Product Pricing / Official Website)'}
                  className="md:col-span-3 rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
                <input
                  value={newSrcContent}
                  onChange={(e) => setNewSrcContent(e.target.value)}
                  placeholder={
                    langUI === 'bn'
                      ? 'তথ্য, লিংক বা চ্যানেলের নাম লিখুন — স্ক্রিপ্ট ও ফ্যাক্ট-চেক এজেন্ট এটা মেনে চলবে...'
                      : 'Paste verified facts, URL, or handles — Writer & Fact-Check agents ground outputs in this...'
                  }
                  className="md:col-span-5 rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddSource}
                  className="md:col-span-2 inline-flex h-9 items-center justify-center gap-1 rounded-xl bg-[#C8FF00] px-3 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {langUI === 'bn' ? 'যোগ করুন' : 'Add'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================= 3. CAPABILITY-FILTERED AGENT ROUTER + FAILOVER + PROMPTS ================= */}
        {section === 'prompts' && (() => {
          const cap = activeAgentMeta.capability;
          const capableCreds = getCapableCreds(cap);
          const route = routingMap[activeAgentMeta.roleId] || DEFAULT_ROLE_ROUTE;
          const primCredObj = capableCreds.find((c) => c.id === route.primary_cred);
          const fbCredObj = capableCreds.find((c) => c.id === route.fallback_cred);

          const primModels = primCredObj ? getModelsForCred(primCredObj.id, cap) : [];
          const fbModels = fbCredObj ? getModelsForCred(fbCredObj.id, cap) : [];
          const primSupportsCustomModel =
            primCredObj && (primCredObj.provider_type === 'openrouter' || primCredObj.provider_type === 'openai_compatible');
          const fbSupportsCustomModel =
            fbCredObj && (fbCredObj.provider_type === 'openrouter' || fbCredObj.provider_type === 'openai_compatible');

          return (
            <div className="space-y-4">
              {/* 5 Agent Role Selector Pills */}
              <div className="flex flex-wrap gap-1.5">
                {AGENT_ROLES.map((ag) => {
                  const Icon = ag.icon;
                  const active = activeRoleId === ag.roleId;
                  const tag = badgeLabelForRole(ag.roleId);
                  return (
                    <button
                      key={ag.roleId}
                      type="button"
                      onClick={() => setActiveRoleId(ag.roleId)}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                        active
                          ? 'border-[#C8FF00] bg-[#C8FF00]/15 text-[#C8FF00]'
                          : 'border-slate-800 bg-[#0A0D14] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{langUI === 'bn' ? ag.bnLabel : ag.label}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-extrabold uppercase ${
                          tag !== 'Auto' ? 'bg-sky-500/20 text-sky-400' : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {tag}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Selected Agent Configuration Card */}
              <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-white">
                      <span>{langUI === 'bn' ? activeAgentMeta.bnLabel : activeAgentMeta.label}</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        {langUI === 'bn' ? CAP_LABEL[cap].bn : CAP_LABEL[cap].en}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {langUI === 'bn' ? activeAgentMeta.bnRole : activeAgentMeta.role}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {onJumpToCredentials && (
                      <button
                        type="button"
                        onClick={onJumpToCredentials}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-[11px] font-bold text-slate-200 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
                      >
                        <KeyRound className="h-3 w-3" />
                        {langUI === 'bn' ? 'নতুন Key যুক্ত করুন' : '+ Add Key'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (activeAgentMeta.promptKey) {
                          const def = metaByKey[activeAgentMeta.promptKey]?.default_value;
                          if (def) onChange(activeAgentMeta.promptKey, def);
                        }
                        updateRoleRouting(activeAgentMeta.roleId, { ...DEFAULT_ROLE_ROUTE });
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-[11px] font-bold text-slate-300 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      {langUI === 'bn' ? 'রিস্টোর' : 'Reset'}
                    </button>
                  </div>
                </div>

                {/* n8n-Style 2-Step Capability-Filtered Primary -> Failover Chain */}
                <div className="rounded-xl border border-slate-800 bg-[#080B12] p-3.5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-white">
                      <Sliders className="h-3.5 w-3.5 text-[#C8FF00]" />
                      {langUI === 'bn'
                        ? 'প্রাইমারি মডেল ও ফেইলওভার চেইন (শুধু এই কাজের পারদর্শী মডেল)'
                        : 'Primary Model & Failover Chain (Capability-Filtered)'}
                    </span>
                    <div className="flex flex-wrap items-center gap-1 text-[10px] font-mono text-slate-400">
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-bold text-emerald-400">
                        1. {primCredObj ? primCredObj.name : route.primary_cred === 'local' ? 'Local Free' : 'Auto'}
                      </span>
                      <ArrowRight className="h-3 w-3 text-slate-500" />
                      <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-bold text-sky-400">
                        2. {fbCredObj ? fbCredObj.name : route.fallback_cred === 'local' ? 'Local Free' : 'None'}
                      </span>
                      {route.use_local_fallback && route.fallback_cred !== 'local' && route.primary_cred !== 'local' && (
                        <>
                          <ArrowRight className="h-3 w-3 text-slate-500" />
                          <span className="rounded bg-[#C8FF00]/15 px-1.5 py-0.5 font-bold text-[#C8FF00]">
                            3. Local Tool
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Row 1: Primary Credential + Primary Model */}
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                        {langUI === 'bn' ? '১. প্রাইমারি ক্রেডেনশিয়াল (১ Key অনেক এজেন্টে ব্যবহারযোগ্য)' : '1. Primary Credential (Reusable Key)'}
                      </label>
                      <select
                        value={route.primary_cred}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          const ms = getModelsForCred(nextId, cap);
                          updateRoleRouting(activeAgentMeta.roleId, {
                            primary_cred: nextId,
                            primary_model: ms[0]?.id || '',
                          });
                        }}
                        className="w-full rounded-xl border border-slate-800 bg-[#10141F] px-3 py-2 text-xs font-semibold text-white focus:border-[#C8FF00] focus:outline-none"
                      >
                        <option value="auto">
                          {langUI === 'bn' ? 'অটো (কানেক্টেড সেরা ক্রেডেনশিয়াল)' : 'Auto (Best Connected Credential)'}
                        </option>
                        {capableCreds.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({catalog[c.provider_type]?.name || c.provider_type})
                          </option>
                        ))}
                        <option value="local">
                          {langUI === 'bn' ? activeAgentMeta.localLabelBn : activeAgentMeta.localLabelEn}
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                        {langUI === 'bn' ? '১. প্রাইমারি মডেল' : '1. Primary Model'}
                      </label>
                      {!primCredObj ? (
                        <div className="flex h-[38px] items-center rounded-xl border border-slate-800 bg-[#080B12] px-3 text-xs font-medium text-slate-300">
                          {route.primary_cred === 'local'
                            ? langUI === 'bn'
                              ? activeAgentMeta.localLabelBn
                              : activeAgentMeta.localLabelEn
                            : langUI === 'bn'
                            ? 'অটোমেটিক সেরা কানেক্টেড মডেল চলবে'
                            : 'Auto-picks best model from active credential'}
                        </div>
                      ) : primSupportsCustomModel ? (
                        <div className="space-y-1.5">
                          <Select2
                            allowClear={false}
                            value={route.primary_model || primModels[0]?.id || ''}
                            onChange={(v) => updateRoleRouting(activeAgentMeta.roleId, { primary_model: v })}
                            placeholder={langUI === 'bn' ? 'মডেল সার্চ করুন...' : 'Search all live models...'}
                            searchPlaceholder={langUI === 'bn' ? 'মডেল খুঁজুন (যেমন deepseek, flux, claude)...' : 'Search model (e.g. deepseek, flux, claude)...'}
                            options={primModels.map((m) => ({
                              value: m.id,
                              label: m.label,
                              sublabel: m.sublabel,
                              badge: m.price || undefined,
                            }))}
                          />
                          <input
                            value={route.primary_model}
                            onChange={(e) => updateRoleRouting(activeAgentMeta.roleId, { primary_model: e.target.value })}
                            placeholder="Or paste exact model slug (e.g. anthropic/claude-sonnet-4)"
                            className="w-full rounded-lg border border-slate-800 bg-[#10141F] px-2.5 py-1 font-mono text-[10.5px] text-slate-300 focus:border-[#C8FF00] focus:outline-none"
                          />
                        </div>
                      ) : (
                        <select
                          value={route.primary_model || primModels[0]?.id || ''}
                          onChange={(e) => updateRoleRouting(activeAgentMeta.roleId, { primary_model: e.target.value })}
                          className="w-full rounded-xl border border-slate-800 bg-[#10141F] px-3 py-2 text-xs font-semibold text-white focus:border-[#C8FF00] focus:outline-none"
                        >
                          {primModels.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>

                  {/* Row 2: Fallback / Backup Credential + Fallback Model */}
                  {route.primary_cred !== 'local' && (
                    <div className="grid grid-cols-1 gap-3 border-t border-slate-800/80 pt-3 md:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-sky-400">
                          {langUI === 'bn'
                            ? '২. ফেইল হলে বিকল্প ক্রেডেনশিয়াল / লোকাল টুল'
                            : '2. On Failure Fallback Credential / Local Tool'}
                        </label>
                        <select
                          value={route.fallback_cred}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            const ms = getModelsForCred(nextId, cap);
                            updateRoleRouting(activeAgentMeta.roleId, {
                              fallback_cred: nextId,
                              fallback_model: ms[0]?.id || '',
                            });
                          }}
                          className="w-full rounded-xl border border-slate-800 bg-[#10141F] px-3 py-2 text-xs font-semibold text-white focus:border-[#C8FF00] focus:outline-none"
                        >
                          <option value="local">
                            {langUI === 'bn' ? activeAgentMeta.localLabelBn : activeAgentMeta.localLabelEn}
                          </option>
                          {capableCreds.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({catalog[c.provider_type]?.name || c.provider_type})
                            </option>
                          ))}
                          <option value="none">
                            {langUI === 'bn' ? 'কোনো বিকল্প ক্লাউড নয়' : 'No secondary cloud backup'}
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-sky-400">
                          {langUI === 'bn' ? '২. ব্যাকআপ মডেল' : '2. Fallback Model'}
                        </label>
                        {!fbCredObj ? (
                          <div className="flex h-[38px] items-center rounded-xl border border-slate-800 bg-[#080B12] px-3 text-xs font-medium text-slate-300">
                            {route.fallback_cred === 'local'
                              ? langUI === 'bn'
                                ? activeAgentMeta.localLabelBn
                                : activeAgentMeta.localLabelEn
                              : langUI === 'bn'
                              ? 'লোকাল সেফটি নেট ব্যবহার করবে'
                              : 'Uses Local Safety Net if enabled'}
                          </div>
                        ) : fbSupportsCustomModel ? (
                          <Select2
                            allowClear={false}
                            value={route.fallback_model || fbModels[0]?.id || ''}
                            onChange={(v) => updateRoleRouting(activeAgentMeta.roleId, { fallback_model: v })}
                            placeholder={langUI === 'bn' ? 'ব্যাকআপ মডেল সার্চ করুন...' : 'Search backup model...'}
                            searchPlaceholder={langUI === 'bn' ? 'মডেল খুঁজুন...' : 'Search model...'}
                            options={fbModels.map((m) => ({
                              value: m.id,
                              label: m.label,
                              sublabel: m.sublabel,
                              badge: m.price || undefined,
                            }))}
                          />
                        ) : (
                          <select
                            value={route.fallback_model || fbModels[0]?.id || ''}
                            onChange={(e) => updateRoleRouting(activeAgentMeta.roleId, { fallback_model: e.target.value })}
                            className="w-full rounded-xl border border-slate-800 bg-[#10141F] px-3 py-2 text-xs font-semibold text-white focus:border-[#C8FF00] focus:outline-none"
                          >
                            {fbModels.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.label}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Row 3: Local Safety Net Toggle */}
                  {route.primary_cred !== 'local' && route.fallback_cred !== 'local' && (
                    <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#10141F] px-3 py-2 text-[11px] text-slate-300 cursor-pointer">
                      <span>
                        {langUI === 'bn'
                          ? `সব ক্লাউড মডেল ফেইল করলে অটোমেটিক ${activeAgentMeta.localLabelBn} চালু করুন`
                          : `Auto-fallback to ${activeAgentMeta.localLabelEn} if all cloud models fail`}
                      </span>
                      <input
                        type="checkbox"
                        checked={route.use_local_fallback}
                        onChange={(e) => updateRoleRouting(activeAgentMeta.roleId, { use_local_fallback: e.target.checked })}
                        className="h-4 w-4 accent-[#C8FF00]"
                      />
                    </label>
                  )}

                  {capableCreds.length === 0 && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-300">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        {langUI === 'bn'
                          ? `এই কাজের (${CAP_LABEL[cap].bn}) উপযোগী কোনো ক্লাউড Key এখনো কানেক্ট করা হয়নি — এখন ফ্রি লোকাল ইঞ্জিন কাজ করছে।`
                          : `No cloud credential with ${CAP_LABEL[cap].en} capability is connected yet — running free on the built-in local tool.`}
                      </span>
                    </div>
                  )}
                </div>

                {/* System Prompt Editor (for LLM & Visual Agents) */}
                {activeAgentMeta.promptKey ? (
                  <>
                    <textarea
                      rows={5}
                      value={form[activeAgentMeta.promptKey] || ''}
                      onChange={(e) => onChange(activeAgentMeta.promptKey!, e.target.value)}
                      placeholder="Write custom system instructions for this AI agent..."
                      className="w-full rounded-xl border border-slate-800 bg-[#080B12] p-3.5 font-mono text-xs leading-relaxed text-white focus:border-[#C8FF00] focus:outline-none"
                    />
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1.5">
                        <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                        <span>
                          {langUI === 'bn'
                            ? 'অ্যাক্টিভ স্কিলস এবং নলেজ সোর্স অটোমেটিক এই প্রম্পটের সাথে যুক্ত হয়ে যাবে।'
                            : 'Active Skills & enabled Knowledge Sources are automatically injected alongside this System Prompt.'}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono">{(form[activeAgentMeta.promptKey] || '').length} chars</span>
                    </div>
                  </>
                ) : (() => {
                  // Dynamically match Voiceover Agent's selected Primary Credential (ElevenLabs / OpenAI / Built-in Free)!
                  const effVoiceEngine =
                    primCredObj?.provider_type === 'elevenlabs'
                      ? 'elevenlabs'
                      : primCredObj?.provider_type === 'openai'
                      ? 'openai_tts'
                      : route.primary_cred === 'local'
                      ? 'edge_tts'
                      : form.tts_provider || 'edge_tts';

                  const edgeEn = ttsVoices?.edge_tts?.en || [
                    { id: 'en-GB-RyanNeural', label: 'Ryan — Male (UK Creator · Rec)' },
                    { id: 'en-US-AndrewNeural', label: 'Andrew — Male (US Warm)' },
                    { id: 'en-US-AvaNeural', label: 'Ava — Female (US Natural)' },
                    { id: 'en-US-AriaNeural', label: 'Aria — Female (US Expressive)' },
                  ];
                  const edgeBn = ttsVoices?.edge_tts?.bn || [
                    { id: 'bn-BD-PradeepNeural', label: 'Pradeep — Male (বাংলাদেশ · Rec)' },
                    { id: 'bn-BD-NabanitaNeural', label: 'Nabanita — Female (বাংলাদেশ)' },
                    { id: 'bn-IN-BashkarNeural', label: 'Bashkar — Male (বাংলা · Kolkata)' },
                  ];
                  const elVoices = ttsVoices?.elevenlabs?.en || [
                    { id: 'pNInz6obpgDQGcFmaJgB', label: 'Adam — Male (Deep Narrator · EN + বাংলা)' },
                    { id: '21m00Tcm4TlvDq8ikWAM', label: 'Rachel — Female (Calm Story · EN + বাংলা)' },
                  ];
                  const oaiVoices = ttsVoices?.openai_tts?.en || [
                    { id: 'onyx', label: 'Onyx — Male (Deep Creator · EN + বাংলা)' },
                    { id: 'nova', label: 'Nova — Female (Energetic · EN + বাংলা)' },
                  ];

                  if (effVoiceEngine === 'elevenlabs') {
                    return (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-400">
                            {langUI === 'bn' ? 'ElevenLabs ইংরেজি ভয়েস (Male / Female)' : 'ElevenLabs English Voice'}
                          </label>
                          <select
                            value={form.elevenlabs_voice_en || form.elevenlabs_voice_id || elVoices[0]?.id}
                            onChange={(e) => {
                              onChange('elevenlabs_voice_en', e.target.value);
                              onChange('elevenlabs_voice_id', e.target.value);
                            }}
                            className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                          >
                            {elVoices.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-400">
                            {langUI === 'bn' ? 'ElevenLabs বাংলা ভয়েস (Male / Female)' : 'ElevenLabs Bengali Voice (বাংলা)'}
                          </label>
                          <select
                            value={form.elevenlabs_voice_bn || form.elevenlabs_voice_id || elVoices[0]?.id}
                            onChange={(e) => onChange('elevenlabs_voice_bn', e.target.value)}
                            className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                          >
                            {elVoices.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    );
                  }

                  if (effVoiceEngine === 'openai_tts') {
                    return (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-400">
                            {langUI === 'bn' ? 'OpenAI ইংরেজি ভয়েস (Male / Female)' : 'OpenAI English Voice'}
                          </label>
                          <select
                            value={form.openai_voice_en || 'onyx'}
                            onChange={(e) => onChange('openai_voice_en', e.target.value)}
                            className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                          >
                            {oaiVoices.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-400">
                            {langUI === 'bn' ? 'OpenAI বাংলা ভয়েস (Male / Female)' : 'OpenAI Bengali Voice (বাংলা)'}
                          </label>
                          <select
                            value={form.openai_voice_bn || 'nova'}
                            onChange={(e) => onChange('openai_voice_bn', e.target.value)}
                            className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                          >
                            {oaiVoices.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-slate-400">
                          {langUI === 'bn' ? 'ফ্রি ইংরেজি ভয়েস (Male / Female)' : 'Free English Voice'}
                        </label>
                        <select
                          value={form.edge_voice_en || 'en-GB-RyanNeural'}
                          onChange={(e) => onChange('edge_voice_en', e.target.value)}
                          className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                        >
                          {edgeEn.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-slate-400">
                          {langUI === 'bn' ? 'ফ্রি বাংলা ভয়েস (Male / Female)' : 'Free Bengali Voice (বাংলা)'}
                        </label>
                        <select
                          value={form.edge_voice_bn || 'bn-BD-PradeepNeural'}
                          onChange={(e) => onChange('edge_voice_bn', e.target.value)}
                          className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                        >
                          {edgeBn.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-slate-400">
                          {langUI === 'bn' ? 'কথার গতি (Speed)' : 'Voice Pacing Rate'}
                        </label>
                        <select
                          value={form.tts_speech_rate || '+4%'}
                          onChange={(e) => onChange('tts_speech_rate', e.target.value)}
                          className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                        >
                          <option value="-5%">Calm (-5%)</option>
                          <option value="+0%">Normal (0%)</option>
                          <option value="+4%">Punchy (+4% · Rec)</option>
                          <option value="+10%">Fast (+10%)</option>
                        </select>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};

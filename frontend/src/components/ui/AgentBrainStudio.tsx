import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Cpu,
  Database,
  FileText,
  Globe,
  Layers,
  Lightbulb,
  Palette,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { SettingItem } from '../../types';

interface SkillEntry {
  id: string;
  name: string;
  enabled: boolean;
  instruction: string;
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
  langUI: 'en' | 'bn';
  onChange: (key: string, value: string) => void;
}

const AGENT_PROMPTS: Array<{
  key: string;
  roleId: 'script' | 'factcheck' | 'visual' | 'analytics';
  providerKey: string;
  modelKey: string;
  isVisual?: boolean;
  label: string;
  bnLabel: string;
  role: string;
  bnRole: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: 'agent_prompt_script',
    roleId: 'script',
    providerKey: 'agent_provider_script',
    modelKey: 'agent_model_script',
    label: 'Script & Hook Agent',
    bnLabel: 'স্ক্রিপ্ট ও হুক এজেন্ট',
    role: 'Writes the 2-second hook, spoken scenes, cover headline & social captions',
    bnRole: '২-সেকেন্ড হুক, দৃশ্যভিত্তিক ভয়েসওভার স্ক্রিপ্ট, কভার টেক্সট ও ক্যাপশন লেখে',
    icon: FileText,
  },
  {
    key: 'agent_prompt_factcheck',
    roleId: 'factcheck',
    providerKey: 'agent_provider_factcheck',
    modelKey: 'agent_model_factcheck',
    label: 'Fact-Check QA Agent',
    bnLabel: 'ফ্যাক্ট-চেক QA এজেন্ট',
    role: 'Verifies numbers & claims against your Knowledge Sources before rendering',
    bnRole: 'রেন্ডারের আগে প্রতিটি তথ্য আপনার Knowledge Sources অনুযায়ী যাচাই ও সংশোধন করে',
    icon: ShieldCheck,
  },
  {
    key: 'agent_prompt_visual',
    roleId: 'visual',
    providerKey: 'agent_provider_visual',
    modelKey: 'agent_model_visual',
    isVisual: true,
    label: 'Visual & Cover Agent',
    bnLabel: 'ভিজুয়াল ও কভার এজেন্ট',
    role: 'Directs 9:16 scene visuals, art style & thumbnail composition',
    bnRole: '৯:১৬ সিন ভিজুয়াল, আর্ট ডিরেকশন ও কভার থাম্বনেইল স্টাইল নিয়ন্ত্রণ করে',
    icon: Palette,
  },
  {
    key: 'agent_prompt_analytics',
    roleId: 'analytics',
    providerKey: 'agent_provider_analytics',
    modelKey: 'agent_model_analytics',
    label: 'Growth Coach Agent',
    bnLabel: 'গ্রোথ ও এনালিটিক্স এজেন্ট',
    role: 'Extracts weekly lessons & 3 A/B hooks from views, saves & shares',
    bnRole: 'ভিউ, সেভ ও শেয়ার বিশ্লেষণ করে নতুন লেসন ও ৩টি A/B হুক তৈরি করে',
    icon: TrendingUp,
  },
];

const LLM_PROVIDER_MODELS: Record<string, Array<{ id: string; label: string }>> = {
  claude: [
    { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4 (Recommended)' },
    { id: 'claude-3-7-sonnet-latest', label: 'Claude 3.7 Sonnet' },
    { id: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku (Fast & Cheap)' },
  ],
  gemini: [
    { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Free Tier · Rec)' },
    { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash (Balanced)' },
    { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash' },
    { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite' },
  ],
  openai: [
    { id: 'gpt-4o-mini', label: 'GPT-4o Mini (Fast & Affordable)' },
    { id: 'gpt-4o', label: 'GPT-4o (Flagship)' },
    { id: 'o4-mini', label: 'o4-mini (Reasoning)' },
  ],
};

const VISUAL_PROVIDER_MODELS: Record<string, Array<{ id: string; label: string }>> = {
  motion_cards: [{ id: 'procedural-hd', label: 'Built-in HD Vector Motion Cards (Free)' }],
  gemini_imagen: [{ id: 'imagen-3.0-generate-002', label: 'Google Imagen 3 (gemini_api_key)' }],
  openai_image: [
    { id: 'gpt-image-1', label: 'OpenAI GPT-Image-1 (Best)' },
    { id: 'dall-e-3', label: 'OpenAI DALL-E 3' },
  ],
};

function shortProviderLabel(prov: string): string {
  switch (prov) {
    case 'claude':
      return 'Claude';
    case 'gemini':
      return 'Gemini';
    case 'openai':
      return 'OpenAI';
    case 'gemini_imagen':
      return 'Imagen';
    case 'openai_image':
      return 'OpenAI Art';
    case 'motion_cards':
      return 'Motion HD';
    default:
      return 'Auto';
  }
}

export const AgentBrainStudio: React.FC<Props> = ({ form, metaByKey, langUI, onChange }) => {
  const [section, setSection] = useState<'skills' | 'sources' | 'prompts'>('skills');
  const [activeAgentKey, setActiveAgentKey] = useState<string>('agent_prompt_script');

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

  const activeAgentMeta = AGENT_PROMPTS.find((a) => a.key === activeAgentKey) || AGENT_PROMPTS[0];
  const activeCountSkills = skills.filter((s) => s.enabled).length;
  const activeCountSources = sources.filter((s) => s.enabled).length;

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
                ? 'ডায়নামিক AI এজেন্ট স্কিল, সোর্স ও সিস্টেম প্রম্পট স্টুডিও'
                : 'Dynamic AI Agent Skills, Knowledge Sources & System Prompts'}
            </h2>
            <p className="text-[11px] text-slate-400">
              {langUI === 'bn'
                ? 'ডিফল্ট স্ট্যান্ডার্ড প্রম্পট ও স্কিল চালু আছে — আপনি যেকোনো এজেন্টের নিয়ম, স্কিল বা ব্র্যান্ড সোর্স কাস্টমাইজ করতে পারবেন (সেভ করতে উপরে Save চাপুন)।'
                : 'Standard best-practice prompts & skills are active by default — customize any agent, add modular skills, or attach your own brand sources.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-[#0A0D14] p-1">
          {[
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
            {
              id: 'prompts' as const,
              label: langUI === 'bn' ? 'এজেন্ট মডেল ও প্রম্পট (৪)' : 'Agent Models & Prompts (4)',
              icon: BookOpen,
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

        {/* ================= 3. PER-AGENT MODEL ROUTING & SYSTEM PROMPT EDITOR ================= */}
        {section === 'prompts' && (() => {
          const hasClaude = Boolean(metaByKey.anthropic_api_key?.configured || form.anthropic_api_key?.trim());
          const hasGemini = Boolean(metaByKey.gemini_api_key?.configured || form.gemini_api_key?.trim());
          const hasOpenAI = Boolean(metaByKey.openai_api_key?.configured || form.openai_api_key?.trim());

          const currentProv = (form[activeAgentMeta.providerKey] || 'auto').trim() || 'auto';
          const currentModel = (form[activeAgentMeta.modelKey] || '').trim();
          const modelList = activeAgentMeta.isVisual
            ? VISUAL_PROVIDER_MODELS[currentProv] || []
            : LLM_PROVIDER_MODELS[currentProv] || [];

          const isProviderKeyMissing =
            (currentProv === 'claude' && !hasClaude) ||
            ((currentProv === 'gemini' || currentProv === 'gemini_imagen') && !hasGemini) ||
            ((currentProv === 'openai' || currentProv === 'openai_image') && !hasOpenAI);

          return (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {AGENT_PROMPTS.map((ag) => {
                  const Icon = ag.icon;
                  const active = activeAgentKey === ag.key;
                  const assignedProv = (form[ag.providerKey] || 'auto').trim() || 'auto';
                  return (
                    <button
                      key={ag.key}
                      type="button"
                      onClick={() => setActiveAgentKey(ag.key)}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                        active
                          ? 'border-[#C8FF00] bg-[#C8FF00]/15 text-[#C8FF00]'
                          : 'border-slate-800 bg-[#0A0D14] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{langUI === 'bn' ? ag.bnLabel : ag.label}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-extrabold uppercase ${
                          assignedProv !== 'auto'
                            ? 'bg-sky-500/20 text-sky-400'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {shortProviderLabel(assignedProv)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                      <span>{langUI === 'bn' ? activeAgentMeta.bnLabel : activeAgentMeta.label}</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        {langUI === 'bn' ? 'লাইভ কনফিগার' : 'Live Agent'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {langUI === 'bn' ? activeAgentMeta.bnRole : activeAgentMeta.role}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const def = metaByKey[activeAgentKey]?.default_value;
                      if (def) onChange(activeAgentKey, def);
                      onChange(activeAgentMeta.providerKey, 'auto');
                      onChange(activeAgentMeta.modelKey, '');
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-[11px] font-bold text-slate-300 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {langUI === 'bn' ? 'স্ট্যান্ডার্ড রিস্টোর' : 'Restore Standard'}
                  </button>
                </div>

                {/* n8n-Style Per-Agent Company & Model Selector */}
                <div className="rounded-xl border border-slate-800 bg-[#080B12] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-white">
                      <Sliders className="h-3.5 w-3.5 text-[#C8FF00]" />
                      {langUI === 'bn'
                        ? 'এই এজেন্টের জন্য কোম্পানি ও মডেল বাছাই করুন (n8n-স্টাইল)'
                        : 'Agent Model & Company Assignment (n8n-Style)'}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {currentProv === 'auto'
                        ? langUI === 'bn'
                          ? 'গ্লোবাল ডিফল্ট ফলো করছে'
                          : 'Following Global Primary'
                        : `${shortProviderLabel(currentProv)}${currentModel ? ` · ${currentModel}` : ''}`}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {langUI === 'bn' ? 'কোম্পানি / প্রোভাইডার' : 'AI Company / Provider'}
                      </label>
                      <select
                        value={currentProv}
                        onChange={(e) => {
                          const nextProv = e.target.value;
                          onChange(activeAgentMeta.providerKey, nextProv);
                          const defaults = activeAgentMeta.isVisual
                            ? VISUAL_PROVIDER_MODELS[nextProv]
                            : LLM_PROVIDER_MODELS[nextProv];
                          onChange(activeAgentMeta.modelKey, nextProv === 'auto' ? '' : defaults?.[0]?.id || '');
                        }}
                        className="w-full rounded-xl border border-slate-800 bg-[#10141F] px-3 py-2 text-xs font-semibold text-white focus:border-[#C8FF00] focus:outline-none"
                      >
                        {activeAgentMeta.isVisual ? (
                          <>
                            <option value="auto">
                              {langUI === 'bn' ? 'অটো (ডিফল্ট ভিডিও ইঞ্জিন)' : 'Auto (Follow Default Video Engine)'}
                            </option>
                            <option value="motion_cards">
                              Built-in HD Motion Cards (Free · Always Ready)
                            </option>
                            <option value="gemini_imagen">
                              Google Gemini Imagen ({hasGemini ? 'Connected' : 'API Key Not Set'})
                            </option>
                            <option value="openai_image">
                              OpenAI Image Art ({hasOpenAI ? 'Connected' : 'API Key Not Set'})
                            </option>
                          </>
                        ) : (
                          <>
                            <option value="auto">
                              {langUI === 'bn' ? 'অটো (ডিফল্ট প্রাইমারি ব্রেন)' : 'Auto (Follow Primary Brain)'}
                            </option>
                            <option value="claude">
                              Anthropic Claude ({hasClaude ? 'Connected' : 'API Key Not Set'})
                            </option>
                            <option value="gemini">
                              Google Gemini ({hasGemini ? 'Connected' : 'API Key Not Set'})
                            </option>
                            <option value="openai">
                              OpenAI GPT ({hasOpenAI ? 'Connected' : 'API Key Not Set'})
                            </option>
                          </>
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {langUI === 'bn' ? 'নির্দিষ্ট মডেল' : 'Specific Model'}
                      </label>
                      {currentProv === 'auto' ? (
                        <div className="flex h-[34px] items-center rounded-xl border border-slate-800/80 bg-[#10141F]/60 px-3 text-xs text-slate-400">
                          {langUI === 'bn'
                            ? 'অটোমেটিক কানেক্টেড সেরা মডেল চলবে'
                            : 'Uses active primary provider model automatically'}
                        </div>
                      ) : (
                        <select
                          value={currentModel || modelList[0]?.id || ''}
                          onChange={(e) => onChange(activeAgentMeta.modelKey, e.target.value)}
                          className="w-full rounded-xl border border-slate-800 bg-[#10141F] px-3 py-2 text-xs font-semibold text-white focus:border-[#C8FF00] focus:outline-none"
                        >
                          {modelList.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>

                  {isProviderKeyMissing && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-300">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        {langUI === 'bn'
                          ? 'এই কোম্পানির API Key এখনো "AI ও ভয়েস মডেল" ট্যাবে যুক্ত করা হয়নি — কী না বসানো পর্যন্ত অটোমেটিক আপনার কানেক্টেড ব্যাকআপ মডেল কাজ করবে।'
                          : 'API key for this provider is not connected yet in AI & Voice Models — ReelForge will safely auto-fallback to your active connected provider until you add it.'}
                      </span>
                    </div>
                  )}
                </div>

                <textarea
                  rows={5}
                  value={form[activeAgentKey] || ''}
                  onChange={(e) => onChange(activeAgentKey, e.target.value)}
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
                  <span className="shrink-0 font-mono">{(form[activeAgentKey] || '').length} chars</span>
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Loader2,
  Mic,
  Plus,
  ShieldCheck,
  Trash2,
  XCircle,
  Zap,
} from 'lucide-react';
import { api } from '../../api';
import type { AgentRoleRouting, DynamicAiCredential, ProviderCatalogEntry, TtsVoicesCatalog } from '../../types';
import { DetailModal } from './DetailModal';
import { useSwal } from './SweetAlert';

interface Props {
  credentials: DynamicAiCredential[];
  catalog: Record<string, ProviderCatalogEntry>;
  ttsVoices?: TtsVoicesCatalog | null;
  routingJson: string;
  langUI: 'en' | 'bn';
  onChanged: () => void;
  onJumpToAgents?: () => void;
}

const CAPABILITY_BADGE: Record<'text' | 'image' | 'voice', { label: string; bn: string; icon: React.ComponentType<{ className?: string }>; cls: string }> = {
  text: {
    label: 'Text LLM',
    bn: 'স্ক্রিপ্ট ও QA',
    icon: FileText,
    cls: 'border-sky-500/35 bg-sky-500/10 text-sky-400',
  },
  image: {
    label: 'Image Gen',
    bn: 'ভিজুয়াল আর্ট',
    icon: ImageIcon,
    cls: 'border-purple-500/35 bg-purple-500/10 text-purple-400',
  },
  voice: {
    label: 'Voice TTS',
    bn: 'ভয়েসওভার',
    icon: Mic,
    cls: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400',
  },
};

export const DynamicAiVaultPanel: React.FC<Props> = ({
  credentials,
  catalog,
  ttsVoices = null,
  routingJson,
  langUI,
  onChanged,
  onJumpToAgents,
}) => {
  const swal = useSwal();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [providerType, setProviderType] = useState<string>('gemini');
  const [name, setName] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [voiceId, setVoiceId] = useState('pNInz6obpgDQGcFmaJgB');
  const [defaultModel, setDefaultModel] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testBanner, setTestBanner] = useState<{ ok: boolean; msg: string } | null>(null);
  const [testingCardId, setTestingCardId] = useState<string | null>(null);

  const catalogList = useMemo(() => Object.values(catalog), [catalog]);
  const selectedCat = catalog[providerType] || catalogList[0];

  // Count how many agents are currently using each credential (primary or fallback)
  const usageCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    try {
      const parsed = JSON.parse(routingJson || '{}') as Record<string, AgentRoleRouting>;
      Object.values(parsed).forEach((r) => {
        if (r?.primary_cred && r.primary_cred !== 'auto' && r.primary_cred !== 'local') {
          map[r.primary_cred] = (map[r.primary_cred] || 0) + 1;
        }
        if (r?.fallback_cred && r.fallback_cred !== 'local' && r.fallback_cred !== 'none') {
          map[r.fallback_cred] = (map[r.fallback_cred] || 0) + 1;
        }
      });
    } catch {
      // ignore
    }
    return map;
  }, [routingJson]);

  const openAddModal = (preselectType = 'gemini') => {
    const cat = catalog[preselectType] || catalogList[0];
    setEditingId(undefined);
    setProviderType(preselectType);
    setName(cat?.name || 'AI Connection');
    setApiKey('');
    setBaseUrl(cat?.default_base_url || '');
    setVoiceId('pNInz6obpgDQGcFmaJgB');
    const firstCap = cat?.capabilities?.[0];
    const firstModel = firstCap ? cat?.models?.[firstCap]?.[0]?.id || '' : '';
    setDefaultModel(firstModel);
    setShowKey(false);
    setTestBanner(null);
    setModalOpen(true);
  };

  const openEditModal = (cred: DynamicAiCredential) => {
    setEditingId(cred.id);
    setProviderType(cred.provider_type);
    setName(cred.name);
    setApiKey('');
    setBaseUrl(cred.base_url || catalog[cred.provider_type]?.default_base_url || '');
    setVoiceId(cred.voice_id || 'pNInz6obpgDQGcFmaJgB');
    setDefaultModel(cred.default_model || '');
    setShowKey(false);
    setTestBanner(null);
    setModalOpen(true);
  };

  const handleProviderChange = (nextType: string) => {
    setProviderType(nextType);
    const cat = catalog[nextType];
    if (!editingId && cat) {
      setName(cat.name);
    }
    setBaseUrl(cat?.default_base_url || '');
    const firstCap = cat?.capabilities?.[0];
    setDefaultModel(firstCap ? cat?.models?.[firstCap]?.[0]?.id || '' : '');
    setTestBanner(null);
  };

  const handleTestModal = async () => {
    setTesting(true);
    setTestBanner(null);
    try {
      const res = await api.testAiCredential({
        id: editingId,
        name: name.trim() || selectedCat?.name || providerType,
        provider_type: providerType,
        api_key: apiKey.trim(),
        base_url: baseUrl.trim(),
        voice_id: voiceId.trim(),
        default_model: defaultModel.trim(),
      });
      setTestBanner({ ok: res.ok, msg: res.message });
    } catch (err) {
      setTestBanner({ ok: false, msg: err instanceof Error ? err.message : 'Test failed' });
    } finally {
      setTesting(false);
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setTestBanner(null);
    try {
      await api.saveAiCredential({
        id: editingId,
        name: name.trim() || selectedCat?.name || providerType,
        provider_type: providerType,
        api_key: apiKey.trim(),
        base_url: baseUrl.trim(),
        voice_id: voiceId.trim(),
        default_model: defaultModel.trim(),
        enabled: true,
      });
      swal.toast(
        langUI === 'bn' ? 'AI ক্রেডেনশিয়াল ভেরিফাই হয়ে সেভ হয়েছে' : 'AI credential verified and saved',
        'success'
      );
      setModalOpen(false);
      onChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save failed';
      setTestBanner({ ok: false, msg });
      swal.toast(msg, 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleCardTest = async (cred: DynamicAiCredential) => {
    setTestingCardId(cred.id);
    try {
      const res = await api.testAiCredential({
        id: cred.id,
        name: cred.name,
        provider_type: cred.provider_type,
        api_key: '',
        base_url: cred.base_url,
        default_model: cred.default_model,
      });
      swal.toast(res.message, res.ok ? 'success' : 'danger');
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Test failed', 'danger');
    } finally {
      setTestingCardId(null);
    }
  };

  const handleDelete = async (cred: DynamicAiCredential) => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'ক্রেডেনশিয়াল মুছে ফেলবেন?' : 'Delete AI Credential?',
      text:
        langUI === 'bn'
          ? `"${cred.name}" মুছে ফেললে যে এজেন্টগুলো এটি ব্যবহার করছে সেগুলো অটোমেটিক ব্যাকআপ/লোকাল মোডে চলে যাবে।`
          : `Removing "${cred.name}" will safely fall back any assigned agents to their backup or local engine.`,
      variant: 'danger',
      confirmText: langUI === 'bn' ? 'ডিলিট করুন' : 'Delete',
    });
    if (!ok) return;
    try {
      await api.deleteAiCredential(cred.id);
      swal.toast(langUI === 'bn' ? 'ক্রেডেনশিয়াল রিমুভ হয়েছে' : 'Credential removed', 'info');
      onChanged();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Delete failed', 'danger');
    }
  };

  const primaryModels = useMemo(() => {
    if (!selectedCat?.models) return [];
    const cap = selectedCat.capabilities[0];
    return (cap ? selectedCat.models[cap] : []) || [];
  }, [selectedCat]);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C8FF00]/15 text-[#C8FF00]">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-white">
                {langUI === 'bn'
                  ? 'ডায়নামিক AI ক্রেডেনশিয়াল ভল্ট'
                  : 'Dynamic AI Credentials Vault'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {langUI === 'bn'
                  ? 'যেকোনো ১টি API Key কানেক্ট করে একাধিক এজেন্টে ব্যবহার করুন, অথবা ব্যাকআপ/ফেইলওভারের জন্য একাধিক প্রোভাইডার যুক্ত করুন।'
                  : 'Connect 1 API key and reuse it across multiple agents, or add multiple providers for automatic failover.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onJumpToAgents && (
              <button
                type="button"
                onClick={onJumpToAgents}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0A0D14] px-3 text-xs font-bold text-slate-200 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
              >
                <Layers className="h-3.5 w-3.5" />
                <span>{langUI === 'bn' ? 'এজেন্ট অ্যাসাইন ও ফেইলব্যাক' : 'Assign Agents & Fallbacks'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openAddModal('gemini')}
              className="glow-lime inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{langUI === 'bn' ? 'নতুন ক্রেডেনশিয়াল যুক্ত করুন' : 'Add AI Credential'}</span>
            </button>
          </div>
        </div>

        {/* Connected Credentials Grid */}
        {credentials.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-700 bg-[#0A0D14] px-5 py-8 text-center space-y-2">
            <Cpu className="mx-auto h-7 w-7 text-slate-500" />
            <div className="text-xs font-bold text-white">
              {langUI === 'bn'
                ? 'এখনো কোনো ক্লাউড AI ক্রেডেনশিয়াল যুক্ত করা হয়নি (ফ্রি লোকাল ইঞ্জিন চালু আছে)'
                : 'No cloud AI credentials connected yet (Built-in Free Local Engine is active)'}
            </div>
            <p className="text-[11px] text-slate-400">
              {langUI === 'bn'
                ? 'শুরু করতে যেকোনো ১টি প্রোভাইডার (যেমন Google Gemini বা OpenRouter) যুক্ত করুন।'
                : 'Click "Add AI Credential" to connect any provider — 1 key can power all your agents.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {credentials.map((cred) => {
              const cat = catalog[cred.provider_type];
              const usedBy = usageCountMap[cred.id] || 0;
              return (
                <div
                  key={cred.id}
                  className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-3 transition hover:border-slate-700"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-extrabold text-white">{cred.name}</span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" />
                          {langUI === 'bn' ? 'কানেক্টেড' : 'Connected'}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                        <span>{cat?.name || cred.provider_type}</span>
                        {cred.default_model && (
                          <span className="rounded bg-[#10141F] px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                            {cred.default_model}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={testingCardId === cred.id}
                        onClick={() => handleCardTest(cred)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-[#10141F] px-2.5 text-[11px] font-bold text-slate-200 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
                        title="Live test connection"
                      >
                        {testingCardId === cred.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Zap className="h-3 w-3 text-[#C8FF00]" />
                        )}
                        <span>{langUI === 'bn' ? 'টেস্ট' : 'Test'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(cred)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-[#10141F] text-slate-300 hover:text-white cursor-pointer"
                        title="Edit credential"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(cred)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                        title="Delete credential"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Capability Pills + Agent Reuse Count */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {cred.capabilities.map((cap) => {
                        const meta = CAPABILITY_BADGE[cap];
                        const Icon = meta.icon;
                        return (
                          <span
                            key={cap}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${meta.cls}`}
                          >
                            <Icon className="h-3 w-3" />
                            <span>{langUI === 'bn' ? meta.bn : meta.label}</span>
                          </span>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2 text-[10px]">
                      <span className="font-mono text-slate-500">{cred.api_key || 'Local Endpoint'}</span>
                      <span className="rounded-md border border-slate-800 bg-[#10141F] px-2 py-0.5 font-bold text-slate-300">
                        {usedBy > 0
                          ? langUI === 'bn'
                            ? `${usedBy}টি এজেন্টে ব্যবহৃত`
                            : `Used by ${usedBy} Agent${usedBy > 1 ? 's' : ''}`
                          : langUI === 'bn'
                          ? 'অটো-পুলে রেডি'
                          : 'Ready in Auto Pool'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick-Connect Any Provider Strip (100% Dynamic — No Hardcoded Brand Lock-in) */}
      <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
              {langUI === 'bn'
                ? 'দ্রুত নতুন প্রোভাইডার যুক্ত করুন (১টি Key দিয়েই একাধিক এজেন্ট চালান)'
                : 'Supported Dynamic Providers (Connect Any 1 Key or Mix Multiple)'}
            </h3>
            <p className="text-[11px] text-slate-400">
              {langUI === 'bn'
                ? 'প্রয়োজন অনুযায়ী যেকোনো কোম্পানি, OpenRouter (অল-ইন-ওয়ান), অথবা নিজস্ব লোকাল Ollama যুক্ত করতে পারেন।'
                : 'Add any cloud provider, OpenRouter (1 key for 200+ models), or self-hosted Ollama / vLLM endpoint.'}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold text-emerald-400">
            <ShieldCheck className="h-3 w-3" />
            {langUI === 'bn' ? 'সক্ষমতা অনুযায়ী অটো-ফিল্টার' : 'Capability-Filtered per Agent'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {catalogList.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => openAddModal(cat.id)}
              className="group flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0A0D14] p-3 text-left transition hover:border-[#C8FF00]/60 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-white group-hover:text-[#C8FF00]">{cat.name}</span>
                <Plus className="h-3.5 w-3.5 shrink-0 text-slate-500 group-hover:text-[#C8FF00]" />
              </div>
              <p className="mt-1 line-clamp-2 text-[10px] text-slate-400">{cat.tagline}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {cat.capabilities.map((cap) => (
                  <span
                    key={cap}
                    className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${CAPABILITY_BADGE[cap].cls}`}
                  >
                    {CAPABILITY_BADGE[cap].label}
                  </span>
                ))}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Add / Edit Dynamic Credential Modal */}
      <DetailModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-lg"
        badge={editingId ? 'EDIT AI CREDENTIAL' : 'NEW AI CREDENTIAL'}
        title={
          editingId
            ? langUI === 'bn'
              ? 'ক্রেডেনশিয়াল আপডেট করুন'
              : 'Edit AI Credential'
            : langUI === 'bn'
            ? 'নতুন AI ক্রেডেনশিয়াল কানেক্ট করুন'
            : 'Connect a Dynamic AI Credential'
        }
        subtitle={
          langUI === 'bn'
            ? 'সেভ করার আগে লাইভ API ভেরিফাই করা হবে — ১টি ক্রেডেনশিয়াল যেকোনো উপযুক্ত এজেন্টে বারবার ব্যবহার করা যাবে।'
            : 'Verified live before saving — reuse this single credential across any capable agents or as a fallback.'
        }
      >
        <form onSubmit={handleSaveModal} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-300">
                {langUI === 'bn' ? 'প্রোভাইডার টাইপ' : 'Provider Type'}
              </label>
              <select
                value={providerType}
                disabled={!!editingId}
                onChange={(e) => handleProviderChange(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                {catalogList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-300">
                {langUI === 'bn' ? 'কানেকশনের নাম' : 'Connection Label'}
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Main Gemini Key / OpenRouter"
                className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              />
            </div>
          </div>

          {/* Strict Capabilities Indicator */}
          {selectedCat && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase text-slate-400">
                  {langUI === 'bn' ? 'যেসব কাজে উপযুক্ত:' : 'Supported Roles:'}
                </span>
                {selectedCat.capabilities.map((cap) => {
                  const meta = CAPABILITY_BADGE[cap];
                  const Icon = meta.icon;
                  return (
                    <span
                      key={cap}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${meta.cls}`}
                    >
                      <Icon className="h-3 w-3" />
                      {langUI === 'bn' ? meta.bn : meta.label}
                    </span>
                  );
                })}
              </div>
              {selectedCat.docs_url && (
                <a
                  href={selectedCat.docs_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-[#C8FF00] hover:underline"
                >
                  <span>{langUI === 'bn' ? 'Key নিন' : 'Get API Key'}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          )}

          {/* API Key Input (Chrome Autofill-Proof) */}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-300">
              {langUI === 'bn' ? 'API Key' : 'API Key'}
              {editingId && (
                <span className="ml-1.5 font-normal text-slate-400">
                  ({langUI === 'bn' ? 'আগের Key রাখতে ফাঁকা রাখুন' : 'leave blank to keep existing key'})
                </span>
              )}
            </label>
            <div className="relative">
              <input
                type="text"
                autoComplete="off"
                spellCheck={false}
                data-lpignore="true"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={selectedCat?.key_placeholder || 'Paste API key...'}
                className={`w-full rounded-xl border border-slate-800 bg-[#0A0D14] py-2.5 pl-3.5 pr-10 font-mono text-xs text-white focus:border-[#C8FF00] focus:outline-none ${
                  !showKey && apiKey ? 'secret-mask-input' : ''
                }`}
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {selectedCat?.supports_base_url && (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-300">
                Base URL (OpenAI-Compatible Endpoint)
              </label>
              <input
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder={selectedCat.default_base_url}
                className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 font-mono text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              />
            </div>
          )}

          {providerType === 'elevenlabs' && (() => {
            const elOpts = ttsVoices?.elevenlabs?.en || [
              { id: 'pNInz6obpgDQGcFmaJgB', label: 'Adam — Male (Deep Narrator · EN + বাংলা)' },
              { id: '21m00Tcm4TlvDq8ikWAM', label: 'Rachel — Female (Calm Story · EN + বাংলা)' },
            ];
            const isListed = elOpts.some((v) => v.id === voiceId);
            return (
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-300">
                  {langUI === 'bn' ? 'ডিফল্ট ElevenLabs ভয়েস (Male / Female)' : 'Default ElevenLabs Voice (Male / Female)'}
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <select
                    value={isListed ? voiceId : '__custom__'}
                    onChange={(e) => {
                      if (e.target.value !== '__custom__') setVoiceId(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs font-semibold text-white"
                  >
                    {elOpts.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                    <option value="__custom__">Custom Voice ID...</option>
                  </select>
                  <input
                    value={voiceId}
                    onChange={(e) => setVoiceId(e.target.value)}
                    placeholder="Voice ID (e.g. pNInz6obpgDQGcFmaJgB)"
                    className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 font-mono text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                  />
                </div>
              </div>
            );
          })()}

          {primaryModels.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-300">
                {langUI === 'bn' ? 'ডিফল্ট মডেল' : 'Default Model'}
              </label>
              <select
                value={defaultModel}
                onChange={(e) => setDefaultModel(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs font-semibold text-white"
              >
                {primaryModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {testBanner && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                testBanner.ok
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
                  : 'border-rose-500/35 bg-rose-500/10 text-rose-400'
              }`}
            >
              {testBanner.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span className="break-words">{testBanner.msg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 pt-3">
            <button
              type="button"
              disabled={testing}
              onClick={handleTestModal}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0A0D14] px-3.5 text-xs font-bold text-slate-200 hover:border-[#C8FF00]/60 cursor-pointer"
            >
              {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5 text-[#C8FF00]" />}
              <span>{langUI === 'bn' ? 'কানেকশন টেস্ট' : 'Test Live'}</span>
            </button>
            <button
              type="submit"
              disabled={saving}
              className="glow-lime inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] disabled:opacity-60 cursor-pointer"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              <span>{langUI === 'bn' ? 'ভেরিফাই ও সেভ করুন' : 'Verify & Save'}</span>
            </button>
          </div>
        </form>
      </DetailModal>
    </div>
  );
};

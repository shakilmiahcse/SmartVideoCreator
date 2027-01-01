import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  GripVertical,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Loader2,
  Mic,
  Plus,
  Power,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Trash2,
  XCircle,
  Zap,
} from 'lucide-react';
import { api } from '../../api';
import type {
  AgentRoleRouting,
  DynamicAiCredential,
  LiveProviderModelItem,
  LiveProviderModelsResponse,
  ProviderCatalogEntry,
  TtsVoicesCatalog,
} from '../../types';
import { DetailModal } from './DetailModal';
import { Select2 } from './Select2';
import { useSwal } from './SweetAlert';

interface Props {
  credentials: DynamicAiCredential[];
  catalog: Record<string, ProviderCatalogEntry>;
  priorities?: { text: string[]; image: string[]; voice: string[] };
  ttsVoices?: TtsVoicesCatalog | null;
  routingJson: string;
  langUI: 'en' | 'bn';
  onChanged: () => void;
  onJumpToAgents?: () => void;
}

const CAPABILITY_BADGE: Record<'text' | 'image' | 'voice', { label: string; bn: string; icon: React.ComponentType<{ className?: string }>; cls: string }> = {
  text: {
    label: 'AI Writer',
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
  priorities,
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
  const [imageModel, setImageModel] = useState('');
  const [voiceModel, setVoiceModel] = useState('');
  const [enabledCaps, setEnabledCaps] = useState<Array<'text' | 'image' | 'voice'>>(['text']);
  const [liveCatalog, setLiveCatalog] = useState<LiveProviderModelsResponse | null>(null);
  const [loadingModels, setLoadingModels] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testBanner, setTestBanner] = useState<{ ok: boolean; msg: string } | null>(null);
  const [testingCardId, setTestingCardId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [freeOnlyFilter, setFreeOnlyFilter] = useState(false);
  const [showCustomSlug, setShowCustomSlug] = useState(false);
  const [priorityOpen, setPriorityOpen] = useState(false);
  const [providersOpen, setProvidersOpen] = useState(false);
  const [localPriorities, setLocalPriorities] = useState<{ text: string[]; image: string[]; voice: string[] }>({
    text: priorities?.text || [],
    image: priorities?.image || [],
    voice: priorities?.voice || [],
  });
  const [dragState, setDragState] = useState<{ cap: 'text' | 'image' | 'voice'; credId: string } | null>(null);
  const [dragOverState, setDragOverState] = useState<{ cap: 'text' | 'image' | 'voice'; credId: string } | null>(null);

  useEffect(() => {
    if (priorities) {
      setLocalPriorities({
        text: priorities.text || [],
        image: priorities.image || [],
        voice: priorities.voice || [],
      });
    }
  }, [priorities]);

  const catalogList = useMemo(() => Object.values(catalog), [catalog]);
  const selectedCat = catalog[providerType] || catalogList[0];

  const loadLiveModels = async (ptype: string, credId?: string, bUrl?: string, force = false) => {
    if (!['openrouter', 'openai', 'groq', 'deepseek', 'openai_compatible'].includes(ptype)) {
      setLiveCatalog(null);
      return;
    }
    setLoadingModels(true);
    try {
      const res = await api.getLiveProviderModels({
        provider_type: ptype,
        cred_id: credId,
        base_url: bUrl,
        force,
      });
      setLiveCatalog(res);
    } catch {
      setLiveCatalog(null);
    } finally {
      setLoadingModels(false);
    }
  };

  useEffect(() => {
    if (!modalOpen) return;
    loadLiveModels(providerType, editingId, baseUrl, false);
  }, [modalOpen, providerType, editingId]);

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
    setDefaultModel(cat?.models?.text?.[0]?.id || (cat?.capabilities?.[0] ? cat?.models?.[cat.capabilities[0]]?.[0]?.id || '' : ''));
    setImageModel(cat?.models?.image?.[0]?.id || '');
    setVoiceModel(cat?.models?.voice?.[0]?.id || '');
    setEnabledCaps(cat?.capabilities ? [...cat.capabilities] : ['text']);
    setLiveCatalog(null);
    setShowKey(false);
    setTestBanner(null);
    setModalOpen(true);
  };

  const openEditModal = (cred: DynamicAiCredential) => {
    const cat = catalog[cred.provider_type];
    setEditingId(cred.id);
    setProviderType(cred.provider_type);
    setName(cred.name);
    setApiKey('');
    setBaseUrl(cred.base_url || cat?.default_base_url || '');
    setVoiceId(cred.voice_id || 'pNInz6obpgDQGcFmaJgB');
    setDefaultModel(cred.default_model || cat?.models?.text?.[0]?.id || '');
    setImageModel(cred.image_model || cat?.models?.image?.[0]?.id || '');
    setVoiceModel(cred.voice_model || cat?.models?.voice?.[0]?.id || '');
    setEnabledCaps(cred.capabilities?.length ? [...cred.capabilities] : cat?.capabilities ? [...cat.capabilities] : ['text']);
    setLiveCatalog(null);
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
    setDefaultModel(cat?.models?.text?.[0]?.id || (cat?.capabilities?.[0] ? cat?.models?.[cat.capabilities[0]]?.[0]?.id || '' : ''));
    setImageModel(cat?.models?.image?.[0]?.id || '');
    setVoiceModel(cat?.models?.voice?.[0]?.id || '');
    setEnabledCaps(cat?.capabilities ? [...cat.capabilities] : ['text']);
    setLiveCatalog(null);
    setTestBanner(null);
  };

  const toggleCapability = (cap: 'text' | 'image' | 'voice') => {
    setEnabledCaps((prev) => {
      if (prev.includes(cap)) {
        if (prev.length <= 1) return prev; // keep at least 1 active role
        return prev.filter((c) => c !== cap);
      }
      return [...prev, cap];
    });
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
        image_model: imageModel.trim(),
        voice_model: voiceModel.trim(),
        enabled_capabilities: enabledCaps,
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

  const handleToggleEnabled = async (cred: DynamicAiCredential) => {
    const nextEnabled = !cred.enabled;
    setTogglingId(cred.id);
    try {
      await api.toggleAiCredential(cred.id, nextEnabled);
      swal.toast(
        nextEnabled
          ? langUI === 'bn'
            ? `"${cred.name}" চালু করা হয়েছে ✓`
            : `"${cred.name}" enabled & active ✓`
          : langUI === 'bn'
          ? `"${cred.name}" সাময়িকভাবে বন্ধ রাখা হয়েছে (Key সুরক্ষিত আছে)`
          : `"${cred.name}" paused (API key safely kept)`,
        nextEnabled ? 'success' : 'info'
      );
      onChanged();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Toggle failed', 'danger');
    } finally {
      setTogglingId(null);
    }
  };

  const commitCapOrder = async (cap: 'text' | 'image' | 'voice', nextIds: string[], label: string) => {
    // Optimistically update UI immediately so rows swap instantaneously!
    setLocalPriorities((prev) => ({ ...prev, [cap]: nextIds }));
    setSavingOrder(true);
    try {
      const res = await api.saveAiCredentialPriority(nextIds, cap);
      if (res.priorities) {
        setLocalPriorities(res.priorities);
      }
      swal.toast(
        langUI === 'bn' ? `${label} প্রায়োরিটি আপডেট হয়েছে ✓` : `${label} priority updated ✓`,
        'success'
      );
      onChanged();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Reorder failed', 'danger');
    } finally {
      setSavingOrder(false);
    }
  };

  const handleMoveCapPriority = async (cap: 'text' | 'image' | 'voice', credId: string, dir: 'up' | 'down') => {
    const chain = activePriorityChains.find((r) => r.cap === cap);
    if (!chain) return;
    const ids = chain.items.map((x) => x.id);
    const idx = ids.indexOf(credId);
    if (idx < 0) return;
    const targetIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= ids.length) return;
    const next = [...ids];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    await commitCapOrder(cap, next, chain.title);
  };

  const handleDropCapPriority = async (cap: 'text' | 'image' | 'voice', targetCredId: string) => {
    setDragOverState(null);
    if (!dragState || dragState.cap !== cap || dragState.credId === targetCredId) {
      setDragState(null);
      return;
    }
    const chain = activePriorityChains.find((r) => r.cap === cap);
    const sourceId = dragState.credId;
    setDragState(null);
    if (!chain) return;
    const ids = chain.items.map((x) => x.id);
    const fromIdx = ids.indexOf(sourceId);
    const toIdx = ids.indexOf(targetCredId);
    if (fromIdx < 0 || toIdx < 0) return;
    const next = [...ids];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    await commitCapOrder(cap, next, chain.title);
  };

  const modelsForCap = (cap: 'text' | 'image' | 'voice'): LiveProviderModelItem[] => {
    const live = liveCatalog?.models?.[cap];
    const base: LiveProviderModelItem[] =
      live && live.length > 0
        ? live
        : (selectedCat?.models?.[cap] || []).map((m) => ({
            id: m.id,
            label: m.label,
            sublabel: m.id,
            price: undefined,
            is_free: false,
          }));
    if (freeOnlyFilter && live && live.length > 0) {
      const onlyFree = base.filter((m) => m.is_free || (m.price || '').toUpperCase() === 'FREE' || m.id.endsWith(':free'));
      if (onlyFree.length > 0) return onlyFree;
    }
    return base;
  };

  const textModelsList = useMemo(() => modelsForCap('text'), [liveCatalog, selectedCat, freeOnlyFilter]);
  const imageModelsList = useMemo(() => modelsForCap('image'), [liveCatalog, selectedCat, freeOnlyFilter]);
  const voiceModelsList = useMemo(() => modelsForCap('voice'), [liveCatalog, selectedCat, freeOnlyFilter]);
  const freeTextCount = useMemo(
    () =>
      (liveCatalog?.models?.text || []).filter(
        (m) => m.is_free || (m.price || '').toUpperCase() === 'FREE' || m.id.endsWith(':free')
      ).length,
    [liveCatalog]
  );

  // Per-Capability Live Execution Priority Chains (Text, Image, Voice ranked independently!)
  const activePriorityChains = useMemo(() => {
    const activeCreds = credentials.filter((c) => c.enabled && c.configured);
    const build = (cap: 'text' | 'image' | 'voice', localLabel: string) => {
      const capOrder = localPriorities[cap] || [];
      const rankMap = new Map(capOrder.map((id, i) => [id, i]));
      const capable = activeCreds
        .filter((c) => c.capabilities.includes(cap))
        .slice()
        .sort((a, b) => (rankMap.get(a.id) ?? 999) - (rankMap.get(b.id) ?? 999));
      const items = capable.map((c) => {
        const rawModel =
          cap === 'image'
            ? c.image_model || catalog[c.provider_type]?.models?.image?.[0]?.id || ''
            : cap === 'voice'
            ? c.voice_model ||
              (c.provider_type === 'elevenlabs' ? c.default_model : '') ||
              catalog[c.provider_type]?.models?.voice?.[0]?.id ||
              ''
            : c.default_model || catalog[c.provider_type]?.models?.text?.[0]?.id || '';
        return {
          id: c.id,
          name: c.name.replace(/\s*\(.*?\)\s*/g, '').trim() || c.name,
          model: rawModel,
          shortModel: rawModel.includes('/') ? rawModel.split('/').slice(1).join('/') : rawModel,
        };
      });
      return { items, localLabel };
    };
    return [
      { cap: 'text' as const, title: langUI === 'bn' ? 'AI রাইটার' : 'AI Writer', ...build('text', langUI === 'bn' ? 'লোকাল ফ্রি' : 'Local Free') },
      { cap: 'image' as const, title: langUI === 'bn' ? 'ইমেজ জেন' : 'Image Gen', ...build('image', langUI === 'bn' ? 'লোকাল FFmpeg' : 'Local FFmpeg') },
      { cap: 'voice' as const, title: langUI === 'bn' ? 'ভয়েস TTS' : 'Voice TTS', ...build('voice', 'Free Edge-TTS') },
    ];
  }, [credentials, localPriorities, catalog, langUI]);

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
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-extrabold text-white">
                  {langUI === 'bn' ? 'গ্লোবাল AI ক্রেডেনশিয়াল ভল্ট' : 'Global AI Credentials Vault'}
                </h2>
                <span className="rounded-full border border-[#C8FF00]/40 bg-[#C8FF00]/12 px-2 py-0.5 text-[10px] font-extrabold text-[#C8FF00]">
                  {langUI === 'bn' ? 'সব ব্র্যান্ডে শেয়ারযোগ্য' : 'Shared Across All Brands'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                {langUI === 'bn'
                  ? 'একই প্রোভাইডারের একাধিক Key সেভ করুন · সব ব্র্যান্ড ও এজেন্টে ব্যবহার করুন'
                  : 'Save multiple keys per provider · Reuse globally across all brands & agents'}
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

        {/* Compact Toggleable Per-Model Priority Bar (Independent #1 / #2 / #3 for Writer, Image & Voice!) */}
        {credentials.length > 0 && (
          <div className="rounded-xl border border-slate-800 bg-[#0A0D14] overflow-hidden">
            <button
              type="button"
              onClick={() => setPriorityOpen((o) => !o)}
              className="flex w-full flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-left transition hover:bg-slate-900/40 cursor-pointer"
            >
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-extrabold text-white">
                  <Sliders className="h-3.5 w-3.5 text-[#C8FF00]" />
                  {langUI === 'bn' ? 'মডেল প্রায়োরিটি' : 'Model Priority'}
                </span>
                {/* Compact 1-line summary pills even when collapsed! */}
                {activePriorityChains.map((row) => (
                  <span
                    key={row.cap}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#10141F] px-2 py-0.5 text-[10px]"
                  >
                    <span className="font-bold text-slate-400">{row.title}:</span>
                    <span className="font-extrabold text-[#C8FF00]">
                      {row.items[0] ? `#1 ${row.items[0].name}` : row.localLabel}
                    </span>
                    {row.items[1] && (
                      <span className="hidden sm:inline text-slate-400">→ #2 {row.items[1].name}</span>
                    )}
                  </span>
                ))}
              </div>
              <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#C8FF00] shrink-0">
                {savingOrder && <Loader2 className="h-3 w-3 animate-spin" />}
                <span>
                  {priorityOpen
                    ? langUI === 'bn'
                      ? 'লুকান'
                      : 'Hide'
                    : langUI === 'bn'
                    ? 'প্রায়োরিটি বদলান'
                    : 'Set Priority'}
                </span>
                {priorityOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </span>
            </button>

            {priorityOpen && (
              <div className="animate-fade-up border-t border-slate-800 p-3 grid grid-cols-1 gap-2.5 lg:grid-cols-3">
                {activePriorityChains.map((row) => {
                  const meta = CAPABILITY_BADGE[row.cap];
                  const Icon = meta.icon;
                  return (
                    <div
                      key={row.cap}
                      className="rounded-xl border border-slate-800 bg-[#10141F] p-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9.5px] font-extrabold ${meta.cls}`}>
                          <Icon className="h-3 w-3" />
                          {row.title}
                        </span>
                        <span className="text-[9.5px] font-semibold text-slate-400">
                          {langUI === 'bn' ? 'আলাদা অর্ডার' : 'Independent Order'}
                        </span>
                      </div>

                      <div className="space-y-1">
                        {row.items.map((it, idx) => {
                          const isDragging = dragState?.cap === row.cap && dragState.credId === it.id;
                          const isDropTarget =
                            dragOverState?.cap === row.cap &&
                            dragOverState.credId === it.id &&
                            dragState?.credId !== it.id;
                          return (
                            <div
                              key={it.id}
                              draggable={row.items.length > 1}
                              onDragStart={(e) => {
                                e.stopPropagation();
                                setDragState({ cap: row.cap, credId: it.id });
                              }}
                              onDragEnd={() => {
                                setDragState(null);
                                setDragOverState(null);
                              }}
                              onDragOver={(e) => {
                                if (dragState?.cap !== row.cap) return;
                                e.preventDefault();
                                setDragOverState({ cap: row.cap, credId: it.id });
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                handleDropCapPriority(row.cap, it.id);
                              }}
                              className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1 text-[10px] transition ${
                                isDropTarget
                                  ? 'border-[#C8FF00] ring-2 ring-[#C8FF00]/45 bg-[#C8FF00]/15'
                                  : isDragging
                                  ? 'opacity-45 border-dashed border-[#C8FF00]'
                                  : idx === 0
                                  ? 'border-[#C8FF00]/50 bg-[#C8FF00]/10'
                                  : 'border-slate-800 bg-[#0A0D14]'
                              } ${row.items.length > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                {row.items.length > 1 && (
                                  <GripVertical className="h-3 w-3 shrink-0 text-slate-500" />
                                )}
                                <span
                                  className={`shrink-0 rounded px-1 py-0.2 font-mono text-[9px] font-black ${
                                    idx === 0 ? 'bg-[#C8FF00] text-slate-950' : 'bg-slate-800 text-slate-300'
                                  }`}
                                >
                                  #{idx + 1}
                                </span>
                                <div className="min-w-0">
                                  <div className="truncate font-bold text-white leading-tight">{it.name}</div>
                                  {it.shortModel && (
                                    <div className="truncate font-mono text-[9px] text-slate-400 leading-tight">
                                      {it.shortModel}
                                    </div>
                                  )}
                                </div>
                              </div>
                              {row.items.length > 1 && (
                                <div className="flex shrink-0 items-center gap-0.5">
                                  <button
                                    type="button"
                                    disabled={idx === 0 || savingOrder}
                                    onClick={() => handleMoveCapPriority(row.cap, it.id, 'up')}
                                    className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-[#C8FF00] disabled:opacity-25 cursor-pointer"
                                    title="Move Up"
                                  >
                                    <ArrowUp className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === row.items.length - 1 || savingOrder}
                                    onClick={() => handleMoveCapPriority(row.cap, it.id, 'down')}
                                    className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-[#C8FF00] disabled:opacity-25 cursor-pointer"
                                    title="Move Down"
                                  >
                                    <ArrowDown className="h-3 w-3" />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                        <div className="flex items-center gap-1.5 rounded-lg border border-dashed border-slate-800 px-2 py-1 text-[9.5px] text-slate-400">
                          <ArrowRight className="h-2.5 w-2.5 text-slate-500" />
                          <span>Fallback: {row.localLabel}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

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
          <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-2">
            {credentials.map((cred) => {
              const cat = catalog[cred.provider_type];
              const usedBy = usageCountMap[cred.id] || 0;
              const isPaused = !cred.enabled;
              return (
                <div
                  key={cred.id}
                  className={`rounded-2xl border bg-[#0A0D14] p-4 space-y-3 transition ${
                    isPaused ? 'border-slate-800/70 opacity-65' : 'border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-extrabold text-white">{cred.name}</span>
                        {isPaused ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-400">
                            <Power className="h-2.5 w-2.5" />
                            {langUI === 'bn' ? 'বন্ধ আছে' : 'Paused'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" />
                            {langUI === 'bn' ? 'চালু' : 'Active'}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                        <span>{cat?.name || cred.provider_type}</span>
                        {cred.default_model && (
                          <span className="rounded bg-[#10141F] px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                            {cred.default_model}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {/* Instant ON / OFF Pause Toggle (Keeps API Key Safe!) */}
                      <button
                        type="button"
                        disabled={togglingId === cred.id}
                        onClick={() => handleToggleEnabled(cred)}
                        className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[10.5px] font-extrabold transition cursor-pointer ${
                          isPaused
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                            : 'border-amber-500/35 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20'
                        }`}
                        title={
                          isPaused
                            ? langUI === 'bn'
                              ? 'আবার চালু করুন'
                              : 'Resume / Enable provider'
                            : langUI === 'bn'
                            ? 'Key না মুছে সাময়িকভাবে বন্ধ রাখুন'
                            : 'Pause / Disconnect temporarily (keeps API key)'
                        }
                      >
                        {togglingId === cred.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Power className="h-3 w-3" />
                        )}
                        <span>{isPaused ? (langUI === 'bn' ? 'চালু' : 'ON') : langUI === 'bn' ? 'বন্ধ' : 'Pause'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={testingCardId === cred.id}
                        onClick={() => handleCardTest(cred)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-[#10141F] px-2 text-[11px] font-bold text-slate-200 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
                        title="Live test connection"
                      >
                        {testingCardId === cred.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Zap className="h-3 w-3 text-[#C8FF00]" />
                        )}
                        <span className="hidden sm:inline">{langUI === 'bn' ? 'টেস্ট' : 'Test'}</span>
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
                        title="Delete credential permanently"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Capability Pills + Per-Role Rank (#1/#2) + Agent Reuse Count */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {cred.capabilities.map((cap) => {
                        const meta = CAPABILITY_BADGE[cap];
                        const Icon = meta.icon;
                        const chain = activePriorityChains.find((r) => r.cap === cap);
                        const rankIdx = chain ? chain.items.findIndex((x) => x.id === cred.id) : -1;
                        return (
                          <span
                            key={cap}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${meta.cls}`}
                          >
                            <Icon className="h-3 w-3" />
                            <span>{langUI === 'bn' ? meta.bn : meta.label}</span>
                            {rankIdx >= 0 && (
                              <span className="rounded bg-black/15 dark:bg-white/10 px-1 font-mono text-[9px] font-black">
                                #{rankIdx + 1}
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2 text-[10px]">
                      <span className="font-mono text-slate-500">{cred.api_key || 'Private Local AI'}</span>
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

      {/* Collapsible Quick-Connect Supported Providers Strip */}
      <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden">
        <button
          type="button"
          onClick={() => setProvidersOpen((o) => !o)}
          className="flex w-full flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-left transition hover:bg-slate-900/40 cursor-pointer"
        >
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
              {langUI === 'bn'
                ? `সাপোর্টেড ডায়নামিক প্রোভাইডার (${catalogList.length})`
                : `Supported Dynamic Providers (${catalogList.length})`}
            </h3>
            <p className="text-[11px] text-slate-400">
              {langUI === 'bn'
                ? 'নতুন ক্লাউড AI, OpenRouter বা লোকাল Ollama যুক্ত করতে ক্লিক করুন'
                : 'Click to browse & connect any cloud AI provider, OpenRouter, or local Ollama'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-400">
              <ShieldCheck className="h-3 w-3" />
              {langUI === 'bn' ? 'অটো-ফিল্টার' : 'Capability-Filtered'}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#C8FF00]">
              {providersOpen || credentials.length === 0
                ? langUI === 'bn'
                  ? 'লুকান'
                  : 'Hide'
                : langUI === 'bn'
                ? 'দেখুন'
                : 'Browse'}
              {providersOpen || credentials.length === 0 ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </span>
          </div>
        </button>

        {(providersOpen || credentials.length === 0) && (
          <div className="animate-fade-up grid grid-cols-1 gap-2.5 border-t border-slate-800 p-4 sm:grid-cols-2 lg:grid-cols-4">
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
        )}
      </div>

      {/* Add / Edit Dynamic Credential Modal */}
      <DetailModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-2xl"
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

          {/* Interactive Role Permissions Toggle (User decides which jobs this provider can run!) */}
          {selectedCat && (
            <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10.5px] font-bold uppercase text-slate-300">
                  {langUI === 'bn'
                    ? 'কোন কোন কাজে ব্যবহার করবেন? (ক্লিক করে অন/অফ করুন)'
                    : 'Enable for Roles (Click to Toggle ON/OFF):'}
                </span>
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
              <div className="flex flex-wrap items-center gap-2">
                {selectedCat.capabilities.map((cap) => {
                  const meta = CAPABILITY_BADGE[cap];
                  const Icon = meta.icon;
                  const isOn = enabledCaps.includes(cap);
                  return (
                    <button
                      key={cap}
                      type="button"
                      onClick={() => toggleCapability(cap)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                        isOn
                          ? `${meta.cls} ring-1 ring-inset ring-current`
                          : 'border-slate-800 bg-[#10141F] text-slate-500 opacity-60 hover:opacity-90'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{langUI === 'bn' ? meta.bn : meta.label}</span>
                      <span className="font-mono text-[9.5px]">{isOn ? 'ON ✓' : 'OFF'}</span>
                    </button>
                  );
                })}
                {liveCatalog?.live_fetched && (
                  <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-extrabold text-emerald-400">
                    {liveCatalog.total} {langUI === 'bn' ? 'লাইভ মডেল লোড হয়েছে' : 'Live Models Loaded'}
                  </span>
                )}
              </div>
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
                Server Address (Optional Custom URL)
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

          {/* Dynamic Searchable Model Pickers for EVERY Enabled Capability (All 460+ Live OpenRouter Models!) */}
          <div className="space-y-3 rounded-xl border border-slate-800 bg-[#0A0D14]/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold text-white">
                {langUI === 'bn'
                  ? 'প্রতিটি কাজের জন্য মডেল বেছে নিন (সার্চযোগ্য)'
                  : 'Choose Models Per Capability (Search All Live Models)'}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {freeTextCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setFreeOnlyFilter((f) => !f)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[10.5px] font-extrabold transition cursor-pointer ${
                      freeOnlyFilter
                        ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                        : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                    }`}
                  >
                    <span>{langUI === 'bn' ? `শুধু ফ্রি (${freeTextCount})` : `Free Only (${freeTextCount})`}</span>
                  </button>
                )}
                {['openrouter', 'openai', 'groq', 'deepseek', 'openai_compatible'].includes(providerType) && (
                  <button
                    type="button"
                    disabled={loadingModels}
                    onClick={() => loadLiveModels(providerType, editingId, baseUrl, true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#10141F] px-2.5 py-1 text-[10.5px] font-bold text-[#C8FF00] hover:border-[#C8FF00]/60 cursor-pointer"
                  >
                    <RefreshCw className={`h-3 w-3 ${loadingModels ? 'animate-spin' : ''}`} />
                    {loadingModels
                      ? langUI === 'bn'
                        ? 'মডেল লোড হচ্ছে...'
                        : 'Loading models...'
                      : langUI === 'bn'
                      ? 'রিফ্রেশ'
                      : 'Refresh'}
                  </button>
                )}
              </div>
            </div>

            {enabledCaps.includes('text') && textModelsList.length > 0 && (
              <div className="space-y-1.5 border-t border-slate-800/70 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-extrabold text-sky-400">
                    {langUI === 'bn' ? '১. স্ক্রিপ্ট, রিসার্চ ও ফ্যাক্ট-চেক মডেল' : '1. Script, Research & Fact-Check Model'}
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] text-slate-400">{textModelsList.length} models</span>
                    {['openrouter', 'openai_compatible'].includes(providerType) && (
                      <button
                        type="button"
                        onClick={() => setShowCustomSlug((s) => !s)}
                        className="text-[10px] font-bold text-[#C8FF00] hover:underline cursor-pointer"
                      >
                        {showCustomSlug ? 'Hide ID' : 'Custom ID'}
                      </button>
                    )}
                  </div>
                </div>
                <Select2
                  allowClear={false}
                  value={defaultModel}
                  onChange={setDefaultModel}
                  placeholder={langUI === 'bn' ? 'মডেল সার্চ করুন (যেমন deepseek, claude, gemini)...' : 'Search models (e.g. deepseek, claude, gemini)...'}
                  searchPlaceholder={langUI === 'bn' ? 'মডেলের নাম বা প্রোভাইডার লিখুন...' : 'Type model name or provider...'}
                  options={textModelsList.map((m) => ({
                    value: m.id,
                    label: m.label,
                    sublabel: m.sublabel,
                    badge: m.price || undefined,
                  }))}
                />
                {showCustomSlug && ['openrouter', 'openai_compatible'].includes(providerType) && (
                  <input
                    value={defaultModel}
                    onChange={(e) => setDefaultModel(e.target.value)}
                    placeholder="Exact model slug (e.g. deepseek/deepseek-v4.1-flash-1214)"
                    className="w-full rounded-lg border border-slate-700 bg-[#10141F] px-2.5 py-1.5 font-mono text-[11px] text-white focus:border-[#C8FF00] focus:outline-none"
                  />
                )}
              </div>
            )}

            {enabledCaps.includes('image') && imageModelsList.length > 0 && (
              <div className="space-y-1.5 border-t border-slate-800/70 pt-3">
                <label className="flex items-center justify-between text-[11px] font-extrabold text-purple-400">
                  <span>
                    {langUI === 'bn' ? '২. ইমেজ ও ভিজুয়াল জেনারেশন মডেল' : '2. Image & Visual Generation Model'}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">{imageModelsList.length} models</span>
                </label>
                <Select2
                  allowClear={false}
                  value={imageModel || imageModelsList[0]?.id || ''}
                  onChange={setImageModel}
                  placeholder={langUI === 'bn' ? 'ইমেজ মডেল সার্চ করুন (যেমন flux, gemini-image, gpt-image)...' : 'Search image models (e.g. flux, gemini, gpt-image)...'}
                  searchPlaceholder={langUI === 'bn' ? 'ইমেজ মডেলের নাম লিখুন...' : 'Type image model name...'}
                  options={imageModelsList.map((m) => ({
                    value: m.id,
                    label: m.label,
                    sublabel: m.sublabel,
                    badge: m.price || 'IMG',
                  }))}
                />
              </div>
            )}

            {enabledCaps.includes('voice') && voiceModelsList.length > 0 && (
              <div className="space-y-1.5 border-t border-slate-800/70 pt-3">
                <label className="flex items-center justify-between text-[11px] font-extrabold text-emerald-400">
                  <span>
                    {langUI === 'bn' ? '৩. ভয়েসওভার (TTS / Audio) মডেল' : '3. Voiceover (TTS / Audio) Model'}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">{voiceModelsList.length} models</span>
                </label>
                <Select2
                  allowClear={false}
                  value={
                    providerType === 'elevenlabs'
                      ? defaultModel || voiceModelsList[0]?.id || ''
                      : voiceModel || voiceModelsList[0]?.id || ''
                  }
                  onChange={(v) => {
                    if (providerType === 'elevenlabs') setDefaultModel(v);
                    else setVoiceModel(v);
                  }}
                  placeholder={langUI === 'bn' ? 'ভয়েস মডেল বেছে নিন...' : 'Search voice/audio models...'}
                  searchPlaceholder={langUI === 'bn' ? 'ভয়েস মডেলের নাম লিখুন...' : 'Type voice model name...'}
                  options={voiceModelsList.map((m) => ({
                    value: m.id,
                    label: m.label,
                    sublabel: m.sublabel,
                    badge: m.price || 'TTS',
                  }))}
                />
              </div>
            )}
          </div>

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

import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Clapperboard,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Mic,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Send,
  Share2,
  ShieldCheck,
  Sliders,
  Smartphone,
  Trash2,
  TrendingUp,
  UploadCloud,
  XCircle,
  Zap,
} from 'lucide-react';
import { api } from '../api';
import type { DynamicAiCredential, ProviderCatalogEntry, SettingItem, TtsVoicesCatalog } from '../types';
import { AgentBrainStudio } from './ui/AgentBrainStudio';
import { BrandKitStudio } from './ui/BrandKitStudio';
import { ConnectionGuideModal, type GuideProviderId } from './ui/ConnectionGuideModal';
import { DetailModal } from './ui/DetailModal';
import { DynamicAiVaultPanel } from './ui/DynamicAiVaultPanel';
import { PLATFORM_META, SocialBadgeIcon } from './ui/SocialIcons';
import { useSwal } from './ui/SweetAlert';

interface Props {
  settings: SettingItem[];
  langUI: 'en' | 'bn';
  onSaved: () => void;
}

const ACCENT_PRESETS = ['#C8FF00', '#38BDF8', '#A855F7', '#FB7185', '#F59E0B', '#10B981'];

type SettingsTab = 'social' | 'telegram' | 'ai_voice' | 'video' | 'strategy' | 'automation';

const PROVIDER_FORM_KEYS: Record<string, string[]> = {
  claude: ['anthropic_api_key', 'claude_model'],
  gemini: ['gemini_api_key', 'gemini_model'],
  openai: ['openai_api_key', 'openai_model'],
  elevenlabs: ['elevenlabs_api_key', 'elevenlabs_voice_id'],
  telegram: ['telegram_bot_token', 'telegram_chat_id'],
  youtube: ['youtube_api_key'],
  facebook: ['facebook_page_id', 'facebook_page_access_token'],
  instagram: ['meta_ig_account_id', 'meta_access_token'],
  tiktok: ['tiktok_access_token'],
  postiz: ['postiz_api_key', 'postiz_endpoint'],
  upload_post: ['upload_post_api_key', 'upload_post_user'],
  webhook: ['custom_webhook_url'],
  manychat: ['manychat_api_key'],
};

export const ApiVaultView: React.FC<Props> = ({ settings, langUI, onSaved }) => {
  const swal = useSwal();
  const [subTab, setSubTab] = useState<SettingsTab>('social');
  const [form, setForm] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [testing, setTesting] = useState<Record<string, boolean>>({});
  const [testResult, setTestResult] = useState<Record<string, { ok: boolean; message: string }>>({});
  const [guideProvider, setGuideProvider] = useState<GuideProviderId | null>(null);
  const [connectingProvider, setConnectingProvider] = useState<string | null>(null);
  const [easyHubMode, setEasyHubMode] = useState<'upload_post' | 'postiz' | 'webhook'>('upload_post');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [aiCredentials, setAiCredentials] = useState<DynamicAiCredential[]>([]);
  const [aiCatalog, setAiCatalog] = useState<Record<string, ProviderCatalogEntry>>({});
  const [aiPriorities, setAiPriorities] = useState<{ text: string[]; image: string[]; voice: string[] }>({
    text: [],
    image: [],
    voice: [],
  });
  const [ttsVoices, setTtsVoices] = useState<TtsVoicesCatalog | null>(null);
  const [socialAccounts, setSocialAccounts] = useState<
    Array<{ id: string; platform: string; name: string; external_id: string; avatar?: string; created_at: string }>
  >([]);
  const [socialAssigned, setSocialAssigned] = useState<Record<string, string>>({});
  const [oauthApps, setOauthApps] = useState<
    Array<{ id: string; provider: string; label: string; client_id_masked: string; created_at: string }>
  >([]);
  const [assigningPlat, setAssigningPlat] = useState<string | null>(null);
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});
  const [aiAssistantOpen, setAiAssistantOpen] = useState(false);
  const [aiQuestionInput, setAiQuestionInput] = useState('');
  const [aiCoach, setAiCoach] = useState<null | {
    loading: boolean;
    provider: string;
    error_message: string;
    engine?: string;
    ai_powered?: boolean;
    health_status?: string;
    what_went_wrong?: string;
    fix_steps?: string[];
    quick_tip?: string;
  }>(null);

  const askAiCoach = async (
    provider: string,
    errorMessage: string,
    context = 'Live workspace setup check',
    question = '',
    openModal = true
  ) => {
    if (openModal) setAiAssistantOpen(true);
    setAiCoach({ loading: true, provider, error_message: question || errorMessage });
    try {
      const res = await api.assistError({
        provider,
        error_message: errorMessage,
        question,
        context,
        language: langUI,
      });
      setAiCoach({
        loading: false,
        provider,
        error_message: question || errorMessage,
        engine: res.engine,
        ai_powered: res.ai_powered,
        health_status: res.health_status,
        what_went_wrong: res.what_went_wrong,
        fix_steps: res.fix_steps,
        quick_tip: res.quick_tip,
      });
    } catch {
      setAiCoach(null);
    }
  };

  const renderAccountAvatar = (
    acc: { id: string; name: string; avatar?: string; platform?: string } | undefined,
    size: 'xs' | 'md' = 'md'
  ) => {
    if (!acc) return null;
    const dim = size === 'xs' ? 'h-5 w-5 text-[9px]' : 'h-9 w-9 text-xs';
    const initial = (acc.name || '?').replace(/^@/, '').trim().slice(0, 1).toUpperCase() || '?';
    const showImg = !!acc.avatar && !failedAvatars[acc.id];
    if (showImg) {
      return (
        <img
          src={acc.avatar}
          alt={acc.name}
          onError={() => setFailedAvatars((p) => ({ ...p, [acc.id]: true }))}
          className={`${dim} shrink-0 rounded-full border border-slate-700/80 bg-slate-900 object-cover`}
        />
      );
    }
    return (
      <span
        className={`${dim} inline-flex shrink-0 items-center justify-center rounded-full border border-[#C8FF00]/40 bg-[#C8FF00]/15 font-extrabold text-[#C8FF00]`}
      >
        {initial}
      </span>
    );
  };

  const loadSocialVault = async () => {
    try {
      const res = await api.getSocialAccounts();
      setSocialAccounts(res.accounts || []);
      setSocialAssigned(res.assigned || {});
      setOauthApps(res.oauth_apps || []);
    } catch {
      // ignore initial load error
    }
  };

  const handleAssignGlobalAccount = async (platform: 'facebook' | 'instagram' | 'youtube' | 'tiktok', accountId: string) => {
    setAssigningPlat(platform);
    try {
      const res = await api.assignSocialAccount(platform, accountId);
      setSocialAssigned((prev) => ({ ...prev, [platform]: res.account_id }));
      swal.toast(res.message, 'success');
      onSaved();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Unable to switch account', 'danger');
    } finally {
      setAssigningPlat(null);
    }
  };

  const handleDeleteGlobalAccount = async (acc: { id: string; name: string; platform: string }) => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? `'${acc.name}' গ্লোবাল ভল্ট থেকে মুছবেন?` : `Remove '${acc.name}' from Global Vault?`,
      text:
        langUI === 'bn'
          ? 'এটি সব ব্র্যান্ড থেকে এই অ্যাকাউন্টের কানেকশন সরিয়ে দেবে (পরে আবার ১-ক্লিকে যুক্ত করতে পারবেন)।'
          : 'This removes the saved account across all brands. You can reconnect anytime in 1 click.',
      variant: 'danger',
      confirmText: langUI === 'bn' ? 'হ্যাঁ, মুছে ফেলুন' : 'Remove Account',
    });
    if (!ok) return;
    try {
      const res = await api.deleteSocialAccount(acc.id);
      swal.toast(res.message, 'info');
      await loadSocialVault();
      onSaved();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Delete failed', 'danger');
    }
  };

  const loadAiCredentials = async () => {
    try {
      const [res, voices] = await Promise.all([api.getAiCredentials(), api.getTtsVoices().catch(() => null)]);
      setAiCredentials(res.credentials || []);
      setAiCatalog(res.catalog || {});
      if (res.priorities) setAiPriorities(res.priorities);
      if (voices) setTtsVoices(voices);
    } catch {
      // ignore initial load error
    }
  };

  useEffect(() => {
    loadAiCredentials();
    loadSocialVault();
  }, [settings]);

  // Unified Multi-Account & Multi-App Connect Modal (Tab 1: Brand Accounts | Tab 2: Saved Apps | Tab 3: + New App)
  const [oauthSetupModal, setOauthSetupModal] = useState<null | {
    provider: 'meta' | 'instagram' | 'youtube' | 'tiktok';
    redirectUri: string;
    mode?: 'accounts' | 'saved' | 'new_app';
  }>(null);
  const [oauthAppLabelInput, setOauthAppLabelInput] = useState('');
  const [oauthAppIdInput, setOauthAppIdInput] = useState('');
  const [oauthAppSecInput, setOauthAppSecInput] = useState('');
  const [showOauthGuideSteps, setShowOauthGuideSteps] = useState(false);

  // Facebook Page & Instagram Picker Modal (opens right after Facebook/Instagram Login!)
  const [pagePickerOpen, setPagePickerOpen] = useState(false);
  const [availablePages, setAvailablePages] = useState<
    Array<{ id: string; name: string; category: string; picture: string; ig_id: string; ig_username: string; ig_picture: string }>
  >([]);
  const [selectingPageId, setSelectingPageId] = useState<string | null>(null);

  const openPagePicker = async () => {
    try {
      const res = await api.getMetaPages();
      setAvailablePages(res.items || []);
      setPagePickerOpen(true);
    } catch {
      swal.toast(langUI === 'bn' ? 'প্রথমে Facebook দিয়ে লগইন করুন' : 'Please sign in with Facebook first', 'warning');
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('meta_pick') === '1') {
      openPagePicker();
      window.history.replaceState({}, '', '/');
      return;
    }
    // Auto-assess OAuth errors with the connected AI Model so users immediately know how to fix mistakes!
    const errChecks: Array<[string, string]> = [
      ['meta_oauth', 'Facebook / Meta'],
      ['ig_oauth', 'Instagram'],
      ['yt_oauth', 'YouTube / Google'],
      ['tt_oauth', 'TikTok'],
    ];
    for (const [key, label] of errChecks) {
      if (params.get(key) === 'error') {
        const msg = params.get('msg') || 'OAuth login error';
        askAiCoach(label, msg, `${label} 1-Click OAuth Login failed`);
        window.history.replaceState({}, '', '/');
        break;
      }
    }
  }, []);

  const handleSelectMetaPage = async (pageId: string) => {
    setSelectingPageId(pageId);
    try {
      const res = await api.selectMetaPage(pageId);
      swal.toast(res.message, 'success');
      setPagePickerOpen(false);
      await loadSocialVault();
      onSaved();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Failed to select page', 'danger');
    } finally {
      setSelectingPageId(null);
    }
  };

  const openMultiAppConnectModal = (
    provider: 'meta' | 'instagram' | 'youtube' | 'tiktok',
    startMode?: 'accounts' | 'saved' | 'new_app'
  ) => {
    const platKey = provider === 'meta' ? 'facebook' : provider;
    const existingAccs = socialAccounts.filter((a) => a.platform === platKey);
    const existingApps = oauthApps.filter((a) => a.provider === provider);
    const rUri = `${window.location.origin}/api/oauth/${provider}/callback`;
    setOauthAppLabelInput('');
    setOauthAppIdInput('');
    setOauthAppSecInput('');
    setShowOauthGuideSteps(existingApps.length === 0);
    setOauthSetupModal({
      provider,
      redirectUri: rUri,
      mode: startMode || (existingAccs.length > 0 ? 'accounts' : existingApps.length > 0 ? 'saved' : 'new_app'),
    });
  };

  const handleOneClickSocialLogin = async (
    provider: 'meta' | 'instagram' | 'youtube' | 'tiktok',
    oauthAppId?: string
  ) => {
    setConnectingProvider(provider);
    try {
      const opts = oauthAppId ? { oauth_app_id: oauthAppId } : undefined;
      const res =
        provider === 'youtube'
          ? await api.startYouTubeOAuth(opts)
          : provider === 'meta'
          ? await api.startMetaOAuth(opts)
          : provider === 'instagram'
          ? await api.startInstagramOAuth(opts)
          : await api.startTikTokOAuth(opts);

      if (res.needs_app_setup) {
        setOauthAppLabelInput('');
        setOauthAppIdInput('');
        setOauthAppSecInput('');
        setShowOauthGuideSteps(true);
        setOauthSetupModal({ provider, redirectUri: res.redirect_uri, mode: 'new_app' });
        setConnectingProvider(null);
        return;
      }
      if (res.auth_url) {
        window.location.href = res.auth_url;
      }
    } catch (err) {
      const em = err instanceof Error ? err.message : 'Unable to start login';
      swal.toast(em, 'danger');
      askAiCoach(provider, em, `Starting ${provider} OAuth`);
      setConnectingProvider(null);
    }
  };

  const handleSubmitOAuthAppSetup = async () => {
    if (!oauthSetupModal) return;
    const cleanId = oauthAppIdInput.trim();
    const cleanSec = oauthAppSecInput.trim();
    const cleanLabel = oauthAppLabelInput.trim();
    if (!cleanId || !cleanSec) {
      swal.toast(langUI === 'bn' ? 'App ID এবং App Secret দুটোই দিন' : 'Enter both App ID and Secret', 'warning');
      return;
    }
    if (cleanId.startsWith('http://') || cleanId.startsWith('https://')) {
      const mistake =
        langUI === 'bn'
          ? 'App ID ঘরে ওয়েবসাইট লিংক বসানো হয়েছে — এখানে Developer App ID বসাতে হবে।'
          : 'You pasted a URL in the App ID field instead of the Developer App ID.';
      swal.toast(mistake, 'warning');
      askAiCoach(oauthSetupModal.provider, mistake, 'OAuth App ID input validation');
      return;
    }
    const prov = oauthSetupModal.provider;
    setConnectingProvider(prov);
    try {
      const res =
        prov === 'youtube'
          ? await api.startYouTubeOAuth({
              app_label: cleanLabel,
              youtube_client_id: cleanId,
              youtube_client_secret: cleanSec,
            })
          : prov === 'meta'
          ? await api.startMetaOAuth({
              app_label: cleanLabel,
              meta_app_id: cleanId,
              meta_app_secret: cleanSec,
            })
          : prov === 'instagram'
          ? await api.startInstagramOAuth({
              app_label: cleanLabel,
              instagram_app_id: cleanId,
              instagram_app_secret: cleanSec,
            })
          : await api.startTikTokOAuth({
              app_label: cleanLabel,
              tiktok_client_key: cleanId,
              tiktok_client_secret: cleanSec,
            });
      if (res.auth_url) {
        window.location.href = res.auth_url;
      }
    } catch (err) {
      const em = err instanceof Error ? err.message : 'OAuth setup failed';
      swal.toast(em, 'danger');
      askAiCoach(prov, em, `Saving new ${prov} Developer App`);
      setConnectingProvider(null);
    }
  };

  useEffect(() => {
    const map: Record<string, string> = {};
    settings.forEach((s) => {
      map[s.key] = s.value;
    });
    setForm(map);
  }, [settings]);

  const metaByKey = React.useMemo(() => {
    const m: Record<string, SettingItem> = {};
    settings.forEach((s) => (m[s.key] = s));
    return m;
  }, [settings]);

  const setVal = (key: string, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const toggleDefaultPlatform = (platformId: string) => {
    const current = (form.default_platforms || 'facebook,instagram,tiktok,youtube_shorts')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const next = current.includes(platformId)
      ? current.filter((x) => x !== platformId)
      : [...current, platformId];
    setVal('default_platforms', next.length ? next.join(',') : 'facebook');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.updateSettings(form);
      swal.toast(
        langUI === 'bn' ? 'সব সেটিংস ও ক্রেডেনশিয়াল ভেরিফাই হয়ে সেভ হয়েছে ✓' : 'Settings & credentials verified and saved ✓',
        'success'
      );
      onSaved();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save failed';
      await swal.confirm({
        title: langUI === 'bn' ? 'ক্রেডেনশিয়াল ভেরিফিকেশন ব্যর্থ হয়েছে' : 'Credential Verification Failed',
        text:
          langUI === 'bn'
            ? `ভুল বা অকার্যকর API কী/টোকেন সেভ করা হয়নি।\n\nকারণ: ${msg}`
            : `Invalid or unverified API credentials were NOT saved.\n\nReason: ${msg}`,
        variant: 'danger',
        confirmText: langUI === 'bn' ? 'ঠিক আছে' : 'Got It',
        cancelText: langUI === 'bn' ? 'বন্ধ করুন' : 'Close',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetRecommended = async () => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? 'রেকমেন্ডেড ডিফল্ট রিস্টোর করবেন?' : 'Restore Recommended Defaults?',
      text:
        langUI === 'bn'
          ? 'সব স্টুডিও সেটিংস রেকমেন্ডেড মানে ফিরে যাবে (আপনার কানেক্টেড কীগুলো সুরক্ষিত থাকবে)।'
          : 'Resets studio preferences to recommended values while keeping all connected app keys safe.',
      variant: 'warning',
      confirmText: langUI === 'bn' ? 'হ্যাঁ, রিস্টোর করুন' : 'Yes, Restore',
    });
    if (!ok) return;
    setResetting(true);
    try {
      await api.resetSettingsDefaults();
      swal.toast(
        langUI === 'bn' ? 'রেকমেন্ডেড ডিফল্ট রিস্টোর হয়েছে ✓' : 'Recommended defaults restored ✓',
        'success'
      );
      onSaved();
    } finally {
      setResetting(false);
    }
  };

  const handleTest = async (provider: string) => {
    setTesting((p) => ({ ...p, [provider]: true }));
    try {
      const overrides: Record<string, string> = {};
      (PROVIDER_FORM_KEYS[provider] || []).forEach((k) => {
        if (form[k] !== undefined) overrides[k] = form[k];
      });
      const res = await api.testConnection(provider, overrides);
      setTestResult((p) => ({ ...p, [provider]: res }));
      swal.toast(res.message, res.ok ? 'success' : 'danger');
      if (res.ok) {
        onSaved();
      } else {
        askAiCoach(provider, res.message, `Testing ${provider} connection`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection failed';
      setTestResult((p) => ({ ...p, [provider]: { ok: false, message: msg } }));
      swal.toast(msg, 'danger');
      askAiCoach(provider, msg, `Testing ${provider} connection`);
    } finally {
      setTesting((p) => ({ ...p, [provider]: false }));
    }
  };

  const statusPill = (isConnected: boolean) => (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
        isConnected
          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
          : 'bg-slate-800 text-slate-400 border border-slate-700'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-slate-500'}`} />
      {isConnected ? (langUI === 'bn' ? 'কানেক্টেড' : 'CONNECTED') : langUI === 'bn' ? 'সেট নেই' : 'NOT SET'}
    </span>
  );

  const guideButton = (provider: GuideProviderId) => (
    <button
      type="button"
      onClick={() => setGuideProvider(provider)}
      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-300 transition hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
      title={langUI === 'bn' ? 'কীভাবে কানেক্ট করবেন?' : 'Step-by-step setup guide'}
    >
      <BookOpen className="h-3 w-3 text-[#C8FF00]" />
      <span>{langUI === 'bn' ? 'গাইড' : 'Guide'}</span>
    </button>
  );

  const renderSecretInput = (
    key: string,
    label: string,
    placeholder: string,
    testProvider?: string
  ) => {
    const isShown = !!revealed[key];
    const tRes = testProvider ? testResult[testProvider] : undefined;
    const hasVal = !!(form[key] || '').trim();

    return (
      <div className="space-y-1.5">
        <label className="block text-xs font-semibold text-slate-300">{label}</label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              name={`vault_secret_${key}`}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              data-bwignore="true"
              value={form[key] ?? ''}
              onChange={(e) => setVal(key, e.target.value)}
              placeholder={placeholder}
              className={`w-full rounded-xl border border-slate-800 bg-[#080B12] py-2.5 pl-3.5 pr-16 font-mono text-xs text-white placeholder-slate-500 focus:border-[#C8FF00] focus:outline-none ${
                isShown ? '' : 'secret-mask-input'
              }`}
            />
            <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
              {hasVal && (
                <button
                  type="button"
                  onClick={() => {
                    setVal(key, '');
                    if (testProvider) {
                      setTestResult((p) => {
                        const next = { ...p };
                        delete next[testProvider];
                        return next;
                      });
                    }
                  }}
                  title={langUI === 'bn' ? 'ক্লিয়ার / ডিসকানেক্ট করুন' : 'Clear / Disconnect'}
                  className="text-slate-500 hover:text-rose-400 cursor-pointer"
                >
                  <XCircle className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setRevealed((r) => ({ ...r, [key]: !r[key] }))}
                className="text-slate-500 hover:text-slate-200 cursor-pointer"
              >
                {isShown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          {testProvider && (
            <button
              type="button"
              disabled={!!testing[testProvider]}
              onClick={() => handleTest(testProvider)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-200 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
            >
              {testing[testProvider] ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Zap className="h-3.5 w-3.5 text-[#C8FF00]" />
              )}
              {langUI === 'bn' ? 'টেস্ট ও কানেক্ট' : 'Verify & Connect'}
            </button>
          )}
        </div>
        {tRes && (
          <div className={`flex items-center gap-1.5 text-[11px] font-semibold ${tRes.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
            {tRes.ok ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <XCircle className="h-3.5 w-3.5 shrink-0" />}
            <span>{tRes.message}</span>
          </div>
        )}
      </div>
    );
  };

  const activeDefaultPlatforms = (form.default_platforms || 'facebook,instagram,tiktok,youtube_shorts')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const connectedSocialCount = [
    metaByKey.upload_post_api_key?.configured,
    metaByKey.custom_webhook_url?.configured,
    metaByKey.postiz_api_key?.configured,
    metaByKey.facebook_page_access_token?.configured,
    metaByKey.meta_access_token?.configured,
    metaByKey.youtube_refresh_token?.configured || metaByKey.youtube_api_key?.configured,
    metaByKey.tiktok_access_token?.configured,
  ].filter(Boolean).length;

  const connectedAiCount = aiCredentials.length;

  return (
    <div className="space-y-6 pb-10 animate-fade-up">
      {/* Top Sticky Action Header */}
      <div className="sticky top-14 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#0E1320]/95 px-5 py-3.5 backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#C8FF00]/15 text-[#C8FF00]">
            <Sliders className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white">
              {langUI === 'bn' ? 'সেটিংস ও কানেকশন সেন্টার' : 'Settings & Connections'}
            </h1>
            <div className="text-[11px] font-semibold text-emerald-400">
              {langUI === 'bn' ? 'রেকমেন্ডেড ডিফল্ট চালু আছে ✓' : 'Recommended profile active ✓'}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setAiAssistantOpen(true);
              if (!aiCoach) {
                askAiCoach('All', '', 'Live workspace setup audit', '', true);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C8FF00]/45 bg-[#C8FF00]/12 px-3 py-2 text-xs font-extrabold text-[#C8FF00] transition hover:bg-[#C8FF00] hover:text-slate-950 cursor-pointer"
            title={langUI === 'bn' ? 'আপনার কানেক্ট করা AI দিয়ে সেটআপ অডিট ও সমাধান নিন' : 'Run live AI setup audit & ask troubleshooting questions'}
          >
            <Bot className="h-3.5 w-3.5" />
            <span>{langUI === 'bn' ? 'AI চেক ও সহায়তা' : 'AI Troubleshooter'}</span>
          </button>
          <button
            type="button"
            onClick={handleResetRecommended}
            disabled={resetting}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:border-[#C8FF00]/50 hover:text-white cursor-pointer"
          >
            {resetting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5 text-[#C8FF00]" />}
            {langUI === 'bn' ? 'ডিফল্ট রিস্টোর' : 'Reset Defaults'}
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="glow-lime inline-flex items-center gap-2 rounded-xl bg-[#C8FF00] px-5 py-2 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] disabled:opacity-60 cursor-pointer"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {langUI === 'bn' ? 'সেভ করুন' : 'Save Changes'}
          </button>
        </div>
      </div>

      {/* 6 Clear, Purpose-Separated Organization Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-2xl border border-slate-800 bg-[#10141F] p-1">
          {[
            {
              id: 'social',
              label: langUI === 'bn' ? 'সোশ্যাল চ্যানেল' : 'Social Channels',
              icon: Share2,
              badge: connectedSocialCount > 0 ? `${connectedSocialCount}` : undefined,
            },
            {
              id: 'telegram',
              label: langUI === 'bn' ? 'টেলিগ্রাম রিমোট' : 'Telegram Remote',
              icon: Send,
              dot: !!metaByKey.telegram_bot_token?.configured,
            },
            {
              id: 'ai_voice',
              label: langUI === 'bn' ? 'AI ও ভয়েস মডেল' : 'AI & Voice Models',
              icon: KeyRound,
              badge: connectedAiCount > 0 ? `${connectedAiCount}` : undefined,
            },
            { id: 'video', label: langUI === 'bn' ? 'ভিডিও ও ক্যাপশন' : 'Video & Captions', icon: Clapperboard },
            { id: 'strategy', label: langUI === 'bn' ? 'ব্র্যান্ড, স্কিল ও প্রম্পট' : 'Brand, Skills & Prompts', icon: Sliders },
            { id: 'automation', label: langUI === 'bn' ? 'সময় ও অটো-গ্রোথ' : 'Schedule & Growth', icon: Clock },
          ].map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id as SettingsTab)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                  active ? 'bg-[#C8FF00] text-slate-950 shadow-sm' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
                {t.badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                      active ? 'bg-slate-950/15 text-slate-950' : 'bg-emerald-500/20 text-emerald-400'
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
                {t.dot && (
                  <span className={`h-2 w-2 rounded-full ${active ? 'bg-slate-950' : 'bg-emerald-400'}`} />
                )}
              </button>
            );
          })}
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          {langUI === 'bn' ? 'নিরাপদে সংরক্ষিত' : 'Private & Encrypted'}
        </span>
      </div>

      {/* ================= TAB 1: ULTRA-SIMPLE 1-CLICK SOCIAL CHANNELS ================= */}
      {subTab === 'social' && (
        <div className="space-y-5">
          {/* Clean Intro Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#10141F] px-5 py-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-extrabold text-white">
                  {langUI === 'bn'
                    ? 'গ্লোবাল সোশ্যাল অ্যাকাউন্ট ভল্ট (১-ক্লিক লগইন)'
                    : 'Global Social Accounts Vault (1-Click Login)'}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#C8FF00]/40 bg-[#C8FF00]/12 px-2.5 py-0.5 text-[10px] font-extrabold text-[#C8FF00]">
                  <Globe className="h-3 w-3" />
                  {langUI === 'bn' ? 'সব ব্র্যান্ডে শেয়ারযোগ্য · মাল্টি-অ্যাকাউন্ট' : 'Shared Across All Brands · Multi-Account'}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {langUI === 'bn'
                  ? 'একবার কানেক্ট করলেই গ্লোবাল ভল্টে সেভ থাকবে — একই প্ল্যাটফর্মে একাধিক অ্যাকাউন্ট রেখে প্রতি ব্র্যান্ডের জন্য নিজের পেজ/চ্যানেল বেছে নিন।'
                  : 'Connect multiple pages or channels once into your Global Vault, then simply pick which account each brand uses.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <SocialBadgeIcon platform="facebook" size="sm" />
              <SocialBadgeIcon platform="instagram" size="sm" />
              <SocialBadgeIcon platform="youtube" size="sm" />
              <SocialBadgeIcon platform="tiktok" size="sm" />
            </div>
          </div>

          {/* Ultra-Clean 4 Social Channel Cards (All Account Switching & Multi-App Controls live neatly inside 1 Modal!) */}
          {(() => {
            const fbActiveAcc = socialAccounts.find((a) => a.platform === 'facebook' && a.id === socialAssigned.facebook);
            const igActiveAcc = socialAccounts.find((a) => a.platform === 'instagram' && a.id === socialAssigned.instagram);
            const ytActiveAcc = socialAccounts.find((a) => a.platform === 'youtube' && a.id === socialAssigned.youtube);
            const ttActiveAcc = socialAccounts.find((a) => a.platform === 'tiktok' && a.id === socialAssigned.tiktok);
            const fbPoolCount = socialAccounts.filter((a) => a.platform === 'facebook').length;
            const igPoolCount = socialAccounts.filter((a) => a.platform === 'instagram').length;
            const ytPoolCount = socialAccounts.filter((a) => a.platform === 'youtube').length;
            const ttPoolCount = socialAccounts.filter((a) => a.platform === 'tiktok').length;

            return (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* 1. FACEBOOK PAGE */}
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-[#10141F] p-5 transition hover:border-blue-500/50">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <SocialBadgeIcon platform="facebook" size="md" />
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-white">Facebook Page</h3>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
                      {fbActiveAcc && renderAccountAvatar(fbActiveAcc, 'xs')}
                      <span className="truncate font-semibold text-slate-300">
                        {fbActiveAcc
                          ? fbActiveAcc.name
                          : fbPoolCount > 0
                          ? langUI === 'bn'
                            ? `${fbPoolCount}টি পেজ ভল্টে আছে — সিলেক্ট করুন`
                            : `${fbPoolCount} saved in Vault — click Manage to pick`
                          : langUI === 'bn'
                          ? 'ফেসবুক দিয়ে লগইন করে পেজ সিলেক্ট করুন'
                          : 'Sign in with Facebook & pick your Page'}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {guideButton('facebook')}
                  {statusPill(!!fbActiveAcc)}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {fbPoolCount > 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => openMultiAppConnectModal('meta', 'accounts')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#0A0D14] px-3.5 py-2.5 text-xs font-bold text-white hover:border-[#C8FF00]/60 hover:text-[#C8FF00] transition cursor-pointer"
                    >
                      <Sliders className="h-3.5 w-3.5 text-[#C8FF00]" />
                      <span>
                        {langUI === 'bn'
                          ? `অ্যাকাউন্ট ও অ্যাপ ম্যানেজ (${fbPoolCount})`
                          : `Manage Accounts & Apps (${fbPoolCount})`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={openPagePicker}
                      className="rounded-xl border border-slate-700 bg-[#0A0D14] px-3 py-2.5 text-xs font-bold text-slate-300 hover:border-blue-400/60 hover:text-blue-400 cursor-pointer"
                    >
                      {langUI === 'bn' ? 'পেজ লিস্ট' : 'Pages'}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={connectingProvider === 'meta'}
                      onClick={() => handleOneClickSocialLogin('meta')}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#1877F2] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#166fe5] disabled:opacity-60 cursor-pointer"
                    >
                      {connectingProvider === 'meta' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
                      {langUI === 'bn' ? 'Facebook দিয়ে লগইন করুন' : 'Continue with Facebook'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openMultiAppConnectModal('meta')}
                      title={langUI === 'bn' ? 'অ্যাপ ও ক্রেডেনশিয়াল ম্যানেজ করুন' : 'Manage Developer Apps'}
                      className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-slate-700 bg-[#0A0D14] px-3 text-xs font-bold text-slate-300 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-[#C8FF00]" />
                      <span>{langUI === 'bn' ? 'অ্যাপ' : 'Apps'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* 2. INSTAGRAM BUSINESS */}
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-[#10141F] p-5 transition hover:border-pink-500/50">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <SocialBadgeIcon platform="instagram" size="md" />
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-white">Instagram Reels</h3>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
                      {igActiveAcc && renderAccountAvatar(igActiveAcc, 'xs')}
                      <span className="truncate font-semibold text-slate-300">
                        {igActiveAcc
                          ? igActiveAcc.name
                          : igPoolCount > 0
                          ? langUI === 'bn'
                            ? `${igPoolCount}টি অ্যাকাউন্ট ভল্টে আছে — সিলেক্ট করুন`
                            : `${igPoolCount} saved in Vault — click Manage to pick`
                          : langUI === 'bn'
                          ? 'ইনস্টাগ্রাম অ্যাকাউন্ট লগইন ও পারমিশন দিন'
                          : 'Connect Instagram Business in 1 click'}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {guideButton('instagram')}
                  {statusPill(!!igActiveAcc)}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {igPoolCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => openMultiAppConnectModal('instagram', 'accounts')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#0A0D14] px-3.5 py-2.5 text-xs font-bold text-white hover:border-[#C8FF00]/60 hover:text-[#C8FF00] transition cursor-pointer"
                  >
                    <Sliders className="h-3.5 w-3.5 text-[#C8FF00]" />
                    <span>
                      {langUI === 'bn'
                        ? `অ্যাকাউন্ট ও অ্যাপ ম্যানেজ (${igPoolCount})`
                        : `Manage Accounts & Apps (${igPoolCount})`}
                    </span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={connectingProvider === 'instagram'}
                      onClick={() => handleOneClickSocialLogin('instagram')}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#833AB4] via-[#FD1D1D] to-[#F77737] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
                    >
                      {connectingProvider === 'instagram' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
                      {langUI === 'bn' ? 'Instagram দিয়ে লগইন করুন' : 'Continue with Instagram'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openMultiAppConnectModal('instagram')}
                      title={langUI === 'bn' ? 'অ্যাপ ও ক্রেডেনশিয়াল ম্যানেজ করুন' : 'Manage Developer Apps'}
                      className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-slate-700 bg-[#0A0D14] px-3 text-xs font-bold text-slate-300 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-[#C8FF00]" />
                      <span>{langUI === 'bn' ? 'অ্যাপ' : 'Apps'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* 3. YOUTUBE CHANNEL */}
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-[#10141F] p-5 transition hover:border-red-500/50">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <SocialBadgeIcon platform="youtube" size="md" />
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-white">YouTube Shorts</h3>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
                      {ytActiveAcc && renderAccountAvatar(ytActiveAcc, 'xs')}
                      <span className="truncate font-semibold text-slate-300">
                        {ytActiveAcc
                          ? ytActiveAcc.name
                          : ytPoolCount > 0
                          ? langUI === 'bn'
                            ? `${ytPoolCount}টি চ্যানেল ভল্টে আছে — সিলেক্ট করুন`
                            : `${ytPoolCount} saved in Vault — click Manage to pick`
                          : langUI === 'bn'
                          ? 'Google দিয়ে লগইন করে ইউটিউব চ্যানেল কানেক্ট করুন'
                          : 'Sign in with Google to auto-upload Shorts'}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {guideButton('youtube')}
                  {statusPill(!!ytActiveAcc)}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {ytPoolCount > 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => openMultiAppConnectModal('youtube', 'accounts')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#0A0D14] px-3.5 py-2.5 text-xs font-bold text-white hover:border-[#C8FF00]/60 hover:text-[#C8FF00] transition cursor-pointer"
                    >
                      <Sliders className="h-3.5 w-3.5 text-[#C8FF00]" />
                      <span>
                        {langUI === 'bn'
                          ? `চ্যানেল ও অ্যাপ ম্যানেজ (${ytPoolCount})`
                          : `Manage Channels & Apps (${ytPoolCount})`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTest('youtube_oauth')}
                      className="rounded-xl border border-slate-700 bg-[#0A0D14] px-3 py-2.5 text-xs font-bold text-slate-300 hover:border-emerald-400/60 hover:text-emerald-400 cursor-pointer"
                    >
                      {langUI === 'bn' ? 'টেস্ট' : 'Verify'}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={connectingProvider === 'youtube'}
                      onClick={() => handleOneClickSocialLogin('youtube')}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#FF0000] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#e00000] disabled:opacity-60 cursor-pointer"
                    >
                      {connectingProvider === 'youtube' ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
                      {langUI === 'bn' ? 'YouTube দিয়ে লগইন করুন' : 'Continue with YouTube'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openMultiAppConnectModal('youtube')}
                      title={langUI === 'bn' ? 'অ্যাপ ও ক্রেডেনশিয়াল ম্যানেজ করুন' : 'Manage Developer Apps'}
                      className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-slate-700 bg-[#0A0D14] px-3 text-xs font-bold text-slate-300 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-[#C8FF00]" />
                      <span>{langUI === 'bn' ? 'অ্যাপ' : 'Apps'}</span>
                    </button>
                  </>
                )}
              </div>
              {testResult.youtube_oauth && (
                <div className={`text-[11px] font-semibold ${testResult.youtube_oauth.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {testResult.youtube_oauth.message}
                </div>
              )}
            </div>

            {/* 4. TIKTOK ACCOUNT */}
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-[#10141F] p-5 transition hover:border-cyan-500/50">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <SocialBadgeIcon platform="tiktok" size="md" />
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-white">TikTok</h3>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
                      {ttActiveAcc && renderAccountAvatar(ttActiveAcc, 'xs')}
                      <span className="truncate font-semibold text-slate-300">
                        {ttActiveAcc
                          ? ttActiveAcc.name
                          : ttPoolCount > 0
                          ? langUI === 'bn'
                            ? `${ttPoolCount}টি অ্যাকাউন্ট ভল্টে আছে — সিলেক্ট করুন`
                            : `${ttPoolCount} saved in Vault — click Manage to pick`
                          : langUI === 'bn'
                          ? 'টিকটক দিয়ে লগইন করে পারমিশন দিন'
                          : 'Sign in with TikTok to post or send drafts'}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {guideButton('tiktok')}
                  {statusPill(!!ttActiveAcc)}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {ttPoolCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => openMultiAppConnectModal('tiktok', 'accounts')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#0A0D14] px-3.5 py-2.5 text-xs font-bold text-white hover:border-[#C8FF00]/60 hover:text-[#C8FF00] transition cursor-pointer"
                  >
                    <Sliders className="h-3.5 w-3.5 text-[#C8FF00]" />
                    <span>
                      {langUI === 'bn'
                        ? `অ্যাকাউন্ট ও অ্যাপ ম্যানেজ (${ttPoolCount})`
                        : `Manage Accounts & Apps (${ttPoolCount})`}
                    </span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={connectingProvider === 'tiktok'}
                      onClick={() => handleOneClickSocialLogin('tiktok')}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:border-cyan-400/70 disabled:opacity-60 cursor-pointer"
                    >
                      {connectingProvider === 'tiktok' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4 text-cyan-400" />}
                      {langUI === 'bn' ? 'TikTok দিয়ে লগইন করুন' : 'Continue with TikTok'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openMultiAppConnectModal('tiktok')}
                      title={langUI === 'bn' ? 'অ্যাপ ও ক্রেডেনশিয়াল ম্যানেজ করুন' : 'Manage Developer Apps'}
                      className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-slate-700 bg-[#0A0D14] px-3 text-xs font-bold text-slate-300 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-[#C8FF00]" />
                      <span>{langUI === 'bn' ? 'অ্যাপ' : 'Apps'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
            );
          })()}

          {/* Slim Collapsible Footer for Alternative Hubs & Advanced/Manual Setup (Closed by default!) */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden">
            <button
              type="button"
              onClick={() => setAdvancedOpen((o) => !o)}
              className="flex w-full items-center justify-between px-5 py-3.5 text-left transition hover:bg-[#0A0D14]/50 cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Sliders className="h-4 w-4 text-[#C8FF00]" />
                <div>
                  <span className="text-xs font-extrabold text-white">
                    {langUI === 'bn'
                      ? 'অতিরিক্ত অপশন: ১-কী হাব (Upload-Post / Postiz / Webhook), অ্যাডমিন OAuth অ্যাপ ও ম্যানুয়াল টোকেন'
                      : 'More Options: 1-Key Hub (Upload-Post / Postiz / Webhook), Admin OAuth Apps & Manual Keys'}
                  </span>
                </div>
              </div>
              <span className="rounded-lg border border-slate-700 bg-[#0A0D14] px-2.5 py-1 text-[11px] font-bold text-slate-300">
                {advancedOpen ? (langUI === 'bn' ? 'বন্ধ করুন ▲' : 'Hide ▲') : langUI === 'bn' ? 'খুলুন ▼' : 'Show ▼'}
              </span>
            </button>

            {advancedOpen && (
              <div className="space-y-5 border-t border-slate-800 p-5">
                {/* 1-Time Admin OAuth App Shortcuts */}
                <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-3">
                  <div className="text-xs font-extrabold text-white">
                    {langUI === 'bn'
                      ? 'অ্যাডমিন ১-কালীন OAuth অ্যাপ কনফিগারেশন (একবার সেভ করলে সব ইউজার ১-ক্লিকে লগইন করতে পারবে)'
                      : '1-Time Admin OAuth App Setup (Set once — unlocks 1-click Login for all users)'}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOauthAppIdInput(form.meta_app_id || '');
                        setOauthAppSecInput('');
                        setOauthSetupModal({ provider: 'meta', redirectUri: `${window.location.origin}/api/oauth/meta/callback` });
                      }}
                      className="rounded-xl border border-blue-500/40 bg-blue-500/10 px-3.5 py-2 text-xs font-bold text-blue-400 hover:bg-blue-500/20 cursor-pointer"
                    >
                      Facebook App
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOauthAppIdInput(form.instagram_app_id || '');
                        setOauthAppSecInput('');
                        setOauthSetupModal({ provider: 'instagram', redirectUri: `${window.location.origin}/api/oauth/instagram/callback` });
                      }}
                      className="rounded-xl border border-pink-500/40 bg-pink-500/10 px-3.5 py-2 text-xs font-bold text-pink-400 hover:bg-pink-500/20 cursor-pointer"
                    >
                      Instagram App
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOauthAppIdInput(form.youtube_client_id || '');
                        setOauthAppSecInput('');
                        setOauthSetupModal({ provider: 'youtube', redirectUri: `${window.location.origin}/api/oauth/youtube/callback` });
                      }}
                      className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-bold text-red-400 hover:bg-red-500/20 cursor-pointer"
                    >
                      Google OAuth App (YouTube)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOauthAppIdInput(form.tiktok_client_key || '');
                        setOauthAppSecInput('');
                        setOauthSetupModal({ provider: 'tiktok', redirectUri: `${window.location.origin}/api/oauth/tiktok/callback` });
                      }}
                      className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-bold text-cyan-400 hover:bg-cyan-500/20 cursor-pointer"
                    >
                      TikTok OAuth App
                    </button>
                  </div>
                </div>

                {/* Alternative 1-Key Hub (Upload-Post / Postiz / Webhook) */}
                <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-white">
                      {langUI === 'bn' ? 'বিকল্প: ১-কী মাল্টি-পাবলিশার হাব' : 'Alternative: 1-Key Multi-Publisher Hub'}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(['upload_post', 'postiz', 'webhook'] as const).map((id) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setEasyHubMode(id)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                            easyHubMode === id
                              ? 'border-[#C8FF00] bg-[#C8FF00] text-slate-950'
                              : 'border-slate-700 bg-[#10141F] text-slate-300'
                          }`}
                        >
                          {id === 'upload_post' ? 'Upload-Post' : id === 'postiz' ? 'Postiz' : 'Webhook'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {easyHubMode === 'upload_post' && (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-300">Upload-Post Profile</label>
                        <input
                          type="text"
                          name="vault_field_up_profile"
                          autoComplete="off"
                          spellCheck={false}
                          data-lpignore="true"
                          value={form.upload_post_user || ''}
                          onChange={(e) => setVal('upload_post_user', e.target.value)}
                          placeholder="e.g. my_brand_studio"
                          className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 font-mono text-xs text-white"
                        />
                      </div>
                      {renderSecretInput('upload_post_api_key', 'Upload-Post API Key', 'Paste key...', 'upload_post')}
                    </div>
                  )}

                  {easyHubMode === 'postiz' && (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {renderSecretInput('postiz_api_key', 'Postiz API Key', 'Paste key...', 'postiz')}
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-300">Postiz URL</label>
                        <input
                          type="text"
                          name="vault_field_postiz_url"
                          autoComplete="off"
                          value={form.postiz_endpoint || ''}
                          onChange={(e) => setVal('postiz_endpoint', e.target.value)}
                          className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 font-mono text-xs text-white"
                        />
                      </div>
                    </div>
                  )}

                  {easyHubMode === 'webhook' && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        name="vault_field_webhook_url"
                        autoComplete="off"
                        value={form.custom_webhook_url || ''}
                        onChange={(e) => setVal('custom_webhook_url', e.target.value)}
                        placeholder="https://hook.eu2.make.com/..."
                        className="flex-1 rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 font-mono text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleTest('webhook')}
                        className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-200 cursor-pointer"
                      >
                        Verify
                      </button>
                    </div>
                  )}
                </div>

                {/* Optional YouTube Trends Search Key & ManyChat Auto-DM */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {renderSecretInput('youtube_api_key', 'YouTube Trends Key (Optional — Trend Radar)', 'AIzaSy...', 'youtube')}
                  {renderSecretInput('manychat_api_key', 'ManyChat Key (Optional — IG Comment Auto-DM)', 'Paste ManyChat key...', 'manychat')}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 2: DEDICATED TELEGRAM 2-WAY PHONE REMOTE ================= */}
      {subTab === 'telegram' && (
        <div className="space-y-5">
          {/* Visual 2-Way Purpose Explainer (Why Telegram is Separate from Social Channels) */}
          <div className="rounded-2xl border border-sky-500/30 bg-[#10141F] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <SocialBadgeIcon platform="telegram" size="md" />
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-extrabold text-white">
                      {langUI === 'bn' ? 'টেলিগ্রাম — আপনার পকেট রিমোট কন্ট্রোল ও মোবাইল ইনবক্স' : 'Telegram — Your Pocket Remote Control & Video Inbox'}
                    </h2>
                  </div>
                  <p className="text-xs text-slate-400">
                    {langUI === 'bn'
                      ? 'এটি কোনো পাবলিক সোশ্যাল ফিড নয় — এটি দিয়ে আপনি ফোন থেকেই সব ভিডিও অ্যাপ্রুভ ও ডাইরেক্ট আপলোড করতে পারবেন।'
                      : 'Not a public social feed — Telegram is your private 2-way remote to approve AI reels and upload videos straight from your phone.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {guideButton('telegram')}
                {statusPill(!!metaByKey.telegram_bot_token?.configured)}
              </div>
            </div>

            {/* 2 Visual Workflow Lanes */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Lane 1: Mode 1 Auto-Pilot 1-Tap Approve */}
              <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C8FF00]/15 px-2.5 py-0.5 text-[10px] font-extrabold text-[#C8FF00]">
                    <Smartphone className="h-3 w-3" />
                    {langUI === 'bn' ? 'কাজ ১ · ১-ট্যাপ অ্যাপ্রুভাল (মোড ১)' : 'ROLE 1 · 1-TAP APPROVAL (MODE 1)'}
                  </span>
                  <span className="text-[10px] font-bold text-slate-400">Auto-Pilot</span>
                </div>
                <div className="flex items-center justify-between gap-1.5 text-[11px]">
                  <div className="flex-1 rounded-xl border border-slate-800 bg-[#10141F] px-2.5 py-2 text-center font-semibold text-slate-300">
                    {langUI === 'bn' ? 'AI রিল তৈরি' : 'AI Makes Reel'}
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                  <div className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-sky-500/40 bg-sky-500/10 px-2.5 py-2 text-center font-bold text-sky-400">
                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                    <span>{langUI === 'bn' ? 'ফোনে Yes ট্যাপ' : 'Tap Yes on Phone'}</span>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <div className="flex-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-2 text-center font-bold text-emerald-400">
                    {langUI === 'bn' ? 'অটো শিডিউল' : 'Auto-Posted'}
                  </div>
                </div>
              </div>

              {/* Lane 2: Mode 2 Direct Phone Video Upload */}
              <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-sky-400">
                    <UploadCloud className="h-3 w-3" />
                    {langUI === 'bn' ? 'কাজ ২ · ফোন থেকে ডাইরেক্ট আপলোড (মোড ২)' : 'ROLE 2 · DIRECT PHONE UPLOAD (MODE 2)'}
                  </span>
                  <span className="text-[10px] font-bold text-slate-400">Any Video</span>
                </div>
                <div className="flex items-center justify-between gap-1.5 text-[11px]">
                  <div className="flex-1 rounded-xl border border-slate-800 bg-[#10141F] px-2.5 py-2 text-center font-semibold text-slate-300">
                    {langUI === 'bn' ? 'বটে ভিডিও পাঠান' : 'Send Video to Bot'}
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                  <div className="flex-1 rounded-xl border border-sky-500/40 bg-sky-500/10 px-2.5 py-2 text-center font-bold text-sky-400">
                    {langUI === 'bn' ? 'অটো ইনবক্স সিঙ্ক' : 'Studio Syncs It'}
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <div className="flex-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-2 text-center font-bold text-emerald-400">
                    {langUI === 'bn' ? 'সব চ্যানেলে পোস্ট' : 'All 4 Channels'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Telegram Credentials Form Card */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-8 rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
              <h3 className="text-sm font-extrabold text-white">
                {langUI === 'bn' ? 'টেলিগ্রাম বট কানেকশন সেটআপ' : 'Connect Your Personal Telegram Bot'}
              </h3>
              {renderSecretInput('telegram_bot_token', 'Telegram Bot Token (from @BotFather)', '123456789:AAH...', 'telegram')}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">Your Telegram Chat ID (from @userinfobot)</label>
                <input
                  type="text"
                  name="vault_field_tg_chat_num"
                  autoComplete="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  value={form.telegram_chat_id || ''}
                  onChange={(e) => setVal('telegram_chat_id', e.target.value)}
                  placeholder="e.g. 582910421"
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3.5 py-2.5 font-mono text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
            </div>

            {/* Quick KPI Fact Box */}
            <div className="lg:col-span-4 rounded-2xl border border-slate-800 bg-[#10141F] p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {langUI === 'bn' ? 'টেলিগ্রাম বট হাইলাইটস' : 'Quick Overview'}
                </h3>
                <div className="space-y-2">
                  {[
                    { k: langUI === 'bn' ? 'খরচ' : 'Cost', v: langUI === 'bn' ? 'আজীবন ফ্রি (১০০%)' : '100% Free Forever', c: 'text-emerald-400' },
                    { k: langUI === 'bn' ? 'সেটআপ সময়' : 'Setup Time', v: langUI === 'bn' ? '১ মিনিটের কম' : 'Under 60 Seconds', c: 'text-[#C8FF00]' },
                    { k: langUI === 'bn' ? 'সিকিউরিটি' : 'Privacy', v: langUI === 'bn' ? 'শুধু আপনার ব্যক্তিগত চ্যাট' : 'Private to Your Chat ID', c: 'text-sky-400' },
                  ].map((item, i) => (
                    <div key={i} className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs">
                      <span className="text-slate-400">{item.k}</span>
                      <span className={`font-bold ${item.c}`}>{item.v}</span>
                    </div>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideProvider('telegram')}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#C8FF00]/40 bg-[#C8FF00]/12 px-4 py-2.5 text-xs font-bold text-[#C8FF00] hover:bg-[#C8FF00]/20 cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5" />
                {langUI === 'bn' ? 'স্টেপ-বাই-স্টেপ গাইড দেখুন' : 'Open Step-by-Step Guide'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 3: GLOBAL DYNAMIC AI CREDENTIALS VAULT ================= */}
      {subTab === 'ai_voice' && (
        <div className="space-y-5">
          <DynamicAiVaultPanel
            credentials={aiCredentials}
            catalog={aiCatalog}
            priorities={aiPriorities}
            ttsVoices={ttsVoices}
            routingJson={form.agent_routing_json || '{}'}
            langUI={langUI}
            onChanged={() => {
              loadAiCredentials();
              onSaved();
            }}
            onJumpToAgents={() => setSubTab('strategy')}
          />
        </div>
      )}

      {/* ================= TAB 4: VIDEO, VOICE & CAPTIONS ================= */}
      {subTab === 'video' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
              <div className="rounded-xl bg-[#C8FF00]/15 p-2 text-[#C8FF00]">
                <Clapperboard className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">Video Format & Quality</h2>
                <p className="text-[11px] text-slate-400">Choose your video shape, smoothness & style</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                { id: '1080x1920', ratio: '9:16', label: 'Reels HD', box: 'h-9 w-5' },
                { id: '720x1280', ratio: '9:16', label: 'Fast 720p', box: 'h-8 w-4' },
                { id: '1080x1080', ratio: '1:1', label: 'Square', box: 'h-7 w-7' },
                { id: '1920x1080', ratio: '16:9', label: 'YouTube', box: 'h-5 w-9' },
              ].map((opt) => {
                const active = (form.video_resolution || '1080x1920') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setVal('video_resolution', opt.id)}
                    className={`flex flex-col items-center justify-center rounded-xl border p-2.5 transition cursor-pointer ${
                      active ? 'border-[#C8FF00] bg-[#C8FF00]/12' : 'border-slate-800 bg-[#0A0D14] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex h-10 items-center justify-center">
                      <div
                        className={`${opt.box} rounded border-2 ${
                          active ? 'border-[#C8FF00] bg-[#C8FF00]/20' : 'border-slate-500 bg-slate-800'
                        }`}
                      />
                    </div>
                    <span className="mt-1 font-mono text-[11px] font-bold text-white">{opt.ratio}</span>
                    <span className="text-[10px] text-slate-400">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Smoothness</label>
                <select
                  value={form.video_fps || '30'}
                  onChange={(e) => setVal('video_fps', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                >
                  <option value="24">24 FPS (Film)</option>
                  <option value="30">30 FPS (Rec)</option>
                  <option value="60">60 FPS (Ultra)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Quality</label>
                <select
                  value={form.video_crf || '21'}
                  onChange={(e) => setVal('video_crf', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                >
                  <option value="18">Ultra HD</option>
                  <option value="21">Balanced HD (Rec)</option>
                  <option value="25">Fast Light</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Default Look</label>
                <select
                  value={form.default_visual_style || 'auto_adaptive'}
                  onChange={(e) => setVal('default_visual_style', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                >
                  <option value="auto_adaptive">Auto-Adaptive (Trend AI · Human / Vector / 3D)</option>
                  <option value="cinematic_human">Photorealistic Human & Lifestyle</option>
                  <option value="motion_cards">Motion Cards</option>
                  <option value="blocky_3d">Blocky 3D</option>
                  <option value="stick_figures">Stick Figures</option>
                  <option value="linocut">Linocut</option>
                  <option value="cats">Mascot Cats</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  {langUI === 'bn' ? 'ভিডিও থিম (লাইট / ডার্ক)' : 'Video Brightness / Theme'}
                </label>
                <select
                  value={form.video_theme_mode || 'auto_mix'}
                  onChange={(e) => setVal('video_theme_mode', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                >
                  <option value="auto_mix">Auto Mix (Bright Light + Dark Studio)</option>
                  <option value="light">Bright Daylight / Light Studio</option>
                  <option value="dark">Dark Cinematic Studio</option>
                </select>
              </div>
            </div>

            <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-3 text-xs font-semibold text-slate-200 cursor-pointer">
              <span>Smooth Zoom Motion Effect</span>
              <input
                type="checkbox"
                checked={(form.ken_burns_motion || 'true') === 'true'}
                onChange={(e) => setVal('ken_burns_motion', e.target.checked ? 'true' : 'false')}
                className="accent-[#C8FF00]"
              />
            </label>
          </div>

          {/* Captions & Brand */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
              <div className="rounded-xl bg-purple-500/15 p-2 text-purple-400">
                <Palette className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">Subtitles & Brand Look</h2>
                <p className="text-[11px] text-slate-400">Word-by-word captions, watermark & brand color</p>
              </div>
            </div>

            <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-xs font-semibold text-slate-200 cursor-pointer">
              <span>Show Animated Subtitles (Recommended)</span>
              <input
                type="checkbox"
                checked={(form.caption_enabled || 'true') === 'true'}
                onChange={(e) => setVal('caption_enabled', e.target.checked ? 'true' : 'false')}
                className="accent-[#C8FF00]"
              />
            </label>

            {(form.caption_enabled || 'true') === 'true' && (
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-400">Words / Line</label>
                  <select
                    value={form.caption_words_per_chunk || '4'}
                    onChange={(e) => setVal('caption_words_per_chunk', e.target.value)}
                    className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-2.5 py-2 text-xs text-white"
                  >
                    <option value="2">2 words</option>
                    <option value="3">3 words</option>
                    <option value="4">4 words (Rec)</option>
                    <option value="5">5 words</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-400">Text Size</label>
                  <input
                    type="number"
                    min={36}
                    max={88}
                    value={form.caption_font_size || '62'}
                    onChange={(e) => setVal('caption_font_size', e.target.value)}
                    className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-400">Position</label>
                  <select
                    value={form.caption_position || 'bottom'}
                    onChange={(e) => setVal('caption_position', e.target.value)}
                    className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-2.5 py-2 text-xs text-white"
                  >
                    <option value="bottom">Bottom (Rec)</option>
                    <option value="center">Center</option>
                    <option value="top">Top</option>
                  </select>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Brand Handle Watermark</label>
                <input
                  value={form.brand_handle || ''}
                  onChange={(e) => setVal('brand_handle', e.target.value)}
                  placeholder="@YOURBRAND"
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 font-mono text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">Brand Highlight Color</label>
                <div className="flex items-center gap-1.5">
                  {ACCENT_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setVal('accent_color', c)}
                      className={`h-7 w-7 rounded-lg border-2 transition cursor-pointer ${
                        form.accent_color === c ? 'border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Voiceover Selection (100% Dynamic Cascading by Selected Engine!) */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4 xl:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl bg-sky-500/15 p-2 text-sky-400">
                  <Mic className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">Voice & Speaking Speed</h2>
                  <p className="text-[11px] text-slate-400">
                    {langUI === 'bn'
                      ? 'ভয়েস ইঞ্জিন বদলালেই ওই ইঞ্জিনের আসল Male/Female (English ও বাংলা) ভয়েস অটো চলে আসবে'
                      : 'Voice options dynamically update to match the exact Male/Female voices of your selected engine'}
                  </p>
                </div>
              </div>
              {(form.tts_provider || 'edge_tts') === 'elevenlabs' && (
                <span className="rounded-full border border-purple-500/35 bg-purple-500/10 px-2.5 py-0.5 text-[10px] font-bold text-purple-300">
                  {ttsVoices?.elevenlabs?.live_fetched
                    ? langUI === 'bn'
                      ? `ElevenLabs অ্যাকাউন্ট থেকে লাইভ (${ttsVoices.elevenlabs.en.length}টি ভয়েস)`
                      : `Live from ElevenLabs (${ttsVoices.elevenlabs.en.length} voices)`
                    : 'ElevenLabs Multilingual Voices'}
                </span>
              )}
            </div>

            {(() => {
              const eng = form.tts_provider || 'edge_tts';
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
              const elModels = ttsVoices?.elevenlabs?.models || [
                { id: 'eleven_multilingual_v2', label: 'Multilingual v2 (Best EN + বাংলা)' },
                { id: 'eleven_flash_v2_5', label: 'Flash v2.5 (50% Cheaper · EN + বাংলা)' },
              ];
              const oaiVoices = ttsVoices?.openai_tts?.en || [
                { id: 'onyx', label: 'Onyx — Male (Deep Creator · EN + বাংলা)' },
                { id: 'nova', label: 'Nova — Female (Energetic · EN + বাংলা)' },
              ];
              const oaiModels = ttsVoices?.openai_tts?.models || [
                { id: 'tts-1', label: 'TTS-1 (Fast · Low Cost)' },
                { id: 'tts-1-hd', label: 'TTS-1 HD (Studio Clarity)' },
              ];

              return (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">Voice Engine</label>
                    <select
                      value={eng}
                      onChange={(e) => setVal('tts_provider', e.target.value)}
                      className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                    >
                      <option value="edge_tts">Built-in Free Voice (EN + বাংলা)</option>
                      <option value="elevenlabs">ElevenLabs Premium</option>
                      <option value="openai_tts">OpenAI GPT Voice</option>
                    </select>
                  </div>

                  {eng === 'edge_tts' && (
                    <>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-300">English Voice (Male / Female)</label>
                        <select
                          value={form.edge_voice_en || 'en-GB-RyanNeural'}
                          onChange={(e) => setVal('edge_voice_en', e.target.value)}
                          className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                        >
                          {edgeEn.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-300">Bengali Voice (বাংলা · Male / Female)</label>
                        <select
                          value={form.edge_voice_bn || 'bn-BD-PradeepNeural'}
                          onChange={(e) => setVal('edge_voice_bn', e.target.value)}
                          className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                        >
                          {edgeBn.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-300">Speaking Speed</label>
                        <select
                          value={form.tts_speech_rate || '+4%'}
                          onChange={(e) => setVal('tts_speech_rate', e.target.value)}
                          className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                        >
                          <option value="-5%">Calm (-5%)</option>
                          <option value="+0%">Normal (0%)</option>
                          <option value="+4%">Energetic (+4% · Rec)</option>
                          <option value="+10%">Fast (+10%)</option>
                        </select>
                      </div>
                    </>
                  )}

                  {eng === 'elevenlabs' && (
                    <>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-300">ElevenLabs English Voice</label>
                        <select
                          value={form.elevenlabs_voice_en || form.elevenlabs_voice_id || elVoices[0]?.id}
                          onChange={(e) => {
                            setVal('elevenlabs_voice_en', e.target.value);
                            setVal('elevenlabs_voice_id', e.target.value);
                          }}
                          className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                        >
                          {elVoices.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-300">ElevenLabs Bengali Voice (বাংলা)</label>
                        <select
                          value={form.elevenlabs_voice_bn || form.elevenlabs_voice_id || elVoices[0]?.id}
                          onChange={(e) => setVal('elevenlabs_voice_bn', e.target.value)}
                          className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                        >
                          {elVoices.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-300">ElevenLabs Model</label>
                        <select
                          value={form.elevenlabs_model || 'eleven_multilingual_v2'}
                          onChange={(e) => setVal('elevenlabs_model', e.target.value)}
                          className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                        >
                          {elModels.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}

                  {eng === 'openai_tts' && (
                    <>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-300">OpenAI English Voice</label>
                        <select
                          value={form.openai_voice_en || 'onyx'}
                          onChange={(e) => setVal('openai_voice_en', e.target.value)}
                          className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                        >
                          {oaiVoices.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-300">OpenAI Bengali Voice (বাংলা)</label>
                        <select
                          value={form.openai_voice_bn || 'nova'}
                          onChange={(e) => setVal('openai_voice_bn', e.target.value)}
                          className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                        >
                          {oaiVoices.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-300">OpenAI Voice Model</label>
                        <select
                          value={form.openai_tts_model || 'tts-1'}
                          onChange={(e) => setVal('openai_tts_model', e.target.value)}
                          className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                        >
                          {oaiModels.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
                </div>
              );
            })()}

            {/* Background Music (BGM + Auto-Ducking) Defaults — Hides Volume/Duck when 'none'! */}
            <div className="grid grid-cols-1 gap-4 border-t border-slate-800 pt-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Default Background Music</label>
                <select
                  value={form.bgm_default_mood || 'tech_pulse'}
                  onChange={(e) => setVal('bgm_default_mood', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="none">No Music (Voice Only)</option>
                  <option value="tech_pulse">Tech Pulse (Recommended)</option>
                  <option value="lo_fi">Chill Lo-Fi</option>
                  <option value="cinematic">Cinematic Story</option>
                  <option value="upbeat">Upbeat Creator</option>
                </select>
              </div>
              {(form.bgm_default_mood || 'tech_pulse') !== 'none' && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">Music Volume Level</label>
                    <select
                      value={form.bgm_volume || '0.14'}
                      onChange={(e) => setVal('bgm_volume', e.target.value)}
                      className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                    >
                      <option value="0.08">Subtle (8%)</option>
                      <option value="0.14">Balanced (14% · Rec)</option>
                      <option value="0.22">Present (22%)</option>
                    </select>
                  </div>
                  <label className="flex items-center justify-between self-end rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-xs font-semibold text-slate-200 cursor-pointer">
                    <span>Auto-Lower Music Under Voice</span>
                    <input
                      type="checkbox"
                      checked={(form.bgm_auto_duck || 'true') === 'true'}
                      onChange={(e) => setVal('bgm_auto_duck', e.target.checked ? 'true' : 'false')}
                      className="accent-[#C8FF00]"
                    />
                  </label>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 5: BRAND STYLE & WRITING ================= */}
      {/* ================= TAB 5: BRAND STYLE, DYNAMIC SKILLS, SOURCES & AGENT PROMPTS ================= */}
      {subTab === 'strategy' && (
        <div className="space-y-5">
          <BrandKitStudio form={form} langUI={langUI} onChange={setVal} onLogoSaved={onSaved} />

          <AgentBrainStudio
            form={form}
            metaByKey={metaByKey}
            credentials={aiCredentials}
            catalog={aiCatalog}
            ttsVoices={ttsVoices}
            langUI={langUI}
            onChange={setVal}
            onJumpToCredentials={() => setSubTab('ai_voice')}
          />

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <h2 className="text-sm font-bold text-white">Writing Assistant & Quality Checks</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Preferred Writer</label>
                <select
                  value={form.primary_llm || 'claude'}
                  onChange={(e) => setVal('primary_llm', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="claude">Anthropic Claude</option>
                  <option value="gemini">Google Gemini</option>
                  <option value="openrouter">OpenRouter (All-in-One)</option>
                  <option value="openai">OpenAI GPT</option>
                  <option value="groq">Groq Cloud</option>
                  <option value="deepseek">DeepSeek</option>
                  <option value="openai_compatible">Custom / Local Ollama</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Video Length (Scenes)</label>
                <select
                  value={form.scene_count || '5'}
                  onChange={(e) => setVal('scene_count', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="3">Short (~20 sec)</option>
                  <option value="5">Standard (~35-45 sec · Rec)</option>
                  <option value="7">Detailed (~60 sec)</option>
                </select>
              </div>
            </div>
            <div className="space-y-2.5">
              <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-3 text-xs text-slate-200 cursor-pointer">
                <span>Auto Fact-Check & Fix Overstatements</span>
                <input
                  type="checkbox"
                  checked={(form.enable_fact_check || 'true') === 'true'}
                  onChange={(e) => setVal('enable_fact_check', e.target.checked ? 'true' : 'false')}
                  className="accent-[#C8FF00]"
                />
              </label>
              <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-3 text-xs text-slate-200 cursor-pointer">
                <span>Auto Visual Quality Check</span>
                <input
                  type="checkbox"
                  checked={(form.enable_frame_check || 'true') === 'true'}
                  onChange={(e) => setVal('enable_frame_check', e.target.checked ? 'true' : 'false')}
                  className="accent-[#C8FF00]"
                />
              </label>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <h2 className="text-sm font-bold text-white">Your Brand Voice & Audience</h2>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Main Topic</label>
                <input
                  value={form.default_niche || ''}
                  onChange={(e) => setVal('default_niche', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Language</label>
                <select
                  value={form.default_language || 'en'}
                  onChange={(e) => setVal('default_language', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                >
                  <option value="en">English</option>
                  <option value="bn">বাংলা</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Comment Word</label>
                <input
                  value={form.default_cta_keyword || ''}
                  onChange={(e) => setVal('default_cta_keyword', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 font-mono text-xs text-[#C8FF00]"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">Speaking Tone</label>
              <input
                value={form.brand_tone || ''}
                onChange={(e) => setVal('brand_tone', e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">Custom Brand Rules</label>
              <textarea
                rows={2}
                value={form.custom_system_instructions || ''}
                onChange={(e) => setVal('custom_system_instructions', e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
              />
            </div>
          </div>
          </div>
        </div>
      )}

      {/* ================= TAB 6: SCHEDULE & AUTO-GROWTH ================= */}
      {subTab === 'automation' && (() => {
        interface AutoSlot {
          id: string;
          label: string;
          enabled: boolean;
          generate_time: string;
          publish_time: string;
          platforms: string[];
          language: string;
          style: string;
        }
        let parsedSlots: AutoSlot[] = [];
        try {
          const raw = JSON.parse(form.autopilot_slots_json || '[]');
          if (Array.isArray(raw)) parsedSlots = raw;
        } catch {
          parsedSlots = [];
        }
        const saveSlots = (next: AutoSlot[]) => setVal('autopilot_slots_json', JSON.stringify(next));
        const addSlot = () => {
          const idx = parsedSlots.length + 1;
          const defaultGen = idx === 1 ? '09:00' : idx === 2 ? '16:00' : '20:00';
          const defaultPub = idx === 1 ? '11:00' : idx === 2 ? '19:00' : '21:30';
          const defaultPlats =
            idx === 1
              ? ['facebook_reels', 'instagram']
              : idx === 2
              ? ['youtube_shorts', 'tiktok']
              : ['instagram', 'facebook_reels', 'tiktok', 'youtube_shorts'];
          saveSlots([
            ...parsedSlots,
            {
              id: `slot_${Date.now().toString(36)}`,
              label: langUI === 'bn' ? `স্লট ${idx}` : `Daily Slot ${idx}`,
              enabled: true,
              generate_time: defaultGen,
              publish_time: defaultPub,
              platforms: defaultPlats,
              language: form.default_language || 'bn',
              style: form.default_visual_style || 'motion_cards',
            },
          ]);
        };
        const applyTwoSlotSplit = () => {
          saveSlots([
            {
              id: 'slot_morning',
              label: langUI === 'bn' ? 'সকাল · FB ও Instagram' : 'Morning · FB + IG',
              enabled: true,
              generate_time: '09:00',
              publish_time: '11:00',
              platforms: ['facebook_reels', 'instagram'],
              language: form.default_language || 'bn',
              style: form.default_visual_style || 'motion_cards',
            },
            {
              id: 'slot_evening',
              label: langUI === 'bn' ? 'সন্ধ্যা · YouTube ও TikTok' : 'Evening · YT + TikTok',
              enabled: true,
              generate_time: '16:30',
              publish_time: '19:00',
              platforms: ['youtube_shorts', 'tiktok'],
              language: form.default_language || 'bn',
              style: form.default_visual_style || 'blocky_3d',
            },
          ]);
        };
        const updateSlot = (id: string, patch: Partial<AutoSlot>) =>
          saveSlots(parsedSlots.map((s) => (s.id === id ? { ...s, ...patch } : s)));
        const toggleSlotPlatform = (slot: AutoSlot, pid: string) => {
          const exists = slot.platforms.includes(pid);
          const nextP = exists ? slot.platforms.filter((x) => x !== pid) : [...slot.platforms, pid];
          updateSlot(slot.id, { platforms: nextP.length ? nextP : [pid] });
        };
        const removeSlot = (id: string) => saveSlots(parsedSlots.filter((s) => s.id !== id));
        const growthInterval = form.growth_analysis_interval_days ?? '3';

        return (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {/* LEFT: Multi-Slot Daily Auto-Pilot Scheduler */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-white">
                  {langUI === 'bn' ? 'মাল্টি-স্লট ডেইলি অটো-পাইলট শিডিউল' : 'Multi-Slot Daily Auto-Pilot Schedule'}
                </h2>
                <p className="text-[11px] text-slate-400">
                  {langUI === 'bn'
                    ? 'একদিনে একাধিক সময়ে ভিন্ন ভিন্ন চ্যানেল, ভাষা ও স্টাইলে অটো ভিডিও তৈরি ও পাবলিশ কনফিগার করুন।'
                    : 'Run multiple videos per day at different times to different channels, languages & visual styles.'}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={applyTwoSlotSplit}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/12 px-2.5 text-[11px] font-bold text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                >
                  <Zap className="h-3 w-3" />
                  {langUI === 'bn' ? '২× স্প্লিট প্রিসেট' : '2× Split Preset'}
                </button>
                <button
                  type="button"
                  onClick={addSlot}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#C8FF00] px-2.5 text-[11px] font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {langUI === 'bn' ? 'নতুন স্লট' : 'Add Slot'}
                </button>
              </div>
            </div>

            {/* Global Auto-Pilot Enable + Frequency + Approval */}
            <div className="grid grid-cols-2 gap-3">
              <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-xs font-semibold text-slate-200 cursor-pointer">
                <span>{langUI === 'bn' ? 'অটো-পাইলট চালু' : 'Auto-Pilot Active'}</span>
                <input
                  type="checkbox"
                  checked={(form.autopilot_enabled || 'true') === 'true'}
                  onChange={(e) => setVal('autopilot_enabled', e.target.checked ? 'true' : 'false')}
                  className="accent-[#C8FF00]"
                />
              </label>
              {(form.autopilot_enabled || 'true') === 'true' ? (
                <select
                  value={form.autopilot_frequency || 'daily'}
                  onChange={(e) => setVal('autopilot_frequency', e.target.value)}
                  className="rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2.5 text-xs text-white"
                >
                  <option value="daily">{langUI === 'bn' ? 'প্রতিদিন (রেকমেন্ডেড)' : 'Every Day (Rec)'}</option>
                  <option value="every_2_days">{langUI === 'bn' ? '২ দিন পরপর' : 'Every 2 Days'}</option>
                  <option value="weekdays">{langUI === 'bn' ? 'শুধু কর্মদিবস' : 'Weekdays Only'}</option>
                </select>
              ) : (
                <div className="flex items-center rounded-xl border border-slate-800/70 bg-[#0A0D14] px-3 text-[11px] text-slate-400">
                  {langUI === 'bn' ? 'ম্যানুয়াল মোড চালু' : 'Manual on-demand mode'}
                </div>
              )}
            </div>

            {/* Configured Multi-Slots List OR Default Single Slot */}
            {parsedSlots.length > 0 ? (
              <div className="space-y-2.5">
                {parsedSlots.map((slot) => (
                  <div
                    key={slot.id}
                    className={`rounded-xl border p-3 space-y-2.5 transition ${
                      slot.enabled ? 'border-slate-700 bg-[#0A0D14]' : 'border-slate-800/70 bg-[#0A0D14]/60 opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={slot.enabled}
                          onChange={(e) => updateSlot(slot.id, { enabled: e.target.checked })}
                          className="accent-[#C8FF00]"
                        />
                        <input
                          value={slot.label}
                          onChange={(e) => updateSlot(slot.id, { label: e.target.value })}
                          className="w-full max-w-[200px] rounded-lg border border-slate-800 bg-[#080B12] px-2.5 py-1 text-xs font-bold text-white"
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        {PLATFORM_META.map((ch) => {
                          const on = slot.platforms.includes(ch.id);
                          return (
                            <button
                              key={ch.id}
                              type="button"
                              onClick={() => toggleSlotPlatform(slot, ch.id)}
                              title={ch.name}
                              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition cursor-pointer ${
                                on
                                  ? 'border-[#C8FF00] bg-[#C8FF00]/18'
                                  : 'border-slate-800 bg-[#10141F] opacity-40 hover:opacity-80'
                              }`}
                            >
                              <SocialBadgeIcon platform={ch.id} size="sm" />
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => removeSlot(slot.id)}
                          title="Delete slot"
                          className="ml-1 rounded-lg p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div>
                        <label className="mb-0.5 block text-[10px] font-bold text-slate-400">
                          {langUI === 'bn' ? 'জেনারেট টাইম' : 'Generate'}
                        </label>
                        <input
                          type="time"
                          value={slot.generate_time}
                          onChange={(e) => updateSlot(slot.id, { generate_time: e.target.value })}
                          className="w-full rounded-lg border border-slate-800 bg-[#080B12] px-2 py-1.5 text-[11px] text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[10px] font-bold text-slate-400">
                          {langUI === 'bn' ? 'পাবলিশ টাইম' : 'Publish'}
                        </label>
                        <input
                          type="time"
                          value={slot.publish_time}
                          onChange={(e) => updateSlot(slot.id, { publish_time: e.target.value })}
                          className="w-full rounded-lg border border-slate-800 bg-[#080B12] px-2 py-1.5 text-[11px] text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[10px] font-bold text-slate-400">
                          {langUI === 'bn' ? 'ভাষা' : 'Language'}
                        </label>
                        <select
                          value={slot.language}
                          onChange={(e) => updateSlot(slot.id, { language: e.target.value })}
                          className="w-full rounded-lg border border-slate-800 bg-[#080B12] px-2 py-1.5 text-[11px] text-white"
                        >
                          <option value="bn">বাংলা</option>
                          <option value="en">EN</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[10px] font-bold text-slate-400">
                          {langUI === 'bn' ? 'স্টাইল' : 'Style'}
                        </label>
                        <select
                          value={slot.style}
                          onChange={(e) => updateSlot(slot.id, { style: e.target.value })}
                          className="w-full rounded-lg border border-slate-800 bg-[#080B12] px-2 py-1.5 text-[11px] text-white"
                        >
                          <option value="auto_adaptive">Auto-Adaptive (Trend AI)</option>
                          <option value="cinematic_human">Human / Realistic</option>
                          <option value="motion_cards">Motion Cards</option>
                          <option value="blocky_3d">Blocky 3D</option>
                          <option value="stick_figures">Stick Figures</option>
                          <option value="linocut">Linocut</option>
                          <option value="cats">Mascot Cats</option>
                        </select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  {PLATFORM_META.map((ch) => {
                    const on = activeDefaultPlatforms.includes(ch.id);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => toggleDefaultPlatform(ch.id)}
                        className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition cursor-pointer ${
                          on
                            ? 'border-[#C8FF00]/60 bg-[#C8FF00]/12 text-white'
                            : 'border-slate-800 bg-[#0A0D14] text-slate-400'
                        }`}
                      >
                        <SocialBadgeIcon platform={ch.id} size="sm" />
                        <span className="truncate">{ch.name}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">Daily Generate Time</label>
                    <input
                      type="time"
                      value={form.daily_research_time || '06:00'}
                      onChange={(e) => setVal('daily_research_time', e.target.value)}
                      className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">Best Posting Time</label>
                    <input
                      type="time"
                      value={form.daily_publish_time || '19:00'}
                      onChange={(e) => setVal('daily_publish_time', e.target.value)}
                      className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>
              </>
            )}

            <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-3 text-xs text-slate-200 cursor-pointer">
              <span>{langUI === 'bn' ? 'পোস্ট করার আগে আমার অ্যাপ্রুভাল নিন (রেকমেন্ডেড)' : 'Ask My Approval Before Posting (Recommended)'}</span>
              <input
                type="checkbox"
                checked={(form.require_human_approval || 'true') === 'true'}
                onChange={(e) => setVal('require_human_approval', e.target.checked ? 'true' : 'false')}
                className="accent-[#C8FF00]"
              />
            </label>
          </div>

          {/* RIGHT: Configurable Smart Growth Analysis Schedule + Thresholds */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#C8FF00]" />
              <h2 className="text-sm font-bold text-white">
                {langUI === 'bn' ? 'স্মার্ট গ্রোথ অ্যানালাইসিস ও থ্রেশহোল্ড' : 'Smart Growth Analysis Schedule & Thresholds'}
              </h2>
            </div>

            {/* Configurable Growth Analysis Interval & Time */}
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-white">
                  {langUI === 'bn' ? 'অটো গ্রোথ অ্যানালাইসিস কত দিন পরপর চলবে?' : 'Auto Growth Analysis Frequency'}
                </div>
                {(() => {
                  const activeSlotCount = Math.max(1, parsedSlots.filter((s) => s.enabled !== false).length);
                  const rawDays = parseInt(growthInterval || '3', 10);
                  const effDays = rawDays > 0 ? rawDays : 3;
                  const freq = (form.autopilot_frequency || 'daily').toLowerCase();
                  const activeDays =
                    freq === 'every_2_days'
                      ? Math.max(1, Math.ceil(effDays / 2))
                      : freq === 'weekdays'
                      ? Math.max(1, Math.round((effDays * 5) / 7))
                      : freq === 'weekly'
                      ? Math.max(1, Math.ceil(effDays / 7))
                      : effDays;
                  const batchCount = Math.max(3, Math.min(14, activeSlotCount * activeDays));
                  return (
                    <span className="rounded-full border border-[#C8FF00]/45 bg-[#C8FF00]/15 px-2.5 py-0.5 font-mono text-[10px] font-extrabold text-[#C8FF00]">
                      {langUI === 'bn'
                        ? `প্রতি রানে ${batchCount}টি স্ক্রিপ্ট (${activeSlotCount} স্লট × ${activeDays} দিন)`
                        : `${batchCount} scripts / run (${activeSlotCount} slots × ${activeDays}d)`}
                    </span>
                  );
                })()}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-300">
                    {langUI === 'bn' ? 'অ্যানালাইসিস ইন্টারভাল' : 'Run Interval'}
                  </label>
                  <select
                    value={growthInterval}
                    onChange={(e) => setVal('growth_analysis_interval_days', e.target.value)}
                    className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs font-semibold text-white"
                  >
                    <option value="1">{langUI === 'bn' ? 'প্রতিদিন (১ দিন পরপর)' : 'Every Day (1 day)'}</option>
                    <option value="2">{langUI === 'bn' ? 'প্রতি ২ দিন পরপর' : 'Every 2 Days'}</option>
                    <option value="3">{langUI === 'bn' ? 'প্রতি ৩ দিন পরপর (রেকমেন্ডেড)' : 'Every 3 Days (Recommended)'}</option>
                    <option value="5">{langUI === 'bn' ? 'প্রতি ৫ দিন পরপর' : 'Every 5 Days'}</option>
                    <option value="7">{langUI === 'bn' ? 'সপ্তাহে ১ বার (৭ দিন)' : 'Weekly (Every 7 Days)'}</option>
                    <option value="0">{langUI === 'bn' ? 'শুধু ম্যানুয়াল (অটো বন্ধ)' : 'Manual Only (Auto Off)'}</option>
                  </select>
                </div>
                {growthInterval !== '0' ? (
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-300">
                      {langUI === 'bn' ? 'অ্যানালাইসিস রান টাইম' : 'Auto-Run Time'}
                    </label>
                    <input
                      type="time"
                      value={form.growth_analysis_time || '21:00'}
                      onChange={(e) => setVal('growth_analysis_time', e.target.value)}
                      className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                    />
                  </div>
                ) : (
                  <div className="flex items-end pb-1.5 text-[11px] text-slate-400">
                    {langUI === 'bn'
                      ? 'Growth & Insights থেকে যখন খুশি Run বাটনে চাপতে পারবেন।'
                      : 'Trigger anytime manually from Growth & Insights.'}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Viral Multiplier (×)</label>
                <input
                  type="number"
                  step="0.5"
                  value={form.outlier_multiplier_threshold || '10.0'}
                  onChange={(e) => setVal('outlier_multiplier_threshold', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 font-mono text-xs text-[#C8FF00]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">HIT Video Views Goal</label>
                <input
                  type="number"
                  step={1000}
                  value={form.hit_threshold_views || '50000'}
                  onChange={(e) => setVal('hit_threshold_views', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 font-mono text-xs text-[#C8FF00]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">New Hooks on HIT</label>
                <select
                  value={form.hit_ab_hooks_count || '3'}
                  onChange={(e) => setVal('hit_ab_hooks_count', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                >
                  <option value="2">2 New Openers</option>
                  <option value="3">3 New Openers (Rec)</option>
                  <option value="5">5 New Openers</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Lessons Used Per Video</label>
                <select
                  value={form.auto_inject_lessons_limit || '6'}
                  onChange={(e) => setVal('auto_inject_lessons_limit', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                >
                  <option value="3">Latest 3 Lessons</option>
                  <option value="6">Latest 6 Lessons (Rec)</option>
                  <option value="10">Latest 10 Lessons</option>
                </select>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Facebook Page & Instagram Picker Modal (opens right after Continue with Facebook / Instagram!) */}
      <DetailModal
        open={pagePickerOpen}
        onClose={() => setPagePickerOpen(false)}
        maxWidthClass="max-w-lg"
        badge="META ACCOUNT PICKER"
        title={langUI === 'bn' ? 'আপনার Facebook পেজ সিলেক্ট করুন' : 'Select Your Facebook Page'}
        subtitle={
          langUI === 'bn'
            ? 'যে পেজে রিলস পোস্ট করতে চান সেটি সিলেক্ট করুন (লিংক করা Instagram অটো কানেক্ট হবে)'
            : 'Choose which Facebook Page to publish to (linked Instagram Business connects automatically)'
        }
      >
        <div className="space-y-2.5">
          {availablePages.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0A0D14] p-6 text-center text-xs text-slate-400">
              {langUI === 'bn'
                ? 'কোনো পেজ পাওয়া যায়নি। আবার "Facebook দিয়ে লগইন" বাটনে ক্লিক করুন।'
                : 'No pages cached yet. Click "Continue with Facebook" to fetch your Pages.'}
            </div>
          ) : (
            availablePages.map((pg) => {
              const selected = pg.id === form.facebook_page_id;
              return (
                <button
                  key={pg.id}
                  type="button"
                  disabled={selectingPageId === pg.id}
                  onClick={() => handleSelectMetaPage(pg.id)}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                    selected
                      ? 'border-[#C8FF00] bg-[#C8FF00]/10'
                      : 'border-slate-800 bg-[#0A0D14] hover:border-[#C8FF00]/50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {pg.picture ? (
                      <img src={pg.picture} alt={pg.name} className="h-10 w-10 rounded-full object-cover border border-slate-700" />
                    ) : (
                      <SocialBadgeIcon platform="facebook" size="md" />
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-sm font-extrabold text-white">{pg.name}</div>
                      <div className="truncate text-[11px] text-slate-400">
                        {pg.category || 'Facebook Page'}
                        {pg.ig_username ? ` · IG @${pg.ig_username}` : ''}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-xl bg-[#C8FF00] px-3 py-1.5 text-[11px] font-extrabold text-slate-950">
                    {selectingPageId === pg.id
                      ? '...'
                      : selected
                      ? langUI === 'bn'
                        ? 'সিলেক্টেড ✓'
                        : 'Active ✓'
                      : langUI === 'bn'
                      ? 'সিলেক্ট'
                      : 'Select'}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </DetailModal>

      {/* Multi-App OAuth Connect Modal (Use Any Saved Developer App OR Add a New App ID + Secret!) */}
      <DetailModal
        open={!!oauthSetupModal}
        onClose={() => setOauthSetupModal(null)}
        maxWidthClass="max-w-2xl"
        badge={langUI === 'bn' ? 'মাল্টি-অ্যাপ ক্রেডেনশিয়াল কানেক্ট' : 'MULTI-APP CREDENTIAL CONNECT'}
        title={
          oauthSetupModal?.provider === 'youtube'
            ? langUI === 'bn'
              ? 'YouTube (Google) OAuth অ্যাপ ও চ্যানেল কানেক্ট'
              : 'YouTube (Google) OAuth Apps & Channel Connect'
            : oauthSetupModal?.provider === 'meta'
            ? langUI === 'bn'
              ? 'Facebook (Meta) OAuth অ্যাপ ও পেজ কানেক্ট'
              : 'Facebook (Meta) OAuth Apps & Page Connect'
            : oauthSetupModal?.provider === 'instagram'
            ? langUI === 'bn'
              ? 'Instagram OAuth অ্যাপ ও অ্যাকাউন্ট কানেক্ট'
              : 'Instagram OAuth Apps & Account Connect'
            : langUI === 'bn'
            ? 'TikTok OAuth অ্যাপ ও অ্যাকাউন্ট কানেক্ট'
            : 'TikTok OAuth Apps & Account Connect'
        }
        subtitle={
          langUI === 'bn'
            ? 'আগের সেভ করা ডেভেলপার অ্যাপ দিয়ে ১-ক্লিকে লগইন করুন অথবা আলাদা App ID ও Secret যোগ করুন (সব গ্লোবালি সেভ থাকবে)।'
            : 'Log in with any saved Developer App in 1 click, or add a separate App ID & Secret for another brand/client.'
        }
        footer={
          <>
            <button
              type="button"
              onClick={() => setOauthSetupModal(null)}
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-bold text-slate-300 cursor-pointer"
            >
              {langUI === 'bn' ? 'বন্ধ করুন' : 'Close'}
            </button>
            {oauthSetupModal?.mode === 'new_app' && (
              <button
                type="button"
                disabled={!!connectingProvider}
                onClick={handleSubmitOAuthAppSetup}
                className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-5 py-2 text-xs font-extrabold text-slate-950 cursor-pointer"
              >
                {connectingProvider && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {langUI === 'bn' ? 'অ্যাপ সেভ করে লগইনে যান →' : 'Save App & Login →'}
              </button>
            )}
          </>
        }
      >
        {oauthSetupModal && (() => {
          const prov = oauthSetupModal.provider;
          const platKey: 'facebook' | 'instagram' | 'youtube' | 'tiktok' = prov === 'meta' ? 'facebook' : prov;
          const rUri = oauthSetupModal.redirectUri;
          const provAccs = socialAccounts.filter((a) => a.platform === platKey);
          const activeAccId = socialAssigned[platKey] || '';
          const provApps = oauthApps.filter((a) => a.provider === prov);
          const curMode = oauthSetupModal.mode || (provAccs.length > 0 ? 'accounts' : provApps.length > 0 ? 'saved' : 'new_app');
          const steps: Array<{
            bn: string;
            en: string;
            path: string;
            linkUrl?: string;
            linkLabelBn?: string;
            linkLabelEn?: string;
            copyText?: string;
          }> =
            prov === 'meta'
              ? [
                  {
                    bn: 'Meta for Developers-এ "Create App" → "Business" সিলেক্ট করে অ্যাপ তৈরি করুন।',
                    en: 'Open Meta for Developers → "Create App" → "Business" → create your app.',
                    path: 'Meta Developers → My Apps → Create App',
                    linkUrl: 'https://developers.facebook.com/apps/create/',
                    linkLabelBn: 'Meta অ্যাপ তৈরি ↗',
                    linkLabelEn: 'Create Meta App ↗',
                  },
                  {
                    bn: 'Facebook Login for Business → Settings → "Valid OAuth Redirect URIs" ঘরে উপরের লিংকটি হুবহু বসিয়ে Save করুন।',
                    en: 'Facebook Login for Business → Settings → paste the Redirect URI above into "Valid OAuth Redirect URIs".',
                    path: 'Facebook Login → Settings → Valid OAuth Redirect URIs',
                  },
                  {
                    bn: 'App Settings → Basic থেকে App ID ও App Secret কপি করে নিচে বসিয়ে সেভ করুন।',
                    en: 'Copy App ID & App Secret from App Settings → Basic and paste below.',
                    path: 'App Settings → Basic → App ID & Secret',
                    linkUrl: 'https://developers.facebook.com/apps/',
                    linkLabelBn: 'My Apps ↗',
                    linkLabelEn: 'My Apps ↗',
                  },
                ]
              : prov === 'instagram'
              ? [
                  {
                    bn: 'Meta অ্যাপে "Instagram" প্রোডাক্ট → "API setup with Instagram login"-এ যান।',
                    en: 'Open your Meta App → "Instagram" → "API setup with Instagram login".',
                    path: 'Meta App → Instagram → API setup with Instagram login',
                    linkUrl: 'https://developers.facebook.com/apps/',
                    linkLabelBn: 'Meta Apps ↗',
                    linkLabelEn: 'Meta Apps ↗',
                  },
                  {
                    bn: 'OAuth Redirect URIs ঘরে উপরের লিংকটি হুবহু বসিয়ে Save করুন এবং ওই পেজের Instagram App ID ও Secret বসান।',
                    en: 'Paste the Redirect URI above into Instagram OAuth Redirect URIs, then copy the Instagram App ID & Secret.',
                    path: 'Instagram Login → OAuth Redirect URIs',
                  },
                ]
              : prov === 'youtube'
              ? [
                  {
                    bn: 'Google Cloud Console-এ "YouTube Data API v3" Enable করুন এবং OAuth Consent Screen → Test Users-এ নিজের Gmail যোগ করুন।',
                    en: 'Enable "YouTube Data API v3" in Google Cloud Console and add your Gmail under OAuth Consent Screen → Test Users.',
                    path: 'Google Cloud → YouTube Data API v3 + Test Users',
                    linkUrl: 'https://console.cloud.google.com/apis/credentials',
                    linkLabelBn: 'Google Credentials ↗',
                    linkLabelEn: 'Google Credentials ↗',
                  },
                  {
                    bn: 'Create Credentials → OAuth Client ID (Web) → Authorized redirect URIs-এ উপরের লিংকটি বসিয়ে Create দিন।',
                    en: 'Create OAuth Client ID (Web) → paste the Redirect URI above under Authorized redirect URIs.',
                    path: 'Credentials → OAuth Client ID (Web) → Redirect URI',
                  },
                ]
              : [
                  {
                    bn: 'TikTok for Developers → Create App → Login Kit ও Content Posting API যোগ করুন।',
                    en: 'TikTok Developers → Create App → add Login Kit & Content Posting API.',
                    path: 'TikTok Developers → Login Kit + Content Posting',
                    linkUrl: 'https://developers.tiktok.com/apps/',
                    linkLabelBn: 'TikTok Apps ↗',
                    linkLabelEn: 'TikTok Apps ↗',
                  },
                  {
                    bn: 'Login Kit → Web → Redirect URI বক্সে উপরের লিংকটি হুবহু বসিয়ে Save করুন।',
                    en: 'Under Login Kit → Web → Redirect URI, paste the Redirect URI above and Save.',
                    path: 'Login Kit → Web → Redirect URI',
                  },
                ];

          return (
            <div className="space-y-4">
              {/* Clean 3-Tab Switcher inside Modal: Brand Accounts | Saved Apps | + New App */}
              <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-800 bg-[#0A0D14] p-1">
                <button
                  type="button"
                  onClick={() => setOauthSetupModal({ ...oauthSetupModal, mode: 'accounts' })}
                  className={`rounded-lg py-2 text-xs font-extrabold transition cursor-pointer ${
                    curMode === 'accounts' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {langUI === 'bn' ? `অ্যাকাউন্ট (${provAccs.length})` : `Accounts (${provAccs.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setOauthSetupModal({ ...oauthSetupModal, mode: 'saved' })}
                  className={`rounded-lg py-2 text-xs font-extrabold transition cursor-pointer ${
                    curMode === 'saved' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {langUI === 'bn' ? `ডেভেলপার অ্যাপ (${provApps.length})` : `Saved Apps (${provApps.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setOauthSetupModal({ ...oauthSetupModal, mode: 'new_app' })}
                  className={`rounded-lg py-2 text-xs font-extrabold transition cursor-pointer ${
                    curMode === 'new_app' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {langUI === 'bn' ? '+ নতুন অ্যাপ' : '+ New App'}
                </button>
              </div>

              {curMode === 'accounts' ? (
                <div className="space-y-3">
                  {provAccs.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0A0D14] p-6 text-center space-y-2.5">
                      <p className="text-xs text-slate-400">
                        {langUI === 'bn'
                          ? 'এখনো কোনো অ্যাকাউন্ট কানেক্ট করা নেই — নিচের বাটনে ক্লিক করে ১-ক্লিকে যুক্ত করুন।'
                          : 'No accounts connected yet — click below to connect your first account.'}
                      </p>
                      <button
                        type="button"
                        disabled={!!connectingProvider}
                        onClick={() => handleOneClickSocialLogin(prov)}
                        className="rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-extrabold text-slate-950 cursor-pointer"
                      >
                        {langUI === 'bn' ? '+ অ্যাকাউন্ট কানেক্ট করুন' : '+ Connect Account'}
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className="text-slate-300">
                            {langUI === 'bn' ? 'এই ব্র্যান্ডের জন্য অ্যাক্টিভ অ্যাকাউন্ট বেছে নিন' : 'Select active account for this brand'}
                          </span>
                          {activeAccId && (
                            <button
                              type="button"
                              disabled={assigningPlat === platKey}
                              onClick={() => handleAssignGlobalAccount(platKey, '')}
                              className="text-[10.5px] font-bold text-amber-400 hover:underline cursor-pointer"
                            >
                              {langUI === 'bn' ? 'এই ব্র্যান্ড থেকে আনলিংক' : 'Unlink from brand'}
                            </button>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          {provAccs.map((acc) => {
                            const isSel = acc.id === activeAccId;
                            return (
                              <div
                                key={acc.id}
                                className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 transition ${
                                  isSel
                                    ? 'border-[#C8FF00]/60 bg-[#C8FF00]/10'
                                    : 'border-slate-800 bg-[#10141F] hover:border-slate-700'
                                }`}
                              >
                                <button
                                  type="button"
                                  disabled={assigningPlat === platKey}
                                  onClick={() => handleAssignGlobalAccount(platKey, acc.id)}
                                  className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                                >
                                  {renderAccountAvatar(acc, 'md')}
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                      <span className="truncate text-xs font-extrabold text-white">{acc.name}</span>
                                      {isSel && (
                                        <span className="rounded-full bg-[#C8FF00] px-2 py-0.5 text-[9.5px] font-black text-slate-950">
                                          {langUI === 'bn' ? 'অ্যাক্টিভ ✓' : 'ACTIVE ✓'}
                                        </span>
                                      )}
                                    </div>
                                    <div className="font-mono text-[10px] text-slate-400">ID: {acc.external_id}</div>
                                  </div>
                                </button>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  {isSel ? (
                                    <button
                                      type="button"
                                      disabled={assigningPlat === platKey}
                                      onClick={() => handleAssignGlobalAccount(platKey, '')}
                                      title={
                                        langUI === 'bn'
                                          ? 'শুধু এই ব্র্যান্ড থেকে ডিসকানেক্ট করুন (গ্লোবাল ভল্টে সেভ থাকবে)'
                                          : 'Disconnect from this brand (stays saved in Global Vault for other brands)'
                                      }
                                      className="rounded-lg border border-amber-500/40 bg-amber-500/12 px-2.5 py-1 text-[11px] font-bold text-amber-400 hover:bg-amber-500/25 cursor-pointer"
                                    >
                                      {langUI === 'bn' ? 'ডিসকানেক্ট' : 'Disconnect'}
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={assigningPlat === platKey}
                                      onClick={() => handleAssignGlobalAccount(platKey, acc.id)}
                                      className="rounded-lg border border-[#C8FF00]/45 bg-[#C8FF00]/12 px-2.5 py-1 text-[11px] font-extrabold text-[#C8FF00] hover:bg-[#C8FF00] hover:text-slate-950 cursor-pointer"
                                    >
                                      {langUI === 'bn' ? 'সিলেক্ট' : 'Use'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteGlobalAccount(acc)}
                                    title={langUI === 'bn' ? 'গ্লোবাল ভল্ট থেকে স্থায়ীভাবে ডিলিট করুন' : 'Delete permanently from Global Vault'}
                                    className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={!!connectingProvider}
                          onClick={() => handleOneClickSocialLogin(prov)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {langUI === 'bn' ? 'একই অ্যাপ দিয়ে আরেকটি অ্যাকাউন্ট যোগ' : 'Add Another Account'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setOauthSetupModal({ ...oauthSetupModal, mode: 'new_app' })}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0A0D14] px-3.5 py-2 text-xs font-bold text-slate-200 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
                        >
                          <KeyRound className="h-3.5 w-3.5 text-[#C8FF00]" />
                          {langUI === 'bn' ? '+ আলাদা Developer App যোগ করুন' : '+ Use Different Developer App'}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ) : curMode === 'saved' ? (
                <div className="space-y-2.5">
                  {provApps.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0A0D14] p-6 text-center space-y-2">
                      <p className="text-xs text-slate-400">
                        {langUI === 'bn'
                          ? 'এখনো কোনো ডেভেলপার অ্যাপ সেভ করা নেই — "+ নতুন অ্যাপ" ট্যাবে গিয়ে ১ বার App ID ও Secret যোগ করুন।'
                          : 'No Developer Apps saved yet — switch to "+ Add New App" to add your App ID & Secret.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setOauthSetupModal({ ...oauthSetupModal, mode: 'new_app' })}
                        className="rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-extrabold text-slate-950 cursor-pointer"
                      >
                        {langUI === 'bn' ? '+ নতুন অ্যাপ যোগ করুন' : '+ Add New App'}
                      </button>
                    </div>
                  ) : (
                    provApps.map((app) => (
                      <div
                        key={app.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#0A0D14] px-4 py-3"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-extrabold text-white">{app.label}</div>
                          <div className="font-mono text-[10.5px] text-slate-400">ID: {app.client_id_masked}</div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            disabled={!!connectingProvider}
                            onClick={() => handleOneClickSocialLogin(prov, app.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                          >
                            {connectingProvider === prov && <Loader2 className="h-3 w-3 animate-spin" />}
                            {langUI === 'bn' ? 'এই অ্যাপ দিয়ে লগইন →' : 'Login with App →'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await swal.confirm({
                                title: langUI === 'bn' ? `'${app.label}' ডিলিট করবেন?` : `Delete '${app.label}'?`,
                                text: langUI === 'bn' ? 'এই অ্যাপ ক্রেডেনশিয়াল গ্লোবাল ভল্ট থেকে মুছে যাবে।' : 'Removes this saved Developer App.',
                                variant: 'danger',
                                confirmText: langUI === 'bn' ? 'ডিলিট' : 'Delete',
                              });
                              if (!ok) return;
                              await api.deleteOAuthApp(app.id);
                              await loadSocialVault();
                              swal.toast(langUI === 'bn' ? 'অ্যাপ মুছে ফেলা হয়েছে' : 'App removed', 'info');
                            }}
                            className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2 text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <div className="space-y-3.5">
                  {/* Compact Redirect URI Copy Strip */}
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5">
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        {langUI === 'bn' ? 'Redirect URI (অ্যাপে বসান)' : 'Redirect URI (Paste in Developer App)'}
                      </div>
                      <div className="truncate font-mono text-[11px] font-bold text-[#C8FF00]">{rUri}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(rUri);
                        swal.toast(langUI === 'bn' ? 'কপি হয়েছে ✓' : 'Copied ✓', 'success');
                      }}
                      className="shrink-0 rounded-lg bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-white hover:text-[#C8FF00] cursor-pointer"
                    >
                      Copy
                    </button>
                  </div>

                  {/* Clean 3-Field Form: App Label + App ID + App Secret */}
                  <div className="space-y-3 rounded-2xl border border-[#C8FF00]/30 bg-[#0A0D14] p-4">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-white">
                        {langUI === 'bn' ? 'অ্যাপের নাম (যাতে সহজে চেনা যায়)' : 'App Nickname (Easy to recognize)'}
                      </label>
                      <input
                        type="text"
                        autoComplete="off"
                        value={oauthAppLabelInput}
                        onChange={(e) => setOauthAppLabelInput(e.target.value)}
                        placeholder={
                          prov === 'meta'
                            ? 'e.g. Brand B Meta App'
                            : prov === 'youtube'
                            ? 'e.g. Client B Google App'
                            : 'e.g. Brand B App'
                        }
                        className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3.5 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-white">
                          {prov === 'youtube'
                            ? 'Google OAuth Client ID'
                            : prov === 'meta'
                            ? 'Facebook (Meta) App ID'
                            : prov === 'instagram'
                            ? 'Instagram App ID'
                            : 'TikTok Client Key'}
                        </label>
                        <input
                          type="text"
                          autoComplete="off"
                          spellCheck={false}
                          data-lpignore="true"
                          value={oauthAppIdInput}
                          onChange={(e) => setOauthAppIdInput(e.target.value)}
                          placeholder={prov === 'youtube' ? 'xxxx.apps.googleusercontent.com' : prov === 'tiktok' ? 'aw...' : 'e.g. 9284719204...'}
                          className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3.5 py-2 font-mono text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-white">
                          {prov === 'youtube'
                            ? 'Google OAuth Client Secret'
                            : prov === 'meta'
                            ? 'Facebook (Meta) App Secret'
                            : prov === 'instagram'
                            ? 'Instagram App Secret'
                            : 'TikTok Client Secret'}
                        </label>
                        <input
                          type="text"
                          autoComplete="off"
                          spellCheck={false}
                          data-lpignore="true"
                          value={oauthAppSecInput}
                          onChange={(e) => setOauthAppSecInput(e.target.value)}
                          placeholder={prov === 'youtube' ? 'GOCSPX-...' : 'Paste App Secret...'}
                          className="secret-mask-input w-full rounded-xl border border-slate-800 bg-[#080B12] px-3.5 py-2 font-mono text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Collapsible Step-by-Step Guide (keeps modal super clean!) */}
                  <button
                    type="button"
                    onClick={() => setShowOauthGuideSteps((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-400 hover:underline cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    {showOauthGuideSteps
                      ? langUI === 'bn'
                        ? 'স্টেপ-বাই-স্টেপ গাইড লুকান ▲'
                        : 'Hide Step-by-Step Guide ▲'
                      : langUI === 'bn'
                      ? 'কীভাবে নতুন অ্যাপ বানাবেন? (গাইড দেখুন) ▼'
                      : 'How to create a new Developer App? (Show Guide) ▼'}
                  </button>

                  {showOauthGuideSteps && (
                    <div className="space-y-2">
                      {steps.map((st, idx) => (
                        <div key={idx} className="flex gap-2.5 rounded-xl border border-slate-800 bg-[#0A0D14] p-3">
                          <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#C8FF00] font-mono text-[10px] font-extrabold text-slate-950">
                            {idx + 1}
                          </div>
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <p className="text-[11.5px] leading-relaxed text-slate-200">{langUI === 'bn' ? st.bn : st.en}</p>
                            {st.linkUrl && (
                              <a
                                href={st.linkUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 text-[10.5px] font-bold text-sky-400 hover:bg-sky-500/20"
                              >
                                {langUI === 'bn' ? st.linkLabelBn : st.linkLabelEn}
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}
      </DetailModal>

      {/* Interactive Smart AI Setup & Mistake Troubleshooter Modal */}
      <DetailModal
        open={aiAssistantOpen}
        onClose={() => setAiAssistantOpen(false)}
        maxWidthClass="max-w-xl"
        badge={aiCoach?.ai_powered ? `AI POWERED · ${aiCoach.engine}` : 'SMART AI TROUBLESHOOTER'}
        title={langUI === 'bn' ? 'স্মার্ট AI সেটআপ ও এরর অ্যাসিস্ট্যান্ট' : 'Smart AI Setup & Mistake Assistant'}
        subtitle={
          langUI === 'bn'
            ? 'আপনার লাইভ সেটআপ অডিট করে ভুলগুলো ধরিয়ে দেয় — যেকোনো প্রশ্ন বা এরর মেসেজ লিখে সমাধান নিন।'
            : 'Audits your live workspace setup for mistakes — ask any question or paste an error for instant fixes.'
        }
      >
        <div className="space-y-4">
          {/* 3 Instant Smart Action Chips */}
          <div className="flex flex-wrap gap-1.5">
            {(langUI === 'bn'
              ? [
                  'আমার বর্তমান সেটআপে কোনো ভুল বা ঘাটতি আছে কি?',
                  'আলাদা ব্র্যান্ডের জন্য ভিন্ন Meta/Google App কীভাবে যোগ করবো?',
                  'পাবলিশ বা লগইন এরর হলে কীভাবে ঠিক করবো?',
                ]
              : [
                  'Audit my current setup for mistakes or missing channels',
                  'How do I add a separate Meta/Google App for another brand?',
                  'Why did OAuth login or auto-publishing fail?',
                ]
            ).map((q, idx) => (
              <button
                key={idx}
                type="button"
                disabled={aiCoach?.loading}
                onClick={() => askAiCoach('All', '', 'Interactive quick check', q, true)}
                className="rounded-full border border-slate-700 bg-[#0A0D14] px-3 py-1.5 text-[11px] font-bold text-slate-300 transition hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Live AI Diagnosis Output */}
          {aiCoach?.loading ? (
            <div className="flex items-center gap-3 rounded-2xl border border-[#C8FF00]/30 bg-[#0A0D14] p-4 text-xs font-bold text-[#C8FF00]">
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
              <span>
                {langUI === 'bn'
                  ? 'আপনার কানেক্ট করা AI মডেল লাইভ সেটআপ ও এরর বিশ্লেষণ করছে...'
                  : 'Your connected AI model is inspecting your live setup...'}
              </span>
            </div>
          ) : aiCoach?.what_went_wrong ? (
            <div
              className={`rounded-2xl border p-4 space-y-2.5 text-xs ${
                aiCoach.health_status === 'error'
                  ? 'border-rose-500/40 bg-rose-500/10'
                  : aiCoach.health_status === 'warning'
                  ? 'border-amber-500/40 bg-amber-500/10'
                  : 'border-emerald-500/40 bg-emerald-500/10'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-white">{aiCoach.what_went_wrong}</span>
                {aiCoach.engine && (
                  <span className="shrink-0 rounded-full bg-[#0A0D14] px-2 py-0.5 font-mono text-[9.5px] font-bold text-[#C8FF00]">
                    {aiCoach.engine}
                  </span>
                )}
              </div>
              {aiCoach.fix_steps && aiCoach.fix_steps.length > 0 && (
                <ol className="list-decimal space-y-1.5 rounded-xl border border-slate-800 bg-[#0A0D14] p-3 pl-7 text-[11.5px] text-slate-200">
                  {aiCoach.fix_steps.map((s, i) => (
                    <li key={i} className="leading-relaxed">
                      {s}
                    </li>
                  ))}
                </ol>
              )}
              {aiCoach.quick_tip && (
                <div className="text-[11px] font-bold text-emerald-400">
                  {langUI === 'bn' ? 'প্রো টিপ:' : 'Pro Tip:'} {aiCoach.quick_tip}
                </div>
              )}
            </div>
          ) : null}

          {/* Real Interactive Question / Paste-Error Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!aiQuestionInput.trim() || aiCoach?.loading) return;
              const q = aiQuestionInput.trim();
              setAiQuestionInput('');
              askAiCoach('All', '', 'User question / error paste', q, true);
            }}
            className="flex items-center gap-2"
          >
            <input
              value={aiQuestionInput}
              onChange={(e) => setAiQuestionInput(e.target.value)}
              placeholder={
                langUI === 'bn'
                  ? 'যেকোনো প্রশ্ন লিখুন বা এরর মেসেজ পেস্ট করুন...'
                  : 'Ask any setup question or paste an error message...'
              }
              className="flex-1 rounded-xl border border-slate-700 bg-[#0A0D14] px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-[#C8FF00] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!aiQuestionInput.trim() || aiCoach?.loading}
              className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2.5 text-xs font-extrabold text-slate-950 disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              {langUI === 'bn' ? 'জিজ্ঞাসা' : 'Ask AI'}
            </button>
          </form>
        </div>
      </DetailModal>

      {/* Step-by-step Setup Guide Modal for Every Platform & AI App */}
      <ConnectionGuideModal
        provider={guideProvider}
        langUI={langUI}
        onClose={() => setGuideProvider(null)}
      />
    </div>
  );
};

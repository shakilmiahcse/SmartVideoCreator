import React, { useEffect, useRef, useState } from 'react';
import {
  BellRing,
  BookOpen,
  CheckCircle2,
  Globe,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
  UploadCloud,
  UserPlus,
  Users,
} from 'lucide-react';
import { api } from '../../api';
import { DetailModal } from './DetailModal';
import { SocialBadgeIcon } from './SocialIcons';
import { useSwal } from './SweetAlert';

export interface TelegramUserRow {
  id: string;
  name: string;
  chat_id: string;
  role: 'admin' | 'approver' | 'viewer';
  active: boolean;
  tg_name?: string;
  tg_username?: string;
  avatar_url?: string;
  isNew?: boolean;
}

export interface TelegramBotItem {
  id: string;
  name: string;
  bot_username: string;
  token_masked: string;
  enabled: boolean;
  two_way_ai: boolean;
  users: TelegramUserRow[];
  created_at: string;
}

interface Props {
  langUI: 'en' | 'bn';
  onOpenGuide: () => void;
  onSaved: () => void;
}

const makeEmptyUserRow = (idx: number, isNew = false): TelegramUserRow => ({
  id: `row_${Date.now()}_${idx}`,
  name: '',
  chat_id: '',
  role: idx === 0 ? 'admin' : 'approver',
  active: true,
  tg_name: '',
  tg_username: '',
  avatar_url: '',
  isNew,
});

export const TelegramVaultPanel: React.FC<Props> = ({ langUI, onOpenGuide, onSaved }) => {
  const swal = useSwal();
  const [loading, setLoading] = useState(true);
  const [bots, setBots] = useState<TelegramBotItem[]>([]);
  const [assignedBotId, setAssignedBotId] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pingingId, setPingingId] = useState<string | null>(null);
  const [syncingProfilesId, setSyncingProfilesId] = useState<string | null>(null);
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});
  const autoSyncedRef = useRef<Set<string>>(new Set());

  // Add / Edit Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBot, setEditingBot] = useState<TelegramBotItem | null>(null);
  const [botName, setBotName] = useState('');
  const [botToken, setBotToken] = useState('');
  const [twoWayAi, setTwoWayAi] = useState(true);
  const [botEnabled, setBotEnabled] = useState(true);
  const [userRows, setUserRows] = useState<TelegramUserRow[]>([makeEmptyUserRow(0, true)]);
  const [lookupBusyIdx, setLookupBusyIdx] = useState<number | null>(null);
  const [lookupHints, setLookupHints] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const newChatInputRef = useRef<HTMLInputElement | null>(null);

  const loadVault = async () => {
    try {
      const res = await api.getTelegramBots();
      const loaded = res.bots || [];
      setBots(loaded);
      setAssignedBotId(res.assigned_bot_id || '');

      // Auto-sync real Telegram names & profile photos once for existing bots whose users haven't synced yet
      for (const b of loaded) {
        const needsSync = (b.users || []).some((u) => u.chat_id && !u.tg_name && !u.avatar_url);
        if (needsSync && !autoSyncedRef.current.has(b.id)) {
          autoSyncedRef.current.add(b.id);
          api
            .syncTelegramBotProfiles(b.id)
            .then(async (syncRes) => {
              if (syncRes.synced_count > 0) {
                const refreshed = await api.getTelegramBots();
                setBots(refreshed.bots || []);
              }
            })
            .catch(() => {});
        }
      }
    } catch {
      // ignore initial load error
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVault();
  }, []);

  const renderUserAvatar = (u: { name?: string; tg_name?: string; chat_id?: string; avatar_url?: string }, size: 'sm' | 'md' = 'sm') => {
    const dim = size === 'sm' ? 'h-6 w-6 text-[10px]' : 'h-8 w-8 text-xs';
    const display = (u.tg_name || u.name || u.chat_id || 'U').trim();
    const initial = display.slice(0, 1).toUpperCase();
    const key = `${u.chat_id || ''}_${u.avatar_url || ''}`;
    if (u.avatar_url && !failedAvatars[key]) {
      return (
        <img
          src={u.avatar_url}
          alt={display}
          onError={() => setFailedAvatars((prev) => ({ ...prev, [key]: true }))}
          className={`${dim} shrink-0 rounded-full object-cover border border-slate-600/80`}
        />
      );
    }
    return (
      <span
        className={`${dim} inline-flex shrink-0 items-center justify-center rounded-full bg-sky-500/20 font-extrabold text-sky-400 border border-sky-500/30`}
      >
        {initial}
      </span>
    );
  };

  const openAddModal = () => {
    setEditingBot(null);
    setBotName(bots.length === 0 ? 'Primary Studio Bot' : `Studio Bot ${bots.length + 1}`);
    setBotToken('');
    setTwoWayAi(true);
    setBotEnabled(true);
    setLookupHints({});
    setUserRows([makeEmptyUserRow(0, true)]);
    setModalOpen(true);
  };

  const openEditModal = (bot: TelegramBotItem, appendNewRow = false) => {
    setEditingBot(bot);
    setBotName(bot.name || 'Studio Telegram Bot');
    setBotToken('');
    setTwoWayAi(bot.two_way_ai !== false);
    setBotEnabled(bot.enabled !== false);
    setLookupHints({});
    const existingRows: TelegramUserRow[] =
      bot.users && bot.users.length > 0
        ? bot.users.map((u) => ({
            id: u.id,
            name: u.name || u.tg_name || '',
            chat_id: u.chat_id,
            role: u.role || 'approver',
            active: u.active !== false,
            tg_name: u.tg_name || '',
            tg_username: u.tg_username || '',
            avatar_url: u.avatar_url || '',
            isNew: false,
          }))
        : [];
    if (appendNewRow || existingRows.length === 0) {
      existingRows.push(makeEmptyUserRow(existingRows.length, true));
    }
    setUserRows(existingRows);
    setModalOpen(true);
    if (appendNewRow) {
      setTimeout(() => {
        newChatInputRef.current?.focus();
      }, 120);
    }
  };

  const addUserRow = () => {
    setUserRows((prev) => [...prev, makeEmptyUserRow(prev.length, true)]);
    setTimeout(() => {
      newChatInputRef.current?.focus();
    }, 80);
  };

  const updateUserRow = (idx: number, patch: Partial<TelegramUserRow>) => {
    setUserRows((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const removeUserRow = (idx: number) => {
    setUserRows((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  };

  const handleLookupRowProfile = async (idx: number, explicitChatId?: string) => {
    const row = userRows[idx];
    if (!row) return;
    const cid = (explicitChatId ?? row.chat_id).trim();
    if (!cid || cid.length < 4) return;
    if (!editingBot && !botToken.trim()) return;

    setLookupBusyIdx(idx);
    try {
      const res = await api.lookupTelegramUser({
        bot_id: editingBot?.id,
        bot_token: botToken.trim() || undefined,
        chat_id: cid,
      });
      if (res.ok) {
        updateUserRow(idx, {
          tg_name: res.tg_name || '',
          tg_username: res.tg_username || '',
          avatar_url: res.avatar_url || '',
          name:
            !row.name.trim() || /^(primary owner|team member|team user|new user)/i.test(row.name.trim())
              ? res.tg_name || row.name
              : row.name,
        });
        setLookupHints((prev) => ({
          ...prev,
          [row.id]: res.message || `Verified: ${res.tg_name || cid}`,
        }));
      } else {
        setLookupHints((prev) => ({
          ...prev,
          [row.id]:
            langUI === 'bn'
              ? 'নাম/ছবি আনতে ইউজারকে বটে /start মেসেজ দিতে বলুন'
              : res.message || 'Ask this user to send /start to your bot to load photo & name',
        }));
      }
    } catch {
      // ignore silent lookup failure
    } finally {
      setLookupBusyIdx(null);
    }
  };

  const handleSyncBotProfiles = async (bot: TelegramBotItem) => {
    setSyncingProfilesId(bot.id);
    try {
      const res = await api.syncTelegramBotProfiles(bot.id);
      await loadVault();
      swal.toast(res.message, res.synced_count > 0 ? 'success' : 'warning');
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Profile sync failed', 'danger');
    } finally {
      setSyncingProfilesId(null);
    }
  };

  const handleSaveBot = async () => {
    const cleanUsers = userRows
      .map((u) => ({
        id: u.id,
        name: (u.name || u.tg_name || '').trim() || 'Team User',
        chat_id: (u.chat_id || '').trim(),
        role: u.role,
        active: u.active,
        tg_name: u.tg_name || '',
        tg_username: u.tg_username || '',
        avatar_url: u.avatar_url || '',
      }))
      .filter((u) => u.chat_id.length > 0);

    if (!editingBot && !botToken.trim()) {
      swal.toast(langUI === 'bn' ? '@BotFather থেকে Bot Token দিন' : 'Please paste a Telegram Bot Token from @BotFather', 'warning');
      return;
    }
    if (cleanUsers.length === 0) {
      swal.toast(langUI === 'bn' ? 'অন্তত ১ জন ইউজারের Chat ID দিন' : 'Please add at least 1 authorized User Chat ID', 'warning');
      return;
    }

    setSaving(true);
    try {
      const res = await api.saveTelegramBot({
        id: editingBot?.id,
        name: botName.trim() || 'Studio Telegram Bot',
        bot_token: botToken.trim() || undefined,
        enabled: botEnabled,
        two_way_ai: twoWayAi,
        users: cleanUsers,
      });
      setModalOpen(false);
      await loadVault();
      onSaved();
      swal.toast(res.message || (langUI === 'bn' ? 'টেলিগ্রাম বট সেভ হয়েছে' : 'Telegram Bot saved'), 'success');
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Failed to save Telegram Bot', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleAssignBot = async (botId: string) => {
    setBusyId(botId || 'unlink');
    try {
      const res = await api.assignTelegramBot(botId);
      await loadVault();
      onSaved();
      swal.toast(res.message, 'success');
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Failed to assign bot', 'danger');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteBot = async (bot: TelegramBotItem) => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? `"${bot.name}" মুছে ফেলবেন?` : `Delete "${bot.name}"?`,
      text:
        langUI === 'bn'
          ? 'এটি গ্লোবাল ভল্ট থেকে স্থায়ীভাবে মুছে যাবে এবং যে ব্র্যান্ডগুলো এটি ব্যবহার করছিল সেগুলো আনলিঙ্ক হবে।'
          : 'This removes the bot permanently from your Global Vault across all brands.',
      confirmText: langUI === 'bn' ? 'মুছে ফেলুন' : 'Delete',
      variant: 'danger',
    });
    if (!ok) return;
    setBusyId(bot.id);
    try {
      const res = await api.deleteTelegramBot(bot.id);
      await loadVault();
      onSaved();
      swal.toast(res.message, 'success');
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Failed to delete bot', 'danger');
    } finally {
      setBusyId(null);
    }
  };

  const handlePingUsers = async (bot: TelegramBotItem) => {
    setPingingId(bot.id);
    try {
      const res = await api.pingTelegramBot(bot.id);
      swal.toast(res.message, res.ok ? 'success' : 'warning');
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Failed to send 2-Way Ping', 'danger');
    } finally {
      setPingingId(null);
    }
  };

  const activeBot = bots.find((b) => b.id === assignedBotId) || null;
  const totalUsers = bots.reduce((sum, b) => sum + (b.users?.filter((u) => u.active).length || 0), 0);

  return (
    <div className="space-y-5">
      {/* Top 2-Way Banner & Capabilities Summary */}
      <div className="rounded-2xl border border-sky-500/30 bg-[#10141F] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <SocialBadgeIcon platform="telegram" size="md" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-extrabold text-white">
                  {langUI === 'bn' ? 'টেলিগ্রাম 2-Way AI রিমোট ও মাল্টি-ইউজার ভল্ট' : 'Telegram 2-Way AI Remote & Multi-User Vault'}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  {langUI === 'bn' ? '2-Way AI চালু' : '2-Way AI Chat Active'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#C8FF00]/30 bg-[#C8FF00]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#C8FF00]">
                  <Globe className="h-3 w-3" />
                  {langUI === 'bn' ? 'সব ব্র্যান্ডে গ্লোবাল' : 'Global Multi-Bot'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                {langUI === 'bn'
                  ? 'একাধিক বট ও প্রতিটি বটে একাধিক টিম ইউজার যোগ করুন — ইউজারের আসল টেলিগ্রাম নাম ও ছবি অটো লোড হবে।'
                  : 'Connect multiple Telegram bots globally with multi-user rows. Real Telegram names & profile photos sync automatically.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenGuide}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0A0D14] px-3 py-2 text-xs font-bold text-slate-300 hover:border-[#C8FF00]/50 hover:text-[#C8FF00] cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>{langUI === 'bn' ? 'গাইড' : 'Guide'}</span>
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:brightness-95 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{langUI === 'bn' ? 'নতুন বট যোগ করুন' : 'Add Bot'}</span>
            </button>
          </div>
        </div>

        {/* 3 Crisp Capability Chips */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-[#0A0D14] p-3">
            <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#C8FF00]" />
            <div>
              <div className="text-xs font-bold text-white">
                {langUI === 'bn' ? '১-ট্যাপ টিম অ্যাপ্রুভাল' : '1-Tap Team Approval'}
              </div>
              <div className="text-[11px] text-slate-400">
                {langUI === 'bn' ? 'বটের সব Admin ও Approver ফোনে রিল পাবে ও অ্যাপ্রুভ করতে পারবে।' : 'All Admin & Approver rows receive reels for instant 1-tap approval.'}
              </div>
            </div>
          </div>
          <div className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-[#0A0D14] p-3">
            <UploadCloud className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
            <div>
              <div className="text-xs font-bold text-white">
                {langUI === 'bn' ? 'অটো কভার ও ক্যাপশন আপলোড' : 'Auto Cover & Caption Upload'}
              </div>
              <div className="text-[11px] text-slate-400">
                {langUI === 'bn' ? 'ভিডিও পাঠালে ক্যাপশন বা কভার না থাকলেও AI নিজেই তৈরি করে দেবে।' : 'Send any video without caption or cover — AI generates both automatically.'}
              </div>
            </div>
          </div>
          <div className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-[#0A0D14] p-3">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <div>
              <div className="text-xs font-bold text-white">
                {langUI === 'bn' ? '2-Way AI চ্যাট (শুধু ডাটা, নো কোড)' : '2-Way AI Chat (Data-Only)'}
              </div>
              <div className="text-[11px] text-slate-400">
                {langUI === 'bn'
                  ? 'স্ট্যাটাস, ক্যাপশন এডিট ও আইডিয়া ম্যানেজ করে; কোড/নতুন ফিচার চাইলে ডেভেলপারের কাছে রেফার করে।'
                  : 'Low-token AI manages reels, captions & ideas; code/feature edits are strictly blocked.'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Saved Global Telegram Bots List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div className="text-xs font-bold text-slate-400">
            {langUI === 'bn'
              ? `সেভ করা গ্লোবাল বট (${bots.length}) · সক্রিয় ইউজার (${totalUsers})`
              : `Saved Global Bots (${bots.length}) · Active Team Users (${totalUsers})`}
          </div>
          {activeBot && (
            <button
              type="button"
              disabled={busyId === 'unlink'}
              onClick={() => handleAssignBot('')}
              className="text-[11px] font-bold text-amber-400 hover:underline cursor-pointer"
            >
              {langUI === 'bn' ? 'এই ব্র্যান্ড থেকে আনলিঙ্ক করুন' : 'Unlink from this brand'}
            </button>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-[#10141F] p-8 text-xs text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-[#C8FF00]" />
            <span>{langUI === 'bn' ? 'টেলিগ্রাম ভল্ট লোড হচ্ছে...' : 'Loading Telegram Vault...'}</span>
          </div>
        ) : bots.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-700 bg-[#10141F] p-8 text-center">
            <SocialBadgeIcon platform="telegram" size="md" />
            <div>
              <h3 className="text-sm font-extrabold text-white">
                {langUI === 'bn' ? 'এখনো কোনো টেলিগ্রাম বট যুক্ত করা হয়নি' : 'No Telegram Bots Connected Yet'}
              </h3>
              <p className="mt-1 max-w-md text-xs text-slate-400">
                {langUI === 'bn'
                  ? 'মাত্র ৬০ সেকেন্ডে @BotFather থেকে টোকেন নিয়ে যুক্ত করুন এবং একাধিক টিম ইউজারের Chat ID যোগ করুন।'
                  : 'Connect a bot from @BotFather in under 60 seconds and add multiple authorized team users.'}
              </p>
            </div>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-95 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{langUI === 'bn' ? 'প্রথম টেলিগ্রাম বট যুক্ত করুন' : 'Connect First Telegram Bot'}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {bots.map((bot) => {
              const isAssigned = bot.id === assignedBotId;
              const activeUsers = (bot.users || []).filter((u) => u.active);
              return (
                <div
                  key={bot.id}
                  className={`flex flex-col justify-between gap-4 rounded-2xl border p-5 transition ${
                    isAssigned
                      ? 'border-[#C8FF00]/60 bg-[#10141F]'
                      : 'border-slate-800 bg-[#10141F] hover:border-slate-700'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm font-extrabold text-white">{bot.name}</h3>
                          {isAssigned && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#C8FF00] px-2 py-0.5 text-[10px] font-extrabold text-slate-950">
                              <CheckCircle2 className="h-3 w-3" />
                              {langUI === 'bn' ? 'এই ব্র্যান্ডে চালু' : 'ACTIVE'}
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                              bot.two_way_ai
                                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                                : 'border-slate-700 bg-slate-800/60 text-slate-400'
                            }`}
                          >
                            <MessageSquare className="h-2.5 w-2.5" />
                            {bot.two_way_ai ? '2-Way AI ON' : '1-Way Only'}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400">
                          {bot.bot_username && <span className="text-sky-400">{bot.bot_username}</span>}
                          <span>{bot.token_masked}</span>
                        </div>
                      </div>

                      {!isAssigned && (
                        <button
                          type="button"
                          disabled={busyId === bot.id}
                          onClick={() => handleAssignBot(bot.id)}
                          className="shrink-0 rounded-xl border border-[#C8FF00]/50 bg-[#C8FF00]/10 px-3 py-1.5 text-[11px] font-extrabold text-[#C8FF00] hover:bg-[#C8FF00]/20 cursor-pointer"
                        >
                          {busyId === bot.id ? '...' : langUI === 'bn' ? 'এই ব্র্যান্ডে ব্যবহার করুন' : 'Use for Brand'}
                        </button>
                      )}
                    </div>

                    {/* Authorized Team Users Chips WITH Real Telegram Photo & Name */}
                    <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-400">
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-sky-400" />
                          {langUI === 'bn'
                            ? `অনুমোদিত ইউজার (${activeUsers.length}/${bot.users?.length || 0})`
                            : `Authorized Users (${activeUsers.length}/${bot.users?.length || 0})`}
                        </span>
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            disabled={syncingProfilesId === bot.id}
                            onClick={() => handleSyncBotProfiles(bot)}
                            title={langUI === 'bn' ? 'টেলিগ্রাম থেকে নাম ও ছবি সিঙ্ক করুন' : 'Sync real names & photos from Telegram'}
                            className="inline-flex items-center gap-1 text-slate-400 hover:text-sky-400 cursor-pointer"
                          >
                            <RefreshCw className={`h-3 w-3 ${syncingProfilesId === bot.id ? 'animate-spin' : ''}`} />
                            <span>{langUI === 'bn' ? 'সিঙ্ক' : 'Sync'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(bot, true)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#C8FF00]/15 px-2 py-0.5 text-[#C8FF00] hover:bg-[#C8FF00]/25 cursor-pointer"
                          >
                            <UserPlus className="h-3 w-3" />
                            <span>{langUI === 'bn' ? '+ নতুন ইউজার' : '+ Add User'}</span>
                          </button>
                        </div>
                      </div>
                      {bot.users && bot.users.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {bot.users.map((u) => {
                            const primaryName = u.tg_name || u.name || u.chat_id;
                            return (
                              <div
                                key={u.id}
                                className={`inline-flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[11px] ${
                                  u.active
                                    ? 'border-slate-700 bg-[#10141F] text-slate-200'
                                    : 'border-slate-800 bg-slate-900/40 text-slate-500 line-through'
                                }`}
                              >
                                {renderUserAvatar(u, 'sm')}
                                <div className="leading-tight">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-white">{primaryName}</span>
                                    <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-sky-400">
                                      {u.role}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 font-mono text-[10px] text-slate-400">
                                    {u.tg_username && <span className="text-sky-400">{u.tg_username}</span>}
                                    <span>ID: {u.chat_id}</span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-[11px] text-amber-400">
                          {langUI === 'bn' ? 'কোনো Chat ID যুক্ত নেই — + নতুন ইউজার ক্লিক করে যোগ করুন।' : 'No Chat IDs added yet — click + Add User.'}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={pingingId === bot.id}
                      onClick={() => handlePingUsers(bot)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs font-bold text-sky-400 hover:bg-sky-500/20 disabled:opacity-60 cursor-pointer"
                    >
                      {pingingId === bot.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BellRing className="h-3.5 w-3.5" />}
                      <span>{langUI === 'bn' ? '2-Way নোটিস পাঠান' : 'Notify Users (2-Way)'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(bot, false)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0A0D14] px-3 py-2 text-xs font-bold text-white hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
                    >
                      <Users className="h-3.5 w-3.5 text-[#C8FF00]" />
                      <span>{langUI === 'bn' ? 'এডিট ও ইউজার' : 'Edit & Users'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === bot.id}
                      onClick={() => handleDeleteBot(bot)}
                      title={langUI === 'bn' ? 'বট মুছে ফেলুন' : 'Delete Bot'}
                      className="inline-flex items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 p-2 text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Bot + Multi-User Rows Modal */}
      <DetailModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingBot
            ? langUI === 'bn'
              ? `টেলিগ্রাম বট ও ইউজার: ${editingBot.name}`
              : `Telegram Bot & Team Users: ${editingBot.name}`
            : langUI === 'bn'
            ? 'নতুন গ্লোবাল টেলিগ্রাম বট ও ইউজার যুক্ত করুন'
            : 'Add Global Telegram Bot & Authorized Users'
        }
        subtitle={
          langUI === 'bn'
            ? 'Chat ID দিলেই টেলিগ্রাম থেকে ইউজারের আসল নাম ও ছবি অটো লোড হবে। নিচে নতুন রো হাইলাইট করা আছে।'
            : 'Paste any Chat ID to auto-load their real Telegram name & profile photo. New user rows are highlighted in lime.'
        }
        maxWidthClass="max-w-3xl"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-700 bg-[#0A0D14] px-4 py-2 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
            >
              {langUI === 'bn' ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveBot}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-extrabold text-slate-950 hover:brightness-95 disabled:opacity-60 cursor-pointer"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              <span>{langUI === 'bn' ? 'ভেরিফাই ও সেভ করুন' : 'Verify & Save Bot'}</span>
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-300">
                {langUI === 'bn' ? 'বটের নাম (Label)' : 'Bot Name (Label)'}
              </label>
              <input
                type="text"
                value={botName}
                onChange={(e) => setBotName(e.target.value)}
                placeholder="e.g. Agency Main Bot"
                className="w-full rounded-xl border border-slate-700 bg-[#0A0D14] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-300">
                {langUI === 'bn' ? 'Bot Token (@BotFather থেকে)' : 'Bot Token (from @BotFather)'}
              </label>
              <input
                type="password"
                autoComplete="off"
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
                placeholder={
                  editingBot
                    ? langUI === 'bn'
                      ? `আগের টোকেন রাখতে খালি রাখুন (${editingBot.token_masked})`
                      : `Leave blank to keep (${editingBot.token_masked})`
                    : '123456789:AAH...'
                }
                className="w-full rounded-xl border border-slate-700 bg-[#0A0D14] px-3 py-2 font-mono text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              />
            </div>
          </div>

          {/* 2-Way AI Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-3.5 py-3">
            <div className="space-y-0.5">
              <div className="text-xs font-extrabold text-white">
                {langUI === 'bn' ? '2-Way AI চ্যাট অ্যাসিস্ট্যান্ট চালু রাখুন (ডাটা-অনলি)' : 'Enable 2-Way AI Chat Assistant (Data-Only)'}
              </div>
              <div className="text-[11px] text-slate-400">
                {langUI === 'bn'
                  ? 'কম টোকেনে ইউজারের মেসেজ বুঝে অ্যাপ্রুভ, ক্যাপশন এডিট ও আইডিয়া ম্যানেজ করবে; কোড/নতুন ফিচারে ডেভেলপারের কাছে পাঠাবে।'
                  : 'Token-optimized AI handles approvals, caption edits & ideas; strictly refuses code/feature edits.'}
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-emerald-400 cursor-pointer">
              <input
                type="checkbox"
                checked={twoWayAi}
                onChange={(e) => setTwoWayAi(e.target.checked)}
                className="h-4 w-4 accent-[#C8FF00]"
              />
              <span>{twoWayAi ? (langUI === 'bn' ? 'চালু' : 'Active') : langUI === 'bn' ? 'বন্ধ' : 'Off'}</span>
            </label>
          </div>

          {/* Authorized Users Dynamic Rows */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-extrabold text-white">
                  {langUI === 'bn' ? `অনুমোদিত টেলিগ্রাম ইউজার (${userRows.length})` : `Authorized Telegram Users (${userRows.length})`}
                </h4>
                <p className="text-[11px] text-slate-400">
                  {langUI === 'bn'
                    ? 'Chat ID (@userinfobot) বসিয়ে বাইরে ক্লিক করলেই টেলিগ্রাম থেকে আসল নাম ও ছবি চলে আসবে।'
                    : 'Enter Chat ID (from @userinfobot) — real Telegram name & photo auto-fetch automatically.'}
                </p>
              </div>
              <button
                type="button"
                onClick={addUserRow}
                className="inline-flex items-center gap-1 rounded-xl border border-[#C8FF00]/50 bg-[#C8FF00]/10 px-3 py-1.5 text-xs font-extrabold text-[#C8FF00] hover:bg-[#C8FF00]/20 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{langUI === 'bn' ? 'আরেকজন ইউজার যোগ' : 'Add Another User'}</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {userRows.map((row, idx) => {
                const isLastNew = row.isNew && idx === userRows.length - 1;
                const hint = lookupHints[row.id];
                return (
                  <div
                    key={row.id}
                    className={`rounded-xl border p-3 space-y-2 transition ${
                      row.isNew
                        ? 'border-[#C8FF00]/70 bg-[#C8FF00]/5'
                        : 'border-slate-800 bg-[#0A0D14]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {renderUserAvatar(row, 'md')}
                        <div className="min-w-0 leading-tight">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-extrabold text-white">
                              {row.tg_name || row.name || (langUI === 'bn' ? `নতুন ইউজার #${idx + 1}` : `New User #${idx + 1}`)}
                            </span>
                            {row.isNew ? (
                              <span className="rounded-full bg-[#C8FF00] px-2 py-0.5 text-[9px] font-black uppercase text-slate-950">
                                {langUI === 'bn' ? 'নতুন রো' : 'NEW'}
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[9px] font-bold uppercase text-slate-400">
                                {langUI === 'bn' ? 'সেভ করা' : 'SAVED'}
                              </span>
                            )}
                          </div>
                          {row.tg_username && (
                            <div className="font-mono text-[10px] text-sky-400">{row.tg_username}</div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1 text-[11px] text-slate-300 cursor-pointer" title="Active">
                          <input
                            type="checkbox"
                            checked={row.active}
                            onChange={(e) => updateUserRow(idx, { active: e.target.checked })}
                            className="h-3.5 w-3.5 accent-[#C8FF00]"
                          />
                          <span>{langUI === 'bn' ? 'চালু' : 'Active'}</span>
                        </label>
                        <button
                          type="button"
                          disabled={userRows.length <= 1}
                          onClick={() => removeUserRow(idx)}
                          title={langUI === 'bn' ? 'ইউজার মুছুন' : 'Remove User'}
                          className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20 disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 md:grid-cols-12 md:items-center">
                      <div className="md:col-span-5 flex items-center gap-1.5">
                        <input
                          ref={isLastNew ? newChatInputRef : undefined}
                          type="text"
                          value={row.chat_id}
                          onChange={(e) => updateUserRow(idx, { chat_id: e.target.value })}
                          onBlur={(e) => handleLookupRowProfile(idx, e.target.value)}
                          placeholder={langUI === 'bn' ? 'নতুন ইউজারের Chat ID দিন...' : 'Paste Telegram Chat ID...'}
                          className="flex-1 rounded-lg border border-slate-700 bg-[#10141F] px-2.5 py-2 font-mono text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={lookupBusyIdx === idx || !row.chat_id.trim()}
                          onClick={() => handleLookupRowProfile(idx)}
                          title={langUI === 'bn' ? 'টেলিগ্রাম থেকে নাম ও ছবি খুঁজুন' : 'Fetch Real Name & Photo from Telegram'}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-400 hover:bg-sky-500/20 disabled:opacity-40 cursor-pointer"
                        >
                          {lookupBusyIdx === idx ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                        </button>
                      </div>

                      <input
                        type="text"
                        value={row.name}
                        onChange={(e) => updateUserRow(idx, { name: e.target.value })}
                        placeholder={langUI === 'bn' ? 'নাম (অটো লোড হবে অথবা লিখুন)' : 'Name (auto-filled from Telegram)'}
                        className="md:col-span-4 rounded-lg border border-slate-700 bg-[#10141F] px-2.5 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                      />

                      <select
                        value={row.role}
                        onChange={(e) => updateUserRow(idx, { role: e.target.value as TelegramUserRow['role'] })}
                        className="md:col-span-3 rounded-lg border border-slate-700 bg-[#10141F] px-2.5 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                      >
                        <option value="admin">{langUI === 'bn' ? 'Admin (সব + AI)' : 'Admin (All + AI)'}</option>
                        <option value="approver">{langUI === 'bn' ? 'Approver (অ্যাপ্রুভ + AI)' : 'Approver (Approve + AI)'}</option>
                        <option value="viewer">{langUI === 'bn' ? 'Viewer (শুধু এলার্ট)' : 'Viewer (Alerts Only)'}</option>
                      </select>
                    </div>

                    {hint && <div className="text-[11px] font-semibold text-sky-400">{hint}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </DetailModal>
    </div>
  );
};

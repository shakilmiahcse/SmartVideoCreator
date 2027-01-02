import React, { useEffect, useState } from 'react';
import {
  BellRing,
  BookOpen,
  CheckCircle2,
  Globe,
  Loader2,
  MessageSquare,
  Plus,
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

const makeEmptyUserRow = (idx: number): TelegramUserRow => ({
  id: `row_${Date.now()}_${idx}`,
  name: idx === 0 ? 'Primary Owner' : `Team Member ${idx + 1}`,
  chat_id: '',
  role: idx === 0 ? 'admin' : 'approver',
  active: true,
});

export const TelegramVaultPanel: React.FC<Props> = ({ langUI, onOpenGuide, onSaved }) => {
  const swal = useSwal();
  const [loading, setLoading] = useState(true);
  const [bots, setBots] = useState<TelegramBotItem[]>([]);
  const [assignedBotId, setAssignedBotId] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pingingId, setPingingId] = useState<string | null>(null);

  // Add / Edit Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBot, setEditingBot] = useState<TelegramBotItem | null>(null);
  const [botName, setBotName] = useState('');
  const [botToken, setBotToken] = useState('');
  const [twoWayAi, setTwoWayAi] = useState(true);
  const [botEnabled, setBotEnabled] = useState(true);
  const [userRows, setUserRows] = useState<TelegramUserRow[]>([makeEmptyUserRow(0)]);
  const [saving, setSaving] = useState(false);

  const loadVault = async () => {
    try {
      const res = await api.getTelegramBots();
      setBots(res.bots || []);
      setAssignedBotId(res.assigned_bot_id || '');
    } catch {
      // ignore initial load error
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVault();
  }, []);

  const openAddModal = () => {
    setEditingBot(null);
    setBotName(bots.length === 0 ? 'Primary Studio Bot' : `Studio Bot ${bots.length + 1}`);
    setBotToken('');
    setTwoWayAi(true);
    setBotEnabled(true);
    setUserRows([makeEmptyUserRow(0)]);
    setModalOpen(true);
  };

  const openEditModal = (bot: TelegramBotItem) => {
    setEditingBot(bot);
    setBotName(bot.name || 'Studio Telegram Bot');
    setBotToken('');
    setTwoWayAi(bot.two_way_ai !== false);
    setBotEnabled(bot.enabled !== false);
    setUserRows(
      bot.users && bot.users.length > 0
        ? bot.users.map((u) => ({
            id: u.id,
            name: u.name,
            chat_id: u.chat_id,
            role: u.role || 'approver',
            active: u.active !== false,
          }))
        : [makeEmptyUserRow(0)]
    );
    setModalOpen(true);
  };

  const addUserRow = () => {
    setUserRows((prev) => [...prev, makeEmptyUserRow(prev.length)]);
  };

  const updateUserRow = (idx: number, patch: Partial<TelegramUserRow>) => {
    setUserRows((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const removeUserRow = (idx: number) => {
    setUserRows((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  };

  const handleSaveBot = async () => {
    const cleanUsers = userRows
      .map((u) => ({
        id: u.id,
        name: (u.name || '').trim() || 'Team User',
        chat_id: (u.chat_id || '').trim(),
        role: u.role,
        active: u.active,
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
                  ? 'একাধিক বট ও প্রতিটি বটে একাধিক টিম ইউজার যোগ করুন — ফোন থেকে ভিডিও পাঠালে কভার/ক্যাপশন অটো তৈরি হবে এবং AI মেসেজ বুঝে ডাটা কাজ করে দেবে।'
                  : 'Connect multiple Telegram bots globally with multi-user rows. Phone video uploads auto-generate cover & caption, and 2-Way AI handles data tasks safely.'}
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
                  ? 'মাত্র ৬০ সেকেন্ডে @BotFather থেকে টোকেন নিয়ে যুক্ত করুন এবং একাধিক টিম ইউজারের Chat ID এড রো দিয়ে সেট করুন।'
                  : 'Connect a bot from @BotFather in under 60 seconds and add multiple authorized team users via rows.'}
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

                    {/* Authorized Team Users Chips */}
                    <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-sky-400" />
                          {langUI === 'bn'
                            ? `অনুমোদিত ইউজার (${activeUsers.length}/${bot.users?.length || 0})`
                            : `Authorized Users (${activeUsers.length}/${bot.users?.length || 0})`}
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditModal(bot)}
                          className="inline-flex items-center gap-1 text-[#C8FF00] hover:underline cursor-pointer"
                        >
                          <UserPlus className="h-3 w-3" />
                          <span>{langUI === 'bn' ? '+ ইউজার যোগ' : '+ Add Row'}</span>
                        </button>
                      </div>
                      {bot.users && bot.users.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {bot.users.map((u) => (
                            <span
                              key={u.id}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] ${
                                u.active
                                  ? 'border-slate-700 bg-[#10141F] text-slate-200'
                                  : 'border-slate-800 bg-slate-900/40 text-slate-500 line-through'
                              }`}
                            >
                              <span className="font-bold">{u.name}</span>
                              <span className="font-mono text-[10px] text-slate-400">{u.chat_id}</span>
                              <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-sky-400">
                                {u.role}
                              </span>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[11px] text-amber-400">
                          {langUI === 'bn' ? 'কোনো Chat ID যুক্ত নেই — Edit এ ক্লিক করে যোগ করুন।' : 'No Chat IDs added yet — click Edit to add users.'}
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
                      onClick={() => openEditModal(bot)}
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
              ? `টেলিগ্রাম বট এডিট: ${editingBot.name}`
              : `Edit Telegram Bot: ${editingBot.name}`
            : langUI === 'bn'
            ? 'নতুন গ্লোবাল টেলিগ্রাম বট ও ইউজার যুক্ত করুন'
            : 'Add Global Telegram Bot & Authorized Users'
        }
        subtitle={
          langUI === 'bn'
            ? 'একটি বটেই একাধিক টিম মেম্বার (Add Row) যুক্ত করতে পারবেন — সবাই ফোনে 2-Way AI চ্যাট ও অ্যাপ্রুভাল ব্যবহার করতে পারবে।'
            : 'Add one or more authorized team Chat IDs per bot using Add Row. Each user gets 2-Way AI chat & phone approvals.'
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
                  {langUI === 'bn' ? 'অনুমোদিত টেলিগ্রাম ইউজার লিস্ট (একাধিক ইউজার)' : 'Authorized Telegram Users (Multi-User)'}
                </h4>
                <p className="text-[11px] text-slate-400">
                  {langUI === 'bn'
                    ? 'প্রতিটি ইউজারের Chat ID (@userinfobot থেকে পাওয়া) আলাদা রো-তে যোগ করুন।'
                    : 'Add each team member’s Chat ID (from @userinfobot) as a separate row.'}
                </p>
              </div>
              <button
                type="button"
                onClick={addUserRow}
                className="inline-flex items-center gap-1 rounded-xl border border-[#C8FF00]/50 bg-[#C8FF00]/10 px-3 py-1.5 text-xs font-extrabold text-[#C8FF00] hover:bg-[#C8FF00]/20 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{langUI === 'bn' ? 'রো যোগ করুন' : 'Add Row'}</span>
              </button>
            </div>

            <div className="space-y-2">
              {userRows.map((row, idx) => (
                <div
                  key={row.id}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-slate-800 bg-[#0A0D14] p-2.5 md:grid-cols-12 md:items-center"
                >
                  <input
                    type="text"
                    value={row.name}
                    onChange={(e) => updateUserRow(idx, { name: e.target.value })}
                    placeholder={langUI === 'bn' ? 'নাম (যেমন: Owner)' : 'Name (e.g. Owner)'}
                    className="md:col-span-3 rounded-lg border border-slate-700 bg-[#10141F] px-2.5 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={row.chat_id}
                    onChange={(e) => updateUserRow(idx, { chat_id: e.target.value })}
                    placeholder="Chat ID (e.g. 6308640206)"
                    className="md:col-span-4 rounded-lg border border-slate-700 bg-[#10141F] px-2.5 py-2 font-mono text-xs text-white focus:border-[#C8FF00] focus:outline-none"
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
                  <div className="md:col-span-2 flex items-center justify-end gap-2">
                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-300 cursor-pointer" title="Active">
                      <input
                        type="checkbox"
                        checked={row.active}
                        onChange={(e) => updateUserRow(idx, { active: e.target.checked })}
                        className="h-3.5 w-3.5 accent-[#C8FF00]"
                      />
                      <span>{langUI === 'bn' ? 'চালু' : 'On'}</span>
                    </label>
                    <button
                      type="button"
                      disabled={userRows.length <= 1}
                      onClick={() => removeUserRow(idx)}
                      title={langUI === 'bn' ? 'রো মুছুন' : 'Remove Row'}
                      className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </DetailModal>
    </div>
  );
};

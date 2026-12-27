import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Copy,
  Database,
  Download,
  KeyRound,
  Link2,
  Loader2,
  Search,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Wand2,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import type { BackupItem, SchedulerStatus, UserProfile } from '../types';
import { DetailModal } from './ui/DetailModal';
import { Select2 } from './ui/Select2';
import { useSwal } from './ui/SweetAlert';

interface Props {
  currentUser: UserProfile;
  langUI: 'en' | 'bn';
  onRefreshAll: () => void;
}

export const AdminUsersView: React.FC<Props> = ({ currentUser, langUI, onRefreshAll }) => {
  const swal = useSwal();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const activeFilterCount = (search.trim() ? 1 : 0) + (statusFilter ? 1 : 0);

  // Backups & 24/7 Scheduler status
  const [backups, setBackups] = useState<BackupItem[]>([]);
  const [backingUp, setBackingUp] = useState(false);
  const [scheduler, setScheduler] = useState<SchedulerStatus | null>(null);

  // SaaS Direct Add Member Modal state
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newMemberPwd, setNewMemberPwd] = useState('');
  const [newRole, setNewRole] = useState<'user' | 'admin'>('user');
  const [autoApprove, setAutoApprove] = useState(true);
  const [creatingMember, setCreatingMember] = useState(false);
  const [createdCreds, setCreatedCreds] = useState<{ name: string; email: string; password: string } | null>(null);

  const generateStrongPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$';
    let out = 'Rf';
    for (let i = 0; i < 8; i++) out += chars[Math.floor(Math.random() * chars.length)];
    setNewMemberPwd(out);
  };

  const signupInviteUrl = `${window.location.origin}/?mode=register`;

  const copySignupLink = () => {
    navigator.clipboard?.writeText(signupInviteUrl);
    swal.toast(
      langUI === 'bn'
        ? 'সেলফ-রেজিস্ট্রেশন ইনভাইট লিংক কপি হয়েছে ✓'
        : 'Self-registration invite link copied ✓',
      'success'
    );
  };

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingMember(true);
    try {
      const created = await api.adminCreateUser({
        full_name: newName.trim(),
        email: newEmail.trim(),
        password: newMemberPwd,
        role: newRole,
        auto_approve: autoApprove,
      });
      setCreatedCreds({ name: created.full_name, email: created.email, password: newMemberPwd });
      swal.toast(
        langUI === 'bn'
          ? `${created.full_name} সফলভাবে যুক্ত হয়েছে ✓`
          : `Added ${created.full_name} successfully ✓`,
        'success'
      );
      setNewName('');
      setNewEmail('');
      setNewMemberPwd('');
      await loadUsers();
      onRefreshAll();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Failed to create account', 'danger');
    } finally {
      setCreatingMember(false);
    }
  };

  // Change password state
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdMsg, setPwdMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [changingPwd, setChangingPwd] = useState(false);

  const loadUsers = async () => {
    try {
      const [res, bk, sch] = await Promise.all([
        api.getAdminUsers(),
        api.getBackups().catch(() => ({ items: [] })),
        api.getSchedulerStatus().catch(() => null),
      ]);
      setUsers(res.items);
      setBackups(bk.items);
      setScheduler(sch);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleAction = async (
    id: number,
    fn: () => Promise<unknown>,
    msg: string,
    confirmOpts?: { title: string; text?: string; variant?: 'danger' | 'warning' | 'question' }
  ) => {
    if (confirmOpts) {
      const ok = await swal.confirm({
        title: confirmOpts.title,
        text: confirmOpts.text,
        variant: confirmOpts.variant || 'question',
      });
      if (!ok) return;
    }
    setBusyId(id);
    setNotice(null);
    try {
      await fn();
      setNotice(msg);
      swal.toast(msg, confirmOpts?.variant === 'danger' ? 'info' : 'success');
      await loadUsers();
      onRefreshAll();
    } catch (err) {
      const m = err instanceof Error ? err.message : 'Action failed';
      setNotice(m);
      swal.toast(m, 'danger');
    } finally {
      setBusyId(null);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangingPwd(true);
    setPwdMsg(null);
    try {
      const res = await api.changePassword({ current_password: currentPwd, new_password: newPwd });
      setPwdMsg({ ok: true, text: res.message });
      setCurrentPwd('');
      setNewPwd('');
    } catch (err) {
      setPwdMsg({ ok: false, text: err instanceof Error ? err.message : 'Password update failed' });
    } finally {
      setChangingPwd(false);
    }
  };

  const pendingUsers = users.filter((u) => u.status === 'pending');
  const filteredUsers = users.filter((u) => {
    if (statusFilter && u.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (q && !u.full_name.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-[#10141F] p-5">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-white">
            <ShieldCheck className="h-5 w-5 text-[#C8FF00]" />
            {langUI === 'bn' ? 'টিম মেম্বার ও অ্যাক্সেস অনুমোদন' : 'Team Members & Access Approvals'}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {langUI === 'bn'
              ? 'নতুন কেউ সাইন আপ করলে এখানে দেখাবে—আপনি Approve না করা পর্যন্ত সে স্টুডিও ব্যবহার করতে পারবে না।'
              : 'New signups stay locked until you approve them below.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 font-bold text-amber-400">
            Pending: {pendingUsers.length}
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 font-bold text-slate-300">
            Total: {users.length}
          </div>
          <button
            type="button"
            onClick={copySignupLink}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-200 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
            title={signupInviteUrl}
          >
            <Link2 className="h-3.5 w-3.5 text-[#C8FF00]" />
            {langUI === 'bn' ? 'সাইন-আপ লিংক কপি' : 'Copy Signup Link'}
          </button>
          <button
            type="button"
            onClick={() => {
              setCreatedCreds(null);
              if (!newMemberPwd) generateStrongPassword();
              setAddOpen(true);
            }}
            className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" />
            {langUI === 'bn' ? 'নতুন মেম্বার যোগ করুন' : 'Add Member'}
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#C8FF00]/35 bg-[#C8FF00]/10 px-4 py-2.5 text-xs font-semibold text-[#C8FF00]">
          {notice}
        </div>
      )}

      {/* Pending Requests Priority Section */}
      {pendingUsers.length > 0 && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/5 p-5 space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-bold text-amber-300">
            <UserCheck className="h-4 w-4" />
            {langUI === 'bn'
              ? `অ্যাপ্রুভালের অপেক্ষায় থাকা অ্যাকাউন্ট (${pendingUsers.length})`
              : `Pending Approval Requests (${pendingUsers.length})`}
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {pendingUsers.map((u) => (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#10141F] p-4"
              >
                <div>
                  <div className="text-sm font-bold text-white">{u.full_name}</div>
                  <div className="font-mono text-xs text-slate-400">{u.email}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    disabled={busyId === u.id}
                    onClick={() => handleAction(u.id, () => api.approveUser(u.id), `Approved ${u.email}!`)}
                    className="glow-lime inline-flex items-center gap-1 rounded-xl bg-[#C8FF00] px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                  </button>
                  <button
                    disabled={busyId === u.id}
                    onClick={() => handleAction(u.id, () => api.rejectUser(u.id), `Rejected ${u.email}.`)}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* All Users Table */}
      <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Users className="h-4 w-4 text-[#C8FF00]" /> All Accounts ({filteredUsers.length})
          </h3>
          <button
            type="button"
            onClick={() => setFiltersOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
              filtersOpen || activeFilterCount > 0
                ? 'border-[#C8FF00] bg-[#C8FF00]/15 text-[#C8FF00]'
                : 'border-slate-800 bg-[#0A0D14] text-slate-300 hover:border-slate-700'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{langUI === 'bn' ? 'ফিল্টার' : 'Filter'}</span>
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-[#C8FF00] px-1.5 py-0.5 font-mono text-[10px] font-black text-slate-950">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>
        {filtersOpen && (
          <div className="animate-fade-up flex flex-wrap items-center gap-2.5 border-b border-slate-800 bg-[#0B0E17] px-5 py-3">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search user..."
                className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] py-1.5 pl-8 pr-2.5 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              />
            </div>
            <Select2
              className="w-40"
              value={statusFilter}
              onChange={setStatusFilter}
              placeholder="All Status"
              options={[
                { value: 'pending', label: 'Pending', badge: 'WAIT' },
                { value: 'approved', label: 'Approved', badge: 'OK' },
                { value: 'rejected', label: 'Rejected', badge: 'OFF' },
              ]}
            />
          </div>
        )}
        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-[#C8FF00]" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-[#0B0E17] text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-900/40">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-white">
                          {u.full_name} {isSelf && <span className="text-[10px] text-[#C8FF00]">(You)</span>}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">{u.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            u.role === 'admin'
                              ? 'bg-purple-500/15 text-purple-400 border border-purple-500/30'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          <Shield className="h-3 w-3" /> {u.role}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            u.status === 'approved'
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : u.status === 'pending'
                              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                          }`}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {u.status !== 'approved' && (
                            <button
                              disabled={busyId === u.id}
                              onClick={() => handleAction(u.id, () => api.approveUser(u.id), `Approved ${u.email}`)}
                              className="rounded-lg bg-[#C8FF00] px-2.5 py-1 text-[11px] font-bold text-slate-950 cursor-pointer"
                            >
                              Approve
                            </button>
                          )}
                          {!isSelf && u.status !== 'rejected' && (
                            <button
                              disabled={busyId === u.id}
                              onClick={() =>
                                handleAction(u.id, () => api.rejectUser(u.id), `Suspended ${u.email}`, {
                                  title: 'Suspend User Access?',
                                  text: `${u.full_name} (${u.email}) will immediately lose access.`,
                                  variant: 'warning',
                                })
                              }
                              className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300 cursor-pointer"
                            >
                              Suspend
                            </button>
                          )}
                          {!isSelf && (
                            <button
                              disabled={busyId === u.id}
                              onClick={() =>
                                handleAction(
                                  u.id,
                                  () => api.setUserRole(u.id, u.role === 'admin' ? 'user' : 'admin'),
                                  `Updated role for ${u.email}`,
                                  {
                                    title: `Change Role to ${u.role === 'admin' ? 'User' : 'Admin'}?`,
                                    text: u.email,
                                    variant: 'question',
                                  }
                                )
                              }
                              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
                            >
                              {u.role === 'admin' ? 'Make User' : 'Make Admin'}
                            </button>
                          )}
                          {!isSelf && (
                            <button
                              disabled={busyId === u.id}
                              onClick={async () => {
                                setBusyId(u.id);
                                try {
                                  const res = await api.adminGenerateResetCode(u.id);
                                  navigator.clipboard?.writeText(res.code);
                                  swal.toast(`Reset code for ${res.email}: ${res.code} (copied ✓)`, 'success');
                                  setNotice(`Password Reset Code for ${res.email}: ${res.code} (valid ${res.expires_minutes} min)`);
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                              className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-400 hover:bg-sky-500/20 cursor-pointer"
                              title="Generate 6-digit password reset code"
                            >
                              Reset Code
                            </button>
                          )}
                          {!isSelf && (
                            <button
                              disabled={busyId === u.id}
                              onClick={() =>
                                handleAction(u.id, () => api.deleteUser(u.id), `Deleted ${u.email}`, {
                                  title: 'Permanently Delete Account?',
                                  text: `${u.full_name} (${u.email}) and their settings will be removed.`,
                                  variant: 'danger',
                                })
                              }
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
                              title="Delete account"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* VPS Admin Password Security Card */}
      <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-white">
          <KeyRound className="h-4 w-4 text-[#C8FF00]" />
          {langUI === 'bn' ? 'আপনার পাসওয়ার্ড পরিবর্তন করুন' : 'Update Your Account Password'}
        </h3>
        <form onSubmit={handleChangePassword} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="password"
            required
            value={currentPwd}
            onChange={(e) => setCurrentPwd(e.target.value)}
            placeholder="Current password"
            className="rounded-xl border border-slate-800 bg-[#080B12] px-3.5 py-2.5 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
          />
          <input
            type="password"
            required
            minLength={6}
            value={newPwd}
            onChange={(e) => setNewPwd(e.target.value)}
            placeholder="New strong password (min 6 chars)"
            className="rounded-xl border border-slate-800 bg-[#080B12] px-3.5 py-2.5 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
          />
          <button
            type="submit"
            disabled={changingPwd}
            className="rounded-xl bg-[#C8FF00] px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
          >
            {changingPwd ? 'Updating...' : 'Update Password'}
          </button>
        </form>
        {pwdMsg && (
          <p className={`mt-2.5 text-xs font-semibold ${pwdMsg.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
            {pwdMsg.text}
          </p>
        )}
      </div>

      {/* 24/7 Background Engine & Automated Database Backups Card */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <Database className="h-4 w-4 text-[#C8FF00]" />
              {langUI === 'bn' ? 'অটোমেটিক ডেটাবেজ ব্যাকআপ' : 'Automatic Database Backups'}
            </h3>
            <button
              type="button"
              disabled={backingUp}
              onClick={async () => {
                setBackingUp(true);
                try {
                  const bk = await api.backupNow();
                  swal.toast(`Backup created: ${bk.filename} (${bk.size_kb} KB) ✓`, 'success');
                  await loadUsers();
                } finally {
                  setBackingUp(false);
                }
              }}
              className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-3.5 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
            >
              {backingUp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Database className="h-3.5 w-3.5" />}
              {langUI === 'bn' ? 'এখনই ব্যাকআপ নিন' : 'Backup Now'}
            </button>
          </div>
          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {backups.length === 0 ? (
              <p className="text-xs text-slate-400">No backups yet — click Backup Now to create a snapshot.</p>
            ) : (
              backups.map((b) => (
                <div
                  key={b.filename}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-mono text-[11px] font-bold text-white">{b.filename}</div>
                    <div className="text-[10px] text-slate-400">{b.size_kb} KB</div>
                  </div>
                  <a
                    href={`/api/admin/backups/${b.filename}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-[#C8FF00] hover:border-[#C8FF00]/60"
                  >
                    <Download className="h-3 w-3" /> Download
                  </a>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <Activity className="h-4 w-4 text-emerald-400" />
              {langUI === 'bn' ? '২৪/৭ ব্যাকগ্রাউন্ড অটো-ইঞ্জিন' : '24/7 Background Auto-Engine'}
            </h3>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {scheduler?.running ? 'RUNNING' : 'STANDBY'}
            </span>
          </div>
          {scheduler && (
            <div className="grid grid-cols-2 gap-2.5 text-center">
              <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-2.5">
                <div className="font-mono text-base font-extrabold text-[#C8FF00]">{scheduler.telegram_polls}</div>
                <div className="text-[10px] text-slate-400">Telegram Polls</div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-2.5">
                <div className="font-mono text-base font-extrabold text-emerald-400">{scheduler.auto_publishes}</div>
                <div className="text-[10px] text-slate-400">Auto-Publishes</div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-2.5">
                <div className="font-mono text-base font-extrabold text-sky-400">{scheduler.autopilot_runs}</div>
                <div className="text-[10px] text-slate-400">Auto-Pilot Reels</div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-2.5">
                <div className="font-mono text-base font-extrabold text-amber-400">{scheduler.backups_count}</div>
                <div className="text-[10px] text-slate-400">Saved Backups</div>
              </div>
            </div>
          )}
          {scheduler?.last_event && (
            <div className="rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-[11px] text-slate-300">
              Latest: <strong className="text-white">{scheduler.last_event}</strong>
            </div>
          )}
        </div>
      </div>

      {/* SaaS Add Member / Client Onboarding Modal */}
      <DetailModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        maxWidthClass="max-w-lg"
        badge="SAAS MEMBER ONBOARDING"
        title={langUI === 'bn' ? 'নতুন টিম মেম্বার বা ক্লায়েন্ট যুক্ত করুন' : 'Add New Team Member or Client'}
        subtitle={
          langUI === 'bn'
            ? 'নতুন অ্যাকাউন্ট তৈরি করলে তার জন্য রেকমেন্ডেড সেটিংস ও নিজস্ব ব্র্যান্ড ওয়ার্কস্পেস অটোমেটিক সেটআপ হয়ে যাবে।'
            : 'Automatically provisions their own isolated Brand Workspace & recommended studio settings.'
        }
      >
        {createdCreds ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-400">
                <CheckCircle2 className="h-5 w-5" />
                {langUI === 'bn' ? 'অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে!' : 'Member Account Created & Ready!'}
              </div>
              <p className="text-xs text-slate-300">
                {langUI === 'bn'
                  ? 'নিচের লগইন তথ্য কপি করে নতুন মেম্বারকে WhatsApp বা Telegram-এ পাঠিয়ে দিন:'
                  : 'Copy these login details and share them with your new member:'}
              </p>
              <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3 font-mono text-xs space-y-1 text-slate-200">
                <div><span className="text-slate-400">URL:</span> {window.location.origin}</div>
                <div><span className="text-slate-400">Email:</span> <strong className="text-white">{createdCreds.email}</strong></div>
                <div><span className="text-slate-400">Password:</span> <strong className="text-[#C8FF00]">{createdCreds.password}</strong></div>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const txt = `ReelForge Studio Login\nURL: ${window.location.origin}\nEmail: ${createdCreds.email}\nPassword: ${createdCreds.password}`;
                  navigator.clipboard?.writeText(txt);
                  swal.toast(langUI === 'bn' ? 'লগইন তথ্য কপি হয়েছে ✓' : 'Login credentials copied ✓', 'success');
                }}
                className="glow-lime flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C8FF00] py-2.5 text-xs font-extrabold text-slate-950 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                {langUI === 'bn' ? 'লগইন তথ্য কপি করুন' : 'Copy Login Details'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreatedCreds(null);
                  setAddOpen(false);
                }}
                className="rounded-xl border border-slate-700 bg-slate-900 px-5 py-2.5 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCreateMember} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  {langUI === 'bn' ? 'পূর্ণ নাম' : 'Full Name'}
                </label>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Sarah Ahmed"
                  className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  {langUI === 'bn' ? 'ইমেইল অ্যাড্রেস' : 'Email Address'}
                </label>
                <input
                  required
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="member@company.com"
                  className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-300">
                  {langUI === 'bn' ? 'অস্থায়ী পাসওয়ার্ড' : 'Initial Password'}
                </label>
                <button
                  type="button"
                  onClick={generateStrongPassword}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C8FF00] hover:underline cursor-pointer"
                >
                  <Wand2 className="h-3 w-3" /> {langUI === 'bn' ? 'অটো জেনারেট' : 'Generate Strong'}
                </button>
              </div>
              <input
                required
                minLength={6}
                value={newMemberPwd}
                onChange={(e) => setNewMemberPwd(e.target.value)}
                placeholder="Min 6 characters"
                className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 font-mono text-xs text-[#C8FF00] focus:border-[#C8FF00] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  {langUI === 'bn' ? 'অ্যাকাউন্ট রোল' : 'Account Role'}
                </label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as 'user' | 'admin')}
                  className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2.5 text-xs text-white"
                >
                  <option value="user">Member / Client (Standard)</option>
                  <option value="admin">Admin (Full Access)</option>
                </select>
              </div>
              <label className="flex items-center justify-between self-end rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-xs font-semibold text-slate-200 cursor-pointer">
                <span>{langUI === 'bn' ? 'সাথে সাথে Approve করুন' : 'Approve Immediately ✓'}</span>
                <input
                  type="checkbox"
                  checked={autoApprove}
                  onChange={(e) => setAutoApprove(e.target.checked)}
                  className="accent-[#C8FF00]"
                />
              </label>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="flex-1 rounded-xl border border-slate-700 bg-slate-900 py-2.5 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingMember}
                className="glow-lime flex-[1.5] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C8FF00] py-2.5 text-xs font-extrabold text-slate-950 disabled:opacity-60 cursor-pointer"
              >
                {creatingMember ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
                {creatingMember ? 'Creating...' : langUI === 'bn' ? 'মেম্বার তৈরি করুন' : 'Create Member Account'}
              </button>
            </div>
          </form>
        )}
      </DetailModal>
    </div>
  );
};

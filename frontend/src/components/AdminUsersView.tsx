import React, { useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  CheckCircle2,
  Cloud,
  Copy,
  Database,
  Download,
  ExternalLink,
  KeyRound,
  Link2,
  Loader2,
  MapPin,
  Search,
  Settings2,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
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
  const [adminTab, setAdminTab] = useState<'team' | 'backups' | 'system'>('team');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const activeFilterCount = (search.trim() ? 1 : 0) + (statusFilter ? 1 : 0);

  // Backups, Retention Policy & Google Drive Cloud Sync
  const [backups, setBackups] = useState<BackupItem[]>([]);
  const [backupTab, setBackupTab] = useState<'local' | 'drive'>('local');
  const [backupPolicy, setBackupPolicy] = useState({
    backup_retention_days: 3,
    backup_max_local_files: 5,
    backup_delete_local_after_drive: false,
    gdrive_retention_days: 14,
    gdrive_folder_name: 'ReelForge Backups',
  });
  const [gdriveInfo, setGdriveInfo] = useState<{
    connected: boolean;
    account_email: string;
    folder_name: string;
    app_ready: boolean;
    redirect_uri: string;
    items: Array<{ id: string; filename: string; size_kb: number; created_at: string; web_link: string }>;
    error?: string;
  } | null>(null);
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [pruningNow, setPruningNow] = useState(false);
  const [connectingDrive, setConnectingDrive] = useState(false);
  const [driveGuideOpen, setDriveGuideOpen] = useState(false);
  const [driveSetupModal, setDriveSetupModal] = useState<{ redirectUri: string } | null>(null);
  const [driveClientId, setDriveClientId] = useState('');
  const [driveClientSec, setDriveClientSec] = useState('');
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
      setBackups(bk.items || []);
      if ('policy' in bk && bk.policy) setBackupPolicy(bk.policy);
      if ('gdrive' in bk && bk.gdrive) setGdriveInfo(bk.gdrive);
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

      {/* Clean 3-Tab Navigation (Team · Backups & Drive · Password & Engine) */}
      <div className="inline-flex flex-wrap rounded-2xl border border-slate-800 bg-[#10141F] p-1 shadow-sm">
        {[
          {
            id: 'team' as const,
            label: langUI === 'bn' ? `টিম ও অ্যাক্সেস (${users.length})` : `Team & Access (${users.length})`,
            icon: Users,
            badge: pendingUsers.length > 0 ? pendingUsers.length : 0,
          },
          {
            id: 'backups' as const,
            label: langUI === 'bn' ? `ব্যাকআপ ও ড্রাইভ (${backups.length})` : `Backups & Drive (${backups.length})`,
            icon: Database,
            badge: 0,
          },
          {
            id: 'system' as const,
            label: langUI === 'bn' ? 'পাসওয়ার্ড ও ২৪/৭ ইঞ্জিন' : 'Password & 24/7 Engine',
            icon: KeyRound,
            badge: 0,
          },
        ].map((t) => {
          const Icon = t.icon;
          const active = adminTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setAdminTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                active ? 'bg-[#C8FF00] text-slate-950 shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
              {t.badge > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[9.5px] font-black ${
                    active ? 'bg-slate-950 text-[#C8FF00]' : 'bg-amber-500/20 text-amber-400'
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ================= TAB 1: TEAM & ACCESS ================= */}
      {adminTab === 'team' && (
        <div className="space-y-6">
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
        </div>
      )}

      {/* ================= TAB 2: AUTOMATIC BACKUPS & GOOGLE DRIVE ================= */}
      {adminTab === 'backups' && (
      <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <Database className="h-4 w-4 text-[#C8FF00]" />
              {langUI === 'bn' ? 'অটোমেটিক ডেটাবেজ ব্যাকআপ' : 'Automatic Database Backups'}
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPolicyModalOpen(true)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-[#0A0D14] px-2.5 text-[11px] font-bold text-slate-200 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
                title="Auto-delete & Google Drive settings"
              >
                <Settings2 className="h-3.5 w-3.5" />
                {langUI === 'bn' ? `অটো-ডিলিট (${backupPolicy.backup_retention_days} দিন)` : `Auto-Clean (${backupPolicy.backup_retention_days}d)`}
              </button>
              <button
                type="button"
                disabled={pruningNow}
                onClick={async () => {
                  setPruningNow(true);
                  try {
                    const r = await api.pruneBackupsNow();
                    swal.toast(
                      langUI === 'bn'
                        ? `পুরোনো ব্যাকআপ মুছে ফেলা হয়েছে (লোকাল: ${r.local_deleted}, ড্রাইভ: ${r.gdrive_deleted})`
                        : `Cleaned old backups (Local: ${r.local_deleted}, Drive: ${r.gdrive_deleted})`,
                      'info'
                    );
                    await loadUsers();
                  } finally {
                    setPruningNow(false);
                  }
                }}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-[#0A0D14] px-2.5 text-[11px] font-bold text-slate-300 hover:text-amber-300 cursor-pointer"
                title="Clean old backups right now"
              >
                {pruningNow ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                {langUI === 'bn' ? 'ক্লিন' : 'Clean'}
              </button>
              <button
                type="button"
                disabled={backingUp}
                onClick={async () => {
                  setBackingUp(true);
                  try {
                    const bk = await api.backupNow();
                    const drivePart = bk.gdrive_uploaded
                      ? ' + Uploaded to Google Drive'
                      : bk.gdrive_error
                      ? ` (Drive warning: ${bk.gdrive_error})`
                      : '';
                    swal.toast(`Backup created: ${bk.filename} (${bk.size_kb} KB)${drivePart}`, 'success');
                    await loadUsers();
                  } finally {
                    setBackingUp(false);
                  }
                }}
                className="glow-lime inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#C8FF00] px-3 text-[11px] font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
              >
                {backingUp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Database className="h-3.5 w-3.5" />}
                {langUI === 'bn' ? 'এখনই ব্যাকআপ' : 'Backup Now'}
              </button>
            </div>
          </div>

          {/* Google Drive Cloud Backup Status Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  gdriveInfo?.connected ? 'bg-emerald-500/15 text-emerald-400' : 'bg-sky-500/15 text-sky-400'
                }`}
              >
                <Cloud className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-extrabold text-white">
                  {gdriveInfo?.connected
                    ? `Google Drive · ${gdriveInfo.account_email || 'Connected'}`
                    : langUI === 'bn'
                    ? 'Google Drive অটো-ব্যাকআপ যুক্ত করুন'
                    : 'Connect Google Drive Auto-Backup'}
                </div>
                <div className="text-[10.5px] text-slate-400">
                  {gdriveInfo?.connected
                    ? langUI === 'bn'
                      ? `ফোল্ডার: ${gdriveInfo.folder_name} · ${backupPolicy.gdrive_retention_days} দিন পর অটো-ডিলিট`
                      : `Folder: ${gdriveInfo.folder_name} · Auto-deletes after ${backupPolicy.gdrive_retention_days}d`
                    : langUI === 'bn'
                    ? 'প্রতিদিনের ব্যাকআপ অটো ড্রাইভে আপলোড হবে ও পুরোনোগুলো মুছে যাবে'
                    : 'Auto-uploads daily snapshots & prunes old files automatically'}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDriveGuideOpen(true)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-[#10141F] px-2.5 text-[11px] font-bold text-slate-200 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
                title="Step-by-step Google Drive setup guide"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#C8FF00]" />
                {langUI === 'bn' ? 'গাইড' : 'Guide'}
              </button>

              {gdriveInfo?.connected ? (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await swal.confirm({
                      title: langUI === 'bn' ? 'Google Drive ডিসকানেক্ট করবেন?' : 'Disconnect Google Drive?',
                      text: langUI === 'bn' ? 'ড্রাইভে থাকা পুরোনো ব্যাকআপ মুছবে না, শুধু নতুন অটো-আপলোড বন্ধ হবে।' : 'Existing backups in Drive stay safe; only future auto-uploads stop.',
                      variant: 'warning',
                      confirmText: langUI === 'bn' ? 'ডিসকানেক্ট' : 'Disconnect',
                    });
                    if (!ok) return;
                    await api.disconnectGdrive();
                    swal.toast('Google Drive disconnected', 'info');
                    await loadUsers();
                  }}
                  className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[10.5px] font-bold text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                >
                  Disconnect
                </button>
              ) : (
                <button
                  type="button"
                  disabled={connectingDrive}
                  onClick={async () => {
                    setConnectingDrive(true);
                    try {
                      const res = await api.startGdriveOAuth();
                      if (res.needs_app_setup) {
                        setDriveSetupModal({ redirectUri: res.redirect_uri });
                      } else if (res.auth_url) {
                        window.location.href = res.auth_url;
                      }
                    } catch (err) {
                      swal.toast(err instanceof Error ? err.message : 'Google Drive setup failed', 'danger');
                    } finally {
                      setConnectingDrive(false);
                    }
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 text-[11px] font-extrabold text-sky-300 hover:bg-sky-500/25 cursor-pointer"
                >
                  {connectingDrive ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Cloud className="h-3.5 w-3.5" />}
                  {langUI === 'bn' ? 'Google Drive কানেক্ট' : 'Connect Drive'}
                </button>
              )}
            </div>
          </div>

          {/* Local vs Google Drive Backups Toggle */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1 rounded-xl border border-slate-800 bg-[#0A0D14] p-1 text-[11px]">
              <button
                type="button"
                onClick={() => setBackupTab('local')}
                className={`rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
                  backupTab === 'local' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Local ({backups.length})
              </button>
              <button
                type="button"
                onClick={() => setBackupTab('drive')}
                className={`rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
                  backupTab === 'drive' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Google Drive ({gdriveInfo?.items?.length || 0})
              </button>
            </div>
            <span className="font-mono text-[10px] text-slate-400">
              {backupTab === 'local'
                ? `Max ${backupPolicy.backup_max_local_files} files · ${backupPolicy.backup_retention_days}d`
                : `Auto-clean > ${backupPolicy.gdrive_retention_days}d`}
            </span>
          </div>

          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {backupTab === 'local' ? (
              backups.length === 0 ? (
                <p className="text-xs text-slate-400">No local backups — click Backup Now to create a snapshot.</p>
              ) : (
                backups.map((b) => (
                  <div
                    key={b.filename}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-mono text-[11px] font-bold text-white">{b.filename}</div>
                      <div className="text-[10px] text-slate-400">{b.size_kb} KB</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <a
                        href={`/api/admin/backups/${b.filename}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-[#C8FF00] hover:border-[#C8FF00]/60"
                      >
                        <Download className="h-3 w-3" /> Download
                      </a>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteLocalBackup(b.filename);
                          swal.toast('Local backup deleted', 'info');
                          await loadUsers();
                        }}
                        className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                        title="Delete backup"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))
              )
            ) : !gdriveInfo?.connected ? (
              <p className="text-xs text-slate-400">
                {langUI === 'bn'
                  ? 'উপরের "Google Drive কানেক্ট" বাটনে ক্লিক করে ক্লাউড ব্যাকআপ চালু করুন।'
                  : 'Click "Connect Drive" above to sync backups directly to your Google Drive.'}
              </p>
            ) : (gdriveInfo.items || []).length === 0 ? (
              <p className="text-xs text-slate-400">
                {gdriveInfo.error
                  ? gdriveInfo.error
                  : langUI === 'bn'
                  ? 'ড্রাইভে এখনো ব্যাকআপ যায়নি — "এখনই ব্যাকআপ" চাপুন।'
                  : 'No backups in Drive yet — click Backup Now to upload your first snapshot.'}
              </p>
            ) : (
              (gdriveInfo.items || []).map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-mono text-[11px] font-bold text-white">{f.filename}</div>
                    <div className="text-[10px] text-slate-400">{f.size_kb} KB · Google Drive</div>
                  </div>
                  {f.web_link && (
                    <a
                      href={f.web_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-[10px] font-bold text-sky-300 hover:bg-sky-500/20"
                    >
                      <ExternalLink className="h-3 w-3" /> Open
                    </a>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 3: PASSWORD SECURITY & 24/7 ENGINE ================= */}
      {adminTab === 'system' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* VPS Admin Password Security Card */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <KeyRound className="h-4 w-4 text-[#C8FF00]" />
              {langUI === 'bn' ? 'আপনার পাসওয়ার্ড পরিবর্তন করুন' : 'Update Your Account Password'}
            </h3>
            <form onSubmit={handleChangePassword} className="space-y-3">
              <input
                type="password"
                required
                value={currentPwd}
                onChange={(e) => setCurrentPwd(e.target.value)}
                placeholder={langUI === 'bn' ? 'বর্তমান পাসওয়ার্ড' : 'Current password'}
                className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3.5 py-2.5 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              />
              <input
                type="password"
                required
                minLength={6}
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                placeholder={langUI === 'bn' ? 'নতুন শক্তিশালী পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' : 'New strong password (min 6 chars)'}
                className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3.5 py-2.5 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              />
              <button
                type="submit"
                disabled={changingPwd}
                className="glow-lime w-full rounded-xl bg-[#C8FF00] px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
              >
                {changingPwd
                  ? langUI === 'bn'
                    ? 'আপডেট হচ্ছে...'
                    : 'Updating...'
                  : langUI === 'bn'
                  ? 'পাসওয়ার্ড আপডেট করুন'
                  : 'Update Password'}
              </button>
            </form>
            {pwdMsg && (
              <p className={`text-xs font-semibold ${pwdMsg.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                {pwdMsg.text}
              </p>
            )}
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
      )}

      {/* ================= STEP-BY-STEP GOOGLE DRIVE CONNECTION GUIDE MODAL ================= */}
      <DetailModal
        open={driveGuideOpen}
        onClose={() => setDriveGuideOpen(false)}
        maxWidthClass="max-w-2xl"
        badge="STEP-BY-STEP SETUP GUIDE"
        title={langUI === 'bn' ? 'Google Drive অটো-ব্যাকআপ কানেক্ট করার গাইড' : 'Google Drive Auto-Backup Setup Guide'}
        subtitle={
          langUI === 'bn'
            ? 'মাত্র ২ মিনিটে একবার সেটআপ করুন — এরপর প্রতিদিনের ব্যাকআপ অটো Google Drive-এ জমা হবে ও পুরোনোগুলো নিজে থেকেই মুছে যাবে।'
            : 'Follow these 4 quick steps once — daily backups will auto-upload to your Google Drive and auto-prune expired files.'
        }
      >
        {(() => {
          const redirUri = gdriveInfo?.redirect_uri || `${window.location.origin}/api/oauth/gdrive/callback`;
          const guideSteps = [
            {
              en: 'Open Google Cloud Console (use the SAME project you created for YouTube if you already have one!) and click "Enable" on Google Drive API.',
              bn: 'Google Cloud Console খুলুন (আগে YouTube-এর জন্য প্রজেক্ট বানিয়ে থাকলে ওই একই প্রজেক্টই ব্যবহার করতে পারবেন!) এবং "Google Drive API" চালু (Enable) করুন।',
              path: 'Google Cloud Console → APIs & Services → Library → Google Drive API → Enable',
              linkUrl: 'https://console.cloud.google.com/apis/library/drive.googleapis.com',
              linkLabelEn: 'Open Google Drive API',
              linkLabelBn: 'Google Drive API খুলুন',
            },
            {
              en: 'Open OAuth 2.0 Credentials → click your Web Client (or create a new Web Application OAuth Client) → add this exact Authorized Redirect URI and Save:',
              bn: 'Credentials পেজে গিয়ে আপনার OAuth Web Client খুলুন (অথবা নতুন Web Application OAuth Client বানান) → নিচের হুবহু Redirect URI-টি Authorized Redirect URIs-এ পেস্ট করে Save করুন:',
              path: 'APIs & Services → Credentials → OAuth 2.0 Client IDs → Authorized redirect URIs',
              copyText: redirUri,
              linkUrl: 'https://console.cloud.google.com/apis/credentials',
              linkLabelEn: 'Open Google Credentials',
              linkLabelBn: 'Credentials পেজ খুলুন',
            },
            {
              en: 'If your Google app is in "Testing" mode, open OAuth Consent Screen → Test Users → make sure your Gmail address is added so Google allows login.',
              bn: 'আপনার Google App যদি "Testing" মোডে থাকে, তাহলে OAuth Consent Screen → Test Users-এ গিয়ে আপনার নিজের Gmail অ্যাড করা আছে কি না নিশ্চিত করুন।',
              path: 'APIs & Services → OAuth consent screen → Test users → + Add Users',
              linkUrl: 'https://console.cloud.google.com/apis/credentials/consent',
              linkLabelEn: 'Open OAuth Consent Screen',
              linkLabelBn: 'OAuth Consent Screen খুলুন',
            },
            {
              en: 'Click "Connect Google Drive Now" below. If YouTube OAuth is already saved, it reuses your Google Client automatically — just sign in and click Allow!',
              bn: 'এবার নিচের "এখনই Google Drive কানেক্ট করুন" বাটনে ক্লিক করুন। আগে YouTube কানেক্ট করা থাকলে Client ID/Secret আবার দিতে হবে না — শুধু Gmail দিয়ে Allow চাপলেই রেডি!',
              path: 'ReelForge → Connect Drive → Sign in with Google → Allow (drive.file)',
            },
          ];

          return (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
                <span className="inline-flex items-center gap-2 font-bold">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  {langUI === 'bn'
                    ? 'নিরাপদ অ্যাক্সেস (drive.file): অ্যাপ শুধু নিজের তৈরি "ReelForge Backups" ফোল্ডার দেখতে পারবে, আপনার ব্যক্তিগত ড্রাইভ ফাইল নয়।'
                    : 'Least-Privilege Scope (drive.file): Only accesses backups created inside "ReelForge Backups", never your personal Drive files.'}
                </span>
              </div>

              <div className="space-y-2.5">
                {guideSteps.map((st, idx) => (
                  <div key={idx} className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-3.5 space-y-2">
                    <div className="flex items-start gap-3 text-xs leading-relaxed text-slate-200">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#C8FF00] font-mono text-[11px] font-black text-slate-950">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1 space-y-2 pt-0.5">
                        <p className="font-medium text-white">{langUI === 'bn' ? st.bn : st.en}</p>

                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#10141F] px-2.5 py-1 font-mono text-[10px] font-semibold text-slate-400">
                          <MapPin className="h-3 w-3 shrink-0 text-[#C8FF00]" />
                          <span>{st.path}</span>
                        </div>

                        {st.copyText && (
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#10141F] px-3 py-2">
                            <code className="truncate font-mono text-[11px] text-[#C8FF00]">{st.copyText}</code>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(st.copyText!);
                                swal.toast(langUI === 'bn' ? 'Redirect URI কপি হয়েছে' : 'Redirect URI copied', 'info');
                              }}
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#C8FF00]/15 px-2.5 py-1 text-[10px] font-bold text-[#C8FF00] hover:bg-[#C8FF00]/25 cursor-pointer"
                            >
                              <Copy className="h-3 w-3" /> {langUI === 'bn' ? 'কপি' : 'Copy'}
                            </button>
                          </div>
                        )}

                        {st.linkUrl && (
                          <div>
                            <a
                              href={st.linkUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-[11px] font-bold text-sky-300 hover:bg-sky-500/25"
                            >
                              <span>{langUI === 'bn' ? st.linkLabelBn : st.linkLabelEn}</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                <button
                  type="button"
                  onClick={() => setDriveGuideOpen(false)}
                  className="rounded-xl border border-slate-700 bg-[#0A0D14] px-4 py-2 text-xs font-bold text-slate-300 cursor-pointer"
                >
                  {langUI === 'bn' ? 'বন্ধ করুন' : 'Close'}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDriveGuideOpen(false);
                      setDriveSetupModal({ redirectUri: redirUri });
                    }}
                    className="rounded-xl border border-slate-700 bg-[#0A0D14] px-3.5 py-2 text-xs font-bold text-slate-200 hover:border-[#C8FF00]/60 cursor-pointer"
                  >
                    {langUI === 'bn' ? 'আলাদা Client ID বসান' : 'Enter Custom Client ID'}
                  </button>
                  <button
                    type="button"
                    disabled={connectingDrive}
                    onClick={async () => {
                      setConnectingDrive(true);
                      try {
                        const res = await api.startGdriveOAuth();
                        setDriveGuideOpen(false);
                        if (res.needs_app_setup) {
                          setDriveSetupModal({ redirectUri: res.redirect_uri });
                        } else if (res.auth_url) {
                          window.location.href = res.auth_url;
                        }
                      } catch (err) {
                        swal.toast(err instanceof Error ? err.message : 'Google Drive connect failed', 'danger');
                      } finally {
                        setConnectingDrive(false);
                      }
                    }}
                    className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                  >
                    {connectingDrive ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Cloud className="h-3.5 w-3.5" />}
                    {langUI === 'bn' ? 'এখনই Google Drive কানেক্ট করুন' : 'Connect Google Drive Now'}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </DetailModal>

      {/* ================= BACKUP RETENTION & AUTO-CLEANUP POLICY MODAL ================= */}
      <DetailModal
        open={policyModalOpen}
        onClose={() => setPolicyModalOpen(false)}
        maxWidthClass="max-w-lg"
        badge="AUTO-CLEANUP & CLOUD RETENTION"
        title={langUI === 'bn' ? 'ব্যাকআপ রিটেনশন ও অটো-ডিলিট সেটিংস' : 'Backup Auto-Cleanup & Drive Policy'}
        subtitle={
          langUI === 'bn'
            ? 'পুরোনো ব্যাকআপ অটোমেটিক ডিলিট হয়ে সার্ভার এবং Google Drive দুটোই খালি রাখবে'
            : 'Automatically deletes expired snapshots on both server disk and Google Drive'
        }
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSavingPolicy(true);
            try {
              await api.updateBackupPolicy(backupPolicy);
              await api.pruneBackupsNow();
              swal.toast(
                langUI === 'bn' ? 'রিটেনশন পলিসি সেভ ও পুরোনো ব্যাকআপ ক্লিন হয়েছে' : 'Retention policy saved & old backups cleaned',
                'success'
              );
              setPolicyModalOpen(false);
              await loadUsers();
            } finally {
              setSavingPolicy(false);
            }
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-300">
                {langUI === 'bn' ? 'লোকাল ব্যাকআপ কতদিন রাখবে?' : 'Auto-Delete Local Backups After'}
              </label>
              <select
                value={backupPolicy.backup_retention_days}
                onChange={(e) => setBackupPolicy((p) => ({ ...p, backup_retention_days: Number(e.target.value) }))}
                className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs text-white"
              >
                <option value={1}>1 Day (Ultra-Light)</option>
                <option value={2}>2 Days</option>
                <option value={3}>3 Days (Recommended)</option>
                <option value={7}>7 Days (1 Week)</option>
                <option value={14}>14 Days</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-300">
                {langUI === 'bn' ? 'সর্বোচ্চ লোকাল ফাইল সংখ্যা' : 'Max Local Files Kept'}
              </label>
              <select
                value={backupPolicy.backup_max_local_files}
                onChange={(e) => setBackupPolicy((p) => ({ ...p, backup_max_local_files: Number(e.target.value) }))}
                className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs text-white"
              >
                <option value={2}>Max 2 Files</option>
                <option value={3}>Max 3 Files</option>
                <option value={5}>Max 5 Files (Rec)</option>
                <option value={7}>Max 7 Files</option>
                <option value={10}>Max 10 Files</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-300">
                {langUI === 'bn' ? 'Google Drive-এ কতদিন রাখবে?' : 'Auto-Delete Drive Backups After'}
              </label>
              <select
                value={backupPolicy.gdrive_retention_days}
                onChange={(e) => setBackupPolicy((p) => ({ ...p, gdrive_retention_days: Number(e.target.value) }))}
                className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs text-white"
              >
                <option value={3}>3 Days</option>
                <option value={7}>7 Days (1 Week)</option>
                <option value={14}>14 Days (Recommended)</option>
                <option value={30}>30 Days (1 Month)</option>
                <option value={60}>60 Days</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-300">
                {langUI === 'bn' ? 'Google Drive ফোল্ডার নাম' : 'Google Drive Folder Name'}
              </label>
              <input
                value={backupPolicy.gdrive_folder_name}
                onChange={(e) => setBackupPolicy((p) => ({ ...p, gdrive_folder_name: e.target.value }))}
                className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-xs text-slate-200 cursor-pointer">
            <span>
              {langUI === 'bn'
                ? 'Google Drive-এ আপলোড হলে সাথে সাথে লোকাল কপি মুছে ফেলুন (০ MB সার্ভার স্পেস)'
                : 'Delete local copy right after Google Drive upload (Saves 100% server disk)'}
            </span>
            <input
              type="checkbox"
              checked={backupPolicy.backup_delete_local_after_drive}
              onChange={(e) => setBackupPolicy((p) => ({ ...p, backup_delete_local_after_drive: e.target.checked }))}
              className="h-4 w-4 accent-[#C8FF00]"
            />
          </label>

          {gdriveInfo?.redirect_uri && (
            <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3 space-y-1">
              <div className="text-[10px] font-bold uppercase text-slate-400">
                Google Cloud OAuth Redirect URI (Add once in Google Cloud Console)
              </div>
              <div className="flex items-center justify-between gap-2">
                <code className="truncate font-mono text-[11px] text-[#C8FF00]">{gdriveInfo.redirect_uri}</code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(gdriveInfo.redirect_uri);
                    swal.toast('Redirect URI copied', 'info');
                  }}
                  className="rounded-lg bg-[#C8FF00]/15 px-2 py-1 text-[10px] font-bold text-[#C8FF00] cursor-pointer"
                >
                  Copy
                </button>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPolicyModalOpen(false)}
              className="rounded-xl border border-slate-700 bg-[#0A0D14] px-4 py-2 text-xs font-bold text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPolicy}
              className="glow-lime rounded-xl bg-[#C8FF00] px-5 py-2 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
            >
              {savingPolicy ? 'Saving...' : langUI === 'bn' ? 'সেভ ও ক্লিন করুন' : 'Save & Clean Now'}
            </button>
          </div>
        </form>
      </DetailModal>

      {/* ================= 1-TIME GOOGLE DRIVE OAUTH SETUP MODAL ================= */}
      <DetailModal
        open={!!driveSetupModal}
        onClose={() => setDriveSetupModal(null)}
        maxWidthClass="max-w-lg"
        badge="1-TIME GOOGLE DRIVE SETUP"
        title={langUI === 'bn' ? 'Google Drive ক্লাউড ব্যাকআপ সেটআপ' : '1-Time Google Drive Setup'}
        subtitle={
          langUI === 'bn'
            ? 'আপনি যদি আগেই YouTube-এর জন্য Google Cloud App বানিয়ে থাকেন, শুধু Google Drive API এনাবল করে নিচের Redirect URI যুক্ত করুন!'
            : 'Enable Google Drive API in your Google Cloud Console, add this Redirect URI, and paste Client ID & Secret once.'
        }
      >
        {driveSetupModal && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setConnectingDrive(true);
              try {
                const res = await api.startGdriveOAuth({
                  gdrive_client_id: driveClientId.trim(),
                  gdrive_client_secret: driveClientSec.trim(),
                });
                if (res.auth_url) {
                  window.location.href = res.auth_url;
                }
              } catch (err) {
                swal.toast(err instanceof Error ? err.message : 'Failed to start Drive login', 'danger');
              } finally {
                setConnectingDrive(false);
              }
            }}
            className="space-y-3.5"
          >
            <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3 space-y-1.5">
              <div className="text-[10.5px] font-bold text-slate-300">
                Step 1: Enable "Google Drive API" & add this Authorized Redirect URI:
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-[#10141F] px-2.5 py-1.5">
                <code className="truncate font-mono text-[11px] text-[#C8FF00]">{driveSetupModal.redirectUri}</code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(driveSetupModal.redirectUri);
                    swal.toast('Copied', 'info');
                  }}
                  className="shrink-0 rounded bg-[#C8FF00]/15 px-2 py-0.5 text-[10px] font-bold text-[#C8FF00] cursor-pointer"
                >
                  Copy
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">Google Client ID</label>
                <input
                  required
                  value={driveClientId}
                  onChange={(e) => setDriveClientId(e.target.value)}
                  placeholder="...apps.googleusercontent.com"
                  className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 font-mono text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">Google Client Secret</label>
                <input
                  required
                  value={driveClientSec}
                  onChange={(e) => setDriveClientSec(e.target.value)}
                  placeholder="GOCSPX-..."
                  className="w-full rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2 font-mono text-xs text-white"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDriveSetupModal(null)}
                className="rounded-xl border border-slate-700 bg-[#0A0D14] px-4 py-2 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={connectingDrive}
                className="glow-lime rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-extrabold text-slate-950 cursor-pointer"
              >
                {connectingDrive ? 'Connecting...' : 'Save & Continue to Google Drive'}
              </button>
            </div>
          </form>
        )}
      </DetailModal>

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
                  <KeyRound className="h-3 w-3" /> {langUI === 'bn' ? 'অটো জেনারেট' : 'Generate Strong'}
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

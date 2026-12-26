import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import type { UserProfile } from '../types';

interface Props {
  currentUser: UserProfile;
  langUI: 'en' | 'bn';
  onRefreshAll: () => void;
}

export const AdminUsersView: React.FC<Props> = ({ currentUser, langUI, onRefreshAll }) => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Change password state
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdMsg, setPwdMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [changingPwd, setChangingPwd] = useState(false);

  const loadUsers = async () => {
    try {
      const res = await api.getAdminUsers();
      setUsers(res.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleAction = async (id: number, fn: () => Promise<unknown>, msg: string) => {
    setBusyId(id);
    setNotice(null);
    try {
      await fn();
      setNotice(msg);
      await loadUsers();
      onRefreshAll();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Action failed');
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

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-[#10141F] p-5">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-white">
            <ShieldCheck className="h-5 w-5 text-[#C8FF00]" />
            {langUI === 'bn' ? 'অ্যাডমিন ইউজার অ্যাপ্রুভাল ও VPS সিকিউরিটি' : 'Admin Access Control & User Approvals'}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {langUI === 'bn'
              ? 'নতুন কেউ রেজিস্ট্রেশন করলে এখানে আসবে—আপনি Approve না করা পর্যন্ত সে কিছুই ব্যবহার করতে পারবে না।'
              : 'Every newly registered user is locked by default until you approve them below.'}
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 font-bold text-amber-300">
            Pending: {pendingUsers.length}
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2 font-bold text-slate-300">
            Total Users: {users.length}
          </div>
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
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Users className="h-4 w-4 text-[#C8FF00]" /> All Registered Accounts
          </h3>
        </div>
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
                {users.map((u) => {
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
                              onClick={() => handleAction(u.id, () => api.rejectUser(u.id), `Revoked access for ${u.email}`)}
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
                                  `Updated role for ${u.email}`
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
                              onClick={() => handleAction(u.id, () => api.deleteUser(u.id), `Deleted ${u.email}`)}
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
          {langUI === 'bn' ? 'অ্যাডমিন পাসওয়ার্ড পরিবর্তন করুন (VPS-এর জন্য জরুরি)' : 'Change Your Account Password (Recommended for VPS)'}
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
    </div>
  );
};

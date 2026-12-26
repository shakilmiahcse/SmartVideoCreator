import React, { useState } from 'react';
import { CheckCircle2, Clock, Send, ThumbsDown, Video } from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { api } from '../api';
import type { ReelItem } from '../types';
import { StatusPill } from './DashboardView';

interface Props {
  reels: ReelItem[];
  settingsMap: Record<string, string>;
  langUI: 'en' | 'bn';
  onRefreshAll: () => void;
}

const PEAK_HOURS = [
  { hour: '12p', hr24: 12, active: 28 },
  { hour: '1p', hr24: 13, active: 34 },
  { hour: '2p', hr24: 14, active: 30 },
  { hour: '3p', hr24: 15, active: 36 },
  { hour: '4p', hr24: 16, active: 44 },
  { hour: '5p', hr24: 17, active: 58 },
  { hour: '6p', hr24: 18, active: 76 },
  { hour: '7p', hr24: 19, active: 98 },
  { hour: '8p', hr24: 20, active: 84 },
  { hour: '9p', hr24: 21, active: 62 },
];

export const ApprovalsView: React.FC<Props> = ({ reels, settingsMap, langUI, onRefreshAll }) => {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const configuredPublish = settingsMap.daily_publish_time || '19:00';
  const configuredHour = parseInt(configuredPublish.split(':')[0] || '19', 10);

  const pendingReels = reels.filter((r) => r.status === 'ready_for_approval');
  const publishedReels = reels.filter((r) => r.status === 'published');

  const handleAction = async (reel: ReelItem, action: 'approve' | 'reject') => {
    setBusyId(reel.id);
    setNotice(null);
    try {
      await api.approveReel(reel.id, { action, scheduled_time: reel.scheduled_time, platforms: reel.platforms });
      setNotice(action === 'approve' ? `Reel #${reel.id} Approved for ${reel.scheduled_time} ✓` : `Reel #${reel.id} Rejected.`);
      onRefreshAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleResendTelegram = async (reelId: number) => {
    setBusyId(reelId);
    try {
      const res = await api.sendTelegram(reelId);
      setNotice(res.sent ? `Reel #${reelId} sent to Telegram ✓` : `Telegram: ${res.reason}`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Compact Visual Peak Bar */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-3 lg:col-span-4">
          <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#10141F] p-5">
            <span className="text-[11px] font-bold uppercase text-slate-400">
              {langUI === 'bn' ? 'অপেক্ষমাণ' : 'Pending'}
            </span>
            <div className="mt-2 font-mono text-4xl font-black text-[#C8FF00]">{pendingReels.length}</div>
            <span className="mt-2 text-[11px] text-slate-500">1-Tap Ready</span>
          </div>
          <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#10141F] p-5">
            <span className="text-[11px] font-bold uppercase text-slate-400">
              {langUI === 'bn' ? 'পাবলিশড' : 'Published'}
            </span>
            <div className="mt-2 font-mono text-4xl font-black text-emerald-400">{publishedReels.length}</div>
            <span className="mt-2 text-[11px] text-slate-500">Live Reels</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-4 lg:col-span-8">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-bold text-white">
              <Clock className="h-3.5 w-3.5 text-[#C8FF00]" />
              {langUI === 'bn' ? 'অডিয়েন্স পিক আওয়ার' : 'Audience Peak Hours'}
            </span>
            <span className="rounded-full bg-[#C8FF00] px-2.5 py-0.5 font-mono text-[10px] font-black text-slate-950">
              {configuredPublish}
            </span>
          </div>
          <div className="h-28 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={PEAK_HOURS}>
                <XAxis dataKey="hour" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0E1320', border: '1px solid #1E293B', borderRadius: 10, fontSize: 11 }} />
                <Bar dataKey="active" radius={[6, 6, 0, 0]}>
                  {PEAK_HOURS.map((entry, idx) => (
                    <Cell key={idx} fill={entry.hr24 === configuredHour ? '#C8FF00' : '#293449'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#C8FF00]/30 bg-[#C8FF00]/10 px-4 py-2.5 text-xs font-semibold text-[#C8FF00]">
          {notice}
        </div>
      )}

      {/* Visual 9:16 Review Deck */}
      {pendingReels.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0D111A] py-12 text-center">
          <Video className="mx-auto h-9 w-9 text-slate-600" />
          <p className="mt-2 text-xs font-semibold text-slate-400">Queue Clear ✓</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {pendingReels.map((reel) => (
            <div
              key={reel.id}
              className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-[#10141F] p-4 sm:flex-row transition hover:border-[#C8FF00]/40"
            >
              <div className="aspect-[9/16] w-full shrink-0 overflow-hidden rounded-2xl border border-slate-800 bg-black sm:w-40">
                {reel.video_path ? (
                  <video src={reel.video_path} poster={reel.cover_path || undefined} controls playsInline className="h-full w-full object-cover" />
                ) : reel.cover_path ? (
                  <img src={reel.cover_path} alt={reel.title} className="h-full w-full object-cover" />
                ) : null}
              </div>
              <div className="flex flex-1 flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#C8FF00]">#{reel.id} · {reel.duration_sec}s</span>
                    <StatusPill status={reel.status} />
                  </div>
                  <h4 className="mt-1.5 text-base font-bold text-white">{reel.title}</h4>
                  <p className="mt-1.5 line-clamp-3 text-xs text-slate-400">{reel.caption}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {reel.platforms.map((p) => (
                      <span key={p} className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-300 border border-slate-800">
                        {p.replace('_shorts', '').replace('_reels', '')}
                      </span>
                    ))}
                    <span className="rounded-md bg-[#C8FF00]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#C8FF00]">
                      ⏰ {reel.scheduled_time}
                    </span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    disabled={busyId === reel.id}
                    onClick={() => handleAction(reel, 'approve')}
                    className="glow-lime flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#C8FF00] py-2.5 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                  </button>
                  <button
                    disabled={busyId === reel.id}
                    onClick={() => handleResendTelegram(reel.id)}
                    className="rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-2.5 text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                    title="Send to Telegram"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                  <button
                    disabled={busyId === reel.id}
                    onClick={() => handleAction(reel, 'reject')}
                    className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                    title="Reject"
                  >
                    <ThumbsDown className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

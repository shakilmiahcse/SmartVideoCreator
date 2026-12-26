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
      setNotice(
        action === 'approve'
          ? `Reel #${reel.id} approved and queued for ${reel.scheduled_time} (${reel.platforms.join(', ')})!`
          : `Reel #${reel.id} rejected.`
      );
      onRefreshAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleResendTelegram = async (reelId: number) => {
    setBusyId(reelId);
    try {
      const res = await api.sendTelegram(reelId);
      setNotice(res.sent ? `Reel #${reelId} sent to your Telegram Bot!` : `Telegram: ${res.reason}`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Peak Activity Header */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 lg:col-span-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <CheckCircle2 className="h-4 w-4 text-[#C8FF00]" />
            {langUI === 'bn' ? '১-ট্যাপ অ্যাপ্রুভাল ইনবক্স' : '1-Tap Human Approval Inbox'}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
            {langUI === 'bn'
              ? 'কোনো ভিডিও অটো-পোস্ট হওয়ার আগে এখানে এবং আপনার টেলিগ্রামে আসবে। আপনি "Yes / Approve" চাপলেই নির্ধারিত সময়ে পোস্ট হবে।'
              : 'Human-in-the-loop safety gate: every rendered reel pauses here and pings your Telegram Bot so nothing publishes without your tap.'}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3">
              <div className="text-[11px] text-slate-400">Awaiting Review</div>
              <div className="mt-1 text-2xl font-bold text-[#C8FF00]">{pendingReels.length}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-3">
              <div className="text-[11px] text-slate-400">Scheduled / Published</div>
              <div className="mt-1 text-2xl font-bold text-emerald-400">{publishedReels.length}</div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 lg:col-span-7">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <Clock className="h-4 w-4 text-[#C8FF00]" />
              Audience Peak Activity Window
            </h3>
            <span className="rounded-full bg-[#C8FF00] px-2.5 py-0.5 text-[11px] font-bold text-slate-950">
              Configured Window: {configuredPublish}
            </span>
          </div>
          <div className="h-36 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={PEAK_HOURS}>
                <XAxis dataKey="hour" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0E1320', border: '1px solid #1E293B', borderRadius: 10, fontSize: 12 }}
                />
                <Bar dataKey="active" radius={[5, 5, 0, 0]}>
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

      {/* Pending Queue */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">
          Pending Your Approval ({pendingReels.length})
        </h3>
        {pendingReels.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0D111A] py-12 text-center">
            <Video className="mx-auto h-9 w-9 text-slate-600" />
            <p className="mt-2 text-sm text-slate-400">All caught up! No reels waiting for approval.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {pendingReels.map((reel) => (
              <div
                key={reel.id}
                className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-[#10141F] p-5 sm:flex-row"
              >
                <div className="aspect-[9/16] w-full shrink-0 overflow-hidden rounded-2xl border border-slate-800 bg-black sm:w-44">
                  {reel.video_path && (
                    <video src={reel.video_path} controls playsInline className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="flex flex-1 flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-[#C8FF00]">REEL #{reel.id}</span>
                      <StatusPill status={reel.status} />
                    </div>
                    <h4 className="mt-1 text-base font-bold text-white">{reel.title}</h4>
                    <p className="mt-1.5 line-clamp-4 whitespace-pre-wrap text-xs text-slate-400">{reel.caption}</p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {reel.platforms.map((p) => (
                        <span
                          key={p}
                          className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-300"
                        >
                          {p}
                        </span>
                      ))}
                      <span className="rounded-md bg-[#C8FF00]/15 px-2 py-0.5 text-[10px] font-bold text-[#C8FF00]">
                        ⏰ {reel.scheduled_time}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      disabled={busyId === reel.id}
                      onClick={() => handleAction(reel, 'approve')}
                      className="glow-lime flex-1 rounded-xl bg-[#C8FF00] px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                    >
                      ✓ Tap Yes · Publish
                    </button>
                    <button
                      disabled={busyId === reel.id}
                      onClick={() => handleResendTelegram(reel.id)}
                      className="rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-2.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                      title="Send to Telegram"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                    <button
                      disabled={busyId === reel.id}
                      onClick={() => handleAction(reel, 'reject')}
                      className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                      title="Reject"
                    >
                      <ThumbsDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Published History */}
      {publishedReels.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5">
          <h3 className="mb-3 text-sm font-bold text-white">Published & Scheduled History</h3>
          <div className="space-y-2">
            {publishedReels.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0A0D14] px-4 py-3 text-xs">
                <div>
                  <span className="font-semibold text-white">#{r.id} · {r.title}</span>
                  <span className="ml-2 text-slate-400">({r.platforms.join(', ')})</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-slate-400">{r.scheduled_time}</span>
                  <StatusPill status={r.status} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

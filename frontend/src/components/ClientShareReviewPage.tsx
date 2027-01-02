import React, { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Clock, Film, Image as ImageIcon, Loader2, MessageSquare, ShieldCheck, XCircle } from 'lucide-react';
import { api } from '../api';
import { SocialBadgeIcon } from './ui/SocialIcons';

interface Props {
  token: string;
}

export const ClientShareReviewPage: React.FC<Props> = ({ token }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getPublicSharePreview>> | null>(null);
  const [viewMode, setViewMode] = useState<'video' | 'cover'>('video');
  const [reviewerName, setReviewerName] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState<'approved' | 'changes_requested' | null>(null);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.getPublicSharePreview(token);
        setData(res);
        setReviewerName(res.client_name || '');
        setComment(res.client_comment || '');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Review link not found or expired.');
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  const handleDecision = async (decision: 'approved' | 'changes_requested') => {
    if (decision === 'changes_requested' && !comment.trim()) {
      setSubmittedNotice('Please write a short note explaining what changes you would like.');
      return;
    }
    setSubmitting(decision);
    setSubmittedNotice(null);
    try {
      const res = await api.submitPublicShareResponse(token, {
        decision,
        comment: comment.trim(),
        reviewer_name: reviewerName.trim(),
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              status: res.status,
              client_name: res.client_name,
              client_comment: res.client_comment,
              responded_at: res.responded_at,
            }
          : prev
      );
      setSubmittedNotice(
        decision === 'approved'
          ? 'Thank you! Video approved for scheduled publishing. The studio team has been notified.'
          : 'Your change request has been sent directly to the studio team.'
      );
    } catch (err) {
      setSubmittedNotice(err instanceof Error ? err.message : 'Could not submit response.');
    } finally {
      setSubmitting(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#080A0F] text-slate-300">
        <Loader2 className="h-7 w-7 animate-spin text-[#C8FF00]" />
        <p className="text-sm font-semibold">Loading Client Video Preview...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080A0F] p-6">
        <div className="max-w-md rounded-2xl border border-slate-800 bg-[#10141F] p-8 text-center space-y-3">
          <XCircle className="mx-auto h-10 w-10 text-rose-400" />
          <h1 className="text-lg font-extrabold text-white">Review Link Unavailable</h1>
          <p className="text-xs text-slate-400">{error || 'This share link is invalid or has been removed.'}</p>
        </div>
      </div>
    );
  }

  const { brand, reel } = data;
  const isApproved = data.status === 'approved';
  const isChanges = data.status === 'changes_requested';

  return (
    <div className="min-h-screen bg-[#080A0F] text-slate-100">
      {/* Clean Branded Agency Header */}
      <header className="border-b border-slate-800/80 bg-[#0B0E16]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="flex items-center gap-3">
            {brand.logo_url ? (
              <img src={brand.logo_url} alt={brand.name} className="h-9 w-9 rounded-xl object-cover border border-slate-700" />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#C8FF00] text-sm font-black text-slate-950">
                {(brand.name || 'S').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div>
              <div className="text-sm font-extrabold text-white">{brand.name}</div>
              <div className="text-[11px] text-slate-400">
                Client Content Review · {brand.handle || 'Read-Only Preview'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              No Login Required
            </span>
            {isApproved && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#C8FF00] px-3 py-1 text-[11px] font-extrabold text-slate-950">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approved
              </span>
            )}
            {isChanges && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-3 py-1 text-[11px] font-extrabold text-amber-300">
                <MessageSquare className="h-3.5 w-3.5" />
                Changes Requested
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto grid max-w-5xl grid-cols-1 gap-6 px-5 py-7 lg:grid-cols-12">
        {/* Left: 9:16 Video & Cover Preview */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-bold text-[#C8FF00]">
              REEL #{reel.id} {reel.duration_sec > 0 ? `· ${reel.duration_sec}s` : ''}
            </span>
            {reel.cover_url && (
              <div className="flex rounded-lg border border-slate-800 bg-[#10141F] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setViewMode('video')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-bold cursor-pointer ${
                    viewMode === 'video' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400'
                  }`}
                >
                  <Film className="h-3 w-3" /> Video
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('cover')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-bold cursor-pointer ${
                    viewMode === 'cover' ? 'bg-[#C8FF00] text-slate-950' : 'text-slate-400'
                  }`}
                >
                  <ImageIcon className="h-3 w-3" /> Cover
                </button>
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-black shadow-2xl aspect-[9/16] max-h-[620px] mx-auto">
            {viewMode === 'cover' && reel.cover_url ? (
              <img src={reel.cover_url} alt={reel.title} className="h-full w-full object-contain" />
            ) : reel.video_url ? (
              <video
                src={reel.video_url}
                poster={reel.cover_url || undefined}
                controls
                playsInline
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">Video preview unavailable</div>
            )}
          </div>
        </div>

        {/* Right: Metadata + 1-Click Client Approval Card */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <div>
              <h1 className="text-lg font-extrabold text-white">{reel.title}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {reel.platforms.map((p) => (
                  <span
                    key={p}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0A0D14] px-2.5 py-1 text-[11px] font-bold text-slate-300"
                  >
                    <SocialBadgeIcon platform={p} size="sm" />
                    <span>{p.replace('_shorts', '').replace('_reels', '')}</span>
                  </span>
                ))}
                {(reel.scheduled_date || reel.scheduled_time) && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#C8FF00]/15 px-2.5 py-1 font-mono text-[11px] font-bold text-[#C8FF00]">
                    <CalendarClock className="h-3.5 w-3.5" />
                    {reel.scheduled_date} {reel.scheduled_time}
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0A0D14] p-4 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Caption & Hashtags</div>
              <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-200">{reel.caption || '—'}</p>
            </div>
          </div>

          {/* Client Decision Panel */}
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-white">Your Review Decision</h2>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <Clock className="h-3 w-3" />
                Expires: {data.expires_at ? data.expires_at.slice(0, 10) : '—'}
              </span>
            </div>

            {data.expired ? (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs font-semibold text-rose-300">
                This review link has expired. Please ask your studio contact for a fresh link.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-300">Your Name (Optional)</label>
                    <input
                      type="text"
                      value={reviewerName}
                      onChange={(e) => setReviewerName(e.target.value)}
                      placeholder="e.g. Brand Manager"
                      className="w-full rounded-xl border border-slate-700 bg-[#0A0D14] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-300">
                      Feedback / Revision Note (Required only if requesting changes)
                    </label>
                    <textarea
                      rows={3}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Looks great! Or write any caption/edit note here..."
                      className="w-full rounded-xl border border-slate-700 bg-[#0A0D14] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                    />
                  </div>
                </div>

                {submittedNotice && (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-300">
                    {submittedNotice}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={submitting !== null}
                    onClick={() => handleDecision('approved')}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#C8FF00] px-4 py-3 text-xs font-extrabold text-slate-950 hover:brightness-95 disabled:opacity-60 cursor-pointer"
                  >
                    {submitting === 'approved' ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                    <span>{isApproved ? 'Approved for Publishing ✓' : 'Approve for Publishing'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={submitting !== null}
                    onClick={() => handleDecision('changes_requested')}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-xs font-extrabold text-amber-300 hover:bg-amber-500/20 disabled:opacity-60 cursor-pointer"
                  >
                    {submitting === 'changes_requested' ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquare className="h-4 w-4" />}
                    <span>Request Changes</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

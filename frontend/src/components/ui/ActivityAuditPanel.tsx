import React, { useEffect, useState } from 'react';
import { Activity, ExternalLink, Globe, Loader2, RefreshCw, Send, ShieldCheck, UserCheck } from 'lucide-react';
import { api } from '../../api';

interface Props {
  langUI: 'en' | 'bn';
  onOpenReel?: (reelId: number) => void;
}

const SOURCE_META: Record<string, { labelEn: string; labelBn: string; cls: string }> = {
  web: { labelEn: 'Web Studio', labelBn: 'ওয়েব স্টুডিও', cls: 'border-sky-500/40 bg-sky-500/10 text-sky-400' },
  telegram: { labelEn: 'Telegram', labelBn: 'টেলিগ্রাম', cls: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-400' },
  client_link: { labelEn: 'Client Link', labelBn: 'ক্লায়েন্ট লিংক', cls: 'border-[#C8FF00]/40 bg-[#C8FF00]/10 text-[#C8FF00]' },
  system: { labelEn: 'System', labelBn: 'সিস্টেম', cls: 'border-amber-500/40 bg-amber-500/10 text-amber-400' },
};

export const ActivityAuditPanel: React.FC<Props> = ({ langUI, onOpenReel }) => {
  const [scope, setScope] = useState<'workspace' | 'all'>('workspace');
  const [source, setSource] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getAuditLogs>> | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getAuditLogs({ scope, source, limit: 80 });
      setData(res);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [scope, source]);

  const counts = data?.by_source || { web: 0, telegram: 0, client_link: 0, system: 0 };

  return (
    <div className="space-y-4">
      {/* Top Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#10141F] p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', en: `All (${data?.total || 0})`, bn: `সব (${data?.total || 0})` },
            { id: 'web', en: `Web (${counts.web || 0})`, bn: `ওয়েব (${counts.web || 0})` },
            { id: 'telegram', en: `Telegram (${counts.telegram || 0})`, bn: `টেলিগ্রাম (${counts.telegram || 0})` },
            { id: 'client_link', en: `Client Link (${counts.client_link || 0})`, bn: `ক্লায়েন্ট (${counts.client_link || 0})` },
            { id: 'system', en: `System (${counts.system || 0})`, bn: `সিস্টেম (${counts.system || 0})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSource(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                source === tab.id
                  ? 'bg-[#C8FF00] text-slate-950'
                  : 'border border-slate-800 bg-[#0A0D14] text-slate-300 hover:text-white'
              }`}
            >
              {langUI === 'bn' ? tab.bn : tab.en}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-slate-800 bg-[#0A0D14] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setScope('workspace')}
              className={`rounded-md px-2.5 py-1 font-bold cursor-pointer ${
                scope === 'workspace' ? 'bg-slate-800 text-white' : 'text-slate-400'
              }`}
            >
              {langUI === 'bn' ? 'এই ব্র্যান্ড' : 'This Brand'}
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`rounded-md px-2.5 py-1 font-bold cursor-pointer ${
                scope === 'all' ? 'bg-slate-800 text-white' : 'text-slate-400'
              }`}
            >
              {langUI === 'bn' ? 'সব ব্র্যান্ড' : 'All Brands'}
            </button>
          </div>
          <button
            type="button"
            onClick={load}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-[#0A0D14] text-slate-300 hover:text-[#C8FF00] cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Timeline List */}
      <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden">
        {loading && !data ? (
          <div className="flex items-center justify-center gap-2 p-10 text-xs text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-[#C8FF00]" />
            <span>{langUI === 'bn' ? 'অডিট লগ লোড হচ্ছে...' : 'Loading Activity & Audit Trail...'}</span>
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 p-10 text-center">
            <ShieldCheck className="h-8 w-8 text-slate-600" />
            <div className="text-sm font-bold text-slate-300">
              {langUI === 'bn' ? 'এখনো কোনো অ্যাক্টিভিটি রেকর্ড হয়নি' : 'No Audit Events Recorded Yet'}
            </div>
            <p className="max-w-md text-xs text-slate-400">
              {langUI === 'bn'
                ? 'ওয়েব স্টুডিও, টেলিগ্রাম 2-Way বট বা ক্লায়েন্ট শেয়ার লিংক থেকে কোনো ভিডিও অ্যাপ্রুভ, এডিট বা পাবলিশ করলে এখানে সাথে সাথে রেকর্ড হবে।'
                : 'Approvals, edits, Telegram 2-Way actions, client link reviews & budget alerts appear here automatically.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {data.items.map((ev) => {
              const sm = SOURCE_META[ev.source] || SOURCE_META.web;
              const isReel = ev.entity_type === 'reel' && /^\d+$/.test(ev.entity_id);
              return (
                <div key={ev.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5 hover:bg-[#0A0D14]/40">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-[#0A0D14] text-slate-300">
                      {ev.source === 'telegram' ? (
                        <Send className="h-3.5 w-3.5 text-cyan-400" />
                      ) : ev.source === 'client_link' ? (
                        <UserCheck className="h-3.5 w-3.5 text-[#C8FF00]" />
                      ) : ev.source === 'system' ? (
                        <Activity className="h-3.5 w-3.5 text-amber-400" />
                      ) : (
                        <Globe className="h-3.5 w-3.5 text-sky-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-extrabold text-white">{ev.actor_name}</span>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${sm.cls}`}>
                          {langUI === 'bn' ? sm.labelBn : sm.labelEn}
                        </span>
                        <span className="rounded bg-slate-800/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                          {ev.action}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-300">{ev.summary}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {isReel && onOpenReel && (
                      <button
                        type="button"
                        onClick={() => onOpenReel(Number(ev.entity_id))}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0A0D14] px-2 py-1 text-[10px] font-bold text-slate-300 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
                      >
                        <span>Reel #{ev.entity_id}</span>
                        <ExternalLink className="h-2.5 w-2.5" />
                      </button>
                    )}
                    <span className="font-mono text-[10px] text-slate-500">
                      {ev.created_at ? ev.created_at.replace('T', ' ').slice(0, 16) : ''}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Coins, Loader2, ShieldCheck, Sliders } from 'lucide-react';
import { api } from '../../api';
import { DetailModal } from './DetailModal';
import { useSwal } from './SweetAlert';

interface Props {
  langUI: 'en' | 'bn';
}

export const CostGuardCard: React.FC<Props> = ({ langUI }) => {
  const swal = useSwal();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getCostGuardSummary>> | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [capInput, setCapInput] = useState('15');
  const [alertPctInput, setAlertPctInput] = useState('80');
  const [hardStopInput, setHardStopInput] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const res = await api.getCostGuardSummary();
      setData(res);
      setCapInput(String(res.budget_cap_usd));
      setAlertPctInput(String(res.alert_pct));
      setHardStopInput(!!res.hard_stop);
    } catch {
      // ignore initial error
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.updateCostGuardConfig({
        budget_cap_usd: Math.max(0, Number(capInput) || 0),
        alert_pct: Math.max(10, Math.min(100, Number(alertPctInput) || 80)),
        hard_stop: hardStopInput,
      });
      await load();
      setModalOpen(false);
      swal.toast(
        langUI === 'bn' ? 'মাসিক AI বাজেট লিমিট সেভ হয়েছে ✓' : 'Monthly AI Cost Guard updated ✓',
        'success'
      );
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Failed to save budget settings', 'danger');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-slate-800 bg-[#10141F] px-5 py-4 text-xs text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin text-[#C8FF00]" />
        <span>{langUI === 'bn' ? 'AI বাজেট মিটার লোড হচ্ছে...' : 'Loading AI Cost Guard...'}</span>
      </div>
    );
  }

  if (!data) return null;

  const pctBar = Math.min(100, Math.max(0, data.used_pct));
  const barColor =
    data.status === 'exceeded'
      ? 'bg-rose-500'
      : data.status === 'warning'
      ? 'bg-amber-400'
      : 'bg-[#C8FF00]';

  return (
    <>
      <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C8FF00]/15 text-[#C8FF00]">
              <Coins className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-extrabold text-white">
                  {langUI === 'bn' ? `মাসিক AI খরচ ও বাজেট গার্ড (${data.month})` : `Monthly AI Cost Guard (${data.month})`}
                </h3>
                {data.status === 'exceeded' ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-extrabold text-rose-400">
                    <AlertTriangle className="h-3 w-3" />
                    {langUI === 'bn' ? 'বাজেট পূর্ণ' : 'CAP REACHED'}
                  </span>
                ) : data.status === 'warning' ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-400">
                    <AlertTriangle className="h-3 w-3" />
                    {data.used_pct}% {langUI === 'bn' ? 'ব্যবহৃত' : 'USED'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-400">
                    <ShieldCheck className="h-3 w-3" />
                    {langUI === 'bn' ? 'নিরাপদ সীমায়' : 'WITHIN BUDGET'}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                {langUI === 'bn'
                  ? `লিমিটের ${data.alert_pct}% পৌঁছালেই টেলিগ্রামে অটো এলার্ট যাবে${data.hard_stop ? ' · ১০০% হলে ফ্রি লোকাল ইঞ্জিনে সুইচ হবে' : ''}।`
                  : `Auto Telegram alert at ${data.alert_pct}% of monthly cap${data.hard_stop ? ' · Hard-Stop enabled at 100%' : ''}.`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0A0D14] px-3 py-2 text-xs font-bold text-slate-200 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
          >
            <Sliders className="h-3.5 w-3.5 text-[#C8FF00]" />
            <span>{langUI === 'bn' ? 'বাজেট সেট করুন' : 'Configure Budget'}</span>
          </button>
        </div>

        {/* Visual Spend Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="font-mono text-white">
              ${data.spent_usd.toFixed(4)}
              <span className="ml-1.5 text-[11px] font-normal text-slate-400">
                / {data.budget_cap_usd > 0 ? `$${data.budget_cap_usd.toFixed(2)}` : langUI === 'bn' ? 'আনলিমিটেড' : 'Unlimited'}
              </span>
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              {data.total_calls} {langUI === 'bn' ? 'কল' : 'calls'} · {(data.total_tokens / 1000).toFixed(1)}k tokens
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800/80">
            <div className={`h-full rounded-full transition-all duration-500 ${barColor}`} style={{ width: `${pctBar}%` }} />
          </div>
        </div>

        {/* Compact Provider Breakdown Chips */}
        {data.by_provider.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {data.by_provider.slice(0, 6).map((p) => (
              <span
                key={p.provider}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0A0D14] px-2.5 py-1 text-[11px]"
              >
                <span className="font-bold uppercase text-slate-200">{p.provider}</span>
                <span className="font-mono text-[#C8FF00]">${p.cost_usd.toFixed(4)}</span>
                <span className="text-[10px] text-slate-500">({p.calls})</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Budget Cap Modal */}
      <DetailModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={langUI === 'bn' ? 'মাসিক AI বাজেট ও কস্ট গার্ড সেটিংস' : 'Monthly AI Cost Guard Settings'}
        subtitle={
          langUI === 'bn'
            ? 'অপ্রত্যাশিত API বিল ঠেকাতে মাসিক সীমা, টেলিগ্রাম এলার্ট এবং অটো-ফলব্যাক কনফিগার করুন।'
            : 'Prevent unexpected API bills with a monthly spend cap, Telegram warning alert, and optional local fallback.'
        }
        maxWidthClass="max-w-lg"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-700 bg-[#0A0D14] px-4 py-2 text-xs font-bold text-slate-300 cursor-pointer"
            >
              {langUI === 'bn' ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-extrabold text-slate-950 hover:brightness-95 disabled:opacity-60 cursor-pointer"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              <span>{langUI === 'bn' ? 'বাজেট সেভ করুন' : 'Save Budget Cap'}</span>
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-300">
                {langUI === 'bn' ? 'মাসিক বাজেট লিমিট (USD · 0 = আনলিমিটেড)' : 'Monthly Cap (USD · 0 = Unlimited)'}
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={capInput}
                onChange={(e) => setCapInput(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#0A0D14] px-3 py-2 font-mono text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-300">
                {langUI === 'bn' ? 'টেলিগ্রাম সতর্কতা (%)' : 'Telegram Warning At (%)'}
              </label>
              <select
                value={alertPctInput}
                onChange={(e) => setAlertPctInput(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#0A0D14] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
              >
                <option value="50">50%</option>
                <option value="75">75%</option>
                <option value="80">80% (Recommended)</option>
                <option value="90">90%</option>
                <option value="100">100%</option>
              </select>
            </div>
          </div>

          <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-[#0A0D14] p-3.5 cursor-pointer">
            <div>
              <div className="text-xs font-extrabold text-white">
                {langUI === 'bn' ? '১০০% পূর্ণ হলে ফ্রি লোকাল ইঞ্জিনে অটো সুইচ (Hard-Stop)' : 'Hard-Stop: Auto-Fallback to Free Local Engine at 100%'}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {langUI === 'bn'
                  ? 'চালু থাকলে মাসিক বাজেট ১০০% ছাড়ালে আর পেইড AI কল হবে না — লোকাল ফ্রি ইঞ্জিনে কাজ চলবে।'
                  : 'Stops paid cloud AI calls once monthly cap hits 100% and uses built-in local fallback instead.'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={hardStopInput}
              onChange={(e) => setHardStopInput(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#C8FF00]"
            />
          </label>
        </div>
      </DetailModal>
    </>
  );
};

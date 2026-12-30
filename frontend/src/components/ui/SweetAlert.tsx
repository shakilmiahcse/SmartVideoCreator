import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, HelpCircle, Info, Trash2, Volume2, VolumeX, X } from 'lucide-react';

export type SwalVariant = 'warning' | 'danger' | 'success' | 'info' | 'question';

// Clean, subtle MacBook-style Web Audio notification chime (zero external audio file needed!)
let _sharedAudioCtx: AudioContext | null = null;
function playAlertChime(variant: SwalVariant) {
  try {
    if (typeof window === 'undefined') return;
    if (localStorage.getItem('reelforge_sound_muted') === '1') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!_sharedAudioCtx) _sharedAudioCtx = new AudioCtx();
    const ctx = _sharedAudioCtx;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const playTone = (freq: number, startOffset: number, duration: number, peakGain: number, type: OscillatorType = 'sine') => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (variant === 'success') {
      // Pleasant ascending crystal chime (C6 -> E6 -> G6)
      playTone(1046.5, 0.0, 0.16, 0.065, 'sine');
      playTone(1318.5, 0.075, 0.22, 0.07, 'sine');
    } else if (variant === 'danger') {
      // Soft low double alert (D4 -> B3)
      playTone(293.66, 0.0, 0.14, 0.06, 'triangle');
      playTone(246.94, 0.11, 0.18, 0.055, 'triangle');
    } else if (variant === 'warning') {
      // Gentle two-note attention chime (E5 -> D5)
      playTone(659.25, 0.0, 0.12, 0.055, 'sine');
      playTone(587.33, 0.095, 0.16, 0.05, 'sine');
    } else {
      // Soft single warm pop (A5)
      playTone(880.0, 0.0, 0.16, 0.055, 'sine');
    }
  } catch {
    // Browser autoplay policies may block sound before user gesture — fail silently
  }
}

export interface SwalConfirmOptions {
  title: string;
  text?: string;
  variant?: SwalVariant;
  confirmText?: string;
  cancelText?: string;
}

interface ToastItem {
  id: number;
  title: string;
  variant: SwalVariant;
}

interface SwalContextValue {
  confirm: (opts: SwalConfirmOptions) => Promise<boolean>;
  toast: (title: string, variant?: SwalVariant) => void;
}

const SwalContext = createContext<SwalContextValue | null>(null);

export const useSwal = () => {
  const ctx = useContext(SwalContext);
  if (!ctx) {
    throw new Error('useSwal must be used within SweetAlertProvider');
  }
  return ctx;
};

export const SweetAlertProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dialog, setDialog] = useState<(SwalConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [muted, setMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem('reelforge_sound_muted') === '1';
    } catch {
      return false;
    }
  });
  const recentToastMapRef = useRef<Map<string, number>>(new Map());

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('reelforge_sound_muted', next ? '1' : '0');
      } catch {
        // ignore
      }
      if (!next) playAlertChime('info');
      return next;
    });
  };

  const confirm = useCallback((opts: SwalConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setDialog({ ...opts, resolve });
    });
  }, []);

  const toast = useCallback((title: string, variant: SwalVariant = 'success') => {
    const cleanTitle = (title || '').trim();
    if (!cleanTitle) return;
    const dedupKey = `${variant}::${cleanTitle}`;
    const now = Date.now();
    const lastTs = recentToastMapRef.current.get(dedupKey) || 0;
    // Strict deduplication: ignore identical toast fired repeatedly within 4 seconds!
    if (now - lastTs < 4000) return;
    recentToastMapRef.current.set(dedupKey, now);
    // Clean stale entries occasionally
    if (recentToastMapRef.current.size > 40) {
      for (const [k, ts] of recentToastMapRef.current.entries()) {
        if (now - ts > 10000) recentToastMapRef.current.delete(k);
      }
    }

    playAlertChime(variant);

    const id = now + Math.random();
    setToasts((prev) => {
      // Never stack identical messages visibly & cap max 3 toasts on screen
      const withoutDup = prev.filter((t) => !(t.title === cleanTitle && t.variant === variant));
      return [...withoutDup.slice(-2), { id, title: cleanTitle, variant }];
    });
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const closeDialog = (result: boolean) => {
    if (!dialog) return;
    dialog.resolve(result);
    setDialog(null);
  };

  useEffect(() => {
    if (!dialog) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDialog(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [dialog]);

  const renderIcon = (variant: SwalVariant = 'question', size = 'lg') => {
    const dim = size === 'lg' ? 'h-16 w-16' : 'h-5 w-5';
    const ico = size === 'lg' ? 'h-8 w-8' : 'h-3.5 w-3.5';
    const styles: Record<SwalVariant, string> = {
      danger: 'border-rose-500/40 bg-rose-500/15 text-rose-400',
      warning: 'border-amber-500/40 bg-amber-500/15 text-amber-400',
      success: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400',
      info: 'border-sky-500/40 bg-sky-500/15 text-sky-400',
      question: 'border-[#C8FF00]/40 bg-[#C8FF00]/15 text-[#C8FF00]',
    };
    const IconComp =
      variant === 'danger'
        ? Trash2
        : variant === 'warning'
        ? AlertTriangle
        : variant === 'success'
        ? CheckCircle2
        : variant === 'info'
        ? Info
        : HelpCircle;
    return (
      <div className={`flex ${dim} items-center justify-center rounded-full border-2 ${styles[variant]}`}>
        <IconComp className={ico} />
      </div>
    );
  };

  return (
    <SwalContext.Provider value={{ confirm, toast }}>
      {children}

      {/* SweetAlert-Style Animated Modal rendered via Portal directly in document.body */}
      {dialog &&
        createPortal(
          <div
            className="macos-glass-backdrop fixed inset-0 z-[120] flex items-center justify-center overflow-hidden p-4"
            onClick={() => closeDialog(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="macos-glass-sheet animate-pop-in max-h-[88vh] w-full max-w-sm overflow-y-auto overscroll-contain rounded-3xl border border-white/60 dark:border-slate-700/80 bg-[#10141F] p-6 text-center"
            >
              <div className="flex justify-center">{renderIcon(dialog.variant || 'question', 'lg')}</div>
              <h3 className="mt-4 text-lg font-extrabold text-white">{dialog.title}</h3>
              {dialog.text && <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{dialog.text}</p>}

              <div className="mt-6 flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => closeDialog(false)}
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-900 py-2.5 text-xs font-bold text-slate-300 transition hover:text-white cursor-pointer"
                >
                  {dialog.cancelText || 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => closeDialog(true)}
                  className={`flex-1 rounded-xl py-2.5 text-xs font-bold transition cursor-pointer ${
                    dialog.variant === 'danger'
                      ? 'bg-rose-500 text-white hover:bg-rose-600'
                      : 'glow-lime bg-[#C8FF00] text-slate-950 hover:bg-[#d8ff40]'
                  }`}
                >
                  {dialog.confirmText || 'Yes, Continue'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Floating SweetAlert Toasts */}
      <div className="fixed bottom-5 right-5 z-[130] flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="animate-fade-up flex items-center gap-2.5 rounded-2xl border border-slate-800 bg-[#10141F] px-4 py-3 text-xs font-bold text-white shadow-2xl"
          >
            {renderIcon(t.variant, 'sm')}
            <span>{t.title}</span>
            <button
              type="button"
              onClick={toggleMute}
              title={muted ? 'Unmute alert chime' : 'Mute alert chime'}
              className="ml-1 text-slate-500 hover:text-[#C8FF00] cursor-pointer"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="text-slate-500 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </SwalContext.Provider>
  );
};

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, HelpCircle, Info, Trash2, X } from 'lucide-react';

export type SwalVariant = 'warning' | 'danger' | 'success' | 'info' | 'question';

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

  const confirm = useCallback((opts: SwalConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setDialog({ ...opts, resolve });
    });
  }, []);

  const toast = useCallback((title: string, variant: SwalVariant = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, title, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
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
            className="fixed inset-0 z-[120] flex items-center justify-center overflow-hidden bg-slate-900/25 dark:bg-black/45 p-4 backdrop-blur-[1.5px]"
            onClick={() => closeDialog(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="animate-pop-in max-h-[88vh] w-full max-w-sm overflow-y-auto overscroll-contain rounded-3xl border border-slate-300 dark:border-slate-700 bg-[#10141F] p-6 text-center shadow-[0_24px_60px_-12px_rgba(15,23,42,0.32)]"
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
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="ml-1 text-slate-500 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </SwalContext.Provider>
  );
};

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface Props {
  open: boolean;
  title: string;
  subtitle?: string;
  badge?: string;
  maxWidthClass?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const DetailModal: React.FC<Props> = ({
  open,
  title,
  subtitle,
  badge,
  maxWidthClass = 'max-w-3xl',
  onClose,
  children,
  footer,
}) => {
  // Lock background page scroll & handle Escape key cleanly while modal is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center overflow-hidden bg-slate-900/25 dark:bg-black/45 p-4 backdrop-blur-[1.5px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-pop-in flex max-h-[88vh] w-full ${maxWidthClass} flex-col overflow-hidden rounded-3xl border border-slate-300 dark:border-slate-700 bg-[#10141F] shadow-[0_24px_60px_-12px_rgba(15,23,42,0.32)]`}
      >
        {/* Fixed Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-800 px-6 py-4">
          <div className="min-w-0">
            {badge && (
              <span className="mb-1 inline-block rounded-full bg-[#C8FF00]/15 px-2.5 py-0.5 font-mono text-[10px] font-extrabold uppercase text-[#C8FF00]">
                {badge}
              </span>
            )}
            <h3 className="truncate text-lg font-extrabold text-white">{title}</h3>
            {subtitle && <p className="mt-0.5 truncate text-xs text-slate-400">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="rounded-xl border border-slate-800 bg-[#0A0D14] p-2 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Independent Scrollable Modal Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-6">{children}</div>

        {/* Fixed Footer */}
        {footer && (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-slate-800 bg-[#0B0E16] px-6 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

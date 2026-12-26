import React, { useEffect } from 'react';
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
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-fade-up flex max-h-[90vh] w-full ${maxWidthClass} flex-col overflow-hidden rounded-3xl border border-slate-800 bg-[#10141F] shadow-2xl`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 px-6 py-4">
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

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6">{children}</div>

        {/* Optional Footer */}
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-800 bg-[#0B0E16] px-6 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

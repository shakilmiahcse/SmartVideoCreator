import React from 'react';
import { SlidersHorizontal, X } from 'lucide-react';

interface Props {
  title: string;
  count?: number;
  icon?: React.ReactNode;
  headerRight?: React.ReactNode;
  filterOpen?: boolean;
  onToggleFilter?: () => void;
  activeFilterCount?: number;
  onResetFilters?: () => void;
  filterContent?: React.ReactNode;
  filterLabel?: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Self-contained visual card block.
 * Keeps the section header, its inline Filter toggle, its collapsible filter drawer,
 * and its content strictly grouped inside one cohesive visual container.
 */
export const SectionBlock: React.FC<Props> = ({
  title,
  count,
  icon,
  headerRight,
  filterOpen,
  onToggleFilter,
  activeFilterCount = 0,
  onResetFilters,
  filterContent,
  filterLabel = 'Filter',
  children,
  className = '',
}) => {
  return (
    <section
      className={`rounded-2xl border border-slate-800/80 bg-[#10141F] shadow-sm transition-all ${className}`}
    >
      {/* Unified Block Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/70 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          {icon && (
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#C8FF00]/15 text-[#C8FF00]">
              {icon}
            </div>
          )}
          <h2 className="text-sm font-extrabold tracking-tight text-white">
            {title}
            {count !== undefined && (
              <span className="ml-2 rounded-full bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-300">
                {count}
              </span>
            )}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeFilterCount > 0 && onResetFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-[#0A0D14] px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-3 w-3" /> Clear
            </button>
          )}

          {onToggleFilter && (
            <button
              type="button"
              onClick={onToggleFilter}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                filterOpen || activeFilterCount > 0
                  ? 'border-[#C8FF00] bg-[#C8FF00]/15 text-[#C8FF00]'
                  : 'border-slate-800 bg-[#0A0D14] text-slate-300 hover:border-slate-700'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{filterLabel}</span>
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-[#C8FF00] px-1.5 py-0.5 font-mono text-[10px] font-black text-slate-950">
                  {activeFilterCount}
                </span>
              )}
            </button>
          )}

          {headerRight}
        </div>
      </div>

      {/* Inline Collapsible Filter Drawer — Directly attached below this block's header */}
      {filterOpen && filterContent && (
        <div className="animate-fade-up border-b border-slate-800/70 bg-[#0B0E17] px-5 py-3">
          {filterContent}
        </div>
      )}

      {/* Block Body */}
      <div className="p-5">{children}</div>
    </section>
  );
};

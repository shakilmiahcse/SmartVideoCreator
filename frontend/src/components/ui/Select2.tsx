import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface Select2Option {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
}

interface Props {
  options: Select2Option[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  allowClear?: boolean;
  className?: string;
}

export const Select2: React.FC<Props> = ({
  options,
  value,
  onChange,
  placeholder = 'Select...',
  searchPlaceholder = 'Search...',
  allowClear = true,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; flipUp: boolean }>({
    top: 0,
    left: 0,
    width: 220,
    flipUp: false,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(() => options.find((o) => o.value === value), [options, value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sublabel && o.sublabel.toLowerCase().includes(q)) ||
        (o.badge && o.badge.toLowerCase().includes(q))
    );
  }, [options, query]);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const menuWidth = Math.max(r.width, 220);
    const spaceBelow = window.innerHeight - r.bottom;
    const flipUp = spaceBelow < 240 && r.top > 240;
    const left = Math.min(r.left, Math.max(8, window.innerWidth - menuWidth - 8));
    setPos({
      top: flipUp ? r.top - 6 : r.bottom + 6,
      left,
      width: menuWidth,
      flipUp,
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  useEffect(() => {
    if (open) {
      setHighlight(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
  }, [open]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlight((h) => Math.min(filtered.length - 1, h + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight((h) => Math.max(0, h - 1));
    } else if (e.key === 'Enter' && filtered[highlight]) {
      e.preventDefault();
      onChange(filtered[highlight].value);
      setOpen(false);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`select2-trigger flex w-full items-center justify-between gap-2 rounded-xl border bg-white dark:bg-[#121827] px-3 py-2 text-left text-xs shadow-xs transition cursor-pointer ${
          open
            ? 'border-[#84CC16] dark:border-[#C8FF00] ring-2 ring-[#C8FF00]/25'
            : 'border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500'
        }`}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          {selected ? (
            <>
              {selected.badge && (
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9.5px] font-extrabold ${
                    selected.badge.toUpperCase() === 'FREE'
                      ? 'border border-emerald-500/35 bg-emerald-500/15 text-emerald-500 dark:text-emerald-400'
                      : 'bg-[#C8FF00]/15 text-[#C8FF00]'
                  }`}
                >
                  {selected.badge}
                </span>
              )}
              <span className="line-clamp-2 text-[11.5px] font-semibold leading-snug text-white">
                {selected.label}
              </span>
            </>
          ) : (
            <span className="truncate text-slate-400">{placeholder}</span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {allowClear && value && (
            <span
              role="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-3 w-3" />
            </span>
          )}
          <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              width: pos.width,
              transform: pos.flipUp ? 'translateY(-100%)' : undefined,
            }}
            className="select2-solid-menu z-[9999] overflow-hidden rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#121827] shadow-[0_22px_55px_-12px_rgba(15,23,42,0.42)]"
          >
            <div className="flex items-center gap-2 border-b border-slate-800 px-2.5 py-2">
              <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHighlight(0);
                }}
                onKeyDown={handleKeyDown}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none"
              />
            </div>
            <div className="max-h-56 overflow-y-auto overscroll-contain p-1">
              {filtered.length === 0 ? (
                <div className="py-4 text-center text-[11px] text-slate-500">No matches found</div>
              ) : (
                filtered.map((opt, idx) => {
                  const isSel = opt.value === value;
                  const isHi = idx === highlight;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onMouseEnter={() => setHighlight(idx)}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition cursor-pointer ${
                        isSel
                          ? 'bg-[#C8FF00]/20 text-[#3F6212] dark:bg-[#C8FF00]/15 dark:text-[#C8FF00]'
                          : isHi
                          ? 'bg-slate-100 text-slate-950 dark:bg-slate-800 dark:text-white'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start gap-1.5">
                          {opt.badge && (
                            <span
                              className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-extrabold ${
                                opt.badge.toUpperCase() === 'FREE'
                                  ? 'border border-emerald-500/35 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-slate-900 text-[#C8FF00]'
                              }`}
                            >
                              {opt.badge}
                            </span>
                          )}
                          <span className="min-w-0 flex-1 whitespace-normal break-words text-[11px] font-semibold leading-snug">
                            {opt.label}
                          </span>
                        </div>
                        {opt.sublabel && (
                          <div className="mt-0.5 whitespace-normal break-all text-[9.5px] leading-tight text-slate-400">
                            {opt.sublabel}
                          </div>
                        )}
                      </div>
                      {isSel && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface InfoTipProps {
  title?: string;
  text: string;
  side?: 'top' | 'bottom' | 'right' | 'left';
  children: React.ReactNode;
  className?: string;
  block?: boolean;
}

/**
 * Instant, portal-rendered tooltip that never clips inside sidebars/cards
 * and stays high-contrast in both Light and Dark modes.
 */
export const InfoTip: React.FC<InfoTipProps> = ({
  title,
  text,
  side = 'top',
  children,
  className = '',
  block = false,
}) => {
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; placement: 'top' | 'bottom' | 'right' | 'left' }>({
    top: 0,
    left: 0,
    placement: side,
  });

  const computePos = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const estW = 260;
    const estH = title ? 74 : 54;
    const gap = 8;

    let placement = side;
    if (placement === 'top' && rect.top < estH + 16) placement = 'bottom';
    if (placement === 'bottom' && vh - rect.bottom < estH + 16) placement = 'top';
    if (placement === 'right' && vw - rect.right < estW + 16) placement = 'top';
    if (placement === 'left' && rect.left < estW + 16) placement = 'right';

    let top = 0;
    let left = 0;

    if (placement === 'right') {
      top = Math.min(Math.max(rect.top + rect.height / 2, 24), vh - 24);
      left = rect.right + gap;
    } else if (placement === 'left') {
      top = Math.min(Math.max(rect.top + rect.height / 2, 24), vh - 24);
      left = Math.max(12, rect.left - gap);
    } else if (placement === 'bottom') {
      top = rect.bottom + gap;
      left = Math.min(Math.max(rect.left + rect.width / 2, estW / 2 + 12), vw - estW / 2 - 12);
    } else {
      top = rect.top - gap;
      left = Math.min(Math.max(rect.left + rect.width / 2, estW / 2 + 12), vw - estW / 2 - 12);
    }

    setPos({ top, left, placement });
  };

  const handleOpen = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      computePos();
      setOpen(true);
    }, 90);
  };

  const handleClose = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    setOpen(false);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const transformStyle =
    pos.placement === 'right'
      ? 'translateY(-50%)'
      : pos.placement === 'left'
      ? 'translate(-100%, -50%)'
      : pos.placement === 'bottom'
      ? 'translateX(-50%)'
      : 'translate(-50%, -100%)';

  return (
    <>
      <span
        ref={triggerRef}
        onMouseEnter={handleOpen}
        onMouseLeave={handleClose}
        onFocus={handleOpen}
        onBlur={handleClose}
        className={`${block ? 'block w-full' : 'inline-flex items-center'} ${className}`}
      >
        {children}
      </span>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              transform: transformStyle,
              zIndex: 9999,
            }}
            className="infotip-bubble pointer-events-none max-w-[270px] rounded-xl px-3 py-2 text-left leading-relaxed"
          >
            {title && <div className="infotip-title text-[11px] font-extrabold">{title}</div>}
            <div className="infotip-text text-[11px] font-medium">{text}</div>
          </div>,
          document.body
        )}
    </>
  );
};

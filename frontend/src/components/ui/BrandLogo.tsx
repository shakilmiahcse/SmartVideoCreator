import React from 'react';

interface Props {
  size?: 'sm' | 'md' | 'lg';
  animated?: boolean;
}

export const BrandLogo: React.FC<Props> = ({ size = 'md', animated = false }) => {
  const dim = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  return (
    <div
      className={`glow-lime ${animated ? 'animate-pulse-glow' : ''} flex ${dim} shrink-0 items-center justify-center rounded-xl bg-[#C8FF00] text-slate-950 shadow-sm`}
    >
      <svg viewBox="0 0 28 28" className="h-5 w-5" fill="none">
        <rect x="3" y="4.5" width="22" height="19" rx="5.5" stroke="#0F172A" strokeWidth="2.3" />
        <path d="M12 10.2L18.2 14L12 17.8V10.2Z" fill="#0F172A" />
        <circle cx="7.5" cy="9" r="1.2" fill="#0F172A" />
        <circle cx="7.5" cy="14" r="1.2" fill="#0F172A" />
        <circle cx="7.5" cy="19" r="1.2" fill="#0F172A" />
      </svg>
    </div>
  );
};

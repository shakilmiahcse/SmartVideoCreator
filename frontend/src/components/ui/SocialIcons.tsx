import React from 'react';

export type SocialPlatformId = 'instagram' | 'youtube_shorts' | 'tiktok' | 'facebook_reels' | 'telegram';

export const SocialBadgeIcon: React.FC<{ platform: string; size?: 'sm' | 'md' }> = ({
  platform,
  size = 'md',
}) => {
  const p = platform.toLowerCase();
  const box = size === 'sm' ? 'h-5 w-5 rounded-md' : 'h-9 w-9 rounded-xl';
  const svg = size === 'sm' ? 'h-3 w-3' : 'h-4.5 w-4.5';

  if (p.includes('instagram') || p === 'ig') {
    return (
      <span
        className={`inline-flex ${box} shrink-0 items-center justify-center text-white shadow-sm`}
        style={{ background: 'linear-gradient(135deg, #F58529 0%, #DD2A7B 55%, #8134AF 100%)' }}
      >
        <svg viewBox="0 0 24 24" className={svg} fill="none" stroke="currentColor" strokeWidth="2.2">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      </span>
    );
  }

  if (p.includes('youtube') || p === 'yt') {
    return (
      <span className={`inline-flex ${box} shrink-0 items-center justify-center bg-[#FF0033] text-white shadow-sm`}>
        <svg viewBox="0 0 24 24" className={svg} fill="currentColor">
          <path d="M21.5 7.2a2.8 2.8 0 0 0-2-2C17.8 4.7 12 4.7 12 4.7s-5.8 0-7.5.5a2.8 2.8 0 0 0-2 2C2 9 2 12 2 12s0 3 .5 4.8a2.8 2.8 0 0 0 2 2c1.7.5 7.5.5 7.5.5s5.8 0 7.5-.5a2.8 2.8 0 0 0 2-2C22 15 22 12 22 12s0-3-.5-4.8ZM10 15.2V8.8L15.6 12 10 15.2Z" />
        </svg>
      </span>
    );
  }

  if (p.includes('tiktok') || p === 'tt') {
    return (
      <span className={`inline-flex ${box} shrink-0 items-center justify-center bg-slate-900 text-white border border-slate-700 shadow-sm`}>
        <svg viewBox="0 0 24 24" className={svg} fill="currentColor">
          <path d="M16.6 5.8A4.2 4.2 0 0 1 15 2.5h-2.8v12.2a2.4 2.4 0 1 1-1.7-2.3V9.6a5.2 5.2 0 1 0 4.5 5.1V8.6a6.8 6.8 0 0 0 4 1.3V7.2a4.1 4.1 0 0 1-2.4-1.4Z" />
        </svg>
      </span>
    );
  }

  if (p.includes('facebook') || p === 'fb') {
    return (
      <span className={`inline-flex ${box} shrink-0 items-center justify-center bg-[#1877F2] text-white shadow-sm`}>
        <svg viewBox="0 0 24 24" className={svg} fill="currentColor">
          <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5Z" />
        </svg>
      </span>
    );
  }

  // Telegram
  return (
    <span className={`inline-flex ${box} shrink-0 items-center justify-center bg-[#229ED9] text-white shadow-sm`}>
      <svg viewBox="0 0 24 24" className={svg} fill="currentColor">
        <path d="M20.7 4.4 3.4 11.1c-1.2.5-1.2 1.2-.2 1.5l4.4 1.4 10.2-6.4c.5-.3.9-.1.6.2L10 15.3l-.3 4.5c.5 0 .7-.2.9-.5l2.2-2.1 4.5 3.3c.8.5 1.4.2 1.6-.8l2.9-13.8c.3-1.2-.5-1.8-1.1-1.5Z" />
      </svg>
    </span>
  );
};

export const PLATFORM_META: Array<{
  id: 'instagram' | 'youtube_shorts' | 'tiktok' | 'facebook_reels';
  name: string;
  shortName: string;
  bnName: string;
}> = [
  { id: 'instagram', name: 'Instagram Reels', shortName: 'Instagram', bnName: 'ইনস্টাগ্রাম' },
  { id: 'youtube_shorts', name: 'YouTube Shorts', shortName: 'YouTube', bnName: 'ইউটিউব' },
  { id: 'tiktok', name: 'TikTok', shortName: 'TikTok', bnName: 'টিকটক' },
  { id: 'facebook_reels', name: 'Facebook Reels', shortName: 'Facebook', bnName: 'ফেসবুক' },
];

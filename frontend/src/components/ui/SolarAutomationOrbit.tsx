import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clapperboard,
  FileText,
  Flame,
  Pause,
  Play,
  Send,
  Share2,
  TrendingUp,
  UploadCloud,
} from 'lucide-react';
import type { TabKey } from '../../types';

interface Props {
  theme: 'dark' | 'light';
  langUI: 'en' | 'bn';
  researchTime: string;
  publishTime: string;
  outlierMult: string;
  totalReels: number;
  readyCount: number;
  hitCount: number;
  hooksCount: number;
  onNavigate: (tab: TabKey) => void;
}

interface OrbitPlanet {
  id: string;
  cx: number;
  cy: number;
  r: number;
  hasRing?: boolean;
  ringTilt?: number;
  hasSocialMoons?: boolean;
  labelEn: string;
  labelBn: string;
  chipEn: string;
  chipBn: string;
  descEn: string;
  descBn: string;
  metricLabel: string;
  colorDark: string;
  colorLight: string;
  gradStart: string;
  gradEnd: string;
  tab: TabKey;
  ctaEn: string;
  ctaBn: string;
  icon: React.ComponentType<{ className?: string }>;
}

const COSMIC_STARS = [
  { x: 54, y: 42, r: 1.5, d: '0s' },
  { x: 122, y: 28, r: 1.2, d: '0.8s' },
  { x: 245, y: 26, r: 1.6, d: '1.5s' },
  { x: 448, y: 32, r: 1.3, d: '2.1s' },
  { x: 618, y: 48, r: 1.7, d: '0.5s' },
  { x: 642, y: 170, r: 1.4, d: '1.2s' },
  { x: 612, y: 298, r: 1.5, d: '2.4s' },
  { x: 465, y: 318, r: 1.2, d: '0.9s' },
  { x: 215, y: 316, r: 1.6, d: '1.8s' },
  { x: 66, y: 292, r: 1.3, d: '0.3s' },
  { x: 42, y: 168, r: 1.5, d: '2.0s' },
];

export const SolarAutomationOrbit: React.FC<Props> = ({
  theme,
  langUI,
  researchTime,
  publishTime,
  outlierMult,
  totalReels,
  readyCount,
  hitCount,
  hooksCount,
  onNavigate,
}) => {
  const isLight = theme === 'light';
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isHovered, setIsHovered] = useState(false);

  const planets: OrbitPlanet[] = [
    {
      id: '01',
      cx: 138,
      cy: 110,
      r: 20,
      hasRing: true,
      ringTilt: -18,
      labelEn: 'Trending Ideas',
      labelBn: 'ট্রেন্ডিং আইডিয়া',
      chipEn: `${researchTime} · ${outlierMult}× Viral`,
      chipBn: `${researchTime} · ${outlierMult}× ভাইরাল`,
      descEn: 'Scans breakout videos every morning so you always make proven viral topics.',
      descBn: 'প্রতিদিন সকালে ভাইরাল ট্রেন্ড খুঁজে বের করে যেন আপনার প্রতিটি ভিডিও জনপ্রিয় হয়।',
      metricLabel: `${hooksCount} ${langUI === 'bn' ? 'হুক রেডি' : 'Viral Openers'}`,
      colorDark: '#38BDF8',
      colorLight: '#0284C7',
      gradStart: '#7DD3FC',
      gradEnd: '#0284C7',
      tab: 'strategy',
      ctaEn: 'Explore Ideas',
      ctaBn: 'আইডিয়া দেখুন',
      icon: Flame,
    },
    {
      id: '02',
      cx: 340,
      cy: 54,
      r: 19,
      labelEn: 'Smart Script',
      labelBn: 'স্মার্ট স্ক্রিপ্ট',
      chipEn: 'Hook + Fact Check',
      chipBn: 'হুক + ফ্যাক্ট চেক',
      descEn: 'Writes crisp human hooks in English or বাংলা and verifies every claim automatically.',
      descBn: 'বাংলা বা ইংরেজিতে আকর্ষণীয় স্ক্রিপ্ট লেখে এবং তথ্যগুলো নিজেই যাচাই করে নেয়।',
      metricLabel: langUI === 'bn' ? 'অটো ফ্যাক্ট-চেক চালু' : 'Auto Fact-Check ON',
      colorDark: '#C8FF00',
      colorLight: '#65A30D',
      gradStart: '#D9F99D',
      gradEnd: '#65A30D',
      tab: 'studio',
      ctaEn: 'Open Writer',
      ctaBn: 'স্টুডিও খুলুন',
      icon: FileText,
    },
    {
      id: '03',
      cx: 542,
      cy: 110,
      r: 20,
      hasRing: true,
      ringTilt: 16,
      labelEn: 'Auto Video',
      labelBn: 'অটো ভিডিও',
      chipEn: 'HD 9:16 + Voice',
      chipBn: 'HD 9:16 + ভয়েস',
      descEn: 'Combines motion visuals, natural voiceover & animated captions into a finished Reel.',
      descBn: 'ভিজুয়াল, ন্যাচারাল ভয়েসওভার ও অ্যানিমেটেড সাবটাইটেল দিয়ে পূর্ণাঙ্গ রিল বানায়।',
      metricLabel: `${totalReels} ${langUI === 'bn' ? 'ভিডিও তৈরি' : 'Reels Built'}`,
      colorDark: '#C084FC',
      colorLight: '#7C3AED',
      gradStart: '#E9D5FF',
      gradEnd: '#7C3AED',
      tab: 'studio',
      ctaEn: 'Create Video',
      ctaBn: 'ভিডিও বানান',
      icon: Clapperboard,
    },
    {
      id: '04',
      cx: 542,
      cy: 230,
      r: 19,
      labelEn: '1-Tap Approve',
      labelBn: '১-ট্যাপ অ্যাপ্রুভ',
      chipEn: 'Telegram & Web',
      chipBn: 'টেলিগ্রাম ও ওয়েব',
      descEn: 'Preview on Telegram and tap Approve — or send any phone video directly to schedule.',
      descBn: 'টেলিগ্রামে ভিডিও দেখে ১ ট্যাপেই অ্যাপ্রুভ করুন — অথবা ফোন থেকে সরাসরি ভিডিও পাঠান।',
      metricLabel: `${readyCount} ${langUI === 'bn' ? 'অ্যাপ্রুভাল বাকি' : 'Waiting Queue'}`,
      colorDark: '#22D3EE',
      colorLight: '#0891B2',
      gradStart: '#A5F3FC',
      gradEnd: '#0891B2',
      tab: 'approvals',
      ctaEn: 'Review Queue',
      ctaBn: 'অ্যাপ্রুভ করুন',
      icon: Send,
    },
    {
      id: '05',
      cx: 340,
      cy: 286,
      r: 21,
      hasSocialMoons: true,
      labelEn: 'Auto Publish',
      labelBn: 'অটো পাবলিশ',
      chipEn: `${publishTime} · 4 Channels`,
      chipBn: `${publishTime} · ৪ চ্যানেল`,
      descEn: 'Publishes automatically at peak engagement time across Facebook, Instagram, YouTube & TikTok.',
      descBn: 'সেরা সময়ে একসাথে Facebook, Instagram, YouTube ও TikTok-এ অটো-পোস্ট করে।',
      metricLabel: 'FB · IG · YT · TikTok',
      colorDark: '#34D399',
      colorLight: '#059669',
      gradStart: '#A7F3D0',
      gradEnd: '#059669',
      tab: 'settings',
      ctaEn: 'Manage Channels',
      ctaBn: 'চ্যানেল সেটআপ',
      icon: Share2,
    },
    {
      id: '06',
      cx: 138,
      cy: 230,
      r: 19,
      labelEn: 'Smart Growth',
      labelBn: 'স্মার্ট গ্রোথ',
      chipEn: '+3d Learn Loop',
      chipBn: 'শেখা ও গ্রোথ লুপ',
      descEn: 'Tracks HIT vs LOW videos and feeds winning lessons straight back into the next orbit.',
      descBn: 'কোন ভিডিও হিট হলো তা বিশ্লেষণ করে সেই শিক্ষা পরের রাউন্ডে কাজে লাগায়।',
      metricLabel: `${hitCount} HIT Reels`,
      colorDark: '#FBBF24',
      colorLight: '#D97706',
      gradStart: '#FDE68A',
      gradEnd: '#D97706',
      tab: 'analytics',
      ctaEn: 'View Growth',
      ctaBn: 'গ্রোথ দেখুন',
      icon: TrendingUp,
    },
  ];

  useEffect(() => {
    if (!isPlaying || isHovered) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % 6);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [isPlaying, isHovered]);

  const active = planets[activeIndex];
  const ActiveIcon = active.icon;
  const activeAccent = isLight ? active.colorLight : active.colorDark;

  return (
    <div
      className="relative overflow-hidden rounded-2xl border border-slate-800/80 bg-[#0D121F] p-5 shadow-sm"
      style={
        isLight
          ? {
              background: 'linear-gradient(135deg, #FFFFFF 0%, #F7FAFF 55%, #F6FCEB 100%)',
              borderColor: '#E2E8F0',
            }
          : {
              background: 'radial-gradient(circle at 38% 50%, #151F35 0%, #0B101C 62%, #080B13 100%)',
            }
      }
    >
      {/* Header Row */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#C8FF00]/15 text-[#C8FF00]">
            <Flame className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-white">
              {langUI === 'bn' ? 'অটোমেশন সৌরজগৎ · লাইভ লুপ' : 'Creator Solar Orbit · Live Automation Loop'}
            </h2>
            <p className="text-[11px] text-slate-400">
              {langUI === 'bn'
                ? 'আপনার ব্র্যান্ডকে কেন্দ্র করে ৬টি ধাপ অবিরাম ঘুরতে থাকে — যেকোনো গ্রহে ক্লিক করুন'
                : '6 autonomous stages orbiting your brand core in a continuous growth cycle — click any planet'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900/90 px-3 py-1 text-[10px] font-bold text-slate-300 transition hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
          >
            {isPlaying ? <Pause className="h-3 w-3 text-[#C8FF00]" /> : <Play className="h-3 w-3 text-[#C8FF00]" />}
            <span>{isPlaying ? (langUI === 'bn' ? 'চলমান' : 'Orbiting') : langUI === 'bn' ? 'বিরতি' : 'Paused'}</span>
          </button>
          <span className="rounded-full bg-[#C8FF00]/15 px-2.5 py-1 font-mono text-[10px] font-bold text-[#C8FF00]">
            {active.id} / 06
          </span>
        </div>
      </div>

      {/* Main Split: Orbital Solar System Canvas (Left) + Interactive Stage Inspector (Right) */}
      <div className="grid grid-cols-1 items-center gap-5 lg:grid-cols-12">
        {/* SOLAR ORBIT SVG CANVAS */}
        <div
          className="lg:col-span-8 w-full overflow-x-auto"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          <svg viewBox="0 0 680 346" className="min-w-[540px] w-full h-auto select-none">
            <defs>
              {/* Solar Core Radial Glow */}
              <radialGradient id="sunCoreGrad" cx="40%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="45%" stopColor={isLight ? '#A3E635' : '#C8FF00'} />
                <stop offset="100%" stopColor={isLight ? '#65A30D' : '#4D7C0F'} />
              </radialGradient>

              <radialGradient id="sunAuraGrad" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={isLight ? '#A3E635' : '#C8FF00'} stopOpacity={isLight ? '0.28' : '0.36'} />
                <stop offset="55%" stopColor={isLight ? '#38BDF8' : '#38BDF8'} stopOpacity={isLight ? '0.07' : '0.08'} />
                <stop offset="100%" stopColor="#000000" stopOpacity="0" />
              </radialGradient>

              <linearGradient id="mainOrbitGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={isLight ? '#0284C7' : '#38BDF8'} />
                <stop offset="35%" stopColor={isLight ? '#65A30D' : '#C8FF00'} />
                <stop offset="70%" stopColor={isLight ? '#7C3AED' : '#C084FC'} />
                <stop offset="100%" stopColor={isLight ? '#D97706' : '#FBBF24'} />
              </linearGradient>

              {planets.map((p) => (
                <radialGradient key={`grad-${p.id}`} id={`planetGrad-${p.id}`} cx="32%" cy="28%" r="72%">
                  <stop offset="0%" stopColor={p.gradStart} />
                  <stop offset="100%" stopColor={p.gradEnd} />
                </radialGradient>
              ))}

              <filter id="planetGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feDropShadow
                  dx="0"
                  dy="4"
                  stdDeviation="5"
                  floodColor={isLight ? '#0F172A' : '#000000'}
                  floodOpacity={isLight ? '0.14' : '0.55'}
                />
              </filter>

              {/* Elliptical Main Orbit Path (Clockwise from Top-Left Planet 01 → 02 → 03 → 04 → 05 → 06 → 01) */}
              <path
                id="solarOrbitPath"
                d="M 110 170 A 230 116 0 1 1 570 170 A 230 116 0 1 1 110 170"
              />
              <path
                id="innerOrbitPath"
                d="M 218 170 A 122 64 0 1 1 462 170 A 122 64 0 1 1 218 170"
              />
            </defs>

            {/* Subtle Starfield Dots */}
            {COSMIC_STARS.map((st, idx) => (
              <circle
                key={idx}
                cx={st.x}
                cy={st.y}
                r={st.r}
                fill={isLight ? '#94A3B8' : '#E2E8F0'}
                className="animate-twinkle"
                style={{ animationDelay: st.d }}
              />
            ))}

            {/* Soft Solar Aura */}
            <circle cx="340" cy="170" r="115" fill="url(#sunAuraGrad)" />

            {/* Outer Subtle Cosmic Ring */}
            <ellipse
              cx="340"
              cy="170"
              rx="276"
              ry="140"
              fill="none"
              stroke={isLight ? '#CBD5E1' : '#1E293B'}
              strokeWidth="1"
              strokeDasharray="3 8"
              opacity={isLight ? '0.75' : '0.55'}
            />

            {/* Main 6-Planet Automation Orbit Track */}
            <use
              href="#solarOrbitPath"
              fill="none"
              stroke="url(#mainOrbitGrad)"
              strokeWidth={isLight ? '2.2' : '2.4'}
              strokeDasharray="7 6"
              className="animate-dash-flow"
              opacity={isLight ? '0.8' : '0.75'}
            />

            {/* Inner Subtle Gravity Track */}
            <use
              href="#innerOrbitPath"
              fill="none"
              stroke={isLight ? '#CBD5E1' : '#334155'}
              strokeWidth="1.2"
              strokeDasharray="4 6"
              opacity="0.65"
            />

            {/* Active Energy Tether Beam from Sun Core to Currently Focused Planet */}
            <line
              x1="340"
              y1="170"
              x2={active.cx}
              y2={active.cy}
              stroke={activeAccent}
              strokeWidth="2"
              strokeDasharray="5 5"
              className="animate-dash-flow"
              opacity="0.85"
            />

            {/* Orbiting Glowing Energy Comets traveling around the Main Solar Loop */}
            <g>
              <circle r="5" fill={isLight ? '#65A30D' : '#C8FF00'}>
                <animateMotion dur="9s" repeatCount="indefinite">
                  <mpath href="#solarOrbitPath" />
                </animateMotion>
              </circle>
              <circle r="9" fill={isLight ? '#65A30D' : '#C8FF00'} opacity="0.22">
                <animateMotion dur="9s" repeatCount="indefinite">
                  <mpath href="#solarOrbitPath" />
                </animateMotion>
              </circle>
            </g>
            <g>
              <circle r="4" fill={isLight ? '#0284C7' : '#38BDF8'}>
                <animateMotion dur="9s" begin="4.5s" repeatCount="indefinite">
                  <mpath href="#solarOrbitPath" />
                </animateMotion>
              </circle>
              <circle r="8" fill={isLight ? '#0284C7' : '#38BDF8'} opacity="0.2">
                <animateMotion dur="9s" begin="4.5s" repeatCount="indefinite">
                  <mpath href="#solarOrbitPath" />
                </animateMotion>
              </circle>
            </g>

            {/* Inner Satellite Spark orbiting the Brand Sun */}
            <circle r="3" fill={isLight ? '#D97706' : '#FBBF24'}>
              <animateMotion dur="6.5s" repeatCount="indefinite">
                <mpath href="#innerOrbitPath" />
              </animateMotion>
            </circle>

            {/* ================= CENTER SUN: YOUR BRAND CORE ================= */}
            <g transform="translate(340, 170)" onClick={() => onNavigate('studio')} className="cursor-pointer">
              {/* Rotating Solar Corona Dashed Ring */}
              <circle
                r="52"
                fill="none"
                stroke={isLight ? '#84CC16' : '#C8FF00'}
                strokeWidth="1.4"
                strokeDasharray="5 7"
                opacity="0.65"
                className="animate-spin-slow"
              />
              <circle
                r="44"
                fill="none"
                stroke={isLight ? '#F59E0B' : '#FACC15'}
                strokeWidth="1.2"
                strokeDasharray="2 6"
                opacity="0.55"
                className="animate-spin-reverse-slow"
              />
              {/* Main Sun Sphere */}
              <circle r="36" fill="url(#sunCoreGrad)" filter="url(#planetGlow)" />
              {/* Center Play Emblem */}
              <polygon points="-5,-9 10,0 -5,9" fill="#0F172A" opacity="0.9" />
              {/* Sun Caption Badge below core */}
              <rect
                x="-46"
                y="41"
                width="92"
                height="20"
                rx="10"
                fill={isLight ? '#FFFFFF' : '#0F172A'}
                stroke={isLight ? '#CBD5E1' : '#334155'}
                strokeWidth="1"
              />
              <text
                x="0"
                y="54.5"
                textAnchor="middle"
                fill={isLight ? '#0F172A' : '#C8FF00'}
                fontSize="8.5"
                fontWeight="800"
                fontFamily="monospace"
              >
                {langUI === 'bn' ? 'স্টুডিও কোর' : 'BRAND CORE'}
              </text>
            </g>

            {/* ================= 6 ORBITING AUTOMATION PLANETS ================= */}
            {planets.map((p, idx) => {
              const isSelected = idx === activeIndex;
              const accent = isLight ? p.colorLight : p.colorDark;
              // Position label pills cleanly outward so zero overlap with orbit or Sun
              const labelOffsetY = p.cy < 100 ? -36 : p.cy > 250 ? 35 : 36;
              return (
                <g
                  key={p.id}
                  transform={`translate(${p.cx}, ${p.cy})`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => onNavigate(p.tab)}
                  className="cursor-pointer"
                >
                  {/* Active Pulse Selection Halo */}
                  {isSelected && (
                    <circle
                      r={p.r + 11}
                      fill="none"
                      stroke={accent}
                      strokeWidth="1.8"
                      strokeDasharray="4 4"
                      className="animate-spin-slow"
                    />
                  )}

                  {/* Soft Planet Aura */}
                  <circle r={p.r + 5} fill={accent} opacity={isSelected ? '0.24' : '0.1'} />

                  {/* Optional Tilted Saturn Ring */}
                  {p.hasRing && (
                    <ellipse
                      rx={p.r + 13}
                      ry={7}
                      transform={`rotate(${p.ringTilt || -15})`}
                      fill="none"
                      stroke={accent}
                      strokeWidth="2"
                      opacity="0.7"
                    />
                  )}

                  {/* 4 Tiny Branded Social Platform Moons around Planet 05 (Auto Publish!) */}
                  {p.hasSocialMoons && (
                    <g>
                      <circle cx="-32" cy="-10" r="4.5" fill="#1877F2" stroke={isLight ? '#FFFFFF' : '#0B101C'} strokeWidth="1.2" />
                      <circle cx="-26" cy="14" r="4.5" fill="#E1306C" stroke={isLight ? '#FFFFFF' : '#0B101C'} strokeWidth="1.2" />
                      <circle cx="32" cy="-10" r="4.5" fill="#FF0000" stroke={isLight ? '#FFFFFF' : '#0B101C'} strokeWidth="1.2" />
                      <circle cx="26" cy="14" r="4.5" fill={isLight ? '#0F172A' : '#22D3EE'} stroke={isLight ? '#FFFFFF' : '#0B101C'} strokeWidth="1.2" />
                    </g>
                  )}

                  {/* Planet Sphere */}
                  <circle
                    r={p.r}
                    fill={`url(#planetGrad-${p.id})`}
                    stroke={isSelected ? '#FFFFFF' : accent}
                    strokeWidth={isSelected ? '2.2' : '1.4'}
                    filter="url(#planetGlow)"
                  />

                  {/* Specular Moon Highlight */}
                  <ellipse cx={-p.r * 0.3} cy={-p.r * 0.32} rx={p.r * 0.28} ry={p.r * 0.16} fill="#FFFFFF" opacity="0.35" />

                  {/* Planet Number Inside Sphere */}
                  <text
                    x="0"
                    y="4.5"
                    textAnchor="middle"
                    fill="#0F172A"
                    fontSize="11"
                    fontWeight="900"
                    fontFamily="monospace"
                  >
                    {p.id}
                  </text>

                  {/* Crisp Upright Label Pill */}
                  <g transform={`translate(0, ${labelOffsetY})`}>
                    <rect
                      x="-62"
                      y="-13"
                      width="124"
                      height="24"
                      rx="12"
                      fill={isLight ? (isSelected ? '#0F172A' : '#FFFFFF') : isSelected ? '#1E293B' : '#0E1424'}
                      stroke={isSelected ? accent : isLight ? '#CBD5E1' : '#243047'}
                      strokeWidth={isSelected ? '1.6' : '1'}
                    />
                    <text
                      x="0"
                      y="2.5"
                      textAnchor="middle"
                      fill={isLight ? (isSelected ? '#FFFFFF' : '#0F172A') : isSelected ? '#FFFFFF' : '#E2E8F0'}
                      fontSize="10.5"
                      fontWeight="800"
                    >
                      {langUI === 'bn' ? p.labelBn : p.labelEn}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>
        </div>

        {/* INTERACTIVE STAGE INSPECTOR CARD (RIGHT SIDE) */}
        <div className="lg:col-span-4 space-y-3">
          <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-4 space-y-3.5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-950 shadow-sm"
                  style={{
                    background: `linear-gradient(135deg, ${active.gradStart}, ${active.gradEnd})`,
                  }}
                >
                  <ActiveIcon className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {langUI === 'bn' ? `ধাপ ${active.id} / ০৬` : `ORBIT STAGE ${active.id} / 06`}
                  </div>
                  <h3 className="text-sm font-extrabold text-white">
                    {langUI === 'bn' ? active.labelBn : active.labelEn}
                  </h3>
                </div>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-slate-300">
              {langUI === 'bn' ? active.descBn : active.descEn}
            </p>

            {/* Live Mini Telemetry Pills */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2">
                <div className="text-[9px] font-bold uppercase text-slate-500">
                  {langUI === 'bn' ? 'সময় / মোড' : 'TIMING / MODE'}
                </div>
                <div className="mt-0.5 truncate font-mono text-[11px] font-bold text-white">
                  {langUI === 'bn' ? active.chipBn : active.chipEn}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0A0D14] px-3 py-2">
                <div className="text-[9px] font-bold uppercase text-slate-500">
                  {langUI === 'bn' ? 'লাইভ স্ট্যাটাস' : 'LIVE STATUS'}
                </div>
                <div className="mt-0.5 truncate font-mono text-[11px] font-bold text-[#C8FF00]">
                  {active.metricLabel}
                </div>
              </div>
            </div>

            {/* Quick Planet Selector Dots */}
            <div className="flex items-center justify-between gap-1 pt-0.5">
              {planets.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`flex-1 rounded-lg py-1 font-mono text-[10px] font-bold transition cursor-pointer ${
                    idx === activeIndex
                      ? 'bg-[#C8FF00] text-slate-950'
                      : 'bg-[#0A0D14] text-slate-400 hover:text-white'
                  }`}
                >
                  {p.id}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onNavigate(active.tab)}
              className="glow-lime w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-[#d8ff40] cursor-pointer"
            >
              <span>{langUI === 'bn' ? active.ctaBn : active.ctaEn}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Compact Mode 2 Direct Upload Shortcut Strip */}
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="w-full flex items-center justify-between gap-2.5 rounded-2xl border border-slate-800 bg-[#10141F] px-4 py-3 text-left transition hover:border-sky-400/50 cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                <UploadCloud className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-[11px] font-extrabold text-white">
                  {langUI === 'bn' ? 'মোড ২: সরাসরি ভিডিও আপলোড' : 'Mode 2: Direct Video Upload'}
                </div>
                <div className="truncate text-[10px] text-slate-400">
                  {langUI === 'bn' ? 'অ্যাপ বা টেলিগ্রাম → ধাপ ০৪ → সব চ্যানেলে পোস্ট' : 'Web or Telegram → Jumps straight to Orbit 04 → 05'}
                </div>
              </div>
            </div>
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          </button>
        </div>
      </div>
    </div>
  );
};

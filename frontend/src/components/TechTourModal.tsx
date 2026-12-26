import React, { useEffect, useLayoutEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  Sparkles,
  X,
} from 'lucide-react';
import type { TabKey } from '../types';

interface Props {
  open: boolean;
  theme: 'dark' | 'light';
  langUI: 'en' | 'bn';
  isAdmin: boolean;
  onClose: () => void;
  onSwitchTab: (tab: TabKey) => void;
  onOpenMobileMenu?: (open: boolean) => void;
}

interface SpotlightStep {
  target: string;
  tab?: TabKey;
  needsSidebar?: boolean;
  badge: string;
  titleEn: string;
  titleBn: string;
  descEn: string;
  descBn: string;
  pointsEn: string[];
  pointsBn: string[];
  renderGraphic: (isLight: boolean) => React.ReactNode;
}

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const TechTourModal: React.FC<Props> = ({
  open,
  theme,
  langUI,
  isAdmin,
  onClose,
  onSwitchTab,
  onOpenMobileMenu,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<RectBox | null>(null);
  const [viewport, setViewport] = useState({ w: window.innerWidth, h: window.innerHeight });

  const isLight = theme === 'light';

  const palette = (light: boolean) => ({
    bg: light ? '#F8FAFC' : '#0B0F1A',
    card: light ? '#FFFFFF' : '#131A2B',
    border: light ? '#CBD5E1' : '#26324A',
    text: light ? '#0F172A' : '#FFFFFF',
    muted: light ? '#475569' : '#94A3B8',
    accent: light ? '#65A30D' : '#C8FF00',
    accentFill: light ? '#B7F000' : '#C8FF00',
    accentInk: '#0F172A',
    blue: light ? '#0284C7' : '#38BDF8',
    emerald: light ? '#059669' : '#34D399',
    amber: light ? '#D97706' : '#F59E0B',
    purple: light ? '#7C3AED' : '#A855F7',
    rose: light ? '#E11D48' : '#FB7185',
  });

  const steps: SpotlightStep[] = [
    {
      target: 'nav-dashboard',
      tab: 'dashboard',
      needsSidebar: true,
      badge: 'MENU 01 · COMMAND CENTER',
      titleEn: 'Command Center & Live Agent Map',
      titleBn: 'কমান্ড সেন্টার ও ১০-এজেন্ট লাইভ ম্যাপ',
      descEn:
        'Your executive home screen. Monitor total reels produced, pending approvals, connected APIs, and click any node in the 10-agent flowchart.',
      descBn:
        'এটি আপনার মূল ড্যাশবোর্ড। মোট তৈরি রিল, পেন্ডিং অ্যাপ্রুভাল, কানেক্টেড API এবং ১০-এজেন্ট ফ্লোচার্ট ম্যাপ এখান থেকেই একনজরে নিয়ন্ত্রণ করতে পারবেন।',
      pointsEn: [
        'Real-time FFmpeg & AI engine health badges',
        'Interactive 10-agent map — click any stage to jump in',
      ],
      pointsBn: [
        'লাইভ FFmpeg ও AI ইঞ্জিন স্ট্যাটাস ইন্ডিকেটর',
        '১০-এজেন্ট ফ্লোচার্ট — যেকোনো নোডে ক্লিক করে সরাসরি সেই ধাপে যান',
      ],
      renderGraphic: (l) => {
        const p = palette(l);
        return (
          <svg viewBox="0 0 360 116" className="w-full h-auto">
            <rect x="4" y="4" width="352" height="108" rx="12" fill={p.bg} stroke={p.border} />
            <path d="M 48 44 L 312 44 C 330 44 330 82 312 82 L 48 82" fill="none" stroke={p.accent} strokeWidth="2" strokeDasharray="4 4" />
            {[
              { x: 18, y: 24, t: 'Research', c: p.blue },
              { x: 102, y: 24, t: 'Claude AI', c: p.accent },
              { x: 186, y: 24, t: 'FFmpeg', c: p.purple },
              { x: 270, y: 24, t: 'Telegram', c: p.emerald },
            ].map((n, i) => (
              <g key={i} transform={`translate(${n.x}, ${n.y})`}>
                <rect width="72" height="36" rx="8" fill={p.card} stroke={n.c} strokeWidth="1.6" />
                <text x="36" y="22" textAnchor="middle" fill={p.text} fontSize="10" fontWeight="700">{n.t}</text>
              </g>
            ))}
            <rect x="96" y="68" width="168" height="28" rx="8" fill={p.accentFill} />
            <text x="180" y="86" textAnchor="middle" fill={p.accentInk} fontSize="10" fontWeight="800">
              AUTONOMOUS FEEDBACK LOOP ↺
            </text>
          </svg>
        );
      },
    },
    {
      target: 'nav-studio',
      tab: 'studio',
      needsSidebar: true,
      badge: 'MENU 02 · REEL STUDIO',
      titleEn: 'Reel Studio — Script to 1080×1920 MP4',
      titleBn: 'রিল স্টুডিও — স্ক্রিপ্ট থেকে ১০৮০×১৯২০ MP4',
      descEn:
        'Generate full vertical reels in English or বাংলা. Pick 1 of 5 visual styles, watch live agent progress, inspect Fact-Check & Frame QA, and preview your MP4.',
      descBn:
        'ইংরেজি বা বাংলায় পূর্ণাঙ্গ ৯:১৬ রিল বানান। ৫টি স্টাইলের একটি বেছে নিন, লাইভ প্রগ্রেস দেখুন, ফ্যাক্ট-চেক যাচাই করুন এবং এখানেই MP4 প্রিভিউ ও ডাউনলোড করুন।',
      pointsEn: [
        'Auto-writes script, runs Fact-Check & records Neural Voice',
        'Burns kinetic word-synced captions + generates Cover PNG',
      ],
      pointsBn: [
        'ক্লড স্ক্রিপ্ট, অটো ফ্যাক্ট-চেক ও নিউরাল ভয়েসওভার তৈরি করে',
        'ওয়ার্ড-বাই-ওয়ার্ড কাইনেটিক ক্যাপশন ও কভার থাম্বনেইল বানায়',
      ],
      renderGraphic: (l) => {
        const p = palette(l);
        return (
          <svg viewBox="0 0 360 116" className="w-full h-auto">
            <rect x="4" y="4" width="352" height="108" rx="12" fill={p.bg} stroke={p.border} />
            {[
              { y: 18, t: '1. Claude Script + Fact Check', c: p.accent },
              { y: 48, t: '2. Neural TTS (EN / বাংলা)', c: p.blue },
              { y: 78, t: '3. FFmpeg 1080×1920 Render', c: p.purple },
            ].map((r, i) => (
              <g key={i}>
                <rect x="16" y={r.y} width="208" height="24" rx="7" fill={p.card} stroke={p.border} />
                <circle cx="30" cy={r.y + 12} r="4" fill={r.c} />
                <text x="42" y={r.y + 15.5} fill={p.text} fontSize="9.5" fontWeight="600">{r.t}</text>
              </g>
            ))}
            <path d="M 232 58 L 258 58" stroke={p.accent} strokeWidth="2.5" />
            <polygon points="258,53 268,58 258,63" fill={p.accent} />
            <rect x="276" y="14" width="62" height="88" rx="11" fill={p.card} stroke={p.accent} strokeWidth="2" />
            <polygon points="302,42 302,58 316,50" fill={p.accent} />
            <rect x="285" y="72" width="44" height="14" rx="4" fill={p.accentFill} />
            <text x="307" y="82" textAnchor="middle" fill={p.accentInk} fontSize="7.5" fontWeight="800">9:16 MP4</text>
          </svg>
        );
      },
    },
    {
      target: 'nav-strategy',
      tab: 'strategy',
      needsSidebar: true,
      badge: 'MENU 03 · RESEARCH & STRATEGY',
      titleEn: 'Outlier Radar, Hook Bank & Content Map',
      titleBn: 'আউটলায়ার রাডার, হুক ব্যাংক ও কনটেন্ট ম্যাপ',
      descEn:
        'Discover 10× viral YouTube Shorts outliers safely via official API, save winning openers in your Hook Bank, and manage untouched topics in your Content Map.',
      descBn:
        'নিরাপদ অফিসিয়াল API দিয়ে ১০× ভাইরাল রিল খুঁজে বের করুন, সেরা হুকগুলো Hook Bank-এ রাখুন এবং Content Map থেকে ১ ক্লিকে নতুন রিল শুরু করুন।',
      pointsEn: [
        '1-click "Promote to Bank" imports winning hooks & topics',
        'Prevents repeating topics with NOT YET vs MADE status',
      ],
      pointsBn: [
        '১ ক্লিকেই ভাইরাল হুক ও টপিক Hook Bank-এ সেভ করা যায়',
        'NOT YET ও MADE স্ট্যাটাস দিয়ে একই টপিক রিপিট হওয়া আটকায়',
      ],
      renderGraphic: (l) => {
        const p = palette(l);
        return (
          <svg viewBox="0 0 360 116" className="w-full h-auto">
            <rect x="4" y="4" width="352" height="108" rx="12" fill={p.bg} stroke={p.border} />
            <rect x="16" y="16" width="146" height="84" rx="10" fill={p.card} stroke={p.border} />
            {[22, 30, 62, 26, 34].map((h, i) => (
              <rect key={i} x={30 + i * 24} y={88 - h} width="15" height={h} rx="4" fill={i === 2 ? p.accentFill : p.border} />
            ))}
            <rect x="108" y="22" width="44" height="16" rx="8" fill={p.accentFill} />
            <text x="130" y="33" textAnchor="middle" fill={p.accentInk} fontSize="8" fontWeight="800">10× HIT</text>
            <path d="M 168 58 L 190 58" stroke={p.accent} strokeWidth="2.5" />
            <polygon points="190,53 199,58 190,63" fill={p.accent} />
            <rect x="206" y="16" width="138" height="38" rx="9" fill={p.card} stroke={p.amber} strokeWidth="1.5" />
            <text x="218" y="33" fill={p.amber} fontSize="9" fontWeight="800">🔥 HOOK BANK</text>
            <text x="218" y="46" fill={p.muted} fontSize="8.5">Proven viral openers</text>
            <rect x="206" y="62" width="138" height="38" rx="9" fill={p.card} stroke={p.emerald} strokeWidth="1.5" />
            <text x="218" y="79" fill={p.emerald} fontSize="9" fontWeight="800">🗺 CONTENT MAP</text>
            <text x="218" y="92" fill={p.muted} fontSize="8.5">Untouched topics queue</text>
          </svg>
        );
      },
    },
    {
      target: 'nav-approvals',
      tab: 'approvals',
      needsSidebar: true,
      badge: 'MENU 04 · APPROVAL QUEUE',
      titleEn: '1-Tap Approval & Peak-Hour Publishing',
      titleBn: '১-ট্যাপ অ্যাপ্রুভাল ও পিক-আওয়ার পাবলিশিং',
      descEn:
        'Every generated reel pauses here and pings your Telegram Bot. Review the 9:16 video and tap "Yes · Publish" to schedule for peak audience activity (7:00 PM).',
      descBn:
        'কোনো ভিডিও সরাসরি অটো-পোস্ট না হয়ে এখানে এবং আপনার টেলিগ্রামে আসবে। রিভিউ করে ১ ট্যাপে সন্ধ্যা ৭টার পিক-আওয়ারে ইনস্টাগ্রাম, টিকটক ও শর্টসে শিডিউল করুন।',
      pointsEn: [
        'Human-in-the-loop quality control before posting',
        'Multi-platform dispatch via Postiz or official APIs',
      ],
      pointsBn: [
        'পোস্ট হওয়ার আগে আপনার অনুমোদন থাকায় কোয়ালিটি ১০০% নিশ্চিত থাকে',
        'এক ক্লিকে Instagram, TikTok ও YouTube Shorts শিডিউলিং',
      ],
      renderGraphic: (l) => {
        const p = palette(l);
        return (
          <svg viewBox="0 0 360 116" className="w-full h-auto">
            <rect x="4" y="4" width="352" height="108" rx="12" fill={p.bg} stroke={p.border} />
            <rect x="20" y="18" width="128" height="80" rx="12" fill={p.card} stroke={p.blue} strokeWidth="1.8" />
            <text x="84" y="40" textAnchor="middle" fill={p.blue} fontSize="9.5" fontWeight="800">TELEGRAM / INBOX</text>
            <rect x="38" y="54" width="92" height="28" rx="8" fill={p.accentFill} />
            <text x="84" y="72" textAnchor="middle" fill={p.accentInk} fontSize="10" fontWeight="800">✓ TAP YES</text>
            <path d="M 156 58 L 184 58" stroke={p.accent} strokeWidth="2.5" />
            <polygon points="184,53 194,58 184,63" fill={p.accent} />
            {[
              { y: 18, t: 'Instagram Reels', c: p.rose },
              { y: 46, t: 'TikTok Feed', c: p.text },
              { y: 74, t: 'YouTube Shorts', c: p.amber },
            ].map((pl, i) => (
              <g key={i}>
                <rect x="202" y={pl.y} width="138" height="22" rx="7" fill={p.card} stroke={p.border} />
                <circle cx="215" cy={pl.y + 11} r="3.5" fill={pl.c} />
                <text x="226" y={pl.y + 14.5} fill={p.text} fontSize="9.5" fontWeight="600">{pl.t}</text>
                <text x="330" y={pl.y + 14.5} textAnchor="end" fill={p.emerald} fontSize="8.5" fontWeight="700">7PM ✓</text>
              </g>
            ))}
          </svg>
        );
      },
    },
    {
      target: 'nav-analytics',
      tab: 'analytics',
      needsSidebar: true,
      badge: 'MENU 05 · ANALYTICS & LOOP',
      titleEn: '+3 Day Analytics & Self-Learning Vault',
      titleBn: '+৩ দিন অ্যানালিটিক্স ও সেলফ-লার্নিং লুপ',
      descEn:
        'Log views, shares, saves, and follows after 3 days. HIT reels automatically create 3 fresh A/B hooks; FLOP reels extract 1 concrete lesson for tomorrow’s prompt.',
      descBn:
        '৩ দিন পর ভিউ, শেয়ার ও সেভ ডেটা দিন। ভিডিও হিট হলে সিস্টেম নিজেই ৩টি নতুন A/B হুক বানাবে, আর ফ্লপ হলে পরের ভিডিওর জন্য শিক্ষা (Lesson) সেভ করবে।',
      pointsEn: [
        'Lessons Vault is automatically injected into Claude prompts',
        'Built-in HIT / FLOP simulator to test the loop anytime',
      ],
      pointsBn: [
        'প্রতিটি লেসন পরের রিলের Claude প্রম্পটে অটোমেটিক যুক্ত হয়',
        'যেকোনো সময় HIT/FLOP সিমুলেশন করে লুপ টেস্ট করা যায়',
      ],
      renderGraphic: (l) => {
        const p = palette(l);
        return (
          <svg viewBox="0 0 360 116" className="w-full h-auto">
            <rect x="4" y="4" width="352" height="108" rx="12" fill={p.bg} stroke={p.border} />
            <rect x="18" y="16" width="154" height="84" rx="10" fill={p.card} stroke={p.emerald} strokeWidth="1.6" />
            <text x="30" y="38" fill={p.emerald} fontSize="10" fontWeight="800">🔥 IF IT’S A HIT</text>
            <text x="30" y="58" fill={p.text} fontSize="9">Spawns 3 new A/B</text>
            <text x="30" y="73" fill={p.text} fontSize="9">hooks into Hook Bank</text>
            <rect x="188" y="16" width="154" height="84" rx="10" fill={p.card} stroke={p.rose} strokeWidth="1.6" />
            <text x="200" y="38" fill={p.rose} fontSize="10" fontWeight="800">📝 IF IT FLOPPED</text>
            <text x="200" y="58" fill={p.text} fontSize="9">Logs 1 sharp lesson →</text>
            <text x="200" y="73" fill={p.text} fontSize="9">Tomorrow starts smarter</text>
          </svg>
        );
      },
    },
    {
      target: 'nav-settings',
      tab: 'settings',
      needsSidebar: true,
      badge: 'MENU 06 · API KEYS VAULT',
      titleEn: 'In-UI API Keys Vault & Live Tester',
      titleBn: 'UI-এর ভেতরেই সব API কী ভল্ট ও লাইভ টেস্ট',
      descEn:
        'Paste your Claude, Gemini, OpenAI, ElevenLabs, Telegram, YouTube, Postiz, and ManyChat keys directly here—no code editing required—and verify with 1-click Test.',
      descBn:
        'কোড বা ফাইল এডিট না করেই এখান থেকে Claude, Gemini, ElevenLabs, Telegram, YouTube ও Postiz API কী বসান এবং পাশের Test বাটনে কানেকশন যাচাই করুন।',
      pointsEn: [
        'Masked secrets saved safely inside local SQLite Vault',
        'Pick free Edge-TTS English/বাংলা voices & brand accent color',
      ],
      pointsBn: [
        'সব API কী লোকাল SQLite ডেটাবেসে নিরাপদে মাস্ক হয়ে সেভ থাকে',
        'ফ্রি Edge-TTS (ইংরেজি/বাংলা) ভয়েস ও ব্র্যান্ড কালার সিলেক্ট করুন',
      ],
      renderGraphic: (l) => {
        const p = palette(l);
        return (
          <svg viewBox="0 0 360 116" className="w-full h-auto">
            <rect x="4" y="4" width="352" height="108" rx="12" fill={p.bg} stroke={p.border} />
            <rect x="132" y="24" width="96" height="68" rx="12" fill={p.card} stroke={p.accent} strokeWidth="2" />
            <text x="180" y="54" textAnchor="middle" fill={p.accent} fontSize="10.5" fontWeight="800">API VAULT</text>
            <text x="180" y="72" textAnchor="middle" fill={p.emerald} fontSize="8.5" fontWeight="700">● 1-Click Test</text>
            {[
              { x: 16, y: 20, t: 'Claude AI' },
              { x: 16, y: 66, t: 'Telegram' },
              { x: 254, y: 20, t: 'TTS Voices' },
              { x: 254, y: 66, t: 'YouTube/Postiz' },
            ].map((b, i) => (
              <g key={i}>
                <rect x={b.x} y={b.y} width="90" height="30" rx="8" fill={p.card} stroke={p.border} />
                <text x={b.x + 45} y={b.y + 19} textAnchor="middle" fill={p.text} fontSize="9" fontWeight="600">{b.t}</text>
              </g>
            ))}
          </svg>
        );
      },
    },
    ...(isAdmin
      ? [
          {
            target: 'nav-admin',
            tab: 'admin' as TabKey,
            needsSidebar: true,
            badge: 'MENU 07 · ADMIN APPROVALS',
            titleEn: 'VPS Security & Admin User Approvals',
            titleBn: 'VPS সিকিউরিটি ও অ্যাডমিন ইউজার অ্যাপ্রুভাল',
            descEn:
              'Full access control for your VPS deployment. Newly registered users are locked on a Pending screen until you click Approve here. Change your admin password here too.',
            descBn:
              'VPS-এ নতুন কেউ রেজিস্ট্রেশন করলে এখানে পেন্ডিং হিসেবে দেখাবে—আপনি Approve না করা পর্যন্ত সে কিছুই করতে পারবে না। এখান থেকেই অ্যাডমিন পাসওয়ার্ডও বদলান।',
            pointsEn: [
              'Approve, Suspend, Promote to Admin, or Delete accounts',
              'Built-in password changer for instant VPS hardening',
            ],
            pointsBn: [
              '১ ক্লিকে ইউজার Approve, Suspend, Role পরিবর্তন বা Delete করুন',
              'VPS ডিপ্লয়ের পর এখান থেকেই ডিফল্ট পাসওয়ার্ড পরিবর্তন করুন',
            ],
            renderGraphic: (l: boolean) => {
              const p = palette(l);
              return (
                <svg viewBox="0 0 360 116" className="w-full h-auto">
                  <rect x="4" y="4" width="352" height="108" rx="12" fill={p.bg} stroke={p.border} />
                  {[
                    { x: 18, t: 'Signup', s: 'LOCKED 🔒', c: p.amber },
                    { x: 134, t: 'Admin', s: 'APPROVE ✓', c: p.accent },
                    { x: 250, t: 'Studio', s: 'ACTIVE ⚡', c: p.emerald },
                  ].map((b, i) => (
                    <g key={i}>
                      <rect x={b.x} y="20" width="92" height="76" rx="10" fill={p.card} stroke={b.c} strokeWidth="1.8" />
                      <text x={b.x + 46} y="46" textAnchor="middle" fill={p.text} fontSize="10" fontWeight="700">{b.t}</text>
                      <text x={b.x + 46} y="70" textAnchor="middle" fill={b.c} fontSize="9" fontWeight="800">{b.s}</text>
                    </g>
                  ))}
                </svg>
              );
            },
          },
        ]
      : []),
    {
      target: 'topbar-controls',
      needsSidebar: false,
      badge: 'QUICK CONTROLS · THEME & LANGUAGE',
      titleEn: 'Instant Dark/Light Mode, EN/বাংলা & Tech Tour',
      titleBn: 'ডার্ক/লাইট মোড, বাংলা/EN ও কুইক ট্যুর কন্ট্রোল',
      descEn:
        'Switch cleanly between Dark Mode and Light Mode, toggle the entire interface between English & বাংলা, or re-open this spotlight tour anytime from the top bar.',
      descBn:
        'ওপরের এই বার থেকে যেকোনো সময় ডার্ক বা লাইট মোড বদলাতে পারবেন, বাংলা/ইংরেজি ভাষা পরিবর্তন করতে পারবেন এবং আবার এই গাইড ট্যুর চালু করতে পারবেন।',
      pointsEn: [
        'Theme preference is remembered across sessions',
        'Click "Tech Tour" here whenever you onboard a new team member',
      ],
      pointsBn: [
        'আপনার পছন্দের থিম (Dark/Light) ব্রাউজারে সেভ হয়ে থাকবে',
        'নতুন কোনো টিম মেম্বারকে বোঝাতে যেকোনো সময় Tech Tour চালু করুন',
      ],
      renderGraphic: (l) => {
        const p = palette(l);
        return (
          <svg viewBox="0 0 360 116" className="w-full h-auto">
            <rect x="4" y="4" width="352" height="108" rx="12" fill={p.bg} stroke={p.border} />
            <rect x="20" y="22" width="148" height="72" rx="10" fill="#0B0F1A" stroke="#334155" strokeWidth="1.5" />
            <text x="94" y="52" textAnchor="middle" fill="#C8FF00" fontSize="11" fontWeight="800">🌙 DARK MODE</text>
            <text x="94" y="72" textAnchor="middle" fill="#94A3B8" fontSize="8.5">Obsidian + Neon Lime</text>
            <rect x="192" y="22" width="148" height="72" rx="10" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
            <text x="266" y="52" textAnchor="middle" fill="#4D7C0F" fontSize="11" fontWeight="800">☀️ LIGHT MODE</text>
            <text x="266" y="72" textAnchor="middle" fill="#475569" fontSize="8.5">Crisp SaaS White</text>
          </svg>
        );
      },
    },
  ];

  // Reset step when reopened
  useEffect(() => {
    if (open) {
      setStepIdx(0);
    }
  }, [open]);

  const current = steps[Math.min(stepIdx, steps.length - 1)];

  // Switch live tab & mobile drawer to show the exact target feature!
  useEffect(() => {
    if (!open || !current) return;
    if (current.tab) {
      onSwitchTab(current.tab);
    }
    if (onOpenMobileMenu && window.innerWidth < 1024) {
      onOpenMobileMenu(!!current.needsSidebar);
    }
  }, [open, stepIdx]);

  // Measure target element rect & keep synced on scroll/resize
  useLayoutEffect(() => {
    if (!open || !current) return;

    const measure = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      const el = document.querySelector(`[data-tour="${current.target}"]`) as HTMLElement | null;
      if (!el) {
        setRect(null);
        return;
      }
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) {
        setRect(null);
        return;
      }
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };

    measure();
    const t1 = setTimeout(measure, 120);
    const t2 = setTimeout(measure, 320);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, stepIdx, current?.target]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setStepIdx((s) => Math.min(steps.length - 1, s + 1));
      if (e.key === 'ArrowLeft') setStepIdx((s) => Math.max(0, s - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, steps.length, onClose]);

  if (!open || !current) return null;

  const pad = 6;
  const hl = rect
    ? {
        top: Math.max(4, rect.top - pad),
        left: Math.max(4, rect.left - pad),
        width: rect.width + pad * 2,
        height: rect.height + pad * 2,
      }
    : null;

  // Smart Popover Card placement next to highlighted element
  const cardWidth = Math.min(410, viewport.w - 24);
  const estHeight = 400;
  let cardLeft = (viewport.w - cardWidth) / 2;
  let cardTop = Math.max(20, (viewport.h - estHeight) / 2);
  let pointerSide: 'left' | 'top' | 'none' = 'none';
  let arrowOffset = 32;

  if (hl) {
    const spaceRight = viewport.w - (hl.left + hl.width);
    if (spaceRight >= cardWidth + 32) {
      // Dock cleanly to the RIGHT of sidebar menu item
      cardLeft = hl.left + hl.width + 22;
      cardTop = Math.min(Math.max(16, hl.top - 24), Math.max(16, viewport.h - estHeight - 16));
      pointerSide = 'left';
      arrowOffset = Math.min(Math.max(22, hl.top + hl.height / 2 - cardTop - 8), estHeight - 40);
    } else {
      // Dock cleanly BELOW topbar controls (or on mobile)
      cardLeft = Math.min(Math.max(12, hl.left + hl.width - cardWidth), viewport.w - cardWidth - 12);
      cardTop = Math.min(hl.top + hl.height + 20, Math.max(16, viewport.h - estHeight - 16));
      pointerSide = 'top';
      arrowOffset = Math.min(Math.max(24, hl.left + hl.width / 2 - cardLeft - 8), cardWidth - 36);
    }
  }

  const isLast = stepIdx === steps.length - 1;

  return (
    <div className="fixed inset-0 z-[100] pointer-events-auto">
      {/* SVG Spotlight Cutout Overlay — leaves real UI element crystal clear! */}
      <svg
        className="fixed inset-0 h-full w-full pointer-events-none"
        width={viewport.w}
        height={viewport.h}
      >
        <defs>
          <mask id="reelforge-spotlight-mask">
            <rect width="100%" height="100%" fill="white" />
            {hl && (
              <rect
                x={hl.left}
                y={hl.top}
                width={hl.width}
                height={hl.height}
                rx="14"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          width="100%"
          height="100%"
          fill={isLight ? 'rgba(15, 23, 42, 0.55)' : 'rgba(2, 6, 14, 0.72)'}
          mask="url(#reelforge-spotlight-mask)"
        />
      </svg>

      {/* Glowing Animated Beacon Ring around target UI menu/control */}
      {hl && (
        <div
          className="fixed pointer-events-none rounded-[14px] border-2 border-[#C8FF00] transition-all duration-300"
          style={{
            top: hl.top,
            left: hl.left,
            width: hl.width,
            height: hl.height,
            boxShadow: '0 0 0 4px rgba(200, 255, 0, 0.25), 0 0 28px rgba(200, 255, 0, 0.55)',
          }}
        >
          <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#C8FF00] text-[10px] font-black text-slate-950 shadow">
            {stepIdx + 1}
          </span>
        </div>
      )}

      {/* Anchored Graphical Popover Card pointing directly to the feature */}
      <div
        className="fixed z-[101] rounded-2xl border border-slate-700 bg-[#10141F] shadow-2xl transition-all duration-300"
        style={{
          top: cardTop,
          left: cardLeft,
          width: cardWidth,
        }}
      >
        {/* Pointer Triangle pointing directly at the highlighted menu/control */}
        {pointerSide === 'left' && (
          <div
            className="absolute -left-2.5 h-4 w-4 rotate-45 border-b border-l border-slate-700 bg-[#10141F]"
            style={{ top: arrowOffset }}
          />
        )}
        {pointerSide === 'top' && (
          <div
            className="absolute -top-2.5 h-4 w-4 rotate-45 border-l border-t border-slate-700 bg-[#10141F]"
            style={{ left: arrowOffset }}
          />
        )}

        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#C8FF00] text-slate-950">
              <Compass className="h-4 w-4" />
            </div>
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#C8FF00]">
                {current.badge}
              </div>
              <div className="text-[10px] text-slate-400">
                {langUI === 'bn'
                  ? `ধাপ ${stepIdx + 1} / ${steps.length} · লাইভ স্পটলাইট গাইড`
                  : `Step ${stepIdx + 1} of ${steps.length} · Live Spotlight Tour`}
              </div>
            </div>
          </div>
          <button
            onClick={() => {
              if (onOpenMobileMenu) onOpenMobileMenu(false);
              onClose();
            }}
            className="rounded-lg border border-slate-800 bg-[#0A0D14] p-1.5 text-slate-400 hover:text-white cursor-pointer"
            title="Close tour"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Body: Graphical Illustration + Bullet Explanation */}
        <div className="space-y-3.5 p-4">
          <div className="overflow-hidden rounded-xl border border-slate-800">
            {current.renderGraphic(isLight)}
          </div>

          <div>
            <h3 className="text-base font-bold text-white">
              {langUI === 'bn' ? current.titleBn : current.titleEn}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              {langUI === 'bn' ? current.descBn : current.descEn}
            </p>
            <div className="mt-2.5 space-y-1.5">
              {(langUI === 'bn' ? current.pointsBn : current.pointsEn).map((pt, i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-slate-200">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C8FF00]" />
                  <span>{pt}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Controls */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-800 bg-[#0B0E16] px-4 py-3 rounded-b-2xl">
          <div className="flex items-center gap-1">
            {steps.map((_, i) => (
              <button
                key={i}
                onClick={() => setStepIdx(i)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  i === stepIdx ? 'w-5 bg-[#C8FF00]' : 'w-1.5 bg-slate-700 hover:bg-slate-500'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {stepIdx > 0 && (
              <button
                onClick={() => setStepIdx((s) => s - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {langUI === 'bn' ? 'পিছনে' : 'Back'}
              </button>
            )}
            {isLast ? (
              <button
                onClick={() => {
                  if (onOpenMobileMenu) onOpenMobileMenu(false);
                  onClose();
                }}
                className="glow-lime inline-flex items-center gap-1 rounded-lg bg-[#C8FF00] px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
              >
                {langUI === 'bn' ? 'সম্পন্ন ✓' : 'Finish Tour ✓'}
              </button>
            ) : (
              <button
                onClick={() => setStepIdx((s) => s + 1)}
                className="glow-lime inline-flex items-center gap-1 rounded-lg bg-[#C8FF00] px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
              >
                {langUI === 'bn' ? 'পরবর্তী' : 'Next'}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

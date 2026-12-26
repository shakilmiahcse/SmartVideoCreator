import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  ExternalLink,
  Sparkles,
  X,
} from 'lucide-react';
import type { TabKey } from '../types';

interface Props {
  open: boolean;
  langUI: 'en' | 'bn';
  isAdmin: boolean;
  onClose: () => void;
  onJumpToTab: (tab: TabKey) => void;
}

interface TourStep {
  badge: string;
  titleEn: string;
  titleBn: string;
  descEn: string;
  descBn: string;
  highlightsEn: string[];
  highlightsBn: string[];
  targetTab: TabKey;
  diagram: React.ReactNode;
}

export const TechTourModal: React.FC<Props> = ({ open, langUI, isAdmin, onClose, onJumpToTab }) => {
  const [stepIdx, setStepIdx] = useState(0);

  if (!open) return null;

  const steps: TourStep[] = [
    {
      badge: '01 · ARCHITECTURE',
      titleEn: 'Welcome to Your 10-Agent Autonomous Reel Factory',
      titleBn: 'স্বাগতম আপনার ১০-এজেন্ট অটোনোমাস রিল ফ্যাক্টরিতে!',
      descEn:
        'Instead of manually editing videos or paying for 8 separate SaaS subscriptions, ReelForge AI runs an entire research-to-publish content factory right on your VPS.',
      descBn:
        'হাতে ভিডিও এডিট না করে বা ৮টি আলাদা পেইড অ্যাপ না কিনে, ReelForge AI আপনার নিজস্ব VPS সার্ভারেই রিসার্চ থেকে শুরু করে ভিডিও রেন্ডার ও পাবলিশিং সব একসাথে চালায়।',
      highlightsEn: [
        'Works immediately with Free Neural TTS (EN + বাংলা) & Motion Cards',
        'Upgrade anytime by pasting Claude, Gemini, ElevenLabs, or Telegram keys',
      ],
      highlightsBn: [
        'কোনো পেইড API ছাড়াই ফ্রি নিউরাল ভয়েস (ইংরেজি + বাংলা) ও মোশন কার্ড দিয়ে সাথে সাথেই কাজ করে',
        'যেকোনো সময় Claude, Gemini, ElevenLabs বা Telegram API বসিয়ে ফুল পাওয়ার আনলক করুন',
      ],
      targetTab: 'dashboard',
      diagram: (
        <svg viewBox="0 0 540 210" className="w-full h-auto">
          <defs>
            <linearGradient id="tourGrad1" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="50%" stopColor="#C8FF00" />
              <stop offset="100%" stopColor="#10B981" />
            </linearGradient>
          </defs>
          <rect x="8" y="8" width="524" height="194" rx="18" fill="#0B0F1A" stroke="#1E293B" strokeWidth="1.5" />
          <path d="M 85 72 L 455 72 C 485 72 485 148 455 148 L 85 148 C 55 148 55 72 85 72" fill="none" stroke="url(#tourGrad1)" strokeWidth="2.5" strokeDasharray="6 5" opacity="0.7" />
          {[
            { x: 42, y: 42, label: 'Research', sub: '10× Outliers', color: '#38BDF8' },
            { x: 162, y: 42, label: 'Hook Bank', sub: 'Winning Lines', color: '#F59E0B' },
            { x: 282, y: 42, label: 'Claude AI', sub: 'Script + Check', color: '#C8FF00' },
            { x: 402, y: 42, label: 'FFmpeg 9:16', sub: 'Voice + Captions', color: '#A855F7' },
            { x: 402, y: 120, label: 'Telegram', sub: '1-Tap Approve', color: '#06B6D4' },
            { x: 242, y: 120, label: 'Multi-Post', sub: 'IG · TT · YT', color: '#10B981' },
            { x: 82, y: 120, label: '+3d Loop', sub: 'Hit A/B · Lesson', color: '#C8FF00' },
          ].map((n, i) => (
            <g key={i} transform={`translate(${n.x}, ${n.y})`}>
              <rect width="98" height="54" rx="12" fill="#131928" stroke={n.color} strokeWidth="1.8" />
              <text x="49" y="24" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700">{n.label}</text>
              <text x="49" y="40" textAnchor="middle" fill={n.color} fontSize="9">{n.sub}</text>
            </g>
          ))}
        </svg>
      ),
    },
    {
      badge: '02 · API VAULT',
      titleEn: 'Plug-and-Play API Keys Vault Right Inside the UI',
      titleBn: 'কোড ছাড়াই UI-এর ভেতরেই সব API কী সেটআপ করুন',
      descEn:
        'Open the API Keys Vault tab to paste your Claude, Gemini, ElevenLabs, YouTube, Postiz, and Telegram Bot credentials. Every key has a live 1-click "Test" button.',
      descBn:
        'API Keys Vault ট্যাবে গিয়ে সরাসরি Claude, Gemini, ElevenLabs, YouTube, Postiz ও Telegram Bot-এর API কী বসান। প্রতিটি কী-এর পাশে থাকা "Test" বাটনে ক্লিক করে সাথে সাথেই কানেকশন চেক করা যায়।',
      highlightsEn: [
        'Keys are masked in UI and stored privately inside local SQLite',
        'Switch voices (EN/বাংলা), brand handle & neon accent color visually',
      ],
      highlightsBn: [
        'সব কী আপনার সার্ভারের লোকাল SQLite ডেটাবেসে মাস্ক করা অবস্থায় নিরাপদে থাকে',
        'ভয়েস (ইংরেজি/বাংলা), ব্র্যান্ড হ্যান্ডেল ও থিম কালার ভিজ্যুয়ালি পরিবর্তন করা যায়',
      ],
      targetTab: 'settings',
      diagram: (
        <svg viewBox="0 0 540 210" className="w-full h-auto">
          <rect x="8" y="8" width="524" height="194" rx="18" fill="#0B0F1A" stroke="#1E293B" strokeWidth="1.5" />
          <rect x="210" y="54" width="120" height="102" rx="18" fill="#131928" stroke="#C8FF00" strokeWidth="2.5" />
          <text x="270" y="96" textAnchor="middle" fill="#C8FF00" fontSize="13" fontWeight="800">API VAULT</text>
          <text x="270" y="116" textAnchor="middle" fill="#94A3B8" fontSize="9.5">Local SQLite</text>
          <text x="270" y="134" textAnchor="middle" fill="#10B981" fontSize="9">● Live Test Ready</text>
          {[
            { x: 34, y: 34, t: 'Claude / Gemini', lx1: 154, ly1: 56, lx2: 210, ly2: 84 },
            { x: 34, y: 90, t: 'Edge-TTS / 11Labs', lx1: 154, ly1: 112, lx2: 210, ly2: 108 },
            { x: 34, y: 146, t: 'Telegram Bot', lx1: 154, ly1: 164, lx2: 210, ly2: 132 },
            { x: 386, y: 34, t: 'YouTube API v3', lx1: 386, ly1: 56, lx2: 330, ly2: 84 },
            { x: 386, y: 90, t: 'Postiz / Meta', lx1: 386, ly1: 112, lx2: 330, ly2: 108 },
            { x: 386, y: 146, t: 'ManyChat DM', lx1: 386, ly1: 164, lx2: 330, ly2: 132 },
          ].map((k, i) => (
            <g key={i}>
              <line x1={k.lx1} y1={k.ly1} x2={k.lx2} y2={k.ly2} stroke="#475569" strokeWidth="1.8" strokeDasharray="4 3" />
              <rect x={k.x} y={k.y} width="120" height="38" rx="10" fill="#111726" stroke="#334155" strokeWidth="1.5" />
              <text x={k.x + 60} y={k.y + 23} textAnchor="middle" fill="#E2E8F0" fontSize="10.5" fontWeight="600">{k.t}</text>
            </g>
          ))}
        </svg>
      ),
    },
    {
      badge: '03 · RESEARCH & STRATEGY',
      titleEn: 'Find 10× Outliers, Build Your Hook Bank & Content Map',
      titleBn: '১০× ভাইরাল আউটলায়ার, হুক ব্যাংক ও কনটেন্ট ম্যাপ',
      descEn:
        'Use the Outlier Radar to spot breakout videos scoring 10× above channel average. Promote winners in 1 click into your Hook Bank and Content Map so the Strategy Agent never repeats topics.',
      descBn:
        'Outlier Radar দিয়ে স্বাভাবিকের চেয়ে ১০ গুণ বেশি ভিউ পাওয়া ভিডিওগুলো খুঁজে বের করুন। ১ ক্লিকেই সেগুলো Hook Bank ও Content Map-এ যোগ করুন—যাতে Strategy Agent সবসময় নতুন টপিক বেছে নেয়।',
      highlightsEn: [
        'Safe YouTube Data API v3 Shorts scanner (zero scraping ban risk)',
        'Bilingual Hook Bank supporting both English & বাংলা viral openers',
      ],
      highlightsBn: [
        'নিরাপদ অফিসিয়াল YouTube Data API v3 স্ক্যানার (অ্যাকাউন্ট ব্যানের ঝুঁকি নেই)',
        'ইংরেজি ও বাংলা—উভয় ভাষার ভাইরাল হুক সংরক্ষণ করার সুবিধা',
      ],
      targetTab: 'strategy',
      diagram: (
        <svg viewBox="0 0 540 210" className="w-full h-auto">
          <rect x="8" y="8" width="524" height="194" rx="18" fill="#0B0F1A" stroke="#1E293B" strokeWidth="1.5" />
          {/* Bar Chart Left */}
          <rect x="28" y="28" width="224" height="154" rx="14" fill="#121826" stroke="#263147" />
          <text x="46" y="52" fill="#94A3B8" fontSize="10" fontWeight="700">OUTLIER DETECTOR</text>
          <rect x="166" y="37" width="70" height="20" rx="10" fill="#C8FF00" />
          <text x="201" y="51" textAnchor="middle" fill="#0F172A" fontSize="9.5" fontWeight="800">10× HIT</text>
          {[32, 42, 36, 98, 40, 48].map((h, i) => (
            <rect key={i} x={48 + i * 31} y={162 - h} width="20" height={h} rx="5" fill={i === 3 ? '#C8FF00' : '#334155'} />
          ))}
          <line x1="42" y1="122" x2="236" y2="122" stroke="#64748B" strokeDasharray="4 3" />
          {/* Arrow */}
          <path d="M 262 105 L 296 105" stroke="#C8FF00" strokeWidth="3" />
          <polygon points="296,99 308,105 296,111" fill="#C8FF00" />
          {/* Right Map Cards */}
          <rect x="318" y="28" width="194" height="68" rx="12" fill="#121826" stroke="#F59E0B" strokeWidth="1.5" />
          <text x="334" y="52" fill="#F59E0B" fontSize="10.5" fontWeight="700">🔥 HOOK BANK</text>
          <text x="334" y="74" fill="#E2E8F0" fontSize="9.5">“Stop editing reels by hand...”</text>
          <rect x="318" y="114" width="194" height="68" rx="12" fill="#121826" stroke="#10B981" strokeWidth="1.5" />
          <text x="334" y="138" fill="#10B981" fontSize="10.5" fontWeight="700">🗺 CONTENT MAP</text>
          <text x="334" y="160" fill="#E2E8F0" fontSize="9.5">AI Video Agents [NOT YET ✓]</text>
        </svg>
      ),
    },
    {
      badge: '04 · REEL STUDIO',
      titleEn: 'Automated Scripting, Fact-Check & 1080×1920 FFmpeg Render',
      titleBn: 'অটো স্ক্রিপ্ট, ফ্যাক্ট-চেক ও ১০৮০×১৯২০ FFmpeg রেন্ডারিং',
      descEn:
        'Pick a topic, language (EN/বাংলা), and 1 of 5 visual styles. Claude drafts the script, Fact-Check rewrites unsupported claims, Neural TTS records audio, and FFmpeg exports a ready-to-post 9:16 MP4.',
      descBn:
        'টপিক, ভাষা (ইংরেজি/বাংলা) ও ৫টি স্টাইলের একটি বেছে নিন। ক্লড স্ক্রিপ্ট লিখবে, ফ্যাক্ট-চেক ভুল তথ্য রিরাইট করবে, নিউরাল TTS ভয়েস বানাবে এবং FFmpeg ওয়ার্ড-বাই-ওয়ার্ড ক্যাপশনসহ ৯:১৬ MP4 তৈরি করবে।',
      highlightsEn: [
        '5 Built-in Visual Styles: Motion Cards, Blocky 3D, Stick Figures, Linocut, Cats',
        'Built-in 9:16 video player, Cover PNG generator & 1-click MP4 download',
      ],
      highlightsBn: [
        '৫টি ভিজ্যুয়াল স্টাইল: Motion Cards, Blocky 3D, Stick Figures, Linocut, Mascot Cats',
        'ব্রাউজারেই ৯:১৬ ভিডিও প্রিভিউ, কভার থাম্বনেইল ও ১-ক্লিক MP4 ডাউনলোড',
      ],
      targetTab: 'studio',
      diagram: (
        <svg viewBox="0 0 540 210" className="w-full h-auto">
          <rect x="8" y="8" width="524" height="194" rx="18" fill="#0B0F1A" stroke="#1E293B" strokeWidth="1.5" />
          {/* Left Pipeline Pills */}
          {[
            { y: 28, t: '1. Claude Script', s: '5 Scenes', c: '#C8FF00' },
            { y: 74, t: '2. Fact-Check QA', s: 'Rewritten ✓', c: '#10B981' },
            { y: 120, t: '3. Neural Voiceover', s: 'Synced Words', c: '#38BDF8' },
            { y: 166, t: '4. Frame Vision QA', s: '1080×1920 ✓', c: '#A855F7' },
          ].map((r, i) => (
            <g key={i}>
              <rect x="30" y={r.y} width="240" height="34" rx="10" fill="#121826" stroke="#263147" />
              <circle cx="48" cy={r.y + 17} r="5" fill={r.c} />
              <text x="64" y={r.y + 21} fill="#FFFFFF" fontSize="11" fontWeight="600">{r.t}</text>
              <text x="256" y={r.y + 21} textAnchor="end" fill={r.c} fontSize="9.5" fontWeight="700">{r.s}</text>
            </g>
          ))}
          {/* Arrow to Phone */}
          <path d="M 284 105 L 336 105" stroke="#C8FF00" strokeWidth="3" />
          <polygon points="336,99 348,105 336,111" fill="#C8FF00" />
          {/* 9:16 Phone Render Preview */}
          <rect x="366" y="20" width="118" height="170" rx="18" fill="#0F1523" stroke="#C8FF00" strokeWidth="2.5" />
          <rect x="380" y="38" width="90" height="72" rx="10" fill="#172033" stroke="#334155" />
          <polygon points="417,64 417,84 436,74" fill="#C8FF00" />
          <rect x="382" y="124" width="86" height="22" rx="6" fill="#C8FF00" />
          <text x="425" y="139" textAnchor="middle" fill="#0F172A" fontSize="9.5" fontWeight="800">KINETIC TEXT</text>
          <text x="425" y="172" textAnchor="middle" fill="#94A3B8" fontSize="8.5">1080×1920 MP4</text>
        </svg>
      ),
    },
    {
      badge: '05 · APPROVAL & LEARNING LOOP',
      titleEn: '1-Tap Telegram Approval & +3 Day Self-Learning Loop',
      titleBn: 'টেলিগ্রাম ১-ট্যাপ অ্যাপ্রুভাল এবং +৩ দিন সেলফ-লার্নিং লুপ',
      descEn:
        'Nothing publishes without your sign-off. Approve from Telegram or the Approval Queue for peak 7:00 PM posting. After 3 days, enter analytics so HITs spawn 3 A/B hooks and FLOPs train tomorrow’s prompt.',
      descBn:
        'আপনার অনুমোদন ছাড়া কিছুই পোস্ট হবে না। টেলিগ্রাম বা Approval Queue থেকে ১ ট্যাপে সন্ধ্যা ৭টার পিক-আওয়ারে শিডিউল করুন। ৩ দিন পর অ্যানালিটিক্স দিলে হিট ভিডিও ৩টি নতুন হুক বানাবে, আর ফ্লপ হলে পরের ভিডিওর জন্য শিক্ষা যোগ করবে।',
      highlightsEn: [
        'Human-in-the-loop safety gate prevents low-quality posts',
        'Every lesson automatically improves future Claude scripts',
      ],
      highlightsBn: [
        'পোস্ট হওয়ার আগে মানুষের রিভিউ থাকায় ভুল কনটেন্ট পোস্ট হওয়ার ভয় নেই',
        'প্রতিটি লেসন পরের দিনের স্ক্রিপ্ট প্রম্পটে স্বয়ংক্রিয়ভাবে যুক্ত হয়',
      ],
      targetTab: 'analytics',
      diagram: (
        <svg viewBox="0 0 540 210" className="w-full h-auto">
          <rect x="8" y="8" width="524" height="194" rx="18" fill="#0B0F1A" stroke="#1E293B" strokeWidth="1.5" />
          {/* Phone Approval */}
          <rect x="32" y="34" width="136" height="142" rx="16" fill="#121826" stroke="#38BDF8" strokeWidth="2" />
          <text x="100" y="62" textAnchor="middle" fill="#38BDF8" fontSize="10" fontWeight="700">TELEGRAM BOT</text>
          <text x="100" y="88" textAnchor="middle" fill="#E2E8F0" fontSize="9.5">Reel ready for 7PM</text>
          <rect x="52" y="114" width="96" height="32" rx="10" fill="#C8FF00" />
          <text x="100" y="134" textAnchor="middle" fill="#0F172A" fontSize="11" fontWeight="800">✓ TAP YES</text>
          {/* Arrow */}
          <path d="M 178 105 L 222 105" stroke="#C8FF00" strokeWidth="2.5" />
          <polygon points="222,99 234,105 222,111" fill="#C8FF00" />
          {/* Analytics Split */}
          <rect x="244" y="30" width="264" height="66" rx="12" fill="#10251C" stroke="#10B981" strokeWidth="1.8" />
          <text x="262" y="54" fill="#34D399" fontSize="11" fontWeight="800">🔥 IF IT’S A HIT (+3 DAYS)</text>
          <text x="262" y="76" fill="#D1FAE5" fontSize="9.5">Auto-generates 3 fresh A/B hooks into Hook Bank</text>
          <rect x="244" y="114" width="264" height="66" rx="12" fill="#26131A" stroke="#F43F5E" strokeWidth="1.8" />
          <text x="262" y="138" fill="#FB7185" fontSize="11" fontWeight="800">📝 IF IT FLOPPED (+3 DAYS)</text>
          <text x="262" y="160" fill="#FFE4E6" fontSize="9.5">Saves 1 sharp lesson → Tomorrow starts smarter</text>
        </svg>
      ),
    },
    {
      badge: '06 · VPS SECURITY',
      titleEn: 'VPS Admin Gate & Dual Dark / Light Workspace',
      titleBn: 'VPS অ্যাডমিন সিকিউরিটি গেট এবং ডার্ক / লাইট মোড',
      descEn:
        'Safe to expose on a public VPS: new registrations stay strictly locked on a Pending screen until an Admin approves them. Plus switch seamlessly between Dark & Light mode anytime.',
      descBn:
        'পাবলিক VPS-এ নিশ্চিন্তে ডিপ্লয় করুন: নতুন কেউ রেজিস্ট্রেশন করলেও অ্যাডমিন অ্যাপ্রুভ না করা পর্যন্ত কোনো API বা ডেটা দেখতে পারবে না। সাথে যেকোনো সময় ডার্ক বা লাইট মোড বদলে নিন।',
      highlightsEn: [
        'Admin Panel lets you Approve, Suspend, or Delete user accounts in 1 click',
        'Remember to change the default Admin password right after VPS deployment!',
      ],
      highlightsBn: [
        'Admin Panel থেকে ১ ক্লিকেই ইউজার Approve, Suspend বা Delete করা যায়',
        'VPS-এ ডিপ্লয় করার পরই ডিফল্ট অ্যাডমিন পাসওয়ার্ড পরিবর্তন করে নেবেন!',
      ],
      targetTab: isAdmin ? 'admin' : 'dashboard',
      diagram: (
        <svg viewBox="0 0 540 210" className="w-full h-auto">
          <rect x="8" y="8" width="524" height="194" rx="18" fill="#0B0F1A" stroke="#1E293B" strokeWidth="1.5" />
          {[
            { x: 30, title: 'New User', sub: 'Registers on VPS', status: 'LOCKED 🔒', c: '#F59E0B' },
            { x: 205, title: 'Admin Gate', sub: 'Reviews Request', status: 'APPROVE ✓', c: '#C8FF00' },
            { x: 380, title: 'Full Studio', sub: 'Token Verified', status: 'UNLOCKED ⚡', c: '#10B981' },
          ].map((b, i) => (
            <g key={i}>
              <rect x={b.x} y="42" width="130" height="126" rx="16" fill="#121826" stroke={b.c} strokeWidth="2" />
              <text x={b.x + 65} y="80" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="700">{b.title}</text>
              <text x={b.x + 65} y="102" textAnchor="middle" fill="#94A3B8" fontSize="9.5">{b.sub}</text>
              <rect x={b.x + 18} y="122" width="94" height="26" rx="8" fill={b.c} fillOpacity="0.16" />
              <text x={b.x + 65} y="139" textAnchor="middle" fill={b.c} fontSize="9.5" fontWeight="800">{b.status}</text>
              {i < 2 && (
                <path d={`M ${b.x + 138} 105 L ${b.x + 168} 105`} stroke="#64748B" strokeWidth="2.5" strokeDasharray="4 3" />
              )}
            </g>
          ))}
        </svg>
      ),
    },
  ];

  const current = steps[stepIdx];
  const isLast = stepIdx === steps.length - 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-slate-800 bg-[#10141F] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#C8FF00] text-slate-950">
              <Compass className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#C8FF00]">
                {langUI === 'bn' ? 'ইন্টারেক্টিভ টেক টোর' : 'Interactive Graphical Tech Tour'}
              </div>
              <div className="text-[11px] text-slate-400">
                Step {stepIdx + 1} of {steps.length} · {current.badge}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl border border-slate-800 bg-[#0A0D14] p-2 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Interactive Graphical Diagram */}
          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#090C14] p-2">
            {current.diagram}
          </div>

          {/* Text Explanation */}
          <div>
            <h2 className="text-xl font-bold text-white">
              {langUI === 'bn' ? current.titleBn : current.titleEn}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              {langUI === 'bn' ? current.descBn : current.descEn}
            </p>
            <div className="mt-3.5 space-y-1.5">
              {(langUI === 'bn' ? current.highlightsBn : current.highlightsEn).map((h, i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-slate-200">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C8FF00]" />
                  <span>{h}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-[#0B0E16] px-6 py-4">
          {/* Progress Dots */}
          <div className="flex items-center gap-1.5">
            {steps.map((_, i) => (
              <button
                key={i}
                onClick={() => setStepIdx(i)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  i === stepIdx ? 'w-7 bg-[#C8FF00]' : 'w-2 bg-slate-700 hover:bg-slate-500'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                onJumpToTab(current.targetTab);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {langUI === 'bn' ? 'এই পেজে যান' : 'Open Section'}
            </button>

            {stepIdx > 0 && (
              <button
                onClick={() => setStepIdx((s) => s - 1)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {langUI === 'bn' ? 'পিছনে' : 'Back'}
              </button>
            )}

            {isLast ? (
              <button
                onClick={onClose}
                className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
              >
                {langUI === 'bn' ? 'শুরু করুন' : 'Start Building'}
              </button>
            ) : (
              <button
                onClick={() => setStepIdx((s) => s + 1)}
                className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-bold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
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

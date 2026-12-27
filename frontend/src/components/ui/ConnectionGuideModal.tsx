import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Coins,
  Copy,
  ExternalLink,
  Layers,
  MapPin,
  ShieldCheck,
  Workflow,
} from 'lucide-react';
import { DetailModal } from './DetailModal';
import { useSwal } from './SweetAlert';

export type GuideProviderId =
  | 'facebook'
  | 'instagram'
  | 'youtube'
  | 'tiktok'
  | 'telegram'
  | 'postiz'
  | 'claude'
  | 'gemini'
  | 'openai'
  | 'elevenlabs';

interface GuideStep {
  en: string;
  bn: string;
  path?: string;
  linkUrl?: string;
  linkLabelEn?: string;
  linkLabelBn?: string;
  copyText?: string;
}

interface GuideKpi {
  roleEn: string;
  roleBn: string;
  needEn: string;
  needBn: string;
  costEn: string;
  costBn: string;
  flowEn: [string, string, string];
  flowBn: [string, string, string];
  tagsEn: string[];
  tagsBn: string[];
}

interface GuideContent {
  title: string;
  bnTitle: string;
  badge: string;
  portalUrl: string;
  portalLabel: string;
  kpi: GuideKpi;
  steps: GuideStep[];
  tipEn: string;
  tipBn: string;
}

const GUIDES: Record<GuideProviderId, GuideContent> = {
  facebook: {
    title: 'How to Connect Facebook Page Reels',
    bnTitle: 'ফেসবুক পেজ রিলস কানেক্ট করার গাইড',
    badge: 'FACEBOOK REELS SETUP',
    portalUrl: 'https://developers.facebook.com/apps/',
    portalLabel: 'Meta Developer Portal',
    kpi: {
      roleEn: 'Auto-Post Page Reels',
      roleBn: 'ফেসবুক পেজে অটো-পোস্ট',
      needEn: 'Publishing Channel',
      needBn: 'পাবলিশিং চ্যানেল',
      costEn: '100% Free API',
      costBn: 'সম্পূর্ণ ফ্রি',
      flowEn: ['Approved Reel', 'Facebook Page API', 'Live FB Reel'],
      flowBn: ['অ্যাপ্রুভড ভিডিও', 'ফেসবুক পেজ API', 'পেজে লাইভ রিল'],
      tagsEn: ['Page Reels Publishing', 'Scheduled Auto-Post', 'Direct Page Connect'],
      tagsBn: ['পেজ রিলস পাবলিশ', 'শিডিউল অটো-পোস্ট', 'ডাইরেক্ট পেজ কানেক্ট'],
    },
    steps: [
      {
        en: 'Open Meta Apps and click "Create App" → choose "Business" (or open your existing app).',
        bn: 'Meta Apps পেজে গিয়ে "Create App" → "Business" সিলেক্ট করুন (অথবা আগের অ্যাপ খুলুন)।',
        path: 'Meta Developers → My Apps → Create App',
        linkUrl: 'https://developers.facebook.com/apps/',
        linkLabelEn: 'Open Meta Apps',
        linkLabelBn: 'Meta Apps খুলুন',
      },
      {
        en: 'Open Graph API Explorer, choose your App on the right, and select "Get Page Access Token".',
        bn: 'Graph API Explorer খুলে ডানদিকে আপনার অ্যাপ বেছে নিন এবং "Get Page Access Token"-এ ক্লিক করুন।',
        path: 'Tools → Graph API Explorer → User or Page → Get Page Access Token',
        linkUrl: 'https://developers.facebook.com/tools/explorer/',
        linkLabelEn: 'Open Graph Explorer',
        linkLabelBn: 'Graph Explorer খুলুন',
      },
      {
        en: 'Add these permissions and click "Generate Access Token":',
        bn: 'এই পারমিশনগুলো যোগ করে "Generate Access Token"-এ ক্লিক করুন:',
        copyText: 'pages_show_list, pages_read_engagement, pages_manage_posts, publish_video',
      },
      {
        en: 'Open your Facebook Pages list, open your Page → About → Page Transparency to copy your numeric Facebook Page ID.',
        bn: 'আপনার Facebook Pages লিস্ট থেকে পেজ ওপেন করে About → Page Transparency থেকে Page ID কপি করুন।',
        path: 'Facebook Page → About → Page Transparency → Page ID',
        linkUrl: 'https://www.facebook.com/pages/?category=your_pages',
        linkLabelEn: 'Open My Facebook Pages',
        linkLabelBn: 'আমার ফেসবুক পেজ দেখুন',
      },
      {
        en: '(Optional) Extend your token to a Long-Lived Token using Meta Token Debugger so it never expires quickly, then paste both Page ID & Token here and click "Test".',
        bn: '(ঐচ্ছিক) টোকেন দীর্ঘস্থায়ী করতে Meta Token Debugger-এ Extend করুন, এরপর Page ID ও Token এখানে বসিয়ে "Test" চাপুন।',
        linkUrl: 'https://developers.facebook.com/tools/debug/accesstoken/',
        linkLabelEn: 'Open Token Debugger',
        linkLabelBn: 'Token Debugger খুলুন',
      },
    ],
    tipEn: 'Works on Facebook Pages (not personal profiles). After clicking "Test", you will see your connected Page Name.',
    tipBn: 'ফেসবুক অটো-পোস্ট শুধু Facebook Page-এ কাজ করে। "Test" চাপলেই আপনার পেজের নাম দেখাবে।',
  },
  instagram: {
    title: 'How to Connect Instagram Reels & Safe Auto-DM',
    bnTitle: 'ইনস্টাগ্রাম রিলস ও সেফ অটো-DM কানেক্ট গাইড',
    badge: 'INSTAGRAM SETUP',
    portalUrl: 'https://developers.facebook.com/tools/explorer/',
    portalLabel: 'Meta Graph Explorer',
    kpi: {
      roleEn: 'Reels Post + Auto-DM',
      roleBn: 'রিলস পোস্ট + অটো-DM',
      needEn: 'Publishing Channel',
      needBn: 'পাবলিশিং চ্যানেল',
      costEn: '100% Free API',
      costBn: 'সম্পূর্ণ ফ্রি',
      flowEn: ['Approved Reel', 'Instagram + ManyChat', 'Reels & Auto-Reply'],
      flowBn: ['অ্যাপ্রুভড ভিডিও', 'ইনস্টাগ্রাম + ManyChat', 'রিলস ও অটো-DM'],
      tagsEn: ['Instagram Reels Auto-Post', 'Keyword Comment DM', 'Meta-Safe Official API'],
      tagsBn: ['ইনস্টাগ্রাম অটো-পোস্ট', 'কমেন্টে অটো-DM', 'অফিশিয়াল নিরাপদ API'],
    },
    steps: [
      {
        en: 'Ensure your Instagram is switched to a Business or Creator account and linked to a Facebook Page in Meta Business Suite.',
        bn: 'আপনার ইনস্টাগ্রাম অ্যাকাউন্ট Business/Creator মোডে রাখুন এবং Meta Business Suite-এ একটি ফেসবুক পেজের সাথে যুক্ত করুন।',
        path: 'Meta Business Suite → Settings → Accounts → Instagram Accounts',
        linkUrl: 'https://business.facebook.com/settings/instagram-accounts',
        linkLabelEn: 'Open Meta Business Suite',
        linkLabelBn: 'Meta Business Suite খুলুন',
      },
      {
        en: 'Open Graph API Explorer and generate a token with these permissions:',
        bn: 'Graph API Explorer ওপেন করে নিচের পারমিশনগুলো দিয়ে টোকেন তৈরি করুন:',
        linkUrl: 'https://developers.facebook.com/tools/explorer/',
        linkLabelEn: 'Open Graph Explorer',
        linkLabelBn: 'Graph Explorer খুলুন',
        copyText: 'instagram_basic, instagram_content_publish, pages_show_list',
      },
      {
        en: 'Run this query inside Graph API Explorer to copy your numeric Instagram Business Account ID:',
        bn: 'Graph API Explorer-এ নিচের কোয়েরি চালিয়ে আপনার Instagram Business Account ID কপি করুন:',
        copyText: 'me/accounts?fields=name,instagram_business_account{id,username}',
      },
      {
        en: 'Paste your Instagram Account ID & Token here and click "Test" to verify your @username.',
        bn: 'এখানে Instagram Account ID ও Token বসিয়ে "Test" বাটনে ক্লিক করুন।',
      },
      {
        en: '(Optional) For 100% safe keyword Auto-DM, open ManyChat → Settings → API and paste your ManyChat Key.',
        bn: '(ঐচ্ছিক) নিরাপদ অটো-DM এর জন্য ManyChat → Settings → API থেকে কী কপি করে বসান।',
        path: 'ManyChat → Settings → Extensions → API',
        linkUrl: 'https://app.manychat.com/',
        linkLabelEn: 'Open ManyChat',
        linkLabelBn: 'ManyChat খুলুন',
      },
    ],
    tipEn: 'Using ManyChat for keyword Auto-DM keeps your Instagram account 100% compliant with Meta rules.',
    tipBn: 'অটো-DM এর জন্য ManyChat ব্যবহার করলে ইনস্টাগ্রাম অ্যাকাউন্ট ১০০% নিরাপদ থাকে।',
  },
  youtube: {
    title: 'How to Connect YouTube Shorts',
    bnTitle: 'ইউটিউব শর্টস কানেক্ট করার গাইড',
    badge: 'YOUTUBE SETUP',
    portalUrl: 'https://console.cloud.google.com/apis/credentials',
    portalLabel: 'Google Cloud Console',
    kpi: {
      roleEn: 'Trend Radar + Shorts',
      roleBn: 'ভাইরাল ট্রেন্ড + শর্টস',
      needEn: 'Research & Channel',
      needBn: 'ট্রেন্ড ও চ্যানেল',
      costEn: 'Free Daily Quota',
      costBn: 'ফ্রি ডেইলি কোটা',
      flowEn: ['Your Niche', 'YouTube Data API', '10× Viral Ideas'],
      flowBn: ['আপনার টপিক', 'YouTube Data API', 'ভাইরাল আইডিয়া'],
      tagsEn: ['Live Viral Trend Finder', 'Outlier Score Analysis', 'YouTube Shorts Support'],
      tagsBn: ['লাইভ ট্রেন্ড রিসার্চ', 'ভাইরাল স্কোর', 'ইউটিউব শর্টস সাপোর্ট'],
    },
    steps: [
      {
        en: 'Open Google Cloud Console, select your project, and make sure "YouTube Data API v3" is Enabled.',
        bn: 'Google Cloud Console-এ প্রজেক্ট সিলেক্ট করে "YouTube Data API v3" চালু (Enable) করুন।',
        path: 'APIs & Services → Library → YouTube Data API v3 → Enable',
        linkUrl: 'https://console.cloud.google.com/apis/library/youtube.googleapis.com',
        linkLabelEn: 'Enable YouTube API',
        linkLabelBn: 'YouTube API চালু করুন',
      },
      {
        en: 'Important for Uploading Shorts: Google API Key is Read-Only! To auto-upload videos, open OAuth Consent Screen → choose External → add your Gmail as a Test User.',
        bn: 'ভিডিও আপলোডের জন্য জরুরি: API Key শুধু ট্রেন্ড খোঁজার জন্য! ভিডিও আপলোড করতে OAuth Consent Screen-এ গিয়ে External সিলেক্ট করে আপনার নিজের Gmail-কে Test User হিসেবে যোগ করুন।',
        path: 'APIs & Services → OAuth consent screen → Audience → Test users → Add your Gmail',
        linkUrl: 'https://console.cloud.google.com/apis/credentials/consent',
        linkLabelEn: 'OAuth Consent Screen',
        linkLabelBn: 'OAuth স্ক্রিন খুলুন',
      },
      {
        en: 'Go to Credentials → "+ Create Credentials" → "OAuth client ID" → Application type: "Web application". Add this exact Authorized Redirect URI:',
        bn: 'Credentials → "+ Create Credentials" → "OAuth client ID" → "Web application" বেছে নিয়ে নিচের Authorized Redirect URI-টি হুবহু যোগ করুন:',
        path: 'Credentials → Create OAuth Client ID (Web) → Authorized redirect URIs',
        linkUrl: 'https://console.cloud.google.com/apis/credentials',
        linkLabelEn: 'Create OAuth Client',
        linkLabelBn: 'OAuth Client বানান',
        copyText: typeof window !== 'undefined' ? `${window.location.origin}/api/oauth/youtube/callback` : '/api/oauth/youtube/callback',
      },
      {
        en: 'Copy the Client ID & Client Secret, paste them into the YouTube Shorts card here, and click "Connect YouTube Channel (Google)".',
        bn: 'তৈরি হওয়া Client ID ও Client Secret এখানে বসিয়ে "ইউটিউব চ্যানেল কানেক্ট করুন (Google)" বাটনে ক্লিক করে অনুমতি দিন — ব্যস, অটো-আপলোড চালু!',
      },
    ],
    tipEn: 'Google strictly requires OAuth 2.0 to upload Shorts; API Keys (AIza...) only allow searching trends.',
    tipBn: 'গুগলের নিয়ম অনুযায়ী API Key দিয়ে শুধু ট্রেন্ড খোঁজা যায় — ভিডিও অটো-আপলোড করতে OAuth Client ID দিয়ে চ্যানেল কানেক্ট করতে হয়।',
  },
  tiktok: {
    title: 'How to Connect TikTok',
    bnTitle: 'টিকটক কানেক্ট করার গাইড',
    badge: 'TIKTOK SETUP',
    portalUrl: 'https://developers.tiktok.com/apps/',
    portalLabel: 'TikTok Developers',
    kpi: {
      roleEn: 'TikTok Feed & Drafts',
      roleBn: 'টিকটক ড্রাফট ও পোস্ট',
      needEn: 'Publishing Channel',
      needBn: 'পাবলিশিং চ্যানেল',
      costEn: '100% Free API',
      costBn: 'সম্পূর্ণ ফ্রি',
      flowEn: ['9:16 Vertical Reel', 'TikTok Content API', 'TikTok Feed / Draft'],
      flowBn: ['৯:১৬ ভার্টিকাল রিল', 'TikTok API', 'টিকটক ফিড / ড্রাফট'],
      tagsEn: ['Direct Video Upload', 'Private Draft Fallback', '9:16 Ready'],
      tagsBn: ['ডাইরেক্ট ভিডিও আপলোড', 'প্রাইভেট ড্রাফট মোড', '৯:১৬ রেডি'],
    },
    steps: [
      {
        en: 'Sign in to TikTok for Developers and click "Manage Apps" → "Connect an app".',
        bn: 'TikTok for Developers-এ লগইন করে "Manage Apps" → নতুন অ্যাপ তৈরি করুন।',
        path: 'TikTok Developers → Manage Apps → Create App',
        linkUrl: 'https://developers.tiktok.com/apps/',
        linkLabelEn: 'Open TikTok Apps',
        linkLabelBn: 'TikTok Apps খুলুন',
      },
      {
        en: 'Under Products, add "Content Posting API" and enable video upload & publish scopes.',
        bn: 'Products থেকে "Content Posting API" যোগ করুন এবং নিচের পারমিশন চালু করুন:',
        copyText: 'user.info.basic, video.upload, video.publish',
      },
      {
        en: 'Generate your Creator Access Token from TikTok OAuth, paste it here, and click "Test".',
        bn: 'আপনার Access Token কপি করে এখানে পেস্ট করুন এবং "Test" বাটনে ক্লিক করুন।',
        linkUrl: 'https://developers.tiktok.com/doc/content-posting-api-get-started',
        linkLabelEn: 'View TikTok Docs',
        linkLabelBn: 'TikTok ডকস দেখুন',
      },
    ],
    tipEn: 'Before app audit approval, TikTok uploads safely as Private Drafts so you can post in 1 tap on mobile.',
    tipBn: 'অ্যাপ অডিট শেষ হওয়ার আগে ভিডিওগুলো প্রাইভেট ড্রাফট হিসেবে আপলোড হয়।',
  },
  telegram: {
    title: 'How to Connect Telegram Phone Remote',
    bnTitle: 'টেলিগ্রাম ফোন রিমোট কানেক্ট গাইড',
    badge: '2-WAY PHONE REMOTE',
    portalUrl: 'https://t.me/BotFather',
    portalLabel: 'Open @BotFather',
    kpi: {
      roleEn: 'Phone Remote & Upload',
      roleBn: 'ফোন অ্যাপ্রুভাল ও আপলোড',
      needEn: 'Highly Recommended',
      needBn: 'খুবই কাজের রিমোট',
      costEn: '100% Free Forever',
      costBn: 'আজীবন ফ্রি',
      flowEn: ['Phone / Auto-Pilot', 'Your Telegram Bot', 'Approve or Schedule All'],
      flowBn: ['ফোন / অটো-পাইলট', 'আপনার টেলিগ্রাম বট', 'অ্যাপ্রুভ বা সব চ্যানেলে পোস্ট'],
      tagsEn: ['1-Tap Phone Approval', 'Send Video from Phone', 'Instant Alerts'],
      tagsBn: ['১-ট্যাপ ফোন অ্যাপ্রুভাল', 'ফোন থেকে ভিডিও আপলোড', 'ইনস্ট্যান্ট নোটিফিকেশন'],
    },
    steps: [
      {
        en: 'Open @BotFather on Telegram and send the command below to create your personal bot:',
        bn: 'টেলিগ্রামে @BotFather ওপেন করে নিচের কমান্ডটি পাঠান:',
        linkUrl: 'https://t.me/BotFather',
        linkLabelEn: 'Open @BotFather',
        linkLabelBn: '@BotFather খুলুন',
        copyText: '/newbot',
      },
      {
        en: 'Choose a name and username (ending with "bot"). Copy the Bot Token @BotFather replies with and paste it here.',
        bn: 'বটের নাম ও ইউজারনেম (শেষে bot থাকতে হবে) দিন। @BotFather যে টোকেন দেবে সেটি কপি করে এখানে বসান।',
      },
      {
        en: 'IMPORTANT: Open your brand-new bot link from @BotFather and tap "Start" so it can send you videos.',
        bn: 'গুরুত্বপূর্ণ: @BotFather-এর দেওয়া আপনার নতুন বটের লিংকে গিয়ে অবশ্যই "Start" বাটনে চাপুন।',
      },
      {
        en: 'Open @userinfobot on Telegram and send /start to copy your numeric Chat ID.',
        bn: 'এবার @userinfobot ওপেন করে /start লিখলে আপনার Chat ID দেখাবে—সেটি এখানে বসান।',
        linkUrl: 'https://t.me/userinfobot',
        linkLabelEn: 'Open @userinfobot',
        linkLabelBn: '@userinfobot খুলুন',
        copyText: '/start',
      },
      {
        en: 'Click "Test"! Now you get 1-Tap Approve buttons on Telegram AND can send any phone video directly to your bot to schedule it everywhere.',
        bn: 'এবার "Test" চাপুন! এখন টেলিগ্রামে ১-ট্যাপ অ্যাপ্রুভাল পাবেন এবং ফোন থেকে সরাসরি ভিডিও পাঠিয়ে সব চ্যানেলে শিডিউল করতে পারবেন।',
      },
    ],
    tipEn: 'Not a social feed — Telegram works as your private pocket remote control for both Mode 1 (Approve) and Mode 2 (Send Video).',
    tipBn: 'টেলিগ্রাম কোনো সোশ্যাল ফিড নয় — এটি আপনার ব্যক্তিগত পকেট রিমোট (অ্যাপ্রুভাল + ফোন থেকে ডাইরেক্ট ভিডিও আপলোড)।',
  },
  postiz: {
    title: 'How to Connect Postiz (All-in-One Multi-Publisher)',
    bnTitle: 'Postiz কানেক্ট গাইড (১-ক্লিকে সব চ্যানেলে পোস্ট)',
    badge: 'ALL-IN-ONE SHORTCUT',
    portalUrl: 'https://postiz.com/',
    portalLabel: 'Open Postiz',
    kpi: {
      roleEn: '1-Key Multi-Channel Hub',
      roleBn: 'এক কানেকশনে সব চ্যানেল',
      needEn: 'Easy Shortcut',
      needBn: 'সহজ বিকল্প শর্টকাট',
      costEn: 'Free Self-Host / Cloud',
      costBn: 'ফ্রি সেলফ-হোস্ট / ক্লাউড',
      flowEn: ['1 Approved Video', 'Postiz Unified Hub', 'FB + IG + YT + TikTok'],
      flowBn: ['১টি অ্যাপ্রুভড ভিডিও', 'Postiz হাব', 'FB + IG + YT + TikTok'],
      tagsEn: ['No Developer Apps Needed', 'Multi-Platform Queue', 'Auto-Schedule'],
      tagsBn: ['আলাদা অ্যাপ সেটআপ লাগবে না', 'সব চ্যানেলে একসাথে পোস্ট', 'অটো শিডিউল'],
    },
    steps: [
      {
        en: 'Create an account on Postiz (or your self-hosted Postiz) and connect Facebook, Instagram, TikTok & YouTube inside Postiz.',
        bn: 'Postiz-এ অ্যাকাউন্ট খুলে ভেতরে আপনার Facebook, Instagram, TikTok ও YouTube চ্যানেল যুক্ত করুন।',
        linkUrl: 'https://postiz.com/',
        linkLabelEn: 'Open Postiz Website',
        linkLabelBn: 'Postiz ওয়েবসাইট খুলুন',
      },
      {
        en: 'Open Settings → Public API inside Postiz and copy your API Key.',
        bn: 'Postiz-এর ভেতরে Settings → Public API থেকে আপনার API Key কপি করুন।',
        path: 'Postiz → Settings → Public API → Copy Key',
        linkUrl: 'https://docs.postiz.com/public-api/introduction',
        linkLabelEn: 'Postiz API Guide',
        linkLabelBn: 'Postiz গাইড দেখুন',
      },
      {
        en: 'Paste your key here and click "Test" — 1 click will publish across all your connected channels!',
        bn: 'এখানে কী পেস্ট করে "Test" করুন — এখন এক ক্লিকেই সব চ্যানেলে শিডিউল হবে!',
      },
    ],
    tipEn: 'Easiest option if you don’t want to set up separate developer apps for Facebook, Instagram & TikTok.',
    tipBn: 'আলাদা আলাদা অ্যাপ সেটআপের ঝামেলা ছাড়া সব চ্যানেলে পোস্ট করার সবচেয়ে সহজ মাধ্যম।',
  },
  claude: {
    title: 'How to Connect Claude (Best Script Writer)',
    bnTitle: 'ক্লড (Claude) কানেক্ট গাইড — সেরা স্ক্রিপ্ট রাইটার',
    badge: 'PRIMARY SCRIPT AI',
    portalUrl: 'https://console.anthropic.com/settings/keys',
    portalLabel: 'Anthropic Console',
    kpi: {
      roleEn: 'Viral Scripts & Fact-Check',
      roleBn: 'ভাইরাল স্ক্রিপ্ট ও ফ্যাক্ট-চেক',
      needEn: 'Recommended #1',
      needBn: 'রেকমেন্ডেড (#১)',
      costEn: '~$0.01 / Reel',
      costBn: 'প্রতি রিল ~$০.০১',
      flowEn: ['Topic + Hook Bank', 'Claude Writes & Checks', 'Human-Like Script'],
      flowBn: ['টপিক ও হুক', 'ক্লড লেখে ও যাচাই করে', 'ন্যাচারাল ভাইরাল স্ক্রিপ্ট'],
      tagsEn: ['Best EN & বাংলা Hooks', 'Auto Fact-Check QA', 'Analytics Learning'],
      tagsBn: ['সেরা বাংলা ও ইংরেজি হুক', 'অটো ফ্যাক্ট-চেক', 'ভিউ থেকে শেখার ক্ষমতা'],
    },
    steps: [
      {
        en: 'Open Anthropic Console Billing and add a small credit (even $5 creates hundreds of scripts).',
        bn: 'Anthropic Console-এ গিয়ে সামান্য বিলিং ক্রেডিট যোগ করুন ($৫ দিয়ে শত শত ভিডিও স্ক্রিপ্ট হয়)।',
        path: 'Anthropic Console → Settings → Billing',
        linkUrl: 'https://console.anthropic.com/settings/billing',
        linkLabelEn: 'Open Billing',
        linkLabelBn: 'Billing খুলুন',
      },
      {
        en: 'Open API Keys → click "Create Key" and copy the key starting with "sk-ant-...".',
        bn: 'API Keys পেজে গিয়ে "Create Key" চাপুন এবং "sk-ant-..." কী-টি কপি করুন।',
        path: 'Anthropic Console → Settings → API Keys',
        linkUrl: 'https://console.anthropic.com/settings/keys',
        linkLabelEn: 'Open Claude API Keys',
        linkLabelBn: 'Claude API Keys খুলুন',
      },
      {
        en: 'Paste it here and click "Test" to verify live connection.',
        bn: 'এখানে পেস্ট করে "Test" বাটনে ক্লিক করুন।',
      },
    ],
    tipEn: 'Use Claude as your main writer for natural storytelling without robotic AI clichés.',
    tipBn: 'রোবোটিক ভাব ছাড়া মানুষের মতো স্বাভাবিক স্ক্রিপ্টের জন্য Claude সেরা।',
  },
  gemini: {
    title: 'How to Connect Google Gemini (Free Starter & Artwork)',
    bnTitle: 'গুগল জেমিনি কানেক্ট গাইড — ফ্রি স্ক্রিপ্ট ও আর্টওয়ার্ক',
    badge: 'FREE WRITER & ART AI',
    portalUrl: 'https://aistudio.google.com/apikey',
    portalLabel: 'Google AI Studio',
    kpi: {
      roleEn: 'Free Scripts + AI Art',
      roleBn: 'ফ্রি স্ক্রিপ্ট + AI আর্ট',
      needEn: 'Best Free Option',
      needBn: 'সেরা ফ্রি শুরু',
      costEn: 'Free Tier Available',
      costBn: 'ফ্রি টিয়ার আছে',
      flowEn: ['Topic / Scene Prompt', 'Gemini Flash + Imagen', 'Script & Scene Art'],
      flowBn: ['টপিক / সিন প্রম্পট', 'জেমিনি ফ্ল্যাশ + আর্ট', 'স্ক্রিপ্ট ও দৃশ্য'],
      tagsEn: ['Zero-Cost Testing', 'Fast Backup Writer', 'Optional AI Illustrations'],
      tagsBn: ['বিনা খরচে শুরু', 'দ্রুত ব্যাকআপ রাইটার', 'অপশনাল AI ইমেজ'],
    },
    steps: [
      {
        en: 'Open Google AI Studio API Keys page with your Google account.',
        bn: 'আপনার গুগল অ্যাকাউন্ট দিয়ে Google AI Studio API Keys পেজ ওপেন করুন।',
        path: 'Google AI Studio → Get API Key → Create API Key',
        linkUrl: 'https://aistudio.google.com/apikey',
        linkLabelEn: 'Get Free Gemini Key',
        linkLabelBn: 'ফ্রি Gemini Key নিন',
      },
      {
        en: 'Click "Create API Key", copy the key starting with "AIzaSy...", paste it here and click "Test".',
        bn: '"Create API Key"-তে ক্লিক করে কী কপি করুন, এখানে বসিয়ে "Test" চাপুন।',
      },
    ],
    tipEn: 'Best way to test full AI script writing & scene visuals right away without a credit card!',
    tipBn: 'কোনো কার্ড ছাড়াই সাথে সাথে AI স্ক্রিপ্ট ও ভিজুয়াল টেস্ট করার সেরা অপশন!',
  },
  openai: {
    title: 'How to Connect OpenAI GPT (All-Round Backup)',
    bnTitle: 'OpenAI GPT কানেক্ট গাইড — অলরাউন্ড বিকল্প',
    badge: 'ALL-ROUND BACKUP AI',
    portalUrl: 'https://platform.openai.com/api-keys',
    portalLabel: 'OpenAI Platform',
    kpi: {
      roleEn: 'Backup Writer, Voice & Art',
      roleBn: 'বিকল্প স্ক্রিপ্ট, ভয়েস ও আর্ট',
      needEn: 'Optional Backup',
      needBn: 'ঐচ্ছিক ব্যাকআপ',
      costEn: 'Pay-As-You-Go',
      costBn: 'ব্যবহার অনুযায়ী চার্জ',
      flowEn: ['Script / Audio / Art', 'OpenAI GPT + TTS', 'Multi-Purpose Fallback'],
      flowBn: ['স্ক্রিপ্ট / ভয়েস / ইমেজ', 'OpenAI GPT + TTS', 'বিকল্প আউটপুট'],
      tagsEn: ['Alternative Script Writer', 'OpenAI Natural Voice', 'Optional Image Gen'],
      tagsBn: ['বিকল্প স্ক্রিপ্ট রাইটার', 'OpenAI ভয়েস সাপোর্ট', 'ইমেজ জেনারেশন'],
    },
    steps: [
      {
        en: 'Open OpenAI Platform API Keys page and click "Create new secret key".',
        bn: 'OpenAI Platform-এ গিয়ে "Create new secret key" বাটনে ক্লিক করুন।',
        path: 'OpenAI Platform → Dashboard → API Keys',
        linkUrl: 'https://platform.openai.com/api-keys',
        linkLabelEn: 'Open OpenAI Keys',
        linkLabelBn: 'OpenAI Keys খুলুন',
      },
      {
        en: 'Copy the key starting with "sk-...", paste it here, and click "Test".',
        bn: '"sk-..." দিয়ে শুরু হওয়া কী-টি এখানে বসিয়ে "Test" চাপুন।',
      },
    ],
    tipEn: 'Only needed if you already have OpenAI credits and prefer GPT for scripts, voice, or images.',
    tipBn: 'আগে থেকে OpenAI ব্যালেন্স থাকলেই কেবল এটি দরকার; নাহলে Claude বা Gemini যথেষ্ট।',
  },
  elevenlabs: {
    title: 'How to Connect ElevenLabs Studio Voice',
    bnTitle: 'ElevenLabs স্টুডিও ভয়েস কানেক্ট গাইড',
    badge: 'PREMIUM VOICE UPGRADE',
    portalUrl: 'https://elevenlabs.io/app/settings/api-keys',
    portalLabel: 'Open ElevenLabs',
    kpi: {
      roleEn: 'Ultra-Realistic Voiceover',
      roleBn: 'প্রিমিয়াম হিউম্যান ভয়েস',
      needEn: 'Optional Upgrade',
      needBn: 'ঐচ্ছিক আপগ্রেড',
      costEn: 'Free Voice Built-In',
      costBn: 'ফ্রি ভয়েস বিল্ট-ইন আছে',
      flowEn: ['Finished Script', 'ElevenLabs Voice Clone', 'Studio Narration'],
      flowBn: ['তৈরি স্ক্রিপ্ট', 'ElevenLabs ভয়েস', 'স্টুডিও কোয়ালিটি অডিও'],
      tagsEn: ['Voice Cloning Ready', 'Emotion & Pacing', 'Optional (Free TTS Works)'],
      tagsBn: ['ভয়েস ক্লোন সাপোর্ট', 'ন্যাচারাল ইমোশন', 'ঐচ্ছিক (ফ্রি ভয়েস চালু আছে)'],
    },
    steps: [
      {
        en: 'Open ElevenLabs API Keys settings and click "Create API Key".',
        bn: 'ElevenLabs-এর API Keys পেজে গিয়ে নতুন API Key তৈরি করুন।',
        path: 'ElevenLabs → Profile → API Keys',
        linkUrl: 'https://elevenlabs.io/app/settings/api-keys',
        linkLabelEn: 'Open ElevenLabs Keys',
        linkLabelBn: 'ElevenLabs Keys খুলুন',
      },
      {
        en: 'Browse the ElevenLabs Voice Library, copy your favorite Voice ID, and paste both here.',
        bn: 'Voice Library থেকে পছন্দের ভয়েসের Voice ID কপি করে এখানে বসান।',
        linkUrl: 'https://elevenlabs.io/app/voice-library',
        linkLabelEn: 'Browse Voice Library',
        linkLabelBn: 'Voice Library দেখুন',
      },
      {
        en: 'Click "Test" to see your remaining character quota.',
        bn: 'এবার "Test" চাপলেই আপনার ব্যালেন্স দেখাবে।',
      },
    ],
    tipEn: '100% Optional! Your studio already includes crisp free English & বাংলা voices out of the box.',
    tipBn: 'এটি সম্পূর্ণ ঐচ্ছিক! আমাদের স্টুডিওতে বাংলা ও ইংরেজি ফ্রি ভয়েস আগে থেকেই চালু আছে।',
  },
};

interface Props {
  provider: GuideProviderId | null;
  langUI: 'en' | 'bn';
  onClose: () => void;
}

export const ConnectionGuideModal: React.FC<Props> = ({ provider, langUI, onClose }) => {
  const swal = useSwal();
  if (!provider) return null;
  const g = GUIDES[provider];
  const kpi = g.kpi;
  const flow = langUI === 'bn' ? kpi.flowBn : kpi.flowEn;
  const tags = langUI === 'bn' ? kpi.tagsBn : kpi.tagsEn;

  const handleCopy = (text: string) => {
    navigator.clipboard?.writeText(text);
    swal.toast(langUI === 'bn' ? 'কপি করা হয়েছে ✓' : 'Copied to clipboard ✓', 'info');
  };

  return (
    <DetailModal
      open={!!provider}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      badge={g.badge}
      title={langUI === 'bn' ? g.bnTitle : g.title}
      footer={
        <>
          <a
            href={g.portalUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:border-[#C8FF00]/60"
          >
            {g.portalLabel} <ExternalLink className="h-3.5 w-3.5 text-[#C8FF00]" />
          </a>
          <button
            onClick={onClose}
            className="glow-lime rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer"
          >
            {langUI === 'bn' ? 'বুঝেছি ✓' : 'Got It ✓'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {/* === TOP VISUAL KPI ROLE CARDS === */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <Layers className="h-3.5 w-3.5 text-[#C8FF00]" />
              {langUI === 'bn' ? 'মূল কাজ' : 'Best Used For'}
            </div>
            <div className="mt-1 text-xs font-extrabold text-white">
              {langUI === 'bn' ? kpi.roleBn : kpi.roleEn}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-sky-400" />
              {langUI === 'bn' ? 'প্রয়োজনীয়তা' : 'Priority'}
            </div>
            <div className="mt-1 text-xs font-extrabold text-sky-400">
              {langUI === 'bn' ? kpi.needBn : kpi.needEn}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <Coins className="h-3.5 w-3.5 text-emerald-400" />
              {langUI === 'bn' ? 'খরচ / প্ল্যান' : 'Cost / Plan'}
            </div>
            <div className="mt-1 text-xs font-extrabold text-emerald-400">
              {langUI === 'bn' ? kpi.costBn : kpi.costEn}
            </div>
          </div>
        </div>

        {/* === VISUAL WORKFLOW STRIP (WHERE THIS MODEL/CHANNEL FITS) === */}
        <div className="rounded-2xl border border-[#C8FF00]/25 bg-[#0A0D14] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <Workflow className="h-3 w-3 text-[#C8FF00]" />
              {langUI === 'bn' ? 'আপনার স্টুডিওতে যেভাবে কাজ করে' : 'How It Works In Your Studio'}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex-1 min-w-[110px] rounded-xl border border-slate-800 bg-[#10141F] px-3 py-2 text-center text-[11px] font-semibold text-slate-300">
              {flow[0]}
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[#C8FF00]" />
            <div className="flex-1 min-w-[130px] rounded-xl border border-[#C8FF00]/50 bg-[#C8FF00]/12 px-3 py-2 text-center text-[11px] font-extrabold text-[#C8FF00]">
              {flow[1]}
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[#C8FF00]" />
            <div className="flex-1 min-w-[110px] rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-center text-[11px] font-bold text-emerald-400">
              {flow[2]}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {tags.map((tag, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-1 rounded-full border border-slate-800 bg-[#10141F] px-2.5 py-0.5 text-[10px] font-semibold text-slate-300"
              >
                <CheckCircle2 className="h-2.5 w-2.5 text-emerald-400" />
                {tag}
              </span>
            ))}
          </div>
        </div>

        {/* === STEP-BY-STEP GUIDE === */}
        <div className="space-y-2.5">
          {g.steps.map((st, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-3.5 space-y-2.5"
            >
              <div className="flex items-start gap-3 text-xs leading-relaxed text-slate-200">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#C8FF00] font-mono text-[11px] font-black text-slate-950">
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1 space-y-1.5 pt-0.5">
                  <p className="font-medium text-white">{langUI === 'bn' ? st.bn : st.en}</p>

                  {st.path && (
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#10141F] px-2.5 py-1 font-mono text-[10px] font-semibold text-slate-400">
                      <MapPin className="h-3 w-3 shrink-0 text-[#C8FF00]" />
                      <span>{st.path}</span>
                    </div>
                  )}

                  {st.copyText && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#10141F] px-3 py-2">
                      <code className="truncate font-mono text-[11px] text-[#C8FF00]">{st.copyText}</code>
                      <button
                        type="button"
                        onClick={() => handleCopy(st.copyText!)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#C8FF00]/15 px-2 py-1 text-[10px] font-bold text-[#C8FF00] hover:bg-[#C8FF00]/25 cursor-pointer"
                      >
                        <Copy className="h-3 w-3" /> {langUI === 'bn' ? 'কপি' : 'Copy'}
                      </button>
                    </div>
                  )}

                  {st.linkUrl && (
                    <div className="pt-0.5">
                      <a
                        href={st.linkUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#C8FF00]/45 bg-[#C8FF00]/12 px-3 py-1.5 text-[11px] font-bold text-[#C8FF00] transition hover:bg-[#C8FF00]/20"
                      >
                        <span>{langUI === 'bn' ? st.linkLabelBn || st.linkLabelEn : st.linkLabelEn}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{langUI === 'bn' ? g.tipBn : g.tipEn}</span>
        </div>
      </div>
    </DetailModal>
  );
};

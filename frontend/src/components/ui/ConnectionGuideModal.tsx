import React from 'react';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import { DetailModal } from './DetailModal';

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

interface GuideContent {
  title: string;
  bnTitle: string;
  badge: string;
  portalUrl: string;
  portalLabel: string;
  stepsEn: string[];
  stepsBn: string[];
  tipEn: string;
  tipBn: string;
}

const GUIDES: Record<GuideProviderId, GuideContent> = {
  facebook: {
    title: 'How to Connect Facebook Page Reels',
    bnTitle: 'ফেসবুক পেজ রিলস কানেক্ট করার গাইড',
    badge: 'FACEBOOK REELS SETUP',
    portalUrl: 'https://developers.facebook.com/apps/',
    portalLabel: 'Open Meta for Developers',
    stepsEn: [
      'Open Meta for Developers and create a Business App (or select your existing app).',
      'Open Graph API Explorer → choose your App and select "Get Page Access Token".',
      'Grant permissions: pages_show_list, pages_read_engagement, pages_manage_posts, and publish_video.',
      'Copy your Facebook Page ID (found in Facebook Page → About → Page Transparency / ID) and paste both Page ID & Token here.',
      'Click "Test" — you will immediately see your connected Facebook Page Name ✓',
    ],
    stepsBn: [
      'Meta for Developers-এ গিয়ে একটি Business App তৈরি করুন (অথবা আগের অ্যাপ সিলেক্ট করুন)।',
      'Graph API Explorer ওপেন করে আপনার অ্যাপ বেছে নিন এবং "Get Page Access Token"-এ ক্লিক করুন।',
      'পারমিশন দিন: pages_show_list, pages_read_engagement, pages_manage_posts এবং publish_video।',
      'আপনার Facebook Page → About থেকে Page ID এবং তৈরি হওয়া Page Access Token এখানে পেস্ট করুন।',
      'এবার "Test" বাটনে ক্লিক করুন — সাথে সাথে আপনার ফেসবুক পেজের নাম দেখাবে ✓',
    ],
    tipEn: 'Facebook Reels API works on Facebook Pages (not personal profiles). Use a Long-Lived Page Token so it never expires.',
    tipBn: 'ফেসবুক অটো-পোস্ট শুধু Facebook Page-এ কাজ করে (ব্যক্তিগত প্রোফাইলে নয়)। দীর্ঘমেয়াদি Long-Lived Page Token ব্যবহার করুন।',
  },
  instagram: {
    title: 'How to Connect Instagram Reels & Safe Auto-DM',
    bnTitle: 'ইনস্টাগ্রাম রিলস ও সেফ অটো-DM কানেক্ট গাইড',
    badge: 'INSTAGRAM SETUP',
    portalUrl: 'https://developers.facebook.com/tools/explorer/',
    portalLabel: 'Open Meta Graph Explorer',
    stepsEn: [
      'Make sure your Instagram account is switched to a Business or Creator account and linked to a Facebook Page.',
      'In Meta Graph Explorer, request permissions: instagram_basic, instagram_content_publish, pages_show_list.',
      'Query me/accounts?fields=instagram_business_account to get your numeric Instagram Business Account ID.',
      'Paste the Account ID and Access Token here, then click "Test" to verify your @username.',
      '(Optional) For 100% safe keyword Auto-DM, sign up on ManyChat.com → Settings → API → paste ManyChat Key.',
    ],
    stepsBn: [
      'আপনার ইনস্টাগ্রাম অ্যাকাউন্টটি Business/Creator মোডে রাখুন এবং একটি ফেসবুক পেজের সাথে লিংক করুন।',
      'Meta Graph Explorer থেকে instagram_basic এবং instagram_content_publish পারমিশন নিয়ে টোকেন তৈরি করুন।',
      'আপনার Instagram Business Account ID এবং Access Token এখানে পেস্ট করে "Test" বাটনে ক্লিক করুন।',
      '(ঐচ্ছিক) নিরাপদ অটো-DM এর জন্য ManyChat.com → Settings → API থেকে কী এনে বসান।',
    ],
    tipEn: 'Always use ManyChat for keyword Auto-DM so Instagram never flags your account for spam.',
    tipBn: 'অটো-DM এর জন্য সবসময় Meta-অনুমোদিত ManyChat ব্যবহার করলে অ্যাকাউন্ট ১০০% নিরাপদ থাকে।',
  },
  youtube: {
    title: 'How to Connect YouTube Shorts',
    bnTitle: 'ইউটিউব শর্টস কানেক্ট করার গাইড',
    badge: 'YOUTUBE SETUP',
    portalUrl: 'https://console.cloud.google.com/apis/library/youtube.googleapis.com',
    portalLabel: 'Open Google Cloud Console',
    stepsEn: [
      'Open Google Cloud Console and create (or select) a free project.',
      'Search for "YouTube Data API v3" in the API Library and click Enable.',
      'Go to Credentials → Create Credentials → API Key.',
      'Copy the key starting with "AIzaSy..." and paste it here, then click "Test".',
    ],
    stepsBn: [
      'Google Cloud Console ওপেন করে একটি ফ্রি প্রজেক্ট তৈরি করুন।',
      'API Library থেকে "YouTube Data API v3" খুঁজে Enable করুন।',
      'বাম মেনুর Credentials → Create Credentials → API Key-তে ক্লিক করুন।',
      '"AIzaSy..." দিয়ে শুরু হওয়া কী-টি এখানে পেস্ট করে "Test" চাপুন।',
    ],
    tipEn: 'YouTube Data API v3 is completely free within standard daily quotas (plenty for daily trend scanning & uploads).',
    tipBn: 'YouTube Data API v3 সাধারণ ডেইলি কোটার মধ্যে সম্পূর্ণ ফ্রি!',
  },
  tiktok: {
    title: 'How to Connect TikTok',
    bnTitle: 'টিকটক কানেক্ট করার গাইড',
    badge: 'TIKTOK SETUP',
    portalUrl: 'https://developers.tiktok.com/apps/',
    portalLabel: 'Open TikTok Developers',
    stepsEn: [
      'Open TikTok for Developers and create a new app.',
      'Add the "Content Posting API" product and enable video.publish / video.upload scopes.',
      'Generate your Creator OAuth Access Token and paste it here, then click "Test".',
    ],
    stepsBn: [
      'TikTok for Developers-এ লগইন করে একটি নতুন অ্যাপ তৈরি করুন।',
      'অ্যাপের ভেতরে "Content Posting API" যোগ করুন এবং video.upload / video.publish চালু করুন।',
      'আপনার Access Token কপি করে এখানে পেস্ট করুন এবং "Test" বাটনে ক্লিক করুন।',
    ],
    tipEn: 'Until TikTok approves your app audit, videos upload safely as Private Drafts ready to publish in 1 tap on your phone.',
    tipBn: 'টিকটক অডিট অ্যাপ্রুভ না হওয়া পর্যন্ত ভিডিওগুলো নিরাপদে প্রাইভেট ড্রাফট হিসেবে আপলোড হয়।',
  },
  telegram: {
    title: 'How to Connect Telegram (1-Tap Approval + Direct Video Upload)',
    bnTitle: 'টেলিগ্রাম বট কানেক্ট গাইড (অ্যাপ্রুভাল + ডাইরেক্ট ভিডিও আপলোড)',
    badge: 'TELEGRAM SETUP',
    portalUrl: 'https://t.me/BotFather',
    portalLabel: 'Open @BotFather on Telegram',
    stepsEn: [
      'Open Telegram, search for @BotFather, and send the message: /newbot',
      'Give your bot a name and username (ending in "bot"). Copy the Bot Token @BotFather sends you.',
      'Open your new bot in Telegram and click "Start" (very important so the bot can message you!).',
      'Search for @userinfobot on Telegram and send /start to get your numeric Chat ID.',
      'Paste both Bot Token and Chat ID here, click "Test", and now you can approve reels OR send any video directly to your bot to schedule it!',
    ],
    stepsBn: [
      'টেলিগ্রামে @BotFather খুঁজে /newbot লিখে পাঠান।',
      'বটের নাম ও ইউজারনেম দিলে @BotFather আপনাকে একটি Bot Token দেবে—সেটি কপি করুন।',
      'আপনার নতুন বটটি ওপেন করে অবশ্যই "Start" বাটনে ক্লিক করুন।',
      'এবার টেলিগ্রামে @userinfobot-এ গিয়ে /start লিখলে আপনার Chat ID পেয়ে যাবেন।',
      'দুটোই এখানে পেস্ট করে "Test" করুন। এখন বট আপনাকে রিল পাঠাবে এবং আপনিও সরাসরি ভিডিও পাঠিয়ে শিডিউল করতে পারবেন!',
    ],
    tipEn: '100% Free forever! Works for BOTH Mode 1 (1-Tap Approve) and Mode 2 (Direct Video Upload from phone).',
    tipBn: 'টেলিগ্রাম বট ১০০% ফ্রি! এটি দিয়ে ১-ট্যাপ অ্যাপ্রুভাল এবং মোবাইল থেকে সরাসরি ভিডিও আপলোড—দুটোই করা যাবে।',
  },
  postiz: {
    title: 'How to Connect Postiz (All-in-One Multi-Channel Publisher)',
    bnTitle: 'Postiz কানেক্ট করার গাইড (এক ক্লিকে সব চ্যানেলে পোস্ট)',
    badge: 'ALL-IN-ONE SCHEDULER',
    portalUrl: 'https://postiz.com/',
    portalLabel: 'Open Postiz',
    stepsEn: [
      'Create an account on Postiz (or self-host Postiz free) and connect Instagram, Facebook, TikTok & YouTube inside Postiz.',
      'Go to Postiz Settings → Public API → copy your API Key.',
      'Paste the key here and click "Test" — now 1 click schedules everywhere without setting up separate social apps!',
    ],
    stepsBn: [
      'Postiz-এ অ্যাকাউন্ট খুলে ভেতরে আপনার Instagram, Facebook, TikTok ও YouTube কানেক্ট করুন।',
      'Postiz Settings → Public API থেকে API Key কপি করুন।',
      'এখানে পেস্ট করে "Test" করুন — আলাদা আলাদা অ্যাপ সেটআপ ছাড়াই সব চ্যানেলে একসাথে পোস্ট হবে!',
    ],
    tipEn: 'Easiest option for non-technical users: connect all 4 social platforms once inside Postiz.',
    tipBn: 'সবচেয়ে সহজ উপায়: একবার Postiz-এ সব সোশ্যাল অ্যাকাউন্ট কানেক্ট করলেই কাজ শেষ!',
  },
  claude: {
    title: 'How to Connect Claude (Recommended AI Writer)',
    bnTitle: 'ক্লড (Claude) কানেক্ট করার গাইড',
    badge: 'CLAUDE WRITER',
    portalUrl: 'https://console.anthropic.com/settings/keys',
    portalLabel: 'Open Anthropic Console',
    stepsEn: [
      'Sign in at console.anthropic.com and add a small billing credit ($5 lasts hundreds of reels).',
      'Go to API Keys → Create Key, copy the key starting with "sk-ant-...".',
      'Paste it here and click "Test".',
    ],
    stepsBn: [
      'console.anthropic.com-এ সাইন ইন করে সামান্য ক্রেডিট যোগ করুন ($৫ দিয়ে শত শত রিল বানানো যায়)।',
      'API Keys → Create Key থেকে "sk-ant-..." কী-টি কপি করুন।',
      'এখানে পেস্ট করে "Test" বাটনে ক্লিক করুন।',
    ],
    tipEn: 'Claude writes the most natural, high-retention hooks and scripts in both English and বাংলা.',
    tipBn: 'বাংলা এবং ইংরেজি—উভয় ভাষায় সবচেয়ে ন্যাচারাল স্ক্রিপ্টের জন্য Claude সেরা।',
  },
  gemini: {
    title: 'How to Connect Google Gemini',
    bnTitle: 'গুগল জেমিনি কানেক্ট করার গাইড',
    badge: 'GEMINI AI',
    portalUrl: 'https://aistudio.google.com/apikey',
    portalLabel: 'Open Google AI Studio',
    stepsEn: [
      'Sign in to Google AI Studio (aistudio.google.com/apikey).',
      'Click "Create API Key" and copy the key starting with "AIzaSy...".',
      'Paste it here and click "Test".',
    ],
    stepsBn: [
      'Google AI Studio (aistudio.google.com/apikey)-এ লগইন করুন।',
      '"Create API Key"-তে ক্লিক করে কী-টি কপি করুন।',
      'এখানে পেস্ট করে "Test" বাটনে ক্লিক করুন।',
    ],
    tipEn: 'Google AI Studio offers a generous free tier for testing scripts and visuals!',
    tipBn: 'শুরুতে টেস্ট করার জন্য Google AI Studio-র ফ্রি টিয়ার ব্যবহার করতে পারেন।',
  },
  openai: {
    title: 'How to Connect OpenAI',
    bnTitle: 'OpenAI কানেক্ট করার গাইড',
    badge: 'OPENAI SETUP',
    portalUrl: 'https://platform.openai.com/api-keys',
    portalLabel: 'Open OpenAI Platform',
    stepsEn: [
      'Log in at platform.openai.com and open API Keys.',
      'Click "Create new secret key", copy the key starting with "sk-...", and paste it here.',
      'Click "Test" to confirm connection.',
    ],
    stepsBn: [
      'platform.openai.com-এ লগইন করে API Keys পেজে যান।',
      '"Create new secret key" থেকে কী তৈরি করে এখানে পেস্ট করুন এবং "Test" করুন।',
    ],
    tipEn: 'Can be used as backup script writer, voiceover, or AI image generator.',
    tipBn: 'ব্যাকআপ রাইটার, ভয়েস অথবা AI ইমেজ জেনারেটর হিসেবে ব্যবহার করতে পারবেন।',
  },
  elevenlabs: {
    title: 'How to Connect ElevenLabs Studio Voice',
    bnTitle: 'ElevenLabs স্টুডিও ভয়েস কানেক্ট গাইড',
    badge: 'VOICE UPGRADE',
    portalUrl: 'https://elevenlabs.io/app/settings/api-keys',
    portalLabel: 'Open ElevenLabs',
    stepsEn: [
      'Sign in to ElevenLabs.io and open Profile → API Keys.',
      'Create a key and copy it here, plus copy your favorite Voice ID from the Voices library.',
      'Click "Test" to verify remaining character balance.',
    ],
    stepsBn: [
      'ElevenLabs.io-তে লগইন করে Profile → API Keys থেকে কী তৈরি করুন।',
      'কী ও পছন্দের Voice ID এখানে বসিয়ে "Test" বাটনে ক্লিক করুন।',
    ],
    tipEn: 'Optional! Our built-in free voice engine already creates crisp English & বাংলা voiceovers.',
    tipBn: 'এটি ঐচ্ছিক! আমাদের বিল্ট-ইন ফ্রি ভয়েস দিয়েই বাংলা ও ইংরেজি ভয়েসওভার তৈরি হয়।',
  },
};

interface Props {
  provider: GuideProviderId | null;
  langUI: 'en' | 'bn';
  onClose: () => void;
}

export const ConnectionGuideModal: React.FC<Props> = ({ provider, langUI, onClose }) => {
  if (!provider) return null;
  const g = GUIDES[provider];
  const steps = langUI === 'bn' ? g.stepsBn : g.stepsEn;

  return (
    <DetailModal
      open={!!provider}
      onClose={onClose}
      maxWidthClass="max-w-xl"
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
        <div className="space-y-2.5">
          {steps.map((st, idx) => (
            <div
              key={idx}
              className="flex items-start gap-3 rounded-xl border border-slate-800 bg-[#0A0D14] p-3.5 text-xs leading-relaxed text-slate-200"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#C8FF00] font-mono text-[11px] font-black text-slate-950">
                {idx + 1}
              </span>
              <span className="pt-0.5">{st}</span>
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

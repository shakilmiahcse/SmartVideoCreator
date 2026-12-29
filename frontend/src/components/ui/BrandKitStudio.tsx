import React, { useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Building2,
  CheckCircle2,
  Globe,
  Hash,
  HeartHandshake,
  Image as ImageIcon,
  Loader2,
  Mail,
  MapPin,
  Megaphone,
  Phone,
  Sliders,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { api } from '../../api';
import { useSwal } from './SweetAlert';

interface Props {
  form: Record<string, string>;
  langUI: 'en' | 'bn';
  onChange: (key: string, value: string) => void;
  onLogoSaved?: () => void;
}

const ACCENT_PRESETS = ['#C8FF00', '#38BDF8', '#A855F7', '#FB7185', '#F59E0B', '#10B981'];

const STRATEGY_MODES: Array<{
  id: string;
  titleEn: string;
  titleBn: string;
  ratio: number;
  descEn: string;
  descBn: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'customer_first',
    titleEn: 'Customer-First · Business-Second',
    titleBn: 'কাস্টমার ফার্স্ট · বিজনেস সেকেন্ড',
    ratio: 90,
    descEn: '90% practical value so viewers discover & trust you organically — zero pushy sales pitch.',
    descBn: '৯০% কাস্টমার ভ্যালু ও সমাধান, কোনো সেলস-পিচ নয় — ভিউয়ার্স নিজেরাই আপনাকে খুঁজে নেবে।',
    icon: HeartHandshake,
  },
  {
    id: 'educational_authority',
    titleEn: 'Pure Value & Education',
    titleBn: 'শতভাগ শিক্ষামূলক ও অরগানিক',
    ratio: 100,
    descEn: '100% educational insights, storytelling, or creator content with zero brand promo.',
    descBn: '১০০% ইনসাইট, স্টোরিটেলিং ও টিপস — পার্সোনাল বা মিডিয়া চ্যানেলের জন্য আদর্শ।',
    icon: BookOpen,
  },
  {
    id: 'case_study_proof',
    titleEn: 'Case-Study & Value Proof',
    titleBn: 'কেস-স্টাডি ও বাস্তব প্রুফ',
    ratio: 80,
    descEn: 'Show real customer/org problems solved with measurable results — proof speaks.',
    descBn: 'কাস্টমার বা প্রতিষ্ঠানের বাস্তব সমস্যা কীভাবে সমাধান হলো তা গল্পের মতো দেখান।',
    icon: Award,
  },
  {
    id: 'direct_offer',
    titleEn: 'Product / Service Spotlight',
    titleBn: 'সার্ভিস বা অফার স্পটলাইট',
    ratio: 65,
    descEn: 'Balanced campaign format for launches & announcements with clear contact CTA.',
    descBn: 'নতুন লঞ্চ বা সার্ভিস অ্যানাউন্সমেন্টের জন্য কন্টাক্ট ও CTA সহ ব্যালান্সড ফরম্যাট।',
    icon: Megaphone,
  },
  {
    id: 'custom',
    titleEn: 'Custom Strategy',
    titleBn: 'কাস্টম স্ট্র্যাটেজি',
    ratio: 85,
    descEn: 'Set your exact Value-to-Brand ratio and custom positioning below.',
    descBn: 'নিজের পছন্দমতো ভ্যালু রেশিও ও পজিশনিং নিয়ম সেট করুন।',
    icon: Sliders,
  },
];

export const BrandKitStudio: React.FC<Props> = ({ form, langUI, onChange, onLogoSaved }) => {
  const swal = useSwal();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [applyingPreset, setApplyingPreset] = useState<string | null>(null);

  const handleApplyPreset = async (presetId: string, label: string) => {
    const ok = await swal.confirm({
      title: langUI === 'bn' ? `"${label}" ব্র্যান্ড প্রোফাইল লোড করবেন?` : `Apply "${label}" Brand Profile?`,
      text:
        langUI === 'bn'
          ? 'এতে ব্র্যান্ডের নাম, স্লোগান, কন্টাক্ট, ঠিকানা, নলেজ সোর্স ও কাস্টমার-ফার্স্ট স্ট্র্যাটেজি অটো-ফিল হবে (আপনি পরে যেকোনো কিছু বদলাতে পারবেন)।'
          : 'Auto-fills brand name, slogan, contact info, address, knowledge sources & Customer-First strategy (100% editable anytime).',
      variant: 'question',
      confirmText: langUI === 'bn' ? 'হ্যাঁ, লোড করুন' : 'Apply Profile',
    });
    if (!ok) return;
    setApplyingPreset(presetId);
    try {
      const res = await api.applyBrandPreset(presetId, true);
      swal.toast(
        langUI === 'bn'
          ? `${label} প্রোফাইল সেট হয়েছে (+${res.added_topics} টপিক, +${res.added_hooks} হুক)`
          : `${label} profile applied (+${res.added_topics} topics, +${res.added_hooks} hooks)`,
        'success'
      );
      onLogoSaved?.();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Failed to apply preset', 'danger');
    } finally {
      setApplyingPreset(null);
    }
  };

  const logoPath = form.brand_logo_path || '';
  const logoPos = form.brand_logo_position || 'top_left';
  const logoOpacity = Math.max(0.3, Math.min(1, parseFloat(form.brand_logo_opacity || '0.92') || 0.92));
  const accent = form.accent_color || '#C8FF00';
  const strategyMode = form.content_strategy_mode || 'customer_first';
  const valueRatio = Math.max(50, Math.min(100, parseInt(form.value_ratio_pct || '90', 10) || 90));
  const brandPullRatio = 100 - valueRatio;
  const showOutro = (form.show_brand_outro || 'true') === 'true';

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await api.uploadBrandLogo(file);
      onChange('brand_logo_path', res.brand_logo_path);
      swal.toast(langUI === 'bn' ? 'ব্র্যান্ড লোগো আপলোড হয়েছে' : 'Brand logo uploaded', 'success');
      onLogoSaved?.();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Logo upload failed', 'danger');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleDeleteLogo = async () => {
    try {
      await api.deleteBrandLogo();
      onChange('brand_logo_path', '');
      swal.toast(langUI === 'bn' ? 'লোগো রিমুভ হয়েছে' : 'Brand logo removed', 'info');
      onLogoSaved?.();
    } catch (err) {
      swal.toast(err instanceof Error ? err.message : 'Remove failed', 'danger');
    }
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#10141F] overflow-hidden shadow-sm">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#C8FF00]/15 text-[#C8FF00]">
            <Building2 className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-white">
              {langUI === 'bn'
                ? 'ব্র্যান্ড কিট, কন্টাক্ট ও ডায়নামিক কন্টেন্ট স্ট্র্যাটেজি'
                : 'Brand Kit, Contact Directory & Dynamic Content Strategy'}
            </h2>
            <p className="text-[11px] text-slate-400">
              {langUI === 'bn'
                ? 'লোগো, স্লোগান, ঠিকানা ও কন্টাক্ট কনফিগার করুন — আর কাস্টমার-ফার্স্ট বা যেকোনো কন্টেন্ট স্ট্র্যাটেজি ডায়নামিকভাবে সেট করুন।'
                : 'Configure logo, slogan, contact & address — and dynamically switch between Customer-First value or any content strategy.'}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-[10px] font-extrabold text-emerald-400">
          <CheckCircle2 className="h-3 w-3" />
          {valueRatio}% Value · {brandPullRatio}% Brand Pull
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 p-5 xl:grid-cols-12">
        {/* 1-Click Dynamic Brand Profile Loader (Editable & Switchable Anytime!) */}
        <div className="xl:col-span-12 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-3">
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-white">
              {langUI === 'bn'
                ? '১-ক্লিক ডায়নামিক ব্র্যান্ড প্রিসেট (যেকোনো সময় পরিবর্তনযোগ্য)'
                : '1-Click Dynamic Brand Profiles (Fully Editable Anytime)'}
            </div>
            <div className="text-[11px] text-slate-300">
              {langUI === 'bn'
                ? 'Mavic IT-এর সম্পূর্ণ তথ্য, ৬টি সফটওয়্যার স্যুইট, ঠিকানা ও কাস্টমার-ফার্স্ট টপিক ১ ক্লিকে লোড করুন — অথবা যেকোনো অন্য ব্র্যান্ডে বদলান।'
                : 'Load Mavic IT verified details, software suites, Dhaka address & Customer-First topics in 1 click — or switch to any other brand.'}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={!!applyingPreset}
              onClick={() => handleApplyPreset('mavic_it', 'Mavic IT (mavicit.com)')}
              className="glow-lime inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#C8FF00] px-3 text-[11px] font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
            >
              {applyingPreset === 'mavic_it' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Building2 className="h-3.5 w-3.5" />}
              Mavic IT (mavicit.com)
            </button>
            <button
              type="button"
              disabled={!!applyingPreset}
              onClick={() => handleApplyPreset('creator_edu', 'Creator / Education')}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-[#0A0D14] px-3 text-[11px] font-bold text-slate-200 hover:border-[#C8FF00]/60 cursor-pointer"
            >
              {applyingPreset === 'creator_edu' ? <Loader2 className="h-3 w-3 animate-spin" /> : <BookOpen className="h-3 w-3" />}
              Creator / Edu
            </button>
            <button
              type="button"
              disabled={!!applyingPreset}
              onClick={() => handleApplyPreset('blank_custom', 'Blank / Custom')}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-[#0A0D14] px-2.5 text-[11px] font-bold text-slate-400 hover:text-white cursor-pointer"
            >
              Custom Blank
            </button>
          </div>
        </div>

        {/* LEFT 8 COLS: Visual Controls */}
        <div className="space-y-5 xl:col-span-8">
          {/* SECTION 1: LOGO + IDENTITY + CONTACT */}
          <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Logo Upload Box */}
              <div className="flex items-center gap-3">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-700 bg-[#10141F] p-1.5">
                  {logoPath ? (
                    <img src={logoPath} alt="Brand logo" className="max-h-full max-w-full object-contain" />
                  ) : (
                    <ImageIcon className="h-6 w-6 text-slate-500" />
                  )}
                </div>
                <div>
                  <div className="text-xs font-extrabold text-white">
                    {langUI === 'bn' ? 'ব্র্যান্ড লোগো (PNG / Transparent)' : 'Brand Logo Watermark'}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleUploadLogo}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileRef.current?.click()}
                      className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#C8FF00] px-2.5 text-[11px] font-extrabold text-slate-950 hover:bg-[#d8ff40] cursor-pointer"
                    >
                      {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <UploadCloud className="h-3 w-3" />}
                      {logoPath ? (langUI === 'bn' ? 'বদলান' : 'Replace') : langUI === 'bn' ? 'লোগো আপলোড' : 'Upload Logo'}
                    </button>
                    {logoPath && (
                      <button
                        type="button"
                        onClick={handleDeleteLogo}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 text-[11px] font-bold text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Logo Position & Accent Swatches */}
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <div className="mb-1 text-[10px] font-bold uppercase text-slate-400">Logo Position</div>
                  <div className="flex gap-1">
                    {[
                      { id: 'top_left', label: 'Top-L' },
                      { id: 'top_right', label: 'Top-R' },
                      { id: 'bottom_right', label: 'Bot-R' },
                      { id: 'off', label: 'Off' },
                    ].map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => onChange('brand_logo_position', pos.id)}
                        className={`rounded-lg border px-2 py-1 text-[10px] font-bold cursor-pointer ${
                          logoPos === pos.id
                            ? 'border-[#C8FF00] bg-[#C8FF00]/15 text-[#C8FF00]'
                            : 'border-slate-800 bg-[#10141F] text-slate-400 hover:text-white'
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1 text-[10px] font-bold uppercase text-slate-400">Brand Color</div>
                  <div className="flex items-center gap-1.5">
                    {ACCENT_PRESETS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => onChange('accent_color', c)}
                        className={`h-6 w-6 rounded-full border-2 cursor-pointer transition ${
                          accent.toLowerCase() === c.toLowerCase() ? 'border-white scale-110' : 'border-transparent opacity-80'
                        }`}
                        style={{ backgroundColor: c }}
                        title={c}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Identity Inputs */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-300">
                  {langUI === 'bn' ? 'ব্র্যান্ড / প্রতিষ্ঠানের নাম' : 'Brand / Organization Name'}
                </label>
                <input
                  value={form.brand_name || ''}
                  onChange={(e) => onChange('brand_name', e.target.value)}
                  placeholder="e.g. AWC Bangladesh / Tech Spot"
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-300">
                  {langUI === 'bn' ? 'হ্যান্ডেল (Watermark)' : 'Brand Handle'}
                </label>
                <input
                  value={form.brand_handle || ''}
                  onChange={(e) => onChange('brand_handle', e.target.value)}
                  placeholder="@YOURBRAND"
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 font-mono text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-300">
                  {langUI === 'bn' ? 'স্লোগান / ট্যাগলাইন' : 'Brand Slogan / Tagline'}
                </label>
                <input
                  value={form.brand_slogan || ''}
                  onChange={(e) => onChange('brand_slogan', e.target.value)}
                  placeholder="e.g. Smart Value First. Growth Follows."
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
            </div>

            {/* Contact Information & Address */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 border-t border-slate-800/80 pt-3">
              <div>
                <label className="mb-1 inline-flex items-center gap-1 text-[11px] font-bold text-slate-300">
                  <Globe className="h-3 w-3 text-sky-400" />
                  <span>{langUI === 'bn' ? 'ওয়েবসাইট' : 'Website'}</span>
                </label>
                <input
                  value={form.brand_website || ''}
                  onChange={(e) => onChange('brand_website', e.target.value)}
                  placeholder="https://yourbrand.com"
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 inline-flex items-center gap-1 text-[11px] font-bold text-slate-300">
                  <Phone className="h-3 w-3 text-emerald-400" />
                  <span>{langUI === 'bn' ? 'ফোন / WhatsApp' : 'Phone / WhatsApp'}</span>
                </label>
                <input
                  value={form.brand_phone || ''}
                  onChange={(e) => onChange('brand_phone', e.target.value)}
                  placeholder="+880 1XXX-XXXXXX"
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 inline-flex items-center gap-1 text-[11px] font-bold text-slate-300">
                  <Mail className="h-3 w-3 text-amber-400" />
                  <span>{langUI === 'bn' ? 'ইমেইল' : 'Contact Email'}</span>
                </label>
                <input
                  value={form.brand_email || ''}
                  onChange={(e) => onChange('brand_email', e.target.value)}
                  placeholder="info@yourbrand.com"
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 inline-flex items-center gap-1 text-[11px] font-bold text-slate-300">
                  <MapPin className="h-3 w-3 text-rose-400" />
                  <span>{langUI === 'bn' ? 'অফিস ঠিকানা' : 'Address / Location'}</span>
                </label>
                <input
                  value={form.brand_address || ''}
                  onChange={(e) => onChange('brand_address', e.target.value)}
                  placeholder="Dhaka, Bangladesh"
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
            </div>

            {/* Fixed Hashtags + Smart Contact Usage Policy */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 inline-flex items-center gap-1 text-[11px] font-bold text-slate-300">
                  <Hash className="h-3 w-3 text-[#C8FF00]" />
                  <span>{langUI === 'bn' ? 'ফিক্সড ব্র্যান্ড হ্যাশট্যাগ' : 'Fixed Brand Hashtags'}</span>
                </label>
                <input
                  value={form.brand_hashtags || ''}
                  onChange={(e) => onChange('brand_hashtags', e.target.value)}
                  placeholder="#YourBrand #ValueFirst"
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-300">
                  {langUI === 'bn' ? 'কন্টেন্টে কন্টাক্ট ব্যবহারের নিয়ম' : 'Contact Info Usage Policy'}
                </label>
                <select
                  value={form.include_contact_in_caption || 'when_relevant'}
                  onChange={(e) => onChange('include_contact_in_caption', e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white"
                >
                  <option value="when_relevant">
                    {langUI === 'bn' ? 'প্রয়োজন হলেই ব্যবহার করুন (রেকমেন্ডেড)' : 'Only When Naturally Relevant (Rec)'}
                  </option>
                  <option value="always">
                    {langUI === 'bn' ? 'প্রতিটি ক্যাপশনের নিচে যুক্ত করুন' : 'Always Append in Caption Footer'}
                  </option>
                  <option value="never">
                    {langUI === 'bn' ? 'ক্যাপশনে দিবেন না (শুধু রেফারেন্স)' : 'Never in Caption (Reference Only)'}
                  </option>
                </select>
              </div>
              <label className="flex items-center justify-between self-end rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-slate-200 cursor-pointer h-[34px]">
                <span className="truncate">{langUI === 'bn' ? 'কভার/শেষে স্লোগান দেখান' : 'Show Slogan on Cover/Outro'}</span>
                <input
                  type="checkbox"
                  checked={showOutro}
                  onChange={(e) => onChange('show_brand_outro', e.target.checked ? 'true' : 'false')}
                  className="h-4 w-4 accent-[#C8FF00]"
                />
              </label>
            </div>
          </div>

          {/* SECTION 2: DYNAMIC CONTENT STRATEGY (CUSTOMER-FIRST, BUSINESS-SECOND & CONFIGURABLE) */}
          <div className="rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-white">
                {langUI === 'bn'
                  ? 'ডায়নামিক কন্টেন্ট স্ট্র্যাটেজি (যেকোনো ব্র্যান্ড বা চ্যানেলের জন্য পরিবর্তনযোগ্য)'
                  : 'Dynamic Content Strategy (Switchable for Any Brand or Non-Business Channel)'}
              </div>
              <span className="rounded-md bg-[#C8FF00]/15 px-2 py-0.5 font-mono text-[10px] font-extrabold text-[#C8FF00]">
                ORGANIC PULL ENGINE
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {STRATEGY_MODES.map((m) => {
                const Icon = m.icon;
                const active = strategyMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onChange('content_strategy_mode', m.id);
                      if (m.id !== 'custom') onChange('value_ratio_pct', String(m.ratio));
                    }}
                    className={`flex flex-col justify-between rounded-xl border p-2.5 text-left transition cursor-pointer ${
                      active
                        ? 'border-[#C8FF00] bg-[#C8FF00]/12'
                        : 'border-slate-800 bg-[#10141F] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Icon className={`h-4 w-4 ${active ? 'text-[#C8FF00]' : 'text-slate-400'}`} />
                      <span className="font-mono text-[9.5px] font-extrabold text-emerald-400">{m.ratio}%</span>
                    </div>
                    <div className="mt-2 text-[11px] font-extrabold leading-tight text-white">
                      {langUI === 'bn' ? m.titleBn : m.titleEn}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Visual Value vs Brand-Pull Ratio Slider */}
            <div className="rounded-xl border border-slate-800 bg-[#080B12] p-3 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-emerald-400">
                  {langUI === 'bn' ? `কাস্টমার ভ্যালু: ${valueRatio}%` : `Audience Value: ${valueRatio}%`}
                </span>
                <span className="text-sky-400">
                  {langUI === 'bn' ? `সফট ব্র্যান্ড পুল: ${brandPullRatio}%` : `Soft Brand Pull: ${brandPullRatio}%`}
                </span>
              </div>
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div className="h-full bg-emerald-400 transition-all" style={{ width: `${valueRatio}%` }} />
                <div className="h-full bg-sky-400 transition-all" style={{ width: `${brandPullRatio}%` }} />
              </div>
              <input
                type="range"
                min={50}
                max={100}
                step={5}
                value={valueRatio}
                onChange={(e) => onChange('value_ratio_pct', e.target.value)}
                className="w-full accent-[#C8FF00] cursor-pointer"
              />
            </div>

            {/* Pain Points & Value Added Inputs */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-300">
                  {langUI === 'bn' ? 'কাস্টমার / প্রতিষ্ঠানের মূল সমস্যা (Pain Points)' : 'Customer / Organization Pain Points'}
                </label>
                <textarea
                  rows={2}
                  value={form.customer_pain_points || ''}
                  onChange={(e) => onChange('customer_pain_points', e.target.value)}
                  placeholder="What real problems does your audience struggle with?"
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-300">
                  {langUI === 'bn' ? 'আমাদের কন্টেন্ট কীভাবে ভ্যালু এড করবে (সেলস পিচ নয়)' : 'How We Add Value (Pull, Not Sales Pitch)'}
                </label>
                <textarea
                  rows={2}
                  value={form.brand_value_promise || ''}
                  onChange={(e) => onChange('brand_value_promise', e.target.value)}
                  placeholder="How does your guidance/service help them win so they seek you out?"
                  className="w-full rounded-xl border border-slate-800 bg-[#080B12] px-3 py-2 text-xs text-white focus:border-[#C8FF00] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT 4 COLS: LIVE 9:16 BRAND KIT VISUAL PREVIEW */}
        <div className="xl:col-span-4 flex flex-col items-center justify-center rounded-2xl border border-slate-800 bg-[#0A0D14] p-4 space-y-3">
          <div className="flex w-full items-center justify-between text-[11px]">
            <span className="font-extrabold uppercase tracking-wider text-slate-400">
              {langUI === 'bn' ? 'লাইভ ৯:১৬ ব্র্যান্ড প্রিভিউ' : 'Live 9:16 Brand Preview'}
            </span>
            <span className="font-mono text-[10px] font-bold text-[#C8FF00]">1080×1920</span>
          </div>

          <div
            className="relative aspect-[9/16] w-full max-w-[235px] overflow-hidden rounded-[26px] border-4 border-slate-800 bg-[#0A0D14] p-3.5 flex flex-col justify-between shadow-2xl"
            style={{ boxShadow: `0 18px 40px -16px ${accent}33` }}
          >
            {/* Dynamic Brand Logo Overlay */}
            {logoPath && logoPos !== 'off' && (
              <div
                className={`absolute z-10 rounded-lg border border-white/15 bg-slate-950/80 px-2 py-1 backdrop-blur-sm ${
                  logoPos === 'top_right'
                    ? 'right-3 top-3'
                    : logoPos === 'bottom_right'
                    ? 'bottom-12 right-3'
                    : 'left-3 top-3'
                }`}
                style={{ opacity: logoOpacity }}
              >
                <img src={logoPath} alt="Logo preview" className="h-5 max-w-[72px] object-contain" />
              </div>
            )}

            {/* Top Handle */}
            <div className="flex items-center justify-end gap-1.5 pt-0.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: accent }} />
              <span className="font-mono text-[9px] font-extrabold text-slate-300 truncate max-w-[110px]">
                {(form.brand_handle || '@YOURBRAND').toUpperCase()}
              </span>
            </div>

            {/* Center Content Card Preview */}
            <div
              className="rounded-2xl border bg-[#111624] p-3 space-y-2.5 text-center"
              style={{ borderColor: `${accent}99` }}
            >
              <span
                className="inline-block rounded-full px-2.5 py-0.5 font-mono text-[8.5px] font-black uppercase text-slate-950"
                style={{ backgroundColor: accent }}
              >
                {valueRatio}% VALUE FIRST
              </span>
              <div className="text-xs font-black leading-snug text-white">
                {form.brand_name || 'Your Brand Studio'}
              </div>
              <div className="mx-auto flex h-12 w-full items-end justify-center gap-1.5 px-3">
                {[38, 56, 48, 100, 62].map((h, i) => (
                  <div
                    key={i}
                    className="w-3 rounded-t"
                    style={{
                      height: `${h}%`,
                      backgroundColor: i === 3 ? accent : '#334155',
                    }}
                  />
                ))}
              </div>
              {showOutro && (
                <div className="text-[9.5px] font-bold leading-snug" style={{ color: accent }}>
                  {form.brand_slogan || 'Practical Value First. Growth Follows.'}
                </div>
              )}
            </div>

            {/* Bottom Contact / Outro Strip */}
            <div className="space-y-1 text-center pb-0.5">
              {showOutro && (form.brand_website || form.brand_phone) ? (
                <div className="truncate font-mono text-[8.5px] font-semibold text-slate-300">
                  {[
                    (form.brand_website || '').replace(/^https?:\/\//, ''),
                    form.brand_phone || '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              ) : (
                <div className="font-mono text-[8px] text-slate-500">VALUE-FIRST ORGANIC FRAME</div>
              )}
              {form.brand_address && (
                <div className="truncate text-[8px] text-slate-400">{form.brand_address}</div>
              )}
            </div>
          </div>

          <p className="text-center text-[10.5px] text-slate-400">
            {langUI === 'bn'
              ? 'ভিডিও ও কভারে আপনার লোগো, স্লোগান ও কালার এভাবেই বসবে (সেভ করতে উপরে Save চাপুন)।'
              : 'Live preview of how your logo, slogan & brand accent appear on covers & scenes.'}
          </p>
        </div>
      </div>
    </div>
  );
};

from __future__ import annotations

from typing import Dict

# Ordered canonical n8n-style pipeline nodes for every Reel workflow
PIPELINE_NODES = [
    {"key": "strategy_hook", "num": "01", "label": "Topic & Hook", "bn": "টপিক ও হুক", "agent": "Strategy Agent"},
    {"key": "script_agent", "num": "02", "label": "Script Writer", "bn": "স্ক্রিপ্ট রাইটার", "agent": "Script Agent"},
    {"key": "fact_check", "num": "03", "label": "Fact-Check QA", "bn": "ফ্যাক্ট-চেক QA", "agent": "Fact-Check Agent"},
    {"key": "voiceover_agent", "num": "04", "label": "Voice & Timing", "bn": "ভয়েস ও টাইমিং", "agent": "Voiceover Agent"},
    {"key": "visual_agent", "num": "05", "label": "Scene Visuals", "bn": "সিন ভিজুয়ালস", "agent": "Visual Agent"},
    {"key": "frame_check", "num": "06", "label": "Visual QA", "bn": "ভিজুয়াল QA", "agent": "Frame Check Agent"},
    {"key": "ffmpeg_render", "num": "07", "label": "Video & BGM", "bn": "ভিডিও ও মিউজিক", "agent": "FFmpeg Compositor"},
    {"key": "awaiting_approval", "num": "08", "label": "Approve & Post", "bn": "অ্যাপ্রুভ ও পোস্ট", "agent": "Telegram Approval"},
]

AGENT_TO_STEP_KEY = {n["agent"]: n["key"] for n in PIPELINE_NODES}
AGENT_TO_STEP_KEY.update(
    {
        "Publisher Agent": "awaiting_approval",
        "24/7 Auto-Publisher": "awaiting_approval",
        "Direct Upload": "awaiting_approval",
        "Direct Upload Scheduler": "awaiting_approval",
        "Quick Re-Render": "ffmpeg_render",
    }
)


def diagnose_error(error_text: str, failed_step: str = "") -> Dict[str, str]:
    """Maps raw technical errors into crystal-clear EN + বাংলা explanations & actionable fix steps."""
    low = (error_text or "").lower()

    if "401" in low or "invalid x-api-key" in low or "incorrect api key" in low or "api_key_invalid" in low or "unauthorized" in low:
        return {
            "category": "API Key Invalid",
            "title_en": "Invalid or Expired API Key",
            "title_bn": "API কী সঠিক নয় অথবা মেয়াদ শেষ",
            "fix_en": "Open Settings & Apps → verify your API key and click 'Test', or clear the key to use the built-in free engine.",
            "fix_bn": "Settings & Apps-এ গিয়ে আপনার API কী যাচাই করে 'Test' চাপুন, অথবা কী ফাঁকা রেখে ফ্রি বিল্ট-ইন ইঞ্জিন ব্যবহার করুন।",
            "fix_tab": "settings",
        }

    if "429" in low or "rate limit" in low or "quota" in low or "credit balance" in low or "insufficient" in low:
        return {
            "category": "Quota / Credits",
            "title_en": "API Quota or Credit Limit Reached",
            "title_bn": "API ক্রেডিট বা লিমিট শেষ হয়ে গেছে",
            "fix_en": "Top up credits on your AI provider, switch to Google Gemini (Free Tier) in Settings, or wait 1 minute and click Retry.",
            "fix_bn": "আপনার AI প্রোভাইডারে ক্রেডিট যোগ করুন, অথবা Settings থেকে ফ্রি Google Gemini সিলেক্ট করে আবার Retry দিন।",
            "fix_tab": "settings",
        }

    if "chat not found" in low or "bot was blocked" in low or "telegram" in low:
        return {
            "category": "Telegram Setup",
            "title_en": "Telegram Bot Could Not Reach Your Chat",
            "title_bn": "টেলিগ্রাম বট আপনার চ্যাটে মেসেজ পাঠাতে পারেনি",
            "fix_en": "Open your Telegram Bot and tap 'Start' first, then check your Chat ID in Settings → Telegram Remote and click Test.",
            "fix_bn": "প্রথমে টেলিগ্রামে আপনার বট ওপেন করে 'Start' চাপুন, তারপর Settings → Telegram Remote-এ Chat ID যাচাই করে Test দিন।",
            "fix_tab": "settings",
        }

    if "ffmpeg" in low or "ffprobe" in low or "codec" in low or "moov atom" in low:
        return {
            "category": "Video Render",
            "title_en": "Video Encoding / Media Format Issue",
            "title_bn": "ভিডিও রেন্ডার বা ফাইল ফরম্যাটে সমস্যা হয়েছে",
            "fix_en": "Ensure the source video is a valid MP4/MOV or try lowering Video Quality to 'Balanced HD' in Settings → Video & Captions, then click Retry.",
            "fix_bn": "ভিডিও ফাইলটি সঠিক MP4 কি না দেখুন অথবা Settings → Video & Captions-এ Quality 'Balanced HD' দিয়ে Retry চাপুন।",
            "fix_tab": "settings",
        }

    if "timeout" in low or "connect" in low or "dns" in low or "network" in low or "ssl" in low:
        return {
            "category": "Network / Timeout",
            "title_en": "Temporary Network or Provider Timeout",
            "title_bn": "সাময়িক নেটওয়ার্ক বা সার্ভার টাইমআউট",
            "fix_en": "External AI or voice service took too long to respond. Click 'Retry Failed Run' — it usually succeeds immediately on the second try.",
            "fix_bn": "ইন্টারনেট বা বাইরের সার্ভিস থেকে রেসপন্স আসতে দেরি হয়েছে। নিচের 'Retry' বাটনে চাপলেই সাধারণত ঠিক হয়ে যাবে।",
            "fix_tab": "studio",
        }

    if "edge_tts" in low or "voice" in low or "audio" in low or "elevenlabs" in low:
        return {
            "category": "Voiceover",
            "title_en": "Voiceover Generation Interrupted",
            "title_bn": "ভয়েসওভার তৈরিতে সমস্যা হয়েছে",
            "fix_en": "Switch Voice Engine to 'Built-in Free Voice' in Settings → Video & Captions (or check ElevenLabs quota) and click Retry.",
            "fix_bn": "Settings → Video & Captions থেকে 'Built-in Free Voice' সিলেক্ট করুন (অথবা ElevenLabs কোটা চেক করুন) এবং Retry দিন।",
            "fix_tab": "settings",
        }

    step_label = failed_step.replace("_", " ").title() if failed_step else "Pipeline"
    return {
        "category": "Execution Error",
        "title_en": f"Stopped at {step_label}",
        "title_bn": f"{step_label} ধাপে এসে আটকে গেছে",
        "fix_en": "Inspect the highlighted red node details below, adjust the script/settings if needed, and click 'Retry Run'.",
        "fix_bn": "নিচের লাল হাইলাইট করা নোডের বিস্তারিত কারণ দেখে প্রয়োজনে সেটিংস ঠিক করে 'Retry Run' বাটনে ক্লিক করুন।",
        "fix_tab": "studio",
    }

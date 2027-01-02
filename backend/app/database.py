from __future__ import annotations

import json
import os
import re
import sqlite3
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
MEDIA_DIR = DATA_DIR / "media"
BACKUP_DIR = DATA_DIR / "backups"
DB_PATH = DATA_DIR / "reelforge.db"

DATA_DIR.mkdir(parents=True, exist_ok=True)
MEDIA_DIR.mkdir(parents=True, exist_ok=True)
BACKUP_DIR.mkdir(parents=True, exist_ok=True)

# Dual Database Engine Selection:
#   - Local dev default: DB_ENGINE=sqlite
#   - Production VPS:    DB_ENGINE=mysql (MySQL 8.0+ via PyMySQL)
DB_ENGINE = os.getenv("DB_ENGINE", "sqlite").strip().lower()
MYSQL_HOST = os.getenv("MYSQL_HOST", "127.0.0.1")
MYSQL_PORT = int(os.getenv("MYSQL_PORT", "3306"))
MYSQL_USER = os.getenv("MYSQL_USER", "reelforge")
MYSQL_PASSWORD = os.getenv("MYSQL_PASSWORD", "")
MYSQL_DATABASE = os.getenv("MYSQL_DATABASE", "reelforge")


def is_mysql() -> bool:
    return DB_ENGINE == "mysql"


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


# ==============================================================================
# Transparent MySQL 8.0+ Compatibility Adapter (matches sqlite3.Row & `?` style)
# ==============================================================================
class _DualRow(dict):
    """Behaves like sqlite3.Row: supports both row['col'] and row[0] indexing."""

    def __init__(self, data: Dict[str, Any]):
        super().__init__(data)
        self._values = list(data.values())

    def __getitem__(self, key: Any) -> Any:
        if isinstance(key, int):
            return self._values[key]
        return super().__getitem__(key)


def _translate_sql_for_mysql(sql: str) -> str:
    """Safely converts SQLite `?` placeholders & `INSERT OR IGNORE` to MySQL syntax."""
    out = re.sub(r"\bINSERT\s+OR\s+IGNORE\s+INTO\b", "INSERT IGNORE INTO", sql, flags=re.IGNORECASE)
    # Escape any literal % before turning ? into %s
    out = out.replace("%", "%%")
    res: List[str] = []
    in_single = False
    i = 0
    while i < len(out):
        ch = out[i]
        if ch == "'" and (i == 0 or out[i - 1] != "\\"):
            in_single = not in_single
            res.append(ch)
        elif ch == "?" and not in_single:
            res.append("%s")
        else:
            res.append(ch)
        i += 1
    return "".join(res)


class _MySQLCursorWrapper:
    def __init__(self, raw_cursor: Any):
        self._cur = raw_cursor

    @property
    def lastrowid(self) -> int:
        return int(self._cur.lastrowid or 0)

    def execute(self, sql: str, params: Optional[Sequence[Any]] = None) -> "_MySQLCursorWrapper":
        q = _translate_sql_for_mysql(sql)
        if params is None:
            self._cur.execute(q)
        else:
            self._cur.execute(q, tuple(params))
        return self

    def fetchone(self) -> Optional[_DualRow]:
        row = self._cur.fetchone()
        return _DualRow(row) if row is not None else None

    def fetchall(self) -> List[_DualRow]:
        rows = self._cur.fetchall() or []
        return [_DualRow(r) for r in rows]


class _MySQLConnectionWrapper:
    def __init__(self, raw_conn: Any):
        self._conn = raw_conn

    def cursor(self) -> _MySQLCursorWrapper:
        return _MySQLCursorWrapper(self._conn.cursor())

    def execute(self, sql: str, params: Optional[Sequence[Any]] = None) -> _MySQLCursorWrapper:
        cur = self.cursor()
        cur.execute(sql, params)
        return cur

    def commit(self) -> None:
        self._conn.commit()

    def close(self) -> None:
        self._conn.close()


def get_connection() -> Any:
    if is_mysql():
        import pymysql
        from pymysql.cursors import DictCursor

        raw = pymysql.connect(
            host=MYSQL_HOST,
            port=MYSQL_PORT,
            user=MYSQL_USER,
            password=MYSQL_PASSWORD,
            database=MYSQL_DATABASE,
            charset="utf8mb4",
            cursorclass=DictCursor,
            autocommit=False,
            connect_timeout=10,
        )
        return _MySQLConnectionWrapper(raw)

    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


# Complete business-grade configurable settings with Recommended Defaults.
# Auto-provisioned for every user immediately upon registration!
DEFAULT_SETTINGS: Dict[str, Dict[str, Any]] = {
    # 1. AI Brain Providers & API Keys
    "anthropic_api_key": {"value": "", "category": "api_ai", "secret": True, "label": "Claude (Anthropic) API Key", "recommended": "Optional — unlocks live Claude"},
    "claude_model": {"value": "claude-sonnet-4-20250514", "category": "api_ai", "secret": False, "label": "Claude Model", "recommended": "claude-sonnet-4-20250514"},
    "gemini_api_key": {"value": "", "category": "api_ai", "secret": True, "label": "Google Gemini API Key", "recommended": "Optional — fallback LLM & Imagen"},
    "gemini_model": {"value": "gemini-3.5-flash-lite", "category": "api_ai", "secret": False, "label": "Gemini Model", "recommended": "gemini-3.5-flash-lite"},
    "openai_api_key": {"value": "", "category": "api_ai", "secret": True, "label": "OpenAI API Key", "recommended": "Optional — GPT & Image fallback"},
    "openai_model": {"value": "gpt-4o-mini", "category": "api_ai", "secret": False, "label": "OpenAI Model", "recommended": "gpt-4o-mini"},
    "primary_llm": {"value": "claude", "category": "api_ai", "secret": False, "label": "Primary Script & Agent Brain", "recommended": "claude"},
    "ai_credentials_json": {"value": "[]", "category": "api_ai", "secret": True, "label": "Dynamic AI Credentials Vault", "recommended": "Connect 1 or more AI keys dynamically"},
    "ai_priority_order_json": {"value": "[]", "category": "api_ai", "secret": False, "label": "Global AI Provider Priority", "recommended": "[]"},
    "ai_priority_by_cap_json": {"value": "{}", "category": "api_ai", "secret": False, "label": "Per-Capability Model Priority", "recommended": "{}"},
    "disabled_legacy_creds_json": {"value": "[]", "category": "api_ai", "secret": False, "label": "Paused Legacy AI Credentials", "recommended": "[]"},
    "agent_routing_json": {"value": "{}", "category": "strategy", "secret": False, "label": "Per-Agent Model & Failover Routing", "recommended": "Capability-filtered Primary + Fallback chain"},

    # 2. Voiceover / TTS
    "tts_provider": {"value": "edge_tts", "category": "voice", "secret": False, "label": "Voiceover Engine", "recommended": "edge_tts (Free EN + বাংলা)"},
    "elevenlabs_api_key": {"value": "", "category": "voice", "secret": True, "label": "ElevenLabs API Key", "recommended": "Optional — studio voice"},
    "elevenlabs_voice_id": {"value": "pNInz6obpgDQGcFmaJgB", "category": "voice", "secret": False, "label": "ElevenLabs Voice ID", "recommended": "pNInz6obpgDQGcFmaJgB"},
    "elevenlabs_voice_en": {"value": "pNInz6obpgDQGcFmaJgB", "category": "voice", "secret": False, "label": "ElevenLabs English Voice", "recommended": "Adam (Male · Deep Creator)"},
    "elevenlabs_voice_bn": {"value": "pNInz6obpgDQGcFmaJgB", "category": "voice", "secret": False, "label": "ElevenLabs Bengali Voice", "recommended": "Multilingual v2 (EN + বাংলা)"},
    "elevenlabs_model": {"value": "eleven_multilingual_v2", "category": "voice", "secret": False, "label": "ElevenLabs Voice Model", "recommended": "eleven_multilingual_v2"},
    "openai_voice_en": {"value": "onyx", "category": "voice", "secret": False, "label": "OpenAI English Voice", "recommended": "Onyx (Male · Deep Creator)"},
    "openai_voice_bn": {"value": "nova", "category": "voice", "secret": False, "label": "OpenAI Bengali Voice", "recommended": "Nova (Female · Clear Multilingual)"},
    "openai_tts_model": {"value": "tts-1", "category": "voice", "secret": False, "label": "OpenAI Voice Model", "recommended": "tts-1 (Fast · Low Cost)"},
    "edge_voice_en": {"value": "en-GB-RyanNeural", "category": "voice", "secret": False, "label": "Edge-TTS Voice (English)", "recommended": "en-GB-RyanNeural"},
    "edge_voice_bn": {"value": "bn-BD-PradeepNeural", "category": "voice", "secret": False, "label": "Edge-TTS Voice (Bengali)", "recommended": "bn-BD-PradeepNeural"},
    "tts_speech_rate": {"value": "+4%", "category": "voice", "secret": False, "label": "Voiceover Pacing Rate", "recommended": "+4% (Crisp retention speed)"},

    # 3. Video, Visuals & Kinetic Captions Engine
    "image_provider": {"value": "motion_cards", "category": "video", "secret": False, "label": "Visual Rendering Engine", "recommended": "motion_cards"},
    "default_visual_style": {"value": "auto_adaptive", "category": "video", "secret": False, "label": "Default Visual Style Preset", "recommended": "auto_adaptive (Trend AI)"},
    "video_theme_mode": {"value": "auto_mix", "category": "video", "secret": False, "label": "Video Brightness / Theme Mode", "recommended": "auto_mix (Light + Dark)"},
    "video_resolution": {"value": "1080x1920", "category": "video", "secret": False, "label": "Export Resolution & Aspect Ratio", "recommended": "1080x1920 (9:16 Vertical HD)"},
    "video_fps": {"value": "30", "category": "video", "secret": False, "label": "Frame Rate (FPS)", "recommended": "30 FPS"},
    "video_crf": {"value": "21", "category": "video", "secret": False, "label": "Encoding Quality (CRF)", "recommended": "21 (Balanced HD)"},
    "ken_burns_motion": {"value": "true", "category": "video", "secret": False, "label": "Smooth Ken Burns Zoom Motion", "recommended": "Enabled"},
    "caption_enabled": {"value": "true", "category": "video", "secret": False, "label": "Burn Kinetic Word-Synced Captions", "recommended": "Enabled"},
    "caption_words_per_chunk": {"value": "4", "category": "video", "secret": False, "label": "Words Per Caption Chunk", "recommended": "4 words"},
    "caption_font_size": {"value": "62", "category": "video", "secret": False, "label": "Caption Font Size (px)", "recommended": "62 px"},
    "caption_position": {"value": "bottom", "category": "video", "secret": False, "label": "Caption Screen Position", "recommended": "bottom (Safe zone)"},
    "brand_handle": {"value": "@REELFORGE.AI", "category": "video", "secret": False, "label": "Brand Watermark Handle", "recommended": "@YOURBRAND"},
    "brand_name": {"value": "ReelForge Studio", "category": "strategy", "secret": False, "label": "Brand / Organization Name", "recommended": "Your company or creator brand name"},
    "brand_slogan": {"value": "Practical Value First. Growth Follows.", "category": "strategy", "secret": False, "label": "Brand Slogan / Tagline", "recommended": "Short memorable tagline shown on covers & outros"},
    "brand_logo_path": {"value": "", "category": "video", "secret": False, "label": "Brand Logo Image Path", "recommended": "Transparent PNG overlaid on covers & scenes"},
    "brand_logo_position": {"value": "top_left", "category": "video", "secret": False, "label": "Logo Watermark Position", "recommended": "top_left (Clean safe zone)"},
    "brand_logo_opacity": {"value": "0.92", "category": "video", "secret": False, "label": "Logo Opacity", "recommended": "0.92"},
    "brand_website": {"value": "", "category": "strategy", "secret": False, "label": "Brand Website URL", "recommended": "Optional website link for outro & caption"},
    "brand_phone": {"value": "", "category": "strategy", "secret": False, "label": "Contact Phone / WhatsApp", "recommended": "Used only when relevant in captions/outro"},
    "brand_email": {"value": "", "category": "strategy", "secret": False, "label": "Contact Email", "recommended": "Business inquiry email"},
    "brand_address": {"value": "", "category": "strategy", "secret": False, "label": "Office / Business Address", "recommended": "Optional physical location / city"},
    "brand_hashtags": {"value": "", "category": "strategy", "secret": False, "label": "Fixed Brand Hashtags", "recommended": "e.g. #YourBrand #IndustryTips"},
    "include_contact_in_caption": {"value": "when_relevant", "category": "strategy", "secret": False, "label": "Contact Info Usage Rule", "recommended": "when_relevant (Organic & non-spammy)"},
    "show_brand_outro": {"value": "true", "category": "video", "secret": False, "label": "Show Brand Slogan & Info on Cover/Outro", "recommended": "Enabled"},
    "content_strategy_mode": {"value": "customer_first", "category": "strategy", "secret": False, "label": "Dynamic Content Strategy Mode", "recommended": "customer_first (Customer-First, Business-Second)"},
    "value_ratio_pct": {"value": "90", "category": "strategy", "secret": False, "label": "Audience Value vs Brand Mention Ratio (%)", "recommended": "90% Pure Value / 10% Soft Pull"},
    "customer_pain_points": {"value": "Wasting hours on repetitive tasks, low organic reach, unclear workflows", "category": "strategy", "secret": False, "label": "Customer / Organization Pain Points", "recommended": "Real problems your audience wants solved"},
    "brand_value_promise": {"value": "Share actionable workflows, clear insights, and practical solutions so viewers naturally discover and trust us", "category": "strategy", "secret": False, "label": "How We Add Value (Not Sales Pitch)", "recommended": "Value-first positioning statement"},
    "accent_color": {"value": "#C8FF00", "category": "video", "secret": False, "label": "Brand Accent Color", "recommended": "#C8FF00"},
    "bgm_default_mood": {"value": "tech_pulse", "category": "video", "secret": False, "label": "Background Music Mood", "recommended": "tech_pulse (Auto-Ducked)"},
    "bgm_volume": {"value": "0.14", "category": "video", "secret": False, "label": "Background Music Level", "recommended": "0.14 (Balanced)"},
    "bgm_auto_duck": {"value": "true", "category": "video", "secret": False, "label": "Auto-Lower Music During Voice", "recommended": "Enabled"},

    # 4. Content Strategy, Brand Voice & AI Guardrails
    "default_niche": {"value": "AI Automation & Tech", "category": "strategy", "secret": False, "label": "Default Content Niche", "recommended": "AI Automation & Tech"},
    "default_language": {"value": "en", "category": "strategy", "secret": False, "label": "Default Reel Language", "recommended": "en"},
    "default_cta_keyword": {"value": "AGENT", "category": "strategy", "secret": False, "label": "Default Comment CTA Keyword", "recommended": "AGENT"},
    "scene_count": {"value": "5", "category": "strategy", "secret": False, "label": "Scenes Per Reel", "recommended": "5 scenes (30-45s)"},
    "brand_tone": {"value": "Punchy, high-retention creator educator — clear, practical, zero fluff", "category": "strategy", "secret": False, "label": "Brand Voice & Tone", "recommended": "Punchy creator educator"},
    "target_audience": {"value": "Creators, founders, marketers & AI automation builders", "category": "strategy", "secret": False, "label": "Target Audience Persona", "recommended": "Creators & founders"},
    "custom_system_instructions": {"value": "Open with a pattern-interrupt hook in the first 2 seconds. Keep every sentence short and spoken naturally.", "category": "strategy", "secret": False, "label": "Custom AI Prompt Guardrails", "recommended": "2s hook + short sentences"},
    "agent_prompt_script": {
        "value": "You are an elite viral short-form video scriptwriter. Open with a pattern-interrupt hook in the first 2 seconds. Use short, punchy spoken sentences (8-16 words max), concrete real-world steps, zero filler, and end with a natural CTA keyword prompt.",
        "category": "strategy",
        "secret": False,
        "label": "Script & Hook Agent System Prompt",
        "recommended": "Recommended standard viral scriptwriter prompt",
    },
    "agent_prompt_factcheck": {
        "value": "You are a strict fact-checking editor for short-form social media scripts. Verify every statistic, timeframe, and claim against the provided Knowledge Sources. Rewrite exaggerated guarantees or unverified numbers into accurate, trustworthy statements.",
        "category": "strategy",
        "secret": False,
        "label": "Fact-Check QA Agent System Prompt",
        "recommended": "Recommended anti-hallucination fact-check prompt",
    },
    "agent_prompt_visual": {
        "value": "You are a vertical 9:16 short-form art director. Design clean, high-contrast focal scenes with bold 3-5 word cover headlines, modern lighting, clear visual hierarchy, and zero cluttered small text.",
        "category": "strategy",
        "secret": False,
        "label": "Visual & Cover Agent System Prompt",
        "recommended": "Recommended 9:16 visual direction prompt",
    },
    "agent_prompt_analytics": {
        "value": "You are a data-driven short-form growth analyst. Study views, saves, shares, and follows to identify why a video succeeded or flopped. Output 3 sharp A/B follow-up hooks for HIT reels or 1 concrete, repeatable lesson for LOW reels.",
        "category": "strategy",
        "secret": False,
        "label": "Growth & Analytics Agent System Prompt",
        "recommended": "Recommended 3-day feedback loop prompt",
    },
    "agent_provider_script": {"value": "auto", "category": "strategy", "secret": False, "label": "Script & Hook Agent Provider", "recommended": "auto (uses Primary Brain)"},
    "agent_model_script": {"value": "", "category": "strategy", "secret": False, "label": "Script & Hook Agent Model", "recommended": "Provider default"},
    "agent_provider_factcheck": {"value": "auto", "category": "strategy", "secret": False, "label": "Fact-Check QA Agent Provider", "recommended": "auto (uses Primary Brain)"},
    "agent_model_factcheck": {"value": "", "category": "strategy", "secret": False, "label": "Fact-Check QA Agent Model", "recommended": "Provider default"},
    "agent_provider_visual": {"value": "auto", "category": "strategy", "secret": False, "label": "Visual & Cover Agent Provider", "recommended": "auto (uses Video Engine)"},
    "agent_model_visual": {"value": "", "category": "strategy", "secret": False, "label": "Visual & Cover Agent Model", "recommended": "Provider default"},
    "agent_provider_analytics": {"value": "auto", "category": "strategy", "secret": False, "label": "Growth Coach Agent Provider", "recommended": "auto (uses Primary Brain)"},
    "agent_model_analytics": {"value": "", "category": "strategy", "secret": False, "label": "Growth Coach Agent Model", "recommended": "Provider default"},
    "agent_skills_json": {
        "value": json.dumps(
            [
                {
                    "id": "viral_hook_2s",
                    "name": "2-Second Pattern-Interrupt Hook",
                    "enabled": True,
                    "instruction": "Start every video with a bold curiosity gap, contrarian claim, or concrete result in the first 2 seconds so viewers stop scrolling.",
                },
                {
                    "id": "natural_spoken_rhythm",
                    "name": "Natural Spoken Rhythm (EN + বাংলা)",
                    "enabled": True,
                    "instruction": "Write how real creators talk out loud — avoid robotic corporate phrases or stiff textbook Bangla translations.",
                },
                {
                    "id": "cta_dm_funnel",
                    "name": "Comment-to-DM Funnel CTA",
                    "enabled": True,
                    "instruction": "In the final scene and caption, invite viewers to comment the CTA keyword to receive the guide, checklist, or link.",
                },
                {
                    "id": "anti_clickbait_trust",
                    "name": "Trust & Proof Guardrail",
                    "enabled": True,
                    "instruction": "Back every promise with a concrete step or workflow detail; never invent fake statistics or guaranteed income claims.",
                },
            ],
            ensure_ascii=False,
        ),
        "category": "strategy",
        "secret": False,
        "label": "Dynamic AI Agent Skills",
        "recommended": "4 modular active skills",
    },
    "agent_sources_json": {
        "value": json.dumps(
            [
                {
                    "id": "brand_core_facts",
                    "title": "Brand & Product Core Facts",
                    "type": "fact",
                    "enabled": True,
                    "content": "Focus on practical, repeatable workflows and real tools that save creators hours every week.",
                }
            ],
            ensure_ascii=False,
        ),
        "category": "strategy",
        "secret": False,
        "label": "Dynamic Knowledge Sources & Brand Facts",
        "recommended": "Injected into Writer & Fact-Check agents",
    },
    "competitor_brands_json": {
        "value": json.dumps(
            [
                {"id": "brand_1", "handle": "@LiamOttley", "platform": "YouTube Shorts", "focus": "AI Agents & Automation", "enabled": True},
                {"id": "brand_2", "handle": "@MattWolfe", "platform": "YouTube Shorts", "focus": "AI Tools & Workflows", "enabled": True},
                {"id": "brand_3", "handle": "@NickSaraev", "platform": "YouTube Shorts", "focus": "AI Automation & Business Systems", "enabled": True},
            ],
            ensure_ascii=False,
        ),
        "category": "strategy",
        "secret": False,
        "label": "Growing Brands & Competitor Watchlist",
        "recommended": "Tracked every 3 days alongside own videos",
    },
    "skill_auto_evolve_mode": {
        "value": "auto_apply",
        "category": "strategy",
        "secret": False,
        "label": "Auto-Learning Skill Evolution Mode",
        "recommended": "auto_apply (Auto-updates & creates skills)",
    },
    "analysis_min_own_views": {
        "value": "5000",
        "category": "strategy",
        "secret": False,
        "label": "Minimum Own Views to Analyze",
        "recommended": "5000 (Skip low-view early videos)",
    },
    "analysis_max_video_age_days": {
        "value": "90",
        "category": "strategy",
        "secret": False,
        "label": "Max Competitor Video Age (Days)",
        "recommended": "90 days (Recent contemporary trends only)",
    },
    "analysis_target_region": {
        "value": "",
        "category": "strategy",
        "secret": False,
        "label": "Target Market Region Code",
        "recommended": "Auto from Brand Profile (e.g. BD, IN, US, GLOBAL)",
    },
    "analysis_peer_stage": {
        "value": "growing_local",
        "category": "strategy",
        "secret": False,
        "label": "Tracked Brand Peer Stage",
        "recommended": "growing_local (Local/regional growing peers)",
    },
    "enable_fact_check": {"value": "true", "category": "strategy", "secret": False, "label": "Auto Fact-Check & Claim Rewrite", "recommended": "Enabled"},
    "enable_frame_check": {"value": "true", "category": "strategy", "secret": False, "label": "AI Vision Frame QA Check", "recommended": "Enabled"},

    # 5. Approval & Telegram
    "telegram_bot_token": {"value": "", "category": "approval", "secret": True, "label": "Telegram Bot Token", "recommended": "From @BotFather"},
    "telegram_chat_id": {"value": "", "category": "approval", "secret": False, "label": "Telegram Chat ID", "recommended": "Your Telegram ID"},
    "telegram_bots_json": {"value": "[]", "category": "approval", "secret": True, "label": "Global Multi-Bot & Multi-User Telegram Vault", "recommended": "Multiple bots & authorized team users globally"},
    "workspace_telegram_map_json": {"value": "{}", "category": "approval", "secret": False, "label": "Per-Brand Telegram Bot Assignment", "recommended": "Maps each brand workspace to a saved global bot"},
    "ai_monthly_budget_usd": {"value": "15.0", "category": "ai", "secret": False, "label": "Monthly AI Cost Budget Cap (USD)", "recommended": "15.0 (0 = Unlimited)"},
    "ai_budget_alert_pct": {"value": "80", "category": "ai", "secret": False, "label": "AI Budget Telegram Alert Threshold (%)", "recommended": "80% (Notifies before cap)"},
    "ai_budget_hard_stop": {"value": "false", "category": "ai", "secret": False, "label": "Auto-Fallback to Free Local Engine at 100%", "recommended": "Off (Alert only) or On (Strict budget cap)"},
    "ai_budget_last_alert_month": {"value": "", "category": "ai", "secret": False, "label": "Last AI Budget Alert Month", "recommended": "Auto-managed"},
    "auto_send_telegram": {"value": "true", "category": "approval", "secret": False, "label": "Auto-Send Rendered Reel to Telegram", "recommended": "Enabled"},
    "require_human_approval": {"value": "true", "category": "approval", "secret": False, "label": "Require 1-Tap Human Approval Gate", "recommended": "Enabled (Safest)"},

    # 6. Social Publishing, Research & Analytics Automation Rules
    "youtube_api_key": {"value": "", "category": "publishing", "secret": True, "label": "YouTube Data API v3 Key (Trend Search Only)", "recommended": "Read-only Shorts scanner"},
    "youtube_client_id": {"value": "", "category": "publishing", "secret": False, "label": "YouTube OAuth 2.0 Client ID (Video Upload)", "recommended": "Required for direct Shorts upload"},
    "youtube_client_secret": {"value": "", "category": "publishing", "secret": True, "label": "YouTube OAuth 2.0 Client Secret", "recommended": "From Google Cloud OAuth Web Client"},
    "youtube_refresh_token": {"value": "", "category": "publishing", "secret": True, "label": "YouTube Channel OAuth Refresh Token", "recommended": "Auto-saved via Connect YouTube"},
    "youtube_channel_title": {"value": "", "category": "publishing", "secret": False, "label": "Connected YouTube Channel", "recommended": "Auto-detected via OAuth"},
    "postiz_api_key": {"value": "", "category": "publishing", "secret": True, "label": "Postiz / Scheduler API Key", "recommended": "Unified multi-platform publish"},
    "postiz_endpoint": {"value": "https://api.postiz.com/public/v1/posts", "category": "publishing", "secret": False, "label": "Postiz / Webhook Publish URL", "recommended": "Postiz v1 endpoint"},
    "upload_post_api_key": {"value": "", "category": "publishing", "secret": True, "label": "Upload-Post API Key (1-Key All 4 Channels)", "recommended": "Easiest 2-min setup for FB/IG/YT/TikTok"},
    "upload_post_user": {"value": "", "category": "publishing", "secret": False, "label": "Upload-Post Profile Username", "recommended": "Your Upload-Post profile name"},
    "custom_webhook_url": {"value": "", "category": "publishing", "secret": False, "label": "Custom Automation Webhook URL", "recommended": "1-URL custom automation bridge"},
    "meta_app_id": {"value": "", "category": "publishing", "secret": False, "label": "Meta App ID (1-Click FB + IG Login)", "recommended": "Auto-connects FB Page + Instagram"},
    "meta_app_secret": {"value": "", "category": "publishing", "secret": True, "label": "Meta App Secret (1-Click FB + IG Login)", "recommended": "Generates never-expiring Page Token"},
    "meta_access_token": {"value": "", "category": "publishing", "secret": True, "label": "Instagram / Meta Access Token", "recommended": "Optional IG Business"},
    "meta_ig_account_id": {"value": "", "category": "publishing", "secret": False, "label": "Instagram Business Account ID", "recommended": "Numeric IG Business ID"},
    "instagram_username": {"value": "", "category": "publishing", "secret": False, "label": "Connected Instagram Handle", "recommended": "Auto-detected via Instagram Login"},
    "instagram_app_id": {"value": "", "category": "publishing", "secret": False, "label": "Instagram App ID (Direct Instagram Login)", "recommended": "1-time setup for direct Instagram login"},
    "instagram_app_secret": {"value": "", "category": "publishing", "secret": True, "label": "Instagram App Secret (Direct Instagram Login)", "recommended": "1-time setup for direct Instagram login"},
    "instagram_auth_type": {"value": "fb_login", "category": "publishing", "secret": False, "label": "Instagram OAuth Mode", "recommended": "ig_login or fb_login"},
    "facebook_page_id": {"value": "", "category": "publishing", "secret": False, "label": "Facebook Page ID", "recommended": "Your Facebook Page ID"},
    "facebook_page_name": {"value": "", "category": "publishing", "secret": False, "label": "Connected Facebook Page Name", "recommended": "Auto-detected via Facebook Login"},
    "facebook_page_access_token": {"value": "", "category": "publishing", "secret": True, "label": "Facebook Page Access Token", "recommended": "Meta Page Token for Reels"},
    "social_accounts_json": {"value": "[]", "category": "publishing", "secret": True, "label": "Global Social Accounts Pool", "recommended": "Reusable multi-account pool across all brands"},
    "oauth_apps_json": {"value": "[]", "category": "publishing", "secret": True, "label": "Global Multi-App OAuth Credentials Pool", "recommended": "Save multiple Developer Apps (App ID + Secret) per platform"},
    "workspace_social_map_json": {"value": "{}", "category": "publishing", "secret": False, "label": "Per-Brand Social Account Assignment", "recommended": "Maps each brand workspace to saved global accounts"},
    "meta_pages_cache_json": {"value": "[]", "category": "publishing", "secret": True, "label": "Available Facebook Pages Cache", "recommended": "Auto-populated on Meta Login"},
    "tiktok_client_key": {"value": "", "category": "publishing", "secret": False, "label": "TikTok OAuth Client Key", "recommended": "1-time app setup for TikTok Login"},
    "tiktok_client_secret": {"value": "", "category": "publishing", "secret": True, "label": "TikTok OAuth Client Secret", "recommended": "1-time app setup for TikTok Login"},
    "tiktok_access_token": {"value": "", "category": "publishing", "secret": True, "label": "TikTok Content API Token", "recommended": "Auto-saved via TikTok Login"},
    "tiktok_refresh_token": {"value": "", "category": "publishing", "secret": True, "label": "TikTok OAuth Refresh Token", "recommended": "Auto-refreshes TikTok token"},
    "tiktok_display_name": {"value": "", "category": "publishing", "secret": False, "label": "Connected TikTok Account", "recommended": "Auto-detected via TikTok Login"},
    "tiktok_site_verification": {"value": "", "category": "publishing", "secret": False, "label": "TikTok Domain Verification Signature", "recommended": "Paste tiktok-developers-site-verification=... from TikTok Portal"},
    "manychat_api_key": {"value": "", "category": "publishing", "secret": True, "label": "ManyChat API Key (Safe Auto-DM)", "recommended": "Meta-approved Auto-DM"},

    # 7. Automated Backup Retention & Google Drive Cloud Sync
    "backup_retention_days": {"value": "3", "category": "backup", "secret": False, "label": "Local Backup Auto-Delete After (Days)", "recommended": "3 days (Saves server storage)"},
    "backup_max_local_files": {"value": "5", "category": "backup", "secret": False, "label": "Max Local Backup Files Kept", "recommended": "5 files max"},
    "backup_delete_local_after_drive": {"value": "false", "category": "backup", "secret": False, "label": "Delete Local Backup After Drive Upload", "recommended": "Optional (Zero local disk use)"},
    "gdrive_retention_days": {"value": "14", "category": "backup", "secret": False, "label": "Google Drive Auto-Delete After (Days)", "recommended": "14 days"},
    "gdrive_client_id": {"value": "", "category": "backup", "secret": False, "label": "Google Drive OAuth Client ID", "recommended": "Auto-reuses Google/YouTube Client ID if blank"},
    "gdrive_client_secret": {"value": "", "category": "backup", "secret": True, "label": "Google Drive OAuth Client Secret", "recommended": "Auto-reuses Google/YouTube Secret if blank"},
    "gdrive_refresh_token": {"value": "", "category": "backup", "secret": True, "label": "Google Drive OAuth Refresh Token", "recommended": "Auto-saved via Connect Google Drive"},
    "gdrive_account_email": {"value": "", "category": "backup", "secret": False, "label": "Connected Google Drive Account", "recommended": "Auto-detected via OAuth"},
    "gdrive_folder_id": {"value": "", "category": "backup", "secret": False, "label": "Google Drive Backup Folder ID", "recommended": "Auto-created 'ReelForge Backups' folder"},
    "gdrive_folder_name": {"value": "ReelForge Backups", "category": "backup", "secret": False, "label": "Google Drive Backup Folder Name", "recommended": "ReelForge Backups"},
    "default_platforms": {"value": "instagram,facebook_reels,tiktok,youtube_shorts", "category": "automation", "secret": False, "label": "Default Publishing Channels", "recommended": "IG + FB + TikTok + YT"},
    "autopilot_enabled": {"value": "true", "category": "automation", "secret": False, "label": "Auto-Pilot Generation Mode", "recommended": "Enabled"},
    "autopilot_frequency": {"value": "daily", "category": "automation", "secret": False, "label": "Auto-Pilot Frequency", "recommended": "Daily"},
    "autopilot_slots_json": {"value": "[]", "category": "automation", "secret": False, "label": "Multi-Slot Daily Auto-Pilot Schedule", "recommended": "Configure 1 or more daily slots with per-slot times & channels"},
    "growth_analysis_interval_days": {"value": "3", "category": "automation", "secret": False, "label": "Smart Growth Analysis Interval (Days)", "recommended": "3 days (Configurable: 1/2/3/5/7 days or 0=Manual)"},
    "growth_analysis_time": {"value": "21:00", "category": "automation", "secret": False, "label": "Smart Growth Analysis Run Time", "recommended": "21:00 (9:00 PM)"},
    "telegram_last_update_id": {"value": "0", "category": "approval", "secret": False, "label": "Telegram Sync Cursor", "recommended": "Auto-managed"},
    "daily_research_time": {"value": "06:00", "category": "automation", "secret": False, "label": "Daily Research Trigger Time", "recommended": "06:00"},
    "daily_publish_time": {"value": "19:00", "category": "automation", "secret": False, "label": "Optimal Peak Publish Time", "recommended": "19:00 (7:00 PM)"},
    "outlier_multiplier_threshold": {"value": "10.0", "category": "automation", "secret": False, "label": "Outlier Multiplier Threshold (×)", "recommended": "10.0× normal views"},
    "hit_threshold_views": {"value": "50000", "category": "automation", "secret": False, "label": "HIT Verdict Views Threshold (+3d)", "recommended": "50,000 views"},
    "hit_ab_hooks_count": {"value": "3", "category": "automation", "secret": False, "label": "A/B Hooks Generated on HIT", "recommended": "3 hooks"},
    "auto_inject_lessons_limit": {"value": "6", "category": "automation", "secret": False, "label": "Past Lessons Injected Into Prompt", "recommended": "6 latest lessons"},
    "live_metrics_auto_sync": {"value": "true", "category": "automation", "secret": False, "label": "Auto-Sync Live Views & Shares", "recommended": "Enabled"},
    "auto_backup_enabled": {"value": "true", "category": "automation", "secret": False, "label": "Daily Automatic Database Backup", "recommended": "Enabled"},

    # 7. Workspace UI Preferences
    "ui_language": {"value": "en", "category": "workspace", "secret": False, "label": "Default Interface Language", "recommended": "en / bn"},
    "ui_theme": {"value": "dark", "category": "workspace", "secret": False, "label": "Default Interface Theme", "recommended": "dark / light"},
}


SEED_HOOKS = [
    ("I let an AI agent run my entire content workflow for 7 days", "Story / Experiment", "en", 14.2, 1),
    ("Stop editing short-form videos by hand in 2026", "Contrarian / Stop", "en", 11.8, 1),
    ("Nobody shows you this 1 automation setting that saves 10 hours a week", "Curiosity Gap", "en", 10.5, 1),
    ("3 free AI tools that feel illegal to use for reels", "Listicle / Value", "en", 9.4, 1),
    ("Would you let an AI agent write, edit, and post your reels while you sleep?", "Question Hook", "en", 12.6, 1),
    ("আমি ৭ দিন ধরে আমার পুরো সোশ্যাল মিডিয়া চ্যানেল একটা AI এজেন্টকে দিয়ে চালালাম!", "Story / Experiment", "bn", 13.5, 1),
    ("এখনো হাতে ভিডিও এডিট করছেন? এই একটা AI পাইপলাইন আপনার ১০ ঘণ্টা বাঁচাবে!", "Question Hook", "bn", 11.2, 1),
    ("কেউ আপনাকে এই গোপন AI অটোমেশন সেটিংসটা দেখায় না!", "Curiosity Gap", "bn", 10.9, 1),
]

SEED_TOPICS = [
    ("AI Agent That Runs Your Social Media Automatically", "AI Automation & Tech", "not_yet", "en", 12.4, "High-intent multi-channel workflow breakdown"),
    ("AI Tools That Edit Short-Form Videos Automatically", "AI Automation & Tech", "not_yet", "en", 10.8, "Outlier topic from top creator channels"),
    ("Automate Email Replies With Claude + Local Scripts", "AI Automation & Tech", "made", "en", 8.2, "Already published last week"),
    ("Free Design & Motion Graphics Stack for Creators", "AI Automation & Tech", "made", "en", 7.9, "Good saves-to-views ratio"),
    ("কম খরচে লোকাল পিসিতে AI দিয়ে রিল বানানোর সিক্রেট", "AI Automation & Tech", "not_yet", "bn", 11.6, "Bangla creator audience outlier"),
    ("মোবাইল ও টেলিগ্রাম দিয়ে অটোমেটেড ভিডিও অ্যাপ্রুভাল সিস্টেম", "AI Automation & Tech", "not_yet", "bn", 9.8, "Practical workflow demo"),
]

SEED_LESSONS = [
    ("Question hooks outperformed listicle hooks by 2.4x in average watch time.", "hook", "high"),
    ("Videos under 45 seconds with kinetic captions had 38% higher completion rate.", "pacing", "high"),
    ("Always verify time-saving claims with a concrete workflow step before rendering.", "fact_check", "medium"),
]

SEED_RESEARCH = [
    ("@andiexplains", "An AI Agent That Runs Your Social Media", 412000, 34000, 12.1, "At 6am, the research agent checks the last 30 reels...", "Multi-Channel"),
    ("@techflow.ai", "Stop Editing Videos Manually — Use This Local Stack", 285000, 26000, 11.0, "Stop editing videos by hand.", "Instagram"),
    ("@buildwithai", "Why 90% of AI Reels Flop (And How to Fix It)", 198000, 19000, 10.4, "Nobody tells you why AI videos lose reach...", "TikTok"),
    ("@creatorops", "How I Replaced 5 Paid SaaS Tools With One Python Script", 330000, 31000, 10.6, "I canceled $300/month in subscriptions with one script.", "YouTube Shorts"),
]


MYSQL_TABLES_DDL = [
    """
    CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        full_name VARCHAR(120) NOT NULL,
        email VARCHAR(191) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(32) NOT NULL DEFAULT 'user',
        status VARCHAR(32) NOT NULL DEFAULT 'pending',
        created_at VARCHAR(64) NOT NULL,
        last_login_at VARCHAR(64) NOT NULL DEFAULT ''
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS settings (
        `key` VARCHAR(120) PRIMARY KEY,
        value TEXT NOT NULL,
        category VARCHAR(64) NOT NULL,
        secret TINYINT(1) NOT NULL DEFAULT 0,
        label VARCHAR(191) NOT NULL,
        updated_at VARCHAR(64) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS user_settings (
        user_id INT NOT NULL,
        `key` VARCHAR(120) NOT NULL,
        value TEXT NOT NULL,
        category VARCHAR(64) NOT NULL,
        secret TINYINT(1) NOT NULL DEFAULT 0,
        label VARCHAR(191) NOT NULL,
        updated_at VARCHAR(64) NOT NULL,
        PRIMARY KEY (user_id, `key`),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS workspaces (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        name VARCHAR(120) NOT NULL,
        niche VARCHAR(191) NOT NULL DEFAULT 'AI Automation & Tech',
        brand_handle VARCHAR(80) NOT NULL DEFAULT '@REELFORGE.AI',
        accent_color VARCHAR(32) NOT NULL DEFAULT '#C8FF00',
        is_default TINYINT(1) NOT NULL DEFAULT 0,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_at VARCHAR(64) NOT NULL,
        INDEX idx_ws_user (user_id),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS hook_bank (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL DEFAULT 1,
        workspace_id INT NOT NULL DEFAULT 1,
        hook_text TEXT NOT NULL,
        category VARCHAR(80) NOT NULL DEFAULT 'General',
        language VARCHAR(16) NOT NULL DEFAULT 'en',
        outlier_multiplier DOUBLE NOT NULL DEFAULT 10.0,
        is_winner TINYINT(1) NOT NULL DEFAULT 1,
        times_used INT NOT NULL DEFAULT 0,
        created_at VARCHAR(64) NOT NULL,
        INDEX idx_hooks_ws (user_id, workspace_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS content_map (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL DEFAULT 1,
        workspace_id INT NOT NULL DEFAULT 1,
        topic TEXT NOT NULL,
        title VARCHAR(255) NOT NULL DEFAULT '',
        hook_text TEXT NULL,
        script_outline LONGTEXT NULL,
        source_run_id INT NULL,
        queue_order INT NOT NULL DEFAULT 0,
        niche VARCHAR(160) NOT NULL DEFAULT 'AI Automation & Tech',
        status VARCHAR(32) NOT NULL DEFAULT 'not_yet',
        language VARCHAR(16) NOT NULL DEFAULT 'en',
        outlier_score DOUBLE NOT NULL DEFAULT 10.0,
        notes TEXT NULL,
        created_at VARCHAR(64) NOT NULL,
        INDEX idx_topics_ws (user_id, workspace_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS lessons (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL DEFAULT 1,
        workspace_id INT NOT NULL DEFAULT 1,
        lesson_text TEXT NOT NULL,
        category VARCHAR(64) NOT NULL DEFAULT 'hook',
        impact VARCHAR(32) NOT NULL DEFAULT 'high',
        source_reel_id INT NULL,
        created_at VARCHAR(64) NOT NULL,
        INDEX idx_lessons_ws (user_id, workspace_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS research_outliers (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL DEFAULT 1,
        workspace_id INT NOT NULL DEFAULT 1,
        account_handle VARCHAR(120) NOT NULL,
        title VARCHAR(255) NOT NULL,
        views INT NOT NULL,
        avg_views INT NOT NULL,
        multiplier DOUBLE NOT NULL,
        extracted_hook TEXT NOT NULL,
        platform VARCHAR(64) NOT NULL DEFAULT 'Instagram',
        imported_to_bank TINYINT(1) NOT NULL DEFAULT 0,
        created_at VARCHAR(64) NOT NULL,
        INDEX idx_res_ws (user_id, workspace_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS reels (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL DEFAULT 1,
        workspace_id INT NOT NULL DEFAULT 1,
        title VARCHAR(255) NOT NULL,
        topic TEXT NOT NULL,
        niche VARCHAR(160) NOT NULL,
        language VARCHAR(16) NOT NULL DEFAULT 'en',
        style VARCHAR(64) NOT NULL DEFAULT 'motion_cards',
        hook_used TEXT NULL,
        script_json LONGTEXT NULL,
        fact_check_json LONGTEXT NULL,
        frame_check_json LONGTEXT NULL,
        caption TEXT NULL,
        cta_keyword VARCHAR(64) NOT NULL DEFAULT 'AGENT',
        status VARCHAR(32) NOT NULL DEFAULT 'draft',
        current_step VARCHAR(64) NOT NULL DEFAULT 'queued',
        progress INT NOT NULL DEFAULT 0,
        video_path VARCHAR(255) NOT NULL DEFAULT '',
        cover_path VARCHAR(255) NOT NULL DEFAULT '',
        audio_path VARCHAR(255) NOT NULL DEFAULT '',
        duration_sec DOUBLE NOT NULL DEFAULT 0,
        platforms_json TEXT NULL,
        scheduled_date VARCHAR(32) NOT NULL DEFAULT '',
        scheduled_time VARCHAR(16) NOT NULL DEFAULT '19:00',
        bgm_mood VARCHAR(32) NOT NULL DEFAULT 'tech_pulse',
        bgm_volume DOUBLE NOT NULL DEFAULT 0.14,
        metrics_synced_at VARCHAR(64) NOT NULL DEFAULT '',
        approval_status VARCHAR(32) NOT NULL DEFAULT 'pending',
        telegram_sent TINYINT(1) NOT NULL DEFAULT 0,
        publish_result_json LONGTEXT NULL,
        views INT NOT NULL DEFAULT 0,
        shares INT NOT NULL DEFAULT 0,
        saves INT NOT NULL DEFAULT 0,
        follows INT NOT NULL DEFAULT 0,
        verdict VARCHAR(32) NOT NULL DEFAULT 'pending',
        ab_hooks_json TEXT NULL,
        error_message TEXT NULL,
        created_at VARCHAR(64) NOT NULL,
        updated_at VARCHAR(64) NOT NULL,
        INDEX idx_reels_ws (user_id, workspace_id),
        INDEX idx_reels_sched (scheduled_date, status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS pipeline_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        reel_id INT NOT NULL,
        agent_name VARCHAR(80) NOT NULL,
        status VARCHAR(32) NOT NULL,
        message TEXT NULL,
        meta_json LONGTEXT NULL,
        created_at VARCHAR(64) NOT NULL,
        INDEX idx_plogs_reel (reel_id),
        FOREIGN KEY (reel_id) REFERENCES reels(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS password_reset_codes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        email VARCHAR(191) NOT NULL,
        code VARCHAR(16) NOT NULL,
        expires_at VARCHAR(64) NOT NULL,
        used TINYINT(1) NOT NULL DEFAULT 0,
        created_at VARCHAR(64) NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS scheduler_runs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL DEFAULT 0,
        job_name VARCHAR(64) NOT NULL,
        run_date VARCHAR(32) NOT NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'completed',
        summary TEXT NULL,
        created_at VARCHAR(64) NOT NULL,
        INDEX idx_sruns_job (user_id, job_name, run_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS skill_evolutions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL DEFAULT 1,
        workspace_id INT NOT NULL DEFAULT 1,
        skill_id VARCHAR(120) NOT NULL,
        skill_name VARCHAR(191) NOT NULL,
        action VARCHAR(32) NOT NULL DEFAULT 'updated',
        version_before INT NOT NULL DEFAULT 1,
        version_after INT NOT NULL DEFAULT 2,
        old_instruction TEXT NULL,
        new_instruction TEXT NOT NULL,
        reason TEXT NULL,
        win_rate_pct INT NOT NULL DEFAULT 0,
        applied TINYINT(1) NOT NULL DEFAULT 1,
        created_at VARCHAR(64) NOT NULL,
        INDEX idx_skevo_ws (user_id, workspace_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS intelligence_runs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL DEFAULT 1,
        workspace_id INT NOT NULL DEFAULT 1,
        status VARCHAR(32) NOT NULL DEFAULT 'running',
        current_stage INT NOT NULL DEFAULT 1,
        progress INT NOT NULL DEFAULT 0,
        steps_json LONGTEXT NULL,
        summary_json LONGTEXT NULL,
        tokens_in INT NOT NULL DEFAULT 0,
        tokens_out INT NOT NULL DEFAULT 0,
        tokens_saved_pct INT NOT NULL DEFAULT 0,
        estimated_cost_usd DOUBLE NOT NULL DEFAULT 0,
        engine_used VARCHAR(160) NOT NULL DEFAULT '',
        skipped_unchanged TINYINT(1) NOT NULL DEFAULT 0,
        created_at VARCHAR(64) NOT NULL,
        updated_at VARCHAR(64) NOT NULL,
        INDEX idx_intrun_ws (user_id, workspace_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS audit_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL DEFAULT 1,
        workspace_id INT NOT NULL DEFAULT 1,
        actor_name VARCHAR(160) NOT NULL DEFAULT 'System',
        source VARCHAR(32) NOT NULL DEFAULT 'web',
        action VARCHAR(80) NOT NULL,
        entity_type VARCHAR(48) NOT NULL DEFAULT '',
        entity_id VARCHAR(64) NOT NULL DEFAULT '',
        summary TEXT NOT NULL,
        meta_json LONGTEXT NULL,
        created_at VARCHAR(64) NOT NULL,
        INDEX idx_audit_user_ws (user_id, workspace_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS ai_usage_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL DEFAULT 1,
        workspace_id INT NOT NULL DEFAULT 1,
        provider VARCHAR(64) NOT NULL DEFAULT 'gemini',
        model VARCHAR(160) NOT NULL DEFAULT '',
        task_type VARCHAR(48) NOT NULL DEFAULT 'text',
        input_tokens INT NOT NULL DEFAULT 0,
        output_tokens INT NOT NULL DEFAULT 0,
        estimated_cost_usd DOUBLE NOT NULL DEFAULT 0,
        created_at VARCHAR(64) NOT NULL,
        INDEX idx_ai_usage_month (user_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS reel_share_links (
        id INT AUTO_INCREMENT PRIMARY KEY,
        token VARCHAR(96) NOT NULL UNIQUE,
        reel_id INT NOT NULL,
        user_id INT NOT NULL DEFAULT 1,
        workspace_id INT NOT NULL DEFAULT 1,
        client_name VARCHAR(160) NOT NULL DEFAULT '',
        expires_at VARCHAR(64) NOT NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'pending',
        client_comment TEXT NULL,
        responded_at VARCHAR(64) NOT NULL DEFAULT '',
        created_at VARCHAR(64) NOT NULL,
        INDEX idx_share_reel (reel_id, user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
]


def _wait_for_mysql_ready(retries: int = 15, delay: float = 2.0) -> None:
    """Waits cleanly during Docker Compose cold boot while MySQL 8.0 finishes initializing."""
    for attempt in range(retries):
        try:
            conn = get_connection()
            conn.execute("SELECT 1")
            conn.close()
            return
        except Exception:
            if attempt == retries - 1:
                raise
            time.sleep(delay)


def init_db() -> None:
    if is_mysql():
        _wait_for_mysql_ready()

    conn = get_connection()
    cur = conn.cursor()

    if is_mysql():
        for ddl in MYSQL_TABLES_DDL:
            cur.execute(ddl)
        # Safe idempotent MySQL column migrations for existing deployments
        for col_name, col_ddl in (
            ("title", "VARCHAR(255) NOT NULL DEFAULT ''"),
            ("hook_text", "TEXT NULL"),
            ("script_outline", "LONGTEXT NULL"),
            ("source_run_id", "INT NULL"),
            ("queue_order", "INT NOT NULL DEFAULT 0"),
        ):
            chk = cur.execute(
                "SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'content_map' AND COLUMN_NAME = ?",
                (MYSQL_DATABASE, col_name),
            ).fetchone()
            if chk and int(chk[0]) == 0:
                cur.execute(f"ALTER TABLE content_map ADD COLUMN {col_name} {col_ddl}")
        chk_ws = cur.execute(
            "SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'workspaces' AND COLUMN_NAME = 'is_active'",
            (MYSQL_DATABASE,),
        ).fetchone()
        if chk_ws and int(chk_ws[0]) == 0:
            cur.execute("ALTER TABLE workspaces ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1")
    else:
        cur.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                full_name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'user',
                status TEXT NOT NULL DEFAULT 'pending',
                created_at TEXT NOT NULL,
                last_login_at TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                category TEXT NOT NULL,
                secret INTEGER NOT NULL DEFAULT 0,
                label TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS user_settings (
                user_id INTEGER NOT NULL,
                key TEXT NOT NULL,
                value TEXT NOT NULL,
                category TEXT NOT NULL,
                secret INTEGER NOT NULL DEFAULT 0,
                label TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                PRIMARY KEY (user_id, key),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS hook_bank (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                hook_text TEXT NOT NULL,
                category TEXT NOT NULL DEFAULT 'General',
                language TEXT NOT NULL DEFAULT 'en',
                outlier_multiplier REAL NOT NULL DEFAULT 10.0,
                is_winner INTEGER NOT NULL DEFAULT 1,
                times_used INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS content_map (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                topic TEXT NOT NULL,
                niche TEXT NOT NULL DEFAULT 'AI Automation & Tech',
                status TEXT NOT NULL DEFAULT 'not_yet',
                language TEXT NOT NULL DEFAULT 'en',
                outlier_score REAL NOT NULL DEFAULT 10.0,
                notes TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS lessons (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                lesson_text TEXT NOT NULL,
                category TEXT NOT NULL DEFAULT 'hook',
                impact TEXT NOT NULL DEFAULT 'high',
                source_reel_id INTEGER,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS research_outliers (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                account_handle TEXT NOT NULL,
                title TEXT NOT NULL,
                views INTEGER NOT NULL,
                avg_views INTEGER NOT NULL,
                multiplier REAL NOT NULL,
                extracted_hook TEXT NOT NULL,
                platform TEXT NOT NULL DEFAULT 'Instagram',
                imported_to_bank INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS reels (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                topic TEXT NOT NULL,
                niche TEXT NOT NULL,
                language TEXT NOT NULL DEFAULT 'en',
                style TEXT NOT NULL DEFAULT 'motion_cards',
                hook_used TEXT NOT NULL DEFAULT '',
                script_json TEXT NOT NULL DEFAULT '{}',
                fact_check_json TEXT NOT NULL DEFAULT '[]',
                frame_check_json TEXT NOT NULL DEFAULT '[]',
                caption TEXT NOT NULL DEFAULT '',
                cta_keyword TEXT NOT NULL DEFAULT 'AGENT',
                status TEXT NOT NULL DEFAULT 'draft',
                current_step TEXT NOT NULL DEFAULT 'queued',
                progress INTEGER NOT NULL DEFAULT 0,
                video_path TEXT NOT NULL DEFAULT '',
                cover_path TEXT NOT NULL DEFAULT '',
                audio_path TEXT NOT NULL DEFAULT '',
                duration_sec REAL NOT NULL DEFAULT 0,
                platforms_json TEXT NOT NULL DEFAULT '["instagram","facebook_reels","tiktok","youtube_shorts"]',
                scheduled_time TEXT NOT NULL DEFAULT '19:00',
                approval_status TEXT NOT NULL DEFAULT 'pending',
                telegram_sent INTEGER NOT NULL DEFAULT 0,
                publish_result_json TEXT NOT NULL DEFAULT '{}',
                views INTEGER NOT NULL DEFAULT 0,
                shares INTEGER NOT NULL DEFAULT 0,
                saves INTEGER NOT NULL DEFAULT 0,
                follows INTEGER NOT NULL DEFAULT 0,
                verdict TEXT NOT NULL DEFAULT 'pending',
                ab_hooks_json TEXT NOT NULL DEFAULT '[]',
                error_message TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS pipeline_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                reel_id INTEGER NOT NULL,
                agent_name TEXT NOT NULL,
                status TEXT NOT NULL,
                message TEXT NOT NULL,
                meta_json TEXT NOT NULL DEFAULT '{}',
                created_at TEXT NOT NULL,
                FOREIGN KEY (reel_id) REFERENCES reels(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS workspaces (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                niche TEXT NOT NULL DEFAULT 'AI Automation & Tech',
                brand_handle TEXT NOT NULL DEFAULT '@REELFORGE.AI',
                accent_color TEXT NOT NULL DEFAULT '#C8FF00',
                is_default INTEGER NOT NULL DEFAULT 0,
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS password_reset_codes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                email TEXT NOT NULL,
                code TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                used INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS skill_evolutions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL DEFAULT 1,
                workspace_id INTEGER NOT NULL DEFAULT 1,
                skill_id TEXT NOT NULL,
                skill_name TEXT NOT NULL,
                action TEXT NOT NULL DEFAULT 'updated',
                version_before INTEGER NOT NULL DEFAULT 1,
                version_after INTEGER NOT NULL DEFAULT 2,
                old_instruction TEXT NOT NULL DEFAULT '',
                new_instruction TEXT NOT NULL,
                reason TEXT NOT NULL DEFAULT '',
                win_rate_pct INTEGER NOT NULL DEFAULT 0,
                applied INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS intelligence_runs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL DEFAULT 1,
                workspace_id INTEGER NOT NULL DEFAULT 1,
                status TEXT NOT NULL DEFAULT 'running',
                current_stage INTEGER NOT NULL DEFAULT 1,
                progress INTEGER NOT NULL DEFAULT 0,
                steps_json TEXT NOT NULL DEFAULT '[]',
                summary_json TEXT NOT NULL DEFAULT '{}',
                tokens_in INTEGER NOT NULL DEFAULT 0,
                tokens_out INTEGER NOT NULL DEFAULT 0,
                tokens_saved_pct INTEGER NOT NULL DEFAULT 0,
                estimated_cost_usd REAL NOT NULL DEFAULT 0,
                engine_used TEXT NOT NULL DEFAULT '',
                skipped_unchanged INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS scheduler_runs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL DEFAULT 0,
                job_name TEXT NOT NULL,
                run_date TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'completed',
                summary TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL DEFAULT 1,
                workspace_id INTEGER NOT NULL DEFAULT 1,
                actor_name TEXT NOT NULL DEFAULT 'System',
                source TEXT NOT NULL DEFAULT 'web',
                action TEXT NOT NULL,
                entity_type TEXT NOT NULL DEFAULT '',
                entity_id TEXT NOT NULL DEFAULT '',
                summary TEXT NOT NULL,
                meta_json TEXT NOT NULL DEFAULT '{}',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS ai_usage_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL DEFAULT 1,
                workspace_id INTEGER NOT NULL DEFAULT 1,
                provider TEXT NOT NULL DEFAULT 'gemini',
                model TEXT NOT NULL DEFAULT '',
                task_type TEXT NOT NULL DEFAULT 'text',
                input_tokens INTEGER NOT NULL DEFAULT 0,
                output_tokens INTEGER NOT NULL DEFAULT 0,
                estimated_cost_usd REAL NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS reel_share_links (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                token TEXT NOT NULL UNIQUE,
                reel_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL DEFAULT 1,
                workspace_id INTEGER NOT NULL DEFAULT 1,
                client_name TEXT NOT NULL DEFAULT '',
                expires_at TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                client_comment TEXT NOT NULL DEFAULT '',
                responded_at TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );
            """
        )

        # Safe idempotent SQLite column migrations for existing local DBs
        def _ensure_col(table: str, col: str, ddl: str) -> None:
            existing_cols = {r[1] for r in cur.execute(f"PRAGMA table_info({table})").fetchall()}
            if col not in existing_cols:
                cur.execute(f"ALTER TABLE {table} ADD COLUMN {col} {ddl}")

        for tbl in ("reels", "hook_bank", "content_map", "lessons", "research_outliers"):
            _ensure_col(tbl, "user_id", "INTEGER NOT NULL DEFAULT 1")
            _ensure_col(tbl, "workspace_id", "INTEGER NOT NULL DEFAULT 1")

        _ensure_col("reels", "scheduled_date", "TEXT NOT NULL DEFAULT ''")
        _ensure_col("reels", "bgm_mood", "TEXT NOT NULL DEFAULT 'tech_pulse'")
        _ensure_col("reels", "bgm_volume", "REAL NOT NULL DEFAULT 0.14")
        _ensure_col("reels", "metrics_synced_at", "TEXT NOT NULL DEFAULT ''")

        _ensure_col("content_map", "title", "TEXT NOT NULL DEFAULT ''")
        _ensure_col("content_map", "hook_text", "TEXT NOT NULL DEFAULT ''")
        _ensure_col("content_map", "script_outline", "TEXT NOT NULL DEFAULT ''")
        _ensure_col("content_map", "source_run_id", "INTEGER DEFAULT NULL")
        _ensure_col("content_map", "queue_order", "INTEGER NOT NULL DEFAULT 0")
        _ensure_col("workspaces", "is_active", "INTEGER NOT NULL DEFAULT 1")

    key_col = "`key`" if is_mysql() else "key"

    # Upgrade legacy 3-channel default to include Facebook Reels by default
    cur.execute(
        f"UPDATE user_settings SET value = 'instagram,facebook_reels,tiktok,youtube_shorts' WHERE {key_col} = 'default_platforms' AND value = 'instagram,tiktok,youtube_shorts'"
    )
    cur.execute(
        f"UPDATE settings SET value = 'instagram,facebook_reels,tiktok,youtube_shorts' WHERE {key_col} = 'default_platforms' AND value = 'instagram,tiktok,youtube_shorts'"
    )

    # Upgrade deprecated Gemini 2.0 / 2.5 default model IDs to current stable Gemini 3.5 Flash-Lite
    cur.execute(
        f"UPDATE user_settings SET value = 'gemini-3.5-flash-lite' WHERE {key_col} = 'gemini_model' AND value IN ('gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash')"
    )
    cur.execute(
        f"UPDATE settings SET value = 'gemini-3.5-flash-lite' WHERE {key_col} = 'gemini_model' AND value IN ('gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash')"
    )

    # Upgrade legacy Instagram-only seed copy to multi-channel Social Media copy
    cur.execute(
        "UPDATE content_map SET topic = 'AI Agent That Runs Your Social Media Automatically' WHERE topic = 'AI Agent That Runs Your Instagram Automatically'"
    )
    cur.execute(
        "UPDATE hook_bank SET hook_text = 'আমি ৭ দিন ধরে আমার পুরো সোশ্যাল মিডিয়া চ্যানেল একটা AI এজেন্টকে দিয়ে চালালাম!' WHERE hook_text = 'আমি ৭ দিন ধরে আমার পুরো ইনস্টাগ্রাম পেজ একটা AI এজেন্টকে দিয়ে চালালাম!'"
    )
    cur.execute(
        "UPDATE research_outliers SET title = 'An AI Agent That Runs Your Social Media', platform = 'Multi-Channel' WHERE title = 'An AI Agent That Runs Your Instagram'"
    )

    # Backfill empty scheduled_date values across upcoming/recent days so Content Calendar is populated cleanly
    missing_dates = cur.execute("SELECT id, status, created_at FROM reels WHERE scheduled_date = '' ORDER BY id ASC").fetchall()
    if missing_dates:
        today = datetime.now(timezone.utc).date()
        for idx, r in enumerate(missing_dates):
            if r["status"] == "published":
                dt = today - timedelta(days=max(0, 5 - (idx % 6)))
            elif r["status"] == "ready_for_approval":
                dt = today + timedelta(days=(idx % 4) + 1)
            else:
                dt = today + timedelta(days=(idx % 5))
            cur.execute("UPDATE reels SET scheduled_date = ? WHERE id = ?", (dt.isoformat(), r["id"]))

    now = utc_now()
    # Keep legacy global defaults synced
    for key, meta in DEFAULT_SETTINGS.items():
        cur.execute(
            f"""
            INSERT OR IGNORE INTO settings ({key_col}, value, category, secret, label, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (key, str(meta["value"]), meta["category"], 1 if meta["secret"] else 0, meta["label"], now),
        )

    # Seed starter workspace data only if empty
    if cur.execute("SELECT COUNT(*) FROM hook_bank").fetchone()[0] == 0:
        for h in SEED_HOOKS:
            cur.execute(
                """
                INSERT INTO hook_bank (hook_text, category, language, outlier_multiplier, is_winner, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (*h, now),
            )

    if cur.execute("SELECT COUNT(*) FROM content_map").fetchone()[0] == 0:
        for t in SEED_TOPICS:
            cur.execute(
                """
                INSERT INTO content_map (topic, niche, status, language, outlier_score, notes, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (*t, now),
            )

    if cur.execute("SELECT COUNT(*) FROM lessons").fetchone()[0] == 0:
        for l in SEED_LESSONS:
            cur.execute(
                """
                INSERT INTO lessons (lesson_text, category, impact, created_at)
                VALUES (?, ?, ?, ?)
                """,
                (*l, now),
            )

    if cur.execute("SELECT COUNT(*) FROM research_outliers").fetchone()[0] == 0:
        for r in SEED_RESEARCH:
            cur.execute(
                """
                INSERT INTO research_outliers
                (account_handle, title, views, avg_views, multiplier, extracted_hook, platform, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (*r, now),
            )

    conn.commit()
    conn.close()


def provision_user_default_settings(user_id: int) -> None:
    """Auto-saves all recommended business-grade settings for a user upon registration."""
    key_col = "`key`" if is_mysql() else "key"
    conn = get_connection()
    now = utc_now()
    global_rows = {
        r["key"]: r["value"]
        for r in conn.execute(f"SELECT {key_col}, value FROM settings").fetchall()
    }
    is_admin = conn.execute("SELECT role FROM users WHERE id = ?", (user_id,)).fetchone()
    inherit_global = bool(is_admin and is_admin["role"] == "admin")

    for key, meta in DEFAULT_SETTINGS.items():
        default_val = str(meta["value"])
        if inherit_global and global_rows.get(key, "").strip():
            default_val = global_rows[key]
        conn.execute(
            f"""
            INSERT OR IGNORE INTO user_settings (user_id, {key_col}, value, category, secret, label, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (user_id, key, default_val, meta["category"], 1 if meta["secret"] else 0, meta["label"], now),
        )
    conn.commit()
    conn.close()


def reset_user_recommended_settings(user_id: int, preserve_secrets: bool = True) -> Dict[str, Any]:
    """Restores all non-secret studio settings back to Recommended Business Defaults."""
    key_col = "`key`" if is_mysql() else "key"
    provision_user_default_settings(user_id)
    conn = get_connection()
    now = utc_now()
    for key, meta in DEFAULT_SETTINGS.items():
        if preserve_secrets and meta["secret"]:
            continue
        conn.execute(
            f"""
            UPDATE user_settings
            SET value = ?, category = ?, label = ?, updated_at = ?
            WHERE user_id = ? AND {key_col} = ?
            """,
            (str(meta["value"]), meta["category"], meta["label"], now, user_id, key),
        )
    conn.commit()
    conn.close()
    return get_all_settings(raw=False, user_id=user_id)


def mask_secret(val: str) -> str:
    if not val:
        return ""
    if len(val) <= 8:
        return "•" * len(val)
    return f"{val[:4]}{'•' * max(6, len(val) - 8)}{val[-4:]}"


def get_all_settings(raw: bool = False, user_id: Optional[int] = None) -> Dict[str, Any]:
    key_col = "`key`" if is_mysql() else "key"
    if user_id is not None:
        provision_user_default_settings(user_id)
        conn = get_connection()
        rows = conn.execute(
            f"SELECT * FROM user_settings WHERE user_id = ? ORDER BY category, {key_col}",
            (user_id,),
        ).fetchall()
        conn.close()
    else:
        conn = get_connection()
        rows = conn.execute(f"SELECT * FROM settings ORDER BY category, {key_col}").fetchall()
        conn.close()

    if raw:
        merged = {k: str(m["value"]) for k, m in DEFAULT_SETTINGS.items()}
        for row in rows:
            merged[row["key"]] = row["value"]
        if user_id is not None:
            merged["_runtime_user_id"] = str(user_id)
        return merged

    result: List[Dict[str, Any]] = []
    for row in rows:
        is_secret = bool(row["secret"])
        val = row["value"]
        meta = DEFAULT_SETTINGS.get(row["key"], {})
        result.append(
            {
                "key": row["key"],
                "value": mask_secret(val) if is_secret else val,
                "configured": bool(val.strip()),
                "category": meta.get("category", row["category"]),
                "secret": is_secret,
                "label": meta.get("label", row["label"]),
                "recommended": meta.get("recommended", str(meta.get("value", ""))),
                "default_value": "" if is_secret else str(meta.get("value", "")),
                "updated_at": row["updated_at"],
            }
        )
    return {"items": result}


def update_settings(updates: Dict[str, str], user_id: Optional[int] = None) -> Dict[str, Any]:
    key_col = "`key`" if is_mysql() else "key"
    if user_id is not None:
        provision_user_default_settings(user_id)
    conn = get_connection()
    now = utc_now()
    for key, value in updates.items():
        if key not in DEFAULT_SETTINGS:
            continue
        is_secret = bool(DEFAULT_SETTINGS[key]["secret"])
        if is_secret and "•" in value:
            continue
        clean_val = value.strip()
        if user_id is not None:
            conn.execute(
                f"UPDATE user_settings SET value = ?, updated_at = ? WHERE user_id = ? AND {key_col} = ?",
                (clean_val, now, user_id, key),
            )
        else:
            conn.execute(
                f"UPDATE settings SET value = ?, updated_at = ? WHERE {key_col} = ?",
                (clean_val, now, key),
            )
    conn.commit()
    conn.close()
    return get_all_settings(raw=False, user_id=user_id)


def get_platform_oauth_config(provider: str, user_id: Optional[int] = None) -> Dict[str, str]:
    """
    Resolves OAuth Client ID & Secret for 1-click social login in priority order:
      1. User's own saved settings
      2. Global Admin-configured settings (so 1-time Admin setup unlocks 1-click Login for ALL users!)
      3. Server environment variables (.env)
    """
    user_cfg = get_all_settings(raw=True, user_id=user_id) if user_id is not None else {}
    global_cfg = get_all_settings(raw=True, user_id=None)

    mapping = {
        "youtube": ("youtube_client_id", "youtube_client_secret", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"),
        "gdrive": ("gdrive_client_id", "gdrive_client_secret", "GOOGLE_DRIVE_CLIENT_ID", "GOOGLE_DRIVE_CLIENT_SECRET"),
        "meta": ("meta_app_id", "meta_app_secret", "META_APP_ID", "META_APP_SECRET"),
        "instagram": ("instagram_app_id", "instagram_app_secret", "INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET"),
        "tiktok": ("tiktok_client_key", "tiktok_client_secret", "TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"),
    }
    id_key, sec_key, env_id, env_sec = mapping[provider]
    cid = (user_cfg.get(id_key) or global_cfg.get(id_key) or os.getenv(env_id, "")).strip()
    csec = (user_cfg.get(sec_key) or global_cfg.get(sec_key) or os.getenv(env_sec, "")).strip()
    # Smart reuse: Google Drive can reuse existing Google/YouTube OAuth Client ID & Secret!
    if provider == "gdrive" and not (cid and csec):
        cid = (user_cfg.get("youtube_client_id") or global_cfg.get("youtube_client_id") or os.getenv("GOOGLE_CLIENT_ID", "")).strip()
        csec = (user_cfg.get("youtube_client_secret") or global_cfg.get("youtube_client_secret") or os.getenv("GOOGLE_CLIENT_SECRET", "")).strip()
    return {"client_id": cid, "client_secret": csec}


def log_pipeline(reel_id: int, agent_name: str, status: str, message: str, meta: Optional[Dict[str, Any]] = None) -> None:
    conn = get_connection()
    conn.execute(
        """
        INSERT INTO pipeline_logs (reel_id, agent_name, status, message, meta_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (reel_id, agent_name, status, message, json.dumps(meta or {}, ensure_ascii=False), utc_now()),
    )
    conn.commit()
    conn.close()


def ensure_user_default_workspace(user_id: int) -> Dict[str, Any]:
    """Ensures every user has at least one default Brand Workspace."""
    conn = get_connection()
    row = conn.execute(
        "SELECT * FROM workspaces WHERE user_id = ? ORDER BY is_default DESC, id ASC LIMIT 1",
        (user_id,),
    ).fetchone()
    if row:
        conn.close()
        return dict(row)

    now = utc_now()
    cur = conn.execute(
        """
        INSERT INTO workspaces (user_id, name, niche, brand_handle, accent_color, is_default, created_at)
        VALUES (?, ?, ?, ?, ?, 1, ?)
        """,
        (user_id, "Main Brand Studio", "AI Automation & Tech", "@REELFORGE.AI", "#C8FF00", now),
    )
    ws_id = cur.lastrowid
    conn.commit()
    row = conn.execute("SELECT * FROM workspaces WHERE id = ?", (ws_id,)).fetchone()
    conn.close()
    return dict(row)


def list_user_workspaces(user_id: int) -> List[Dict[str, Any]]:
    ensure_user_default_workspace(user_id)
    conn = get_connection()
    rows = conn.execute(
        "SELECT * FROM workspaces WHERE user_id = ? ORDER BY is_default DESC, id ASC",
        (user_id,),
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def resolve_user_workspace_id(user_id: int, requested_ws_id: Optional[int]) -> int:
    """Validates requested workspace belongs to user; falls back to user's default workspace."""
    default_ws = ensure_user_default_workspace(user_id)
    if not requested_ws_id:
        return int(default_ws["id"])
    conn = get_connection()
    row = conn.execute(
        "SELECT id FROM workspaces WHERE id = ? AND user_id = ?",
        (requested_ws_id, user_id),
    ).fetchone()
    conn.close()
    return int(row["id"]) if row else int(default_ws["id"])


def prune_local_backups(retention_days: int = 3, keep_last: int = 5, keep_min_one: bool = True) -> Dict[str, Any]:
    """Deletes local backup files older than retention_days or exceeding keep_last to keep VPS disk clean."""
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    backups = sorted(BACKUP_DIR.glob("reelforge_*backup_*.*"), key=lambda p: p.stat().st_mtime, reverse=True)
    cutoff_ts = time.time() - (max(1, int(retention_days)) * 86400)
    deleted: List[str] = []
    kept = 0
    for idx, p in enumerate(backups):
        is_too_old = p.stat().st_mtime < cutoff_ts
        is_over_cap = idx >= max(1, int(keep_last))
        if (is_too_old or is_over_cap) and not (keep_min_one and kept == 0 and idx == 0):
            try:
                p.unlink()
                deleted.append(p.name)
            except Exception:
                pass
        else:
            kept += 1
    return {"deleted_count": len(deleted), "deleted_files": deleted, "remaining": kept}


def create_db_backup(keep_last: int = 5, retention_days: int = 3) -> Dict[str, Any]:
    """Creates a safe online backup snapshot (SQLite .db OR MySQL JSON snapshot) and auto-prunes old files."""
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")

    if is_mysql():
        dest = BACKUP_DIR / f"reelforge_mysql_backup_{stamp}.json"
        conn = get_connection()
        dump: Dict[str, Any] = {"engine": "mysql", "exported_at": utc_now(), "tables": {}}
        for tbl in (
            "users",
            "workspaces",
            "settings",
            "user_settings",
            "hook_bank",
            "content_map",
            "lessons",
            "research_outliers",
            "reels",
            "pipeline_logs",
            "scheduler_runs",
            "skill_evolutions",
            "intelligence_runs",
        ):
            try:
                dump["tables"][tbl] = [dict(r) for r in conn.execute(f"SELECT * FROM {tbl}").fetchall()]
            except Exception:
                dump["tables"][tbl] = []
        conn.close()
        dest.write_text(json.dumps(dump, ensure_ascii=False, indent=2), encoding="utf-8")
    else:
        dest = BACKUP_DIR / f"reelforge_backup_{stamp}.db"
        src_conn = sqlite3.connect(str(DB_PATH))
        dst_conn = sqlite3.connect(str(dest))
        try:
            src_conn.backup(dst_conn)
        finally:
            dst_conn.close()
            src_conn.close()

    pruned = prune_local_backups(retention_days=retention_days, keep_last=keep_last, keep_min_one=True)
    size_kb = round(dest.stat().st_size / 1024.0, 1) if dest.exists() else 0.0
    return {
        "filename": dest.name,
        "path": str(dest),
        "size_kb": size_kb,
        "created_at": utc_now(),
        "pruned_local": pruned["deleted_count"],
        "total_backups": pruned["remaining"],
    }


def list_db_backups() -> List[Dict[str, Any]]:
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    backups = sorted(BACKUP_DIR.glob("reelforge_*backup_*.*"), key=lambda p: p.stat().st_mtime, reverse=True)
    items: List[Dict[str, Any]] = []
    for p in backups[:15]:
        st = p.stat()
        items.append(
            {
                "filename": p.name,
                "size_kb": round(st.st_size / 1024.0, 1),
                "created_at": datetime.fromtimestamp(st.st_mtime, tz=timezone.utc).isoformat(),
            }
        )
    return items

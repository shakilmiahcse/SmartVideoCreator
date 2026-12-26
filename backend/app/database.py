from __future__ import annotations

import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
MEDIA_DIR = DATA_DIR / "media"
DB_PATH = DATA_DIR / "reelforge.db"

DATA_DIR.mkdir(parents=True, exist_ok=True)
MEDIA_DIR.mkdir(parents=True, exist_ok=True)


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


DEFAULT_SETTINGS: Dict[str, Dict[str, Any]] = {
    # AI Brain Providers
    "anthropic_api_key": {"value": "", "category": "ai", "secret": True, "label": "Claude (Anthropic) API Key"},
    "claude_model": {"value": "claude-sonnet-4-20250514", "category": "ai", "secret": False, "label": "Claude Model"},
    "gemini_api_key": {"value": "", "category": "ai", "secret": True, "label": "Google Gemini API Key"},
    "gemini_model": {"value": "gemini-2.5-flash", "category": "ai", "secret": False, "label": "Gemini Model"},
    "openai_api_key": {"value": "", "category": "ai", "secret": True, "label": "OpenAI API Key"},
    "openai_model": {"value": "gpt-4o-mini", "category": "ai", "secret": False, "label": "OpenAI Model"},
    "primary_llm": {"value": "claude", "category": "ai", "secret": False, "label": "Primary Script & Agent Brain"},
    # Voiceover / TTS
    "tts_provider": {"value": "edge_tts", "category": "voice", "secret": False, "label": "Voiceover Engine"},
    "elevenlabs_api_key": {"value": "", "category": "voice", "secret": True, "label": "ElevenLabs API Key"},
    "elevenlabs_voice_id": {"value": "pNInz6obpgDQGcFmaJgB", "category": "voice", "secret": False, "label": "ElevenLabs Voice ID"},
    "edge_voice_en": {"value": "en-GB-RyanNeural", "category": "voice", "secret": False, "label": "Edge-TTS Voice (English)"},
    "edge_voice_bn": {"value": "bn-BD-PradeepNeural", "category": "voice", "secret": False, "label": "Edge-TTS Voice (Bengali)"},
    # Visual & Image Generation
    "image_provider": {"value": "motion_cards", "category": "visual", "secret": False, "label": "Visual Rendering Engine"},
    "enable_frame_check": {"value": "true", "category": "visual", "secret": False, "label": "AI Vision Frame QA Check"},
    "brand_handle": {"value": "@REELFORGE.AI", "category": "visual", "secret": False, "label": "Brand Watermark Handle"},
    "accent_color": {"value": "#C8FF00", "category": "visual", "secret": False, "label": "Brand Accent Color"},
    # Approval (Telegram)
    "telegram_bot_token": {"value": "", "category": "approval", "secret": True, "label": "Telegram Bot Token"},
    "telegram_chat_id": {"value": "", "category": "approval", "secret": False, "label": "Telegram Chat ID"},
    "auto_send_telegram": {"value": "true", "category": "approval", "secret": False, "label": "Auto-send rendered reel to Telegram"},
    # Social Publishing & Research
    "youtube_api_key": {"value": "", "category": "publishing", "secret": True, "label": "YouTube Data API v3 Key"},
    "postiz_api_key": {"value": "", "category": "publishing", "secret": True, "label": "Postiz / Scheduler API Key"},
    "postiz_endpoint": {"value": "https://api.postiz.com/public/v1/posts", "category": "publishing", "secret": False, "label": "Postiz / Webhook Publish URL"},
    "meta_access_token": {"value": "", "category": "publishing", "secret": True, "label": "Meta Graph API Access Token"},
    "meta_ig_account_id": {"value": "", "category": "publishing", "secret": False, "label": "Instagram Business Account ID"},
    "tiktok_access_token": {"value": "", "category": "publishing", "secret": True, "label": "TikTok Content API Token"},
    "manychat_api_key": {"value": "", "category": "publishing", "secret": True, "label": "ManyChat API Key (Safe Auto-DM)"},
    # Schedule
    "daily_research_time": {"value": "06:00", "category": "schedule", "secret": False, "label": "Daily Research Trigger"},
    "daily_publish_time": {"value": "19:00", "category": "schedule", "secret": False, "label": "Optimal Publish Window"},
    "default_niche": {"value": "AI Automation & Tech", "category": "schedule", "secret": False, "label": "Default Content Niche"},
    "default_language": {"value": "en", "category": "schedule", "secret": False, "label": "Default Reel Language"},
}


SEED_HOOKS = [
    ("I let an AI agent run my entire content workflow for 7 days", "Story / Experiment", "en", 14.2, 1),
    ("Stop editing short-form videos by hand in 2026", "Contrarian / Stop", "en", 11.8, 1),
    ("Nobody shows you this 1 automation setting that saves 10 hours a week", "Curiosity Gap", "en", 10.5, 1),
    ("3 free AI tools that feel illegal to use for reels", "Listicle / Value", "en", 9.4, 1),
    ("Would you let an AI agent write, edit, and post your reels while you sleep?", "Question Hook", "en", 12.6, 1),
    ("আমি ৭ দিন ধরে আমার পুরো ইনস্টাগ্রাম পেজ একটা AI এজেন্টকে দিয়ে চালালাম!", "Story / Experiment", "bn", 13.5, 1),
    ("এখনো হাতে ভিডিও এডিট করছেন? এই একটা AI পাইপলাইন আপনার ১০ ঘণ্টা বাঁচাবে!", "Question Hook", "bn", 11.2, 1),
    ("কেউ আপনাকে এই গোপন AI অটোমেশন সেটিংসটা দেখায় না!", "Curiosity Gap", "bn", 10.9, 1),
]

SEED_TOPICS = [
    ("AI Agent That Runs Your Instagram Automatically", "AI Automation & Tech", "not_yet", "en", 12.4, "High-intent workflow breakdown"),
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
    ("@andiexplains", "An AI Agent That Runs Your Instagram", 412000, 34000, 12.1, "At 6am, the research agent checks the last 30 reels...", "YouTube / IG"),
    ("@techflow.ai", "Stop Editing Videos Manually — Use This Local Stack", 285000, 26000, 11.0, "Stop editing videos by hand.", "Instagram"),
    ("@buildwithai", "Why 90% of AI Reels Flop (And How to Fix It)", 198000, 19000, 10.4, "Nobody tells you why AI videos lose reach...", "TikTok"),
    ("@creatorops", "How I Replaced 5 Paid SaaS Tools With One Python Script", 330000, 31000, 10.6, "I canceled $300/month in subscriptions with one script.", "YouTube Shorts"),
]


def init_db() -> None:
    conn = get_connection()
    cur = conn.cursor()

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
            platforms_json TEXT NOT NULL DEFAULT '["instagram","tiktok","youtube_shorts"]',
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
        """
    )

    now = utc_now()
    for key, meta in DEFAULT_SETTINGS.items():
        cur.execute(
            """
            INSERT OR IGNORE INTO settings (key, value, category, secret, label, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (key, str(meta["value"]), meta["category"], 1 if meta["secret"] else 0, meta["label"], now),
        )

    # Seed starter data only if empty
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


def mask_secret(val: str) -> str:
    if not val:
        return ""
    if len(val) <= 8:
        return "•" * len(val)
    return f"{val[:4]}{'•' * max(6, len(val) - 8)}{val[-4:]}"


def get_all_settings(raw: bool = False) -> Dict[str, Any]:
    conn = get_connection()
    rows = conn.execute("SELECT * FROM settings ORDER BY category, key").fetchall()
    conn.close()
    if raw:
        return {row["key"]: row["value"] for row in rows}
    result: List[Dict[str, Any]] = []
    for row in rows:
        is_secret = bool(row["secret"])
        val = row["value"]
        result.append(
            {
                "key": row["key"],
                "value": mask_secret(val) if is_secret else val,
                "configured": bool(val.strip()),
                "category": row["category"],
                "secret": is_secret,
                "label": row["label"],
                "updated_at": row["updated_at"],
            }
        )
    return {"items": result}


def update_settings(updates: Dict[str, str]) -> Dict[str, Any]:
    conn = get_connection()
    now = utc_now()
    for key, value in updates.items():
        row = conn.execute("SELECT secret FROM settings WHERE key = ?", (key,)).fetchone()
        if not row:
            continue
        # Avoid overwriting secret with masked placeholder
        if bool(row["secret"]) and "•" in value:
            continue
        conn.execute(
            "UPDATE settings SET value = ?, updated_at = ? WHERE key = ?",
            (value.strip(), now, key),
        )
    conn.commit()
    conn.close()
    return get_all_settings(raw=False)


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

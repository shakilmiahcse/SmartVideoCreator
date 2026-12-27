from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, List

from app.database import MEDIA_DIR, get_all_settings, get_connection, utc_now
from app.services.visual_service import render_cover_thumbnail


EXTRA_RESEARCH = [
    ("@ai.builders", "I Replaced My Video Editor With 1 Local Python Script", 520000, 36000, 14.4, "I canceled $400/mo in editing apps with one local script.", "YouTube Shorts"),
    ("@growthops", "This 3-Second Hook Formula Doubled My Reel Retention", 390000, 31000, 12.6, "Watch the first 2 seconds of this reel — here is why you didn't scroll.", "Instagram"),
    ("@bangla.ai", "ফ্রি নিউরাল ভয়েস দিয়ে অটোনোমাস রিল বানানোর সিক্রেট", 245000, 21000, 11.7, "টাকা ছাড়াই স্টুডিও কোয়ালিটি ভয়েস আর অটো ক্যাপশন!", "Instagram"),
    ("@devstudio", "Claude + FFmpeg: Fully Automated Faceless Reels", 310000, 29000, 10.7, "Every morning at 6am, my server renders a new vertical reel.", "TikTok"),
    ("@visualcraft", "Why Stick-Figure Explainers Beat Fancy 3D Reels", 175000, 18500, 9.5, "Stop over-editing your reels — simple visuals win 3x more saves.", "YouTube Shorts"),
    ("@solofounder", "1-Tap Telegram Approval Flow for Busy Creators", 218000, 20000, 10.9, "My AI texts me a finished reel every evening. I just tap Yes.", "Instagram"),
]


DEMO_REELS: List[Dict[str, Any]] = [
    {
        "title": "I Let an AI Agent Run My Reels for 7 Days",
        "topic": "Autonomous 7-Day AI Content Experiment",
        "niche": "AI Automation & Tech",
        "language": "en",
        "style": "motion_cards",
        "hook_used": "I let an AI agent run my entire content workflow for 7 days",
        "cover_headline": "7 DAYS OF AI REELS",
        "caption": "7 days, 0 manual timeline edits. Comment 'AGENT' for the full local stack! #AIAgents #Automation #Reels",
        "status": "published",
        "current_step": "published",
        "progress": 100,
        "duration_sec": 38.4,
        "platforms": ["instagram", "tiktok", "youtube_shorts"],
        "scheduled_time": "19:00",
        "approval_status": "approved",
        "telegram_sent": 1,
        "views": 184200,
        "shares": 2410,
        "saves": 4180,
        "follows": 612,
        "verdict": "hit",
        "ab_hooks": [
            "This local AI builds my reels while I sleep.",
            "Would you let Claude edit and post your reels?",
            "I stopped manual editing for 7 days — here are the numbers.",
        ],
    },
    {
        "title": "Stop Editing Short Videos Manually in 2026",
        "topic": "Local FFmpeg + Neural TTS Zero-Cost Pipeline",
        "niche": "AI Automation & Tech",
        "language": "en",
        "style": "stick_figures",
        "hook_used": "Stop editing short-form videos by hand in 2026",
        "cover_headline": "STOP MANUAL EDITING",
        "caption": "Local Python + FFmpeg + Kinetic Captions in 28 seconds. Comment 'AGENT'! #CreatorOps #FFmpeg",
        "status": "published",
        "current_step": "published",
        "progress": 100,
        "duration_sec": 34.8,
        "platforms": ["instagram", "youtube_shorts"],
        "scheduled_time": "19:00",
        "approval_status": "approved",
        "telegram_sent": 1,
        "views": 142800,
        "shares": 1840,
        "saves": 3290,
        "follows": 428,
        "verdict": "hit",
        "ab_hooks": [
            "Why are you still cutting captions by hand?",
            "28 seconds from raw idea to 1080p vertical reel.",
            "The free local stack replacing $200/mo editing SaaS.",
        ],
    },
    {
        "title": "5 AI Chrome Extensions Nobody Uses",
        "topic": "Generic Browser Extensions Listicle",
        "niche": "AI Automation & Tech",
        "language": "en",
        "style": "linocut",
        "hook_used": "3 free AI tools that feel illegal to use for reels",
        "cover_headline": "5 HIDDEN AI TOOLS",
        "caption": "Quick list of tools to speed up your workflow. Comment 'AGENT' for links.",
        "status": "published",
        "current_step": "published",
        "progress": 100,
        "duration_sec": 44.1,
        "platforms": ["instagram", "tiktok"],
        "scheduled_time": "18:00",
        "approval_status": "approved",
        "telegram_sent": 1,
        "views": 6400,
        "shares": 42,
        "saves": 89,
        "follows": 14,
        "verdict": "flop",
        "ab_hooks": [],
    },
    {
        "title": "কম খরচে লোকাল পিসিতে AI রিল ফ্যাক্টরি",
        "topic": "কম খরচে লোকাল পিসিতে AI দিয়ে রিল বানানোর সিক্রেট",
        "niche": "AI Automation & Tech",
        "language": "bn",
        "style": "blocky_3d",
        "hook_used": "আমি ৭ দিন ধরে আমার পুরো সোশ্যাল মিডিয়া চ্যানেল একটা AI এজেন্টকে দিয়ে চালালাম!",
        "cover_headline": "লোকাল AI রিল ফ্যাক্টরি",
        "caption": "নিজের পিসি বা VPS-এ ফ্রি নিউরাল ভয়েস ও কাইনেটিক ক্যাপশনসহ রিল! গাইড পেতে কমেন্ট করুন 'AGENT'। #BanglaAI #Reels",
        "status": "ready_for_approval",
        "current_step": "awaiting_approval",
        "progress": 100,
        "duration_sec": 41.2,
        "platforms": ["instagram", "tiktok", "youtube_shorts", "facebook_reels"],
        "scheduled_time": "19:00",
        "approval_status": "pending",
        "telegram_sent": 1,
        "views": 0,
        "shares": 0,
        "saves": 0,
        "follows": 0,
        "verdict": "pending",
        "ab_hooks": [],
    },
    {
        "title": "1-Tap Telegram Approval Workflow Explained",
        "topic": "Human-in-the-Loop Telegram Video Publishing",
        "niche": "AI Automation & Tech",
        "language": "en",
        "style": "cats",
        "hook_used": "Would you let an AI agent write, edit, and post your reels while you sleep?",
        "cover_headline": "1-TAP TELEGRAM YES",
        "caption": "Zero risk of bad AI posts — review on Telegram and tap Yes. Comment 'AGENT'! #TelegramBot #AIAgent",
        "status": "ready_for_approval",
        "current_step": "awaiting_approval",
        "progress": 100,
        "duration_sec": 36.5,
        "platforms": ["instagram", "tiktok", "youtube_shorts"],
        "scheduled_time": "19:00",
        "approval_status": "pending",
        "telegram_sent": 1,
        "views": 0,
        "shares": 0,
        "saves": 0,
        "follows": 0,
        "verdict": "pending",
        "ab_hooks": [],
    },
]


def _make_demo_script(item: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "title": item["title"],
        "cover_headline": item["cover_headline"],
        "hook": item["hook_used"],
        "caption": item["caption"],
        "scenes": [
            {
                "step_label": "01 · HOOK",
                "headline": item["cover_headline"],
                "bullet_points": ["Pattern-interrupt opener", "High-retention 2s visual"],
                "narration": item["hook_used"],
                "visual_prompt": f"{item['style']} glowing workflow card",
                "metric_badge": "10× HOOK",
            },
            {
                "step_label": "02 · SYSTEM",
                "headline": "Automated Local Pipeline",
                "bullet_points": ["Claude Script + Fact Check", "Neural Voice + Synced Captions"],
                "narration": f"Here is how the {item['topic']} workflow runs automatically end-to-end.",
                "visual_prompt": f"{item['style']} pipeline architecture",
                "metric_badge": "1080p",
            },
            {
                "step_label": "03 · PROOF & CTA",
                "headline": "1-Tap Approve & Scale",
                "bullet_points": ["Peak 7PM Multi-Post", "+3d Self-Learning Loop"],
                "narration": "Review on Telegram, tap Yes, and let analytics optimize tomorrow's reel. Comment AGENT!",
                "visual_prompt": f"{item['style']} growth chart and approval button",
                "metric_badge": "COMMENT AGENT",
            },
        ],
    }


def seed_rich_demo_data(force: bool = False) -> Dict[str, int]:
    """Populates realistic reels (with real PNG covers), outliers, and analytics so every view looks alive."""
    conn = get_connection()
    now = utc_now()
    settings = get_all_settings(raw=True)

    # Seed extra research outliers if fewer than 8
    added_research = 0
    if force or conn.execute("SELECT COUNT(*) FROM research_outliers").fetchone()[0] < 8:
        existing_titles = {r["title"] for r in conn.execute("SELECT title FROM research_outliers").fetchall()}
        for row in EXTRA_RESEARCH:
            if row[1] not in existing_titles:
                conn.execute(
                    """
                    INSERT INTO research_outliers
                    (account_handle, title, views, avg_views, multiplier, extracted_hook, platform, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (*row, now),
                )
                added_research += 1

    # Find an existing playable mp4 if available so demo reels can even play real video!
    existing_mp4 = ""
    for candidate in MEDIA_DIR.glob("reel_*/final_reel.mp4"):
        existing_mp4 = f"/media/{candidate.parent.name}/final_reel.mp4"
        break

    added_reels = 0
    reel_count = conn.execute("SELECT COUNT(*) FROM reels").fetchone()[0]
    if force or reel_count < 4:
        existing_reel_titles = {r["title"] for r in conn.execute("SELECT title FROM reels").fetchall()}
        for item in DEMO_REELS:
            if item["title"] in existing_reel_titles:
                continue
            script_data = _make_demo_script(item)
            fact_checks = [
                {
                    "claim": "Local FFmpeg + Neural TTS renders 1080×1920 vertical reels without paid SaaS.",
                    "status": "verified",
                    "reason": "Verified against local pipeline benchmark (28s render).",
                    "rewritten_claim": "Local FFmpeg + Neural TTS renders 1080×1920 vertical reels without paid SaaS.",
                },
                {
                    "claim": "Saves 10+ hours every week automatically.",
                    "status": "rewritten",
                    "reason": "Replaced broad numeric estimate with concrete workflow automation claim.",
                    "rewritten_claim": "Automates repetitive scripting, captioning, and vertical export steps.",
                },
            ]
            frame_checks = [
                {"scene": i + 1, "status": "passed", "engine": "local_visual_qa", "note": "1080×1920 layout verified ✓"}
                for i in range(3)
            ]

            cur = conn.execute(
                """
                INSERT INTO reels (
                    title, topic, niche, language, style, hook_used,
                    script_json, fact_check_json, frame_check_json, caption, cta_keyword,
                    status, current_step, progress, video_path, cover_path, audio_path,
                    duration_sec, platforms_json, scheduled_time, approval_status,
                    telegram_sent, views, shares, saves, follows, verdict, ab_hooks_json,
                    created_at, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'AGENT', ?, ?, ?, ?, '', '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    item["title"],
                    item["topic"],
                    item["niche"],
                    item["language"],
                    item["style"],
                    item["hook_used"],
                    json.dumps(script_data, ensure_ascii=False),
                    json.dumps(fact_checks, ensure_ascii=False),
                    json.dumps(frame_checks, ensure_ascii=False),
                    item["caption"],
                    item["status"],
                    item["current_step"],
                    item["progress"],
                    existing_mp4,
                    item["duration_sec"],
                    json.dumps(item["platforms"]),
                    item["scheduled_time"],
                    item["approval_status"],
                    item["telegram_sent"],
                    item["views"],
                    item["shares"],
                    item["saves"],
                    item["follows"],
                    item["verdict"],
                    json.dumps(item["ab_hooks"], ensure_ascii=False),
                    now,
                    now,
                ),
            )
            rid = cur.lastrowid
            rdir = MEDIA_DIR / f"reel_{rid}"
            rdir.mkdir(parents=True, exist_ok=True)
            cover_file = rdir / "cover.png"
            render_cover_thumbnail(
                cover_headline=item["cover_headline"],
                topic=item["topic"],
                style=item["style"],
                language=item["language"],
                settings=settings,
                out_path=cover_file,
            )
            conn.execute(
                "UPDATE reels SET cover_path = ? WHERE id = ?",
                (f"/media/reel_{rid}/cover.png", rid),
            )
            conn.execute(
                """
                INSERT INTO pipeline_logs (reel_id, agent_name, status, message, meta_json, created_at)
                VALUES (?, 'Pipeline Engine', 'completed', ?, '{}', ?)
                """,
                (rid, f"Rendered {item['style']} vertical reel ({item['duration_sec']}s) — status: {item['status']}.", now),
            )
            added_reels += 1

    conn.commit()
    conn.close()
    return {"added_reels": added_reels, "added_research": added_research}

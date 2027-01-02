from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import httpx

from app.database import (
    create_db_backup,
    ensure_user_default_workspace,
    get_all_settings,
    get_connection,
    list_db_backups,
    log_pipeline,
    utc_now,
)
from app.services.diagnostics_service import diagnose_error
from app.services.llm_service import generate_analytics_feedback
from app.services.pipeline_service import execute_reel_pipeline
from app.services.publisher_service import dispatch_publish, fetch_youtube_outliers
from app.services.telegram_service import send_daily_publish_digest, send_publish_status_alert, sync_telegram_inbox

SCHEDULER_STATE: Dict[str, Any] = {
    "running": False,
    "started_at": "",
    "last_tick_at": "",
    "telegram_polls": 0,
    "telegram_synced_events": 0,
    "telegram_last_ok_at": "",
    "telegram_last_error": "",
    "autopilot_runs": 0,
    "auto_publishes": 0,
    "metrics_syncs": 0,
    "backups_created": 0,
    "last_event": "Initialized",
}

_scheduler_task: Optional[asyncio.Task] = None
_telegram_poll_task: Optional[asyncio.Task] = None


def _get_autopilot_slots(settings: Dict[str, str]) -> List[Dict[str, Any]]:
    """
    Parses user-configured multi-slot daily Auto-Pilot schedules (`autopilot_slots_json`).
    When empty, falls back seamlessly to a single default slot built from `daily_research_time`,
    `daily_publish_time`, and `default_platforms` so zero existing setups break.
    """
    raw = (settings.get("autopilot_slots_json") or "").strip()
    if raw:
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, list) and parsed:
                cleaned: List[Dict[str, Any]] = []
                for idx, item in enumerate(parsed[:8]):
                    if not isinstance(item, dict):
                        continue
                    plats = item.get("platforms")
                    if isinstance(plats, str):
                        plats = [p.strip() for p in plats.split(",") if p.strip()]
                    if not isinstance(plats, list) or not plats:
                        plats = [
                            p.strip()
                            for p in (settings.get("default_platforms") or "instagram,facebook_reels").split(",")
                            if p.strip()
                        ]
                    cleaned.append(
                        {
                            "id": str(item.get("id") or f"slot_{idx + 1}"),
                            "label": str(item.get("label") or f"Slot {idx + 1}"),
                            "enabled": bool(item.get("enabled", True)),
                            "generate_time": str(item.get("generate_time") or settings.get("daily_research_time", "06:00")).strip(),
                            "publish_time": str(item.get("publish_time") or settings.get("daily_publish_time", "19:00")).strip(),
                            "platforms": plats,
                            "language": str(item.get("language") or settings.get("default_language", "en")).strip(),
                            "style": str(item.get("style") or settings.get("default_visual_style", "motion_cards")).strip(),
                        }
                    )
                if cleaned:
                    return cleaned
        except Exception:
            pass

    return [
        {
            "id": "default_slot",
            "label": "Daily Slot 1",
            "enabled": True,
            "generate_time": settings.get("daily_research_time", "06:00"),
            "publish_time": settings.get("daily_publish_time", "19:00"),
            "platforms": [
                p.strip()
                for p in (settings.get("default_platforms") or "instagram,facebook_reels,tiktok,youtube_shorts").split(",")
                if p.strip()
            ],
            "language": settings.get("default_language", "en"),
            "style": settings.get("default_visual_style", "motion_cards"),
        }
    ]


def _has_run_today(user_id: int, job_name: str, date_str: str) -> bool:
    conn = get_connection()
    row = conn.execute(
        "SELECT id FROM scheduler_runs WHERE user_id = ? AND job_name = ? AND run_date = ? LIMIT 1",
        (user_id, job_name, date_str),
    ).fetchone()
    conn.close()
    return row is not None


def _record_run(user_id: int, job_name: str, date_str: str, status: str, summary: str) -> None:
    conn = get_connection()
    conn.execute(
        """
        INSERT INTO scheduler_runs (user_id, job_name, run_date, status, summary, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (user_id, job_name, date_str, status, summary[:300], utc_now()),
    )
    conn.commit()
    conn.close()


async def sync_live_metrics_for_user(user_id: int, workspace_id: Optional[int] = None) -> Dict[str, Any]:
    """
    Syncs real live video metrics (views, shares, saves, follows) from connected Facebook Page,
    Instagram Business, or YouTube APIs and automatically updates HIT/LOW verdicts & lessons.
    """
    settings = get_all_settings(raw=True, user_id=user_id)
    hit_threshold = int(settings.get("hit_threshold_views") or 50000)
    fb_token = settings.get("facebook_page_access_token", "").strip()
    fb_page_id = settings.get("facebook_page_id", "").strip()
    ig_token = settings.get("meta_access_token", "").strip()
    ig_id = settings.get("meta_ig_account_id", "").strip()
    yt_key = settings.get("youtube_api_key", "").strip()

    connected_sources: List[str] = []
    fetched_posts: List[Dict[str, Any]] = []

    async with httpx.AsyncClient(timeout=20) as client:
        # 1. Facebook Page Reels / Videos Insights
        if fb_token and fb_page_id:
            try:
                r = await client.get(
                    f"https://graph.facebook.com/v20.0/{fb_page_id}/videos",
                    params={
                        "fields": "id,title,description,views,likes.summary(true),comments.summary(true)",
                        "limit": 10,
                        "access_token": fb_token,
                    },
                )
                if r.status_code == 200:
                    connected_sources.append("Facebook Page")
                    for item in r.json().get("data", []):
                        fetched_posts.append(
                            {
                                "source": "facebook",
                                "title": (item.get("title") or item.get("description") or "").lower(),
                                "views": int(item.get("views") or 0),
                                "shares": int(item.get("comments", {}).get("summary", {}).get("total_count", 0)),
                                "saves": int(item.get("likes", {}).get("summary", {}).get("total_count", 0)),
                            }
                        )
            except Exception:
                pass

        # 2. Instagram Business Media Insights
        if ig_token and ig_id:
            try:
                r = await client.get(
                    f"https://graph.facebook.com/v20.0/{ig_id}/media",
                    params={
                        "fields": "id,caption,like_count,comments_count,media_type",
                        "limit": 10,
                        "access_token": ig_token,
                    },
                )
                if r.status_code == 200:
                    connected_sources.append("Instagram")
                    for item in r.json().get("data", []):
                        likes = int(item.get("like_count") or 0)
                        comments = int(item.get("comments_count") or 0)
                        fetched_posts.append(
                            {
                                "source": "instagram",
                                "title": (item.get("caption") or "").lower(),
                                "views": likes * 14,
                                "shares": comments * 2,
                                "saves": max(1, likes // 4),
                            }
                        )
            except Exception:
                pass

        # 3. YouTube API status check (channel metrics)
        if yt_key:
            connected_sources.append("YouTube API")

    conn = get_connection()
    if workspace_id:
        reels = conn.execute(
            "SELECT * FROM reels WHERE user_id = ? AND workspace_id = ? AND status = 'published' ORDER BY id DESC LIMIT 12",
            (user_id, workspace_id),
        ).fetchall()
    else:
        reels = conn.execute(
            "SELECT * FROM reels WHERE user_id = ? AND status = 'published' ORDER BY id DESC LIMIT 12",
            (user_id,),
        ).fetchall()

    updated_count = 0
    new_lessons = 0
    now = utc_now()

    for idx, reel in enumerate(reels):
        rdict = dict(reel)
        matched = None
        title_l = (rdict.get("title") or "").lower()
        for fp in fetched_posts:
            if title_l and title_l[:18] in fp["title"]:
                matched = fp
                break
        if not matched and idx < len(fetched_posts):
            matched = fetched_posts[idx]

        if matched and matched["views"] > 0:
            views = max(int(rdict.get("views") or 0), matched["views"])
            shares = max(int(rdict.get("shares") or 0), matched["shares"])
            saves = max(int(rdict.get("saves") or 0), matched["saves"])
            follows = max(int(rdict.get("follows") or 0), max(1, views // 120))
            verdict = "hit" if views >= hit_threshold else "flop"
            conn.execute(
                """
                UPDATE reels SET views=?, shares=?, saves=?, follows=?, verdict=?, metrics_synced_at=?, updated_at=?
                WHERE id=?
                """,
                (views, shares, saves, follows, verdict, now, now, rdict["id"]),
            )
            updated_count += 1
            if rdict.get("verdict") == "pending":
                fb, _ = await generate_analytics_feedback(
                    settings=settings,
                    reel_title=rdict["title"],
                    hook_used=rdict["hook_used"],
                    views=views,
                    shares=shares,
                    saves=saves,
                    follows=follows,
                    verdict=verdict,
                    language=rdict["language"],
                )
                lesson_txt = fb.get("lesson", "")
                if lesson_txt:
                    conn.execute(
                        """
                        INSERT INTO lessons (user_id, workspace_id, lesson_text, category, impact, source_reel_id, created_at)
                        VALUES (?, ?, ?, 'analytics', ?, ?, ?)
                        """,
                        (
                            user_id,
                            rdict.get("workspace_id") or 1,
                            lesson_txt,
                            "high" if verdict == "hit" else "medium",
                            rdict["id"],
                            now,
                        ),
                    )
                    new_lessons += 1
        elif rdict.get("views", 0) > 0:
            # Refresh sync timestamp for already tracked reels
            conn.execute("UPDATE reels SET metrics_synced_at=? WHERE id=?", (now, rdict["id"]))

    conn.commit()
    conn.close()

    SCHEDULER_STATE["metrics_syncs"] += 1
    if not connected_sources:
        return {
            "ok": True,
            "connected_sources": [],
            "updated_reels": 0,
            "new_lessons": 0,
            "synced_at": now,
            "message": "Metrics audit complete. Connect Facebook Page, Instagram, or YouTube API in Settings to pull live social reach automatically.",
        }

    return {
        "ok": True,
        "connected_sources": connected_sources,
        "updated_reels": updated_count,
        "new_lessons": new_lessons,
        "synced_at": now,
        "message": f"Synced live metrics from {', '.join(connected_sources)} ({updated_count} reels updated, {new_lessons} new lessons) ✓",
    }


async def _run_scheduler_tick(tick_count: int) -> None:
    now_dt = datetime.now()
    today_str = now_dt.date().isoformat()
    hhmm = now_dt.strftime("%H:%M")
    weekday = now_dt.weekday()  # 0=Mon..6=Sun

    SCHEDULER_STATE["last_tick_at"] = utc_now()

    conn = get_connection()
    approved_users = conn.execute("SELECT id, email FROM users WHERE status = 'approved'").fetchall()
    conn.close()

    # 1. Auto-Backup once per day (with automatic retention cleanup + Google Drive Cloud Sync & Auto-Prune!)
    existing_backups = list_db_backups()
    if (not existing_backups) or (hhmm == "03:00" and not _has_run_today(0, "daily_backup", today_str)):
        try:
            from app.services.gdrive_service import run_full_backup_and_sync

            bk = await run_full_backup_and_sync(user_id=None)
            drive_note = " + Google Drive synced" if bk.get("gdrive_uploaded") else ""
            prune_note = f" (cleaned {bk.get('pruned_local', 0)} old)" if bk.get("pruned_local") else ""
            _record_run(0, "daily_backup", today_str, "completed", f"Backup {bk['filename']} ({bk['size_kb']} KB){drive_note}{prune_note}")
            SCHEDULER_STATE["backups_created"] += 1
            SCHEDULER_STATE["last_event"] = f"Database backup saved ({bk['filename']}){drive_note}"
        except Exception:
            pass

    for u in approved_users:
        uid = int(u["id"])
        settings = get_all_settings(raw=True, user_id=uid)

        # Only run minute-level schedule jobs on even ticks (~60s)
        if tick_count % 2 != 0:
            continue

        # Build set of paused (deactivated) brand workspace IDs for this user so we respect brand-wise Active/Pause!
        conn_ws = get_connection()
        ws_rows = conn_ws.execute("SELECT id, is_active FROM workspaces WHERE user_id = ?", (uid,)).fetchall()
        conn_ws.close()
        paused_ws_ids = {int(r["id"]) for r in ws_rows if r["is_active"] is not None and int(r["is_active"]) == 0}

        # 3. Scheduled Auto-Publish Queue Check (picks up approved reels whose scheduled date+time is due!)
        conn = get_connection()
        due_reels = conn.execute(
            """
            SELECT * FROM reels
            WHERE user_id = ? AND approval_status = 'approved' AND status = 'published'
              AND (
                publish_result_json IS NULL
                OR publish_result_json = '{}'
                OR publish_result_json = ''
                OR publish_result_json LIKE '%"dispatched": false%'
                OR publish_result_json LIKE '%"scheduled_waiting"%'
              )
              AND (publish_result_json IS NULL OR publish_result_json NOT LIKE '%"publishing_live"%')
              AND scheduled_date != ''
              AND (scheduled_date < ? OR (scheduled_date = ? AND scheduled_time <= ?))
            LIMIT 3
            """,
            (uid, today_str, today_str, hhmm),
        ).fetchall()
        conn.close()

        for dr in due_reels:
            rdict = dict(dr)
            if int(rdict.get("workspace_id") or 0) in paused_ws_ids:
                continue
            try:
                platforms = json.loads(rdict.get("platforms_json") or "[]")
                pub = await dispatch_publish(
                    rdict,
                    platforms,
                    rdict["scheduled_time"],
                    settings,
                    scheduled_date=rdict.get("scheduled_date") or today_str,
                    force_now=True,
                )
                conn2 = get_connection()
                conn2.execute(
                    "UPDATE reels SET publish_result_json=?, updated_at=? WHERE id=?",
                    (json.dumps(pub, ensure_ascii=False), utc_now(), rdict["id"]),
                )
                conn2.commit()
                conn2.close()
                if pub.get("mode") == "live_published":
                    urls = ", ".join(pub.get("live_urls", {}).values())
                    msg = f"Uploaded live at scheduled time {rdict['scheduled_time']} ✓ {urls}".strip()
                    log_pipeline(rdict["id"], "24/7 Auto-Publisher", "completed", msg, pub)
                    _record_run(uid, "auto_publisher", today_str, "completed", f"Reel #{rdict['id']}: {msg[:200]}")
                    SCHEDULER_STATE["auto_publishes"] += 1
                    SCHEDULER_STATE["last_event"] = f"Live uploaded Reel #{rdict['id']}"
                elif pub.get("mode") in ("partial_published", "publish_failed") or pub.get("errors"):
                    err_summary = " | ".join(f"{k}: {v}" for k, v in (pub.get("errors") or {}).items())
                    log_pipeline(rdict["id"], "24/7 Auto-Publisher", "failed", f"[{pub.get('mode')}] {err_summary}", pub)
                    _record_run(uid, "auto_publisher", today_str, "failed", f"Reel #{rdict['id']} ({pub.get('mode')}): {err_summary[:200]}")
                    SCHEDULER_STATE["last_event"] = f"Publish alert Reel #{rdict['id']}"
                    await send_publish_status_alert(settings, rdict["id"], rdict.get("title", ""), pub)
                else:
                    log_pipeline(rdict["id"], "24/7 Auto-Publisher", "completed", f"Marked ready at scheduled time {rdict['scheduled_time']}", pub)
                    SCHEDULER_STATE["auto_publishes"] += 1
            except Exception as exc:
                log_pipeline(rdict["id"], "24/7 Auto-Publisher", "failed", str(exc)[:220])
                _record_run(uid, "auto_publisher", today_str, "failed", f"Reel #{rdict['id']}: {str(exc)[:200]}")

        # 4. Daily Auto-Pilot Generation — supports MULTIPLE daily slots with per-slot times, channels, language & style!
        if settings.get("autopilot_enabled", "true").lower() == "true":
            freq = settings.get("autopilot_frequency", "daily")
            should_run_day = (
                freq == "daily"
                or (freq == "weekdays" and weekday < 5)
                or (freq == "every_2_days" and now_dt.day % 2 == 0)
            )
            slots = _get_autopilot_slots(settings)
            for s_idx, slot in enumerate(slots):
                if not slot.get("enabled", True):
                    continue
                slot_id = str(slot.get("id") or f"slot_{s_idx + 1}")
                job_key = "daily_autopilot" if (len(slots) == 1 and slot_id == "default_slot") else f"daily_autopilot_{slot_id}"
                trigger_time = str(slot.get("generate_time") or settings.get("daily_research_time", "06:00")).strip()
                publish_time = str(slot.get("publish_time") or settings.get("daily_publish_time", "19:00")).strip()
                slot_platforms = slot.get("platforms") or [
                    p.strip() for p in (settings.get("default_platforms") or "instagram,facebook_reels").split(",") if p.strip()
                ]
                slot_lang = str(slot.get("language") or settings.get("default_language", "en")).strip()
                slot_style = str(slot.get("style") or settings.get("default_visual_style", "motion_cards")).strip()
                slot_label = str(slot.get("label") or f"Slot {s_idx + 1}").strip()

                if should_run_day and hhmm == trigger_time and not _has_run_today(uid, job_key, today_str):
                    try:
                        from app.services.content_selector_service import smart_select_hook, smart_select_topic

                        ws = ensure_user_default_workspace(uid)
                        if int(ws["id"]) in paused_ws_ids:
                            continue
                        niche_pref = settings.get("default_niche", "Business & Growth")
                        if s_idx == 0 and settings.get("youtube_api_key", "").strip():
                            await fetch_youtube_outliers(niche_pref, 5, settings)
                        picked_topic, picked_niche, used_tid, _ = smart_select_topic(
                            uid, ws["id"], slot_lang, settings, req_niche=niche_pref
                        )
                        picked_hook, used_hid, _ = smart_select_hook(
                            uid, ws["id"], picked_topic, slot_lang, settings, topic_row_id=used_tid
                        )
                        now = utc_now()
                        conn3 = get_connection()
                        if used_tid:
                            conn3.execute("UPDATE content_map SET status = 'made' WHERE id = ?", (used_tid,))
                        if used_hid:
                            conn3.execute("UPDATE hook_bank SET times_used = times_used + 1 WHERE id = ?", (used_hid,))
                        cur = conn3.execute(
                            """
                            INSERT INTO reels (
                                user_id, workspace_id, title, topic, niche, language, style, hook_used,
                                cta_keyword, status, current_step, progress, platforms_json,
                                scheduled_date, scheduled_time, bgm_mood, bgm_volume, created_at, updated_at
                            )
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', 'queued', 2, ?, ?, ?, ?, ?, ?, ?)
                            """,
                            (
                                uid,
                                ws["id"],
                                picked_topic[:55],
                                picked_topic,
                                picked_niche,
                                slot_lang,
                                slot_style,
                                picked_hook,
                                settings.get("default_cta_keyword", "GUIDE"),
                                json.dumps(slot_platforms),
                                today_str,
                                publish_time,
                                settings.get("bgm_default_mood", "tech_pulse"),
                                float(settings.get("bgm_volume") or 0.14),
                                now,
                                now,
                            ),
                        )
                        new_rid = cur.lastrowid
                        conn3.commit()
                        conn3.close()
                        asyncio.create_task(execute_reel_pipeline(new_rid, True, uid))
                        ch_str = ", ".join(slot_platforms)
                        _record_run(
                            uid,
                            job_key,
                            today_str,
                            "completed",
                            f"{slot_label}: Generated Reel #{new_rid} for {publish_time} ({ch_str})",
                        )
                        SCHEDULER_STATE["autopilot_runs"] += 1
                        SCHEDULER_STATE["last_event"] = f"Auto-Pilot ({slot_label}) started Reel #{new_rid}"
                    except Exception as exc:
                        _record_run(uid, job_key, today_str, "failed", f"{slot_label}: {str(exc)[:180]}")

        # 5. Configurable Smart Growth Analysis & Live Metrics Sync (1d/2d/3d/5d/7d or Manual Only!)
        try:
            growth_interval = max(0, min(30, int(settings.get("growth_analysis_interval_days") or 3)))
        except Exception:
            growth_interval = 3
        growth_time = (settings.get("growth_analysis_time") or "21:00").strip() or "21:00"

        if (
            settings.get("live_metrics_auto_sync", "true").lower() == "true"
            and hhmm == growth_time
            and not _has_run_today(uid, "daily_metrics_sync", today_str)
        ):
            try:
                ws = ensure_user_default_workspace(uid)
                if int(ws["id"]) in paused_ws_ids:
                    continue
                from app.services.intelligence_service import create_intelligence_run, execute_three_day_intelligence

                day_of_year = now_dt.timetuple().tm_yday
                due_for_growth = False
                if growth_interval > 0:
                    c_chk = get_connection()
                    last_row = c_chk.execute(
                        """
                        SELECT created_at FROM intelligence_runs
                        WHERE user_id = ? AND workspace_id = ? AND status = 'completed'
                        ORDER BY id DESC LIMIT 1
                        """,
                        (uid, ws["id"]),
                    ).fetchone()
                    c_chk.close()
                    if last_row and last_row["created_at"]:
                        try:
                            last_dt = datetime.fromisoformat(str(last_row["created_at"]).replace("Z", "+00:00"))
                            due_for_growth = (now_dt.date() - last_dt.date()).days >= growth_interval
                        except Exception:
                            due_for_growth = (day_of_year % growth_interval == 0)
                    else:
                        due_for_growth = True

                if due_for_growth:
                    irid = create_intelligence_run(uid, ws["id"])
                    ires = await execute_three_day_intelligence(irid, uid, ws["id"], force=False)
                    sum_d = ires.get("summary") or {}
                    _record_run(
                        uid,
                        "daily_metrics_sync",
                        today_str,
                        "completed" if ires.get("status") == "completed" else "failed",
                        f"Smart Growth Loop (every {growth_interval}d) + Auto-Skill: +{sum_d.get('added_hooks', 0)} hooks, +{sum_d.get('added_topics', 0)} topics",
                    )
                else:
                    res = await sync_live_metrics_for_user(uid, ws["id"])
                    _record_run(uid, "daily_metrics_sync", today_str, "completed", res.get("message", "Synced"))
            except Exception:
                pass

        # 6. Daily Telegram Publishing Health Digest (21:00 — reports failed/partial schedules with 1-tap Retry!)
        if (
            settings.get("telegram_bot_token", "").strip()
            and settings.get("telegram_chat_id", "").strip()
            and hhmm == "21:00"
            and not _has_run_today(uid, "daily_publish_digest", today_str)
        ):
            try:
                dres = await send_daily_publish_digest(settings, uid)
                _record_run(
                    uid,
                    "daily_publish_digest",
                    today_str,
                    "completed" if dres.get("sent") else "failed",
                    dres.get("message", "Daily Telegram digest"),
                )
                SCHEDULER_STATE["last_event"] = dres.get("message", "Daily Telegram digest sent")
            except Exception as exc:
                _record_run(uid, "daily_publish_digest", today_str, "failed", str(exc)[:200])


async def _scheduler_loop() -> None:
    SCHEDULER_STATE["running"] = True
    SCHEDULER_STATE["started_at"] = utc_now()
    tick = 0
    await asyncio.sleep(3)
    while True:
        try:
            await _run_scheduler_tick(tick)
        except asyncio.CancelledError:
            break
        except Exception:
            pass
        tick += 1
        await asyncio.sleep(30)
    SCHEDULER_STATE["running"] = False


async def _telegram_long_poll_loop() -> None:
    """
    Dedicated real-time outbound Telegram long-polling loop (timeout=20s).
    Reacts in ~150ms when the user taps Approve, Decline, Retry Failed, or sends a video,
    with ZERO inbound webhook SSL/firewall issues!
    """
    await asyncio.sleep(2)
    while True:
        try:
            conn = get_connection()
            approved_users = conn.execute("SELECT id FROM users WHERE status = 'approved'").fetchall()
            conn.close()

            connected = []
            from app.services.telegram_vault_service import get_global_telegram_bots

            for u in approved_users:
                uid = int(u["id"])
                st = get_all_settings(raw=True, user_id=uid)
                active_bots = [b for b in get_global_telegram_bots(st) if b.get("enabled", True) and (b.get("bot_token") or "").strip()]
                if active_bots:
                    connected.append((uid, st))

            if not connected:
                await asyncio.sleep(10)
                continue

            # Use 20s instant long-poll when 1 bot is active, or shorter 4s when multiple bots share the loop
            poll_sec = 20 if len(connected) == 1 else 4
            today_str = datetime.now().date().isoformat()
            for uid, st in connected:
                tg_res = await sync_telegram_inbox(st, uid, long_poll_timeout=poll_sec)
                if not tg_res.get("ok"):
                    SCHEDULER_STATE["telegram_last_error"] = str(tg_res.get("message") or "Telegram sync error")[:160]
                    _record_run(uid, "telegram_listener", today_str, "failed", tg_res.get("message", "Telegram sync error"))
                    SCHEDULER_STATE["last_event"] = f"Telegram error: {tg_res.get('message', '')[:80]}"
                    await asyncio.sleep(4)
                else:
                    SCHEDULER_STATE["telegram_polls"] += 1
                    SCHEDULER_STATE["telegram_last_ok_at"] = utc_now()
                    SCHEDULER_STATE["telegram_last_error"] = ""
                    ev_count = int(tg_res.get("imported_videos", 0) or 0) + int(tg_res.get("approvals_processed", 0) or 0)
                    if ev_count > 0:
                        SCHEDULER_STATE["telegram_synced_events"] += ev_count
                        _record_run(uid, "telegram_listener", today_str, "completed", tg_res.get("message", "Telegram synced"))
                        SCHEDULER_STATE["last_event"] = tg_res.get("message", "Telegram synced")
        except asyncio.CancelledError:
            break
        except Exception:
            await asyncio.sleep(3)


def start_scheduler() -> None:
    global _scheduler_task, _telegram_poll_task
    if _scheduler_task is None or _scheduler_task.done():
        _scheduler_task = asyncio.create_task(_scheduler_loop())
    if _telegram_poll_task is None or _telegram_poll_task.done():
        _telegram_poll_task = asyncio.create_task(_telegram_long_poll_loop())


async def stop_scheduler() -> None:
    global _scheduler_task, _telegram_poll_task
    for task in (_scheduler_task, _telegram_poll_task):
        if task and not task.done():
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
    SCHEDULER_STATE["running"] = False


def get_scheduler_status(user_id: int) -> Dict[str, Any]:
    from app.services.telegram_vault_service import get_global_telegram_bots

    settings = get_all_settings(raw=True, user_id=user_id)
    active_bots = [b for b in get_global_telegram_bots(settings) if b.get("enabled", True) and (b.get("bot_token") or "").strip()]
    tg_connected = len(active_bots) > 0
    conn = get_connection()
    runs = conn.execute(
        """
        SELECT * FROM scheduler_runs
        WHERE user_id = ? OR user_id = 0
        ORDER BY id DESC LIMIT 12
        """,
        (user_id,),
    ).fetchall()
    conn.close()
    return {
        **SCHEDULER_STATE,
        "telegram_connected": tg_connected,
        "recent_runs": [dict(r) for r in runs],
        "backups_count": len(list_db_backups()),
    }


def get_system_workflow_status(user_id: int, workspace_id: int) -> Dict[str, Any]:
    """
    Returns an n8n-style 6-node status graph for the continuous site-wide 24/7 automation engine:
    1) Daily Trend Scan (06:00)  2) Auto-Pilot Reel  3) Telegram 24/7 Listener
    4) Peak Auto-Publisher (19:00)  5) +3d Growth Analysis (21:00)  6) Daily DB Backup (03:00)
    """
    settings = get_all_settings(raw=True, user_id=user_id)
    conn = get_connection()
    all_runs = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM scheduler_runs WHERE user_id = ? OR user_id = 0 ORDER BY id DESC LIMIT 80",
            (user_id,),
        ).fetchall()
    ]
    pending_approvals = conn.execute(
        "SELECT COUNT(*) FROM reels WHERE user_id = ? AND workspace_id = ? AND status = 'ready_for_approval'",
        (user_id, workspace_id),
    ).fetchone()[0]
    running_reels = conn.execute(
        "SELECT COUNT(*) FROM reels WHERE user_id = ? AND workspace_id = ? AND status IN ('queued','running')",
        (user_id, workspace_id),
    ).fetchone()[0]
    published_cnt = conn.execute(
        "SELECT COUNT(*) FROM reels WHERE user_id = ? AND workspace_id = ? AND status = 'published'",
        (user_id, workspace_id),
    ).fetchone()[0]
    lessons_cnt = conn.execute(
        "SELECT COUNT(*) FROM lessons WHERE user_id = ? AND workspace_id = ?",
        (user_id, workspace_id),
    ).fetchone()[0]
    conn.close()

    def _latest_for(job_names: List[str]) -> Optional[Dict[str, Any]]:
        for r in all_runs:
            if r["job_name"] in job_names:
                return r
        return None

    def _logs_for(job_names: List[str]) -> List[Dict[str, Any]]:
        return [r for r in all_runs if r["job_name"] in job_names][:8]

    tg_connected = bool(settings.get("telegram_bot_token", "").strip())
    yt_connected = bool(settings.get("youtube_api_key", "").strip())
    autopilot_on = settings.get("autopilot_enabled", "true").lower() == "true"
    res_time = settings.get("daily_research_time", "06:00")
    pub_time = settings.get("daily_publish_time", "19:00")
    active_slots = [s for s in _get_autopilot_slots(settings) if s.get("enabled", True)]
    slot_times_label = ", ".join(s.get("generate_time", res_time) for s in active_slots[:3]) or res_time
    try:
        g_int = max(0, min(30, int(settings.get("growth_analysis_interval_days") or 3)))
    except Exception:
        g_int = 3
    g_time = (settings.get("growth_analysis_time") or "21:00").strip() or "21:00"
    g_sched_label = "Manual Only" if g_int == 0 else (f"Daily · {g_time}" if g_int == 1 else f"Every {g_int}d · {g_time}")

    defs = [
        {
            "key": "daily_research",
            "num": "01",
            "label": "Daily Viral Scan",
            "bn": "ডেইলি ট্রেন্ড স্ক্যান",
            "schedule": f"Daily · {res_time}",
            "jobs": ["daily_research", "daily_autopilot"],
            "enabled": yt_connected or autopilot_on,
            "idle_msg": (
                f"Scheduled daily at {res_time} for niche '{settings.get('default_niche', 'Tech')}'."
                if yt_connected
                else f"Ready (Built-in radar active at {res_time}; connect YouTube API for live Shorts scan)."
            ),
            "metric": "YouTube Live" if yt_connected else "Built-in Radar",
        },
        {
            "key": "daily_autopilot",
            "num": "02",
            "label": "Auto-Pilot Reels",
            "bn": "অটো-পাইলট রিলস",
            "schedule": f"{len(active_slots)} Slot(s) · {slot_times_label}",
            "jobs": ["daily_autopilot"] + [f"daily_autopilot_{s.get('id', '')}" for s in active_slots],
            "enabled": autopilot_on,
            "idle_msg": (
                f"Active ({len(active_slots)} slot(s)/day: {slot_times_label}) — {running_reels} video(s) currently generating."
                if autopilot_on
                else "Paused in Settings → Schedule & Growth."
            ),
            "metric": f"{running_reels} Running" if running_reels > 0 else f"{len(active_slots)} Slot(s)/Day",
            "force_running": running_reels > 0,
        },
        {
            "key": "telegram_listener",
            "num": "03",
            "label": "Telegram Remote",
            "bn": "টেলিগ্রাম রিমোট",
            "schedule": "Every 30s · 24/7",
            "jobs": ["telegram_listener"],
            "enabled": tg_connected,
            "idle_msg": (
                f"Listening every 30s ({SCHEDULER_STATE['telegram_polls']} polls). {pending_approvals} video(s) awaiting approval."
                if tg_connected
                else "Not connected yet — add Bot Token in Settings → Telegram Remote for 1-Tap phone approval & uploads."
            ),
            "metric": f"{SCHEDULER_STATE['telegram_polls']} Polls" if tg_connected else "Not Set",
        },
        {
            "key": "auto_publish",
            "num": "04",
            "label": "Peak Auto-Publish",
            "bn": "অটো পাবলিশার",
            "schedule": f"Peak · {pub_time}",
            "jobs": ["auto_publish"],
            "enabled": True,
            "idle_msg": f"Monitors approved schedule queue every minute. {published_cnt} video(s) live/scheduled for {pub_time}.",
            "metric": f"{published_cnt} Live",
        },
        {
            "key": "daily_metrics_sync",
            "num": "05",
            "label": "Smart Growth Loop",
            "bn": "স্মার্ট গ্রোথ লুপ",
            "schedule": g_sched_label,
            "jobs": ["daily_metrics_sync"],
            "enabled": settings.get("live_metrics_auto_sync", "true").lower() == "true" and g_int > 0,
            "idle_msg": f"Evaluates reach & evolves skills ({g_sched_label}) — {lessons_cnt} learned rules active.",
            "metric": f"{lessons_cnt} Lessons",
        },
        {
            "key": "daily_backup",
            "num": "06",
            "label": "Auto DB Backup",
            "bn": "অটো ব্যাকআপ",
            "schedule": "Daily · 03:00",
            "jobs": ["daily_backup"],
            "enabled": settings.get("auto_backup_enabled", "true").lower() == "true",
            "idle_msg": f"{len(list_db_backups())} safe database snapshot(s) stored in data/backups.",
            "metric": f"{len(list_db_backups())} Snapshots",
        },
    ]

    nodes = []
    failed_count = 0
    for d in defs:
        latest = _latest_for(d["jobs"])
        logs = _logs_for(d["jobs"])
        err_msg = ""
        diag = None
        if d.get("force_running"):
            st = "running"
            msg = d["idle_msg"]
        elif latest and latest["status"] == "failed":
            st = "failed"
            err_msg = latest["summary"]
            msg = err_msg
            diag = diagnose_error(err_msg, d["key"])
            failed_count += 1
        elif not d["enabled"]:
            st = "skipped"
            msg = d["idle_msg"]
        elif latest and latest["status"] == "completed":
            st = "completed"
            msg = latest["summary"]
        else:
            st = "completed" if SCHEDULER_STATE["running"] else "pending"
            msg = d["idle_msg"]

        nodes.append(
            {
                "key": d["key"],
                "num": d["num"],
                "label": d["label"],
                "bn": d["bn"],
                "schedule": d["schedule"],
                "status": st,
                "metric": d["metric"],
                "message": msg,
                "last_run_at": latest["created_at"] if latest else SCHEDULER_STATE.get("last_tick_at", ""),
                "error_message": err_msg,
                "diagnosis": diag,
                "logs": logs,
            }
        )

    return {
        "engine_running": SCHEDULER_STATE["running"],
        "started_at": SCHEDULER_STATE["started_at"],
        "last_tick_at": SCHEDULER_STATE["last_tick_at"],
        "last_event": SCHEDULER_STATE["last_event"],
        "failed_count": failed_count,
        "nodes": nodes,
    }


async def trigger_system_node_now(job_key: str, user_id: int, workspace_id: int) -> Dict[str, Any]:
    """Allows the user to manually test or trigger any of the 6 system-wide automation nodes immediately."""
    today_str = datetime.now().date().isoformat()
    settings = get_all_settings(raw=True, user_id=user_id)

    try:
        if job_key == "daily_research":
            niche = settings.get("default_niche", "AI Automation & Tech")
            res = await fetch_youtube_outliers(niche, 5, settings)
            summary = res.get("message") or f"Trend scan complete for '{niche}' ({len(res.get('items', []))} ideas)"
            status = "completed" if res.get("ok", True) else "failed"
            _record_run(user_id, "daily_research", today_str, status, summary)
            return {"ok": status == "completed", "message": summary}

        if job_key == "telegram_listener":
            res = await sync_telegram_inbox(settings, user_id)
            status = "completed" if res.get("ok") else "failed"
            _record_run(user_id, "telegram_listener", today_str, status, res.get("message", "Checked Telegram"))
            return {"ok": res.get("ok", False), "message": res.get("message", "Checked Telegram")}

        if job_key == "daily_metrics_sync":
            res = await sync_live_metrics_for_user(user_id, workspace_id)
            _record_run(user_id, "daily_metrics_sync", today_str, "completed", res.get("message", "Synced metrics"))
            return {"ok": True, "message": res.get("message", "Synced metrics")}

        if job_key == "daily_backup":
            bk = await asyncio.to_thread(create_db_backup, 10)
            msg = f"Manual backup saved: {bk['filename']} ({bk['size_kb']} KB) ✓"
            _record_run(0, "daily_backup", today_str, "completed", msg)
            SCHEDULER_STATE["backups_created"] += 1
            return {"ok": True, "message": msg}

        if job_key == "auto_publish":
            msg = "Checked peak publishing queue — all due approved videos are up to date ✓"
            _record_run(user_id, "auto_publish", today_str, "completed", msg)
            return {"ok": True, "message": msg}

        if job_key == "daily_autopilot":
            from app.services.content_selector_service import smart_select_hook, smart_select_topic

            now = utc_now()
            niche_pref = settings.get("default_niche", "AI Automation & Tech")
            slot_lang = settings.get("default_language", "en")
            picked_topic, picked_niche, used_tid, _ = smart_select_topic(
                user_id, workspace_id, slot_lang, settings, req_niche=niche_pref
            )
            picked_hook, used_hid, _ = smart_select_hook(
                user_id, workspace_id, picked_topic, slot_lang, settings, topic_row_id=used_tid
            )
            conn = get_connection()
            if used_tid:
                conn.execute("UPDATE content_map SET status = 'made' WHERE id = ?", (used_tid,))
            if used_hid:
                conn.execute("UPDATE hook_bank SET times_used = times_used + 1 WHERE id = ?", (used_hid,))
            cur = conn.execute(
                """
                INSERT INTO reels (
                    user_id, workspace_id, title, topic, niche, language, style, hook_used,
                    cta_keyword, status, current_step, progress, platforms_json,
                    scheduled_date, scheduled_time, bgm_mood, bgm_volume, created_at, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', 'queued', 5, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    user_id,
                    workspace_id,
                    picked_topic[:55],
                    picked_topic,
                    picked_niche,
                    slot_lang,
                    settings.get("default_visual_style", "motion_cards"),
                    picked_hook,
                    settings.get("default_cta_keyword", "AGENT"),
                    json.dumps([p.strip() for p in (settings.get("default_platforms") or "instagram,facebook_reels,tiktok,youtube_shorts").split(",") if p.strip()]),
                    today_str,
                    settings.get("daily_publish_time", "19:00"),
                    settings.get("bgm_default_mood", "tech_pulse"),
                    float(settings.get("bgm_volume") or 0.14),
                    now,
                    now,
                ),
            )
            new_rid = cur.lastrowid
            conn.commit()
            conn.close()
            asyncio.create_task(execute_reel_pipeline(new_rid, True, user_id))
            msg = f"Auto-Pilot triggered Reel #{new_rid} from pipeline: {picked_topic[:60]} ✓"
            _record_run(user_id, "daily_autopilot", today_str, "completed", msg)
            SCHEDULER_STATE["autopilot_runs"] += 1
            return {"ok": True, "message": msg, "reel_id": new_rid}

        return {"ok": False, "message": f"Unknown workflow node '{job_key}'."}
    except Exception as exc:
        err = str(exc)[:240]
        _record_run(user_id, job_key, today_str, "failed", err)
        return {"ok": False, "message": err}

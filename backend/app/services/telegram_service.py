from __future__ import annotations

import json
import subprocess
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List

import httpx

from app.database import MEDIA_DIR, ensure_user_default_workspace, get_connection, log_pipeline, update_settings, utc_now


async def test_telegram_connection(settings: Dict[str, str]) -> Dict[str, Any]:
    token = settings.get("telegram_bot_token", "").strip()
    if not token:
        return {"ok": False, "message": "Telegram Bot Token is empty."}
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.get(f"https://api.telegram.org/bot{token}/getMe")
            data = r.json()
            if data.get("ok"):
                username = data["result"].get("username", "bot")
                return {"ok": True, "message": f"Connected to Telegram Bot @{username} ✓"}
            return {"ok": False, "message": f"Telegram error: {data.get('description', 'Invalid token')}"}
    except Exception as exc:
        return {"ok": False, "message": f"Telegram network error: {str(exc)[:140]}"}


async def send_reel_for_approval(
    settings: Dict[str, str],
    reel_id: int,
    title: str,
    caption: str,
    scheduled_time: str,
    video_path: Path,
) -> Dict[str, Any]:
    token = settings.get("telegram_bot_token", "").strip()
    chat_id = settings.get("telegram_chat_id", "").strip()
    if not token or not chat_id:
        return {"sent": False, "reason": "Connect Telegram Bot Token & Chat ID in Settings."}
    if not video_path.exists():
        return {"sent": False, "reason": "Video file not found."}

    text = (
        f"🎬 *Video #{reel_id} Ready for Approval*\n"
        f"*{title}*\n\n"
        f"⏰ Scheduled: `{scheduled_time}`\n"
        f"📝 Caption:\n{caption[:550]}\n\n"
        f"Tap a button below to Approve & Schedule across all channels:"
    )
    reply_markup = json.dumps(
        {
            "inline_keyboard": [
                [
                    {"text": "✅ Approve & Schedule", "callback_data": f"approve:{reel_id}"},
                    {"text": "❌ Decline", "callback_data": f"reject:{reel_id}"},
                ]
            ]
        }
    )
    try:
        async with httpx.AsyncClient(timeout=60) as client:
            with open(video_path, "rb") as vf:
                files = {"video": (video_path.name, vf, "video/mp4")}
                data = {
                    "chat_id": chat_id,
                    "caption": text,
                    "parse_mode": "Markdown",
                    "reply_markup": reply_markup,
                }
                r = await client.post(f"https://api.telegram.org/bot{token}/sendVideo", data=data, files=files)
            res = r.json()
            if res.get("ok"):
                return {"sent": True, "message_id": res["result"].get("message_id")}
            return {"sent": False, "reason": res.get("description", "Failed to send video")}
    except Exception as exc:
        return {"sent": False, "reason": str(exc)[:160]}


def extract_video_metadata_and_cover(video_path: Path, cover_path: Path) -> float:
    """Uses FFprobe to get duration and FFmpeg to extract a clean thumbnail cover frame."""
    dur = 0.0
    try:
        res = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                str(video_path),
            ],
            capture_output=True,
            text=True,
            check=True,
        )
        dur = round(float(res.stdout.strip()), 2)
    except Exception:
        dur = 0.0

    try:
        seek_t = "00:00:01" if dur >= 1.5 else "00:00:00"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-ss",
                seek_t,
                "-i",
                str(video_path),
                "-frames:v",
                "1",
                "-q:v",
                "2",
                str(cover_path),
            ],
            capture_output=True,
            check=True,
        )
    except Exception:
        pass
    return dur


async def sync_telegram_inbox(settings: Dict[str, str], user_id: int) -> Dict[str, Any]:
    """
    Polls Telegram Bot getUpdates to:
    1) Import any videos the user uploaded directly to their Telegram Bot (Direct Upload Mode!)
    2) Process 1-Tap Approve / Reject inline button presses from Telegram!
    """
    token = settings.get("telegram_bot_token", "").strip()
    if not token:
        return {
            "ok": False,
            "imported_videos": 0,
            "approvals_processed": 0,
            "message": "Connect your Telegram Bot Token in Settings & Social Channels first.",
        }

    last_offset = int(settings.get("telegram_last_update_id") or 0)
    default_platforms = [
        p.strip()
        for p in (settings.get("default_platforms") or "instagram,facebook_reels,tiktok,youtube_shorts").split(",")
        if p.strip()
    ]
    default_sched = settings.get("daily_publish_time") or "19:00"
    default_niche = settings.get("default_niche") or "Direct Upload"
    default_lang = settings.get("default_language") or "en"

    imported = 0
    approvals = 0
    max_update_id = last_offset

    try:
        async with httpx.AsyncClient(timeout=45) as client:
            r = await client.get(
                f"https://api.telegram.org/bot{token}/getUpdates",
                params={"offset": last_offset + 1, "limit": 20, "timeout": 1},
            )
            data = r.json()
            if not data.get("ok"):
                return {
                    "ok": False,
                    "imported_videos": 0,
                    "approvals_processed": 0,
                    "message": data.get("description", "Failed to check Telegram inbox"),
                }

            updates: List[Dict[str, Any]] = data.get("result", [])
            for upd in updates:
                uid = int(upd.get("update_id", 0))
                if uid > max_update_id:
                    max_update_id = uid

                # A) Handle 1-Tap Inline Approval / Decline callbacks
                cb = upd.get("callback_query")
                if cb:
                    cb_data = str(cb.get("data", ""))
                    cb_id = cb.get("id")
                    chat_id = cb.get("message", {}).get("chat", {}).get("id")
                    if ":" in cb_data:
                        act, rid_str = cb_data.split(":", 1)
                        if rid_str.isdigit() and act in ("approve", "reject"):
                            rid = int(rid_str)
                            conn = get_connection()
                            if act == "approve":
                                today_s = datetime.now().date().isoformat()
                                conn.execute(
                                    """
                                    UPDATE reels
                                    SET approval_status='approved',
                                        status='published',
                                        current_step='published',
                                        scheduled_date = CASE WHEN scheduled_date = '' OR scheduled_date IS NULL THEN ? ELSE scheduled_date END,
                                        publish_result_json = '{}',
                                        updated_at=?
                                    WHERE id=?
                                    """,
                                    (today_s, utc_now(), rid),
                                )
                                log_pipeline(rid, "Telegram 1-Tap", "completed", "Approved directly from Telegram phone button ✓ (queued for 24/7 Auto-Publisher)")
                                reply_txt = f"✅ Video #{rid} approved & queued for auto-publish across all connected channels!"
                            else:
                                conn.execute(
                                    "UPDATE reels SET approval_status='rejected', status='rejected', updated_at=? WHERE id=?",
                                    (utc_now(), rid),
                                )
                                log_pipeline(rid, "Telegram 1-Tap", "rejected", "Declined from Telegram phone button.")
                                reply_txt = f"❌ Video #{rid} declined."
                            conn.commit()
                            conn.close()
                            approvals += 1
                            if cb_id:
                                await client.post(
                                    f"https://api.telegram.org/bot{token}/answerCallbackQuery",
                                    json={"callback_query_id": cb_id, "text": reply_txt},
                                )
                            if chat_id:
                                await client.post(
                                    f"https://api.telegram.org/bot{token}/sendMessage",
                                    json={"chat_id": chat_id, "text": reply_txt},
                                )
                    continue

                # B) Handle Direct Video Uploads sent to the Telegram Bot!
                msg = upd.get("message") or upd.get("channel_post")
                if msg and msg.get("video"):
                    vid = msg["video"]
                    file_id = vid.get("file_id")
                    caption = (msg.get("caption") or "").strip()
                    title = caption.splitlines()[0][:55] if caption else f"Telegram Upload ({vid.get('file_name', 'Video')})"
                    chat_id = msg.get("chat", {}).get("id")

                    if file_id:
                        f_info = (await client.get(f"https://api.telegram.org/bot{token}/getFile", params={"file_id": file_id})).json()
                        file_path_tg = f_info.get("result", {}).get("file_path")
                        if file_path_tg:
                            vid_bytes = (await client.get(f"https://api.telegram.org/file/bot{token}/{file_path_tg}")).content
                            now = utc_now()
                            today_s = datetime.now().date().isoformat()
                            ws = ensure_user_default_workspace(user_id)
                            conn = get_connection()
                            cur = conn.execute(
                                """
                                INSERT INTO reels (
                                    user_id, workspace_id, title, topic, niche, language, style, hook_used, caption, cta_keyword,
                                    status, current_step, progress, platforms_json, scheduled_date, scheduled_time,
                                    approval_status, telegram_sent, publish_result_json, created_at, updated_at
                                )
                                VALUES (?, ?, ?, ?, ?, ?, 'direct_upload', ?, ?, '', 'published', 'published', 100, ?, ?, ?, 'approved', 1, '{}', ?, ?)
                                """,
                                (
                                    user_id,
                                    int(ws["id"]),
                                    title,
                                    "Telegram Direct Upload",
                                    default_niche,
                                    default_lang,
                                    "Uploaded via Telegram",
                                    caption or title,
                                    json.dumps(default_platforms),
                                    today_s,
                                    default_sched,
                                    now,
                                    now,
                                ),
                            )
                            new_id = cur.lastrowid
                            rdir = MEDIA_DIR / f"reel_{new_id}"
                            rdir.mkdir(parents=True, exist_ok=True)
                            vfile = rdir / "final_reel.mp4"
                            cfile = rdir / "cover.png"
                            vfile.write_bytes(vid_bytes)
                            dur = extract_video_metadata_and_cover(vfile, cfile)
                            rel_v = f"/media/reel_{new_id}/final_reel.mp4"
                            rel_c = f"/media/reel_{new_id}/cover.png" if cfile.exists() else ""
                            conn.execute(
                                "UPDATE reels SET video_path=?, cover_path=?, duration_sec=? WHERE id=?",
                                (rel_v, rel_c, dur, new_id),
                            )
                            conn.commit()
                            conn.close()
                            log_pipeline(
                                new_id,
                                "Telegram Direct Upload",
                                "completed",
                                f"Imported video ({dur}s) from Telegram & scheduled for {default_sched} across {len(default_platforms)} channels.",
                            )
                            imported += 1
                            if chat_id:
                                await client.post(
                                    f"https://api.telegram.org/bot{token}/sendMessage",
                                    json={
                                        "chat_id": chat_id,
                                        "text": f"✅ Video #{new_id} received!\nScheduled for {default_sched} across: {', '.join(default_platforms)}",
                                    },
                                )

            if max_update_id > last_offset:
                update_settings({"telegram_last_update_id": str(max_update_id)}, user_id=user_id)

        return {
            "ok": True,
            "imported_videos": imported,
            "approvals_processed": approvals,
            "message": (
                f"Synced Telegram ✓ Imported {imported} video(s) & processed {approvals} approval(s)."
                if (imported or approvals)
                else "Telegram checked — no new uploaded videos or button taps yet."
            ),
        }
    except Exception as exc:
        return {
            "ok": False,
            "imported_videos": imported,
            "approvals_processed": approvals,
            "message": f"Telegram sync error: {str(exc)[:150]}",
        }

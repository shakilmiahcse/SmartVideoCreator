from __future__ import annotations

import hashlib
import hmac
import json
import subprocess
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List

import httpx

from app.database import MEDIA_DIR, ensure_user_default_workspace, get_connection, log_pipeline, update_settings, utc_now
from app.services.auth_service import _get_secret
from app.services.publisher_service import _get_public_base_url, dispatch_publish

# In-memory cache of users whose real-time HTTPS Telegram webhook is already registered this boot
_REGISTERED_WEBHOOKS: set[str] = set()


def make_telegram_webhook_sig(user_id: int) -> str:
    """Deterministic, non-expiring HMAC-SHA256 signature for this user's Telegram webhook URL."""
    return hmac.new(_get_secret(), f"tg_webhook:{int(user_id)}".encode("utf-8"), hashlib.sha256).hexdigest()[:32]


async def ensure_telegram_webhook(settings: Dict[str, str], user_id: int, force: bool = False) -> Dict[str, Any]:
    """
    On a live HTTPS VPS (e.g. https://studio.awcbd.org), registers a real-time Telegram Webhook
    so inline button taps (Approve / Decline / Retry Failed) respond in <300ms instead of waiting for polling!
    """
    token = settings.get("telegram_bot_token", "").strip()
    base = _get_public_base_url()
    if not token or not base.startswith("https://"):
        return {"webhook_active": False}

    cache_key = f"{user_id}:{token[-10:]}"
    if not force and cache_key in _REGISTERED_WEBHOOKS:
        return {"webhook_active": True}

    sig = make_telegram_webhook_sig(user_id)
    webhook_url = f"{base}/api/telegram/webhook/{user_id}/{sig}"
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.post(
                f"https://api.telegram.org/bot{token}/setWebhook",
                json={
                    "url": webhook_url,
                    "allowed_updates": ["message", "channel_post", "callback_query"],
                    "drop_pending_updates": False,
                },
            )
            data = r.json()
            if data.get("ok"):
                _REGISTERED_WEBHOOKS.add(cache_key)
                return {"webhook_active": True, "url": webhook_url}
            return {"webhook_active": False, "error": data.get("description", "")}
    except Exception as exc:
        return {"webhook_active": False, "error": str(exc)[:120]}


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


async def send_publish_status_alert(
    settings: Dict[str, str],
    reel_id: int,
    title: str,
    pub_result: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Sends an immediate Telegram alert when a scheduled/manual publish fails or partially succeeds,
    showing exact per-channel errors + fix hints AND 1-tap [Retry Failed Channels] button!
    """
    token = settings.get("telegram_bot_token", "").strip()
    chat_id = settings.get("telegram_chat_id", "").strip()
    if not token or not chat_id:
        return {"sent": False, "reason": "Telegram not configured"}

    mode = pub_result.get("mode", "")
    succeeded = pub_result.get("succeeded_channels") or []
    failed = pub_result.get("failed_channels") or list((pub_result.get("errors") or {}).keys())
    live_urls = pub_result.get("live_urls") or {}
    errors = pub_result.get("errors") or {}
    hints = pub_result.get("error_hints") or {}

    if mode == "partial_published":
        header = f"⚠️ PARTIAL PUBLISH — Reel #{reel_id}"
    elif mode == "publish_failed":
        header = f"❌ PUBLISH FAILED — Reel #{reel_id}"
    else:
        header = f"✅ PUBLISHED LIVE — Reel #{reel_id}"

    lines = [header, f"🎬 {title}", ""]
    if succeeded:
        lines.append("✅ Succeeded Channels:")
        for ch in succeeded:
            u = live_urls.get(ch, "")
            lines.append(f"  • {ch.replace('_', ' ').title()}" + (f": {u}" if u else " ✓"))
        lines.append("")
    if failed:
        lines.append("❌ Failed Channels (Reason & Fix):")
        for ch in failed:
            err = str(errors.get(ch, "Upload failed"))[:180]
            hint = str(hints.get(ch, ""))[:140]
            lines.append(f"  • {ch.replace('_', ' ').title()}: {err}")
            if hint:
                lines.append(f"    💡 Fix: {hint}")

    keyboard = None
    if failed:
        keyboard = {
            "inline_keyboard": [
                [
                    {"text": f"🔄 Retry Failed ({len(failed)})", "callback_data": f"retry_pub:{reel_id}"},
                    {"text": "⏭️ Skip / Dismiss", "callback_data": f"skip_pub:{reel_id}"},
                ]
            ]
        }

    payload: Dict[str, Any] = {"chat_id": chat_id, "text": "\n".join(lines)[:3900]}
    if keyboard:
        payload["reply_markup"] = keyboard

    try:
        async with httpx.AsyncClient(timeout=20) as client:
            r = await client.post(f"https://api.telegram.org/bot{token}/sendMessage", json=payload)
            return {"sent": r.status_code == 200}
    except Exception as exc:
        return {"sent": False, "reason": str(exc)[:140]}


async def send_daily_publish_digest(settings: Dict[str, str], user_id: int) -> Dict[str, Any]:
    """
    Compiles & sends the Daily Publishing Status Report to Telegram:
      - Summarizes All Live, Partial, Failed, and Still Scheduled videos for today
      - Highlights exact errors for any failed/partial channels so bugs/tokens can be fixed
      - Attaches a 1-tap [🔄 Retry All Failed] confirmation button if any failures exist!
    """
    token = settings.get("telegram_bot_token", "").strip()
    chat_id = settings.get("telegram_chat_id", "").strip()
    if not token or not chat_id:
        return {"ok": False, "sent": False, "message": "Connect Telegram Bot Token & Chat ID in Settings first."}

    today_s = datetime.now().date().isoformat()
    conn = get_connection()
    rows = conn.execute(
        """
        SELECT id, title, status, scheduled_date, scheduled_time, publish_result_json
        FROM reels
        WHERE user_id = ?
          AND (scheduled_date = ? OR updated_at LIKE ?)
        ORDER BY id DESC LIMIT 30
        """,
        (user_id, today_s, f"{today_s}%"),
    ).fetchall()
    conn.close()

    all_live, partial_list, failed_list, waiting_list = [], [], [], []
    for r in rows:
        try:
            pub = json.loads(r["publish_result_json"] or "{}")
        except Exception:
            pub = {}
        m = pub.get("mode", "")
        if m == "live_published":
            all_live.append((r, pub))
        elif m == "partial_published":
            partial_list.append((r, pub))
        elif m in ("publish_failed", "publish_needs_setup") or (pub.get("errors") and not pub.get("dismissed")):
            failed_list.append((r, pub))
        elif m == "scheduled_waiting" or r["status"] == "ready_for_approval":
            waiting_list.append((r, pub))

    lines = [
        f"📊 Daily Publishing Report ({today_s})",
        f"✅ All Live: {len(all_live)}  |  ⚠️ Partial: {len(partial_list)}  |  ❌ Failed: {len(failed_list)}  |  ⏰ Waiting: {len(waiting_list)}",
        "",
    ]

    problem_items = partial_list + failed_list
    if problem_items:
        lines.append("🔧 Needs Attention (Failed / Partial Channels):")
        for r, pub in problem_items[:6]:
            errs = pub.get("errors") or {}
            ok_chs = pub.get("succeeded_channels") or []
            lines.append(f"• #{r['id']} {r['title'][:45]}")
            if ok_chs:
                lines.append(f"   ✅ Live: {', '.join(c.replace('_', ' ') for c in ok_chs)}")
            for ch, emsg in errs.items():
                lines.append(f"   ❌ {ch.replace('_', ' ')}: {str(emsg)[:130]}")
        lines.append("")
        lines.append("Tap below to automatically retry ONLY the failed channels (already-posted channels will NOT be duplicated):")
    elif all_live:
        lines.append("🎉 Every scheduled video published cleanly across all connected channels today!")
    else:
        lines.append("ℹ️ No failed schedules today. All systems healthy.")

    payload: Dict[str, Any] = {"chat_id": chat_id, "text": "\n".join(lines)[:3900]}
    if problem_items:
        payload["reply_markup"] = {
            "inline_keyboard": [
                [{"text": f"🔄 Retry All Failed Channels ({len(problem_items)} videos)", "callback_data": "retry_all_failed:0"}]
            ]
        }

    try:
        async with httpx.AsyncClient(timeout=20) as client:
            resp = await client.post(f"https://api.telegram.org/bot{token}/sendMessage", json=payload)
            if resp.status_code == 200:
                return {
                    "ok": True,
                    "sent": True,
                    "all_live": len(all_live),
                    "partial": len(partial_list),
                    "failed": len(failed_list),
                    "message": f"Daily status report sent to Telegram ({len(all_live)} live, {len(problem_items)} needing retry) ✓",
                }
            return {"ok": False, "sent": False, "message": f"Telegram returned HTTP {resp.status_code}"}
    except Exception as exc:
        return {"ok": False, "sent": False, "message": f"Telegram error: {str(exc)[:140]}"}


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


async def process_telegram_update(
    upd: Dict[str, Any],
    settings: Dict[str, str],
    user_id: int,
    client: httpx.AsyncClient,
) -> Dict[str, int]:
    """
    Shared real-time update processor used by BOTH the instant HTTPS Telegram Webhook
    and the local getUpdates poller. Handles Approve/Reject, Retry Failed, Skip, and Direct Video Uploads.
    """
    token = settings.get("telegram_bot_token", "").strip()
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

    # A) Handle 1-Tap Inline Button Callbacks (Approve / Reject / Retry Failed / Skip)
    cb = upd.get("callback_query")
    if cb:
        cb_data = str(cb.get("data", ""))
        cb_id = cb.get("id")
        cb_msg = cb.get("message") or {}
        chat_id = cb_msg.get("chat", {}).get("id")
        message_id = cb_msg.get("message_id")

        if ":" in cb_data:
            act, rid_str = cb_data.split(":", 1)
            if rid_str.isdigit() and act in ("approve", "reject", "retry_pub", "skip_pub", "retry_all_failed"):
                rid = int(rid_str)
                reply_txt = ""
                button_badge = ""

                # Acknowledge immediately so Telegram button stops spinning right away!
                if cb_id:
                    try:
                        await client.post(
                            f"https://api.telegram.org/bot{token}/answerCallbackQuery",
                            json={"callback_query_id": cb_id, "text": "⏳ Processing..."},
                        )
                    except Exception:
                        pass

                if act in ("approve", "reject"):
                    conn = get_connection()
                    row = conn.execute("SELECT * FROM reels WHERE id = ?", (rid,)).fetchone()
                    if act == "approve" and row:
                        rdict = dict(row)
                        today_s = datetime.now().date().isoformat()
                        sched_date = rdict.get("scheduled_date") or today_s
                        sched_time = rdict.get("scheduled_time") or default_sched
                        plats = json.loads(rdict.get("platforms_json") or json.dumps(default_platforms))
                        pub_res = await dispatch_publish(
                            rdict,
                            plats,
                            sched_time,
                            settings,
                            scheduled_date=sched_date,
                            force_now=False,
                        )
                        conn.execute(
                            """
                            UPDATE reels
                            SET approval_status='approved',
                                status='published',
                                current_step='published',
                                scheduled_date = ?,
                                publish_result_json = ?,
                                updated_at=?
                            WHERE id=?
                            """,
                            (sched_date, json.dumps(pub_res, ensure_ascii=False), utc_now(), rid),
                        )
                        log_pipeline(rid, "Telegram 1-Tap", "completed", f"Approved from Telegram ({pub_res.get('mode')}) ✓", pub_res)
                        if pub_res.get("mode") == "live_published":
                            urls = "\n".join(f"• {k}: {v}" for k, v in (pub_res.get("live_urls") or {}).items())
                            reply_txt = f"🎉 Video #{rid} approved & published LIVE!\n{urls}"
                            button_badge = "✅ Approved & Published Live"
                        elif pub_res.get("mode") == "scheduled_waiting":
                            reply_txt = f"✅ Video #{rid} approved & scheduled for {sched_date} at {sched_time} across: {', '.join(plats)}"
                            button_badge = f"✅ Approved · Scheduled {sched_time}"
                        elif pub_res.get("errors"):
                            errs = "\n".join(f"• {k}: {str(v)[:130]}" for k, v in (pub_res.get("errors") or {}).items())
                            reply_txt = f"⚠️ Video #{rid} approved, some channels need attention:\n{errs}"
                            button_badge = "⚠️ Approved (Check Channel Errors)"
                        else:
                            reply_txt = f"✅ Video #{rid} approved & scheduled ({sched_date} {sched_time})!"
                            button_badge = f"✅ Approved · {sched_time}"
                    elif act == "reject":
                        conn.execute(
                            "UPDATE reels SET approval_status='rejected', status='rejected', updated_at=? WHERE id=?",
                            (utc_now(), rid),
                        )
                        log_pipeline(rid, "Telegram 1-Tap", "rejected", "Declined from Telegram phone button.")
                        reply_txt = f"❌ Video #{rid} declined."
                        button_badge = "❌ Declined"
                    else:
                        reply_txt = f"Video #{rid} not found."
                    conn.commit()
                    conn.close()
                    approvals += 1

                elif act == "retry_pub":
                    conn = get_connection()
                    row = conn.execute("SELECT * FROM reels WHERE id = ? AND user_id = ?", (rid, user_id)).fetchone()
                    conn.close()
                    if row:
                        rdict = dict(row)
                        prev_pub = json.loads(rdict.get("publish_result_json") or "{}")
                        all_plats = json.loads(rdict.get("platforms_json") or "[]")
                        failed_only = prev_pub.get("failed_channels") or list((prev_pub.get("errors") or {}).keys()) or all_plats
                        new_pub = await dispatch_publish(
                            rdict,
                            all_plats,
                            rdict.get("scheduled_time") or "19:00",
                            settings,
                            scheduled_date=rdict.get("scheduled_date") or datetime.now().date().isoformat(),
                            force_now=True,
                            existing_result=prev_pub,
                            only_platforms=failed_only,
                        )
                        conn2 = get_connection()
                        conn2.execute(
                            "UPDATE reels SET publish_result_json=?, updated_at=? WHERE id=?",
                            (json.dumps(new_pub, ensure_ascii=False), utc_now(), rid),
                        )
                        conn2.commit()
                        conn2.close()
                        log_pipeline(rid, "Telegram Retry", "completed" if not new_pub.get("failed_channels") else "failed", f"Retried via Telegram ({new_pub.get('mode')})", new_pub)
                        if new_pub.get("mode") == "live_published":
                            urls = "\n".join(f"• {k}: {v}" for k, v in (new_pub.get("live_urls") or {}).items())
                            reply_txt = f"🎉 Retry Succeeded! Reel #{rid} is now LIVE on all channels!\n{urls}"
                            button_badge = "✅ All Channels Live"
                        else:
                            errs = "\n".join(f"• {k}: {str(v)[:130]}" for k, v in (new_pub.get("errors") or {}).items())
                            reply_txt = f"⚠️ Reel #{rid} Retry Result ({new_pub.get('mode')}):\nStill failing:\n{errs}"
                        approvals += 1
                    else:
                        reply_txt = f"Reel #{rid} not found."

                elif act == "skip_pub":
                    conn = get_connection()
                    row = conn.execute("SELECT publish_result_json FROM reels WHERE id = ? AND user_id = ?", (rid, user_id)).fetchone()
                    if row:
                        prev_pub = json.loads(row["publish_result_json"] or "{}")
                        prev_pub["dismissed"] = True
                        prev_pub["errors"] = {}
                        prev_pub["failed_channels"] = []
                        if prev_pub.get("succeeded_channels"):
                            prev_pub["mode"] = "live_published"
                        conn.execute(
                            "UPDATE reels SET publish_result_json=?, updated_at=? WHERE id=?",
                            (json.dumps(prev_pub, ensure_ascii=False), utc_now(), rid),
                        )
                        conn.commit()
                    conn.close()
                    reply_txt = f"⏭️ Dismissed remaining failed channels for Reel #{rid}."
                    button_badge = "⏭️ Skipped"
                    approvals += 1

                elif act == "retry_all_failed":
                    conn = get_connection()
                    bad_rows = conn.execute(
                        """
                        SELECT * FROM reels
                        WHERE user_id = ? AND status = 'published'
                          AND (publish_result_json LIKE '%"partial_published"%' OR publish_result_json LIKE '%"publish_failed"%' OR publish_result_json LIKE '%"publish_needs_setup"%')
                        ORDER BY id DESC LIMIT 8
                        """,
                        (user_id,),
                    ).fetchall()
                    conn.close()
                    fixed_cnt = 0
                    still_cnt = 0
                    summary_lines = []
                    for br in bad_rows:
                        rdict = dict(br)
                        prev_pub = json.loads(rdict.get("publish_result_json") or "{}")
                        all_plats = json.loads(rdict.get("platforms_json") or "[]")
                        failed_only = prev_pub.get("failed_channels") or list((prev_pub.get("errors") or {}).keys()) or all_plats
                        new_pub = await dispatch_publish(
                            rdict,
                            all_plats,
                            rdict.get("scheduled_time") or "19:00",
                            settings,
                            scheduled_date=rdict.get("scheduled_date") or datetime.now().date().isoformat(),
                            force_now=True,
                            existing_result=prev_pub,
                            only_platforms=failed_only,
                        )
                        conn2 = get_connection()
                        conn2.execute(
                            "UPDATE reels SET publish_result_json=?, updated_at=? WHERE id=?",
                            (json.dumps(new_pub, ensure_ascii=False), utc_now(), rdict["id"]),
                        )
                        conn2.commit()
                        conn2.close()
                        if new_pub.get("mode") == "live_published":
                            fixed_cnt += 1
                            summary_lines.append(f"✅ #{rdict['id']} now all live!")
                        else:
                            still_cnt += 1
                            err_k = ", ".join((new_pub.get("errors") or {}).keys())
                            summary_lines.append(f"❌ #{rdict['id']} still failed: {err_k}")
                    reply_txt = (
                        f"🔄 Bulk Retry Finished!\n✅ Fixed: {fixed_cnt} | ❌ Still Failed: {still_cnt}\n"
                        + ("\n".join(summary_lines) if summary_lines else "No failed videos found.")
                    )
                    button_badge = f"🔄 Retried ({fixed_cnt} Fixed)"
                    approvals += 1

                # Replace original Approve/Decline buttons with live status badge so user sees instant visual confirmation!
                if chat_id and message_id and button_badge:
                    try:
                        await client.post(
                            f"https://api.telegram.org/bot{token}/editMessageReplyMarkup",
                            json={
                                "chat_id": chat_id,
                                "message_id": message_id,
                                "reply_markup": {"inline_keyboard": [[{"text": button_badge, "callback_data": "noop"}]]},
                            },
                        )
                    except Exception:
                        pass

                if chat_id and reply_txt:
                    await client.post(
                        f"https://api.telegram.org/bot{token}/sendMessage",
                        json={"chat_id": chat_id, "text": reply_txt[:3900]},
                    )
        return {"imported": imported, "approvals": approvals}

    # B) Handle Direct Video Uploads sent to the Telegram Bot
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
    return {"imported": imported, "approvals": approvals}


async def sync_telegram_inbox(settings: Dict[str, str], user_id: int) -> Dict[str, Any]:
    """
    On live HTTPS servers: ensures Real-Time Telegram Webhook is registered (so button taps respond in <300ms!).
    On local/HTTP dev servers: polls getUpdates with explicit allowed_updates including callback_query.
    """
    token = settings.get("telegram_bot_token", "").strip()
    if not token:
        return {
            "ok": False,
            "imported_videos": 0,
            "approvals_processed": 0,
            "message": "Connect your Telegram Bot Token in Settings & Social Channels first.",
        }

    # On live HTTPS VPS, use real-time Webhook so Approve/Decline buttons react INSTANTLY!
    wh = await ensure_telegram_webhook(settings, user_id)
    if wh.get("webhook_active"):
        return {
            "ok": True,
            "imported_videos": 0,
            "approvals_processed": 0,
            "message": "Real-time Telegram Webhook active ✓ Button taps & uploads process instantly.",
        }

    last_offset = int(settings.get("telegram_last_update_id") or 0)
    imported = 0
    approvals = 0
    max_update_id = last_offset

    try:
        async with httpx.AsyncClient(timeout=45) as client:
            r = await client.get(
                f"https://api.telegram.org/bot{token}/getUpdates",
                params={
                    "offset": last_offset + 1,
                    "limit": 20,
                    "timeout": 1,
                    "allowed_updates": json.dumps(["message", "channel_post", "callback_query"]),
                },
            )
            data = r.json()
            if not data.get("ok"):
                desc = data.get("description", "Failed to check Telegram inbox")
                # Auto-clear stale external webhook on HTTP/local mode if 409 Conflict occurs
                if "webhook" in desc.lower():
                    await client.post(f"https://api.telegram.org/bot{token}/deleteWebhook")
                return {
                    "ok": False,
                    "imported_videos": 0,
                    "approvals_processed": 0,
                    "message": desc,
                }

            updates: List[Dict[str, Any]] = data.get("result", [])
            for upd in updates:
                uid = int(upd.get("update_id", 0))
                if uid > max_update_id:
                    max_update_id = uid
                res = await process_telegram_update(upd, settings, user_id, client)
                imported += res["imported"]
                approvals += res["approvals"]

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

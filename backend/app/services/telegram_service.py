from __future__ import annotations

import hashlib
import hmac
import json
import re
import subprocess
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import httpx

from app.database import MEDIA_DIR, ensure_user_default_workspace, get_connection, log_pipeline, update_settings, utc_now
from app.services.auth_service import _get_secret
from app.services.publisher_service import _get_public_base_url, dispatch_publish
from app.services.telegram_vault_service import (
    get_authorized_chat_ids,
    get_global_telegram_bots,
    resolve_bot_for_workspace,
    update_bot_offset,
)

# Tracks tokens whose webhook was already cleared for instant long-polling this boot
_CLEARED_WEBHOOKS: set[str] = set()

_CODE_CHANGE_PATTERNS = re.compile(
    r"(code\s*change|edit\s*code|modify\s*code|source\s*code|new\s*feature|add\s*feature|build\s*feature|"
    r"redesign\s*ui|change\s*ui|fix\s*code|fix\s*bug\s*in|deploy|docker|dockerfile|database\s*schema|"
    r"কোড\s*(পরিবর্তন|চেঞ্জ|বদলা|এডিট|লিখ)|নতুন\s*ফিচার|ফিচার\s*(যোগ|বানা|এড)|ইউআই\s*(বদলা|চেঞ্জ)|সার্ভার\s*কনফিগ)",
    re.IGNORECASE,
)

_EMOJI_STRIP_RE = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF\uFE0F]")


def _clean_tg_text(text: str) -> str:
    """Removes decorative emojis for crisp, professional formatted Telegram messages."""
    cleaned = _EMOJI_STRIP_RE.sub("", text or "")
    cleaned = re.sub(r"[ \t]{2,}", " ", cleaned)
    return re.sub(r"\n[ \t]+", "\n", cleaned).strip()


def _two_way_reminder_text(lang: str = "bn") -> str:
    if lang == "bn":
        return (
            "2-Way AI চ্যাট চালু আছে:\n"
            "আপনি এখানে সরাসরি ভিডিও পাঠাতে পারেন (ক্যাপশন/কভার না দিলে অটো তৈরি হবে) "
            "অথবা মেসেজ করে স্ট্যাটাস, অ্যাপ্রুভাল, টাইটেল/ক্যাপশন এডিট ও আইডিয়া ম্যানেজ করতে পারেন।"
        )
    return (
        "2-Way AI Chat Active:\n"
        "Send any video here (cover & caption auto-generated if blank) "
        "or message anytime for status, approvals, caption edits & new ideas."
    )


def _code_refusal_text(lang: str = "bn") -> str:
    if lang == "bn":
        return (
            "[অনুমতি সীমাবদ্ধ]\n"
            "দুঃখিত, আমি অ্যাপের সোর্স কোড বা নতুন ফিচার পরিবর্তন করতে পারি না।\n"
            "নতুন ফিচার বা কোড পরিবর্তনের জন্য অনুগ্রহ করে আপনার ডেভেলপারের সাথে যোগাযোগ করুন।\n\n"
            "ডাটা-সংক্রান্ত যে কাজগুলো আমি এখনই করে দিতে পারি:\n"
            "• ভিডিও অ্যাপ্রুভ / ডিক্লাইন\n"
            "• টাইটেল ও ক্যাপশন এডিট\n"
            "• নতুন আইডিয়া ও হুক যোগ করা\n"
            "• স্মার্ট গ্রোথ অ্যানালাইসিস ও লাইভ স্ট্যাটাস"
        )
    return (
        "[Restricted Action]\n"
        "Sorry, I cannot modify application source code or build new software features.\n"
        "Please contact your developer for new features or code changes.\n\n"
        "Data tasks I can handle right here:\n"
        "• Approve / decline pending videos\n"
        "• Edit titles & captions\n"
        "• Add new topic ideas & hooks\n"
        "• Run growth analysis, pause/resume brands & check live status"
    )


def _resolve_send_targets(
    settings: Dict[str, str],
    workspace_id: Optional[int] = None,
    roles: Optional[set] = None,
    bot_override: Optional[Dict[str, Any]] = None,
) -> Tuple[str, List[str], Optional[Dict[str, Any]]]:
    bot = bot_override or resolve_bot_for_workspace(settings, workspace_id)
    token = ((bot.get("bot_token") if bot else "") or settings.get("telegram_bot_token") or "").strip()
    chat_ids = get_authorized_chat_ids(bot, settings, roles=roles)
    return token, chat_ids, bot


async def send_two_way_welcome_ping(
    settings: Dict[str, str],
    user_id: int,
    bot_id: Optional[str] = None,
    workspace_id: Optional[int] = None,
) -> Dict[str, Any]:
    """Sends a friendly 2-way activation confirmation message to all active users of the selected bot."""
    bots = get_global_telegram_bots(settings)
    bot = next((b for b in bots if bot_id and b.get("id") == bot_id), None) or resolve_bot_for_workspace(settings, workspace_id)
    token, chat_ids, bot = _resolve_send_targets(settings, workspace_id=workspace_id, bot_override=bot)
    if not token or not chat_ids:
        return {"ok": False, "sent_count": 0, "message": "Add Bot Token and at least 1 active User Chat ID first."}

    lang = (settings.get("default_language") or "bn").strip().lower()
    brand_name = (settings.get("brand_name") or "Creator Studio").strip()
    msg = (
        f"*{brand_name} — 2-Way Telegram Remote [ACTIVE]*\n"
        f"────────────────────\n"
        f"{_two_way_reminder_text(lang)}\n\n"
        + (
            "*উদাহরণ মেসেজ:*\n"
            "• `/status` — আজকের লাইভ রিপোর্ট\n"
            "• `শেষ ভিডিওর ক্যাপশন বদলে ... দাও`\n"
            "• `নতুন আইডিয়া যোগ করো: ...`\n"
            "• যেকোনো ভিডিও সরাসরি পাঠান (অটো কভার ও ক্যাপশন তৈরি হবে)"
            if lang == "bn"
            else "*Try messaging:*\n"
            "• `/status` — Today's live studio report\n"
            "• `Approve reel #12`\n"
            "• `Add idea: ...`\n"
            "• Send any video directly (auto cover & caption)"
        )
    )
    sent = 0
    last_err = ""
    async with httpx.AsyncClient(timeout=20) as client:
        for cid in chat_ids:
            try:
                r = await client.post(
                    f"https://api.telegram.org/bot{token}/sendMessage",
                    json={"chat_id": cid, "text": msg, "parse_mode": "Markdown"},
                )
                if r.status_code == 200 and r.json().get("ok"):
                    sent += 1
                else:
                    last_err = r.json().get("description", f"HTTP {r.status_code}")
            except Exception as exc:
                last_err = str(exc)[:100]
    if sent > 0:
        return {"ok": True, "sent_count": sent, "message": f"2-Way activation ping sent to {sent}/{len(chat_ids)} authorized user(s) ✓"}
    return {"ok": False, "sent_count": 0, "message": f"Failed to notify users: {last_err or 'Check Chat ID & tap /start on bot'}"}


async def send_telegram_notice(
    settings: Dict[str, str],
    message: str,
    workspace_id: Optional[int] = None,
) -> Dict[str, Any]:
    """Broadcasts a short plain-text operational alert (budget warning, client review feedback) to all authorized users."""
    token, chat_ids, _ = _resolve_send_targets(settings, workspace_id=workspace_id)
    if not token or not chat_ids:
        return {"sent": False, "reason": "Telegram not configured"}
    sent = 0
    async with httpx.AsyncClient(timeout=15) as client:
        for cid in chat_ids:
            try:
                r = await client.post(
                    f"https://api.telegram.org/bot{token}/sendMessage",
                    json={"chat_id": cid, "text": message[:3800]},
                )
                if r.status_code == 200 and r.json().get("ok"):
                    sent += 1
            except Exception:
                continue
    return {"sent": sent > 0, "sent_count": sent}


def make_telegram_webhook_sig(user_id: int) -> str:
    """Deterministic, non-expiring HMAC-SHA256 signature for this user's Telegram webhook URL."""
    return hmac.new(_get_secret(), f"tg_webhook:{int(user_id)}".encode("utf-8"), hashlib.sha256).hexdigest()[:32]


async def ensure_telegram_webhook(settings: Dict[str, str], user_id: int, force: bool = False) -> Dict[str, Any]:
    """Kept for compatibility; primary delivery now uses reliable instant outbound long-polling."""
    return {"webhook_active": False}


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
                return {"ok": True, "username": f"@{username}", "message": f"Connected to Telegram Bot @{username} ✓ (2-Way Ready)"}
            return {"ok": False, "message": f"Telegram error: {data.get('description', 'Invalid token')}"}
    except Exception as exc:
        return {"ok": False, "message": f"Telegram network error: {str(exc)[:140]}"}


async def fetch_telegram_user_profile(bot_token: str, chat_id: str) -> Dict[str, Any]:
    """
    Fetches a Telegram user's real full name, @username, and caches their profile photo locally
    under /media/tg_avatars/{chat_id}.jpg (so the secret Bot Token is NEVER exposed to the browser).
    """
    tok = (bot_token or "").strip()
    cid = str(chat_id or "").strip()
    if not tok or not cid:
        return {"ok": False, "message": "Bot token and Chat ID are required."}

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.get(
                f"https://api.telegram.org/bot{tok}/getChat",
                params={"chat_id": cid},
            )
            data = r.json()
            if not data.get("ok"):
                desc = data.get("description") or "User not found — ask this user to send /start to your bot first."
                return {"ok": False, "chat_id": cid, "message": desc}

            res = data.get("result") or {}
            first = str(res.get("first_name") or "").strip()
            last = str(res.get("last_name") or "").strip()
            title = str(res.get("title") or "").strip()
            real_name = f"{first} {last}".strip() or title or str(res.get("username") or "").strip()
            uname_raw = str(res.get("username") or "").strip()
            tg_username = f"@{uname_raw}" if uname_raw else ""

            # Resolve small profile photo file_id via getChat.photo or getUserProfilePhotos
            file_id = ""
            photo_obj = res.get("photo")
            if isinstance(photo_obj, dict):
                file_id = str(photo_obj.get("small_file_id") or photo_obj.get("big_file_id") or "").strip()
            if not file_id and cid.lstrip("-").isdigit() and not cid.startswith("-"):
                try:
                    pr = await client.get(
                        f"https://api.telegram.org/bot{tok}/getUserProfilePhotos",
                        params={"user_id": cid, "limit": 1},
                    )
                    pdata = pr.json()
                    if pdata.get("ok"):
                        photos = (pdata.get("result") or {}).get("photos") or []
                        if photos and isinstance(photos[0], list) and photos[0]:
                            # pick small/medium thumbnail
                            pick = photos[0][0]
                            file_id = str(pick.get("file_id") or "").strip()
                except Exception:
                    pass

            avatar_url = ""
            if file_id:
                try:
                    gf = await client.get(
                        f"https://api.telegram.org/bot{tok}/getFile",
                        params={"file_id": file_id},
                    )
                    gdata = gf.json()
                    fpath = ((gdata.get("result") or {}).get("file_path") or "").strip()
                    if gdata.get("ok") and fpath:
                        img_resp = await client.get(f"https://api.telegram.org/file/bot{tok}/{fpath}")
                        if img_resp.status_code == 200 and img_resp.content:
                            av_dir = MEDIA_DIR / "tg_avatars"
                            av_dir.mkdir(parents=True, exist_ok=True)
                            safe_cid = re.sub(r"[^0-9A-Za-z_-]", "_", cid)
                            out_path = av_dir / f"{safe_cid}.jpg"
                            out_path.write_bytes(img_resp.content)
                            ts = int(datetime.now().timestamp())
                            avatar_url = f"/media/tg_avatars/{safe_cid}.jpg?v={ts}"
                except Exception:
                    pass

            return {
                "ok": True,
                "chat_id": cid,
                "tg_name": real_name,
                "tg_username": tg_username,
                "avatar_url": avatar_url,
                "message": f"Found {real_name or cid}" + (f" ({tg_username})" if tg_username else ""),
            }
    except Exception as exc:
        return {"ok": False, "chat_id": cid, "message": f"Telegram lookup failed: {str(exc)[:120]}"}


async def send_reel_for_approval(
    settings: Dict[str, str],
    reel_id: int,
    title: str,
    caption: str,
    scheduled_time: str,
    video_path: Path,
    workspace_id: Optional[int] = None,
) -> Dict[str, Any]:
    token, chat_ids, _ = _resolve_send_targets(settings, workspace_id=workspace_id, roles={"admin", "approver"})
    if not token or not chat_ids:
        return {"sent": False, "reason": "Connect Telegram Bot Token & at least 1 authorized User Chat ID in Settings."}
    if not video_path.exists():
        return {"sent": False, "reason": "Video file not found."}

    text = (
        f"*Video #{reel_id} — Ready for Approval*\n"
        f"────────────────────\n"
        f"*Title:* {title}\n"
        f"*Schedule:* `{scheduled_time}`\n\n"
        f"*Caption:*\n{caption[:550]}\n\n"
        f"Select an action below:"
    )
    reply_markup = json.dumps(
        {
            "inline_keyboard": [
                [
                    {"text": "Approve & Schedule", "callback_data": f"approve:{reel_id}"},
                    {"text": "Decline", "callback_data": f"reject:{reel_id}"},
                ]
            ]
        }
    )
    sent_count = 0
    first_msg_id = None
    last_reason = ""
    try:
        video_bytes = video_path.read_bytes()
        async with httpx.AsyncClient(timeout=60) as client:
            for cid in chat_ids:
                files = {"video": (video_path.name, video_bytes, "video/mp4")}
                data = {
                    "chat_id": cid,
                    "caption": text,
                    "parse_mode": "Markdown",
                    "reply_markup": reply_markup,
                }
                r = await client.post(f"https://api.telegram.org/bot{token}/sendVideo", data=data, files=files)
                res = r.json()
                if res.get("ok"):
                    sent_count += 1
                    if first_msg_id is None:
                        first_msg_id = res["result"].get("message_id")
                else:
                    last_reason = res.get("description", "Failed to send video")
        if sent_count > 0:
            return {"sent": True, "message_id": first_msg_id, "sent_users": sent_count}
        return {"sent": False, "reason": last_reason or "Failed to send video"}
    except Exception as exc:
        return {"sent": False, "reason": str(exc)[:160]}


async def send_publish_status_alert(
    settings: Dict[str, str],
    reel_id: int,
    title: str,
    pub_result: Dict[str, Any],
    workspace_id: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Sends an immediate Telegram alert to all authorized team users when a scheduled/manual publish fails or partially succeeds.
    """
    token, chat_ids, _ = _resolve_send_targets(settings, workspace_id=workspace_id)
    if not token or not chat_ids:
        return {"sent": False, "reason": "Telegram not configured"}

    mode = pub_result.get("mode", "")
    succeeded = pub_result.get("succeeded_channels") or []
    failed = pub_result.get("failed_channels") or list((pub_result.get("errors") or {}).keys())
    live_urls = pub_result.get("live_urls") or {}
    errors = pub_result.get("errors") or {}
    hints = pub_result.get("error_hints") or {}

    if mode == "partial_published":
        header = f"[PARTIAL PUBLISH] Reel #{reel_id}"
    elif mode == "publish_failed":
        header = f"[PUBLISH FAILED] Reel #{reel_id}"
    else:
        header = f"[PUBLISHED LIVE] Reel #{reel_id}"

    lines = [header, "────────────────────", f"Title: {title}", ""]
    if succeeded:
        lines.append("Succeeded Channels:")
        for ch in succeeded:
            u = live_urls.get(ch, "")
            lines.append(f"• {ch.replace('_', ' ').title()}" + (f": {u}" if u else " (Live)"))
        lines.append("")
    if failed:
        lines.append("Failed Channels (Reason & Fix):")
        for ch in failed:
            err = str(errors.get(ch, "Upload failed"))[:180]
            hint = str(hints.get(ch, ""))[:140]
            lines.append(f"• {ch.replace('_', ' ').title()}: {err}")
            if hint:
                lines.append(f"  Fix: {hint}")

    keyboard = None
    if failed:
        keyboard = {
            "inline_keyboard": [
                [
                    {"text": f"Retry Failed ({len(failed)})", "callback_data": f"retry_pub:{reel_id}"},
                    {"text": "Skip / Dismiss", "callback_data": f"skip_pub:{reel_id}"},
                ]
            ]
        }

    sent_any = False
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            for cid in chat_ids:
                payload: Dict[str, Any] = {"chat_id": cid, "text": "\n".join(lines)[:3900]}
                if keyboard:
                    payload["reply_markup"] = keyboard
                r = await client.post(f"https://api.telegram.org/bot{token}/sendMessage", json=payload)
                if r.status_code == 200:
                    sent_any = True
        return {"sent": sent_any}
    except Exception as exc:
        return {"sent": False, "reason": str(exc)[:140]}


async def send_daily_publish_digest(settings: Dict[str, str], user_id: int, workspace_id: Optional[int] = None) -> Dict[str, Any]:
    """
    Compiles & sends the Daily Publishing Status Report to all authorized Telegram users:
      - Summarizes All Live, Partial, Failed, and Still Scheduled videos for today
      - Includes gentle 2-Way AI Chat reminder so team members know they can reply or send videos anytime!
    """
    token, chat_ids, _ = _resolve_send_targets(settings, workspace_id=workspace_id)
    if not token or not chat_ids:
        return {"ok": False, "sent": False, "message": "Connect Telegram Bot Token & User Chat ID in Settings first."}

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
        f"Daily Publishing Report ({today_s})",
        "────────────────────",
        f"Live: {len(all_live)} | Partial: {len(partial_list)} | Failed: {len(failed_list)} | Waiting: {len(waiting_list)}",
        "",
    ]

    problem_items = partial_list + failed_list
    if problem_items:
        lines.append("Needs Attention (Failed / Partial Channels):")
        for r, pub in problem_items[:6]:
            errs = pub.get("errors") or {}
            ok_chs = pub.get("succeeded_channels") or []
            lines.append(f"• #{r['id']} {r['title'][:45]}")
            if ok_chs:
                lines.append(f"  Live: {', '.join(c.replace('_', ' ') for c in ok_chs)}")
            for ch, emsg in errs.items():
                lines.append(f"  Failed ({ch.replace('_', ' ')}): {str(emsg)[:130]}")
        lines.append("")
        lines.append("Tap below to retry ONLY the failed channels (already-posted channels will not be duplicated):")
    elif all_live:
        lines.append("All scheduled videos published cleanly across connected channels today.")
    else:
        lines.append("No failed schedules today. All systems healthy.")

    lang = (settings.get("default_language") or "bn").strip().lower()
    lines.append("")
    lines.append("────────────────────")
    lines.append(_two_way_reminder_text(lang))

    sent_cnt = 0
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            for cid in chat_ids:
                payload: Dict[str, Any] = {"chat_id": cid, "text": "\n".join(lines)[:3900]}
                if problem_items:
                    payload["reply_markup"] = {
                        "inline_keyboard": [
                            [{"text": f"Retry All Failed ({len(problem_items)} videos)", "callback_data": "retry_all_failed:0"}]
                        ]
                    }
                resp = await client.post(f"https://api.telegram.org/bot{token}/sendMessage", json=payload)
                if resp.status_code == 200:
                    sent_cnt += 1
        if sent_cnt > 0:
            return {
                "ok": True,
                "sent": True,
                "all_live": len(all_live),
                "partial": len(partial_list),
                "failed": len(failed_list),
                "message": f"Daily status report sent to {sent_cnt} Telegram user(s) ({len(all_live)} live, {len(problem_items)} needing retry) ✓",
            }
        return {"ok": False, "sent": False, "message": "Telegram delivery failed — verify Bot Token & Chat ID"}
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


async def _auto_generate_upload_title_caption(
    settings: Dict[str, str],
    raw_caption: str,
    filename: str,
) -> Tuple[str, str, bool]:
    """
    When a user sends a video via Telegram without a caption (or only a brief hint),
    generates a crisp brand-aligned Title + Caption + Hashtags in 1 ultra-low-token call.
    Returns (title, full_caption, was_auto_generated).
    """
    clean_cap = (raw_caption or "").strip()
    if len(clean_cap) >= 35:
        first_line = clean_cap.splitlines()[0].strip()[:60]
        return first_line or "Direct Upload Reel", clean_cap, False

    brand = (settings.get("brand_name") or "Creator Studio").strip()
    niche = (settings.get("default_niche") or "Short-form content").strip()
    lang = (settings.get("default_language") or "bn").strip().lower()
    cta = (settings.get("default_cta_keyword") or "INFO").strip()
    tags = (settings.get("brand_hashtags") or "#Reels #Shorts").strip()
    hint = clean_cap or Path(filename or "video.mp4").stem.replace("_", " ").replace("-", " ")[:50]

    try:
        from app.services.llm_service import call_llm_json

        lang_txt = "natural Bangladeshi Bangla (বাংলা)" if lang == "bn" else "concise engaging English"
        sys_p = f"Write a short-form social reel title & caption in {lang_txt}. Value-first, non-pushy, ultra-concise. Strict JSON only."
        usr_p = (
            f"Brand:{brand} | Niche:{niche} | Hint:{hint} | CTA:{cta} | Hashtags:{tags}\n"
            'JSON: {"title":"<=55 chars","caption":"2-3 punchy lines + CTA + hashtags"}'
        )
        parsed, _ = await call_llm_json(settings, sys_p, usr_p, max_tokens=260, agent_role="script")
        if isinstance(parsed, dict) and parsed.get("title") and parsed.get("caption"):
            return str(parsed["title"]).strip()[:70], str(parsed["caption"]).strip()[:900], True
    except Exception:
        pass

    # 0-token smart brand fallback
    if lang == "bn":
        fb_title = (clean_cap[:55] if clean_cap else f"{brand} — নতুন রিলস ভিডিও")
        fb_cap = f"{fb_title}\n\nবিস্তারিত গাইড পেতে সেভ করুন এবং কমেন্টে লিখুন {cta}।\n\n{tags}"
    else:
        fb_title = (clean_cap[:55] if clean_cap else f"{brand} — New Short Video")
        fb_cap = f"{fb_title}\n\nSave this tip and comment {cta} for more!\n\n{tags}"
    return fb_title, fb_cap, True


async def _handle_telegram_ai_chat(
    text_in: str,
    chat_id: Any,
    settings: Dict[str, str],
    user_id: int,
    workspace_id: int,
    token: str,
    client: httpx.AsyncClient,
    two_way_enabled: bool = True,
) -> int:
    """
    Token-optimized 2-Way Telegram AI Chat handler:
      - 0-token fast commands (/start, /help, /status)
      - Strict Code-Change Guardrail (NEVER edits code/features; directs user to Developer)
      - Compact single-call AI Data Agent (~250 tokens) for approvals, caption edits, ideas, growth runs & brand pause/resume.
    """
    clean_txt = (text_in or "").strip()
    if not clean_txt:
        return 0
    low = clean_txt.lower()
    lang = (settings.get("default_language") or "bn").strip().lower()
    # Match user's message script (Bangla vs English)
    is_bn = bool(re.search(r"[\u0980-\u09FF]", clean_txt)) or lang == "bn"
    reply_lang = "bn" if is_bn else "en"

    async def _send(msg_text: str, markdown: bool = False) -> None:
        clean_out = _clean_tg_text(msg_text)[:3900]
        payload_s: Dict[str, Any] = {"chat_id": chat_id, "text": clean_out}
        if markdown:
            payload_s["parse_mode"] = "Markdown"
        resp = await client.post(f"https://api.telegram.org/bot{token}/sendMessage", json=payload_s)
        if markdown and (resp.status_code != 200 or not resp.json().get("ok")):
            await client.post(
                f"https://api.telegram.org/bot{token}/sendMessage",
                json={"chat_id": chat_id, "text": clean_out.replace("*", "").replace("`", "")},
            )

    # 1) 0-TOKEN FAST COMMANDS (/start, /help)
    if low in ("/start", "/help", "help", "hi", "hello", "হ্যালো", "হেল্প"):
        brand = settings.get("brand_name") or "Creator Studio"
        await _send(
            f"*{brand} — 2-Way AI Remote [ACTIVE]*\n"
            f"────────────────────\n"
            f"{_two_way_reminder_text(reply_lang)}\n\n"
            + (
                "*যা করতে পারবেন:*\n"
                "• `/status` — লাইভ স্ট্যাটাস ও পেন্ডিং ভিডিও দেখুন\n"
                "• সরাসরি ভিডিও পাঠান (কভার ও ক্যাপশন অটো তৈরি হবে)\n"
                "• মেসেজ করুন: \"রিল #12 অ্যাপ্রুভ করো\", \"রিল #12 এর টাইটেল বদলে ... দাও\", \"নতুন আইডিয়া যোগ করো: ...\", \"স্মার্ট অ্যানালাইসিস চালাও\"\n"
                "• কোড বা নতুন ফিচার পরিবর্তনের জন্য ডেভেলপারের সাথে যোগাযোগ করুন।"
                if reply_lang == "bn"
                else "*Available Actions:*\n"
                "• `/status` — Live studio status & pending approvals\n"
                "• Send any video (auto cover & caption if blank)\n"
                "• Message naturally: \"Approve reel #12\", \"Update reel #12 title to ...\", \"Add idea: ...\", \"Run growth analysis\"\n"
                "• For code changes or new features, please contact your developer."
            ),
            markdown=True,
        )
        return 1

    # 2) 0-TOKEN STRICT CODE / NEW-FEATURE GUARDRAIL
    if _CODE_CHANGE_PATTERNS.search(clean_txt):
        await _send(_code_refusal_text(reply_lang))
        return 1

    # Fetch compact workspace snapshot (tiny payload -> ultra low token cost!)
    conn = get_connection()
    pending_rows = conn.execute(
        "SELECT id, title, scheduled_time FROM reels WHERE user_id = ? AND workspace_id = ? AND status = 'ready_for_approval' ORDER BY id DESC LIMIT 5",
        (user_id, workspace_id),
    ).fetchall()
    pub_cnt = int(
        conn.execute(
            "SELECT COUNT(*) AS c FROM reels WHERE user_id = ? AND workspace_id = ? AND status = 'published'",
            (user_id, workspace_id),
        ).fetchone()["c"]
    )
    q_rows = conn.execute(
        "SELECT id, title, topic FROM content_map WHERE user_id = ? AND workspace_id = ? AND status = 'not_yet' ORDER BY id DESC LIMIT 3",
        (user_id, workspace_id),
    ).fetchall()
    ws_row = conn.execute("SELECT name, is_active FROM workspaces WHERE id = ?", (workspace_id,)).fetchone()
    conn.close()

    ws_name = ws_row["name"] if ws_row else (settings.get("brand_name") or "Brand Studio")
    ws_active = (int(ws_row["is_active"]) != 0) if (ws_row and ws_row["is_active"] is not None) else True

    # 3) 0-TOKEN FAST /status COMMAND
    if low in ("/status", "status", "স্ট্যাটাস", "রিপোর্ট"):
        p_lines = "\n".join(f"• #{r['id']} {r['title'][:42]} ({r['scheduled_time']})" for r in pending_rows) or "• None"
        q_lines = "\n".join(f"• {(r['title'] or r['topic'])[:44]}" for r in q_rows) or "• Empty"
        await _send(
            f"*{ws_name}* — `[{'24/7 ACTIVE' if ws_active else 'PAUSED'}]`\n"
            f"────────────────────\n"
            f"• Ready for Approval: *{len(pending_rows)}*\n"
            f"• Published / Scheduled: *{pub_cnt}*\n"
            f"• Upcoming Scripts: *{len(q_rows)}+*\n\n"
            f"*Pending Reels:*\n{p_lines}\n\n"
            f"*Upcoming Scripts:*\n{q_lines}",
            markdown=True,
        )
        return 1

    if not two_way_enabled:
        await _send("2-Way AI Chat is currently paused for this bot. Enable it in Settings -> Telegram Remote.")
        return 1

    # 4) SINGLE ULTRA-COMPACT TOKEN-OPTIMIZED AI CALL (~250 tokens!)
    from app.services.llm_service import call_llm_json

    compact_ctx = {
        "brand": ws_name,
        "active": ws_active,
        "pending": [{"id": int(r["id"]), "t": str(r["title"])[:40]} for r in pending_rows],
        "published_total": pub_cnt,
        "next_scripts": [str(r["title"] or r["topic"])[:40] for r in q_rows],
    }
    lang_label = "natural Bangladeshi Bangla (বাংলা)" if reply_lang == "bn" else "concise plain English"
    sys_p = (
        f"You are a 2-way Telegram Studio Data Assistant. Reply ONLY in {lang_label}. "
        "STRICT RULE: You can ONLY answer questions and manage studio DATA (approve/reject reels, edit reel title/caption, add topic idea, run growth analysis, pause/resume brand). "
        "If the user asks for ANY app code change, UI redesign, new software feature, or server change, set action='code_change_refusal'. "
        "Never use emojis or icons in replies; use clean formatted plain text only. "
        "Be ultra-brief to save tokens. Return ONLY compact valid JSON."
    )
    usr_p = (
        f"State:{json.dumps(compact_ctx, ensure_ascii=False, separators=(',', ':'))}\n"
        f"Msg:{clean_txt[:350]}\n"
        'JSON:{"action":"reply_only"|"status_summary"|"approve_reel"|"reject_reel"|"update_reel"|"add_idea"|"run_growth_analysis"|"toggle_brand"|"code_change_refusal",'
        '"reel_id":0,"title":"","caption":"","topic":"","hook":"","active":true,"reply":"concise reply"}'
    )
    parsed, _ = await call_llm_json(settings, sys_p, usr_p, max_tokens=280, agent_role="analytics")
    if not isinstance(parsed, dict) or not parsed.get("action"):
        await _send(
            "মেসেজ পেয়েছি। `/status` লিখে লাইভ স্ট্যাটাস দেখুন, অথবা সরাসরি ভিডিও পাঠান (অটো কভার ও ক্যাপশন তৈরি হবে)।"
            if reply_lang == "bn"
            else "Message received. Send `/status` for live stats, or send a video (cover & caption auto-generated).",
            markdown=True,
        )
        return 1

    action = str(parsed.get("action") or "reply_only").strip().lower()
    ai_reply = str(parsed.get("reply") or "").strip()

    if action == "code_change_refusal":
        await _send(_code_refusal_text(reply_lang))
        return 1

    if action == "approve_reel":
        rid = int(parsed.get("reel_id") or (pending_rows[0]["id"] if pending_rows else 0))
        if rid > 0:
            conn_a = get_connection()
            row = conn_a.execute("SELECT * FROM reels WHERE id = ? AND user_id = ?", (rid, user_id)).fetchone()
            conn_a.close()
            if row:
                rdict = dict(row)
                today_s = datetime.now().date().isoformat()
                sched_date = rdict.get("scheduled_date") or today_s
                sched_time = rdict.get("scheduled_time") or settings.get("daily_publish_time") or "19:00"
                plats = json.loads(rdict.get("platforms_json") or '["instagram","facebook_reels","youtube_shorts"]')
                pub_res = await dispatch_publish(rdict, plats, sched_time, settings, scheduled_date=sched_date, force_now=False)
                conn_u = get_connection()
                conn_u.execute(
                    "UPDATE reels SET approval_status='approved', status='published', current_step='published', scheduled_date=?, publish_result_json=?, updated_at=? WHERE id=?",
                    (sched_date, json.dumps(pub_res, ensure_ascii=False), utc_now(), rid),
                )
                conn_u.commit()
                conn_u.close()
                log_pipeline(rid, "Telegram AI Chat", "completed", f"Approved via 2-way chat ({pub_res.get('mode')}) ✓", pub_res)
                from app.services.audit_service import record_audit_event
                record_audit_event(user_id, workspace_id, f"Telegram ({chat_id})", "telegram", "reel_approved", f"Approved Reel #{rid} via Telegram 2-Way AI Chat", "reel", str(rid))
                await _send(f"[APPROVED] রিল #{rid} অ্যাপ্রুভ ও শিডিউল হয়েছে ({sched_date} · {sched_time})।" if reply_lang == "bn" else f"[APPROVED] Reel #{rid} approved & scheduled ({sched_date} · {sched_time}).")
                return 1

    elif action == "reject_reel":
        rid = int(parsed.get("reel_id") or 0)
        if rid > 0:
            conn_u = get_connection()
            conn_u.execute("UPDATE reels SET approval_status='rejected', status='rejected', updated_at=? WHERE id=? AND user_id=?", (utc_now(), rid, user_id))
            conn_u.commit()
            conn_u.close()
            from app.services.audit_service import record_audit_event
            record_audit_event(user_id, workspace_id, f"Telegram ({chat_id})", "telegram", "reel_rejected", f"Declined Reel #{rid} via Telegram 2-Way AI Chat", "reel", str(rid))
            await _send(f"[DECLINED] রিল #{rid} ডিক্লাইন করা হয়েছে।" if reply_lang == "bn" else f"[DECLINED] Reel #{rid} declined.")
            return 1

    elif action == "update_reel":
        rid = int(parsed.get("reel_id") or (pending_rows[0]["id"] if pending_rows else 0))
        new_t = str(parsed.get("title") or "").strip()[:120]
        new_c = str(parsed.get("caption") or "").strip()[:1500]
        if rid > 0 and (new_t or new_c):
            conn_u = get_connection()
            if new_t and new_c:
                conn_u.execute("UPDATE reels SET title=?, caption=?, updated_at=? WHERE id=? AND user_id=?", (new_t, new_c, utc_now(), rid, user_id))
            elif new_t:
                conn_u.execute("UPDATE reels SET title=?, updated_at=? WHERE id=? AND user_id=?", (new_t, utc_now(), rid, user_id))
            else:
                conn_u.execute("UPDATE reels SET caption=?, updated_at=? WHERE id=? AND user_id=?", (new_c, utc_now(), rid, user_id))
            conn_u.commit()
            conn_u.close()
            from app.services.audit_service import record_audit_event
            record_audit_event(user_id, workspace_id, f"Telegram ({chat_id})", "telegram", "reel_edited", f"Updated Reel #{rid} title/caption via Telegram 2-Way AI", "reel", str(rid))
            await _send(f"[UPDATED] রিল #{rid} আপডেট হয়েছে:\n{new_t or new_c[:120]}" if reply_lang == "bn" else f"[UPDATED] Reel #{rid} updated:\n{new_t or new_c[:120]}")
            return 1

    elif action == "add_idea":
        tp = str(parsed.get("topic") or "").strip()[:180]
        hk = str(parsed.get("hook") or "").strip()[:220]
        if tp:
            now = utc_now()
            conn_i = get_connection()
            conn_i.execute(
                """
                INSERT INTO content_map (user_id, workspace_id, topic, title, hook_text, script_outline, queue_order, niche, status, language, outlier_score, notes, created_at)
                VALUES (?, ?, ?, ?, ?, '{}', 1, ?, 'not_yet', ?, 18.0, 'Telegram 2-Way Chat', ?)
                """,
                (user_id, workspace_id, tp, tp[:65], hk, settings.get("default_niche") or "General", reply_lang, now),
            )
            if hk:
                conn_i.execute(
                    "INSERT INTO hook_bank (user_id, workspace_id, hook_text, category, language, outlier_multiplier, is_winner, created_at) VALUES (?, ?, ?, ?, ?, 18.0, 1, ?)",
                    (user_id, workspace_id, hk, f"Pair: {tp[:50]}", reply_lang, now),
                )
            conn_i.commit()
            conn_i.close()
            from app.services.audit_service import record_audit_event
            record_audit_event(user_id, workspace_id, f"Telegram ({chat_id})", "telegram", "telegram_ai_action", f"Added topic idea via Telegram: {tp[:90]}", "topic", "")
            await _send(f"[ADDED] নতুন আইডিয়া পাইপলাইনে যুক্ত হয়েছে:\n• টপিক: {tp}" + (f"\n• হুক: {hk}" if hk else "") if reply_lang == "bn" else f"[ADDED] Added to Script Pipeline:\n• Topic: {tp}" + (f"\n• Hook: {hk}" if hk else ""))
            return 1

    elif action == "run_growth_analysis":
        import asyncio
        from app.services.intelligence_service import create_intelligence_run, execute_three_day_intelligence

        irid = create_intelligence_run(user_id, workspace_id)
        asyncio.create_task(execute_three_day_intelligence(irid, user_id, workspace_id, force=True))
        await _send(f"[STARTED] স্মার্ট গ্রোথ অ্যানালাইসিস (Run #{irid}) শুরু হয়েছে। ১ মিনিটের মধ্যে নতুন স্ক্রিপ্ট তৈরি হয়ে যাবে।" if reply_lang == "bn" else f"[STARTED] Smart Growth Analysis (Run #{irid}) started. Fresh scripts will be queued shortly.")
        return 1

    elif action == "toggle_brand":
        new_act = 1 if bool(parsed.get("active", True)) else 0
        conn_w = get_connection()
        conn_w.execute("UPDATE workspaces SET is_active = ? WHERE id = ? AND user_id = ?", (new_act, workspace_id, user_id))
        conn_w.commit()
        conn_w.close()
        await _send(
            f"[{'ACTIVE' if new_act else 'PAUSED'}] '{ws_name}' এখন {'২৪/৭ চালু (Active)' if new_act else 'বিরতিতে (Paused)'} করা হয়েছে।"
            if reply_lang == "bn"
            else f"[{'ACTIVE' if new_act else 'PAUSED'}] '{ws_name}' automation is now {'Active' if new_act else 'Paused'}."
        )
        return 1

    await _send(ai_reply or ("কমান্ড প্রসেস করা হয়েছে।" if reply_lang == "bn" else "Done."))
    return 1


async def process_telegram_update(
    upd: Dict[str, Any],
    settings: Dict[str, str],
    user_id: int,
    client: httpx.AsyncClient,
    bot_obj: Optional[Dict[str, Any]] = None,
) -> Dict[str, int]:
    """
    Shared real-time 2-Way update processor:
      - Enforces authorized Chat ID check (Multi-User per Bot!)
      - Handles 1-Tap Approve/Reject/Retry buttons
      - Handles Direct Phone Video Uploads WITH Auto Cover & Auto Caption generation!
      - Handles 2-Way Token-Optimized AI Text Chat with strict No-Code Guardrail!
    """
    token = ((bot_obj.get("bot_token") if bot_obj else "") or settings.get("telegram_bot_token") or "").strip()
    allowed_cids = set(get_authorized_chat_ids(bot_obj, settings))
    two_way_ai = bool(bot_obj.get("two_way_ai", True)) if bot_obj else True
    ws = ensure_user_default_workspace(user_id)
    ws_id = int(ws["id"])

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

    # Security check: ignore messages from unauthorized strangers if authorized users are configured!
    incoming_cid = None
    if upd.get("callback_query"):
        incoming_cid = str(((upd["callback_query"].get("message") or {}).get("chat") or {}).get("id") or "")
    elif upd.get("message") or upd.get("channel_post"):
        m0 = upd.get("message") or upd.get("channel_post") or {}
        incoming_cid = str((m0.get("chat") or {}).get("id") or "")
    if allowed_cids and incoming_cid and incoming_cid not in allowed_cids:
        return {"imported": 0, "approvals": 0}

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
                    conn.close()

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
                        conn_u = get_connection()
                        conn_u.execute(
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
                        # Commit & close BEFORE log_pipeline to avoid MariaDB InnoDB FK row-lock deadlock!
                        conn_u.commit()
                        conn_u.close()

                        log_pipeline(rid, "Telegram 1-Tap", "completed", f"Approved from Telegram ({pub_res.get('mode')}) ✓", pub_res)
                        if pub_res.get("mode") == "live_published":
                            urls = "\n".join(f"• {k}: {v}" for k, v in (pub_res.get("live_urls") or {}).items())
                            reply_txt = f"[PUBLISHED LIVE] Video #{rid}\n{urls}"
                            button_badge = "Approved & Published Live"
                        elif pub_res.get("mode") == "scheduled_waiting":
                            reply_txt = f"[SCHEDULED] Video #{rid} approved for {sched_date} at {sched_time}\nChannels: {', '.join(plats)}"
                            button_badge = f"Approved · Scheduled {sched_time}"
                        elif pub_res.get("errors"):
                            errs = "\n".join(f"• {k}: {str(v)[:130]}" for k, v in (pub_res.get("errors") or {}).items())
                            reply_txt = f"[ATTENTION] Video #{rid} approved, some channels failed:\n{errs}"
                            button_badge = "Approved (Check Errors)"
                        else:
                            reply_txt = f"[APPROVED] Video #{rid} scheduled for {sched_date} at {sched_time}."
                            button_badge = f"Approved · {sched_time}"
                    elif act == "reject":
                        conn_u = get_connection()
                        conn_u.execute(
                            "UPDATE reels SET approval_status='rejected', status='rejected', updated_at=? WHERE id=?",
                            (utc_now(), rid),
                        )
                        conn_u.commit()
                        conn_u.close()
                        log_pipeline(rid, "Telegram 1-Tap", "rejected", "Declined from Telegram phone button.")
                        reply_txt = f"[DECLINED] Video #{rid} declined."
                        button_badge = "Declined"
                    else:
                        reply_txt = f"Video #{rid} not found."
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
                            reply_txt = f"[RETRY SUCCEEDED] Reel #{rid} is now LIVE on all channels:\n{urls}"
                            button_badge = "All Channels Live"
                        else:
                            errs = "\n".join(f"• {k}: {str(v)[:130]}" for k, v in (new_pub.get("errors") or {}).items())
                            reply_txt = f"[RETRY RESULT] Reel #{rid} ({new_pub.get('mode')}):\nStill failing:\n{errs}"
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
                    reply_txt = f"[SKIPPED] Dismissed remaining failed channels for Reel #{rid}."
                    button_badge = "Skipped"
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
                            summary_lines.append(f"• #{rdict['id']} — All Live")
                        else:
                            still_cnt += 1
                            err_k = ", ".join((new_pub.get("errors") or {}).keys())
                            summary_lines.append(f"• #{rdict['id']} — Still failed: {err_k}")
                    reply_txt = (
                        f"[BULK RETRY FINISHED]\n"
                        f"Fixed: {fixed_cnt} | Still Failed: {still_cnt}\n"
                        + ("\n".join(summary_lines) if summary_lines else "No failed videos found.")
                    )
                    button_badge = f"Retried ({fixed_cnt} Fixed)"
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

    # B) Handle Direct Video Uploads sent to the Telegram Bot (WITH Auto Cover & Auto Caption!)
    msg = upd.get("message") or upd.get("channel_post")
    if msg and msg.get("video"):
        vid = msg["video"]
        file_id = vid.get("file_id")
        raw_caption = (msg.get("caption") or "").strip()
        chat_id = msg.get("chat", {}).get("id")

        if file_id:
            f_info = (await client.get(f"https://api.telegram.org/bot{token}/getFile", params={"file_id": file_id})).json()
            file_path_tg = f_info.get("result", {}).get("file_path")
            if file_path_tg:
                vid_bytes = (await client.get(f"https://api.telegram.org/file/bot{token}/{file_path_tg}")).content
                title, final_caption, auto_cap = await _auto_generate_upload_title_caption(
                    settings, raw_caption, str(vid.get("file_name") or "video.mp4")
                )
                now = utc_now()
                today_s = datetime.now().date().isoformat()
                conn = get_connection()
                cur = conn.execute(
                    """
                    INSERT INTO reels (
                        user_id, workspace_id, title, topic, niche, language, style, hook_used, caption, cta_keyword,
                        status, current_step, progress, platforms_json, scheduled_date, scheduled_time,
                        approval_status, telegram_sent, publish_result_json, created_at, updated_at
                    )
                    VALUES (?, ?, ?, ?, ?, ?, 'direct_upload', ?, ?, '', 'ready_for_approval', 'approval_gate', 100, ?, ?, ?, 'pending', 1, '{}', ?, ?)
                    """,
                    (
                        user_id,
                        ws_id,
                        title,
                        "Telegram Direct Upload",
                        default_niche,
                        default_lang,
                        "Uploaded via Telegram",
                        final_caption,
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
                # Fallback branded poster cover if FFmpeg frame extraction failed!
                if not cfile.exists():
                    try:
                        from app.services.visual_service import render_custom_cover_image

                        render_custom_cover_image(title, cfile, settings, language=default_lang)
                    except Exception:
                        pass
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
                    f"Imported video ({dur}s) from Telegram · Auto-Cover: {'Yes' if rel_c else 'No'} · Auto-Caption: {'Yes' if auto_cap else 'Provided'}",
                )
                imported += 1
                if chat_id:
                    cap_note = "Auto-generated Title, Caption & Cover" if auto_cap else "Cover extracted & Caption saved"
                    await client.post(
                        f"https://api.telegram.org/bot{token}/sendMessage",
                        json={
                            "chat_id": chat_id,
                            "text": (
                                f"[VIDEO RECEIVED] Reel #{new_id}\n"
                                f"────────────────────\n"
                                f"Status: {cap_note}\n"
                                f"Title: {title}\n"
                                f"Schedule: {today_s} · {default_sched}\n\n"
                                f"Caption:\n{final_caption[:480]}\n\n"
                                f"Tap below to Approve & Schedule (or reply with any title/caption edit):"
                            ),
                            "reply_markup": {
                                "inline_keyboard": [
                                    [
                                        {"text": "Approve & Schedule", "callback_data": f"approve:{new_id}"},
                                        {"text": "Decline", "callback_data": f"reject:{new_id}"},
                                    ]
                                ]
                            },
                        },
                    )
        return {"imported": imported, "approvals": approvals}

    # C) Handle 2-Way Text Messages (AI Data Assistant with Strict No-Code Guardrail!)
    if msg and msg.get("text"):
        chat_id = msg.get("chat", {}).get("id")
        if chat_id:
            handled = await _handle_telegram_ai_chat(
                str(msg.get("text") or ""),
                chat_id,
                settings,
                user_id,
                ws_id,
                token,
                client,
                two_way_enabled=two_way_ai,
            )
            approvals += handled
    return {"imported": imported, "approvals": approvals}


async def sync_telegram_inbox(
    settings: Dict[str, str],
    user_id: int,
    long_poll_timeout: int = 1,
) -> Dict[str, Any]:
    """
    Multi-Bot instant outbound 2-Way Telegram listener:
      - Polls EVERY enabled bot in the Global Telegram Vault (multiple bots + multiple users per bot!)
      - Handles 1-Tap buttons, Direct Video Uploads (with auto cover/caption), and 2-Way AI Chat!
    """
    bots = [b for b in get_global_telegram_bots(settings) if b.get("enabled", True) and (b.get("bot_token") or "").strip()]
    if not bots:
        return {
            "ok": False,
            "imported_videos": 0,
            "approvals_processed": 0,
            "message": "Connect a Telegram Bot in Settings → Telegram Remote first.",
        }

    imported = 0
    approvals = 0
    per_bot_poll = long_poll_timeout if len(bots) == 1 else max(1, min(4, long_poll_timeout))
    last_err = ""
    any_ok = False

    try:
        async with httpx.AsyncClient(timeout=max(35, per_bot_poll + 15)) as client:
            for bot in bots:
                token = str(bot.get("bot_token") or "").strip()
                bot_id = str(bot.get("id") or "tg_bot_default")
                last_offset = int(bot.get("last_update_id") or settings.get("telegram_last_update_id") or 0)
                max_update_id = last_offset
                tok_key = token[-12:]

                if tok_key not in _CLEARED_WEBHOOKS:
                    try:
                        await client.post(
                            f"https://api.telegram.org/bot{token}/deleteWebhook",
                            json={"drop_pending_updates": False},
                        )
                        _CLEARED_WEBHOOKS.add(tok_key)
                    except Exception:
                        pass

                r = await client.get(
                    f"https://api.telegram.org/bot{token}/getUpdates",
                    params={
                        "offset": last_offset + 1,
                        "limit": 20,
                        "timeout": per_bot_poll,
                        "allowed_updates": json.dumps(["message", "channel_post", "callback_query"]),
                    },
                )
                data = r.json()
                if not data.get("ok"):
                    desc = data.get("description", "Failed to check Telegram inbox")
                    last_err = desc
                    if "webhook" in desc.lower():
                        _CLEARED_WEBHOOKS.discard(tok_key)
                        await client.post(
                            f"https://api.telegram.org/bot{token}/deleteWebhook",
                            json={"drop_pending_updates": False},
                        )
                    continue

                any_ok = True
                updates: List[Dict[str, Any]] = data.get("result", [])
                for upd in updates:
                    uid = int(upd.get("update_id", 0))
                    if uid > max_update_id:
                        max_update_id = uid
                    try:
                        res = await process_telegram_update(upd, settings, user_id, client, bot_obj=bot)
                        imported += res["imported"]
                        approvals += res["approvals"]
                    except Exception:
                        pass

                if max_update_id > last_offset:
                    update_bot_offset(user_id, bot_id, max_update_id)

        if not any_ok and last_err:
            return {"ok": False, "imported_videos": imported, "approvals_processed": approvals, "message": last_err}

        return {
            "ok": True,
            "imported_videos": imported,
            "approvals_processed": approvals,
            "message": (
                f"Synced Telegram ✓ Imported {imported} video(s) & processed {approvals} action(s)."
                if (imported or approvals)
                else "Telegram 2-way inbox checked — listening live."
            ),
        }
    except Exception as exc:
        return {
            "ok": False,
            "imported_videos": imported,
            "approvals_processed": approvals,
            "message": f"Telegram sync error: {str(exc)[:150]}",
        }

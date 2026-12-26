from __future__ import annotations

from pathlib import Path
from typing import Any, Dict

import httpx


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
                return {"ok": True, "message": f"Connected to Telegram Bot @{username}."}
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
        return {"sent": False, "reason": "Telegram Bot Token or Chat ID not configured in API Vault."}
    if not video_path.exists():
        return {"sent": False, "reason": "Rendered video file not found."}

    text = (
        f"🎬 *Reel #{reel_id} Ready for Approval*\n"
        f"*{title}*\n\n"
        f"⏰ Scheduled: `{scheduled_time}`\n"
        f"📝 Caption:\n{caption[:600]}\n\n"
        f"Approve directly inside your ReelForge Studio dashboard."
    )
    try:
        async with httpx.AsyncClient(timeout=60) as client:
            with open(video_path, "rb") as vf:
                files = {"video": (video_path.name, vf, "video/mp4")}
                data = {"chat_id": chat_id, "caption": text, "parse_mode": "Markdown"}
                r = await client.post(f"https://api.telegram.org/bot{token}/sendVideo", data=data, files=files)
            res = r.json()
            if res.get("ok"):
                return {"sent": True, "message_id": res["result"].get("message_id")}
            return {"sent": False, "reason": res.get("description", "Failed to send video")}
    except Exception as exc:
        return {"sent": False, "reason": str(exc)[:160]}

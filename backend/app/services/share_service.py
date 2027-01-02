from __future__ import annotations

import json
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from app.database import get_all_settings, get_connection, log_pipeline, utc_now
from app.services.audit_service import record_audit_event


def create_share_link(
    reel_id: int,
    user_id: int,
    workspace_id: int,
    actor_name: str,
    client_name: str = "",
    expires_days: int = 7,
) -> Dict[str, Any]:
    """Creates a secure read-only Client Approval Share Link for a specific reel."""
    conn = get_connection()
    reel = conn.execute(
        "SELECT id, title, workspace_id FROM reels WHERE id = ? AND user_id = ?",
        (int(reel_id), int(user_id)),
    ).fetchone()
    if not reel:
        conn.close()
        raise ValueError("Reel not found")

    days = max(1, min(30, int(expires_days or 7)))
    now_dt = datetime.now(timezone.utc)
    expires_at = (now_dt + timedelta(days=days)).replace(microsecond=0).isoformat()
    token = secrets.token_urlsafe(18)
    ws_id = int(reel["workspace_id"] or workspace_id or 1)

    conn.execute(
        """
        INSERT INTO reel_share_links (
            token, reel_id, user_id, workspace_id, client_name,
            expires_at, status, client_comment, responded_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'pending', '', '', ?)
        """,
        (
            token,
            int(reel_id),
            int(user_id),
            ws_id,
            (client_name or "").strip()[:120],
            expires_at,
            utc_now(),
        ),
    )
    conn.commit()
    conn.close()

    record_audit_event(
        user_id=user_id,
        workspace_id=ws_id,
        actor_name=actor_name,
        source="web",
        action="share_link_created",
        entity_type="reel",
        entity_id=str(reel_id),
        summary=f"Created Client Review Link for Reel #{reel_id} ('{str(reel['title'])[:60]}')"
        + (f" for {client_name.strip()}" if client_name.strip() else ""),
    )

    return {
        "ok": True,
        "token": token,
        "share_path": f"/share/{token}",
        "reel_id": int(reel_id),
        "client_name": (client_name or "").strip(),
        "expires_at": expires_at,
        "status": "pending",
    }


def list_share_links_for_reel(reel_id: int, user_id: int) -> List[Dict[str, Any]]:
    conn = get_connection()
    rows = conn.execute(
        """
        SELECT id, token, reel_id, client_name, expires_at, status, client_comment, responded_at, created_at
        FROM reel_share_links
        WHERE reel_id = ? AND user_id = ?
        ORDER BY id DESC
        LIMIT 10
        """,
        (int(reel_id), int(user_id)),
    ).fetchall()
    conn.close()
    now_iso = utc_now()
    return [
        {
            "id": int(r["id"]),
            "token": str(r["token"]),
            "share_path": f"/share/{r['token']}",
            "reel_id": int(r["reel_id"]),
            "client_name": str(r["client_name"] or ""),
            "expires_at": str(r["expires_at"] or ""),
            "expired": bool(r["expires_at"] and str(r["expires_at"]) < now_iso),
            "status": str(r["status"] or "pending"),
            "client_comment": str(r["client_comment"] or ""),
            "responded_at": str(r["responded_at"] or ""),
            "created_at": str(r["created_at"] or ""),
        }
        for r in rows
    ]


def get_public_share_preview(token: str) -> Optional[Dict[str, Any]]:
    """Returns sanitized read-only preview data for an external client (no secrets, no auth needed)."""
    conn = get_connection()
    link = conn.execute(
        "SELECT * FROM reel_share_links WHERE token = ?",
        ((token or "").strip(),),
    ).fetchone()
    if not link:
        conn.close()
        return None

    reel = conn.execute(
        "SELECT * FROM reels WHERE id = ?",
        (int(link["reel_id"]),),
    ).fetchone()
    ws = conn.execute(
        "SELECT name, brand_handle, accent_color FROM workspaces WHERE id = ?",
        (int(link["workspace_id"] or 1),),
    ).fetchone()
    conn.close()

    if not reel:
        return None

    now_iso = utc_now()
    expired = bool(link["expires_at"] and str(link["expires_at"]) < now_iso)
    settings = get_all_settings(raw=True, user_id=int(link["user_id"]))
    brand_name = (ws["name"] if ws and ws["name"] else "") or settings.get("brand_name") or "Creator Studio"
    brand_handle = (ws["brand_handle"] if ws and ws["brand_handle"] else "") or settings.get("brand_handle") or ""
    brand_logo = settings.get("brand_logo_path") or ""

    platforms = []
    try:
        platforms = json.loads(reel["platforms_json"] or "[]")
    except Exception:
        platforms = []

    return {
        "token": str(link["token"]),
        "expired": expired,
        "expires_at": str(link["expires_at"] or ""),
        "status": str(link["status"] or "pending"),
        "client_name": str(link["client_name"] or ""),
        "client_comment": str(link["client_comment"] or ""),
        "responded_at": str(link["responded_at"] or ""),
        "brand": {
            "name": brand_name,
            "handle": brand_handle,
            "logo_url": brand_logo,
            "accent_color": (ws["accent_color"] if ws and ws["accent_color"] else "#C8FF00"),
        },
        "reel": {
            "id": int(reel["id"]),
            "title": str(reel["title"] or ""),
            "hook_used": str(reel["hook_used"] or ""),
            "caption": str(reel["caption"] or ""),
            "cta_keyword": str(reel["cta_keyword"] or ""),
            "language": str(reel["language"] or "bn"),
            "duration_sec": float(reel["duration_sec"] or 0),
            "video_url": str(reel["video_path"] or ""),
            "cover_url": str(reel["cover_path"] or ""),
            "platforms": platforms,
            "scheduled_date": str(reel["scheduled_date"] or ""),
            "scheduled_time": str(reel["scheduled_time"] or ""),
            "reel_status": str(reel["status"] or ""),
        },
    }


async def submit_client_share_response(
    token: str,
    decision: str,
    comment: str = "",
    reviewer_name: str = "",
) -> Dict[str, Any]:
    """Processes 1-click Client Approve or Request Changes from the public share page."""
    clean_dec = "approved" if str(decision or "").strip().lower() == "approved" else "changes_requested"
    clean_comment = (comment or "").strip()[:800]
    clean_name = (reviewer_name or "").strip()[:80]

    conn = get_connection()
    link = conn.execute("SELECT * FROM reel_share_links WHERE token = ?", ((token or "").strip(),)).fetchone()
    if not link:
        conn.close()
        raise ValueError("Invalid or expired review link.")
    if link["expires_at"] and str(link["expires_at"]) < utc_now():
        conn.close()
        raise ValueError("This client review link has expired.")

    reel = conn.execute("SELECT * FROM reels WHERE id = ?", (int(link["reel_id"]),)).fetchone()
    if not reel:
        conn.close()
        raise ValueError("Referenced video no longer exists.")

    now = utc_now()
    final_name = clean_name or str(link["client_name"] or "Client")
    conn.execute(
        """
        UPDATE reel_share_links
        SET status = ?, client_comment = ?, client_name = ?, responded_at = ?
        WHERE id = ?
        """,
        (clean_dec, clean_comment, final_name, now, int(link["id"])),
    )

    reel_id = int(reel["id"])
    user_id = int(link["user_id"])
    ws_id = int(link["workspace_id"] or 1)

    if clean_dec == "approved" and str(reel["status"] or "") == "ready_for_approval":
        pub_meta = {
            "mode": "scheduled_waiting",
            "dispatched": False,
            "approved_via": f"client_share_link ({final_name})",
            "client_comment": clean_comment,
        }
        conn.execute(
            """
            UPDATE reels
            SET status = 'published', approval_status = 'approved',
                publish_result_json = ?, updated_at = ?
            WHERE id = ?
            """,
            (json.dumps(pub_meta, ensure_ascii=False), now, reel_id),
        )
        log_pipeline(
            reel_id,
            "Client Share Review",
            "completed",
            f"Client '{final_name}' approved Reel #{reel_id} via Share Link -> Scheduled ✓",
        )
    elif clean_dec == "changes_requested":
        log_pipeline(
            reel_id,
            "Client Share Review",
            "warning",
            f"Client '{final_name}' requested changes: {clean_comment or 'No note provided'}",
        )

    conn.commit()
    conn.close()

    action_key = "client_approved" if clean_dec == "approved" else "client_changes_requested"
    summary_txt = (
        f"Client '{final_name}' APPROVED Reel #{reel_id} ('{str(reel['title'])[:50]}') via Share Link"
        if clean_dec == "approved"
        else f"Client '{final_name}' requested changes on Reel #{reel_id}: {clean_comment[:160]}"
    )
    record_audit_event(
        user_id=user_id,
        workspace_id=ws_id,
        actor_name=f"Client: {final_name}",
        source="client_link",
        action=action_key,
        entity_type="reel",
        entity_id=str(reel_id),
        summary=summary_txt,
        meta={"comment": clean_comment},
    )

    # Notify studio team on Telegram immediately!
    try:
        from app.services.telegram_service import send_telegram_notice

        settings = get_all_settings(raw=True, user_id=user_id)
        tg_msg = (
            f"[CLIENT APPROVED] Reel #{reel_id}\n"
            f"────────────────────\n"
            f"Title: {str(reel['title'])[:60]}\n"
            f"Reviewer: {final_name}"
            + (f"\nNote: {clean_comment}" if clean_comment else "")
            if clean_dec == "approved"
            else f"[CLIENT CHANGES REQUESTED] Reel #{reel_id}\n"
            f"────────────────────\n"
            f"Title: {str(reel['title'])[:60]}\n"
            f"Reviewer: {final_name}\n"
            f"Feedback: {clean_comment or '(No comment)'}"
        )
        await send_telegram_notice(settings, tg_msg, workspace_id=ws_id)
    except Exception:
        pass

    return {
        "ok": True,
        "status": clean_dec,
        "client_name": final_name,
        "client_comment": clean_comment,
        "responded_at": now,
    }

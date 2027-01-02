from __future__ import annotations

import json
import uuid
from typing import Any, Dict, List, Optional

from app.database import get_all_settings, update_settings, utc_now


def _parse_list(raw: str) -> List[Dict[str, Any]]:
    try:
        d = json.loads(raw or "[]")
        if isinstance(d, list):
            return [x for x in d if isinstance(x, dict)]
    except Exception:
        pass
    return []


def _parse_dict(raw: str) -> Dict[str, Any]:
    try:
        d = json.loads(raw or "{}")
        if isinstance(d, dict):
            return d
    except Exception:
        pass
    return {}


def get_global_telegram_bots(settings: Dict[str, str]) -> List[Dict[str, Any]]:
    """
    Returns all globally saved Telegram Bots (each supporting multiple authorized Chat ID users).
    Automatically seeds any existing legacy `telegram_bot_token` + `telegram_chat_id` with zero data loss!
    """
    bots = _parse_list(settings.get("telegram_bots_json") or "[]")
    seen_tokens = {str(b.get("bot_token") or "").strip() for b in bots if b.get("bot_token")}

    leg_tok = (settings.get("telegram_bot_token") or "").strip()
    leg_chat = (settings.get("telegram_chat_id") or "").strip()
    if leg_tok and leg_tok not in seen_tokens:
        users: List[Dict[str, Any]] = []
        if leg_chat:
            users.append(
                {
                    "id": "tgu_primary",
                    "name": "Primary Owner",
                    "chat_id": leg_chat,
                    "role": "admin",
                    "active": True,
                }
            )
        bots.insert(
            0,
            {
                "id": "tg_bot_default",
                "name": "Primary Studio Bot",
                "bot_token": leg_tok,
                "bot_username": "",
                "enabled": True,
                "two_way_ai": True,
                "last_update_id": int(settings.get("telegram_last_update_id") or 0),
                "users": users,
                "created_at": utc_now(),
            },
        )
    return bots


def get_workspace_telegram_map(settings: Dict[str, str]) -> Dict[str, str]:
    raw = _parse_dict(settings.get("workspace_telegram_map_json") or "{}")
    return {str(k): str(v) for k, v in raw.items() if v is not None}


def resolve_bot_for_workspace(settings: Dict[str, str], workspace_id: Optional[int] = None) -> Optional[Dict[str, Any]]:
    """Finds the active Telegram Bot assigned to `workspace_id`, falling back to the first enabled Global Bot."""
    bots = get_global_telegram_bots(settings)
    if not bots:
        return None
    ws_map = get_workspace_telegram_map(settings)
    if workspace_id is not None and str(workspace_id) in ws_map:
        bid = ws_map[str(workspace_id)]
        if bid == "":
            return None  # explicitly unlinked for this brand
        m = next((b for b in bots if b.get("id") == bid and b.get("enabled", True)), None)
        if m:
            return m
    return next((b for b in bots if b.get("enabled", True) and (b.get("bot_token") or "").strip()), None)


def get_authorized_chat_ids(bot: Optional[Dict[str, Any]], settings: Dict[str, str], roles: Optional[set] = None) -> List[str]:
    """Returns deduplicated active authorized Chat IDs for a bot (optionally filtered by role)."""
    out: List[str] = []
    if bot and isinstance(bot.get("users"), list):
        for u in bot["users"]:
            if not isinstance(u, dict) or not u.get("active", True):
                continue
            cid = str(u.get("chat_id") or "").strip()
            role = str(u.get("role") or "admin").strip().lower()
            if cid and (roles is None or role in roles) and cid not in out:
                out.append(cid)
    if not out:
        leg = (settings.get("telegram_chat_id") or "").strip()
        if leg:
            out.append(leg)
    return out


def upsert_telegram_bot(
    user_id: int,
    payload: Dict[str, Any],
    workspace_id: Optional[int] = None,
) -> Dict[str, Any]:
    """Creates or updates a Global Telegram Bot with its multi-user Chat ID rows."""
    settings = get_all_settings(raw=True, user_id=user_id)
    bots = get_global_telegram_bots(settings)
    ws_map = get_workspace_telegram_map(settings)

    bot_id = str(payload.get("id") or "").strip()
    name = str(payload.get("name") or "Studio Telegram Bot").strip()[:60]
    raw_token = str(payload.get("bot_token") or "").strip()
    bot_username = str(payload.get("bot_username") or "").strip()
    enabled = bool(payload.get("enabled", True))
    two_way_ai = bool(payload.get("two_way_ai", True))

    raw_users = payload.get("users") if isinstance(payload.get("users"), list) else []
    clean_users: List[Dict[str, Any]] = []
    seen_cids = set()
    for idx, u in enumerate(raw_users):
        if not isinstance(u, dict):
            continue
        cid = str(u.get("chat_id") or "").strip()
        if not cid or cid in seen_cids:
            continue
        seen_cids.add(cid)
        role = str(u.get("role") or "approver").strip().lower()
        if role not in ("admin", "approver", "viewer"):
            role = "approver"
        clean_users.append(
            {
                "id": str(u.get("id") or f"tgu_{uuid.uuid4().hex[:6]}"),
                "name": str(u.get("name") or u.get("tg_name") or f"Team User {idx + 1}").strip()[:50],
                "chat_id": cid,
                "role": role,
                "active": bool(u.get("active", True)),
                "tg_name": str(u.get("tg_name") or "").strip()[:60],
                "tg_username": str(u.get("tg_username") or "").strip()[:48],
                "avatar_url": str(u.get("avatar_url") or "").strip()[:240],
            }
        )

    existing = next((b for b in bots if bot_id and b.get("id") == bot_id), None)
    now = utc_now()

    if existing:
        if raw_token and "•" not in raw_token and "..." not in raw_token:
            existing["bot_token"] = raw_token
        existing["name"] = name
        if bot_username:
            existing["bot_username"] = bot_username
        existing["enabled"] = enabled
        existing["two_way_ai"] = two_way_ai
        existing["users"] = clean_users
        existing["updated_at"] = now
        target = existing
    else:
        if not raw_token or "•" in raw_token:
            raise ValueError("Please paste a valid Telegram Bot Token from @BotFather.")
        target = {
            "id": f"tg_bot_{uuid.uuid4().hex[:8]}",
            "name": name,
            "bot_token": raw_token,
            "bot_username": bot_username,
            "enabled": enabled,
            "two_way_ai": two_way_ai,
            "last_update_id": 0,
            "users": clean_users,
            "created_at": now,
            "updated_at": now,
        }
        bots.append(target)

    updates: Dict[str, str] = {"telegram_bots_json": json.dumps(bots, ensure_ascii=False)}

    # Keep legacy keys synced with the active/first bot so every legacy status check stays consistent
    first_cid = clean_users[0]["chat_id"] if clean_users else (settings.get("telegram_chat_id") or "")
    if workspace_id is not None and (str(workspace_id) not in ws_map or ws_map.get(str(workspace_id)) == target["id"]):
        ws_map[str(workspace_id)] = target["id"]
        updates["workspace_telegram_map_json"] = json.dumps(ws_map, ensure_ascii=False)
    if target.get("bot_token"):
        updates["telegram_bot_token"] = target["bot_token"]
    if first_cid:
        updates["telegram_chat_id"] = first_cid

    update_settings(updates, user_id=user_id)
    return target


def assign_telegram_bot_to_workspace(user_id: int, workspace_id: int, bot_id: str) -> Dict[str, Any]:
    settings = get_all_settings(raw=True, user_id=user_id)
    bots = get_global_telegram_bots(settings)
    ws_map = get_workspace_telegram_map(settings)

    chosen = None
    if bot_id:
        chosen = next((b for b in bots if b.get("id") == bot_id), None)
        if not chosen:
            raise ValueError("Selected Telegram Bot not found in Global Vault.")
        ws_map[str(workspace_id)] = chosen["id"]
    else:
        ws_map[str(workspace_id)] = ""

    updates: Dict[str, str] = {
        "telegram_bots_json": json.dumps(bots, ensure_ascii=False),
        "workspace_telegram_map_json": json.dumps(ws_map, ensure_ascii=False),
    }
    if chosen and chosen.get("bot_token"):
        updates["telegram_bot_token"] = str(chosen["bot_token"])
        cids = get_authorized_chat_ids(chosen, settings)
        if cids:
            updates["telegram_chat_id"] = cids[0]
    update_settings(updates, user_id=user_id)
    return {
        "ok": True,
        "workspace_id": workspace_id,
        "bot_id": chosen["id"] if chosen else "",
        "message": f"Assigned '{chosen['name']}' to this brand ✓" if chosen else "Unlinked Telegram Bot for this brand",
    }


def delete_telegram_bot(user_id: int, bot_id: str) -> Dict[str, Any]:
    settings = get_all_settings(raw=True, user_id=user_id)
    bots = get_global_telegram_bots(settings)
    ws_map = get_workspace_telegram_map(settings)

    target = next((b for b in bots if b.get("id") == bot_id), None)
    if not target:
        return {"ok": False, "message": "Telegram Bot not found."}

    remaining = [b for b in bots if b.get("id") != bot_id]
    for wk, bid in list(ws_map.items()):
        if bid == bot_id:
            ws_map[wk] = remaining[0]["id"] if remaining else ""

    updates: Dict[str, str] = {
        "telegram_bots_json": json.dumps(remaining, ensure_ascii=False),
        "workspace_telegram_map_json": json.dumps(ws_map, ensure_ascii=False),
    }
    if remaining:
        updates["telegram_bot_token"] = str(remaining[0].get("bot_token") or "")
        cids = get_authorized_chat_ids(remaining[0], settings)
        updates["telegram_chat_id"] = cids[0] if cids else ""
    else:
        updates["telegram_bot_token"] = ""
        updates["telegram_chat_id"] = ""

    update_settings(updates, user_id=user_id)
    return {"ok": True, "deleted": bot_id, "message": f"Removed '{target.get('name', bot_id)}' from Global Vault"}


def update_bot_offset(user_id: int, bot_id: str, new_offset: int) -> None:
    settings = get_all_settings(raw=True, user_id=user_id)
    bots = get_global_telegram_bots(settings)
    changed = False
    for b in bots:
        if b.get("id") == bot_id:
            b["last_update_id"] = int(new_offset)
            changed = True
            break
    updates: Dict[str, str] = {"telegram_last_update_id": str(int(new_offset))}
    if changed:
        updates["telegram_bots_json"] = json.dumps(bots, ensure_ascii=False)
    update_settings(updates, user_id=user_id)


def list_safe_telegram_vault(user_id: int, workspace_id: int) -> Dict[str, Any]:
    """Returns token-masked Global Telegram Bots + Multi-User rows + active workspace assignment."""
    settings = get_all_settings(raw=True, user_id=user_id)
    bots = get_global_telegram_bots(settings)
    ws_map = get_workspace_telegram_map(settings)
    active_bot = resolve_bot_for_workspace(settings, workspace_id)
    assigned_id = ws_map.get(str(workspace_id), active_bot["id"] if active_bot else "")

    safe_bots = []
    for b in bots:
        tok = str(b.get("bot_token") or "")
        masked = f"{tok[:6]}••••••{tok[-4:]}" if len(tok) > 12 else ("••••••" if tok else "")
        safe_bots.append(
            {
                "id": str(b.get("id") or ""),
                "name": str(b.get("name") or "Telegram Bot"),
                "bot_username": str(b.get("bot_username") or ""),
                "token_masked": masked,
                "enabled": bool(b.get("enabled", True)),
                "two_way_ai": bool(b.get("two_way_ai", True)),
                "users": b.get("users") or [],
                "created_at": str(b.get("created_at") or ""),
            }
        )

    return {
        "workspace_id": workspace_id,
        "assigned_bot_id": assigned_id,
        "bots": safe_bots,
    }

from __future__ import annotations

import json
import re
import uuid
from typing import Any, Dict, List, Optional, Tuple

from app.database import get_all_settings, update_settings, utc_now

SOCIAL_PLATFORMS = ("facebook", "instagram", "youtube", "tiktok")

_PLATFORM_LEGACY_KEYS: Dict[str, Tuple[str, ...]] = {
    "facebook": ("facebook_page_id", "facebook_page_name", "facebook_page_access_token"),
    "instagram": ("meta_ig_account_id", "instagram_username", "meta_access_token", "instagram_auth_type"),
    "youtube": ("youtube_refresh_token", "youtube_channel_title", "youtube_client_id", "youtube_client_secret"),
    "tiktok": ("tiktok_access_token", "tiktok_refresh_token", "tiktok_display_name", "tiktok_client_key", "tiktok_client_secret"),
}


def _safe_id(platform: str, external_id: str) -> str:
    clean = re.sub(r"[^A-Za-z0-9_-]", "", str(external_id or ""))[:36]
    return f"{platform}_{clean}" if clean else f"{platform}_{uuid.uuid4().hex[:8]}"


def _parse_json_list(raw: str) -> List[Dict[str, Any]]:
    try:
        data = json.loads(raw or "[]")
        if isinstance(data, list):
            return [x for x in data if isinstance(x, dict)]
    except Exception:
        pass
    return []


def _parse_json_dict(raw: str) -> Dict[str, Any]:
    try:
        data = json.loads(raw or "{}")
        if isinstance(data, dict):
            return data
    except Exception:
        pass
    return {}


def get_global_social_accounts(settings: Dict[str, str]) -> List[Dict[str, Any]]:
    """
    Returns all globally saved social accounts across platforms (multiple accounts per platform allowed).
    Automatically seeds any existing legacy connected credentials + cached Meta pages with zero data loss.
    """
    accounts = _parse_json_list(settings.get("social_accounts_json") or "[]")
    by_plat_ext = {
        (str(a.get("platform") or ""), str(a.get("external_id") or "")): a
        for a in accounts
        if a.get("platform")
    }
    now = utc_now()

    def _maybe_seed(platform: str, ext_id: str, name: str, creds: Dict[str, str], avatar: str = "") -> None:
        ext = str(ext_id or "").strip() or name.strip()
        if not ext:
            return
        if (platform, ext) in by_plat_ext:
            if avatar and not by_plat_ext[(platform, ext)].get("avatar"):
                by_plat_ext[(platform, ext)]["avatar"] = avatar
            return
        acc = {
            "id": _safe_id(platform, ext),
            "platform": platform,
            "external_id": ext,
            "name": (name or ext).strip()[:80],
            "avatar": (avatar or "").strip(),
            "credentials": {k: str(v) for k, v in creds.items() if v is not None},
            "created_at": now,
        }
        accounts.append(acc)
        by_plat_ext[(platform, ext)] = acc

    # Build quick lookup of cached Meta page & IG avatars so existing accounts automatically get their real logos!
    cached_meta_pages = _parse_json_list(settings.get("meta_pages_cache_json") or "[]")
    fb_pic_map: Dict[str, str] = {}
    ig_pic_map: Dict[str, str] = {}
    for pg in cached_meta_pages:
        pid = str(pg.get("id") or "").strip()
        if pid and pg.get("picture"):
            fb_pic_map[pid] = str(pg.get("picture") or "")
        ig_id = str(pg.get("ig_id") or "").strip()
        if ig_id and (pg.get("ig_picture") or pg.get("picture")):
            ig_pic_map[ig_id] = str(pg.get("ig_picture") or pg.get("picture") or "")

    # Backfill avatars on already-stored accounts if missing
    for acc in accounts:
        if not acc.get("avatar"):
            pl = str(acc.get("platform") or "")
            ex = str(acc.get("external_id") or "")
            if pl == "facebook":
                acc["avatar"] = fb_pic_map.get(ex) or (f"https://graph.facebook.com/{ex}/picture?type=normal" if ex.isdigit() else "")
            elif pl == "instagram" and ex in ig_pic_map:
                acc["avatar"] = ig_pic_map[ex]

    # 1. Seed active legacy Facebook Page
    if (settings.get("facebook_page_access_token") or "").strip() and (settings.get("facebook_page_id") or "").strip():
        pid = settings["facebook_page_id"]
        _maybe_seed(
            "facebook",
            pid,
            settings.get("facebook_page_name") or f"Page {pid}",
            {
                "facebook_page_id": pid,
                "facebook_page_name": settings.get("facebook_page_name") or "",
                "facebook_page_access_token": settings["facebook_page_access_token"],
            },
            avatar=fb_pic_map.get(pid) or (f"https://graph.facebook.com/{pid}/picture?type=normal" if pid.isdigit() else ""),
        )

    # 2. Seed all discovered Facebook Pages (and linked IG) from Meta OAuth cache so user can assign per-brand!
    for pg in cached_meta_pages:
        pid = str(pg.get("id") or "").strip()
        ptok = str(pg.get("access_token") or "").strip()
        pname = str(pg.get("name") or "").strip()
        if pid and ptok:
            _maybe_seed(
                "facebook",
                pid,
                pname or f"Page {pid}",
                {
                    "facebook_page_id": pid,
                    "facebook_page_name": pname,
                    "facebook_page_access_token": ptok,
                },
                avatar=str(pg.get("picture") or "") or (f"https://graph.facebook.com/{pid}/picture?type=normal" if pid.isdigit() else ""),
            )
            ig_id = str(pg.get("ig_id") or "").strip()
            ig_u = str(pg.get("ig_username") or "").strip()
            if ig_id:
                _maybe_seed(
                    "instagram",
                    ig_id,
                    f"@{ig_u}" if ig_u else f"IG {ig_id}",
                    {
                        "meta_ig_account_id": ig_id,
                        "instagram_username": ig_u or ig_id,
                        "meta_access_token": ptok,
                        "instagram_auth_type": "fb_login",
                    },
                    avatar=str(pg.get("ig_picture") or pg.get("picture") or ""),
                )

    # 3. Seed active legacy Instagram
    if (settings.get("meta_access_token") or "").strip() and (settings.get("meta_ig_account_id") or "").strip():
        ig_u = (settings.get("instagram_username") or "").strip()
        ig_ext = settings["meta_ig_account_id"]
        _maybe_seed(
            "instagram",
            ig_ext,
            f"@{ig_u.lstrip('@')}" if ig_u else f"IG {ig_ext}",
            {
                "meta_ig_account_id": ig_ext,
                "instagram_username": ig_u or ig_ext,
                "meta_access_token": settings["meta_access_token"],
                "instagram_auth_type": settings.get("instagram_auth_type") or "fb_login",
            },
            avatar=ig_pic_map.get(ig_ext, ""),
        )

    # 4. Seed active legacy YouTube OAuth
    if (settings.get("youtube_refresh_token") or "").strip():
        yt_name = (settings.get("youtube_channel_title") or "YouTube Channel").strip()
        _maybe_seed(
            "youtube",
            yt_name,
            yt_name,
            {
                "youtube_refresh_token": settings["youtube_refresh_token"],
                "youtube_channel_title": yt_name,
                "youtube_client_id": settings.get("youtube_client_id") or "",
                "youtube_client_secret": settings.get("youtube_client_secret") or "",
            },
        )

    # 5. Seed active legacy TikTok OAuth
    if (settings.get("tiktok_access_token") or "").strip():
        tt_name = (settings.get("tiktok_display_name") or "TikTok Account").strip()
        _maybe_seed(
            "tiktok",
            tt_name,
            tt_name,
            {
                "tiktok_access_token": settings["tiktok_access_token"],
                "tiktok_refresh_token": settings.get("tiktok_refresh_token") or "",
                "tiktok_display_name": tt_name,
                "tiktok_client_key": settings.get("tiktok_client_key") or "",
                "tiktok_client_secret": settings.get("tiktok_client_secret") or "",
            },
        )

    return accounts


def get_workspace_social_map(settings: Dict[str, str]) -> Dict[str, Dict[str, str]]:
    raw = _parse_json_dict(settings.get("workspace_social_map_json") or "{}")
    out: Dict[str, Dict[str, str]] = {}
    for ws_k, v in raw.items():
        if isinstance(v, dict):
            out[str(ws_k)] = {str(pk): str(aid) for pk, aid in v.items() if pk in SOCIAL_PLATFORMS}
    return out


def upsert_social_account(
    user_id: int,
    platform: str,
    external_id: str,
    name: str,
    credentials: Dict[str, str],
    workspace_id: Optional[int] = None,
    auto_assign: bool = True,
    avatar: str = "",
) -> Dict[str, Any]:
    """Saves/updates an account in the Global Social Pool (preserving all other accounts of the same platform)."""
    if platform not in SOCIAL_PLATFORMS:
        raise ValueError(f"Unsupported social platform: {platform}")

    settings = get_all_settings(raw=True, user_id=user_id)
    accounts = get_global_social_accounts(settings)
    ws_map = get_workspace_social_map(settings)

    ext = str(external_id or "").strip() or str(name or "").strip() or uuid.uuid4().hex[:8]
    clean_name = str(name or ext).strip()[:80]
    clean_creds = {k: str(v) for k, v in credentials.items() if v is not None}
    clean_avatar = str(avatar or "").strip()
    now = utc_now()

    matched = None
    for acc in accounts:
        if acc.get("platform") == platform and str(acc.get("external_id") or "") == ext:
            acc["name"] = clean_name
            if clean_avatar:
                acc["avatar"] = clean_avatar
            acc["credentials"] = {**(acc.get("credentials") or {}), **clean_creds}
            acc["updated_at"] = now
            matched = acc
            break

    if not matched:
        matched = {
            "id": _safe_id(platform, ext),
            "platform": platform,
            "external_id": ext,
            "name": clean_name,
            "avatar": clean_avatar,
            "credentials": clean_creds,
            "created_at": now,
            "updated_at": now,
        }
        accounts.append(matched)

    updates: Dict[str, str] = {"social_accounts_json": json.dumps(accounts, ensure_ascii=False)}
    if auto_assign and workspace_id is not None:
        ws_key = str(workspace_id)
        ws_map.setdefault(ws_key, {})[platform] = matched["id"]
        updates["workspace_social_map_json"] = json.dumps(ws_map, ensure_ascii=False)

    update_settings(updates, user_id=user_id)
    return matched


def assign_account_to_workspace(
    user_id: int,
    workspace_id: int,
    platform: str,
    account_id: str,
) -> Dict[str, Any]:
    """Assigns a Global Pool account (or '' to unlink for this brand) to the given Brand Workspace."""
    if platform not in SOCIAL_PLATFORMS:
        raise ValueError(f"Unsupported social platform: {platform}")

    settings = get_all_settings(raw=True, user_id=user_id)
    accounts = get_global_social_accounts(settings)
    ws_map = get_workspace_social_map(settings)
    ws_key = str(workspace_id)
    ws_map.setdefault(ws_key, {})

    chosen = None
    if account_id:
        chosen = next((a for a in accounts if a.get("id") == account_id and a.get("platform") == platform), None)
        if not chosen:
            raise ValueError("Selected account not found in Global Vault.")
        ws_map[ws_key][platform] = chosen["id"]
    else:
        ws_map[ws_key][platform] = ""

    updates: Dict[str, str] = {
        "social_accounts_json": json.dumps(accounts, ensure_ascii=False),
        "workspace_social_map_json": json.dumps(ws_map, ensure_ascii=False),
    }

    # Sync legacy settings keys so single-slot helpers & health indicators reflect the active brand immediately
    if chosen:
        for k, v in (chosen.get("credentials") or {}).items():
            if k in _PLATFORM_LEGACY_KEYS[platform] and v:
                updates[k] = str(v)

    update_settings(updates, user_id=user_id)
    return {
        "ok": True,
        "platform": platform,
        "workspace_id": workspace_id,
        "account_id": chosen["id"] if chosen else "",
        "account_name": chosen["name"] if chosen else "",
        "message": (
            f"Linked '{chosen['name']}' to this brand ✓"
            if chosen
            else f"Unlinked {platform.title()} for this brand (still kept in Global Vault)"
        ),
    }


def delete_social_account(user_id: int, account_id: str) -> Dict[str, Any]:
    """Removes a saved social account permanently from the Global Pool and clears any brand mappings to it."""
    settings = get_all_settings(raw=True, user_id=user_id)
    accounts = get_global_social_accounts(settings)
    ws_map = get_workspace_social_map(settings)

    target = next((a for a in accounts if a.get("id") == account_id), None)
    if not target:
        return {"ok": False, "message": "Account not found."}

    plat = str(target.get("platform") or "")
    remaining = [a for a in accounts if a.get("id") != account_id]
    for ws_k, m in ws_map.items():
        if m.get(plat) == account_id:
            m[plat] = ""

    updates: Dict[str, str] = {
        "social_accounts_json": json.dumps(remaining, ensure_ascii=False),
        "workspace_social_map_json": json.dumps(ws_map, ensure_ascii=False),
    }

    # If the deleted account matched the legacy single-slot credentials, clear or swap to next remaining account
    next_for_plat = next((a for a in remaining if a.get("platform") == plat), None)
    if plat == "facebook" and settings.get("facebook_page_id") == target.get("external_id"):
        if next_for_plat:
            updates.update(next_for_plat.get("credentials") or {})
        else:
            updates.update({"facebook_page_id": "", "facebook_page_name": "", "facebook_page_access_token": ""})
    elif plat == "instagram" and settings.get("meta_ig_account_id") == target.get("external_id"):
        if next_for_plat:
            updates.update(next_for_plat.get("credentials") or {})
        else:
            updates.update({"meta_ig_account_id": "", "instagram_username": "", "meta_access_token": ""})
    elif plat == "youtube" and (settings.get("youtube_channel_title") or "YouTube Channel") == target.get("name"):
        if next_for_plat:
            updates.update(next_for_plat.get("credentials") or {})
        else:
            updates.update({"youtube_refresh_token": "", "youtube_channel_title": ""})
    elif plat == "tiktok" and (settings.get("tiktok_display_name") or "TikTok Account") == target.get("name"):
        if next_for_plat:
            updates.update(next_for_plat.get("credentials") or {})
        else:
            updates.update({"tiktok_access_token": "", "tiktok_refresh_token": "", "tiktok_display_name": ""})

    update_settings(updates, user_id=user_id)
    return {"ok": True, "deleted": account_id, "message": f"Removed '{target.get('name', account_id)}' from Global Vault"}


def resolve_workspace_social_settings(settings: Dict[str, str], workspace_id: Optional[int]) -> Dict[str, str]:
    """
    Overlays the exact Global Pool social credentials assigned to `workspace_id` onto a copy of `settings`.
    If a brand explicitly unlinked a platform (`""`), clears that platform's token for this publish run.
    If no explicit brand mapping exists yet, gracefully preserves legacy credentials for backward compatibility.
    """
    effective = dict(settings)
    if not workspace_id:
        return effective

    accounts = get_global_social_accounts(settings)
    by_id = {str(a.get("id") or ""): a for a in accounts}
    ws_map = get_workspace_social_map(settings)
    assigned = ws_map.get(str(workspace_id)) or {}

    for plat in SOCIAL_PLATFORMS:
        if plat not in assigned:
            continue
        aid = str(assigned.get(plat) or "")
        if not aid:
            # Explicitly unlinked for this brand
            if plat == "facebook":
                effective["facebook_page_id"] = ""
                effective["facebook_page_access_token"] = ""
            elif plat == "instagram":
                effective["meta_ig_account_id"] = ""
                effective["meta_access_token"] = ""
            elif plat == "youtube":
                effective["youtube_refresh_token"] = ""
            elif plat == "tiktok":
                effective["tiktok_access_token"] = ""
            continue
        acc = by_id.get(aid)
        if acc and isinstance(acc.get("credentials"), dict):
            for k, v in acc["credentials"].items():
                if v or k not in ("youtube_client_id", "youtube_client_secret", "tiktok_client_key", "tiktok_client_secret"):
                    effective[k] = str(v)

    return effective


def list_safe_social_vault(user_id: int, workspace_id: int) -> Dict[str, Any]:
    """Returns token-free Global Social Pool + active brand's current per-platform assignments."""
    settings = get_all_settings(raw=True, user_id=user_id)
    accounts = get_global_social_accounts(settings)
    ws_map = get_workspace_social_map(settings)
    ws_assigned = dict(ws_map.get(str(workspace_id)) or {})

    # For platforms without an explicit workspace mapping yet, show the legacy active account as selected
    for plat in SOCIAL_PLATFORMS:
        if plat not in ws_assigned:
            plat_accs = [a for a in accounts if a.get("platform") == plat]
            if plat == "facebook" and settings.get("facebook_page_id"):
                m = next((a for a in plat_accs if a.get("external_id") == settings.get("facebook_page_id")), None)
                if m:
                    ws_assigned[plat] = m["id"]
            elif plat == "instagram" and settings.get("meta_ig_account_id"):
                m = next((a for a in plat_accs if a.get("external_id") == settings.get("meta_ig_account_id")), None)
                if m:
                    ws_assigned[plat] = m["id"]
            elif plat == "youtube" and settings.get("youtube_refresh_token") and plat_accs:
                m = next((a for a in plat_accs if a.get("name") == settings.get("youtube_channel_title")), plat_accs[0])
                ws_assigned[plat] = m["id"]
            elif plat == "tiktok" and settings.get("tiktok_access_token") and plat_accs:
                m = next((a for a in plat_accs if a.get("name") == settings.get("tiktok_display_name")), plat_accs[0])
                ws_assigned[plat] = m["id"]

    safe_accounts = [
        {
            "id": str(a.get("id") or ""),
            "platform": str(a.get("platform") or ""),
            "name": str(a.get("name") or ""),
            "external_id": str(a.get("external_id") or ""),
            "avatar": str(a.get("avatar") or ""),
            "created_at": str(a.get("created_at") or ""),
        }
        for a in accounts
    ]

    return {
        "workspace_id": workspace_id,
        "accounts": safe_accounts,
        "assigned": ws_assigned,
        "oauth_apps": list_safe_oauth_apps(settings),
    }


# ==============================================================================
# GLOBAL MULTI-APP OAUTH CREDENTIALS POOL (Multiple Developer Apps per Platform!)
# ==============================================================================
OAUTH_PROVIDERS = ("meta", "instagram", "youtube", "tiktok")

_OAUTH_LEGACY_MAP: Dict[str, Tuple[str, str, str]] = {
    "meta": ("meta_app_id", "meta_app_secret", "Default Meta App"),
    "instagram": ("instagram_app_id", "instagram_app_secret", "Default Instagram App"),
    "youtube": ("youtube_client_id", "youtube_client_secret", "Default Google OAuth App"),
    "tiktok": ("tiktok_client_key", "tiktok_client_secret", "Default TikTok App"),
}


def get_global_oauth_apps(settings: Dict[str, str]) -> List[Dict[str, Any]]:
    """Returns all saved Developer OAuth Apps (App ID + Secret), auto-seeding legacy single-slot apps."""
    apps = _parse_json_list(settings.get("oauth_apps_json") or "[]")
    seen = {(str(a.get("provider") or ""), str(a.get("client_id") or "")) for a in apps}
    now = utc_now()

    for prov, (id_key, sec_key, def_label) in _OAUTH_LEGACY_MAP.items():
        cid = (settings.get(id_key) or "").strip()
        csec = (settings.get(sec_key) or "").strip()
        if cid and csec and (prov, cid) not in seen:
            apps.append(
                {
                    "id": _safe_id(f"app_{prov}", cid[:16]),
                    "provider": prov,
                    "label": def_label,
                    "client_id": cid,
                    "client_secret": csec,
                    "created_at": now,
                }
            )
            seen.add((prov, cid))
    return apps


def list_safe_oauth_apps(settings: Dict[str, str]) -> List[Dict[str, Any]]:
    """Returns secret-stripped list of saved Developer OAuth Apps for UI dropdowns."""
    apps = get_global_oauth_apps(settings)
    out: List[Dict[str, Any]] = []
    for a in apps:
        cid = str(a.get("client_id") or "")
        masked = f"{cid[:6]}…{cid[-4:]}" if len(cid) > 12 else cid
        out.append(
            {
                "id": str(a.get("id") or ""),
                "provider": str(a.get("provider") or ""),
                "label": str(a.get("label") or "OAuth App"),
                "client_id_masked": masked,
                "created_at": str(a.get("created_at") or ""),
            }
        )
    return out


def upsert_oauth_app(
    user_id: int,
    provider: str,
    label: str,
    client_id: str,
    client_secret: str,
) -> Dict[str, Any]:
    """Saves or updates a Developer OAuth App (App ID + Secret) inside the Global OAuth Apps Pool."""
    prov = provider.strip().lower()
    if prov not in OAUTH_PROVIDERS:
        raise ValueError(f"Unsupported OAuth provider: {provider}")
    cid = client_id.strip()
    csec = client_secret.strip()
    if not cid or not csec:
        raise ValueError("Both App ID / Client ID and App Secret are required.")

    settings = get_all_settings(raw=True, user_id=user_id)
    apps = get_global_oauth_apps(settings)
    clean_label = (label or "").strip()[:60] or _OAUTH_LEGACY_MAP[prov][2]
    now = utc_now()

    matched = None
    for a in apps:
        if a.get("provider") == prov and str(a.get("client_id") or "") == cid:
            a["label"] = clean_label
            a["client_secret"] = csec
            a["updated_at"] = now
            matched = a
            break

    if not matched:
        matched = {
            "id": _safe_id(f"app_{prov}", cid[:16]),
            "provider": prov,
            "label": clean_label,
            "client_id": cid,
            "client_secret": csec,
            "created_at": now,
            "updated_at": now,
        }
        apps.append(matched)

    id_key, sec_key, _ = _OAUTH_LEGACY_MAP[prov]
    updates: Dict[str, str] = {"oauth_apps_json": json.dumps(apps, ensure_ascii=False)}
    # Only populate legacy single-slot keys if empty so we never clobber existing default app
    if not (settings.get(id_key) or "").strip():
        updates[id_key] = cid
        updates[sec_key] = csec

    update_settings(updates, user_id=user_id)
    return matched


def delete_oauth_app(user_id: int, app_id: str) -> Dict[str, Any]:
    settings = get_all_settings(raw=True, user_id=user_id)
    apps = get_global_oauth_apps(settings)
    target = next((a for a in apps if a.get("id") == app_id), None)
    if not target:
        return {"ok": False, "message": "OAuth App not found."}
    remaining = [a for a in apps if a.get("id") != app_id]
    update_settings({"oauth_apps_json": json.dumps(remaining, ensure_ascii=False)}, user_id=user_id)
    return {"ok": True, "deleted": app_id, "message": f"Removed OAuth App '{target.get('label', app_id)}'"}


def resolve_oauth_app(settings: Dict[str, str], provider: str, app_id: str = "") -> Optional[Dict[str, str]]:
    """Finds the exact Developer OAuth App by `app_id`, or falls back to the first saved app for `provider`."""
    apps = [a for a in get_global_oauth_apps(settings) if a.get("provider") == provider]
    if app_id:
        m = next((a for a in apps if a.get("id") == app_id), None)
        if m:
            return {"id": str(m["id"]), "label": str(m.get("label") or ""), "client_id": str(m["client_id"]), "client_secret": str(m["client_secret"])}
    if apps:
        m = apps[0]
        return {"id": str(m["id"]), "label": str(m.get("label") or ""), "client_id": str(m["client_id"]), "client_secret": str(m["client_secret"])}
    return None

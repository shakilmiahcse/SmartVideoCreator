from __future__ import annotations

import asyncio
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx

from app.database import (
    BACKUP_DIR,
    create_db_backup,
    get_all_settings,
    get_platform_oauth_config,
    prune_local_backups,
    update_settings,
)


def get_backup_config(user_id: Optional[int] = None) -> Dict[str, str]:
    """Reads global/admin backup policy & Google Drive credentials cleanly."""
    global_cfg = get_all_settings(raw=True, user_id=None)
    user_cfg = get_all_settings(raw=True, user_id=user_id) if user_id is not None else {}
    merged = dict(global_cfg)
    for k, v in user_cfg.items():
        if v:
            merged[k] = v
    return merged


async def refresh_gdrive_access_token(settings: Dict[str, str], user_id: Optional[int] = None) -> Dict[str, Any]:
    oauth = get_platform_oauth_config("gdrive", user_id=user_id)
    cid = oauth["client_id"]
    csec = oauth["client_secret"]
    rtok = (settings.get("gdrive_refresh_token") or "").strip()
    if not (cid and csec and rtok):
        return {"ok": False, "error": "Google Drive is not connected yet."}
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            r = await client.post(
                "https://oauth2.googleapis.com/token",
                data={
                    "client_id": cid,
                    "client_secret": csec,
                    "refresh_token": rtok,
                    "grant_type": "refresh_token",
                },
            )
            data = r.json()
            if r.status_code != 200 or not data.get("access_token"):
                return {"ok": False, "error": data.get("error_description") or data.get("error") or f"HTTP {r.status_code}"}
            return {"ok": True, "access_token": data["access_token"]}
    except Exception as exc:
        return {"ok": False, "error": f"Google Drive auth failed: {str(exc)[:140]}"}


async def ensure_gdrive_folder(access_token: str, settings: Dict[str, str]) -> str:
    """Finds or creates the dedicated 'ReelForge Backups' folder in Google Drive."""
    existing_id = (settings.get("gdrive_folder_id") or "").strip()
    folder_name = (settings.get("gdrive_folder_name") or "ReelForge Backups").strip() or "ReelForge Backups"
    headers = {"Authorization": f"Bearer {access_token}"}

    async with httpx.AsyncClient(timeout=20) as client:
        if existing_id:
            chk = await client.get(
                f"https://www.googleapis.com/drive/v3/files/{existing_id}",
                params={"fields": "id,name,trashed"},
                headers=headers,
            )
            if chk.status_code == 200 and not chk.json().get("trashed"):
                return existing_id

        # Search by name
        q = f"name='{folder_name}' and mimeType='application/vnd.google-apps.folder' and trashed=false"
        sr = await client.get(
            "https://www.googleapis.com/drive/v3/files",
            params={"q": q, "fields": "files(id,name)", "pageSize": 1},
            headers=headers,
        )
        if sr.status_code == 200:
            files = sr.json().get("files") or []
            if files:
                fid = files[0]["id"]
                update_settings({"gdrive_folder_id": fid}, user_id=None)
                return fid

        # Create folder
        cr = await client.post(
            "https://www.googleapis.com/drive/v3/files",
            headers={**headers, "Content-Type": "application/json"},
            json={"name": folder_name, "mimeType": "application/vnd.google-apps.folder"},
        )
        cr.raise_for_status()
        fid = cr.json()["id"]
        update_settings({"gdrive_folder_id": fid}, user_id=None)
        return fid


async def upload_backup_to_gdrive(local_path: Path, settings: Dict[str, str], user_id: Optional[int] = None) -> Dict[str, Any]:
    tok = await refresh_gdrive_access_token(settings, user_id=user_id)
    if not tok.get("ok"):
        return {"ok": False, "error": tok.get("error", "Auth failed")}
    access_token = tok["access_token"]
    try:
        folder_id = await ensure_gdrive_folder(access_token, settings)
        meta = {
            "name": local_path.name,
            "parents": [folder_id],
            "appProperties": {"reelforge_backup": "true"},
        }
        boundary = "reelforge_gdrive_boundary_9941"
        mime = "application/json" if local_path.suffix == ".json" else "application/octet-stream"
        file_bytes = local_path.read_bytes()
        body = (
            f"--{boundary}\r\n"
            f"Content-Type: application/json; charset=UTF-8\r\n\r\n"
            f"{json.dumps(meta)}\r\n"
            f"--{boundary}\r\n"
            f"Content-Type: {mime}\r\n\r\n"
        ).encode("utf-8") + file_bytes + f"\r\n--{boundary}--\r\n".encode("utf-8")

        async with httpx.AsyncClient(timeout=60) as client:
            r = await client.post(
                "https://www.googleapis.com/upload/drive/v3/files",
                params={"uploadType": "multipart", "fields": "id,name,size,createdTime,webViewLink"},
                headers={
                    "Authorization": f"Bearer {access_token}",
                    "Content-Type": f"multipart/related; boundary={boundary}",
                },
                content=body,
            )
            if r.status_code not in (200, 201):
                return {"ok": False, "error": f"Drive upload HTTP {r.status_code}: {r.text[:160]}"}
            d = r.json()
            return {
                "ok": True,
                "file_id": d.get("id", ""),
                "name": d.get("name", local_path.name),
                "web_link": d.get("webViewLink", ""),
            }
    except Exception as exc:
        return {"ok": False, "error": f"Drive upload error: {str(exc)[:160]}"}


async def list_gdrive_backups(settings: Dict[str, str], user_id: Optional[int] = None) -> Dict[str, Any]:
    if not (settings.get("gdrive_refresh_token") or "").strip():
        return {"connected": False, "items": []}
    tok = await refresh_gdrive_access_token(settings, user_id=user_id)
    if not tok.get("ok"):
        return {"connected": True, "error": tok.get("error"), "items": []}
    access_token = tok["access_token"]
    try:
        folder_id = await ensure_gdrive_folder(access_token, settings)
        async with httpx.AsyncClient(timeout=20) as client:
            r = await client.get(
                "https://www.googleapis.com/drive/v3/files",
                params={
                    "q": f"'{folder_id}' in parents and trashed=false",
                    "orderBy": "createdTime desc",
                    "fields": "files(id,name,size,createdTime,webViewLink)",
                    "pageSize": 25,
                },
                headers={"Authorization": f"Bearer {access_token}"},
            )
            if r.status_code != 200:
                return {"connected": True, "error": f"Drive list HTTP {r.status_code}", "items": []}
            items = []
            for f in r.json().get("files") or []:
                items.append(
                    {
                        "id": f.get("id", ""),
                        "filename": f.get("name", ""),
                        "size_kb": round(int(f.get("size") or 0) / 1024.0, 1),
                        "created_at": f.get("createdTime", ""),
                        "web_link": f.get("webViewLink", ""),
                    }
                )
            return {"connected": True, "items": items}
    except Exception as exc:
        return {"connected": True, "error": str(exc)[:140], "items": []}


async def prune_gdrive_backups(
    settings: Dict[str, str],
    retention_days: int = 14,
    user_id: Optional[int] = None,
) -> Dict[str, Any]:
    """Automatically deletes Google Drive backups older than retention_days (always keeps newest 1)."""
    if not (settings.get("gdrive_refresh_token") or "").strip():
        return {"deleted_count": 0}
    tok = await refresh_gdrive_access_token(settings, user_id=user_id)
    if not tok.get("ok"):
        return {"deleted_count": 0, "error": tok.get("error")}
    access_token = tok["access_token"]
    listed = await list_gdrive_backups(settings, user_id=user_id)
    files = listed.get("items") or []
    cutoff = datetime.now(timezone.utc) - timedelta(days=max(1, int(retention_days)))
    deleted = 0

    async with httpx.AsyncClient(timeout=20) as client:
        for idx, f in enumerate(files):
            if idx == 0:
                continue  # Always protect newest backup in Drive!
            raw_t = f.get("created_at") or ""
            try:
                dt = datetime.fromisoformat(raw_t.replace("Z", "+00:00"))
            except Exception:
                continue
            if dt < cutoff:
                try:
                    dr = await client.delete(
                        f"https://www.googleapis.com/drive/v3/files/{f['id']}",
                        headers={"Authorization": f"Bearer {access_token}"},
                    )
                    if dr.status_code in (200, 204):
                        deleted += 1
                except Exception:
                    pass
    return {"deleted_count": deleted}


async def run_full_backup_and_sync(user_id: Optional[int] = None) -> Dict[str, Any]:
    """Creates backup, prunes old local backups, uploads to Google Drive if connected, and prunes old Drive backups."""
    cfg = get_backup_config(user_id=user_id)
    local_days = max(1, int(cfg.get("backup_retention_days") or 3))
    local_max = max(1, int(cfg.get("backup_max_local_files") or 5))
    drive_days = max(1, int(cfg.get("gdrive_retention_days") or 14))
    del_local_after = (cfg.get("backup_delete_local_after_drive") or "false").lower() == "true"

    bk = await asyncio.to_thread(create_db_backup, local_max, local_days)
    bk["gdrive_uploaded"] = False
    bk["gdrive_pruned"] = 0
    bk["gdrive_link"] = ""
    bk["gdrive_error"] = ""

    if (cfg.get("gdrive_refresh_token") or "").strip():
        local_file = Path(bk["path"])
        if local_file.is_file():
            up = await upload_backup_to_gdrive(local_file, cfg, user_id=user_id)
            if up.get("ok"):
                bk["gdrive_uploaded"] = True
                bk["gdrive_link"] = up.get("web_link", "")
                gp = await prune_gdrive_backups(cfg, retention_days=drive_days, user_id=user_id)
                bk["gdrive_pruned"] = gp.get("deleted_count", 0)
                if del_local_after:
                    try:
                        local_file.unlink()
                        bk["deleted_local_after_drive"] = True
                    except Exception:
                        pass
            else:
                bk["gdrive_error"] = up.get("error", "Upload failed")

    return bk

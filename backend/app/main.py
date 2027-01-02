from __future__ import annotations

import json
import os
import secrets
import shutil
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional
from urllib.parse import quote, urlencode

import httpx
from fastapi import BackgroundTasks, Body, Depends, FastAPI, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, PlainTextResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from app.database import (
    BACKUP_DIR,
    DB_ENGINE,
    DEFAULT_SETTINGS,
    MEDIA_DIR,
    create_db_backup,
    ensure_user_default_workspace,
    get_all_settings,
    get_connection,
    get_platform_oauth_config,
    init_db,
    list_db_backups,
    list_user_workspaces,
    log_pipeline,
    provision_user_default_settings,
    reset_user_recommended_settings,
    resolve_user_workspace_id,
    update_settings,
    utc_now,
)
from app.models import (
    AdminCreateUserRequest,
    AdminUserRoleRequest,
    ChangePasswordRequest,
    HookCreateRequest,
    LessonCreateRequest,
    LoginRequest,
    PasswordResetConfirmModel,
    PasswordResetRequestModel,
    ReelAnalyticsUpdate,
    ReelApproveRequest,
    ReelCreateRequest,
    ReelEditRequest,
    RegisterRequest,
    ResearchOutlierCreate,
    SettingsUpdateRequest,
    TestConnectionRequest,
    TopicCreateRequest,
    TopicStatusUpdate,
    WorkspaceCreateRequest,
    YouTubeResearchRequest,
)
from app.services.auth_service import (
    check_login_rate_limit,
    clear_login_failures,
    create_access_token,
    decode_access_token,
    ensure_default_admin,
    get_current_user,
    hash_password,
    record_login_failure,
    require_admin_user,
    require_approved_user,
    serialize_user,
    verify_password,
)
from app.services.bgm_service import BGM_MOODS
from app.services.demo_seed_service import seed_rich_demo_data
from app.services.diagnostics_service import AGENT_TO_STEP_KEY, PIPELINE_NODES, diagnose_error
from app.services.ai_vault_service import (
    LEGACY_KEY_MAP,
    PROVIDER_CATALOG,
    get_agent_routing,
    get_dynamic_credentials,
    utc_iso,
    verify_dynamic_credential,
)
from app.services.brand_scanner_service import scan_and_build_brand_profile
from app.services.gdrive_service import (
    get_backup_config,
    list_gdrive_backups,
    prune_gdrive_backups,
    run_full_backup_and_sync,
)
from app.services.intelligence_service import (
    create_intelligence_run,
    execute_three_day_intelligence,
    get_intelligence_overview,
    rollback_skill_evolution,
)
from app.services.llm_service import generate_analytics_feedback, resolve_active_llm, resolve_agent_model_map, test_llm_provider
from app.services.pipeline_service import execute_reel_pipeline, rerender_reel_from_saved_script
from app.services.publisher_service import (
    dispatch_publish,
    fetch_youtube_outliers,
    test_facebook_connection,
    test_instagram_connection,
    test_manychat_connection,
    test_postiz_connection,
    test_tiktok_connection,
    test_upload_post_connection,
    test_webhook_connection,
    test_youtube_connection,
    test_youtube_oauth_connection,
)
from app.services.social_vault_service import (
    assign_account_to_workspace,
    delete_oauth_app,
    delete_social_account,
    list_safe_social_vault,
    resolve_oauth_app,
    upsert_oauth_app,
    upsert_social_account,
)
from app.services.scheduler_service import (
    get_scheduler_status,
    get_system_workflow_status,
    start_scheduler,
    stop_scheduler,
    sync_live_metrics_for_user,
    trigger_system_node_now,
)
from app.services.telegram_service import (
    ensure_telegram_webhook,
    extract_video_metadata_and_cover,
    make_telegram_webhook_sig,
    process_telegram_update,
    send_daily_publish_digest,
    send_publish_status_alert,
    send_reel_for_approval,
    send_two_way_welcome_ping,
    sync_telegram_inbox,
    test_telegram_connection,
)
from app.services.telegram_vault_service import (
    assign_telegram_bot_to_workspace,
    delete_telegram_bot,
    list_safe_telegram_vault,
    upsert_telegram_bot,
)
from app.services.tts_service import get_tts_voices_catalog, test_elevenlabs_connection

init_db()
ensure_default_admin()
if os.getenv("SEED_DEMO_DATA", "true").strip().lower() == "true":
    seed_rich_demo_data(force=False)


@asynccontextmanager
async def lifespan(_: FastAPI):
    start_scheduler()
    try:
        yield
    finally:
        await stop_scheduler()


app = FastAPI(title="ReelForge Creator Studio API", version="3.0.0", lifespan=lifespan)

_allowed_origins = [
    o.strip()
    for o in os.getenv("ALLOWED_ORIGINS", "*").split(",")
    if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/livez")
async def livez() -> Dict[str, Any]:
    """Public unauthenticated healthcheck for Docker, Caddy & VPS uptime monitors."""
    return {
        "status": "ok",
        "db_engine": DB_ENGINE,
        "ffmpeg": bool(shutil.which("ffmpeg")),
        "timestamp": utc_now(),
    }


def _get_workspace_id(request: Request, user: Dict[str, Any]) -> int:
    raw = request.headers.get("X-Workspace-Id") or request.query_params.get("workspace_id")
    ws_id = int(raw) if raw and raw.isdigit() else None
    return resolve_user_workspace_id(user["id"], ws_id)


def _set_auth_cookie(response: Response, token: str, request: Optional[Request] = None) -> None:
    cookie_secure_env = os.getenv("COOKIE_SECURE", "auto").strip().lower()
    if cookie_secure_env == "true":
        is_secure = True
    elif cookie_secure_env == "false":
        is_secure = False
    else:
        proto = (request.headers.get("x-forwarded-proto", "") if request else "").lower()
        is_secure = proto == "https"
    response.set_cookie(
        key="reelforge_token",
        value=token,
        httponly=True,
        secure=is_secure,
        samesite="lax",
        max_age=60 * 60 * 24 * 7,
        path="/",
    )


def _build_execution_nodes(reel_dict: Dict[str, Any], logs: list[Dict[str, Any]]) -> Dict[str, Any]:
    """Builds an n8n-style structured node graph status & smart error diagnosis from a reel's logs."""
    log_by_step: Dict[str, Dict[str, Any]] = {}
    failed_step_key = ""
    total_ms = 0

    for l in logs:
        meta = l.get("meta") or {}
        skey = meta.get("step_key") or AGENT_TO_STEP_KEY.get(l.get("agent_name", ""), "")
        if l.get("status") == "failed":
            failed_step_key = meta.get("failed_step") or skey or reel_dict.get("current_step") or "script_agent"
            log_by_step[failed_step_key] = l
        elif skey:
            log_by_step[skey] = l
        if isinstance(meta.get("duration_ms"), (int, float)):
            total_ms += int(meta["duration_ms"])

    reel_status = reel_dict.get("status", "")
    cur_step = reel_dict.get("current_step", "")
    progress = int(reel_dict.get("progress") or 0)
    is_direct = reel_dict.get("style") == "direct_upload"

    if reel_status == "failed" and not failed_step_key:
        failed_step_key = cur_step or "ffmpeg_render"

    nodes = []
    cur_idx = next((i for i, n in enumerate(PIPELINE_NODES) if n["key"] == cur_step), -1)
    fail_idx = next((i for i, n in enumerate(PIPELINE_NODES) if n["key"] == failed_step_key), -1)

    for idx, nd in enumerate(PIPELINE_NODES):
        key = nd["key"]
        l = log_by_step.get(key)
        meta = (l.get("meta") or {}) if l else {}

        if is_direct and key not in ("ffmpeg_render", "awaiting_approval"):
            st = "skipped"
            msg = "Direct uploaded video (AI generation skipped)"
        elif l and l.get("status") == "failed":
            st = "failed"
            msg = l.get("message") or reel_dict.get("error_message") or "Node execution failed"
        elif reel_status == "failed" and idx == fail_idx:
            st = "failed"
            msg = reel_dict.get("error_message") or "Stopped at this node"
        elif reel_status == "failed" and fail_idx >= 0 and idx > fail_idx:
            st = "pending"
            msg = "Not reached (blocked by earlier error)"
        elif l and l.get("status") == "skipped":
            st = "skipped"
            msg = l.get("message", "Skipped")
        elif l and l.get("status") == "completed":
            st = "completed"
            msg = l.get("message", "Completed ✓")
        elif reel_status in ("running", "queued") and key == cur_step:
            st = "running"
            msg = "Processing live right now..."
        elif reel_status in ("ready_for_approval", "published") or (progress >= 100 and reel_status != "failed"):
            st = "completed"
            msg = "Completed ✓"
        elif cur_idx > idx:
            st = "completed"
            msg = "Completed ✓"
        else:
            st = "pending"
            msg = "Waiting for previous node..."

        nodes.append(
            {
                "key": key,
                "num": nd["num"],
                "label": nd["label"],
                "bn": nd["bn"],
                "agent": nd["agent"],
                "status": st,
                "message": msg,
                "duration_ms": int(meta.get("duration_ms") or 0),
                "engine": str(meta.get("engine") or ""),
                "timestamp": l.get("created_at", "") if l else "",
                "meta": meta,
            }
        )

    diagnosis = None
    if reel_status == "failed" or reel_dict.get("error_message"):
        diagnosis = diagnose_error(reel_dict.get("error_message") or "", failed_step_key)

    return {
        "nodes": nodes,
        "failed_node": failed_step_key if reel_status == "failed" else "",
        "total_duration_ms": total_ms,
        "diagnosis": diagnosis,
    }


def _serialize_reel(row: Any, include_logs: bool = False) -> Dict[str, Any]:
    d = dict(row)
    for txt_col in ("hook_used", "caption", "error_message", "topic"):
        if d.get(txt_col) is None:
            d[txt_col] = ""
    for jf, target, default in [
        ("script_json", "script", {}),
        ("fact_check_json", "fact_checks", []),
        ("frame_check_json", "frame_checks", []),
        ("platforms_json", "platforms", []),
        ("publish_result_json", "publish_result", {}),
        ("ab_hooks_json", "ab_hooks", []),
    ]:
        try:
            d[target] = json.loads(d.pop(jf) or json.dumps(default))
        except Exception:
            d[target] = default
    if include_logs:
        conn = get_connection()
        logs = conn.execute(
            "SELECT * FROM pipeline_logs WHERE reel_id = ? ORDER BY id ASC",
            (d["id"],),
        ).fetchall()
        conn.close()
        serialized_logs = [
            {
                "id": l["id"],
                "agent_name": l["agent_name"],
                "status": l["status"],
                "message": l["message"] or "",
                "meta": json.loads(l["meta_json"] or "{}"),
                "created_at": l["created_at"],
            }
            for l in logs
        ]
        d["logs"] = serialized_logs
        exec_info = _build_execution_nodes(d, serialized_logs)
        d["execution_nodes"] = exec_info["nodes"]
        d["failed_node"] = exec_info["failed_node"]
        d["error_diagnosis"] = exec_info["diagnosis"]
        d["total_duration_ms"] = exec_info["total_duration_ms"]
    return d


@app.post("/api/demo/seed")
async def trigger_demo_seed(_: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    return seed_rich_demo_data(force=True)


# ---------------- PROTECTED MEDIA SERVING ---------------- #
@app.get("/media/{reel_folder}/{filename}")
async def serve_protected_media(
    reel_folder: str,
    filename: str,
    _: Dict[str, Any] = Depends(require_approved_user),
):
    safe_dir = (MEDIA_DIR / reel_folder).resolve()
    target = (safe_dir / filename).resolve()
    if not str(target).startswith(str(MEDIA_DIR.resolve())) or not target.is_file():
        raise HTTPException(404, "Media file not found")
    return FileResponse(str(target))


@app.get("/api/public-media/{reel_id}/{sig}/{filename}")
async def serve_signed_public_media(reel_id: int, sig: str, filename: str):
    """Serves a time-limited HMAC-signed MP4 URL so Instagram Graph API & Postiz can fetch videos over HTTPS."""
    payload = decode_access_token(sig)
    if (
        not payload
        or payload.get("role") != "public_media"
        or int(payload.get("uid", -1)) != int(reel_id)
        or str(payload.get("email", "")) != filename
    ):
        raise HTTPException(403, "Invalid or expired signed media URL")
    safe_dir = (MEDIA_DIR / f"reel_{reel_id}").resolve()
    target = (safe_dir / filename).resolve()
    if not str(target).startswith(str(MEDIA_DIR.resolve())) or not target.is_file():
        raise HTTPException(404, "Media file not found")
    ext = target.suffix.lower()
    mtype = "image/png" if ext == ".png" else "image/jpeg" if ext in (".jpg", ".jpeg") else "video/mp4"
    return FileResponse(str(target), media_type=mtype)


# ---------------- AUTHENTICATION & APPROVAL GATE ---------------- #
@app.post("/api/auth/register")
async def register(req: RegisterRequest, response: Response) -> Dict[str, Any]:
    email = req.email.strip().lower()
    if "@" not in email or "." not in email:
        raise HTTPException(400, "Please enter a valid email address.")
    conn = get_connection()
    existing = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
    if existing:
        conn.close()
        raise HTTPException(409, "An account with this email already exists.")
    now = utc_now()
    cur = conn.execute(
        """
        INSERT INTO users (full_name, email, password_hash, role, status, created_at, last_login_at)
        VALUES (?, ?, ?, 'user', 'pending', ?, ?)
        """,
        (req.full_name.strip(), email, hash_password(req.password), now, now),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (cur.lastrowid,)).fetchone()
    conn.close()
    user = serialize_user(row)
    # Auto-save all recommended business defaults & default workspace for this new user immediately on registration!
    provision_user_default_settings(user["id"])
    ensure_user_default_workspace(user["id"])
    token = create_access_token(user["id"], user["email"], user["role"])
    _set_auth_cookie(response, token)
    return {
        "token": token,
        "user": user,
        "message": "Registration submitted! Recommended studio settings have been pre-configured. Access unlocks upon admin approval.",
    }


@app.post("/api/auth/login")
async def login(req: LoginRequest, request: Request, response: Response) -> Dict[str, Any]:
    email = req.email.strip().lower()
    client_ip = request.client.host if request.client else "local"
    rate_key = f"{client_ip}:{email}"
    check_login_rate_limit(rate_key)
    conn = get_connection()
    row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    if not row or not verify_password(req.password, row["password_hash"]):
        conn.close()
        record_login_failure(rate_key)
        raise HTTPException(401, "Invalid email or password.")
    clear_login_failures(rate_key)
    conn.execute("UPDATE users SET last_login_at = ? WHERE id = ?", (utc_now(), row["id"]))
    conn.commit()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (row["id"],)).fetchone()
    conn.close()
    user = serialize_user(row)
    ensure_user_default_workspace(user["id"])
    token = create_access_token(user["id"], user["email"], user["role"])
    _set_auth_cookie(response, token, request)
    return {"token": token, "user": user}


@app.post("/api/auth/request-reset")
async def request_password_reset(req: PasswordResetRequestModel) -> Dict[str, Any]:
    email = req.email.strip().lower()
    conn = get_connection()
    row = conn.execute("SELECT id, full_name FROM users WHERE email = ?", (email,)).fetchone()
    if not row:
        conn.close()
        # Do not leak account existence
        return {"ok": True, "message": "If this account exists, a 6-digit reset code has been generated. Ask your Admin (or check Telegram if connected)."}
    code = f"{secrets.randbelow(900000) + 100000}"
    expires = (datetime.now(timezone.utc) + timedelta(minutes=30)).isoformat()
    conn.execute(
        """
        INSERT INTO password_reset_codes (user_id, email, code, expires_at, used, created_at)
        VALUES (?, ?, ?, ?, 0, ?)
        """,
        (row["id"], email, code, expires, utc_now()),
    )
    conn.commit()
    conn.close()

    # If user connected Telegram, deliver the 6-digit code straight to their phone!
    sent_tg = False
    try:
        u_settings = get_all_settings(raw=True, user_id=row["id"])
        tg_tok = u_settings.get("telegram_bot_token", "").strip()
        tg_chat = u_settings.get("telegram_chat_id", "").strip()
        if tg_tok and tg_chat:
            import httpx
            async with httpx.AsyncClient(timeout=10) as client:
                r = await client.post(
                    f"https://api.telegram.org/bot{tg_tok}/sendMessage",
                    json={"chat_id": tg_chat, "text": f"🔐 ReelForge Password Reset Code: {code} (valid 30 min)"},
                )
                sent_tg = r.status_code == 200
    except Exception:
        pass

    return {
        "ok": True,
        "delivered_via_telegram": sent_tg,
        "message": (
            "6-digit reset code sent to your Telegram ✓"
            if sent_tg
            else "Reset code generated! Ask your Admin to share the reset code from Team & Access."
        ),
    }


@app.post("/api/auth/reset-password")
async def confirm_password_reset(req: PasswordResetConfirmModel) -> Dict[str, Any]:
    email = req.email.strip().lower()
    code = req.code.strip()
    conn = get_connection()
    row = conn.execute(
        """
        SELECT * FROM password_reset_codes
        WHERE email = ? AND code = ? AND used = 0
        ORDER BY id DESC LIMIT 1
        """,
        (email, code),
    ).fetchone()
    if not row:
        conn.close()
        raise HTTPException(400, "Invalid or already used reset code.")
    if row["expires_at"] < utc_now():
        conn.close()
        raise HTTPException(400, "Reset code has expired. Please request a new code.")
    conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(req.new_password), row["user_id"]))
    conn.execute("UPDATE password_reset_codes SET used = 1 WHERE id = ?", (row["id"],))
    conn.commit()
    conn.close()
    return {"ok": True, "message": "Password reset successfully! You can now sign in."}


@app.get("/api/auth/me")
async def auth_me(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    pending_users = 0
    if user["role"] == "admin" and user["status"] == "approved":
        conn = get_connection()
        pending_users = conn.execute("SELECT COUNT(*) FROM users WHERE status = 'pending'").fetchone()[0]
        conn.close()
    return {"user": user, "pending_users": pending_users}


@app.post("/api/auth/logout")
async def logout(response: Response) -> Dict[str, Any]:
    response.delete_cookie("reelforge_token", path="/")
    return {"ok": True}


@app.post("/api/auth/change-password")
async def change_password(
    req: ChangePasswordRequest,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
    if not row or not verify_password(req.current_password, row["password_hash"]):
        conn.close()
        raise HTTPException(400, "Current password is incorrect.")
    conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(req.new_password), user["id"]))
    conn.commit()
    conn.close()
    return {"ok": True, "message": "Password updated successfully."}


# ---------------- ADMIN USER MANAGEMENT ---------------- #
@app.get("/api/admin/users")
async def admin_list_users(_: Dict[str, Any] = Depends(require_admin_user)) -> Dict[str, Any]:
    conn = get_connection()
    rows = conn.execute(
        "SELECT * FROM users ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, id DESC"
    ).fetchall()
    conn.close()
    return {"items": [serialize_user(r) for r in rows]}


@app.post("/api/admin/users")
async def admin_create_user(
    req: AdminCreateUserRequest,
    _: Dict[str, Any] = Depends(require_admin_user),
) -> Dict[str, Any]:
    """SaaS Admin Onboarding: directly create a team member or client account with pre-configured settings & workspace."""
    email = req.email.strip().lower()
    if "@" not in email or "." not in email:
        raise HTTPException(400, "Please enter a valid email address.")
    role = req.role if req.role in ("admin", "user") else "user"
    status_val = "approved" if req.auto_approve else "pending"
    conn = get_connection()
    existing = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
    if existing:
        conn.close()
        raise HTTPException(409, "An account with this email already exists.")
    now = utc_now()
    cur = conn.execute(
        """
        INSERT INTO users (full_name, email, password_hash, role, status, created_at, last_login_at)
        VALUES (?, ?, ?, ?, ?, ?, '')
        """,
        (req.full_name.strip(), email, hash_password(req.password), role, status_val, now),
    )
    uid = cur.lastrowid
    conn.commit()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
    conn.close()
    provision_user_default_settings(uid)
    ensure_user_default_workspace(uid)
    return serialize_user(row)


@app.post("/api/admin/users/{user_id}/approve")
async def admin_approve_user(user_id: int, _: Dict[str, Any] = Depends(require_admin_user)) -> Dict[str, Any]:
    conn = get_connection()
    conn.execute("UPDATE users SET status = 'approved' WHERE id = ?", (user_id,))
    conn.commit()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(404, "User not found")
    return serialize_user(row)


@app.post("/api/admin/users/{user_id}/reject")
async def admin_reject_user(user_id: int, admin: Dict[str, Any] = Depends(require_admin_user)) -> Dict[str, Any]:
    if user_id == admin["id"]:
        raise HTTPException(400, "You cannot reject your own admin account.")
    conn = get_connection()
    conn.execute("UPDATE users SET status = 'rejected' WHERE id = ?", (user_id,))
    conn.commit()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(404, "User not found")
    return serialize_user(row)


@app.post("/api/admin/users/{user_id}/role")
async def admin_change_role(
    user_id: int,
    req: AdminUserRoleRequest,
    admin: Dict[str, Any] = Depends(require_admin_user),
) -> Dict[str, Any]:
    if req.role not in ("admin", "user"):
        raise HTTPException(400, "Invalid role")
    if user_id == admin["id"] and req.role != "admin":
        raise HTTPException(400, "You cannot remove your own admin role.")
    conn = get_connection()
    conn.execute("UPDATE users SET role = ? WHERE id = ?", (req.role, user_id))
    conn.commit()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(404, "User not found")
    return serialize_user(row)


@app.delete("/api/admin/users/{user_id}")
async def admin_delete_user(user_id: int, admin: Dict[str, Any] = Depends(require_admin_user)) -> Dict[str, Any]:
    if user_id == admin["id"]:
        raise HTTPException(400, "You cannot delete your own account.")
    conn = get_connection()
    conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
    conn.commit()
    conn.close()
    return {"deleted": user_id}


@app.post("/api/admin/users/{user_id}/reset-code")
async def admin_generate_reset_code(user_id: int, _: Dict[str, Any] = Depends(require_admin_user)) -> Dict[str, Any]:
    conn = get_connection()
    u = conn.execute("SELECT id, email FROM users WHERE id = ?", (user_id,)).fetchone()
    if not u:
        conn.close()
        raise HTTPException(404, "User not found")
    code = f"{secrets.randbelow(900000) + 100000}"
    expires = (datetime.now(timezone.utc) + timedelta(minutes=60)).isoformat()
    conn.execute(
        "INSERT INTO password_reset_codes (user_id, email, code, expires_at, used, created_at) VALUES (?, ?, ?, ?, 0, ?)",
        (u["id"], u["email"], code, expires, utc_now()),
    )
    conn.commit()
    conn.close()
    return {"email": u["email"], "code": code, "expires_minutes": 60}


class BackupPolicyInput(BaseModel):
    backup_retention_days: int = 3
    backup_max_local_files: int = 5
    backup_delete_local_after_drive: bool = False
    gdrive_retention_days: int = 14
    gdrive_folder_name: str = "ReelForge Backups"


@app.get("/api/admin/backups")
async def admin_list_backups(
    request: Request,
    admin: Dict[str, Any] = Depends(require_admin_user),
) -> Dict[str, Any]:
    cfg = get_backup_config(user_id=admin["id"])
    oauth = get_platform_oauth_config("gdrive", user_id=admin["id"])
    drive_info = await list_gdrive_backups(cfg, user_id=admin["id"])
    return {
        "items": list_db_backups(),
        "policy": {
            "backup_retention_days": int(cfg.get("backup_retention_days") or 3),
            "backup_max_local_files": int(cfg.get("backup_max_local_files") or 5),
            "backup_delete_local_after_drive": (cfg.get("backup_delete_local_after_drive") or "false").lower() == "true",
            "gdrive_retention_days": int(cfg.get("gdrive_retention_days") or 14),
            "gdrive_folder_name": cfg.get("gdrive_folder_name") or "ReelForge Backups",
        },
        "gdrive": {
            "connected": bool((cfg.get("gdrive_refresh_token") or "").strip()),
            "account_email": cfg.get("gdrive_account_email") or "",
            "folder_name": cfg.get("gdrive_folder_name") or "ReelForge Backups",
            "app_ready": bool(oauth["client_id"] and oauth["client_secret"]),
            "redirect_uri": f"{_build_public_origin(request)}/api/oauth/gdrive/callback",
            "items": drive_info.get("items") or [],
            "error": drive_info.get("error") or "",
        },
    }


@app.put("/api/admin/backups/policy")
async def admin_update_backup_policy(
    body: BackupPolicyInput,
    admin: Dict[str, Any] = Depends(require_admin_user),
) -> Dict[str, Any]:
    updates = {
        "backup_retention_days": str(max(1, min(90, body.backup_retention_days))),
        "backup_max_local_files": str(max(1, min(30, body.backup_max_local_files))),
        "backup_delete_local_after_drive": "true" if body.backup_delete_local_after_drive else "false",
        "gdrive_retention_days": str(max(1, min(180, body.gdrive_retention_days))),
        "gdrive_folder_name": (body.gdrive_folder_name or "ReelForge Backups").strip()[:80],
    }
    update_settings(updates, user_id=None)
    update_settings(updates, user_id=admin["id"])
    return {"ok": True, "policy": updates}


@app.post("/api/admin/backups/prune")
async def admin_prune_backups(admin: Dict[str, Any] = Depends(require_admin_user)) -> Dict[str, Any]:
    from app.database import prune_local_backups

    cfg = get_backup_config(user_id=admin["id"])
    local_days = max(1, int(cfg.get("backup_retention_days") or 3))
    local_max = max(1, int(cfg.get("backup_max_local_files") or 5))
    drive_days = max(1, int(cfg.get("gdrive_retention_days") or 14))
    lp = prune_local_backups(retention_days=local_days, keep_last=local_max, keep_min_one=True)
    gp = await prune_gdrive_backups(cfg, retention_days=drive_days, user_id=admin["id"])
    return {
        "ok": True,
        "local_deleted": lp["deleted_count"],
        "gdrive_deleted": gp.get("deleted_count", 0),
        "remaining_local": lp["remaining"],
    }


@app.post("/api/admin/backups/now")
async def admin_backup_now(admin: Dict[str, Any] = Depends(require_admin_user)) -> Dict[str, Any]:
    return await run_full_backup_and_sync(user_id=admin["id"])


@app.delete("/api/admin/backups/{filename}")
async def admin_delete_backup(filename: str, _: Dict[str, Any] = Depends(require_admin_user)) -> Dict[str, Any]:
    target = (BACKUP_DIR / filename).resolve()
    if not str(target).startswith(str(BACKUP_DIR.resolve())) or not target.is_file():
        raise HTTPException(404, "Backup file not found")
    target.unlink()
    return {"ok": True, "deleted": filename}


@app.get("/api/admin/backups/{filename}")
async def admin_download_backup(filename: str, _: Dict[str, Any] = Depends(require_admin_user)):
    target = (BACKUP_DIR / filename).resolve()
    if not str(target).startswith(str(BACKUP_DIR.resolve())) or not target.is_file():
        raise HTTPException(404, "Backup file not found")
    return FileResponse(str(target), filename=filename)


@app.post("/api/oauth/gdrive/start")
async def oauth_gdrive_start(
    request: Request,
    admin: Dict[str, Any] = Depends(require_admin_user),
) -> Dict[str, Any]:
    body: Dict[str, Any] = {}
    try:
        body = await request.json()
    except Exception:
        body = {}

    cid = str(body.get("gdrive_client_id") or "").strip()
    csec = str(body.get("gdrive_client_secret") or "").strip()
    if cid and csec:
        update_settings({"gdrive_client_id": cid, "gdrive_client_secret": csec}, user_id=None)
        update_settings({"gdrive_client_id": cid, "gdrive_client_secret": csec}, user_id=admin["id"])
    else:
        oauth = get_platform_oauth_config("gdrive", user_id=admin["id"])
        cid = oauth["client_id"]
        csec = oauth["client_secret"]

    redirect_uri = f"{_build_public_origin(request)}/api/oauth/gdrive/callback"
    if not (cid and csec):
        return {"needs_app_setup": True, "redirect_uri": redirect_uri}

    state = create_access_token(admin["id"], redirect_uri, "oauth_gdrive")
    auth_url = "https://accounts.google.com/o/oauth2/v2/auth?" + urlencode(
        {
            "client_id": cid,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email",
            "access_type": "offline",
            "prompt": "consent",
            "state": state,
        }
    )
    return {"needs_app_setup": False, "auth_url": auth_url, "redirect_uri": redirect_uri}


@app.get("/api/oauth/gdrive/callback")
async def oauth_gdrive_callback(
    request: Request,
    code: str = "",
    state: str = "",
    error: str = "",
):
    if error:
        return RedirectResponse(f"/?oauth_error={quote(f'Google Drive: {error}')}", status_code=302)
    payload = decode_access_token(state)
    if not payload or payload.get("role") != "oauth_gdrive":
        return RedirectResponse("/?oauth_error=Invalid+Google+Drive+OAuth+state", status_code=302)
    uid = int(payload["sub"])
    redirect_uri = str(payload.get("email") or f"{_build_public_origin(request)}/api/oauth/gdrive/callback")
    oauth = get_platform_oauth_config("gdrive", user_id=uid)
    try:
        async with httpx.AsyncClient(timeout=25) as client:
            tr = await client.post(
                "https://oauth2.googleapis.com/token",
                data={
                    "code": code,
                    "client_id": oauth["client_id"],
                    "client_secret": oauth["client_secret"],
                    "redirect_uri": redirect_uri,
                    "grant_type": "authorization_code",
                },
            )
            td = tr.json()
            if tr.status_code != 200 or not td.get("refresh_token"):
                err = td.get("error_description") or td.get("error") or "No refresh token returned (re-consent required)"
                return RedirectResponse(f"/?oauth_error={quote(f'Google Drive: {err}')}", status_code=302)

            acc_email = ""
            try:
                ur = await client.get(
                    "https://www.googleapis.com/oauth2/v2/userinfo",
                    headers={"Authorization": f"Bearer {td.get('access_token', '')}"},
                )
                if ur.status_code == 200:
                    acc_email = str(ur.json().get("email") or "")
            except Exception:
                pass

            save_map = {
                "gdrive_refresh_token": td["refresh_token"],
                "gdrive_account_email": acc_email or "Connected Google Drive",
            }
            update_settings(save_map, user_id=None)
            update_settings(save_map, user_id=uid)
            return RedirectResponse(f"/?gdrive_connected=1&account={quote(acc_email or 'Google Drive')}", status_code=302)
    except Exception as exc:
        return RedirectResponse(f"/?oauth_error={quote(f'Google Drive: {str(exc)[:140]}')}", status_code=302)


@app.post("/api/oauth/gdrive/disconnect")
async def oauth_gdrive_disconnect(admin: Dict[str, Any] = Depends(require_admin_user)) -> Dict[str, Any]:
    clear = {"gdrive_refresh_token": "", "gdrive_account_email": "", "gdrive_folder_id": ""}
    update_settings(clear, user_id=None)
    update_settings(clear, user_id=admin["id"])
    return {"ok": True}


# ---------------- MULTI-BRAND WORKSPACES ---------------- #
@app.get("/api/workspaces")
async def api_list_workspaces(user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    return {"items": list_user_workspaces(user["id"])}


@app.post("/api/workspaces")
async def api_create_workspace(
    req: WorkspaceCreateRequest,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    now = utc_now()
    cur = conn.execute(
        """
        INSERT INTO workspaces (user_id, name, niche, brand_handle, accent_color, is_default, created_at)
        VALUES (?, ?, ?, ?, ?, 0, ?)
        """,
        (user["id"], req.name.strip(), req.niche.strip(), req.brand_handle.strip(), req.accent_color.strip(), now),
    )
    ws_id = cur.lastrowid
    # Seed a starter welcome topic & hook inside the new brand workspace so it feels immediately ready
    conn.execute(
        """
        INSERT INTO hook_bank (user_id, workspace_id, hook_text, category, language, outlier_multiplier, is_winner, created_at)
        VALUES (?, ?, ?, 'Starter Hook', 'en', 11.5, 1, ?)
        """,
        (user["id"], ws_id, f"Stop doing {req.niche} the hard way in 2026", now),
    )
    conn.execute(
        """
        INSERT INTO content_map (user_id, workspace_id, topic, niche, status, language, outlier_score, notes, created_at)
        VALUES (?, ?, ?, ?, 'not_yet', 'en', 10.5, 'Starter workspace topic', ?)
        """,
        (user["id"], ws_id, f"3 Smart Tricks for {req.niche}", req.niche, now),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM workspaces WHERE id = ?", (ws_id,)).fetchone()
    conn.close()
    return dict(row)


@app.patch("/api/workspaces/{ws_id}/toggle")
async def api_toggle_workspace_active(
    ws_id: int,
    payload: Dict[str, Any] = Body(default={}),
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    row = conn.execute("SELECT * FROM workspaces WHERE id = ? AND user_id = ?", (ws_id, user["id"])).fetchone()
    if not row:
        conn.close()
        raise HTTPException(404, "Workspace not found")
    current_active = int(row["is_active"]) if "is_active" in row.keys() and row["is_active"] is not None else 1
    if "is_active" in payload:
        new_active = 1 if bool(payload["is_active"]) else 0
    else:
        new_active = 0 if current_active else 1
    conn.execute("UPDATE workspaces SET is_active = ? WHERE id = ? AND user_id = ?", (new_active, ws_id, user["id"]))
    conn.commit()
    updated = dict(conn.execute("SELECT * FROM workspaces WHERE id = ?", (ws_id,)).fetchone())
    conn.close()
    from app.services.audit_service import record_audit_event
    record_audit_event(
        user["id"],
        ws_id,
        user.get("full_name") or user.get("email") or "User",
        "web",
        "brand_toggled",
        f"{'Activated' if new_active else 'Paused'} brand workspace '{updated.get('name', ws_id)}'",
        "brand",
        str(ws_id),
    )
    return {
        "ok": True,
        "workspace": updated,
        "is_active": bool(new_active),
        "message": (
            f"Brand '{updated['name']}' 24/7 automation resumed ✓"
            if new_active
            else f"Brand '{updated['name']}' 24/7 automation paused (deactivated)"
        ),
    }


@app.delete("/api/workspaces/{ws_id}")
async def api_delete_workspace(ws_id: int, user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    conn = get_connection()
    row = conn.execute("SELECT * FROM workspaces WHERE id = ? AND user_id = ?", (ws_id, user["id"])).fetchone()
    if not row:
        conn.close()
        raise HTTPException(404, "Workspace not found")
    if row["is_default"]:
        conn.close()
        raise HTTPException(400, "Cannot delete your default Brand Workspace.")
    conn.execute("DELETE FROM reels WHERE user_id = ? AND workspace_id = ?", (user["id"], ws_id))
    conn.execute("DELETE FROM hook_bank WHERE user_id = ? AND workspace_id = ?", (user["id"], ws_id))
    conn.execute("DELETE FROM content_map WHERE user_id = ? AND workspace_id = ?", (user["id"], ws_id))
    conn.execute("DELETE FROM lessons WHERE user_id = ? AND workspace_id = ?", (user["id"], ws_id))
    conn.execute("DELETE FROM research_outliers WHERE user_id = ? AND workspace_id = ?", (user["id"], ws_id))
    conn.execute("DELETE FROM workspaces WHERE id = ? AND user_id = ?", (ws_id, user["id"]))
    conn.commit()
    conn.close()
    return {"deleted": ws_id}


# ---------------- 24/7 SCHEDULER & LIVE METRICS SYNC ---------------- #
@app.get("/api/scheduler/status")
async def scheduler_status(user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    return get_scheduler_status(user["id"])


@app.get("/api/scheduler/workflow")
async def scheduler_workflow(
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    return get_system_workflow_status(user["id"], ws_id)


@app.post("/api/scheduler/trigger/{job_key}")
async def scheduler_trigger_node(
    job_key: str,
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    return await trigger_system_node_now(job_key, user["id"], ws_id)


@app.get("/api/bgm/moods")
async def get_bgm_moods(_: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    return {"items": [{"id": k, **v} for k, v in BGM_MOODS.items()]}


@app.get("/api/tts/voices")
async def api_get_tts_voices(user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    settings = get_all_settings(raw=True, user_id=user["id"])
    return await get_tts_voices_catalog(settings)


@app.post("/api/analytics/sync-live")
async def api_sync_live_metrics(
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    return await sync_live_metrics_for_user(user["id"], ws_id)


# ---------------- 3-DAY DUAL-ANALYTICS & HERMES AUTO-SKILL EVOLUTION ---------------- #
class BrandWatchlistInput(BaseModel):
    brands: List[Dict[str, Any]]


@app.get("/api/intelligence/overview")
async def api_intelligence_overview(
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    return get_intelligence_overview(user["id"], ws_id)


class PipelineReorderInput(BaseModel):
    action: str = "top"  # top | up | down


@app.get("/api/intelligence/pipeline")
async def api_intelligence_pipeline(
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    from app.services.content_selector_service import get_script_pipeline_queue

    ws_id = _get_workspace_id(request, user)
    settings = get_all_settings(raw=True, user_id=user["id"])
    return get_script_pipeline_queue(user["id"], ws_id, settings)


@app.post("/api/intelligence/pipeline/{topic_id}/reorder")
async def api_intelligence_pipeline_reorder(
    topic_id: int,
    body: PipelineReorderInput,
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    from app.services.content_selector_service import reorder_pipeline_topic

    ws_id = _get_workspace_id(request, user)
    settings = get_all_settings(raw=True, user_id=user["id"])
    act = body.action if body.action in ("top", "up", "down") else "top"
    res = reorder_pipeline_topic(user["id"], ws_id, topic_id, settings, action=act)
    if not res.get("ok"):
        raise HTTPException(status_code=404, detail=res.get("message", "Could not reorder pipeline item"))
    return res


class PipelineOrderBulkInput(BaseModel):
    ordered_ids: List[int]


class PipelineScriptUpdateInput(BaseModel):
    title: Optional[str] = None
    topic: Optional[str] = None
    hook: Optional[str] = None
    script_beats: Optional[List[str]] = None
    cta_keyword: Optional[str] = None
    language: Optional[str] = None


@app.post("/api/intelligence/pipeline/order")
async def api_intelligence_pipeline_bulk_order(
    body: PipelineOrderBulkInput,
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    from app.services.content_selector_service import set_pipeline_order

    ws_id = _get_workspace_id(request, user)
    settings = get_all_settings(raw=True, user_id=user["id"])
    return set_pipeline_order(user["id"], ws_id, body.ordered_ids, settings)


@app.patch("/api/intelligence/pipeline/{topic_id}")
async def api_intelligence_pipeline_update(
    topic_id: int,
    body: PipelineScriptUpdateInput,
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    from app.services.content_selector_service import update_pipeline_topic

    ws_id = _get_workspace_id(request, user)
    settings = get_all_settings(raw=True, user_id=user["id"])
    res = update_pipeline_topic(
        user["id"],
        ws_id,
        topic_id,
        settings,
        title=body.title,
        topic=body.topic,
        hook=body.hook,
        script_beats=body.script_beats,
        cta_keyword=body.cta_keyword,
        language=body.language,
    )
    if not res.get("ok"):
        raise HTTPException(status_code=404, detail=res.get("message", "Pipeline script not found"))
    return res


@app.delete("/api/intelligence/pipeline/{topic_id}")
async def api_intelligence_pipeline_delete(
    topic_id: int,
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    from app.services.content_selector_service import delete_pipeline_topic

    ws_id = _get_workspace_id(request, user)
    settings = get_all_settings(raw=True, user_id=user["id"])
    res = delete_pipeline_topic(user["id"], ws_id, topic_id, settings)
    if not res.get("ok"):
        raise HTTPException(status_code=404, detail=res.get("message", "Pipeline script not found"))
    return res


@app.post("/api/intelligence/run")
async def api_intelligence_run(
    request: Request,
    background_tasks: BackgroundTasks,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    run_id = create_intelligence_run(user["id"], ws_id)
    background_tasks.add_task(execute_three_day_intelligence, run_id, user["id"], ws_id, True)
    return {"run_id": run_id, "status": "running"}


@app.get("/api/intelligence/runs/{run_id}")
async def api_intelligence_run_status(
    run_id: int,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    row = conn.execute(
        "SELECT * FROM intelligence_runs WHERE id = ? AND user_id = ?",
        (run_id, user["id"]),
    ).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Intelligence run not found")
    d = dict(row)
    try:
        d["steps"] = json.loads(d.pop("steps_json") or "[]")
    except Exception:
        d["steps"] = []
    try:
        d["summary"] = json.loads(d.pop("summary_json") or "{}")
    except Exception:
        d["summary"] = {}
    return d


@app.post("/api/intelligence/brands")
async def api_intelligence_save_brands(
    body: BrandWatchlistInput,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    clean = []
    for idx, b in enumerate(body.brands[:12]):
        handle = str(b.get("handle") or "").strip()
        if not handle:
            continue
        if not handle.startswith("@") and " " not in handle:
            handle = f"@{handle}"
        clean.append(
            {
                "id": str(b.get("id") or f"brand_{idx + 1}_{uuid.uuid4().hex[:4]}"),
                "handle": handle[:80],
                "platform": str(b.get("platform") or "YouTube Shorts")[:40],
                "focus": str(b.get("focus") or "Growing Niche Brand")[:80],
                "enabled": bool(b.get("enabled", True)),
            }
        )
    update_settings({"competitor_brands_json": json.dumps(clean, ensure_ascii=False)}, user_id=user["id"])
    return {"ok": True, "brands": clean}


@app.post("/api/intelligence/evolutions/{evo_id}/rollback")
async def api_intelligence_rollback(
    evo_id: int,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    res = rollback_skill_evolution(user["id"], evo_id)
    if not res.get("ok"):
        raise HTTPException(status_code=404, detail=res.get("message", "Rollback failed"))
    return res


# ---------------- VISUAL BRAND KIT (LOGO UPLOAD & DELETE) ---------------- #
@app.post("/api/brand/logo")
async def upload_brand_logo(
    logo: UploadFile = File(...),
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    raw_bytes = await logo.read()
    if not raw_bytes or len(raw_bytes) > 8 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Logo image must be between 1 KB and 8 MB.")
    try:
        from io import BytesIO
        from PIL import Image

        with Image.open(BytesIO(raw_bytes)) as im:
            rgba = im.convert("RGBA")
            rgba.thumbnail((512, 512))
            brand_dir = MEDIA_DIR / "brand_assets"
            brand_dir.mkdir(parents=True, exist_ok=True)
            fname = f"user_{user['id']}_logo_{uuid.uuid4().hex[:6]}.png"
            out_path = brand_dir / fname
            # Clean older logos for this user
            for old in brand_dir.glob(f"user_{user['id']}_logo_*.png"):
                try:
                    old.unlink()
                except Exception:
                    pass
            rgba.save(out_path, "PNG", optimize=True)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid image file: {str(exc)[:120]}")

    logo_url = f"/media/brand_assets/{fname}"
    update_settings({"brand_logo_path": logo_url}, user_id=user["id"])
    return {"ok": True, "brand_logo_path": logo_url}


@app.delete("/api/brand/logo")
async def delete_brand_logo(user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    brand_dir = MEDIA_DIR / "brand_assets"
    if brand_dir.exists():
        for old in brand_dir.glob(f"user_{user['id']}_logo_*.png"):
            try:
                old.unlink()
            except Exception:
                pass
    update_settings({"brand_logo_path": ""}, user_id=user["id"])
    return {"ok": True, "brand_logo_path": ""}


class BrandAutoScanInput(BaseModel):
    source_type: str = "website"  # "website" | "facebook_page"
    source_url: str = ""
    language: str = "bn"
    seed_topics: bool = True


@app.post("/api/brand/auto-scan")
async def api_brand_auto_scan(
    body: BrandAutoScanInput,
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    try:
        return await scan_and_build_brand_profile(
            user_id=user["id"],
            workspace_id=ws_id,
            source_type=body.source_type,
            source_url=body.source_url,
            language=body.language,
            seed_topics=body.seed_topics,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not scan website/page: {str(exc)[:180]}")


@app.post("/api/brand/reset-blank")
async def api_brand_reset_blank(user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    update_settings(
        {
            "brand_name": "",
            "brand_handle": "@YOURBRAND",
            "brand_slogan": "",
            "brand_website": "",
            "brand_phone": "",
            "brand_email": "",
            "brand_address": "",
            "brand_hashtags": "",
            "customer_pain_points": "",
            "brand_value_promise": "",
        },
        user_id=user["id"],
    )
    return {"ok": True}


# ---------------- N8N-STYLE EXECUTIONS & ERROR LOGS ---------------- #
@app.get("/api/executions")
async def list_executions(
    request: Request,
    status: str = "",
    search: str = "",
    limit: int = 30,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    """Returns n8n-style workflow execution history with per-node visual states & smart error diagnostics."""
    ws_id = _get_workspace_id(request, user)
    conn = get_connection()
    where, params = ["user_id = ?", "workspace_id = ?"], [user["id"], ws_id]
    if status.strip():
        if status == "success":
            where.append("status IN ('ready_for_approval', 'published')")
        elif status == "running":
            where.append("status IN ('queued', 'running')")
        else:
            where.append("status = ?")
            params.append(status.strip())
    if search.strip():
        where.append("(title LIKE ? OR topic LIKE ? OR error_message LIKE ?)")
        q = f"%{search.strip()}%"
        params.extend([q, q, q])
    clause = f"WHERE {' AND '.join(where)}"
    rows = conn.execute(
        f"SELECT * FROM reels {clause} ORDER BY updated_at DESC, id DESC LIMIT ?",
        [*params, max(1, min(100, limit))],
    ).fetchall()
    sched_rows = conn.execute(
        "SELECT * FROM scheduler_runs WHERE user_id = ? OR user_id = 0 ORDER BY id DESC LIMIT 25",
        (user["id"],),
    ).fetchall()
    conn.close()

    executions = []
    for r in rows:
        item = _serialize_reel(r, include_logs=True)
        executions.append(
            {
                "id": item["id"],
                "title": item["title"],
                "topic": item["topic"],
                "style": item["style"],
                "language": item["language"],
                "status": item["status"],
                "progress": item["progress"],
                "current_step": item["current_step"],
                "failed_node": item.get("failed_node", ""),
                "error_message": item.get("error_message", ""),
                "error_diagnosis": item.get("error_diagnosis"),
                "total_duration_ms": item.get("total_duration_ms", 0),
                "nodes": item.get("execution_nodes", []),
                "logs": item.get("logs", []),
                "created_at": item["created_at"],
                "updated_at": item["updated_at"],
            }
        )

    return {
        "items": executions,
        "scheduler_runs": [dict(sr) for sr in sched_rows],
        "summary": {
            "total": len(executions),
            "success": sum(1 for e in executions if e["status"] in ("ready_for_approval", "published")),
            "failed": sum(1 for e in executions if e["status"] == "failed"),
            "running": sum(1 for e in executions if e["status"] in ("queued", "running")),
        },
    }


# ---------------- STUDIO HEALTH (APPROVED USERS ONLY) ---------------- #
@app.get("/api/health")
async def health(request: Request, user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    settings = get_all_settings(raw=True, user_id=user["id"])
    ws_id = _get_workspace_id(request, user)
    provider, _, model = resolve_active_llm(settings)
    ffmpeg_ok = bool(shutil.which("ffmpeg"))
    conn = get_connection()
    stats = {
        "total_reels": conn.execute("SELECT COUNT(*) FROM reels WHERE user_id = ? AND workspace_id = ?", (user["id"], ws_id)).fetchone()[0],
        "ready_approval": conn.execute("SELECT COUNT(*) FROM reels WHERE user_id = ? AND workspace_id = ? AND status = 'ready_for_approval'", (user["id"], ws_id)).fetchone()[0],
        "published_reels": conn.execute("SELECT COUNT(*) FROM reels WHERE user_id = ? AND workspace_id = ? AND status = 'published'", (user["id"], ws_id)).fetchone()[0],
        "hooks_count": conn.execute("SELECT COUNT(*) FROM hook_bank WHERE user_id = ? AND workspace_id = ?", (user["id"], ws_id)).fetchone()[0],
        "topics_pending": conn.execute("SELECT COUNT(*) FROM content_map WHERE user_id = ? AND workspace_id = ? AND status = 'not_yet'", (user["id"], ws_id)).fetchone()[0],
        "lessons_count": conn.execute("SELECT COUNT(*) FROM lessons WHERE user_id = ? AND workspace_id = ?", (user["id"], ws_id)).fetchone()[0],
        "total_views": conn.execute("SELECT COALESCE(SUM(views), 0) FROM reels WHERE user_id = ? AND workspace_id = ?", (user["id"], ws_id)).fetchone()[0],
        "pending_users": (
            conn.execute("SELECT COUNT(*) FROM users WHERE status = 'pending'").fetchone()[0]
            if user["role"] == "admin"
            else 0
        ),
    }
    conn.close()

    configured_keys = [
        k
        for k in (
            "anthropic_api_key",
            "gemini_api_key",
            "openai_api_key",
            "elevenlabs_api_key",
            "telegram_bot_token",
            "youtube_api_key",
            "youtube_refresh_token",
            "upload_post_api_key",
            "custom_webhook_url",
            "postiz_api_key",
            "meta_access_token",
            "facebook_page_access_token",
            "tiktok_access_token",
            "manychat_api_key",
        )
        if settings.get(k, "").strip()
    ]

    # Include dynamic non-legacy AI credentials in configured_api_count & configured_apis
    dyn_creds = get_dynamic_credentials(settings, mask_keys=False)
    for dc in dyn_creds:
        if not dc.get("is_legacy") and dc.get("enabled") and dc.get("configured"):
            tag = f"dynamic_{dc['provider_type']}"
            if tag not in configured_keys:
                configured_keys.append(tag)

    return {
        "status": "online",
        "ffmpeg_available": ffmpeg_ok,
        "active_llm": {"provider": provider, "model": model},
        "agent_models": resolve_agent_model_map(settings),
        "tts_provider": settings.get("tts_provider", "edge_tts"),
        "image_provider": settings.get("image_provider", "motion_cards"),
        "configured_api_count": len(configured_keys),
        "configured_apis": configured_keys,
        "stats": stats,
    }


# ---------------- DYNAMIC AI CREDENTIALS VAULT (n8n-STYLE) ---------------- #
class DynamicCredentialInput(BaseModel):
    id: Optional[str] = None
    name: str
    provider_type: str
    api_key: str = ""
    base_url: str = ""
    voice_id: str = ""
    default_model: str = ""
    image_model: str = ""
    voice_model: str = ""
    enabled_capabilities: Optional[List[str]] = None
    enabled: bool = True
    skip_verify: bool = False


@app.get("/api/ai-credentials/live-models")
async def get_provider_live_models(
    provider_type: str = "openrouter",
    cred_id: str = "",
    base_url: str = "",
    force: bool = False,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    """Fetches the live full model catalog (e.g. 460+ OpenRouter text/image/audio models) for searchable UI selection."""
    from app.services.ai_vault_service import fetch_live_provider_models

    settings = get_all_settings(raw=True, user_id=user["id"])
    creds = get_dynamic_credentials(settings, mask_keys=False)
    match = None
    if cred_id:
        match = next((c for c in creds if c["id"] == cred_id), None)
    if not match:
        match = next((c for c in creds if c["provider_type"] == provider_type and c.get("api_key")), None)
    api_key = match["api_key"] if match else ""
    eff_base = (base_url or (match.get("base_url") if match else "") or "").strip()
    return await fetch_live_provider_models(provider_type, api_key=api_key, base_url=eff_base, force_refresh=force)


@app.get("/api/ai-credentials")
async def list_ai_credentials(user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    from app.services.ai_vault_service import get_capability_priorities

    settings = get_all_settings(raw=True, user_id=user["id"])
    return {
        "credentials": get_dynamic_credentials(settings, mask_keys=True),
        "catalog": PROVIDER_CATALOG,
        "routing": get_agent_routing(settings),
        "priorities": get_capability_priorities(settings),
        "agent_models": resolve_agent_model_map(settings),
    }


@app.post("/api/ai-credentials/test")
async def test_ai_credential(
    body: DynamicCredentialInput,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    settings = get_all_settings(raw=True, user_id=user["id"])
    key = (body.api_key or "").strip()
    base_url = (body.base_url or "").strip()
    if (not key or "••" in key) and body.id:
        existing = next((c for c in get_dynamic_credentials(settings, mask_keys=False) if c["id"] == body.id), None)
        if existing:
            key = existing["api_key"]
            if not base_url:
                base_url = existing.get("base_url", "")
    return await verify_dynamic_credential(
        {
            "provider_type": body.provider_type,
            "api_key": key,
            "base_url": base_url,
            "default_model": body.default_model,
        }
    )


@app.post("/api/ai-credentials")
async def save_ai_credential(
    body: DynamicCredentialInput,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ptype = (body.provider_type or "").strip().lower()
    if ptype not in PROVIDER_CATALOG:
        raise HTTPException(status_code=400, detail=f"Unknown provider type: {ptype}")

    settings = get_all_settings(raw=True, user_id=user["id"])
    all_existing = get_dynamic_credentials(settings, mask_keys=False)
    existing_match = next((c for c in all_existing if body.id and c["id"] == body.id), None)

    api_key = (body.api_key or "").strip()
    if (not api_key or "••" in api_key) and existing_match:
        api_key = existing_match["api_key"]

    base_url = (body.base_url or "").strip() or PROVIDER_CATALOG[ptype].get("default_base_url", "")

    if PROVIDER_CATALOG[ptype]["requires_key"] and not api_key:
        raise HTTPException(status_code=400, detail=f"API key is required for {PROVIDER_CATALOG[ptype]['name']}.")

    # Strict live verification against provider API before saving (unless editing metadata without changing key)
    if not body.skip_verify:
        check = await verify_dynamic_credential(
            {
                "provider_type": ptype,
                "api_key": api_key,
                "base_url": base_url,
                "default_model": body.default_model,
            }
        )
        if not check.get("ok"):
            raise HTTPException(status_code=400, detail=check.get("message") or "Credential verification failed.")

    # If editing a legacy key slot, update the legacy key directly so legacy & dynamic views stay 100% synced
    legacy_slot = next((row for row in LEGACY_KEY_MAP if body.id and row[0] == body.id), None)
    if legacy_slot:
        _, leg_ptype, _, setting_key = legacy_slot
        updates: Dict[str, str] = {setting_key: api_key}
        if leg_ptype == "elevenlabs" and body.voice_id.strip():
            updates["elevenlabs_voice_id"] = body.voice_id.strip()
        if leg_ptype == "gemini" and body.default_model.strip():
            updates["gemini_model"] = body.default_model.strip()
        elif leg_ptype == "claude" and body.default_model.strip():
            updates["claude_model"] = body.default_model.strip()
        elif leg_ptype == "openai" and body.default_model.strip():
            updates["openai_model"] = body.default_model.strip()
        update_settings(updates, user_id=user["id"])
    else:
        try:
            raw_list = json.loads(settings.get("ai_credentials_json") or "[]")
            if not isinstance(raw_list, list):
                raw_list = []
        except Exception:
            raw_list = []

        cred_id = body.id or f"cred_{ptype}_{uuid.uuid4().hex[:6]}"
        supported_caps = list(PROVIDER_CATALOG[ptype]["capabilities"])
        chosen_caps = (
            [c for c in body.enabled_capabilities if c in supported_caps]
            if body.enabled_capabilities
            else supported_caps
        ) or supported_caps
        record = {
            "id": cred_id,
            "name": (body.name or PROVIDER_CATALOG[ptype]["name"]).strip(),
            "provider_type": ptype,
            "api_key": api_key,
            "base_url": base_url,
            "voice_id": (body.voice_id or "").strip(),
            "default_model": (body.default_model or "").strip(),
            "image_model": (body.image_model or "").strip(),
            "voice_model": (body.voice_model or "").strip(),
            "enabled_capabilities": chosen_caps,
            "enabled": bool(body.enabled),
            "status": "verified",
            "last_verified_at": utc_iso(),
        }
        replaced = False
        for i, item in enumerate(raw_list):
            if isinstance(item, dict) and item.get("id") == cred_id:
                raw_list[i] = record
                replaced = True
                break
        if not replaced:
            raw_list.append(record)
        save_patch: Dict[str, str] = {"ai_credentials_json": json.dumps(raw_list, ensure_ascii=False)}
        # Auto-promote legacy engine switches when a user connects Gemini/OpenAI/ElevenLabs so it works immediately!
        if ptype == "gemini" and (settings.get("image_provider") or "motion_cards") == "motion_cards":
            save_patch["image_provider"] = "gemini_imagen"
        elif ptype == "openai" and (settings.get("image_provider") or "motion_cards") == "motion_cards":
            save_patch["image_provider"] = "openai_image"
        if ptype == "elevenlabs" and (settings.get("tts_provider") or "edge_tts") == "edge_tts":
            save_patch["tts_provider"] = "elevenlabs"
        update_settings(save_patch, user_id=user["id"])

    fresh = get_all_settings(raw=True, user_id=user["id"])
    return {
        "ok": True,
        "credentials": get_dynamic_credentials(fresh, mask_keys=True),
        "agent_models": resolve_agent_model_map(fresh),
    }


class CredentialToggleRequest(BaseModel):
    enabled: bool


class CredentialPriorityRequest(BaseModel):
    ordered_ids: List[str]
    capability: Optional[str] = None


@app.patch("/api/ai-credentials/{cred_id}/toggle")
async def toggle_ai_credential(
    cred_id: str,
    body: CredentialToggleRequest,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    """Pause / Resume any AI credential (dynamic or legacy) without deleting its saved API key."""
    settings = get_all_settings(raw=True, user_id=user["id"])
    legacy_slot = next((row for row in LEGACY_KEY_MAP if row[0] == cred_id), None)
    if legacy_slot:
        try:
            dl = json.loads(settings.get("disabled_legacy_creds_json") or "[]")
            if not isinstance(dl, list):
                dl = []
        except Exception:
            dl = []
        dl_set = {str(x) for x in dl}
        if body.enabled:
            dl_set.discard(cred_id)
        else:
            dl_set.add(cred_id)
        update_settings({"disabled_legacy_creds_json": json.dumps(sorted(dl_set))}, user_id=user["id"])
    else:
        try:
            raw_list = json.loads(settings.get("ai_credentials_json") or "[]")
            if not isinstance(raw_list, list):
                raw_list = []
        except Exception:
            raw_list = []
        found = False
        for item in raw_list:
            if isinstance(item, dict) and str(item.get("id") or "") == cred_id:
                item["enabled"] = bool(body.enabled)
                found = True
                break
        if not found:
            raise HTTPException(status_code=404, detail="Credential not found")
        update_settings({"ai_credentials_json": json.dumps(raw_list, ensure_ascii=False)}, user_id=user["id"])

    fresh = get_all_settings(raw=True, user_id=user["id"])
    return {
        "ok": True,
        "enabled": bool(body.enabled),
        "credentials": get_dynamic_credentials(fresh, mask_keys=True),
        "agent_models": resolve_agent_model_map(fresh),
    }


@app.post("/api/ai-credentials/priority")
async def save_ai_credential_priority(
    body: CredentialPriorityRequest,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    """Saves exact execution priority order (#1 -> #2 -> #3) globally OR independently per capability (text/image/voice)."""
    from app.services.ai_vault_service import get_capability_priorities

    settings = get_all_settings(raw=True, user_id=user["id"])
    clean_ids = [str(x).strip() for x in (body.ordered_ids or []) if str(x).strip()]
    cap = (body.capability or "").strip().lower()
    if cap in ("text", "image", "voice"):
        cur = get_capability_priorities(settings)
        cur[cap] = clean_ids
        update_settings({"ai_priority_by_cap_json": json.dumps(cur)}, user_id=user["id"])
    else:
        update_settings({"ai_priority_order_json": json.dumps(clean_ids)}, user_id=user["id"])
    fresh = get_all_settings(raw=True, user_id=user["id"])
    return {
        "ok": True,
        "credentials": get_dynamic_credentials(fresh, mask_keys=True),
        "priorities": get_capability_priorities(fresh),
        "agent_models": resolve_agent_model_map(fresh),
    }


@app.delete("/api/ai-credentials/{cred_id}")
async def delete_ai_credential(
    cred_id: str,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    settings = get_all_settings(raw=True, user_id=user["id"])
    legacy_slot = next((row for row in LEGACY_KEY_MAP if row[0] == cred_id), None)
    if legacy_slot:
        update_settings({legacy_slot[3]: ""}, user_id=user["id"])
    else:
        try:
            raw_list = json.loads(settings.get("ai_credentials_json") or "[]")
            if not isinstance(raw_list, list):
                raw_list = []
        except Exception:
            raw_list = []
        raw_list = [c for c in raw_list if not (isinstance(c, dict) and c.get("id") == cred_id)]
        update_settings({"ai_credentials_json": json.dumps(raw_list, ensure_ascii=False)}, user_id=user["id"])

    fresh = get_all_settings(raw=True, user_id=user["id"])
    return {
        "ok": True,
        "credentials": get_dynamic_credentials(fresh, mask_keys=True),
        "agent_models": resolve_agent_model_map(fresh),
    }


# ---------------- SETTINGS / API VAULT (PER-USER CONFIGURABLE) ---------------- #
@app.get("/api/settings")
async def get_settings(user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    return get_all_settings(raw=False, user_id=user["id"])


PROVIDER_CREDENTIAL_KEYS: Dict[str, List[str]] = {
    "claude": ["anthropic_api_key"],
    "gemini": ["gemini_api_key"],
    "openai": ["openai_api_key"],
    "elevenlabs": ["elevenlabs_api_key"],
    "telegram": ["telegram_bot_token", "telegram_chat_id"],
    "youtube": ["youtube_api_key"],
    "facebook": ["facebook_page_id", "facebook_page_access_token"],
    "instagram": ["meta_ig_account_id", "meta_access_token"],
    "tiktok": ["tiktok_access_token"],
    "postiz": ["postiz_api_key", "postiz_endpoint"],
    "upload_post": ["upload_post_api_key", "upload_post_user"],
    "webhook": ["custom_webhook_url"],
    "manychat": ["manychat_api_key"],
}


async def _run_provider_test(provider: str, settings: Dict[str, str]) -> Dict[str, Any]:
    p = provider.lower()
    if p in ("claude", "gemini", "openai"):
        return await test_llm_provider(p, settings)
    if p == "elevenlabs":
        return await test_elevenlabs_connection(settings)
    if p == "telegram":
        return await test_telegram_connection(settings)
    if p == "youtube":
        return await test_youtube_connection(settings)
    if p == "youtube_oauth":
        return await test_youtube_oauth_connection(settings)
    if p == "facebook":
        return await test_facebook_connection(settings)
    if p == "instagram":
        return await test_instagram_connection(settings)
    if p == "tiktok":
        return await test_tiktok_connection(settings)
    if p == "postiz":
        return await test_postiz_connection(settings)
    if p == "upload_post":
        return await test_upload_post_connection(settings)
    if p == "webhook":
        return await test_webhook_connection(settings)
    if p == "manychat":
        return await test_manychat_connection(settings)
    return {"ok": False, "message": f"Test not supported for '{p}'."}


@app.put("/api/settings")
async def put_settings(
    req: SettingsUpdateRequest,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    existing = get_all_settings(raw=True, user_id=user["id"])
    candidate = dict(existing)
    changed_keys: set[str] = set()

    for k, v in req.updates.items():
        if k not in DEFAULT_SETTINGS:
            continue
        is_secret = bool(DEFAULT_SETTINGS[k]["secret"])
        if is_secret and "•" in v:
            continue
        clean_v = v.strip()
        if clean_v != existing.get(k, "").strip():
            candidate[k] = clean_v
            changed_keys.add(k)

    # Strictly live-verify any newly entered or modified non-empty credentials BEFORE saving!
    # (Clearing a credential to "" to disconnect is always allowed.)
    providers_to_verify: List[str] = []
    for prov, keys in PROVIDER_CREDENTIAL_KEYS.items():
        if not any(k in changed_keys for k in keys):
            continue
        # Only verify if at least one credential key for this provider is now non-empty
        primary_keys = [k for k in keys if k != "postiz_endpoint"]
        if any(candidate.get(k, "").strip() for k in primary_keys):
            providers_to_verify.append(prov)

    failures: List[str] = []
    for prov in providers_to_verify:
        res = await _run_provider_test(prov, candidate)
        if not res.get("ok"):
            failures.append(f"{prov.upper()}: {res.get('message', 'Invalid credentials')}")

    if failures:
        raise HTTPException(
            status_code=400,
            detail="Invalid credentials rejected — " + " | ".join(failures),
        )

    return update_settings(req.updates, user_id=user["id"])


@app.post("/api/settings/reset-defaults")
async def reset_settings_defaults(user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    return reset_user_recommended_settings(user["id"], preserve_secrets=True)


@app.post("/api/settings/test")
async def test_connection(
    req: TestConnectionRequest,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    settings = get_all_settings(raw=True, user_id=user["id"])
    clean_overrides: Dict[str, str] = {}
    for k, v in (req.overrides or {}).items():
        if k in DEFAULT_SETTINGS and not (bool(DEFAULT_SETTINGS[k]["secret"]) and "•" in v):
            clean_overrides[k] = v.strip()
            settings[k] = v.strip()

    res = await _run_provider_test(req.provider, settings)
    # Only persist the tested provider's credentials if live verification SUCCEEDED
    if res.get("ok") and clean_overrides:
        allowed_keys = set(PROVIDER_CREDENTIAL_KEYS.get(req.provider.lower(), []))
        to_save = {k: v for k, v in clean_overrides.items() if k in allowed_keys}
        if to_save:
            update_settings(to_save, user_id=user["id"])
    return res


@app.post("/api/telegram/sync")
async def telegram_sync(user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    settings = get_all_settings(raw=True, user_id=user["id"])
    return await sync_telegram_inbox(settings, user["id"])


@app.post("/api/telegram/send-daily-report")
async def telegram_send_daily_report(user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    """Sends today's Publishing Status Digest (All Live / Partial / Failed + 1-Tap Retry button) to Telegram."""
    settings = get_all_settings(raw=True, user_id=user["id"])
    return await send_daily_publish_digest(settings, user["id"])


@app.post("/api/telegram/webhook/{user_id}/{sig}")
async def telegram_realtime_webhook(user_id: int, sig: str, request: Request) -> Dict[str, Any]:
    """
    Instant (<300ms) Telegram Bot Webhook receiver on live HTTPS servers!
    Processes Approve/Decline, Retry Failed, Skip, and Direct Phone Video Uploads in real time.
    """
    import hmac as _hmac

    expected = make_telegram_webhook_sig(user_id)
    if not _hmac.compare_digest(sig, expected):
        raise HTTPException(403, "Invalid Telegram webhook signature")
    try:
        upd = await request.json()
    except Exception:
        return {"ok": True}
    settings = get_all_settings(raw=True, user_id=user_id)
    if not settings.get("telegram_bot_token", "").strip():
        return {"ok": True}
    async with httpx.AsyncClient(timeout=45) as client:
        await process_telegram_update(upd, settings, user_id, client)
    return {"ok": True}


# ---------------- 1-CLICK SOCIAL OAUTH (YOUTUBE, FACEBOOK + IG PAGE PICKER, TIKTOK) ---------------- #
def _build_public_origin(request: Request) -> str:
    proto = (request.headers.get("x-forwarded-proto") or request.url.scheme or "http").split(",")[0].strip()
    host = (request.headers.get("x-forwarded-host") or request.headers.get("host") or request.url.netloc).split(",")[0].strip()
    return f"{proto}://{host}"


@app.get("/api/oauth/status")
async def oauth_platform_status(
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    origin = _build_public_origin(request)
    yt = get_platform_oauth_config("youtube", user["id"])
    meta = get_platform_oauth_config("meta", user["id"])
    ig = get_platform_oauth_config("instagram", user["id"])
    tt = get_platform_oauth_config("tiktok", user["id"])
    return {
        "youtube": {
            "app_ready": bool(yt["client_id"] and yt["client_secret"]),
            "redirect_uri": f"{origin}/api/oauth/youtube/callback",
        },
        "meta": {
            "app_ready": bool(meta["client_id"] and meta["client_secret"]),
            "redirect_uri": f"{origin}/api/oauth/meta/callback",
        },
        "instagram": {
            "app_ready": bool(ig["client_id"] and ig["client_secret"]),
            "redirect_uri": f"{origin}/api/oauth/instagram/callback",
        },
        "tiktok": {
            "app_ready": bool(tt["client_id"] and tt["client_secret"]),
            "redirect_uri": f"{origin}/api/oauth/tiktok/callback",
        },
    }


def _pack_oauth_state(redirect_uri: str, app_id: str, ws_id: int) -> str:
    return f"{redirect_uri}||{app_id or ''}||{ws_id or 0}"


def _unpack_oauth_state(raw: str, fallback_uri: str) -> tuple:
    parts = str(raw or "").split("||")
    r_uri = parts[0] if parts and parts[0].startswith("http") else fallback_uri
    app_id = parts[1] if len(parts) > 1 else ""
    try:
        ws_id = int(parts[2]) if len(parts) > 2 and parts[2].isdigit() else 0
    except Exception:
        ws_id = 0
    return r_uri, app_id, (ws_id or None)


@app.post("/api/oauth/youtube/start")
async def youtube_oauth_start(
    request: Request,
    payload: Dict[str, str],
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    settings = get_all_settings(raw=True, user_id=user["id"])
    req_app_id = (payload.get("oauth_app_id") or "").strip()
    app_label = (payload.get("app_label") or "").strip()
    cfg = get_platform_oauth_config("youtube", user["id"])
    saved_app = resolve_oauth_app(settings, "youtube", req_app_id)

    cid = (payload.get("youtube_client_id") or (saved_app["client_id"] if saved_app else cfg["client_id"])).strip()
    csec_in = (payload.get("youtube_client_secret") or "").strip()
    fallback_sec = saved_app["client_secret"] if saved_app else cfg["client_secret"]
    csec = fallback_sec if ("•" in csec_in or not csec_in) else csec_in
    redirect_uri = f"{_build_public_origin(request)}/api/oauth/youtube/callback"

    if not cid or not csec:
        return {"needs_app_setup": True, "provider": "youtube", "redirect_uri": redirect_uri}

    used_app = upsert_oauth_app(user["id"], "youtube", app_label or (saved_app["label"] if saved_app and saved_app["client_id"] == cid else "Google OAuth App"), cid, csec)
    if user.get("role") == "admin" and not cfg["client_id"]:
        update_settings({"youtube_client_id": cid, "youtube_client_secret": csec}, user_id=None)

    state = create_access_token(user["id"], _pack_oauth_state(redirect_uri, used_app["id"], ws_id), "yt_oauth")
    params = urlencode(
        {
            "client_id": cid,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly",
            "access_type": "offline",
            "prompt": "consent",
            "include_granted_scopes": "true",
            "state": state,
        }
    )
    return {
        "needs_app_setup": False,
        "auth_url": f"https://accounts.google.com/o/oauth2/v2/auth?{params}",
        "redirect_uri": redirect_uri,
    }


@app.get("/api/oauth/youtube/callback")
async def youtube_oauth_callback(
    request: Request,
    code: str = "",
    state: str = "",
    error: str = "",
):
    if error:
        return RedirectResponse(url=f"/?tab=settings&yt_oauth=error&msg={quote(error[:120])}")

    payload = decode_access_token(state) if state else None
    if not payload or payload.get("role") != "yt_oauth" or not code:
        return RedirectResponse(url="/?tab=settings&yt_oauth=error&msg=Invalid+or+expired+OAuth+state")

    uid = int(payload["uid"])
    redirect_uri, req_app_id, ws_id = _unpack_oauth_state(
        str(payload.get("email") or ""), f"{_build_public_origin(request)}/api/oauth/youtube/callback"
    )
    settings = get_all_settings(raw=True, user_id=uid)
    saved_app = resolve_oauth_app(settings, "youtube", req_app_id)
    cfg = get_platform_oauth_config("youtube", uid)
    cid = saved_app["client_id"] if saved_app else cfg["client_id"]
    csec = saved_app["client_secret"] if saved_app else cfg["client_secret"]

    try:
        async with httpx.AsyncClient(timeout=20) as client:
            tok_r = await client.post(
                "https://oauth2.googleapis.com/token",
                data={
                    "code": code,
                    "client_id": cid,
                    "client_secret": csec,
                    "redirect_uri": redirect_uri,
                    "grant_type": "authorization_code",
                },
            )
            tok_data = tok_r.json()
            if tok_r.status_code != 200 or not tok_data.get("access_token"):
                err = tok_data.get("error_description") or tok_data.get("error") or f"HTTP {tok_r.status_code}"
                return RedirectResponse(url=f"/?tab=settings&yt_oauth=error&msg={quote(str(err)[:140])}")

            refresh_token = (tok_data.get("refresh_token") or settings.get("youtube_refresh_token") or "").strip()
            if not refresh_token:
                return RedirectResponse(
                    url="/?tab=settings&yt_oauth=error&msg=Google+did+not+return+refresh+token.+Try+connecting+again."
                )

            ch_title = "YouTube Channel"
            ch_id = ""
            ch_avatar = ""
            ch_r = await client.get(
                "https://www.googleapis.com/youtube/v3/channels",
                params={"part": "snippet", "mine": "true"},
                headers={"Authorization": f"Bearer {tok_data['access_token']}"},
            )
            if ch_r.status_code == 200:
                items = ch_r.json().get("items") or []
                if items:
                    ch_id = str(items[0].get("id") or "")
                    sn_yt = items[0].get("snippet") or {}
                    ch_title = sn_yt.get("title") or ch_title
                    ch_avatar = ((sn_yt.get("thumbnails") or {}).get("default") or {}).get("url") or ""

            yt_creds = {
                "youtube_client_id": cid,
                "youtube_client_secret": csec,
                "youtube_refresh_token": refresh_token,
                "youtube_channel_title": ch_title,
            }
            update_settings(yt_creds, user_id=uid)
            upsert_social_account(uid, "youtube", ch_id or ch_title, ch_title, yt_creds, workspace_id=ws_id, auto_assign=bool(ws_id), avatar=ch_avatar)
            return RedirectResponse(url=f"/?tab=settings&yt_oauth=ok&channel={quote(ch_title)}")
    except Exception as exc:
        return RedirectResponse(url=f"/?tab=settings&yt_oauth=error&msg={quote(str(exc)[:140])}")


# ---------------- META (FACEBOOK + INSTAGRAM) 1-CLICK OAUTH + PAGE PICKER ---------------- #
@app.post("/api/oauth/meta/start")
async def meta_oauth_start(
    request: Request,
    payload: Dict[str, str],
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    settings = get_all_settings(raw=True, user_id=user["id"])
    req_app_id = (payload.get("oauth_app_id") or "").strip()
    app_label = (payload.get("app_label") or "").strip()
    cfg = get_platform_oauth_config("meta", user["id"])
    saved_app = resolve_oauth_app(settings, "meta", req_app_id)

    app_id = (payload.get("meta_app_id") or (saved_app["client_id"] if saved_app else cfg["client_id"])).strip()
    sec_in = (payload.get("meta_app_secret") or "").strip()
    fallback_sec = saved_app["client_secret"] if saved_app else cfg["client_secret"]
    app_sec = fallback_sec if ("•" in sec_in or not sec_in) else sec_in
    redirect_uri = f"{_build_public_origin(request)}/api/oauth/meta/callback"

    if not app_id or not app_sec:
        return {"needs_app_setup": True, "provider": "meta", "redirect_uri": redirect_uri}

    used_app = upsert_oauth_app(user["id"], "meta", app_label or (saved_app["label"] if saved_app and saved_app["client_id"] == app_id else "Meta App"), app_id, app_sec)
    if user.get("role") == "admin" and not cfg["client_id"]:
        update_settings({"meta_app_id": app_id, "meta_app_secret": app_sec}, user_id=None)

    state = create_access_token(user["id"], _pack_oauth_state(redirect_uri, used_app["id"], ws_id), "meta_oauth")
    params = urlencode(
        {
            "client_id": app_id,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": "pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic,instagram_content_publish",
            "state": state,
        }
    )
    return {
        "needs_app_setup": False,
        "auth_url": f"https://www.facebook.com/v20.0/dialog/oauth?{params}",
        "redirect_uri": redirect_uri,
    }


@app.get("/api/oauth/meta/callback")
async def meta_oauth_callback(
    request: Request,
    code: str = "",
    state: str = "",
    error_message: str = "",
):
    if error_message:
        return RedirectResponse(url=f"/?tab=settings&meta_oauth=error&msg={quote(error_message[:120])}")

    payload = decode_access_token(state) if state else None
    if not payload or payload.get("role") != "meta_oauth" or not code:
        return RedirectResponse(url="/?tab=settings&meta_oauth=error&msg=Invalid+or+expired+Meta+OAuth+state")

    uid = int(payload["uid"])
    redirect_uri, req_app_id, ws_id = _unpack_oauth_state(
        str(payload.get("email") or ""), f"{_build_public_origin(request)}/api/oauth/meta/callback"
    )
    settings = get_all_settings(raw=True, user_id=uid)
    saved_app = resolve_oauth_app(settings, "meta", req_app_id)
    cfg = get_platform_oauth_config("meta", uid)
    app_id = saved_app["client_id"] if saved_app else cfg["client_id"]
    app_sec = saved_app["client_secret"] if saved_app else cfg["client_secret"]

    try:
        async with httpx.AsyncClient(timeout=20) as client:
            t1 = await client.get(
                "https://graph.facebook.com/v20.0/oauth/access_token",
                params={"client_id": app_id, "client_secret": app_sec, "redirect_uri": redirect_uri, "code": code},
            )
            d1 = t1.json()
            if t1.status_code != 200 or not d1.get("access_token"):
                err = d1.get("error", {}).get("message", f"HTTP {t1.status_code}")
                return RedirectResponse(url=f"/?tab=settings&meta_oauth=error&msg={quote(str(err)[:140])}")

            user_tok = d1["access_token"]
            t2 = await client.get(
                "https://graph.facebook.com/v20.0/oauth/access_token",
                params={
                    "grant_type": "fb_exchange_token",
                    "client_id": app_id,
                    "client_secret": app_sec,
                    "fb_exchange_token": user_tok,
                },
            )
            if t2.status_code == 200 and t2.json().get("access_token"):
                user_tok = t2.json()["access_token"]

            pages_r = await client.get(
                "https://graph.facebook.com/v20.0/me/accounts",
                params={
                    "fields": "id,name,category,picture{url},access_token,instagram_business_account{id,username,profile_picture_url}",
                    "access_token": user_tok,
                },
            )
            pages = (pages_r.json().get("data") or []) if pages_r.status_code == 200 else []
            if not pages:
                return RedirectResponse(
                    url="/?tab=settings&meta_oauth=error&msg=No+Facebook+Page+found+on+this+account."
                )

            cached_pages = []
            for pg in pages:
                ig = pg.get("instagram_business_account") or {}
                cached_pages.append(
                    {
                        "id": str(pg.get("id") or ""),
                        "name": str(pg.get("name") or "Facebook Page"),
                        "category": str(pg.get("category") or ""),
                        "picture": (pg.get("picture") or {}).get("data", {}).get("url", ""),
                        "access_token": str(pg.get("access_token") or ""),
                        "ig_id": str(ig.get("id") or ""),
                        "ig_username": str(ig.get("username") or ""),
                        "ig_picture": str(ig.get("profile_picture_url") or ""),
                    }
                )

            # Save ALL discovered Facebook Pages (and linked IG) into the Global Social Pool so every brand can pick its own!
            for pg_c in cached_pages:
                if pg_c["id"] and pg_c["access_token"]:
                    upsert_social_account(
                        uid,
                        "facebook",
                        pg_c["id"],
                        pg_c["name"],
                        {
                            "facebook_page_id": pg_c["id"],
                            "facebook_page_name": pg_c["name"],
                            "facebook_page_access_token": pg_c["access_token"],
                        },
                        auto_assign=False,
                        avatar=pg_c.get("picture") or "",
                    )
                    if pg_c["ig_id"]:
                        ig_lbl = f"@{pg_c['ig_username']}" if pg_c["ig_username"] else f"IG {pg_c['ig_id']}"
                        upsert_social_account(
                            uid,
                            "instagram",
                            pg_c["ig_id"],
                            ig_lbl,
                            {
                                "meta_ig_account_id": pg_c["ig_id"],
                                "instagram_username": pg_c["ig_username"] or pg_c["ig_id"],
                                "meta_access_token": pg_c["access_token"],
                                "instagram_auth_type": "fb_login",
                            },
                            auto_assign=False,
                            avatar=pg_c.get("ig_picture") or pg_c.get("picture") or "",
                        )

            # Save full list for Page Picker modal & auto-activate if only 1 page exists
            updates: Dict[str, str] = {"meta_pages_cache_json": json.dumps(cached_pages, ensure_ascii=False)}
            if len(cached_pages) == 1:
                p0 = cached_pages[0]
                updates["facebook_page_id"] = p0["id"]
                updates["facebook_page_name"] = p0["name"]
                updates["facebook_page_access_token"] = p0["access_token"]
                upsert_social_account(
                    uid,
                    "facebook",
                    p0["id"],
                    p0["name"],
                    {
                        "facebook_page_id": p0["id"],
                        "facebook_page_name": p0["name"],
                        "facebook_page_access_token": p0["access_token"],
                    },
                    workspace_id=ws_id,
                    auto_assign=bool(ws_id),
                )
                if p0["ig_id"]:
                    updates["meta_ig_account_id"] = p0["ig_id"]
                    updates["instagram_username"] = p0["ig_username"]
                    updates["meta_access_token"] = p0["access_token"]
                    upsert_social_account(
                        uid,
                        "instagram",
                        p0["ig_id"],
                        f"@{p0['ig_username']}" if p0["ig_username"] else f"IG {p0['ig_id']}",
                        {
                            "meta_ig_account_id": p0["ig_id"],
                            "instagram_username": p0["ig_username"] or p0["ig_id"],
                            "meta_access_token": p0["access_token"],
                            "instagram_auth_type": "fb_login",
                        },
                        workspace_id=ws_id,
                        auto_assign=bool(ws_id),
                    )
                update_settings(updates, user_id=uid)
                summary = f"FB: {p0['name']}" + (f" + IG: @{p0['ig_username']}" if p0["ig_username"] else "")
                return RedirectResponse(url=f"/?tab=settings&meta_oauth=ok&summary={quote(summary)}")

            update_settings(updates, user_id=uid)
            return RedirectResponse(url="/?tab=settings&meta_pick=1")
    except Exception as exc:
        return RedirectResponse(url=f"/?tab=settings&meta_oauth=error&msg={quote(str(exc)[:140])}")


@app.get("/api/oauth/meta/pages")
async def meta_list_available_pages(user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    """Returns discovered Facebook Pages & linked Instagram accounts for the Page Picker modal (tokens stripped)."""
    settings = get_all_settings(raw=True, user_id=user["id"])
    try:
        raw_pages = json.loads(settings.get("meta_pages_cache_json") or "[]")
    except Exception:
        raw_pages = []
    safe_pages = [
        {
            "id": p.get("id", ""),
            "name": p.get("name", ""),
            "category": p.get("category", ""),
            "picture": p.get("picture", ""),
            "ig_id": p.get("ig_id", ""),
            "ig_username": p.get("ig_username", ""),
            "ig_picture": p.get("ig_picture", ""),
        }
        for p in raw_pages
    ]
    return {
        "items": safe_pages,
        "selected_page_id": settings.get("facebook_page_id", ""),
        "selected_ig_id": settings.get("meta_ig_account_id", ""),
    }


@app.post("/api/oauth/meta/select-page")
async def meta_select_page(
    request: Request,
    payload: Dict[str, str],
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    """Selects a Facebook Page (and its linked Instagram Business account) from the cached Meta login list."""
    ws_id = _get_workspace_id(request, user)
    page_id = (payload.get("page_id") or "").strip()
    settings = get_all_settings(raw=True, user_id=user["id"])
    try:
        raw_pages = json.loads(settings.get("meta_pages_cache_json") or "[]")
    except Exception:
        raw_pages = []
    chosen = next((p for p in raw_pages if str(p.get("id")) == page_id), None)
    if not chosen:
        raise HTTPException(404, "Selected Facebook Page not found. Please sign in with Facebook again.")

    fb_creds = {
        "facebook_page_id": chosen["id"],
        "facebook_page_name": chosen["name"],
        "facebook_page_access_token": chosen["access_token"],
    }
    updates: Dict[str, str] = dict(fb_creds)
    upsert_social_account(user["id"], "facebook", chosen["id"], chosen["name"], fb_creds, workspace_id=ws_id, auto_assign=True)
    if chosen.get("ig_id"):
        ig_creds = {
            "meta_ig_account_id": chosen["ig_id"],
            "instagram_username": chosen.get("ig_username") or chosen["ig_id"],
            "meta_access_token": chosen["access_token"],
            "instagram_auth_type": "fb_login",
        }
        updates.update(ig_creds)
        ig_lbl = f"@{chosen['ig_username']}" if chosen.get("ig_username") else f"IG {chosen['ig_id']}"
        upsert_social_account(user["id"], "instagram", chosen["ig_id"], ig_lbl, ig_creds, workspace_id=ws_id, auto_assign=True)
    update_settings(updates, user_id=user["id"])
    return {
        "ok": True,
        "page_name": chosen["name"],
        "ig_username": chosen.get("ig_username") or "",
        "message": f"Connected Facebook Page '{chosen['name']}'"
        + (f" + Instagram @{chosen['ig_username']}" if chosen.get("ig_username") else "")
        + " ✓",
    }


# ---------------- DIRECT INSTAGRAM LOGIN OAUTH 2.0 (NO FACEBOOK PAGE REQUIRED!) ---------------- #
@app.post("/api/oauth/instagram/start")
async def instagram_oauth_start(
    request: Request,
    payload: Dict[str, str],
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    settings = get_all_settings(raw=True, user_id=user["id"])
    req_app_id = (payload.get("oauth_app_id") or "").strip()
    app_label = (payload.get("app_label") or "").strip()
    cfg = get_platform_oauth_config("instagram", user["id"])
    saved_app = resolve_oauth_app(settings, "instagram", req_app_id)

    app_id = (payload.get("instagram_app_id") or (saved_app["client_id"] if saved_app else cfg["client_id"])).strip()
    sec_in = (payload.get("instagram_app_secret") or "").strip()
    fallback_sec = saved_app["client_secret"] if saved_app else cfg["client_secret"]
    app_sec = fallback_sec if ("•" in sec_in or not sec_in) else sec_in
    redirect_uri = f"{_build_public_origin(request)}/api/oauth/instagram/callback"

    if not app_id or not app_sec:
        return {"needs_app_setup": True, "provider": "instagram", "redirect_uri": redirect_uri}

    used_app = upsert_oauth_app(user["id"], "instagram", app_label or (saved_app["label"] if saved_app and saved_app["client_id"] == app_id else "Instagram App"), app_id, app_sec)
    if user.get("role") == "admin" and not cfg["client_id"]:
        update_settings({"instagram_app_id": app_id, "instagram_app_secret": app_sec}, user_id=None)

    state = create_access_token(user["id"], _pack_oauth_state(redirect_uri, used_app["id"], ws_id), "ig_oauth")
    params = urlencode(
        {
            "enable_fb_login": "0",
            "force_authentication": "1",
            "client_id": app_id,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": "instagram_business_basic,instagram_business_content_publish",
            "state": state,
        }
    )
    return {
        "needs_app_setup": False,
        "auth_url": f"https://www.instagram.com/oauth/authorize?{params}",
        "redirect_uri": redirect_uri,
    }


@app.get("/api/oauth/instagram/callback")
async def instagram_oauth_callback(
    request: Request,
    code: str = "",
    state: str = "",
    error: str = "",
    error_description: str = "",
):
    if error or error_description:
        return RedirectResponse(url=f"/?tab=settings&ig_oauth=error&msg={quote((error_description or error)[:140])}")

    payload = decode_access_token(state) if state else None
    if not payload or payload.get("role") != "ig_oauth" or not code:
        return RedirectResponse(url="/?tab=settings&ig_oauth=error&msg=Invalid+or+expired+Instagram+OAuth+state")

    uid = int(payload["uid"])
    redirect_uri, req_app_id, ws_id = _unpack_oauth_state(
        str(payload.get("email") or ""), f"{_build_public_origin(request)}/api/oauth/instagram/callback"
    )
    settings = get_all_settings(raw=True, user_id=uid)
    saved_app = resolve_oauth_app(settings, "instagram", req_app_id)
    cfg = get_platform_oauth_config("instagram", uid)
    app_id = saved_app["client_id"] if saved_app else cfg["client_id"]
    app_sec = saved_app["client_secret"] if saved_app else cfg["client_secret"]
    clean_code = code.rstrip("#_")

    try:
        async with httpx.AsyncClient(timeout=20) as client:
            # 1. Exchange code for short-lived Instagram token
            t1 = await client.post(
                "https://api.instagram.com/oauth/access_token",
                data={
                    "client_id": app_id,
                    "client_secret": app_sec,
                    "grant_type": "authorization_code",
                    "redirect_uri": redirect_uri,
                    "code": clean_code,
                },
            )
            d1 = t1.json()
            short_tok = d1.get("access_token") or ""
            ig_user_id = str(d1.get("user_id") or "")
            if t1.status_code != 200 or not short_tok:
                err = d1.get("error_message") or d1.get("error", {}).get("message") or f"HTTP {t1.status_code}"
                return RedirectResponse(url=f"/?tab=settings&ig_oauth=error&msg={quote(str(err)[:140])}")

            # 2. Upgrade to 60-day long-lived Instagram token
            final_tok = short_tok
            t2 = await client.get(
                "https://graph.instagram.com/access_token",
                params={
                    "grant_type": "ig_exchange_token",
                    "client_secret": app_sec,
                    "access_token": short_tok,
                },
            )
            if t2.status_code == 200 and t2.json().get("access_token"):
                final_tok = t2.json()["access_token"]

            # 3. Fetch Instagram @username & canonical IG User ID
            ig_username = ig_user_id
            me_r = await client.get(
                "https://graph.instagram.com/v20.0/me",
                params={"fields": "user_id,username", "access_token": final_tok},
            )
            if me_r.status_code == 200:
                me_data = me_r.json()
                ig_user_id = str(me_data.get("user_id") or me_data.get("id") or ig_user_id)
                ig_username = str(me_data.get("username") or ig_username)

            ig_creds = {
                "meta_ig_account_id": ig_user_id,
                "instagram_username": ig_username,
                "meta_access_token": final_tok,
                "instagram_auth_type": "ig_login",
            }
            update_settings(ig_creds, user_id=uid)
            upsert_social_account(
                uid,
                "instagram",
                ig_user_id,
                f"@{ig_username.lstrip('@')}" if ig_username else f"IG {ig_user_id}",
                ig_creds,
                workspace_id=ws_id,
                auto_assign=bool(ws_id),
            )
            return RedirectResponse(url=f"/?tab=settings&ig_oauth=ok&username={quote(ig_username)}")
    except Exception as exc:
        return RedirectResponse(url=f"/?tab=settings&ig_oauth=error&msg={quote(str(exc)[:140])}")


# ---------------- TIKTOK 1-CLICK OAUTH 2.0 ---------------- #
@app.post("/api/oauth/tiktok/start")
async def tiktok_oauth_start(
    request: Request,
    payload: Dict[str, str],
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    settings = get_all_settings(raw=True, user_id=user["id"])
    req_app_id = (payload.get("oauth_app_id") or "").strip()
    app_label = (payload.get("app_label") or "").strip()
    cfg = get_platform_oauth_config("tiktok", user["id"])
    saved_app = resolve_oauth_app(settings, "tiktok", req_app_id)

    ck = (payload.get("tiktok_client_key") or (saved_app["client_id"] if saved_app else cfg["client_id"])).strip()
    cs_in = (payload.get("tiktok_client_secret") or "").strip()
    fallback_sec = saved_app["client_secret"] if saved_app else cfg["client_secret"]
    cs = fallback_sec if ("•" in cs_in or not cs_in) else cs_in
    redirect_uri = f"{_build_public_origin(request)}/api/oauth/tiktok/callback"

    if not ck or not cs:
        return {"needs_app_setup": True, "provider": "tiktok", "redirect_uri": redirect_uri}

    used_app = upsert_oauth_app(user["id"], "tiktok", app_label or (saved_app["label"] if saved_app and saved_app["client_id"] == ck else "TikTok App"), ck, cs)
    if user.get("role") == "admin" and not cfg["client_id"]:
        update_settings({"tiktok_client_key": ck, "tiktok_client_secret": cs}, user_id=None)

    state = create_access_token(user["id"], _pack_oauth_state(redirect_uri, used_app["id"], ws_id), "tt_oauth")
    params = urlencode(
        {
            "client_key": ck,
            "scope": "user.info.basic,video.upload,video.publish",
            "response_type": "code",
            "redirect_uri": redirect_uri,
            "state": state,
        }
    )
    return {
        "needs_app_setup": False,
        "auth_url": f"https://www.tiktok.com/v2/auth/authorize/?{params}",
        "redirect_uri": redirect_uri,
    }


@app.get("/api/oauth/tiktok/callback")
async def tiktok_oauth_callback(
    request: Request,
    code: str = "",
    state: str = "",
    error: str = "",
):
    if error:
        return RedirectResponse(url=f"/?tab=settings&tt_oauth=error&msg={quote(error[:120])}")

    payload = decode_access_token(state) if state else None
    if not payload or payload.get("role") != "tt_oauth" or not code:
        return RedirectResponse(url="/?tab=settings&tt_oauth=error&msg=Invalid+or+expired+TikTok+OAuth+state")

    uid = int(payload["uid"])
    redirect_uri, req_app_id, ws_id = _unpack_oauth_state(
        str(payload.get("email") or ""), f"{_build_public_origin(request)}/api/oauth/tiktok/callback"
    )
    settings = get_all_settings(raw=True, user_id=uid)
    saved_app = resolve_oauth_app(settings, "tiktok", req_app_id)
    cfg = get_platform_oauth_config("tiktok", uid)
    ck = saved_app["client_id"] if saved_app else cfg["client_id"]
    cs = saved_app["client_secret"] if saved_app else cfg["client_secret"]

    try:
        async with httpx.AsyncClient(timeout=20) as client:
            tok_r = await client.post(
                "https://open.tiktokapis.com/v2/oauth/token/",
                headers={"Content-Type": "application/x-www-form-urlencoded"},
                data={
                    "client_key": ck,
                    "client_secret": cs,
                    "code": code,
                    "grant_type": "authorization_code",
                    "redirect_uri": redirect_uri,
                },
            )
            tok_data = tok_r.json()
            acc = tok_data.get("access_token") or ""
            ref = tok_data.get("refresh_token") or ""
            if tok_r.status_code != 200 or not acc:
                err = tok_data.get("error_description") or tok_data.get("error") or f"HTTP {tok_r.status_code}"
                return RedirectResponse(url=f"/?tab=settings&tt_oauth=error&msg={quote(str(err)[:140])}")

            display_name = "TikTok Creator"
            tt_open_id = ""
            info_r = await client.get(
                "https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name",
                headers={"Authorization": f"Bearer {acc}"},
            )
            if info_r.status_code == 200:
                u_obj = (info_r.json().get("data") or {}).get("user") or {}
                tt_open_id = str(u_obj.get("open_id") or "")
                display_name = u_obj.get("display_name") or display_name

            tt_creds = {
                "tiktok_client_key": ck,
                "tiktok_client_secret": cs,
                "tiktok_access_token": acc,
                "tiktok_refresh_token": ref,
                "tiktok_display_name": display_name,
            }
            update_settings(tt_creds, user_id=uid)
            upsert_social_account(uid, "tiktok", tt_open_id or display_name, display_name, tt_creds, workspace_id=ws_id, auto_assign=bool(ws_id))
            return RedirectResponse(url=f"/?tab=settings&tt_oauth=ok&name={quote(display_name)}")
    except Exception as exc:
        return RedirectResponse(url=f"/?tab=settings&tt_oauth=error&msg={quote(str(exc)[:140])}")


# ---------------- GLOBAL MULTI-ACCOUNT SOCIAL VAULT & MULTI-APP OAUTH ---------------- #
@app.get("/api/social-accounts")
async def api_list_social_accounts(
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    return list_safe_social_vault(user["id"], ws_id)


@app.post("/api/social-accounts/assign")
async def api_assign_social_account(
    request: Request,
    payload: Dict[str, str],
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    platform = (payload.get("platform") or "").strip().lower()
    account_id = (payload.get("account_id") or "").strip()
    try:
        return assign_account_to_workspace(user["id"], ws_id, platform, account_id)
    except ValueError as exc:
        raise HTTPException(400, str(exc))


@app.delete("/api/social-accounts/{account_id}")
async def api_delete_social_account(
    account_id: str,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    return delete_social_account(user["id"], account_id)


@app.post("/api/oauth-apps")
async def api_save_oauth_app(
    payload: Dict[str, str],
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    try:
        saved = upsert_oauth_app(
            user["id"],
            payload.get("provider", ""),
            payload.get("label", ""),
            payload.get("client_id", ""),
            payload.get("client_secret", ""),
        )
        return {"ok": True, "id": saved["id"], "label": saved["label"], "message": f"Saved '{saved['label']}' ✓"}
    except ValueError as exc:
        raise HTTPException(400, str(exc))


@app.delete("/api/oauth-apps/{app_id}")
async def api_delete_oauth_app(
    app_id: str,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    return delete_oauth_app(user["id"], app_id)


# ---------------- GLOBAL MULTI-BOT & MULTI-USER TELEGRAM VAULT ---------------- #
@app.get("/api/telegram-bots")
async def api_list_telegram_bots(
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    return list_safe_telegram_vault(user["id"], ws_id)


@app.post("/api/telegram-bots")
async def api_save_telegram_bot(
    request: Request,
    payload: Dict[str, Any],
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    from app.services.telegram_service import fetch_telegram_user_profile
    from app.services.telegram_vault_service import get_global_telegram_bots

    ws_id = _get_workspace_id(request, user)
    raw_tok = str(payload.get("bot_token") or "").strip()
    effective_tok = raw_tok if (raw_tok and "•" not in raw_tok) else ""
    if effective_tok:
        chk = await test_telegram_connection({"telegram_bot_token": effective_tok})
        if not chk.get("ok"):
            raise HTTPException(400, chk.get("message") or "Invalid Telegram Bot Token")
        if chk.get("username"):
            payload["bot_username"] = chk["username"]
    elif payload.get("id"):
        settings_cur = get_all_settings(raw=True, user_id=user["id"])
        existing_bot = next((b for b in get_global_telegram_bots(settings_cur) if b.get("id") == payload.get("id")), None)
        if existing_bot:
            effective_tok = str(existing_bot.get("bot_token") or "").strip()

    # Auto-enrich every user row with real Telegram Full Name, @username & Profile Photo!
    if effective_tok and isinstance(payload.get("users"), list):
        generic_prefixes = ("primary owner", "team member", "team user", "new user", "")
        for u in payload["users"]:
            if not isinstance(u, dict):
                continue
            cid = str(u.get("chat_id") or "").strip()
            if not cid:
                continue
            prof = await fetch_telegram_user_profile(effective_tok, cid)
            if prof.get("ok"):
                if prof.get("tg_name"):
                    u["tg_name"] = prof["tg_name"]
                    cur_name = str(u.get("name") or "").strip().lower()
                    if not cur_name or any(cur_name.startswith(p) for p in generic_prefixes if p):
                        u["name"] = prof["tg_name"]
                if prof.get("tg_username"):
                    u["tg_username"] = prof["tg_username"]
                if prof.get("avatar_url"):
                    u["avatar_url"] = prof["avatar_url"]

    try:
        saved = upsert_telegram_bot(user["id"], payload, workspace_id=ws_id)
        from app.services.audit_service import record_audit_event
        record_audit_event(
            user["id"],
            ws_id,
            user.get("full_name") or user.get("email") or "User",
            "web",
            "telegram_bot_saved",
            f"Saved Telegram Bot '{saved['name']}' with {len(saved.get('users') or [])} authorized user(s)",
            "telegram",
            saved["id"],
        )
        return {
            "ok": True,
            "bot_id": saved["id"],
            "name": saved["name"],
            "bot_username": saved.get("bot_username") or "",
            "message": f"Saved Telegram Bot '{saved['name']}' with {len(saved.get('users') or [])} authorized user(s) ✓",
        }
    except ValueError as exc:
        raise HTTPException(400, str(exc))


@app.post("/api/telegram-bots/lookup-user")
async def api_lookup_telegram_user(
    payload: Dict[str, Any],
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    """Live lookup of a Telegram Chat ID's real full name, @username & profile photo using the bot token."""
    from app.services.telegram_service import fetch_telegram_user_profile
    from app.services.telegram_vault_service import get_global_telegram_bots

    cid = str(payload.get("chat_id") or "").strip()
    if not cid:
        raise HTTPException(400, "Please enter a Chat ID first.")

    tok = str(payload.get("bot_token") or "").strip()
    if not tok or "•" in tok:
        bid = str(payload.get("bot_id") or "").strip()
        settings_cur = get_all_settings(raw=True, user_id=user["id"])
        bots = get_global_telegram_bots(settings_cur)
        match = next((b for b in bots if bid and b.get("id") == bid), None) or (bots[0] if bots else None)
        tok = str((match or {}).get("bot_token") or settings_cur.get("telegram_bot_token") or "").strip()
    if not tok:
        raise HTTPException(400, "Paste a Telegram Bot Token first to look up users.")

    return await fetch_telegram_user_profile(tok, cid)


@app.post("/api/telegram-bots/{bot_id}/sync-profiles")
async def api_sync_telegram_bot_profiles(
    request: Request,
    bot_id: str,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    """Refreshes real Telegram names, @usernames & profile photos for all saved users on a bot."""
    from app.services.telegram_service import fetch_telegram_user_profile
    from app.services.telegram_vault_service import get_global_telegram_bots

    ws_id = _get_workspace_id(request, user)
    settings_cur = get_all_settings(raw=True, user_id=user["id"])
    bot = next((b for b in get_global_telegram_bots(settings_cur) if b.get("id") == bot_id), None)
    if not bot:
        raise HTTPException(404, "Telegram Bot not found.")

    tok = str(bot.get("bot_token") or "").strip()
    if not tok:
        raise HTTPException(400, "Bot token missing.")

    updated_cnt = 0
    users = list(bot.get("users") or [])
    for u in users:
        cid = str(u.get("chat_id") or "").strip()
        if not cid:
            continue
        prof = await fetch_telegram_user_profile(tok, cid)
        if prof.get("ok"):
            updated_cnt += 1
            if prof.get("tg_name"):
                u["tg_name"] = prof["tg_name"]
                if not u.get("name") or str(u.get("name")).strip().lower() in ("primary owner", "developer", "team user 1"):
                    u["name"] = prof["tg_name"]
            if prof.get("tg_username"):
                u["tg_username"] = prof["tg_username"]
            if prof.get("avatar_url"):
                u["avatar_url"] = prof["avatar_url"]

    upsert_telegram_bot(
        user["id"],
        {
            "id": bot["id"],
            "name": bot.get("name"),
            "bot_username": bot.get("bot_username"),
            "enabled": bot.get("enabled", True),
            "two_way_ai": bot.get("two_way_ai", True),
            "users": users,
        },
        workspace_id=ws_id,
    )
    return {
        "ok": True,
        "synced_count": updated_cnt,
        "message": f"Synced real Telegram profile(s) for {updated_cnt}/{len(users)} user(s) ✓",
    }


@app.post("/api/telegram-bots/assign")
async def api_assign_telegram_bot(
    request: Request,
    payload: Dict[str, str],
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    try:
        return assign_telegram_bot_to_workspace(user["id"], ws_id, str(payload.get("bot_id") or "").strip())
    except ValueError as exc:
        raise HTTPException(400, str(exc))


@app.delete("/api/telegram-bots/{bot_id}")
async def api_delete_telegram_bot(
    bot_id: str,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    return delete_telegram_bot(user["id"], bot_id)


@app.post("/api/telegram-bots/{bot_id}/ping")
async def api_ping_telegram_bot(
    request: Request,
    bot_id: str,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    settings = get_all_settings(raw=True, user_id=user["id"])
    return await send_two_way_welcome_ping(settings, user["id"], bot_id=bot_id, workspace_id=ws_id)


# ---------------- BUSINESS-GRADE: ACTIVITY AUDIT TRAIL, AI COST GUARD & CLIENT SHARE LINKS ---------------- #
@app.get("/api/audit-logs")
async def api_list_audit_logs(
    request: Request,
    scope: str = "workspace",
    source: str = "all",
    limit: int = 80,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    from app.services.audit_service import list_audit_events

    ws_id = _get_workspace_id(request, user) if scope != "all" else None
    return list_audit_events(user["id"], workspace_id=ws_id, source=source, limit=limit)


@app.get("/api/cost-guard/summary")
async def api_cost_guard_summary(
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    from app.services.cost_guard_service import get_monthly_cost_summary

    ws_id = _get_workspace_id(request, user)
    return get_monthly_cost_summary(user["id"], workspace_id=ws_id)


@app.put("/api/cost-guard/config")
async def api_cost_guard_update(
    request: Request,
    payload: Dict[str, Any],
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    from app.services.audit_service import record_audit_event
    from app.services.cost_guard_service import get_monthly_cost_summary

    ws_id = _get_workspace_id(request, user)
    updates: Dict[str, str] = {}
    if "budget_cap_usd" in payload:
        try:
            cap = max(0.0, round(float(payload["budget_cap_usd"]), 2))
            updates["ai_monthly_budget_usd"] = str(cap)
        except Exception:
            raise HTTPException(400, "Invalid budget_cap_usd value")
    if "alert_pct" in payload:
        try:
            pct = max(10, min(100, int(float(payload["alert_pct"]))))
            updates["ai_budget_alert_pct"] = str(pct)
        except Exception:
            raise HTTPException(400, "Invalid alert_pct value")
    if "hard_stop" in payload:
        updates["ai_budget_hard_stop"] = "true" if bool(payload["hard_stop"]) else "false"

    if updates:
        update_settings(updates, user_id=user["id"])
        record_audit_event(
            user["id"],
            ws_id,
            user.get("full_name") or user.get("email") or "User",
            "web",
            "budget_config_updated",
            f"Updated AI Cost Guard: Cap=${updates.get('ai_monthly_budget_usd', 'unchanged')}, Alert={updates.get('ai_budget_alert_pct', 'unchanged')}%, HardStop={updates.get('ai_budget_hard_stop', 'unchanged')}",
            "settings",
            "cost_guard",
        )
    return get_monthly_cost_summary(user["id"], workspace_id=ws_id)


@app.post("/api/reels/{reel_id}/share-link")
async def api_create_reel_share_link(
    reel_id: int,
    request: Request,
    payload: Dict[str, Any] = Body(default={}),
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    from app.services.share_service import create_share_link

    ws_id = _get_workspace_id(request, user)
    try:
        return create_share_link(
            reel_id=reel_id,
            user_id=user["id"],
            workspace_id=ws_id,
            actor_name=user.get("full_name") or user.get("email") or "User",
            client_name=str(payload.get("client_name") or ""),
            expires_days=int(payload.get("expires_days") or 7),
        )
    except ValueError as exc:
        raise HTTPException(404, str(exc))


@app.get("/api/reels/{reel_id}/share-links")
async def api_list_reel_share_links(
    reel_id: int,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    from app.services.share_service import list_share_links_for_reel

    return {"items": list_share_links_for_reel(reel_id, user["id"])}


@app.get("/api/public/share/{token}")
async def api_public_share_preview(token: str) -> Dict[str, Any]:
    from app.services.share_service import get_public_share_preview

    data = get_public_share_preview(token)
    if not data:
        raise HTTPException(404, "Client review link not found or deleted.")
    return data


@app.post("/api/public/share/{token}/respond")
async def api_public_share_respond(
    token: str,
    payload: Dict[str, Any] = Body(default={}),
) -> Dict[str, Any]:
    from app.services.share_service import submit_client_share_response

    try:
        return await submit_client_share_response(
            token=token,
            decision=str(payload.get("decision") or "approved"),
            comment=str(payload.get("comment") or ""),
            reviewer_name=str(payload.get("reviewer_name") or ""),
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc))


# ---------------- AI SETUP & MISTAKE ASSISTANT (USES CONNECTED AI MODEL + LIVE AUDIT) ---------------- #
@app.post("/api/ai/assist-error")
async def api_ai_assist_error(
    request: Request,
    payload: Dict[str, Any],
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    """
    Live Smart AI Assistant that audits the user's real workspace setup (connected channels,
    AI keys, Telegram, recent publish/render errors) and answers any troubleshooting question
    or diagnoses mistakes directly in EN or বাংলা using the user's connected AI model.
    """
    from app.services.llm_service import call_llm_json

    ws_id = _get_workspace_id(request, user)
    settings = get_all_settings(raw=True, user_id=user["id"])
    vault = list_safe_social_vault(user["id"], ws_id)

    # Pull live snapshot of current brand's connected state & latest error (if any) — zero secrets sent to LLM!
    conn = get_connection()
    recent_err_rows = conn.execute(
        """
        SELECT id, title, status, publish_result_json FROM reels
        WHERE user_id = ? AND workspace_id = ?
        ORDER BY id DESC LIMIT 6
        """,
        (user["id"], ws_id),
    ).fetchall()
    conn.close()

    recent_issues: List[str] = []
    for r in recent_err_rows:
        if r["status"] == "failed":
            recent_issues.append(f"Reel #{r['id']} failed rendering")
        try:
            pr = json.loads(r["publish_result_json"] or "{}")
            errs = pr.get("errors") or {}
            if isinstance(errs, dict) and errs:
                for ch, em in list(errs.items())[:2]:
                    recent_issues.append(f"Reel #{r['id']} {ch}: {str(em)[:90]}")
        except Exception:
            pass

    live_snapshot = {
        "brand_name": settings.get("brand_name") or "",
        "connected_social_channels": [
            f"{a['platform']}:{a['name']}" for a in vault.get("accounts", []) if a["id"] in (vault.get("assigned") or {}).values()
        ],
        "saved_global_accounts_count": len(vault.get("accounts", [])),
        "saved_oauth_apps": [f"{a['provider']}:{a['label']}" for a in vault.get("oauth_apps", [])],
        "telegram_connected": bool((settings.get("telegram_bot_token") or "").strip()),
        "redirect_base": _build_public_origin(request),
        "recent_issues": recent_issues[:4],
    }

    error_msg = str(payload.get("error_message") or "").strip()[:500]
    question = str(payload.get("question") or "").strip()[:500]
    context = str(payload.get("context") or "Live workspace setup check").strip()[:200]
    provider = str(payload.get("provider") or "").strip()[:40]
    lang = "bn" if str(payload.get("language") or "en").strip().lower() == "bn" else "en"
    lang_name = "natural friendly Bangladeshi Bangla (বাংলা)" if lang == "bn" else "crisp plain English"

    sys_p = (
        f"You are an intelligent, concise Setup & Troubleshooting Coach inside a multi-brand video creator studio. "
        f"Reply ONLY in {lang_name}. Use the provided Live Workspace Snapshot to give exact, personalized, zero-fluff help "
        "(never give generic filler!). Return strict compact JSON."
    )
    usr_p = (
        f"Live Workspace Snapshot: {json.dumps(live_snapshot, ensure_ascii=False)}\n"
        f"Provider Focus: {provider or 'All'}\n"
        f"Context: {context}\n"
        f"User Question / Error: {question or error_msg or 'Audit my current setup and tell me if anything is missing or wrong'}\n"
        'Return strictly JSON: {"health_status":"good"|"warning"|"error","what_went_wrong":"1 sharp personalized diagnosis","fix_steps":["actionable step 1","actionable step 2","actionable step 3"],"quick_tip":"1 short smart pro-tip"}'
    )
    parsed, engine_used = await call_llm_json(settings, sys_p, usr_p, max_tokens=600, agent_role="analytics")

    if isinstance(parsed, dict) and parsed.get("what_went_wrong"):
        return {
            "ok": True,
            "engine": engine_used,
            "ai_powered": "local" not in (engine_used or "").lower(),
            "health_status": str(parsed.get("health_status") or ("error" if error_msg else "good")),
            "what_went_wrong": str(parsed.get("what_went_wrong") or ""),
            "fix_steps": [str(s) for s in (parsed.get("fix_steps") or [])[:4] if str(s).strip()],
            "quick_tip": str(parsed.get("quick_tip") or ""),
            "snapshot": live_snapshot,
        }

    # Instant smart rule-based fallback if no cloud AI key is active or quota hit
    low = (error_msg + " " + question).lower()
    if not error_msg and not question:
        missing = [p for p in ("facebook", "instagram", "youtube", "tiktok") if not (vault.get("assigned") or {}).get(p)]
        return {
            "ok": True,
            "engine": "smart_audit",
            "ai_powered": False,
            "health_status": "warning" if (missing or recent_issues) else "good",
            "what_went_wrong": (
                f"এই ব্র্যান্ডে {4 - len(missing)}/৪টি সোশ্যাল চ্যানেল কানেক্ট আছে" + (f" ({', '.join(missing)} বাকি)।" if missing else " — সব রেডি!")
                if lang == "bn"
                else f"{4 - len(missing)}/4 social channels linked to this brand" + (f" (missing: {', '.join(missing)})." if missing else " — all set!")
            ),
            "fix_steps": (
                [
                    *(recent_issues[:2]),
                    "যেকোনো কার্ডে Manage Accounts বা Continue চাপলেই ১ ক্লিকে চ্যানেল কানেক্ট বা সুইচ করতে পারবেন।",
                    "আলাদা ক্লায়েন্টের জন্য Apps ট্যাব থেকে ভিন্ন Developer App ID/Secret যোগ করুন।",
                ]
                if lang == "bn"
                else [
                    *(recent_issues[:2]),
                    "Click Continue or Manage Accounts on any card to link/switch pages or channels in 1 click.",
                    "Use the '+ New App' tab inside any card's modal if a brand uses a separate Developer App ID/Secret.",
                ]
            ),
            "quick_tip": "টেলিগ্রাম রিমোট চালু থাকলে ফোন থেকেই ১-ট্যাপে অ্যাপ্রুভ ও এরর অ্যালার্ট পাবেন।" if lang == "bn" else "Keep Telegram Remote connected for 1-tap phone approvals and instant alerts.",
            "snapshot": live_snapshot,
        }
    if "redirect_uri" in low or "uri" in low:
        return {
            "ok": True,
            "engine": "smart_diagnostics",
            "ai_powered": False,
            "health_status": "error",
            "what_went_wrong": (
                "Developer Portal-এ বসানো Redirect URI-টির সাথে এই অ্যাপের Callback লিংক হুবহু মিলছে না।"
                if lang == "bn"
                else "The Redirect URI saved in your Developer Portal does not exactly match this app's Callback URL."
            ),
            "fix_steps": (
                [
                    "মডালের Copy বাটন দিয়ে Redirect URI হুবহু কপি করুন (শেষে কোনো স্পেস বা বাড়তি `/` রাখবেন না)।",
                    "Meta / Google / TikTok Developer App-এর OAuth Redirect URI বক্সে পেস্ট করে Save করুন।",
                    "ফিরে এসে আবার লগইন বাটনে ক্লিক করুন।",
                ]
                if lang == "bn"
                else [
                    "Copy the exact Redirect URI using the Copy button (no extra spaces or trailing slash).",
                    "Paste it into your Developer App OAuth Redirect URI box and Save.",
                    "Return here and retry login.",
                ]
            ),
            "quick_tip": "https:// এবং ডোমেইন নাম হুবহু মিলতে হবে।" if lang == "bn" else "Ensure https:// and domain match exactly.",
            "snapshot": live_snapshot,
        }
    return {
        "ok": True,
        "engine": "smart_diagnostics",
        "ai_powered": False,
        "health_status": "warning",
        "what_went_wrong": (
            f"সমস্যা শনাক্ত হয়েছে: {error_msg or question}"
            if lang == "bn"
            else f"Issue analyzed: {error_msg or question}"
        ),
        "fix_steps": (
            [
                "App ID এবং App Secret ঠিক জায়গায় বসানো আছে কি না চেক করুন।",
                "Developer Portal-এ Redirect URI হুবহু সেভ করা আছে কি না নিশ্চিত করুন।",
                "Google/Meta অ্যাপ Testing মোডে থাকলে নিজের অ্যাকাউন্টকে Test User হিসেবে যোগ করুন।",
            ]
            if lang == "bn"
            else [
                "Verify App ID and App Secret are in the right fields without spaces.",
                "Ensure the exact Redirect URI is saved in your Developer Portal.",
                "If your Developer App is in Testing mode, add your account as a Test User.",
            ]
        ),
        "quick_tip": "কোনো ফ্রি/পেইড AI Key কানেক্ট থাকলে আরও গভীর কাস্টম সমাধান পাবেন।" if lang == "bn" else "Connect an AI model key for deeper live troubleshooting.",
        "snapshot": live_snapshot,
    }


# ---------------- HOOK BANK ---------------- #
@app.get("/api/hooks")
async def list_hooks(
    request: Request,
    page: int = 1,
    page_size: int = 50,
    search: str = "",
    language: str = "",
    category: str = "",
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    conn = get_connection()
    where, params = ["user_id = ?", "workspace_id = ?"], [user["id"], ws_id]
    if search.strip():
        where.append("(hook_text LIKE ? OR category LIKE ?)")
        q = f"%{search.strip()}%"
        params.extend([q, q])
    if language.strip():
        where.append("language = ?")
        params.append(language.strip())
    if category.strip():
        where.append("category = ?")
        params.append(category.strip())
    clause = f"WHERE {' AND '.join(where)}"
    total = conn.execute(f"SELECT COUNT(*) FROM hook_bank {clause}", params).fetchone()[0]
    p = max(1, page)
    ps = max(1, min(100, page_size))
    offset = (p - 1) * ps
    rows = conn.execute(
        f"SELECT * FROM hook_bank {clause} ORDER BY is_winner DESC, outlier_multiplier DESC, id DESC LIMIT ? OFFSET ?",
        [*params, ps, offset],
    ).fetchall()
    conn.close()
    return {
        "items": [dict(r) for r in rows],
        "total": total,
        "page": p,
        "page_size": ps,
        "total_pages": max(1, (total + ps - 1) // ps),
    }


@app.get("/api/hooks/suggest")
async def suggest_hooks_for_topic(
    request: Request,
    topic: str = "",
    language: str = "en",
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    """Ranks saved hooks by semantic/keyword relevance to the chosen topic & active Brand Kit."""
    from app.services.content_selector_service import rank_hooks_for_topic

    ws_id = _get_workspace_id(request, user)
    settings = get_all_settings(raw=True, user_id=user["id"])
    return rank_hooks_for_topic(user["id"], ws_id, topic, language, settings)


@app.post("/api/hooks")
async def create_hook(
    req: HookCreateRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    conn = get_connection()
    cur = conn.execute(
        """
        INSERT INTO hook_bank (user_id, workspace_id, hook_text, category, language, outlier_multiplier, is_winner, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (user["id"], ws_id, req.hook_text.strip(), req.category, req.language, req.outlier_multiplier, 1 if req.is_winner else 0, utc_now()),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM hook_bank WHERE id = ?", (cur.lastrowid,)).fetchone()
    conn.close()
    return dict(row)


class HookUpdateRequest(BaseModel):
    hook_text: Optional[str] = None
    category: Optional[str] = None
    language: Optional[str] = None
    outlier_multiplier: Optional[float] = None


@app.patch("/api/hooks/{hook_id}")
async def update_hook(
    hook_id: int,
    req: HookUpdateRequest,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    row = conn.execute("SELECT * FROM hook_bank WHERE id = ? AND user_id = ?", (hook_id, user["id"])).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Hook not found")
    d = dict(row)
    new_text = req.hook_text.strip() if req.hook_text is not None and req.hook_text.strip() else d["hook_text"]
    new_cat = req.category.strip() if req.category is not None and req.category.strip() else d["category"]
    new_lang = req.language.strip() if req.language is not None and req.language.strip() else d["language"]
    new_mult = float(req.outlier_multiplier) if req.outlier_multiplier is not None else float(d["outlier_multiplier"] or 10.0)
    conn.execute(
        "UPDATE hook_bank SET hook_text = ?, category = ?, language = ?, outlier_multiplier = ? WHERE id = ? AND user_id = ?",
        (new_text, new_cat, new_lang, new_mult, hook_id, user["id"]),
    )
    conn.commit()
    updated = conn.execute("SELECT * FROM hook_bank WHERE id = ?", (hook_id,)).fetchone()
    conn.close()
    return dict(updated)


@app.delete("/api/hooks/{hook_id}")
async def delete_hook(hook_id: int, user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    conn = get_connection()
    conn.execute("DELETE FROM hook_bank WHERE id = ? AND user_id = ?", (hook_id, user["id"]))
    conn.commit()
    conn.close()
    return {"deleted": hook_id}


# ---------------- CONTENT MAP ---------------- #
@app.get("/api/topics")
async def list_topics(
    request: Request,
    page: int = 1,
    page_size: int = 50,
    search: str = "",
    status: str = "",
    language: str = "",
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    conn = get_connection()
    where, params = ["user_id = ?", "workspace_id = ?"], [user["id"], ws_id]
    if search.strip():
        where.append("(topic LIKE ? OR niche LIKE ? OR notes LIKE ?)")
        q = f"%{search.strip()}%"
        params.extend([q, q, q])
    if status.strip():
        where.append("status = ?")
        params.append(status.strip())
    if language.strip():
        where.append("language = ?")
        params.append(language.strip())
    clause = f"WHERE {' AND '.join(where)}"
    total = conn.execute(f"SELECT COUNT(*) FROM content_map {clause}", params).fetchone()[0]
    p = max(1, page)
    ps = max(1, min(100, page_size))
    offset = (p - 1) * ps
    rows = conn.execute(
        f"SELECT * FROM content_map {clause} ORDER BY CASE status WHEN 'not_yet' THEN 0 ELSE 1 END, outlier_score DESC, id DESC LIMIT ? OFFSET ?",
        [*params, ps, offset],
    ).fetchall()
    conn.close()
    return {
        "items": [dict(r) for r in rows],
        "total": total,
        "page": p,
        "page_size": ps,
        "total_pages": max(1, (total + ps - 1) // ps),
    }


@app.post("/api/topics")
async def create_topic(
    req: TopicCreateRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    conn = get_connection()
    cur = conn.execute(
        """
        INSERT INTO content_map (user_id, workspace_id, topic, niche, status, language, outlier_score, notes, created_at)
        VALUES (?, ?, ?, ?, 'not_yet', ?, ?, ?, ?)
        """,
        (user["id"], ws_id, req.topic.strip(), req.niche, req.language, req.outlier_score, req.notes, utc_now()),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM content_map WHERE id = ?", (cur.lastrowid,)).fetchone()
    conn.close()
    return dict(row)


@app.patch("/api/topics/{topic_id}")
async def patch_topic(
    topic_id: int,
    req: TopicStatusUpdate,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    conn.execute("UPDATE content_map SET status = ? WHERE id = ? AND user_id = ?", (req.status, topic_id, user["id"]))
    conn.commit()
    row = conn.execute("SELECT * FROM content_map WHERE id = ? AND user_id = ?", (topic_id, user["id"])).fetchone()
    conn.close()
    if not row:
        raise HTTPException(404, "Topic not found")
    return dict(row)


@app.delete("/api/topics/{topic_id}")
async def delete_topic(topic_id: int, user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    conn = get_connection()
    conn.execute("DELETE FROM content_map WHERE id = ? AND user_id = ?", (topic_id, user["id"]))
    conn.commit()
    conn.close()
    return {"deleted": topic_id}


# ---------------- LESSONS ---------------- #
@app.get("/api/lessons")
async def list_lessons(request: Request, user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    conn = get_connection()
    rows = conn.execute(
        "SELECT * FROM lessons WHERE user_id = ? AND workspace_id = ? ORDER BY id DESC",
        (user["id"], ws_id),
    ).fetchall()
    conn.close()
    return {"items": [dict(r) for r in rows]}


@app.post("/api/lessons")
async def create_lesson(
    req: LessonCreateRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    conn = get_connection()
    cur = conn.execute(
        "INSERT INTO lessons (user_id, workspace_id, lesson_text, category, impact, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        (user["id"], ws_id, req.lesson_text.strip(), req.category, req.impact, utc_now()),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM lessons WHERE id = ?", (cur.lastrowid,)).fetchone()
    conn.close()
    return dict(row)


@app.delete("/api/lessons/{lesson_id}")
async def delete_lesson(lesson_id: int, user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    conn = get_connection()
    conn.execute("DELETE FROM lessons WHERE id = ? AND user_id = ?", (lesson_id, user["id"]))
    conn.commit()
    conn.close()
    return {"deleted": lesson_id}


# ---------------- RESEARCH OUTLIERS ---------------- #
@app.get("/api/research")
async def list_research(
    request: Request,
    page: int = 1,
    page_size: int = 50,
    search: str = "",
    platform: str = "",
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    conn = get_connection()
    where, params = ["user_id = ?", "workspace_id = ?"], [user["id"], ws_id]
    if search.strip():
        where.append("(account_handle LIKE ? OR title LIKE ? OR extracted_hook LIKE ?)")
        q = f"%{search.strip()}%"
        params.extend([q, q, q])
    if platform.strip():
        where.append("platform LIKE ?")
        params.append(f"%{platform.strip()}%")
    clause = f"WHERE {' AND '.join(where)}"
    total = conn.execute(f"SELECT COUNT(*) FROM research_outliers {clause}", params).fetchone()[0]
    p = max(1, page)
    ps = max(1, min(100, page_size))
    offset = (p - 1) * ps
    rows = conn.execute(
        f"SELECT * FROM research_outliers {clause} ORDER BY multiplier DESC, id DESC LIMIT ? OFFSET ?",
        [*params, ps, offset],
    ).fetchall()
    conn.close()
    return {
        "items": [dict(r) for r in rows],
        "total": total,
        "page": p,
        "page_size": ps,
        "total_pages": max(1, (total + ps - 1) // ps),
    }


@app.post("/api/research")
async def add_research(
    req: ResearchOutlierCreate,
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    mult = round(req.views / max(1, req.avg_views), 1)
    conn = get_connection()
    cur = conn.execute(
        """
        INSERT INTO research_outliers
        (user_id, workspace_id, account_handle, title, views, avg_views, multiplier, extracted_hook, platform, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (user["id"], ws_id, req.account_handle, req.title, req.views, req.avg_views, mult, req.extracted_hook, req.platform, utc_now()),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM research_outliers WHERE id = ?", (cur.lastrowid,)).fetchone()
    conn.close()
    return dict(row)


@app.post("/api/research/youtube")
async def scan_youtube_outliers(
    req: YouTubeResearchRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    settings = get_all_settings(raw=True, user_id=user["id"])
    res = await fetch_youtube_outliers(req.query, req.max_results, settings)
    if res.get("ok") and res.get("items"):
        conn = get_connection()
        now = utc_now()
        for item in res["items"]:
            conn.execute(
                """
                INSERT INTO research_outliers
                (user_id, workspace_id, account_handle, title, views, avg_views, multiplier, extracted_hook, platform, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    user["id"],
                    ws_id,
                    item["account_handle"],
                    item["title"],
                    item["views"],
                    item["avg_views"],
                    item["multiplier"],
                    item["extracted_hook"],
                    item["platform"],
                    now,
                ),
            )
        conn.commit()
        conn.close()
    return res


@app.post("/api/research/{outlier_id}/promote")
async def promote_outlier_to_bank(
    outlier_id: int,
    request: Request,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    conn = get_connection()
    row = conn.execute("SELECT * FROM research_outliers WHERE id = ? AND user_id = ?", (outlier_id, user["id"])).fetchone()
    if not row:
        conn.close()
        raise HTTPException(404, "Outlier not found")
    now = utc_now()
    conn.execute(
        """
        INSERT INTO hook_bank (user_id, workspace_id, hook_text, category, language, outlier_multiplier, is_winner, created_at)
        VALUES (?, ?, ?, 'Outlier Winner', 'en', ?, 1, ?)
        """,
        (user["id"], ws_id, row["extracted_hook"], row["multiplier"], now),
    )
    conn.execute(
        """
        INSERT INTO content_map (user_id, workspace_id, topic, niche, status, language, outlier_score, notes, created_at)
        VALUES (?, ?, ?, 'AI Automation & Tech', 'not_yet', 'en', ?, ?, ?)
        """,
        (user["id"], ws_id, row["title"], row["multiplier"], f"Imported from {row['account_handle']} ({row['multiplier']}x outlier)", now),
    )
    conn.execute("UPDATE research_outliers SET imported_to_bank = 1 WHERE id = ?", (outlier_id,))
    conn.commit()
    conn.close()
    return {"promoted": True, "outlier_id": outlier_id}


# ---------------- REELS PIPELINE ---------------- #
@app.get("/api/reels")
async def list_reels(
    request: Request,
    page: int = 1,
    page_size: int = 50,
    search: str = "",
    status: str = "",
    style: str = "",
    language: str = "",
    verdict: str = "",
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    ws_id = _get_workspace_id(request, user)
    conn = get_connection()
    where, params = ["user_id = ?", "workspace_id = ?"], [user["id"], ws_id]
    if search.strip():
        where.append("(title LIKE ? OR topic LIKE ? OR hook_used LIKE ?)")
        q = f"%{search.strip()}%"
        params.extend([q, q, q])
    if status.strip():
        where.append("status = ?")
        params.append(status.strip())
    if style.strip():
        where.append("style = ?")
        params.append(style.strip())
    if language.strip():
        where.append("language = ?")
        params.append(language.strip())
    if verdict.strip():
        where.append("verdict = ?")
        params.append(verdict.strip())
    clause = f"WHERE {' AND '.join(where)}"
    total = conn.execute(f"SELECT COUNT(*) FROM reels {clause}", params).fetchone()[0]
    p = max(1, page)
    ps = max(1, min(100, page_size))
    offset = (p - 1) * ps
    rows = conn.execute(
        f"SELECT * FROM reels {clause} ORDER BY id DESC LIMIT ? OFFSET ?",
        [*params, ps, offset],
    ).fetchall()
    conn.close()
    return {
        "items": [_serialize_reel(r, include_logs=False) for r in rows],
        "total": total,
        "page": p,
        "page_size": ps,
        "total_pages": max(1, (total + ps - 1) // ps),
    }


@app.get("/api/reels/{reel_id}")
async def get_reel(reel_id: int, user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    conn = get_connection()
    row = conn.execute("SELECT * FROM reels WHERE id = ? AND user_id = ?", (reel_id, user["id"])).fetchone()
    conn.close()
    if not row:
        raise HTTPException(404, "Reel not found")
    return _serialize_reel(row, include_logs=True)


@app.patch("/api/reels/{reel_id}")
async def edit_reel(
    reel_id: int,
    req: ReelEditRequest,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    """Quick Editor: update title, caption, hook, schedule date/time, channels, BGM mood, or script scenes."""
    conn = get_connection()
    row = conn.execute("SELECT * FROM reels WHERE id = ? AND user_id = ?", (reel_id, user["id"])).fetchone()
    if not row:
        conn.close()
        raise HTTPException(404, "Reel not found")
    reel = dict(row)

    updates: Dict[str, Any] = {"updated_at": utc_now()}
    if req.title is not None and req.title.strip():
        updates["title"] = req.title.strip()[:80]
    if req.caption is not None:
        updates["caption"] = req.caption.strip()
    if req.hook_used is not None:
        updates["hook_used"] = req.hook_used.strip()
    if req.cta_keyword is not None:
        updates["cta_keyword"] = req.cta_keyword.strip()
    if req.scheduled_date is not None:
        updates["scheduled_date"] = req.scheduled_date.strip()
    if req.scheduled_time is not None:
        updates["scheduled_time"] = req.scheduled_time.strip()
    if req.platforms is not None:
        updates["platforms_json"] = json.dumps(req.platforms)
    if req.bgm_mood is not None:
        updates["bgm_mood"] = req.bgm_mood.strip()
    if req.bgm_volume is not None:
        updates["bgm_volume"] = max(0.04, min(0.45, float(req.bgm_volume)))
    if req.scenes is not None:
        try:
            sc_obj = json.loads(reel.get("script_json") or "{}")
        except Exception:
            sc_obj = {}
        sc_obj["scenes"] = req.scenes
        if req.title:
            sc_obj["title"] = req.title.strip()
        if req.caption is not None:
            sc_obj["caption"] = req.caption.strip()
        updates["script_json"] = json.dumps(sc_obj, ensure_ascii=False)

    cols = ", ".join(f"{k} = ?" for k in updates.keys())
    conn.execute(f"UPDATE reels SET {cols} WHERE id = ? AND user_id = ?", [*updates.values(), reel_id, user["id"]])
    conn.commit()
    updated = conn.execute("SELECT * FROM reels WHERE id = ?", (reel_id,)).fetchone()
    conn.close()

    # If already published live to social channels, sync Title/Caption live to supported platforms (YouTube / Facebook)!
    social_sync: Dict[str, Any] = {"attempted": False, "synced": [], "failed": {}, "unsupported": {}}
    if req.title is not None or req.caption is not None:
        try:
            from app.services.publisher_service import sync_edit_to_live_socials

            settings = get_all_settings(raw=True, user_id=user["id"])
            social_sync = await sync_edit_to_live_socials(dict(updated), settings, sync_cover=False)
        except Exception as exc:
            social_sync = {"attempted": True, "synced": [], "failed": {"sync": str(exc)[:120]}, "unsupported": {}}

    sync_note = ""
    if social_sync.get("synced"):
        sync_note = f" · Synced live to {', '.join(social_sync['synced'])}"
    log_pipeline(reel_id, "Quick Editor", "completed", f"Saved edits to title/caption/schedule/script{sync_note} ✓")
    from app.services.audit_service import record_audit_event
    record_audit_event(
        user["id"],
        int(reel.get("workspace_id") or 1),
        user.get("full_name") or user.get("email") or "User",
        "web",
        "reel_edited",
        f"Edited Reel #{reel_id} ('{str(updated['title'])[:50]}'){sync_note}",
        "reel",
        str(reel_id),
        meta={"social_sync": social_sync},
    )
    out = _serialize_reel(updated, include_logs=True)
    out["social_sync"] = social_sync
    return out


@app.post("/api/reels/{reel_id}/rerender")
async def rerender_reel(
    reel_id: int,
    background_tasks: BackgroundTasks,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    row = conn.execute("SELECT * FROM reels WHERE id = ? AND user_id = ?", (reel_id, user["id"])).fetchone()
    conn.close()
    if not row:
        raise HTTPException(404, "Reel not found")
    background_tasks.add_task(rerender_reel_from_saved_script, reel_id, user["id"])
    return {"ok": True, "reel_id": reel_id, "message": "Re-rendering video with your updated script & BGM..."}


@app.post("/api/reels/{reel_id}/retry")
async def retry_reel_pipeline(
    reel_id: int,
    background_tasks: BackgroundTasks,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    """1-Click Retry: resets a failed/stuck workflow run and re-executes the full node pipeline."""
    conn = get_connection()
    row = conn.execute("SELECT * FROM reels WHERE id = ? AND user_id = ?", (reel_id, user["id"])).fetchone()
    if not row:
        conn.close()
        raise HTTPException(404, "Reel not found")
    conn.execute(
        """
        UPDATE reels SET status = 'queued', current_step = 'strategy_hook', progress = 5,
                         error_message = '', updated_at = ?
        WHERE id = ? AND user_id = ?
        """,
        (utc_now(), reel_id, user["id"]),
    )
    conn.commit()
    updated = conn.execute("SELECT * FROM reels WHERE id = ?", (reel_id,)).fetchone()
    conn.close()
    log_pipeline(reel_id, "Retry Trigger", "completed", "Manual retry initiated from Workflow Inspector ↻")
    background_tasks.add_task(execute_reel_pipeline, reel_id, True, user["id"])
    return _serialize_reel(updated, include_logs=True)


@app.post("/api/reels/{reel_id}/duplicate")
async def duplicate_reel(
    reel_id: int,
    background_tasks: BackgroundTasks,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    """1-Click Clone: duplicates a winning video's settings/topic/channels into a fresh run."""
    conn = get_connection()
    row = conn.execute("SELECT * FROM reels WHERE id = ? AND user_id = ?", (reel_id, user["id"])).fetchone()
    if not row:
        conn.close()
        raise HTTPException(404, "Reel not found")
    orig = dict(row)
    now = utc_now()
    today_iso = datetime.now(timezone.utc).date().isoformat()
    cur = conn.execute(
        """
        INSERT INTO reels (
            user_id, workspace_id, title, topic, niche, language, style, hook_used, cta_keyword,
            status, current_step, progress, platforms_json, scheduled_date, scheduled_time,
            bgm_mood, bgm_volume, approval_status, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', 'queued', 5, ?, ?, ?, ?, ?, 'pending', ?, ?)
        """,
        (
            user["id"],
            orig.get("workspace_id") or 1,
            f"{orig['title'][:46]} (V2)",
            orig["topic"],
            orig["niche"],
            orig["language"],
            "motion_cards" if orig["style"] == "direct_upload" else orig["style"],
            orig["hook_used"],
            orig["cta_keyword"],
            orig["platforms_json"],
            today_iso,
            orig["scheduled_time"],
            orig.get("bgm_mood") or "tech_pulse",
            float(orig.get("bgm_volume") or 0.14),
            now,
            now,
        ),
    )
    new_id = cur.lastrowid
    conn.commit()
    created = conn.execute("SELECT * FROM reels WHERE id = ?", (new_id,)).fetchone()
    conn.close()
    background_tasks.add_task(execute_reel_pipeline, new_id, True, user["id"])
    return _serialize_reel(created, include_logs=True)


@app.post("/api/reels/generate")
async def generate_reel(
    req: ReelCreateRequest,
    request: Request,
    background_tasks: BackgroundTasks,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    from app.services.content_selector_service import smart_select_hook, smart_select_topic

    ws_id = _get_workspace_id(request, user)
    settings = get_all_settings(raw=True, user_id=user["id"])

    topic, niche, used_topic_id, _topic_reason = smart_select_topic(
        user_id=user["id"],
        workspace_id=ws_id,
        language=req.language,
        settings=settings,
        req_topic=req.topic or "",
        req_topic_id=req.topic_id,
        req_niche=req.niche or "",
    )
    hook_text, used_hook_id, _hook_reason = smart_select_hook(
        user_id=user["id"],
        workspace_id=ws_id,
        topic=topic,
        language=req.language,
        settings=settings,
        req_hook=req.custom_hook or "",
        req_hook_id=req.hook_id,
        topic_row_id=used_topic_id,
    )

    conn = get_connection()
    if used_topic_id:
        conn.execute("UPDATE content_map SET status = 'made' WHERE id = ?", (used_topic_id,))
    if used_hook_id:
        conn.execute("UPDATE hook_bank SET times_used = times_used + 1 WHERE id = ?", (used_hook_id,))

    now = utc_now()
    sched_date = (req.scheduled_date or datetime.now(timezone.utc).date().isoformat()).strip()
    bgm_mood = (req.bgm_mood or settings.get("bgm_default_mood", "tech_pulse")).strip()
    bgm_vol = float(settings.get("bgm_volume") or 0.14)

    cur = conn.execute(
        """
        INSERT INTO reels (
            user_id, workspace_id, title, topic, niche, language, style, hook_used, cta_keyword,
            status, current_step, progress, platforms_json, scheduled_date, scheduled_time,
            bgm_mood, bgm_volume, approval_status, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', 'queued', 5, ?, ?, ?, ?, ?, 'pending', ?, ?)
        """,
        (
            user["id"],
            ws_id,
            topic[:55],
            topic,
            niche,
            req.language,
            req.style,
            hook_text,
            req.cta_keyword,
            json.dumps(req.platforms),
            sched_date,
            req.scheduled_time,
            bgm_mood,
            bgm_vol,
            now,
            now,
        ),
    )
    reel_id = cur.lastrowid
    conn.commit()
    row = conn.execute("SELECT * FROM reels WHERE id = ?", (reel_id,)).fetchone()
    conn.close()

    background_tasks.add_task(execute_reel_pipeline, reel_id, req.auto_send_telegram, user["id"])
    return _serialize_reel(row, include_logs=True)


@app.post("/api/reels/upload")
async def upload_direct_video(
    request: Request,
    video: UploadFile = File(...),
    cover: UploadFile | None = File(None),
    title: str = Form("Uploaded Video"),
    caption: str = Form(""),
    platforms: str = Form("instagram,facebook_reels,tiktok,youtube_shorts"),
    scheduled_date: str = Form(""),
    scheduled_time: str = Form("19:00"),
    publish_mode: str = Form("schedule_now"),  # schedule_now | send_approval
    auto_send_telegram: str = Form("true"),
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    """Mode 2: Direct Video Upload & Multi-Channel Schedule from Web App."""
    ws_id = _get_workspace_id(request, user)
    settings = get_all_settings(raw=True, user_id=user["id"])
    plat_list = [p.strip() for p in platforms.split(",") if p.strip()] or ["instagram"]
    now = utc_now()
    clean_title = (title or video.filename or "Uploaded Video").strip()[:55]
    initial_status = "published" if publish_mode == "schedule_now" else "ready_for_approval"
    approval_st = "approved" if publish_mode == "schedule_now" else "pending"
    clean_date = (scheduled_date or datetime.now(timezone.utc).date().isoformat()).strip()

    conn = get_connection()
    cur = conn.execute(
        """
        INSERT INTO reels (
            user_id, workspace_id, title, topic, niche, language, style, hook_used, caption, cta_keyword,
            status, current_step, progress, platforms_json, scheduled_date, scheduled_time,
            bgm_mood, approval_status, created_at, updated_at
        )
        VALUES (?, ?, ?, 'Direct Video Upload', ?, ?, 'direct_upload', 'Direct Upload', ?, '', ?, ?, 100, ?, ?, ?, 'none', ?, ?, ?)
        """,
        (
            user["id"],
            ws_id,
            clean_title,
            settings.get("default_niche", "Creator"),
            settings.get("default_language", "en"),
            caption.strip() or clean_title,
            initial_status,
            "published" if publish_mode == "schedule_now" else "awaiting_approval",
            json.dumps(plat_list),
            clean_date,
            scheduled_time,
            approval_st,
            now,
            now,
        ),
    )
    reel_id = cur.lastrowid
    conn.commit()

    rdir = MEDIA_DIR / f"reel_{reel_id}"
    rdir.mkdir(parents=True, exist_ok=True)
    vfile = rdir / "final_reel.mp4"
    cfile = rdir / "cover.png"

    vid_bytes = await video.read()
    if not vid_bytes:
        conn.execute("DELETE FROM reels WHERE id = ?", (reel_id,))
        conn.commit()
        conn.close()
        raise HTTPException(400, "Uploaded video file is empty.")
    vfile.write_bytes(vid_bytes)

    if cover is not None:
        cov_bytes = await cover.read()
        if cov_bytes:
            cfile.write_bytes(cov_bytes)

    dur = extract_video_metadata_and_cover(vfile, cfile if not cfile.exists() else (rdir / "auto_thumb.png"))
    if not cfile.exists() and (rdir / "auto_thumb.png").exists():
        (rdir / "auto_thumb.png").rename(cfile)

    rel_v = f"/media/reel_{reel_id}/final_reel.mp4"
    rel_c = f"/media/reel_{reel_id}/cover.png" if cfile.exists() else ""

    pub_res: Dict[str, Any] = {}
    tg_sent = 0
    if publish_mode == "schedule_now":
        pub_res = await dispatch_publish(
            {"id": reel_id, "title": clean_title, "caption": caption.strip() or clean_title, "video_path": rel_v},
            plat_list,
            scheduled_time,
            settings,
            scheduled_date=clean_date,
        )
        log_pipeline(
            reel_id,
            "Direct Upload Scheduler",
            "completed",
            f"Uploaded ({dur}s) & scheduled for {clean_date} {scheduled_time} ({pub_res.get('mode')}).",
            pub_res,
        )
    else:
        if auto_send_telegram.lower() == "true":
            tg_res = await send_reel_for_approval(
                settings=settings,
                reel_id=reel_id,
                title=clean_title,
                caption=caption.strip() or clean_title,
                scheduled_time=scheduled_time,
                video_path=vfile,
            )
            if tg_res.get("sent"):
                tg_sent = 1
        log_pipeline(
            reel_id,
            "Direct Upload",
            "completed",
            f"Uploaded ({dur}s) and queued for 1-Tap approval ({scheduled_time}).",
        )

    conn.execute(
        """
        UPDATE reels
        SET video_path=?, cover_path=?, duration_sec=?, telegram_sent=?, publish_result_json=?, updated_at=?
        WHERE id=?
        """,
        (rel_v, rel_c, dur, tg_sent, json.dumps(pub_res), utc_now(), reel_id),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM reels WHERE id = ?", (reel_id,)).fetchone()
    conn.close()
    return _serialize_reel(row, include_logs=True)


async def _bg_dispatch_approved_reel(
    reel_id: int,
    user_id: int,
    platforms: List[str],
    sched_date: str,
    sched_time: str,
) -> None:
    """Runs live social media upload in background so Approve returns instantaneously (<40ms) with live status."""
    conn = get_connection()
    row = conn.execute("SELECT * FROM reels WHERE id = ?", (reel_id,)).fetchone()
    conn.close()
    if not row:
        return
    reel = dict(row)
    settings = get_all_settings(raw=True, user_id=user_id)
    try:
        pub_res = await dispatch_publish(reel, platforms, sched_time, settings, scheduled_date=sched_date, force_now=True)
    except Exception as exc:
        pub_res = {
            "mode": "publish_failed",
            "dispatched": False,
            "errors": {"publisher": str(exc)[:220]},
            "failed_channels": platforms,
            "succeeded_channels": [],
            "live_urls": {},
        }

    conn2 = get_connection()
    conn2.execute(
        "UPDATE reels SET publish_result_json = ?, updated_at = ? WHERE id = ?",
        (json.dumps(pub_res, ensure_ascii=False), utc_now(), reel_id),
    )
    conn2.commit()
    conn2.close()

    if pub_res.get("mode") == "live_published":
        urls = ", ".join(pub_res.get("live_urls", {}).values())
        msg = f"Published live to {', '.join(pub_res.get('live_urls', {}).keys())} ✓ {urls}".strip()
        log_pipeline(reel_id, "Publisher Agent", "completed", msg, pub_res)
    elif pub_res.get("errors"):
        msg = "Publish notice: " + " | ".join(f"{k}: {v}" for k, v in pub_res["errors"].items())
        log_pipeline(reel_id, "Publisher Agent", "failed", msg, pub_res)
        try:
            await send_publish_status_alert(settings, reel_id, reel.get("title", ""), pub_res)
        except Exception:
            pass
    else:
        log_pipeline(reel_id, "Publisher Agent", "completed", f"Approved for {', '.join(platforms)} ({sched_time}).", pub_res)


@app.post("/api/reels/{reel_id}/approve")
async def approve_reel(
    reel_id: int,
    req: ReelApproveRequest,
    background_tasks: BackgroundTasks,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    row = conn.execute("SELECT * FROM reels WHERE id = ?", (reel_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(404, "Reel not found")
    reel = dict(row)

    if req.action == "reject":
        conn.execute(
            "UPDATE reels SET approval_status = 'rejected', status = 'rejected', updated_at = ? WHERE id = ?",
            (utc_now(), reel_id),
        )
        conn.commit()
        conn.close()
        log_pipeline(reel_id, "Human Approval", "rejected", "Reel rejected in Studio review.")
        from app.services.audit_service import record_audit_event
        record_audit_event(user["id"], int(reel.get("workspace_id") or 1), user.get("full_name") or "User", "web", "reel_rejected", f"Declined Reel #{reel_id} ('{str(reel.get('title') or '')[:55]}')", "reel", str(reel_id))
        return {"ok": True, "status": "rejected"}

    if req.action in ("unschedule", "decline_schedule"):
        # Moves a scheduled / waiting / failed item cleanly back to Ready for Approval (cancels auto-publish!)
        conn.execute(
            """
            UPDATE reels
            SET approval_status = 'pending',
                status = 'ready_for_approval',
                current_step = 'awaiting_approval',
                publish_result_json = '{}',
                updated_at = ?
            WHERE id = ?
            """,
            (utc_now(), reel_id),
        )
        conn.commit()
        updated = conn.execute("SELECT * FROM reels WHERE id = ?", (reel_id,)).fetchone()
        conn.close()
        log_pipeline(reel_id, "Schedule Cancelled", "completed", "Moved back to Ready for Approval (unscheduled).")
        return _serialize_reel(updated, include_logs=True)

    platforms = req.platforms or json.loads(reel["platforms_json"] or '["instagram","facebook_reels","tiktok","youtube_shorts"]')
    sched = req.scheduled_time or reel["scheduled_time"] or "19:00"
    sched_date = req.scheduled_date or reel.get("scheduled_date") or datetime.now().date().isoformat()

    # Check immediately if scheduled time is in the future vs due right now!
    is_future = False
    try:
        target_dt = datetime.strptime(f"{sched_date} {sched}", "%Y-%m-%d %H:%M")
        is_future = target_dt > datetime.now()
    except Exception:
        is_future = False

    if is_future:
        pub_res: Dict[str, Any] = {
            "mode": "scheduled_waiting",
            "dispatched": False,
            "scheduled_date": sched_date,
            "scheduled_time": sched,
            "platforms": platforms,
            "live_urls": {},
            "errors": {},
            "succeeded_channels": [],
            "failed_channels": [],
        }
        msg = f"Approved & queued for auto-publish on {sched_date} at {sched} across {', '.join(platforms)}."
    else:
        pub_res = {
            "mode": "publishing_live",
            "dispatched": False,
            "scheduled_date": sched_date,
            "scheduled_time": sched,
            "platforms": platforms,
            "live_urls": {},
            "errors": {},
            "succeeded_channels": [],
            "failed_channels": [],
            "message": f"Approved ✓ Uploading live to {', '.join(platforms)}...",
        }
        msg = f"Approved ✓ Uploading live to {', '.join(platforms)} in background..."

    conn.execute(
        """
        UPDATE reels
        SET approval_status = 'approved',
            status = 'published',
            current_step = 'published',
            scheduled_date = ?,
            scheduled_time = ?,
            platforms_json = ?,
            publish_result_json = ?,
            updated_at = ?
        WHERE id = ?
        """,
        (sched_date, sched, json.dumps(platforms), json.dumps(pub_res), utc_now(), reel_id),
    )
    conn.commit()
    updated = conn.execute("SELECT * FROM reels WHERE id = ?", (reel_id,)).fetchone()
    conn.close()

    log_pipeline(reel_id, "Human Approval", "completed", msg, pub_res)
    from app.services.audit_service import record_audit_event
    record_audit_event(
        user["id"],
        int(reel.get("workspace_id") or 1),
        user.get("full_name") or "User",
        "web",
        "reel_approved",
        f"Approved Reel #{reel_id} ('{str(reel.get('title') or '')[:55]}') for {sched_date} {sched}",
        "reel",
        str(reel_id),
    )
    if not is_future:
        background_tasks.add_task(_bg_dispatch_approved_reel, reel_id, user["id"], platforms, sched_date, sched)

    return _serialize_reel(updated, include_logs=True)


@app.post("/api/reels/{reel_id}/publish-now")
async def publish_reel_now(
    reel_id: int,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    """Immediately uploads an approved/ready reel live to connected channels (YouTube Shorts, Facebook Reels, Postiz)."""
    conn = get_connection()
    row = conn.execute("SELECT * FROM reels WHERE id = ? AND user_id = ?", (reel_id, user["id"])).fetchone()
    if not row:
        conn.close()
        raise HTTPException(404, "Reel not found")
    reel = dict(row)
    settings = get_all_settings(raw=True, user_id=user["id"])
    platforms = json.loads(reel.get("platforms_json") or '["youtube_shorts","facebook_reels"]')
    now_dt = datetime.now()
    pub_res = await dispatch_publish(
        reel,
        platforms,
        now_dt.strftime("%H:%M"),
        settings,
        scheduled_date=now_dt.date().isoformat(),
        force_now=True,
    )
    conn.execute(
        """
        UPDATE reels
        SET approval_status = 'approved',
            status = 'published',
            current_step = 'published',
            publish_result_json = ?,
            updated_at = ?
        WHERE id = ?
        """,
        (json.dumps(pub_res, ensure_ascii=False), utc_now(), reel_id),
    )
    conn.commit()
    updated = conn.execute("SELECT * FROM reels WHERE id = ?", (reel_id,)).fetchone()
    conn.close()

    if pub_res.get("mode") == "live_published":
        urls = ", ".join(pub_res.get("live_urls", {}).values())
        log_pipeline(reel_id, "Live Publisher", "completed", f"Published live now ✓ {urls}", pub_res)
    elif pub_res.get("errors"):
        err_msg = " | ".join(f"{k}: {v}" for k, v in pub_res["errors"].items())
        log_pipeline(reel_id, "Live Publisher", "failed", err_msg, pub_res)
        await send_publish_status_alert(settings, reel_id, reel.get("title", ""), pub_res)
    else:
        log_pipeline(reel_id, "Live Publisher", "completed", "Dispatched live.", pub_res)
    from app.services.audit_service import record_audit_event
    record_audit_event(
        user["id"],
        int(reel.get("workspace_id") or 1),
        user.get("full_name") or "User",
        "web",
        "reel_published",
        f"Published Reel #{reel_id} immediately ({pub_res.get('mode', 'done')})",
        "reel",
        str(reel_id),
    )
    return _serialize_reel(updated, include_logs=True)


@app.post("/api/reels/{reel_id}/retry-publish")
async def retry_reel_publish(
    reel_id: int,
    payload: Optional[Dict[str, Any]] = None,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    """
    Retries ONLY failed or specifically requested social channels — preserves already-published channels
    so videos are NEVER double-posted!
    """
    conn = get_connection()
    row = conn.execute("SELECT * FROM reels WHERE id = ? AND user_id = ?", (reel_id, user["id"])).fetchone()
    if not row:
        conn.close()
        raise HTTPException(404, "Reel not found")
    reel = dict(row)
    settings = get_all_settings(raw=True, user_id=user["id"])
    all_platforms = json.loads(reel.get("platforms_json") or '["youtube_shorts","facebook_reels"]')
    prev_pub = json.loads(reel.get("publish_result_json") or "{}")

    req_channels = (payload or {}).get("channels") if isinstance(payload, dict) else None
    if req_channels and isinstance(req_channels, list):
        target_channels = [str(c) for c in req_channels if str(c).strip()]
    else:
        target_channels = prev_pub.get("failed_channels") or list((prev_pub.get("errors") or {}).keys()) or all_platforms

    now_dt = datetime.now()
    pub_res = await dispatch_publish(
        reel,
        all_platforms,
        now_dt.strftime("%H:%M"),
        settings,
        scheduled_date=reel.get("scheduled_date") or now_dt.date().isoformat(),
        force_now=True,
        existing_result=prev_pub,
        only_platforms=target_channels,
    )
    conn.execute(
        "UPDATE reels SET publish_result_json = ?, updated_at = ? WHERE id = ?",
        (json.dumps(pub_res, ensure_ascii=False), utc_now(), reel_id),
    )
    conn.commit()
    updated = conn.execute("SELECT * FROM reels WHERE id = ?", (reel_id,)).fetchone()
    conn.close()

    if pub_res.get("mode") == "live_published":
        log_pipeline(reel_id, "Manual Retry Publisher", "completed", f"Retried {', '.join(target_channels)} — all channels live ✓", pub_res)
    else:
        err_msg = " | ".join(f"{k}: {v}" for k, v in (pub_res.get("errors") or {}).items())
        log_pipeline(reel_id, "Manual Retry Publisher", "failed", f"Retried {', '.join(target_channels)}: {err_msg}", pub_res)
    return _serialize_reel(updated, include_logs=True)


@app.post("/api/reels/{reel_id}/dismiss-publish-errors")
async def dismiss_reel_publish_errors(
    reel_id: int,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    """Marks remaining failed channel errors as dismissed/skipped for a partially published reel."""
    conn = get_connection()
    row = conn.execute("SELECT * FROM reels WHERE id = ? AND user_id = ?", (reel_id, user["id"])).fetchone()
    if not row:
        conn.close()
        raise HTTPException(404, "Reel not found")
    prev_pub = json.loads(row["publish_result_json"] or "{}")
    prev_pub["dismissed"] = True
    prev_pub["errors"] = {}
    prev_pub["error_hints"] = {}
    prev_pub["failed_channels"] = []
    if prev_pub.get("succeeded_channels"):
        prev_pub["mode"] = "live_published"
    conn.execute(
        "UPDATE reels SET publish_result_json = ?, updated_at = ? WHERE id = ?",
        (json.dumps(prev_pub, ensure_ascii=False), utc_now(), reel_id),
    )
    conn.commit()
    updated = conn.execute("SELECT * FROM reels WHERE id = ?", (reel_id,)).fetchone()
    conn.close()
    return _serialize_reel(updated, include_logs=True)


@app.post("/api/reels/{reel_id}/cover")
async def upload_custom_reel_cover(
    reel_id: int,
    cover: UploadFile = File(...),
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    """Replaces a reel's cover thumbnail (cover.png) with a user-uploaded custom image for YT/FB/IG."""
    conn = get_connection()
    row = conn.execute("SELECT * FROM reels WHERE id = ? AND user_id = ?", (reel_id, user["id"])).fetchone()
    if not row:
        conn.close()
        raise HTTPException(404, "Reel not found")

    raw_bytes = await cover.read()
    if not raw_bytes or len(raw_bytes) > 15 * 1024 * 1024:
        conn.close()
        raise HTTPException(400, "Cover image must be a valid image under 15 MB.")

    rdir = MEDIA_DIR / f"reel_{reel_id}"
    rdir.mkdir(parents=True, exist_ok=True)
    cfile = rdir / "cover.png"
    try:
        import io
        from PIL import Image

        with Image.open(io.BytesIO(raw_bytes)) as im:
            im.convert("RGB").save(cfile, format="PNG", optimize=True)
    except Exception:
        conn.close()
        raise HTTPException(400, "Unsupported image file — please upload a PNG, JPG, or WebP image.")

    rel_c = f"/media/reel_{reel_id}/cover.png"
    conn.execute("UPDATE reels SET cover_path = ?, updated_at = ? WHERE id = ?", (rel_c, utc_now(), reel_id))
    conn.commit()
    updated = conn.execute("SELECT * FROM reels WHERE id = ?", (reel_id,)).fetchone()
    conn.close()

    social_sync: Dict[str, Any] = {"attempted": False, "synced": [], "failed": {}, "unsupported": {}}
    try:
        from app.services.publisher_service import sync_edit_to_live_socials

        settings = get_all_settings(raw=True, user_id=user["id"])
        social_sync = await sync_edit_to_live_socials(dict(updated), settings, sync_cover=True)
    except Exception:
        pass

    log_pipeline(
        reel_id,
        "Cover Designer",
        "completed",
        "Custom cover thumbnail uploaded"
        + (f" & synced live to {', '.join(social_sync['synced'])}" if social_sync.get("synced") else "")
        + " ✓",
    )
    out = _serialize_reel(updated, include_logs=True)
    out["social_sync"] = social_sync
    return out


@app.post("/api/reels/{reel_id}/telegram")
async def resend_telegram(
    reel_id: int,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    row = conn.execute("SELECT * FROM reels WHERE id = ?", (reel_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(404, "Reel not found")
    settings = get_all_settings(raw=True, user_id=user["id"])
    video_file = MEDIA_DIR / f"reel_{reel_id}" / "final_reel.mp4"
    res = await send_reel_for_approval(
        settings=settings,
        reel_id=reel_id,
        title=row["title"],
        caption=row["caption"],
        scheduled_time=row["scheduled_time"],
        video_path=video_file,
    )
    if res.get("sent"):
        conn = get_connection()
        conn.execute("UPDATE reels SET telegram_sent = 1, updated_at = ? WHERE id = ?", (utc_now(), reel_id))
        conn.commit()
        conn.close()
    return res


@app.post("/api/reels/{reel_id}/analytics")
async def update_reel_analytics(
    reel_id: int,
    req: ReelAnalyticsUpdate,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    row = conn.execute("SELECT * FROM reels WHERE id = ?", (reel_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(404, "Reel not found")

    settings = get_all_settings(raw=True, user_id=user["id"])
    ab_limit = max(1, min(5, int(settings.get("hit_ab_hooks_count") or 3)))
    verdict = "hit" if req.views >= req.hit_threshold_views else "flop"
    fb, engine = await generate_analytics_feedback(
        settings=settings,
        reel_title=row["title"],
        hook_used=row["hook_used"],
        views=req.views,
        shares=req.shares,
        saves=req.saves,
        follows=req.follows,
        verdict=verdict,
        language=row["language"],
    )

    ab_hooks = fb.get("ab_hooks", [])
    lesson_text = fb.get("lesson", "")
    lesson_cat = fb.get("lesson_category", "hook")
    now = utc_now()

    conn.execute(
        """
        UPDATE reels
        SET views = ?, shares = ?, saves = ?, follows = ?,
            verdict = ?, ab_hooks_json = ?, updated_at = ?
        WHERE id = ?
        """,
        (req.views, req.shares, req.saves, req.follows, verdict, json.dumps(ab_hooks, ensure_ascii=False), now, reel_id),
    )

    if lesson_text:
        conn.execute(
            "INSERT INTO lessons (user_id, workspace_id, lesson_text, category, impact, source_reel_id, created_at) VALUES (?, ?, ?, ?, 'high', ?, ?)",
            (user["id"], row["workspace_id"] or 1, lesson_text, lesson_cat, reel_id, now),
        )
    if verdict == "hit" and ab_hooks:
        for h in ab_hooks[:ab_limit]:
            conn.execute(
                """
                INSERT INTO hook_bank (user_id, workspace_id, hook_text, category, language, outlier_multiplier, is_winner, created_at)
                VALUES (?, ?, ?, 'A/B Hit Variant', ?, 12.0, 1, ?)
                """,
                (user["id"], row["workspace_id"] or 1, h, row["language"], now),
            )
    conn.commit()
    updated = conn.execute("SELECT * FROM reels WHERE id = ?", (reel_id,)).fetchone()
    conn.close()

    log_pipeline(
        reel_id,
        "Analytics & Lesson Agent",
        "completed",
        f"Verdict: {verdict.upper()} ({req.views:,} views). Fed lesson back into Content Map via {engine}.",
        {"verdict": verdict, "lesson": lesson_text, "ab_hooks_created": len(ab_hooks)},
    )
    return _serialize_reel(updated, include_logs=True)


@app.delete("/api/reels/{reel_id}")
async def delete_reel(
    reel_id: int,
    delete_remote: bool = True,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    row = conn.execute("SELECT * FROM reels WHERE id = ? AND user_id = ?", (reel_id, user["id"])).fetchone()
    if not row:
        conn.close()
        raise HTTPException(404, "Reel not found")
    reel_dict = dict(row)

    social_delete: Dict[str, Any] = {"attempted": False, "deleted": [], "failed": {}, "unsupported": {}}
    if delete_remote:
        try:
            from app.services.publisher_service import delete_from_live_socials

            settings = get_all_settings(raw=True, user_id=user["id"])
            social_delete = await delete_from_live_socials(reel_dict, settings)
        except Exception as exc:
            social_delete = {"attempted": True, "deleted": [], "failed": {"delete": str(exc)[:120]}, "unsupported": {}}

    conn.execute("DELETE FROM reels WHERE id = ? AND user_id = ?", (reel_id, user["id"]))
    conn.commit()
    conn.close()
    reel_dir = MEDIA_DIR / f"reel_{reel_id}"
    if reel_dir.exists():
        shutil.rmtree(reel_dir, ignore_errors=True)

    from app.services.audit_service import record_audit_event
    del_note = f" & removed live from {', '.join(social_delete['deleted'])}" if social_delete.get("deleted") else ""
    record_audit_event(
        user["id"],
        int(reel_dict.get("workspace_id") or 1),
        user.get("full_name") or user.get("email") or "User",
        "web",
        "reel_deleted",
        f"Deleted Reel #{reel_id} ('{str(reel_dict.get('title') or '')[:50]}'){del_note}",
        "reel",
        str(reel_id),
        meta={"social_delete": social_delete},
    )
    return {"deleted": reel_id, "social_delete": social_delete}


def _resolve_legal_contact_email(request: Request) -> str:
    try:
        conn = get_connection()
        row = conn.execute("SELECT email FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1").fetchone()
        conn.close()
        if row and row["email"]:
            return str(row["email"]).strip()
    except Exception:
        pass
    host = (request.headers.get("host") or "studio.awcbd.org").split(":")[0]
    return f"support@{host}"


@app.get("/privacy", response_class=HTMLResponse)
@app.get("/privacy-policy", response_class=HTMLResponse)
async def public_privacy_policy(request: Request) -> HTMLResponse:
    from app.services.legal_pages_service import render_privacy_policy_html

    origin = _build_public_origin(request)
    email = _resolve_legal_contact_email(request)
    return HTMLResponse(content=render_privacy_policy_html(origin, email))


@app.get("/terms", response_class=HTMLResponse)
@app.get("/terms-of-service", response_class=HTMLResponse)
async def public_terms_of_service(request: Request) -> HTMLResponse:
    from app.services.legal_pages_service import render_terms_of_service_html

    origin = _build_public_origin(request)
    email = _resolve_legal_contact_email(request)
    return HTMLResponse(content=render_terms_of_service_html(origin, email))


def _resolve_tiktok_verification_sig() -> str:
    """Reads TikTok URL/Domain verification signature dynamically from UI Settings DB (zero .env needed!)."""
    raw = ""
    try:
        conn = get_connection()
        key_col = "`key`" if DB_ENGINE == "mysql" else "key"
        row = conn.execute(
            f"SELECT value FROM user_settings WHERE {key_col} = 'tiktok_site_verification' AND TRIM(value) != '' ORDER BY updated_at DESC LIMIT 1"
        ).fetchone()
        if not row:
            row = conn.execute(
                f"SELECT value FROM settings WHERE {key_col} = 'tiktok_site_verification' AND TRIM(value) != '' LIMIT 1"
            ).fetchone()
        conn.close()
        if row and row["value"]:
            raw = str(row["value"]).strip()
    except Exception:
        pass

    if not raw:
        raw = (os.getenv("TIKTOK_SITE_VERIFICATION") or "").strip()
    if not raw:
        return ""
    if raw.startswith("tiktok-developers-site-verification="):
        return raw
    return f"tiktok-developers-site-verification={raw}"


@app.get("/tiktok{verify_id}.txt", response_class=PlainTextResponse)
@app.get("/terms/tiktok{verify_id}.txt", response_class=PlainTextResponse)
@app.get("/privacy/tiktok{verify_id}.txt", response_class=PlainTextResponse)
async def tiktok_domain_verification_file(verify_id: str) -> PlainTextResponse:
    sig = _resolve_tiktok_verification_sig()
    if not sig:
        raise HTTPException(
            404,
            "TikTok verification signature not configured yet. Paste it in Settings -> Social Channels -> TikTok -> Apps.",
        )
    return PlainTextResponse(content=sig, media_type="text/plain")


# Serve built frontend automatically when available
FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST / "assets")), name="frontend_assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path.startswith("media/"):
            raise HTTPException(404)
        candidate = FRONTEND_DIST / full_path
        if candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))

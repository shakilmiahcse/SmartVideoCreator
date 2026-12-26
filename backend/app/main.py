from __future__ import annotations

import json
import shutil
from pathlib import Path
from typing import Any, Dict

from fastapi import BackgroundTasks, Depends, FastAPI, File, Form, HTTPException, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.database import (
    MEDIA_DIR,
    get_all_settings,
    get_connection,
    init_db,
    log_pipeline,
    provision_user_default_settings,
    reset_user_recommended_settings,
    update_settings,
    utc_now,
)
from app.models import (
    AdminUserRoleRequest,
    ChangePasswordRequest,
    HookCreateRequest,
    LessonCreateRequest,
    LoginRequest,
    ReelAnalyticsUpdate,
    ReelApproveRequest,
    ReelCreateRequest,
    RegisterRequest,
    ResearchOutlierCreate,
    SettingsUpdateRequest,
    TestConnectionRequest,
    TopicCreateRequest,
    TopicStatusUpdate,
    YouTubeResearchRequest,
)
from app.services.auth_service import (
    create_access_token,
    ensure_default_admin,
    get_current_user,
    hash_password,
    require_admin_user,
    require_approved_user,
    serialize_user,
    verify_password,
)
from app.services.demo_seed_service import seed_rich_demo_data
from app.services.llm_service import generate_analytics_feedback, resolve_active_llm, test_llm_provider
from app.services.pipeline_service import execute_reel_pipeline
from app.services.publisher_service import (
    dispatch_publish,
    fetch_youtube_outliers,
    test_facebook_connection,
    test_instagram_connection,
    test_manychat_connection,
    test_postiz_connection,
    test_tiktok_connection,
    test_youtube_connection,
)
from app.services.telegram_service import (
    extract_video_metadata_and_cover,
    send_reel_for_approval,
    sync_telegram_inbox,
    test_telegram_connection,
)
from app.services.tts_service import test_elevenlabs_connection

init_db()
ensure_default_admin()
seed_rich_demo_data(force=False)

app = FastAPI(title="ReelForge AI — Autonomous Reel Factory", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _set_auth_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key="reelforge_token",
        value=token,
        httponly=True,
        samesite="lax",
        max_age=60 * 60 * 24 * 7,
        path="/",
    )


def _serialize_reel(row: Any, include_logs: bool = False) -> Dict[str, Any]:
    d = dict(row)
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
        d["logs"] = [
            {
                "id": l["id"],
                "agent_name": l["agent_name"],
                "status": l["status"],
                "message": l["message"],
                "meta": json.loads(l["meta_json"] or "{}"),
                "created_at": l["created_at"],
            }
            for l in logs
        ]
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
    # Auto-save all recommended business defaults for this new user immediately on registration!
    provision_user_default_settings(user["id"])
    token = create_access_token(user["id"], user["email"], user["role"])
    _set_auth_cookie(response, token)
    return {
        "token": token,
        "user": user,
        "message": "Registration submitted! Recommended studio settings have been pre-configured. Access unlocks upon admin approval.",
    }


@app.post("/api/auth/login")
async def login(req: LoginRequest, response: Response) -> Dict[str, Any]:
    email = req.email.strip().lower()
    conn = get_connection()
    row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    if not row or not verify_password(req.password, row["password_hash"]):
        conn.close()
        raise HTTPException(401, "Invalid email or password.")
    conn.execute("UPDATE users SET last_login_at = ? WHERE id = ?", (utc_now(), row["id"]))
    conn.commit()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (row["id"],)).fetchone()
    conn.close()
    user = serialize_user(row)
    token = create_access_token(user["id"], user["email"], user["role"])
    _set_auth_cookie(response, token)
    return {"token": token, "user": user}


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


# ---------------- STUDIO HEALTH (APPROVED USERS ONLY) ---------------- #
@app.get("/api/health")
async def health(user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    settings = get_all_settings(raw=True, user_id=user["id"])
    provider, _, model = resolve_active_llm(settings)
    ffmpeg_ok = bool(shutil.which("ffmpeg"))
    conn = get_connection()
    stats = {
        "total_reels": conn.execute("SELECT COUNT(*) FROM reels").fetchone()[0],
        "ready_approval": conn.execute("SELECT COUNT(*) FROM reels WHERE status = 'ready_for_approval'").fetchone()[0],
        "published_reels": conn.execute("SELECT COUNT(*) FROM reels WHERE status = 'published'").fetchone()[0],
        "hooks_count": conn.execute("SELECT COUNT(*) FROM hook_bank").fetchone()[0],
        "topics_pending": conn.execute("SELECT COUNT(*) FROM content_map WHERE status = 'not_yet'").fetchone()[0],
        "lessons_count": conn.execute("SELECT COUNT(*) FROM lessons").fetchone()[0],
        "total_views": conn.execute("SELECT COALESCE(SUM(views), 0) FROM reels").fetchone()[0],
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
            "postiz_api_key",
            "meta_access_token",
            "facebook_page_access_token",
            "tiktok_access_token",
            "manychat_api_key",
        )
        if settings.get(k, "").strip()
    ]

    return {
        "status": "online",
        "ffmpeg_available": ffmpeg_ok,
        "active_llm": {"provider": provider, "model": model},
        "tts_provider": settings.get("tts_provider", "edge_tts"),
        "image_provider": settings.get("image_provider", "motion_cards"),
        "configured_api_count": len(configured_keys),
        "configured_apis": configured_keys,
        "stats": stats,
    }


# ---------------- SETTINGS / API VAULT (PER-USER CONFIGURABLE) ---------------- #
@app.get("/api/settings")
async def get_settings(user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    return get_all_settings(raw=False, user_id=user["id"])


@app.put("/api/settings")
async def put_settings(
    req: SettingsUpdateRequest,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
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
    p = req.provider.lower()
    if p in ("claude", "gemini", "openai"):
        return await test_llm_provider(p, settings)
    if p == "elevenlabs":
        return await test_elevenlabs_connection(settings)
    if p == "telegram":
        return await test_telegram_connection(settings)
    if p == "youtube":
        return await test_youtube_connection(settings)
    if p == "facebook":
        return await test_facebook_connection(settings)
    if p == "instagram":
        return await test_instagram_connection(settings)
    if p == "tiktok":
        return await test_tiktok_connection(settings)
    if p == "postiz":
        return await test_postiz_connection(settings)
    if p == "manychat":
        return await test_manychat_connection(settings)
    return {"ok": False, "message": f"Test not supported for '{p}'."}


@app.post("/api/telegram/sync")
async def telegram_sync(user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    settings = get_all_settings(raw=True, user_id=user["id"])
    return await sync_telegram_inbox(settings, user["id"])


# ---------------- HOOK BANK ---------------- #
@app.get("/api/hooks")
async def list_hooks(
    page: int = 1,
    page_size: int = 50,
    search: str = "",
    language: str = "",
    category: str = "",
    _: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    where, params = [], []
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
    clause = f"WHERE {' AND '.join(where)}" if where else ""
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


@app.post("/api/hooks")
async def create_hook(
    req: HookCreateRequest,
    _: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    cur = conn.execute(
        """
        INSERT INTO hook_bank (hook_text, category, language, outlier_multiplier, is_winner, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (req.hook_text.strip(), req.category, req.language, req.outlier_multiplier, 1 if req.is_winner else 0, utc_now()),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM hook_bank WHERE id = ?", (cur.lastrowid,)).fetchone()
    conn.close()
    return dict(row)


@app.delete("/api/hooks/{hook_id}")
async def delete_hook(hook_id: int, _: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    conn = get_connection()
    conn.execute("DELETE FROM hook_bank WHERE id = ?", (hook_id,))
    conn.commit()
    conn.close()
    return {"deleted": hook_id}


# ---------------- CONTENT MAP ---------------- #
@app.get("/api/topics")
async def list_topics(
    page: int = 1,
    page_size: int = 50,
    search: str = "",
    status: str = "",
    language: str = "",
    _: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    where, params = [], []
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
    clause = f"WHERE {' AND '.join(where)}" if where else ""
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
    _: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    cur = conn.execute(
        """
        INSERT INTO content_map (topic, niche, status, language, outlier_score, notes, created_at)
        VALUES (?, ?, 'not_yet', ?, ?, ?, ?)
        """,
        (req.topic.strip(), req.niche, req.language, req.outlier_score, req.notes, utc_now()),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM content_map WHERE id = ?", (cur.lastrowid,)).fetchone()
    conn.close()
    return dict(row)


@app.patch("/api/topics/{topic_id}")
async def patch_topic(
    topic_id: int,
    req: TopicStatusUpdate,
    _: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    conn.execute("UPDATE content_map SET status = ? WHERE id = ?", (req.status, topic_id))
    conn.commit()
    row = conn.execute("SELECT * FROM content_map WHERE id = ?", (topic_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(404, "Topic not found")
    return dict(row)


@app.delete("/api/topics/{topic_id}")
async def delete_topic(topic_id: int, _: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    conn = get_connection()
    conn.execute("DELETE FROM content_map WHERE id = ?", (topic_id,))
    conn.commit()
    conn.close()
    return {"deleted": topic_id}


# ---------------- LESSONS ---------------- #
@app.get("/api/lessons")
async def list_lessons(_: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    conn = get_connection()
    rows = conn.execute("SELECT * FROM lessons ORDER BY id DESC").fetchall()
    conn.close()
    return {"items": [dict(r) for r in rows]}


@app.post("/api/lessons")
async def create_lesson(
    req: LessonCreateRequest,
    _: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    cur = conn.execute(
        "INSERT INTO lessons (lesson_text, category, impact, created_at) VALUES (?, ?, ?, ?)",
        (req.lesson_text.strip(), req.category, req.impact, utc_now()),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM lessons WHERE id = ?", (cur.lastrowid,)).fetchone()
    conn.close()
    return dict(row)


@app.delete("/api/lessons/{lesson_id}")
async def delete_lesson(lesson_id: int, _: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    conn = get_connection()
    conn.execute("DELETE FROM lessons WHERE id = ?", (lesson_id,))
    conn.commit()
    conn.close()
    return {"deleted": lesson_id}


# ---------------- RESEARCH OUTLIERS ---------------- #
@app.get("/api/research")
async def list_research(
    page: int = 1,
    page_size: int = 50,
    search: str = "",
    platform: str = "",
    _: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    where, params = [], []
    if search.strip():
        where.append("(account_handle LIKE ? OR title LIKE ? OR extracted_hook LIKE ?)")
        q = f"%{search.strip()}%"
        params.extend([q, q, q])
    if platform.strip():
        where.append("platform LIKE ?")
        params.append(f"%{platform.strip()}%")
    clause = f"WHERE {' AND '.join(where)}" if where else ""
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
    _: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    mult = round(req.views / max(1, req.avg_views), 1)
    conn = get_connection()
    cur = conn.execute(
        """
        INSERT INTO research_outliers
        (account_handle, title, views, avg_views, multiplier, extracted_hook, platform, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (req.account_handle, req.title, req.views, req.avg_views, mult, req.extracted_hook, req.platform, utc_now()),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM research_outliers WHERE id = ?", (cur.lastrowid,)).fetchone()
    conn.close()
    return dict(row)


@app.post("/api/research/youtube")
async def scan_youtube_outliers(
    req: YouTubeResearchRequest,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    settings = get_all_settings(raw=True, user_id=user["id"])
    res = await fetch_youtube_outliers(req.query, req.max_results, settings)
    if res.get("ok") and res.get("items"):
        conn = get_connection()
        now = utc_now()
        for item in res["items"]:
            conn.execute(
                """
                INSERT INTO research_outliers
                (account_handle, title, views, avg_views, multiplier, extracted_hook, platform, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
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
    _: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    row = conn.execute("SELECT * FROM research_outliers WHERE id = ?", (outlier_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(404, "Outlier not found")
    now = utc_now()
    conn.execute(
        """
        INSERT INTO hook_bank (hook_text, category, language, outlier_multiplier, is_winner, created_at)
        VALUES (?, 'Outlier Winner', 'en', ?, 1, ?)
        """,
        (row["extracted_hook"], row["multiplier"], now),
    )
    conn.execute(
        """
        INSERT INTO content_map (topic, niche, status, language, outlier_score, notes, created_at)
        VALUES (?, 'AI Automation & Tech', 'not_yet', 'en', ?, ?, ?)
        """,
        (row["title"], row["multiplier"], f"Imported from {row['account_handle']} ({row['multiplier']}x outlier)", now),
    )
    conn.execute("UPDATE research_outliers SET imported_to_bank = 1 WHERE id = ?", (outlier_id,))
    conn.commit()
    conn.close()
    return {"promoted": True, "outlier_id": outlier_id}


# ---------------- REELS PIPELINE ---------------- #
@app.get("/api/reels")
async def list_reels(
    page: int = 1,
    page_size: int = 50,
    search: str = "",
    status: str = "",
    style: str = "",
    language: str = "",
    verdict: str = "",
    _: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    where, params = [], []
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
    clause = f"WHERE {' AND '.join(where)}" if where else ""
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
async def get_reel(reel_id: int, _: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    conn = get_connection()
    row = conn.execute("SELECT * FROM reels WHERE id = ?", (reel_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(404, "Reel not found")
    return _serialize_reel(row, include_logs=True)


@app.post("/api/reels/generate")
async def generate_reel(
    req: ReelCreateRequest,
    background_tasks: BackgroundTasks,
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    conn = get_connection()
    topic = (req.topic or "").strip()
    niche = req.niche

    if not topic:
        if req.topic_id:
            trow = conn.execute("SELECT * FROM content_map WHERE id = ?", (req.topic_id,)).fetchone()
        else:
            trow = conn.execute(
                "SELECT * FROM content_map WHERE status = 'not_yet' AND language = ? ORDER BY outlier_score DESC LIMIT 1",
                (req.language,),
            ).fetchone()
            if not trow:
                trow = conn.execute("SELECT * FROM content_map WHERE status = 'not_yet' ORDER BY outlier_score DESC LIMIT 1").fetchone()
        if trow:
            topic = trow["topic"]
            niche = trow["niche"]
            conn.execute("UPDATE content_map SET status = 'made' WHERE id = ?", (trow["id"],))
        else:
            topic = "AI Agent That Automates Short-Form Content Daily"

    hook_text = (req.custom_hook or "").strip()
    if not hook_text:
        if req.hook_id:
            hrow = conn.execute("SELECT * FROM hook_bank WHERE id = ?", (req.hook_id,)).fetchone()
        else:
            hrow = conn.execute(
                "SELECT * FROM hook_bank WHERE language = ? ORDER BY is_winner DESC, outlier_multiplier DESC LIMIT 1",
                (req.language,),
            ).fetchone()
            if not hrow:
                hrow = conn.execute("SELECT * FROM hook_bank ORDER BY outlier_multiplier DESC LIMIT 1").fetchone()
        if hrow:
            hook_text = hrow["hook_text"]
            conn.execute("UPDATE hook_bank SET times_used = times_used + 1 WHERE id = ?", (hrow["id"],))
        else:
            hook_text = f"Stop doing {topic} manually."

    now = utc_now()
    cur = conn.execute(
        """
        INSERT INTO reels (
            title, topic, niche, language, style, hook_used, cta_keyword,
            status, current_step, progress, platforms_json, scheduled_time,
            approval_status, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, 'queued', 'queued', 5, ?, ?, 'pending', ?, ?)
        """,
        (
            topic[:55],
            topic,
            niche,
            req.language,
            req.style,
            hook_text,
            req.cta_keyword,
            json.dumps(req.platforms),
            req.scheduled_time,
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
    video: UploadFile = File(...),
    cover: UploadFile | None = File(None),
    title: str = Form("Uploaded Video"),
    caption: str = Form(""),
    platforms: str = Form("instagram,facebook_reels,tiktok,youtube_shorts"),
    scheduled_time: str = Form("19:00"),
    publish_mode: str = Form("schedule_now"),  # schedule_now | send_approval
    auto_send_telegram: str = Form("true"),
    user: Dict[str, Any] = Depends(require_approved_user),
) -> Dict[str, Any]:
    """Mode 2: Direct Video Upload & Multi-Channel Schedule from Web App."""
    settings = get_all_settings(raw=True, user_id=user["id"])
    plat_list = [p.strip() for p in platforms.split(",") if p.strip()] or ["instagram"]
    now = utc_now()
    clean_title = (title or video.filename or "Uploaded Video").strip()[:55]
    initial_status = "published" if publish_mode == "schedule_now" else "ready_for_approval"
    approval_st = "approved" if publish_mode == "schedule_now" else "pending"

    conn = get_connection()
    cur = conn.execute(
        """
        INSERT INTO reels (
            title, topic, niche, language, style, hook_used, caption, cta_keyword,
            status, current_step, progress, platforms_json, scheduled_time,
            approval_status, created_at, updated_at
        )
        VALUES (?, 'Direct Video Upload', ?, ?, 'direct_upload', 'Direct Upload', ?, '', ?, ?, 100, ?, ?, ?, ?, ?)
        """,
        (
            clean_title,
            settings.get("default_niche", "Creator"),
            settings.get("default_language", "en"),
            caption.strip() or clean_title,
            initial_status,
            "published" if publish_mode == "schedule_now" else "awaiting_approval",
            json.dumps(plat_list),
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
            {"title": clean_title, "caption": caption.strip() or clean_title, "video_path": rel_v},
            plat_list,
            scheduled_time,
            settings,
        )
        log_pipeline(
            reel_id,
            "Direct Upload Scheduler",
            "completed",
            f"Uploaded ({dur}s) & scheduled for {scheduled_time} across {', '.join(plat_list)}.",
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


@app.post("/api/reels/{reel_id}/approve")
async def approve_reel(
    reel_id: int,
    req: ReelApproveRequest,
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
        return {"ok": True, "status": "rejected"}

    settings = get_all_settings(raw=True, user_id=user["id"])
    platforms = req.platforms or json.loads(reel["platforms_json"] or '["instagram","tiktok","youtube_shorts"]')
    sched = req.scheduled_time or reel["scheduled_time"]
    pub_res = await dispatch_publish(reel, platforms, sched, settings)

    conn.execute(
        """
        UPDATE reels
        SET approval_status = 'approved',
            status = 'published',
            current_step = 'published',
            scheduled_time = ?,
            platforms_json = ?,
            publish_result_json = ?,
            updated_at = ?
        WHERE id = ?
        """,
        (sched, json.dumps(platforms), json.dumps(pub_res), utc_now(), reel_id),
    )
    conn.commit()
    updated = conn.execute("SELECT * FROM reels WHERE id = ?", (reel_id,)).fetchone()
    conn.close()

    log_pipeline(
        reel_id,
        "Publisher Agent",
        "completed",
        f"Approved & dispatched to {', '.join(platforms)} for {sched} ({pub_res.get('mode')}).",
        pub_res,
    )
    return _serialize_reel(updated, include_logs=True)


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
            "INSERT INTO lessons (lesson_text, category, impact, source_reel_id, created_at) VALUES (?, ?, 'high', ?, ?)",
            (lesson_text, lesson_cat, reel_id, now),
        )
    if verdict == "hit" and ab_hooks:
        for h in ab_hooks[:ab_limit]:
            conn.execute(
                """
                INSERT INTO hook_bank (hook_text, category, language, outlier_multiplier, is_winner, created_at)
                VALUES (?, 'A/B Hit Variant', ?, 12.0, 1, ?)
                """,
                (h, row["language"], now),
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
async def delete_reel(reel_id: int, _: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    conn = get_connection()
    conn.execute("DELETE FROM reels WHERE id = ?", (reel_id,))
    conn.commit()
    conn.close()
    reel_dir = MEDIA_DIR / f"reel_{reel_id}"
    if reel_dir.exists():
        shutil.rmtree(reel_dir, ignore_errors=True)
    return {"deleted": reel_id}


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

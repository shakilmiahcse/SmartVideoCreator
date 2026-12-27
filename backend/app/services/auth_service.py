from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from typing import Any, Dict, Optional

from fastapi import Depends, HTTPException, Request, status

from app.database import DATA_DIR, ensure_user_default_workspace, get_connection, provision_user_default_settings, utc_now

SECRET_FILE = DATA_DIR / ".jwt_secret"
TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7  # 7 days

# Production VPS Login Rate-Limiter (max 8 failed attempts per key per 5 minutes)
_LOGIN_FAILURES: Dict[str, list[float]] = {}
RATE_LIMIT_MAX_ATTEMPTS = 8
RATE_LIMIT_WINDOW_SEC = 300


def check_login_rate_limit(identifier: str) -> None:
    now = time.time()
    recent = [ts for ts in _LOGIN_FAILURES.get(identifier, []) if now - ts < RATE_LIMIT_WINDOW_SEC]
    _LOGIN_FAILURES[identifier] = recent
    if len(recent) >= RATE_LIMIT_MAX_ATTEMPTS:
        wait_min = max(1, int((RATE_LIMIT_WINDOW_SEC - (now - recent[0])) / 60) + 1)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many failed login attempts. Please wait ~{wait_min} minute(s) and try again.",
        )


def record_login_failure(identifier: str) -> None:
    now = time.time()
    recent = [ts for ts in _LOGIN_FAILURES.get(identifier, []) if now - ts < RATE_LIMIT_WINDOW_SEC]
    recent.append(now)
    _LOGIN_FAILURES[identifier] = recent


def clear_login_failures(identifier: str) -> None:
    _LOGIN_FAILURES.pop(identifier, None)


def _get_secret() -> bytes:
    env_secret = os.getenv("JWT_SECRET", "").strip()
    if len(env_secret) >= 24:
        return env_secret.encode("utf-8")
    if SECRET_FILE.exists():
        val = SECRET_FILE.read_text(encoding="utf-8").strip()
        if val:
            return val.encode("utf-8")
    new_secret = secrets.token_hex(32)
    SECRET_FILE.write_text(new_secret, encoding="utf-8")
    return new_secret.encode("utf-8")


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 200_000)
    return f"pbkdf2_sha256${salt}${base64.b64encode(dk).decode('ascii')}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, salt, b64_dk = stored_hash.split("$", 2)
        if scheme != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 200_000)
        return hmac.compare_digest(base64.b64encode(dk).decode("ascii"), b64_dk)
    except Exception:
        return False


def create_access_token(user_id: int, email: str, role: str) -> str:
    payload = {
        "uid": user_id,
        "email": email,
        "role": role,
        "exp": int(time.time()) + TOKEN_TTL_SECONDS,
        "nonce": secrets.token_hex(6),
    }
    raw = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8")).decode("ascii")
    sig = hmac.new(_get_secret(), raw.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{raw}.{sig}"


def decode_access_token(token: str) -> Optional[Dict[str, Any]]:
    try:
        raw, sig = token.split(".", 1)
        expected = hmac.new(_get_secret(), raw.encode("ascii"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            return None
        padded = raw + "=" * (-len(raw) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def serialize_user(row: Any) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "full_name": row["full_name"],
        "email": row["email"],
        "role": row["role"],
        "status": row["status"],
        "created_at": row["created_at"],
        "last_login_at": row["last_login_at"],
    }


def _extract_token(request: Request) -> Optional[str]:
    auth = request.headers.get("Authorization", "")
    if auth.lower().startswith("bearer "):
        return auth[7:].strip()
    cookie_tok = request.cookies.get("reelforge_token")
    if cookie_tok:
        return cookie_tok.strip()
    query_tok = request.query_params.get("token")
    if query_tok:
        return query_tok.strip()
    return None


def get_current_user(request: Request) -> Dict[str, Any]:
    token = _extract_token(request)
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")
    payload = decode_access_token(token)
    if not payload:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session token.")
    conn = get_connection()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (payload["uid"],)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User account no longer exists.")
    return serialize_user(row)


def require_approved_user(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    if user["status"] != "approved":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is pending administrator approval. Access restricted until approved.",
        )
    return user


def require_admin_user(user: Dict[str, Any] = Depends(require_approved_user)) -> Dict[str, Any]:
    if user["role"] != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator privileges required.",
        )
    return user


def ensure_default_admin() -> None:
    conn = get_connection()
    count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    admin_id: Optional[int] = None
    if count == 0:
        now = utc_now()
        admin_email = os.getenv("DEFAULT_ADMIN_EMAIL", "admin@reelforge.ai").strip().lower()
        admin_pwd = os.getenv("DEFAULT_ADMIN_PASSWORD", "Admin@1234").strip()
        admin_name = os.getenv("DEFAULT_ADMIN_NAME", "Super Admin").strip()
        cur = conn.execute(
            """
            INSERT INTO users (full_name, email, password_hash, role, status, created_at, last_login_at)
            VALUES (?, ?, ?, 'admin', 'approved', ?, '')
            """,
            (admin_name, admin_email, hash_password(admin_pwd), now),
        )
        admin_id = cur.lastrowid
        conn.commit()
    else:
        row = conn.execute("SELECT id FROM users ORDER BY id ASC LIMIT 1").fetchone()
        if row:
            admin_id = row["id"]
    conn.close()
    if admin_id is not None:
        provision_user_default_settings(admin_id)
        ensure_user_default_workspace(admin_id)

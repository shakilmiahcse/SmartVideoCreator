from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from app.database import get_all_settings, get_connection, update_settings, utc_now

# Approximate USD rates per 1M tokens (input, output) for realistic monthly cost tracking
_TEXT_RATES_PER_1M: Dict[str, Tuple[float, float]] = {
    "deepseek": (0.05, 0.15),
    "gemini-flash-lite": (0.08, 0.30),
    "gemini-flash": (0.15, 0.60),
    "gemini-pro": (1.25, 5.00),
    "claude-sonnet": (3.00, 15.00),
    "claude-haiku": (0.80, 4.00),
    "gpt-4o-mini": (0.15, 0.60),
    "gpt-4o": (2.50, 10.00),
    "groq": (0.05, 0.08),
    "openrouter": (0.15, 0.60),
    "local": (0.0, 0.0),
}


def estimate_cost_usd(
    provider: str,
    model: str,
    task_type: str = "text",
    input_tokens: int = 0,
    output_tokens: int = 0,
    units: int = 1,
) -> float:
    prov = (provider or "").lower()
    mod = (model or "").lower()
    if prov in ("local", "local_smart_demo", "edge_tts", "procedural_vector") or "free" in mod:
        return 0.0

    if task_type == "image":
        if "imagen" in mod or "gemini" in mod:
            return round(0.02 * max(1, units), 5)
        if "dall" in mod or "gpt-image" in mod:
            return round(0.04 * max(1, units), 5)
        return round(0.015 * max(1, units), 5)

    if task_type == "voice":
        if "elevenlabs" in prov:
            # ~$0.015 per ~500 chars (~125 tokens)
            return round(max(0.005, (max(100, input_tokens) / 1000.0) * 0.03), 5)
        if "openai" in prov or "gpt" in mod:
            return round(max(0.002, (max(100, input_tokens) / 1000.0) * 0.015), 5)
        return 0.0

    # Text / LLM token estimate
    rate = (0.15, 0.60)
    if "deepseek" in mod or "deepseek" in prov:
        rate = _TEXT_RATES_PER_1M["deepseek"]
    elif "claude" in mod or "claude" in prov:
        rate = _TEXT_RATES_PER_1M["claude-haiku"] if "haiku" in mod else _TEXT_RATES_PER_1M["claude-sonnet"]
    elif "gemini" in mod or "gemini" in prov:
        if "lite" in mod:
            rate = _TEXT_RATES_PER_1M["gemini-flash-lite"]
        elif "pro" in mod:
            rate = _TEXT_RATES_PER_1M["gemini-pro"]
        else:
            rate = _TEXT_RATES_PER_1M["gemini-flash"]
    elif "gpt-4o-mini" in mod:
        rate = _TEXT_RATES_PER_1M["gpt-4o-mini"]
    elif "gpt" in mod or "openai" in prov:
        rate = _TEXT_RATES_PER_1M["gpt-4o"]
    elif "groq" in prov:
        rate = _TEXT_RATES_PER_1M["groq"]

    cost = (max(0, input_tokens) * rate[0] + max(0, output_tokens) * rate[1]) / 1_000_000.0
    return round(cost, 6)


def _current_month_prefix() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m")


def get_monthly_spend_usd(user_id: int) -> float:
    month_prefix = _current_month_prefix()
    conn = get_connection()
    row = conn.execute(
        "SELECT COALESCE(SUM(estimated_cost_usd), 0) AS total FROM ai_usage_logs WHERE user_id = ? AND created_at LIKE ?",
        (int(user_id), f"{month_prefix}%"),
    ).fetchone()
    conn.close()
    return round(float(row["total"] or 0.0), 4) if row else 0.0


def is_ai_budget_exceeded(settings: Dict[str, str], user_id: Optional[int] = None) -> Tuple[bool, str]:
    """Checks if hard-stop is enabled and monthly spend has reached 100% of the user's cap."""
    hard_stop = str(settings.get("ai_budget_hard_stop") or "false").strip().lower() in ("1", "true", "yes", "on")
    if not hard_stop:
        return False, ""
    try:
        cap = float(settings.get("ai_monthly_budget_usd") or 0)
    except Exception:
        cap = 0.0
    if cap <= 0:
        return False, ""
    uid = int(user_id or settings.get("_runtime_user_id") or 1)
    spent = get_monthly_spend_usd(uid)
    if spent >= cap:
        return True, f"Monthly AI budget cap (${cap:.2f}) reached (${spent:.2f} used) — switched to free local engine."
    return False, ""


async def _maybe_send_budget_telegram_alert(user_id: int, workspace_id: int, spent: float, cap: float, pct: int) -> None:
    try:
        from app.services.audit_service import record_audit_event
        from app.services.telegram_service import send_telegram_notice

        settings = get_all_settings(raw=True, user_id=user_id)
        month_key = _current_month_prefix()
        if (settings.get("ai_budget_last_alert_month") or "").strip() == month_key:
            return
        update_settings({"ai_budget_last_alert_month": month_key}, user_id=user_id)

        msg = (
            f"Monthly AI Cost Guard Alert ({month_key}): Estimated spend reached ${spent:.3f} / ${cap:.2f} ({pct}%). "
            f"Open Settings -> AI & Voice Models to adjust your monthly budget cap or enable Hard-Stop."
        )
        record_audit_event(
            user_id=user_id,
            workspace_id=workspace_id,
            actor_name="AI Cost Guard",
            source="system",
            action="budget_alert",
            entity_type="settings",
            entity_id=month_key,
            summary=msg,
        )
        await send_telegram_notice(settings, msg, workspace_id=workspace_id)
    except Exception:
        pass


def record_ai_usage(
    user_id: int,
    workspace_id: int,
    provider: str,
    model: str,
    task_type: str = "text",
    input_tokens: int = 0,
    output_tokens: int = 0,
    units: int = 1,
    settings: Optional[Dict[str, str]] = None,
) -> float:
    """Logs AI token/unit usage and fires a 1x/month Telegram budget alert if threshold is crossed."""
    cost = estimate_cost_usd(provider, model, task_type, input_tokens, output_tokens, units)
    try:
        conn = get_connection()
        conn.execute(
            """
            INSERT INTO ai_usage_logs (
                user_id, workspace_id, provider, model, task_type,
                input_tokens, output_tokens, estimated_cost_usd, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                int(user_id or 1),
                int(workspace_id or 1),
                str(provider or "unknown")[:64],
                str(model or "")[:160],
                str(task_type or "text")[:48],
                max(0, int(input_tokens or 0)),
                max(0, int(output_tokens or 0)),
                float(cost),
                utc_now(),
            ),
        )
        conn.commit()
        conn.close()

        cfg = settings or get_all_settings(raw=True, user_id=int(user_id or 1))
        cap = float(cfg.get("ai_monthly_budget_usd") or 0)
        alert_pct = max(10, min(100, int(float(cfg.get("ai_budget_alert_pct") or 80))))
        if cap > 0 and cost > 0:
            spent = get_monthly_spend_usd(int(user_id or 1))
            used_pct = int(round((spent / cap) * 100))
            if used_pct >= alert_pct and (cfg.get("ai_budget_last_alert_month") or "") != _current_month_prefix():
                try:
                    loop = asyncio.get_running_loop()
                    loop.create_task(_maybe_send_budget_telegram_alert(int(user_id or 1), int(workspace_id or 1), spent, cap, used_pct))
                except RuntimeError:
                    pass
    except Exception:
        pass
    return cost


def get_monthly_cost_summary(user_id: int, workspace_id: Optional[int] = None) -> Dict[str, Any]:
    """Returns rich monthly AI spend breakdown + budget cap status + 14-day daily trend."""
    settings = get_all_settings(raw=True, user_id=user_id)
    month_prefix = _current_month_prefix()
    try:
        cap = max(0.0, float(settings.get("ai_monthly_budget_usd") or 15.0))
    except Exception:
        cap = 15.0
    try:
        alert_pct = max(10, min(100, int(float(settings.get("ai_budget_alert_pct") or 80))))
    except Exception:
        alert_pct = 80
    hard_stop = str(settings.get("ai_budget_hard_stop") or "false").strip().lower() in ("1", "true", "yes", "on")

    conn = get_connection()
    rows = conn.execute(
        """
        SELECT provider, model, task_type, input_tokens, output_tokens, estimated_cost_usd, created_at, workspace_id
        FROM ai_usage_logs
        WHERE user_id = ? AND created_at LIKE ?
        ORDER BY id DESC
        """,
        (int(user_id), f"{month_prefix}%"),
    ).fetchall()
    conn.close()

    total_cost = 0.0
    total_in = 0
    total_out = 0
    total_calls = 0
    ws_cost = 0.0
    by_provider: Dict[str, Dict[str, Any]] = {}
    by_task: Dict[str, float] = {}
    by_day: Dict[str, float] = {}

    for r in rows:
        c = float(r["estimated_cost_usd"] or 0.0)
        ti = int(r["input_tokens"] or 0)
        to = int(r["output_tokens"] or 0)
        prov = str(r["provider"] or "other")
        task = str(r["task_type"] or "text")
        day = str(r["created_at"] or "")[:10]

        total_cost += c
        total_in += ti
        total_out += to
        total_calls += 1
        if workspace_id is not None and int(r["workspace_id"] or 1) == int(workspace_id):
            ws_cost += c

        if prov not in by_provider:
            by_provider[prov] = {"provider": prov, "calls": 0, "tokens": 0, "cost_usd": 0.0}
        by_provider[prov]["calls"] += 1
        by_provider[prov]["tokens"] += ti + to
        by_provider[prov]["cost_usd"] = round(by_provider[prov]["cost_usd"] + c, 5)

        by_task[task] = round(by_task.get(task, 0.0) + c, 5)
        if day:
            by_day[day] = round(by_day.get(day, 0.0) + c, 5)

    # Build last 10 days trend
    today = datetime.now(timezone.utc).date()
    daily_trend: List[Dict[str, Any]] = []
    for delta in range(9, -1, -1):
        d_str = (today - timedelta(days=delta)).isoformat()
        daily_trend.append({"date": d_str[5:], "cost_usd": round(by_day.get(d_str, 0.0), 4)})

    pct_used = int(round((total_cost / cap) * 100)) if cap > 0 else 0
    status = "ok"
    if cap > 0 and pct_used >= 100:
        status = "exceeded"
    elif cap > 0 and pct_used >= alert_pct:
        status = "warning"

    return {
        "month": month_prefix,
        "spent_usd": round(total_cost, 4),
        "workspace_spent_usd": round(ws_cost, 4),
        "budget_cap_usd": round(cap, 2),
        "alert_pct": alert_pct,
        "hard_stop": hard_stop,
        "used_pct": min(999, pct_used),
        "status": status,
        "total_calls": total_calls,
        "total_tokens": total_in + total_out,
        "input_tokens": total_in,
        "output_tokens": total_out,
        "by_provider": sorted(by_provider.values(), key=lambda x: x["cost_usd"], reverse=True),
        "by_task": [{"task": k, "cost_usd": v} for k, v in sorted(by_task.items(), key=lambda kv: kv[1], reverse=True)],
        "daily_trend": daily_trend,
    }

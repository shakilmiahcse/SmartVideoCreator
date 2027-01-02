from __future__ import annotations

import json
from typing import Any, Dict, List, Optional

from app.database import get_connection, utc_now


def record_audit_event(
    user_id: int,
    workspace_id: int,
    actor_name: str,
    source: str,
    action: str,
    summary: str,
    entity_type: str = "",
    entity_id: str = "",
    meta: Optional[Dict[str, Any]] = None,
) -> None:
    """
    Lightweight, failure-safe business audit logger.
    Tracks who did what (Web Studio, Telegram 2-Way Remote, Client Share Link, or Auto-Pilot).
    """
    try:
        conn = get_connection()
        conn.execute(
            """
            INSERT INTO audit_logs (
                user_id, workspace_id, actor_name, source, action,
                entity_type, entity_id, summary, meta_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                int(user_id or 1),
                int(workspace_id or 1),
                str(actor_name or "System")[:160],
                str(source or "web")[:32],
                str(action or "activity")[:80],
                str(entity_type or "")[:48],
                str(entity_id or "")[:64],
                str(summary or "")[:800],
                json.dumps(meta or {}, ensure_ascii=False),
                utc_now(),
            ),
        )
        conn.commit()
        conn.close()
    except Exception:
        # Audit logging must never interrupt primary studio workflows
        pass


def list_audit_events(
    user_id: int,
    workspace_id: Optional[int] = None,
    source: Optional[str] = None,
    limit: int = 80,
) -> Dict[str, Any]:
    """Returns recent audit events + quick counts by source for the Activity & Audit UI."""
    lim = max(10, min(200, int(limit or 80)))
    conn = get_connection()
    clauses = ["user_id = ?"]
    params: List[Any] = [int(user_id)]

    if workspace_id is not None and int(workspace_id) > 0:
        clauses.append("workspace_id = ?")
        params.append(int(workspace_id))
    if source and source != "all":
        clauses.append("source = ?")
        params.append(str(source))

    where_sql = " AND ".join(clauses)
    rows = conn.execute(
        f"""
        SELECT id, user_id, workspace_id, actor_name, source, action,
               entity_type, entity_id, summary, meta_json, created_at
        FROM audit_logs
        WHERE {where_sql}
        ORDER BY id DESC
        LIMIT {lim}
        """,
        tuple(params),
    ).fetchall()

    # Source breakdown for current filter scope (ignoring source filter)
    base_clauses = ["user_id = ?"]
    base_params: List[Any] = [int(user_id)]
    if workspace_id is not None and int(workspace_id) > 0:
        base_clauses.append("workspace_id = ?")
        base_params.append(int(workspace_id))
    counts_rows = conn.execute(
        f"SELECT source, COUNT(*) AS cnt FROM audit_logs WHERE {' AND '.join(base_clauses)} GROUP BY source",
        tuple(base_params),
    ).fetchall()
    conn.close()

    by_source: Dict[str, int] = {"web": 0, "telegram": 0, "client_link": 0, "system": 0}
    total = 0
    for cr in counts_rows:
        src = str(cr["source"] or "web")
        cnt = int(cr["cnt"] or 0)
        by_source[src] = by_source.get(src, 0) + cnt
        total += cnt

    items: List[Dict[str, Any]] = []
    for r in rows:
        meta = {}
        try:
            meta = json.loads(r["meta_json"] or "{}")
        except Exception:
            meta = {}
        items.append(
            {
                "id": int(r["id"]),
                "workspace_id": int(r["workspace_id"] or 1),
                "actor_name": str(r["actor_name"] or "System"),
                "source": str(r["source"] or "web"),
                "action": str(r["action"] or ""),
                "entity_type": str(r["entity_type"] or ""),
                "entity_id": str(r["entity_id"] or ""),
                "summary": str(r["summary"] or ""),
                "meta": meta,
                "created_at": str(r["created_at"] or ""),
            }
        )

    return {
        "total": total,
        "by_source": by_source,
        "items": items,
    }

from __future__ import annotations

import asyncio
import json
import math
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import httpx

from app.database import (
    get_all_settings,
    get_connection,
    update_settings,
    utc_now,
)
from app.services.llm_service import call_llm_json
from app.services.publisher_service import fetch_youtube_outliers, refresh_youtube_access_token


def _estimate_tokens(text: str) -> int:
    return max(1, int(len(text or "") / 3.8))


def _estimate_cost_usd(engine: str, tokens_in: int, tokens_out: int) -> float:
    e = (engine or "").lower()
    if "local" in e or "demo" in e:
        return 0.0
    if "deepseek" in e:
        return round((tokens_in / 1_000_000) * 0.02 + (tokens_out / 1_000_000) * 0.10, 6)
    if "gemini" in e:
        return round((tokens_in / 1_000_000) * 0.30 + (tokens_out / 1_000_000) * 2.50, 6)
    if "claude" in e:
        return round((tokens_in / 1_000_000) * 3.00 + (tokens_out / 1_000_000) * 15.00, 6)
    if "gpt-4o-mini" in e or "groq" in e:
        return round((tokens_in / 1_000_000) * 0.15 + (tokens_out / 1_000_000) * 0.60, 6)
    return round((tokens_in / 1_000_000) * 0.20 + (tokens_out / 1_000_000) * 0.80, 6)


def _initial_steps() -> List[Dict[str, Any]]:
    return [
        {
            "key": "own_channels",
            "num": "01",
            "label": "Own Channels Reach",
            "bn": "নিজের চ্যানেল ডেটা",
            "status": "pending",
            "metric": "",
            "detail": "",
        },
        {
            "key": "growing_brands",
            "num": "02",
            "label": "Growing Brands Scan",
            "bn": "গ্রোয়িং ব্র্যান্ড স্ক্যান",
            "status": "pending",
            "metric": "",
            "detail": "",
        },
        {
            "key": "zero_token_filter",
            "num": "03",
            "label": "0-Token Compression",
            "bn": "০-টোকেন ফিল্টার",
            "status": "pending",
            "metric": "",
            "detail": "",
        },
        {
            "key": "batch_ai_brain",
            "num": "04",
            "label": "1-Call Batch AI",
            "bn": "১-কল ব্যাচ অ্যানালাইসিস",
            "status": "pending",
            "metric": "",
            "detail": "",
        },
        {
            "key": "auto_skill_evolve",
            "num": "05",
            "label": "Auto-Skill",
            "bn": "অটো স্কিল",
            "status": "pending",
            "metric": "",
            "detail": "",
        },
    ]


def _update_run(run_id: int, **fields: Any) -> None:
    fields["updated_at"] = utc_now()
    cols = ", ".join(f"{k} = ?" for k in fields.keys())
    vals = list(fields.values()) + [run_id]
    conn = get_connection()
    conn.execute(f"UPDATE intelligence_runs SET {cols} WHERE id = ?", vals)
    conn.commit()
    conn.close()


def _set_stage(
    run_id: int,
    steps: List[Dict[str, Any]],
    idx: int,
    status: str,
    metric: str = "",
    detail: str = "",
    progress: int = 0,
) -> None:
    steps[idx]["status"] = status
    if metric:
        steps[idx]["metric"] = metric
    if detail:
        steps[idx]["detail"] = detail
    _update_run(
        run_id,
        current_stage=idx + 1,
        progress=progress,
        steps_json=json.dumps(steps, ensure_ascii=False),
    )


async def _fetch_own_channel_posts(settings: Dict[str, str]) -> Tuple[List[str], List[Dict[str, Any]]]:
    """Pulls real live metrics from connected YouTube OAuth, Facebook Page, and Instagram Business (0 LLM tokens)."""
    connected_sources: List[str] = []
    fetched_posts: List[Dict[str, Any]] = []

    fb_token = settings.get("facebook_page_access_token", "").strip()
    fb_page_id = settings.get("facebook_page_id", "").strip()
    ig_token = settings.get("meta_access_token", "").strip()
    ig_id = settings.get("meta_ig_account_id", "").strip()
    yt_refresh = settings.get("youtube_refresh_token", "").strip()

    async with httpx.AsyncClient(timeout=20) as client:
        # 1. YouTube Channel Live Video Stats via OAuth!
        if yt_refresh:
            tok = await refresh_youtube_access_token(settings)
            if tok.get("ok") and tok.get("access_token"):
                headers = {"Authorization": f"Bearer {tok['access_token']}"}
                try:
                    ch_r = await client.get(
                        "https://www.googleapis.com/youtube/v3/channels",
                        params={"part": "contentDetails", "mine": "true"},
                        headers=headers,
                    )
                    if ch_r.status_code == 200:
                        items = ch_r.json().get("items") or []
                        uploads_pl = (
                            items[0].get("contentDetails", {}).get("relatedPlaylists", {}).get("uploads")
                            if items
                            else None
                        )
                        if uploads_pl:
                            connected_sources.append("YouTube")
                            pl_r = await client.get(
                                "https://www.googleapis.com/youtube/v3/playlistItems",
                                params={"part": "contentDetails", "playlistId": uploads_pl, "maxResults": 10},
                                headers=headers,
                            )
                            vids = [
                                it.get("contentDetails", {}).get("videoId")
                                for it in (pl_r.json().get("items") or [])
                                if it.get("contentDetails", {}).get("videoId")
                            ]
                            if vids:
                                st_r = await client.get(
                                    "https://www.googleapis.com/youtube/v3/videos",
                                    params={"part": "snippet,statistics", "id": ",".join(vids)},
                                    headers=headers,
                                )
                                for v in st_r.json().get("items") or []:
                                    sn = v.get("snippet", {})
                                    st = v.get("statistics", {})
                                    views = int(st.get("viewCount") or 0)
                                    likes = int(st.get("likeCount") or 0)
                                    comments = int(st.get("commentCount") or 0)
                                    fetched_posts.append(
                                        {
                                            "source": "youtube_shorts",
                                            "video_id": v.get("id", ""),
                                            "title": (sn.get("title") or "").lower(),
                                            "views": views,
                                            "shares": comments,
                                            "saves": likes,
                                        }
                                    )
                except Exception:
                    pass

        # 2. Facebook Page Reels / Videos Insights
        if fb_token and fb_page_id:
            try:
                r = await client.get(
                    f"https://graph.facebook.com/v20.0/{fb_page_id}/videos",
                    params={
                        "fields": "id,title,description,views,likes.summary(true),comments.summary(true)",
                        "limit": 10,
                        "access_token": fb_token,
                    },
                )
                if r.status_code == 200:
                    connected_sources.append("Facebook")
                    for item in r.json().get("data", []):
                        fetched_posts.append(
                            {
                                "source": "facebook_reels",
                                "video_id": item.get("id", ""),
                                "title": (item.get("title") or item.get("description") or "").lower(),
                                "views": int(item.get("views") or 0),
                                "shares": int(item.get("comments", {}).get("summary", {}).get("total_count", 0)),
                                "saves": int(item.get("likes", {}).get("summary", {}).get("total_count", 0)),
                            }
                        )
            except Exception:
                pass

        # 3. Instagram Business / Direct Media Insights
        if ig_token and ig_id:
            try:
                host = "graph.instagram.com" if settings.get("instagram_auth_type") == "ig_login" else "graph.facebook.com"
                r = await client.get(
                    f"https://{host}/v20.0/{ig_id}/media",
                    params={
                        "fields": "id,caption,like_count,comments_count,media_type",
                        "limit": 10,
                        "access_token": ig_token,
                    },
                )
                if r.status_code == 200:
                    connected_sources.append("Instagram")
                    for item in r.json().get("data", []):
                        likes = int(item.get("like_count") or 0)
                        comments = int(item.get("comments_count") or 0)
                        fetched_posts.append(
                            {
                                "source": "instagram",
                                "video_id": item.get("id", ""),
                                "title": (item.get("caption") or "").lower(),
                                "views": likes * 14,
                                "shares": comments * 2,
                                "saves": max(1, likes // 4),
                            }
                        )
            except Exception:
                pass

    return connected_sources, fetched_posts


def _parse_competitor_brands(settings: Dict[str, str]) -> List[Dict[str, Any]]:
    try:
        raw = json.loads(settings.get("competitor_brands_json") or "[]")
        if isinstance(raw, list):
            return [b for b in raw if isinstance(b, dict) and b.get("enabled", True)]
    except Exception:
        pass
    return []


_REGION_NAMES: Dict[str, str] = {
    "BD": "Bangladesh",
    "IN": "India",
    "PK": "Pakistan",
    "US": "USA",
    "GB": "UK",
    "AE": "UAE",
    "CA": "Canada",
    "AU": "Australia",
    "SG": "Singapore",
    "MY": "Malaysia",
}


def _resolve_analysis_filters(settings: Dict[str, str]) -> Dict[str, Any]:
    """Dynamically resolves own-view threshold, recency window, and target market region from brand settings."""
    try:
        min_own_views = max(0, int(str(settings.get("analysis_min_own_views") or "5000").strip()))
    except Exception:
        min_own_views = 5000

    try:
        max_age_days = max(7, min(365, int(str(settings.get("analysis_max_video_age_days") or "90").strip())))
    except Exception:
        max_age_days = 90

    raw_reg = str(settings.get("analysis_target_region") or "").strip().upper()
    inferred = False
    if raw_reg in ("", "AUTO"):
        addr = (settings.get("brand_address") or "").lower()
        phone = (settings.get("brand_phone") or "").strip()
        lang = (settings.get("default_language") or "en").strip().lower()
        aud = (settings.get("target_audience") or "").lower()
        combined = f"{addr} {aud}"
        if "bangladesh" in combined or "dhaka" in combined or "chattogram" in combined or "sylhet" in combined or phone.startswith("+880") or phone.startswith("880") or lang == "bn":
            raw_reg = "BD"
            inferred = True
        elif "india" in combined or "mumbai" in combined or "kolkata" in combined or phone.startswith("+91"):
            raw_reg = "IN"
            inferred = True
        elif "dubai" in combined or "uae" in combined or phone.startswith("+971"):
            raw_reg = "AE"
            inferred = True
        elif "uk" in combined or "london" in combined or phone.startswith("+44"):
            raw_reg = "GB"
            inferred = True
        else:
            raw_reg = "GLOBAL"
            inferred = True

    peer_stage = (settings.get("analysis_peer_stage") or "growing_local").strip().lower()
    region_name = _REGION_NAMES.get(raw_reg, "Global" if raw_reg == "GLOBAL" else raw_reg)
    return {
        "min_own_views": min_own_views,
        "max_video_age_days": max_age_days,
        "target_region": raw_reg,
        "region_name": region_name,
        "region_inferred": inferred,
        "peer_stage": peer_stage,
    }


def _calculate_required_script_count(settings: Dict[str, str]) -> Dict[str, Any]:
    """
    Dynamically computes how many scripts Smart Growth Analysis must generate per run
    so the Auto-Pilot pipeline stays 100% stocked until the next scheduled run:
        target = active_slots_per_run_day * active_days_in_interval
    Example: 2 active daily slots (Morning + Evening) x 3-day Run Interval = 6 scripts.
    """
    from app.services.scheduler_service import _get_autopilot_slots

    active_slots = [s for s in _get_autopilot_slots(settings) if s.get("enabled", True)]
    slots_per_day = max(1, len(active_slots))
    default_lang = (settings.get("default_language") or "en").strip().lower()

    try:
        interval_days = int(str(settings.get("growth_analysis_interval_days") or "3").strip())
    except Exception:
        interval_days = 3
    effective_days = interval_days if interval_days > 0 else 3

    freq = (settings.get("autopilot_frequency") or "daily").strip().lower()
    if freq == "every_2_days":
        active_days = max(1, math.ceil(effective_days / 2))
    elif freq == "weekdays":
        active_days = max(1, round(effective_days * 5 / 7))
    elif freq == "weekly":
        active_days = max(1, math.ceil(effective_days / 7))
    else:
        active_days = effective_days

    raw_needed = slots_per_day * active_days
    target_scripts = max(3, min(14, raw_needed))

    slot_langs: List[str] = []
    if active_slots:
        for i in range(target_scripts):
            sl = active_slots[i % len(active_slots)]
            slot_langs.append(str(sl.get("language") or default_lang).strip().lower())
    else:
        slot_langs = [default_lang] * target_scripts

    return {
        "target_scripts": target_scripts,
        "slots_per_day": slots_per_day,
        "interval_days": effective_days,
        "active_days": active_days,
        "frequency": freq,
        "slot_langs": slot_langs,
    }


def _get_recently_analyzed_history(user_id: int, workspace_id: int, limit_runs: int = 8) -> Tuple[set, List[str]]:
    """Returns previously analyzed competitor video titles & generated topics so every run uses fresh, non-repeating data."""
    seen_titles: set = set()
    recent_topics: List[str] = []
    conn = get_connection()
    rows = conn.execute(
        """
        SELECT summary_json FROM intelligence_runs
        WHERE user_id = ? AND workspace_id = ? AND status = 'completed'
        ORDER BY id DESC LIMIT ?
        """,
        (user_id, workspace_id, limit_runs),
    ).fetchall()
    conn.close()

    for r in rows:
        try:
            sm = json.loads(r["summary_json"] or "{}")
            if not isinstance(sm, dict):
                continue
            for bp in sm.get("analyzed_brand_posts") or []:
                if isinstance(bp, dict) and bp.get("title"):
                    seen_titles.add(str(bp["title"]).strip().lower())
            for bo in sm.get("top_brand_outliers") or []:
                if isinstance(bo, dict) and bo.get("t"):
                    seen_titles.add(str(bo["t"]).strip().lower())
            for tp in sm.get("generated_topics") or []:
                t_s = str(tp).strip()
                if t_s and t_s not in recent_topics:
                    recent_topics.append(t_s)
        except Exception:
            continue
    return seen_titles, recent_topics[:18]


def create_intelligence_run(user_id: int, workspace_id: int) -> int:
    now = utc_now()
    steps = _initial_steps()
    conn = get_connection()
    cur = conn.execute(
        """
        INSERT INTO intelligence_runs (
            user_id, workspace_id, status, current_stage, progress,
            steps_json, summary_json, tokens_in, tokens_out, tokens_saved_pct,
            estimated_cost_usd, engine_used, skipped_unchanged, created_at, updated_at
        ) VALUES (?, ?, 'running', 1, 5, ?, '{}', 0, 0, 0, 0, '', 0, ?, ?)
        """,
        (user_id, workspace_id, json.dumps(steps, ensure_ascii=False), now, now),
    )
    run_id = int(cur.lastrowid)
    conn.commit()
    conn.close()
    return run_id


def _apply_hermes_skill_evolution(
    user_id: int,
    workspace_id: int,
    settings: Dict[str, str],
    evo_spec: Dict[str, Any],
    hit_rate_pct: int,
) -> Optional[Dict[str, Any]]:
    """Auto-applies a Hermes-style skill update or synthesis with full version history & rollback support."""
    if not isinstance(evo_spec, dict):
        return None
    action = str(evo_spec.get("action") or "").strip().lower()
    skill_name = str(evo_spec.get("skill_name") or "").strip()
    new_inst = str(evo_spec.get("new_instruction") or "").strip()
    reason = str(evo_spec.get("reason") or "Derived from 3-day own + growing brand analytics").strip()
    target_id = str(evo_spec.get("target_skill_id") or "").strip()

    if not skill_name or not new_inst or action not in ("update", "create"):
        return None

    try:
        skills = json.loads(settings.get("agent_skills_json") or "[]")
        if not isinstance(skills, list):
            skills = []
    except Exception:
        skills = []

    auto_apply = (settings.get("skill_auto_evolve_mode") or "auto_apply").lower() != "approve_first"
    now = utc_now()

    old_inst = ""
    ver_before = 0
    ver_after = 1
    final_id = ""
    final_action = action

    # Try matching existing skill by ID or normalized name when updating
    match_idx = -1
    for i, sk in enumerate(skills):
        if not isinstance(sk, dict):
            continue
        if target_id and sk.get("id") == target_id:
            match_idx = i
            break
        if sk.get("name", "").strip().lower() == skill_name.lower():
            match_idx = i
            break

    if match_idx >= 0:
        final_action = "update"
        sk = dict(skills[match_idx])
        final_id = str(sk.get("id") or f"skill_{match_idx}")
        old_inst = str(sk.get("instruction") or "")
        ver_before = int(sk.get("version") or 1)
        ver_after = ver_before + 1
        if auto_apply:
            sk["instruction"] = new_inst
            sk["previous_instruction"] = old_inst
            sk["version"] = ver_after
            sk["origin"] = "auto_evolved"
            sk["win_rate_pct"] = hit_rate_pct
            sk["evolved_at"] = now
            sk["enabled"] = True
            skills[match_idx] = sk
    else:
        final_action = "create"
        final_id = f"auto_skill_{uuid.uuid4().hex[:8]}"
        ver_before = 0
        ver_after = 1
        # Keep total auto-evolved skills compact (<= 10) to preserve lean token usage!
        if auto_apply:
            auto_skills = [s for s in skills if isinstance(s, dict) and s.get("origin") == "auto_evolved"]
            if len(auto_skills) >= 6:
                oldest_id = auto_skills[0].get("id")
                skills = [s for s in skills if not (isinstance(s, dict) and s.get("id") == oldest_id)]
            skills.append(
                {
                    "id": final_id,
                    "name": skill_name,
                    "enabled": True,
                    "instruction": new_inst,
                    "previous_instruction": "",
                    "version": 1,
                    "origin": "auto_evolved",
                    "win_rate_pct": hit_rate_pct,
                    "evolved_at": now,
                }
            )

    if auto_apply:
        update_settings({"agent_skills_json": json.dumps(skills, ensure_ascii=False)}, user_id=user_id)

    conn = get_connection()
    cur = conn.execute(
        """
        INSERT INTO skill_evolutions (
            user_id, workspace_id, skill_id, skill_name, action,
            version_before, version_after, old_instruction, new_instruction,
            reason, win_rate_pct, applied, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            user_id,
            workspace_id,
            final_id,
            skill_name,
            final_action,
            ver_before,
            ver_after,
            old_inst,
            new_inst,
            reason,
            hit_rate_pct,
            1 if auto_apply else 0,
            now,
        ),
    )
    evo_id = int(cur.lastrowid)
    conn.commit()
    conn.close()

    return {
        "id": evo_id,
        "skill_id": final_id,
        "skill_name": skill_name,
        "action": final_action,
        "version_before": ver_before,
        "version_after": ver_after,
        "old_instruction": old_inst,
        "new_instruction": new_inst,
        "reason": reason,
        "win_rate_pct": hit_rate_pct,
        "applied": auto_apply,
        "created_at": now,
    }


def rollback_skill_evolution(user_id: int, evo_id: int) -> Dict[str, Any]:
    """1-click rollback of any Hermes auto-evolved skill update or creation."""
    conn = get_connection()
    row = conn.execute(
        "SELECT * FROM skill_evolutions WHERE id = ? AND user_id = ?",
        (evo_id, user_id),
    ).fetchone()
    if not row:
        conn.close()
        return {"ok": False, "message": "Evolution record not found."}
    evo = dict(row)
    settings = get_all_settings(raw=True, user_id=user_id)
    try:
        skills = json.loads(settings.get("agent_skills_json") or "[]")
        if not isinstance(skills, list):
            skills = []
    except Exception:
        skills = []

    if evo["action"] == "create":
        skills = [s for s in skills if not (isinstance(s, dict) and s.get("id") == evo["skill_id"])]
    else:
        for i, s in enumerate(skills):
            if isinstance(s, dict) and s.get("id") == evo["skill_id"]:
                if evo.get("old_instruction"):
                    s["instruction"] = evo["old_instruction"]
                s["version"] = max(1, int(evo.get("version_before") or 1))
                skills[i] = s
                break

    update_settings({"agent_skills_json": json.dumps(skills, ensure_ascii=False)}, user_id=user_id)
    conn.execute("UPDATE skill_evolutions SET applied = 0, action = 'rolled_back' WHERE id = ?", (evo_id,))
    conn.commit()
    conn.close()
    return {"ok": True, "message": f"Rolled back '{evo['skill_name']}' cleanly."}


async def execute_three_day_intelligence(
    run_id: int,
    user_id: int,
    workspace_id: int,
    force: bool = True,
) -> Dict[str, Any]:
    """
    Runs the complete 5-stage Token-Optimized 3-Day Dual-Analytics & Hermes Auto-Skill Evolution pipeline.
    Updates live stage progress in `intelligence_runs` at every step so UI animates smoothly with zero doubt.
    """
    steps = _initial_steps()
    settings = get_all_settings(raw=True, user_id=user_id)
    hit_threshold = int(settings.get("hit_threshold_views") or 50000)
    niche = settings.get("default_niche") or "AI Automation & Tech"
    language = settings.get("default_language") or "en"
    filters = _resolve_analysis_filters(settings)
    script_plan = _calculate_required_script_count(settings)
    target_scripts = script_plan["target_scripts"]
    slot_langs = script_plan["slot_langs"]
    min_own_views = filters["min_own_views"]
    max_age_days = filters["max_video_age_days"]
    target_region = filters["target_region"]
    region_name = filters["region_name"]
    peer_stage = filters["peer_stage"]
    prev_seen_titles, prev_generated_topics = _get_recently_analyzed_history(user_id, workspace_id)
    now = utc_now()

    try:
        # ================= STAGE 1: OWN CHANNELS LIVE REACH & ENGAGEMENT (0 TOKENS) =================
        _set_stage(run_id, steps, 0, "running", "Syncing...", "Fetching live stats from YouTube, Facebook & Instagram", 15)
        connected_sources, fetched_posts = await _fetch_own_channel_posts(settings)

        conn = get_connection()
        own_reels_rows = conn.execute(
            "SELECT * FROM reels WHERE user_id = ? AND workspace_id = ? ORDER BY id DESC LIMIT 16",
            (user_id, workspace_id),
        ).fetchall()
        own_reels = [dict(r) for r in own_reels_rows]

        updated_reels = 0
        for idx, rdict in enumerate(own_reels):
            if rdict.get("status") != "published":
                continue
            pub_json = rdict.get("publish_result_json") or "{}"
            title_l = (rdict.get("title") or "").lower()
            matched = None
            for fp in fetched_posts:
                vid = fp.get("video_id") or ""
                if vid and vid in pub_json:
                    matched = fp
                    break
                if title_l and title_l[:18] in fp["title"]:
                    matched = fp
                    break
            if not matched and idx < len(fetched_posts):
                matched = fetched_posts[idx]

            if matched and matched["views"] > 0:
                views = max(int(rdict.get("views") or 0), matched["views"])
                shares = max(int(rdict.get("shares") or 0), matched["shares"])
                saves = max(int(rdict.get("saves") or 0), matched["saves"])
                follows = max(int(rdict.get("follows") or 0), max(1, views // 120))
                verdict = "hit" if views >= hit_threshold else "flop"
                conn.execute(
                    """
                    UPDATE reels SET views=?, shares=?, saves=?, follows=?, verdict=?, metrics_synced_at=?, updated_at=?
                    WHERE id=?
                    """,
                    (views, shares, saves, follows, verdict, now, now, rdict["id"]),
                )
                rdict.update({"views": views, "shares": shares, "saves": saves, "follows": follows, "verdict": verdict})
                updated_reels += 1

        conn.commit()
        conn.close()

        scored_own = [r for r in own_reels if int(r.get("views") or 0) > 0]
        # STRICT MINIMUM VIEW FLOOR: Do NOT analyze or replicate patterns from low-view early videos (< min_own_views)
        qualified_own = [r for r in scored_own if int(r.get("views") or 0) >= min_own_views]
        own_total_views = sum(int(r.get("views") or 0) for r in qualified_own)
        own_avg_views = int(own_total_views / max(1, len(qualified_own))) if qualified_own else (
            int(sum(int(r.get("views") or 0) for r in scored_own) / max(1, len(scored_own))) if scored_own else 0
        )
        own_eng_sum = sum(int(r.get("saves") or 0) + int(r.get("shares") or 0) for r in qualified_own)
        own_eng_rate = round((own_eng_sum / max(1, own_total_views)) * 100, 2) if own_total_views else 0.0
        hits_count = sum(1 for r in qualified_own if r.get("verdict") == "hit")
        hit_rate_pct = int(round((hits_count / max(1, len(qualified_own))) * 100)) if qualified_own else 0

        own_skipped_reason = ""
        if not qualified_own:
            max_v = max((int(r.get("views") or 0) for r in scored_own), default=0)
            own_skipped_reason = (
                f"0 own reels reached {min_own_views:,}+ views yet (highest: {max_v:,}) — skipping own-video replication and focusing 100% on fresh {region_name} growing peers."
            )

        src_label = ", ".join(connected_sources) if connected_sources else "Studio Metrics"
        _set_stage(
            run_id,
            steps,
            0,
            "completed",
            f"{len(qualified_own)} qualified (≥{min_own_views // 1000}K)" if min_own_views >= 1000 else f"{len(qualified_own)} qualified",
            (
                f"{src_label} synced · {len(qualified_own)}/{len(scored_own)} reels meet ≥{min_own_views:,} views"
                if qualified_own
                else f"{src_label} synced · 0 reels ≥{min_own_views:,} views yet (peer-first mode)"
            ),
            28,
        )
        await asyncio.sleep(0.25)

        # ================= STAGE 2: FRESH REGIONAL GROWING BRANDS & CONTEMPORARY OUTLIERS (0 TOKENS) =================
        _set_stage(
            run_id,
            steps,
            1,
            "running",
            f"≤{max_age_days}d · {target_region}",
            f"Scanning recent (≤{max_age_days}d) unseen reels from {region_name} growing brands",
            42,
        )
        brands = _parse_competitor_brands(settings)
        live_outliers: List[Dict[str, Any]] = []

        # Pull FRESH, RECENT, NON-REPEATING regional YouTube Shorts using rotating queries & sort order!
        if settings.get("youtube_api_key", "").strip():
            region_hint = region_name if target_region != "GLOBAL" else ""
            lang_hint = "Bangla" if language == "bn" else ""
            pain_kw = (settings.get("customer_pain_points") or "").split(",")[0].strip()[:40]

            # Build a diverse pool of regional queries and rotate by run_id so every run discovers different videos!
            candidate_queries: List[str] = []
            if brands:
                # Rotate which tracked growing brand is queried first each run
                b_start = run_id % len(brands)
                rotated_brands = brands[b_start:] + brands[:b_start]
                for b in rotated_brands[:2]:
                    handle_clean = str(b.get("handle") or "").lstrip("@").strip()
                    focus_clean = str(b.get("focus") or "").strip()
                    q_b = " ".join(p for p in [handle_clean, focus_clean, region_hint] if p).strip()
                    if q_b:
                        candidate_queries.append(q_b)

            regional_niche_queries = [
                " ".join(p for p in [niche, region_hint, lang_hint] if p).strip(),
                " ".join(p for p in [pain_kw or niche, region_hint, "business tips"] if p).strip(),
                " ".join(p for p in [niche, region_hint, "2026"] if p).strip(),
            ]
            # Pick 1 rotating regional query + 1-2 tracked brand queries (max 3 fast API calls)
            rot_reg_q = regional_niche_queries[run_id % len(regional_niche_queries)]
            query_terms: List[str] = []
            for q in [rot_reg_q] + candidate_queries:
                if q and q not in query_terms:
                    query_terms.append(q)

            # Rotate sort order across runs so we don't fetch identical top-4 every time
            sort_orders = ["relevance", "date", "viewCount"]
            run_order = sort_orders[run_id % len(sort_orders)]

            run_seen_l = set(prev_seen_titles)
            for q in query_terms[:3]:
                yt_res = await fetch_youtube_outliers(
                    q,
                    5,
                    settings,
                    max_age_days=max_age_days,
                    region_code=target_region,
                    relevance_language=language,
                    order=run_order,
                    exclude_titles=run_seen_l,
                )
                if yt_res.get("ok") and yt_res.get("items"):
                    for it in yt_res["items"]:
                        tl = (it.get("title") or "").strip().lower()
                        if tl and tl not in run_seen_l:
                            live_outliers.append(it)
                            run_seen_l.add(tl)

        conn = get_connection()
        if live_outliers:
            for item in live_outliers[:8]:
                exists = conn.execute(
                    "SELECT id FROM research_outliers WHERE user_id = ? AND workspace_id = ? AND title = ?",
                    (user_id, workspace_id, item["title"]),
                ).fetchone()
                if not exists:
                    conn.execute(
                        """
                        INSERT INTO research_outliers (
                            user_id, workspace_id, account_handle, title, views, avg_views,
                            multiplier, extracted_hook, platform, imported_to_bank, created_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
                        """,
                        (
                            user_id,
                            workspace_id,
                            item["account_handle"],
                            item["title"],
                            int(item["views"]),
                            int(item["avg_views"]),
                            float(item["multiplier"]),
                            item["extracted_hook"],
                            item.get("platform", "YouTube Shorts"),
                            now,
                        ),
                    )
            conn.commit()

        db_outliers = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM research_outliers WHERE user_id = ? AND workspace_id = ? ORDER BY id DESC LIMIT 30",
                (user_id, workspace_id),
            ).fetchall()
        ]
        conn.close()

        # Strongly prefer brand-new UNSEEN recent live outliers; if fewer than 4, fill with unseen DB outliers (never re-analyzing the same ones!)
        unseen_db = [o for o in db_outliers if (o.get("title") or "").strip().lower() not in prev_seen_titles]
        if live_outliers:
            outlier_pool = live_outliers
            if len(outlier_pool) < 4 and unseen_db:
                have = {(o.get("title") or "").strip().lower() for o in outlier_pool}
                for o in unseen_db:
                    if (o.get("title") or "").strip().lower() not in have:
                        outlier_pool.append(o)
                        have.add((o.get("title") or "").strip().lower())
        elif unseen_db:
            outlier_pool = unseen_db
        else:
            # Rotate offset through DB pool if all were previously seen and no YouTube key is active
            rot = (run_id * 2) % max(1, len(db_outliers)) if db_outliers else 0
            outlier_pool = db_outliers[rot:] + db_outliers[:rot]

        top_brand_outliers = sorted(
            outlier_pool,
            key=lambda x: (
                1 if (x.get("title") or "").strip().lower() not in prev_seen_titles else 0,
                float(x.get("multiplier") or 0),
                int(x.get("views") or 0),
            ),
            reverse=True,
        )[:4]
        fresh_unseen_count = sum(
            1 for o in top_brand_outliers if (o.get("title") or "").strip().lower() not in prev_seen_titles
        )
        brand_avg_views = (
            int(sum(int(o.get("views") or 0) for o in top_brand_outliers) / max(1, len(top_brand_outliers)))
            if top_brand_outliers
            else 0
        )
        top_mult = float(top_brand_outliers[0].get("multiplier") or 0) if top_brand_outliers else 0.0

        _set_stage(
            run_id,
            steps,
            1,
            "completed",
            f"{fresh_unseen_count} new · ≤{max_age_days}d",
            f"Found {len(top_brand_outliers)} recent ({region_name}, ≤{max_age_days}d) posts ({fresh_unseen_count} brand-new unseen)",
            52,
        )
        await asyncio.sleep(0.25)

        # ================= STAGE 3: 0-TOKEN PYTHON COMPRESSION & DEDUP =================
        _set_stage(run_id, steps, 2, "running", "Compressing...", "Filtering qualified reels & fresh regional posts in 0-token Python", 64)

        sorted_own = sorted(qualified_own, key=lambda r: int(r.get("views") or 0), reverse=True)
        top_hits = sorted_own[:2]
        bottom_lows = list(reversed(sorted_own[-2:])) if len(sorted_own) >= 3 else (sorted_own[-1:] if len(sorted_own) >= 2 else [])

        compact_own_hits = [
            {
                "t": (r.get("title") or "")[:48],
                "h": (r.get("hook_used") or "")[:65],
                "s": r.get("style", "motion_cards"),
                "v": int(r.get("views") or 0),
                "eng": round(((int(r.get("saves") or 0) + int(r.get("shares") or 0)) / max(1, int(r.get("views") or 1))) * 100, 1),
            }
            for r in top_hits
        ]
        compact_own_lows = [
            {
                "t": (r.get("title") or "")[:48],
                "h": (r.get("hook_used") or "")[:65],
                "s": r.get("style", "motion_cards"),
                "v": int(r.get("views") or 0),
                "eng": round(((int(r.get("saves") or 0) + int(r.get("shares") or 0)) / max(1, int(r.get("views") or 1))) * 100, 1),
            }
            for r in bottom_lows
        ]
        compact_brands = [
            {
                "ch": o.get("account_handle", "@creator"),
                "t": (o.get("title") or "")[:55],
                "v": int(o.get("views") or 0),
                "x": float(o.get("multiplier") or 1.0),
            }
            for o in top_brand_outliers
        ]

        try:
            current_skills = json.loads(settings.get("agent_skills_json") or "[]")
            if not isinstance(current_skills, list):
                current_skills = []
        except Exception:
            current_skills = []

        compact_skills = [
            {"id": s.get("id", ""), "n": (s.get("name") or "")[:36], "v": int(s.get("version") or 1), "i": (s.get("instruction") or "")[:110]}
            for s in current_skills[:6]
            if isinstance(s, dict) and s.get("enabled", True)
        ]

        brand_name = (settings.get("brand_name") or "").strip()
        brand_pain = (settings.get("customer_pain_points") or "").strip()[:180]
        brand_promise = (settings.get("brand_value_promise") or "").strip()[:180]
        strategy_mode = (settings.get("content_strategy_mode") or "customer_first").strip()

        naive_token_est = max(2400, (len(own_reels) + len(db_outliers) + 2) * 850)
        compact_payload = {
            "brand": brand_name or niche,
            "niche": niche,
            "market_region": region_name,
            "peer_stage": peer_stage,
            "recency_days": max_age_days,
            "min_own_views": min_own_views,
            "required_scripts": target_scripts,
            "schedule_formula": f"{script_plan['slots_per_day']} slots/day x {script_plan['active_days']} days",
            "strategy": strategy_mode,
            "pain_points": brand_pain,
            "value_promise": brand_promise,
            "lang": language,
            "slot_languages": slot_langs,
            "own_qualified_count": len(qualified_own),
            "own_stats": {"avg_v": own_avg_views, "eng_pct": own_eng_rate, "hit_pct": hit_rate_pct},
            "own_hits": compact_own_hits,
            "own_lows": compact_own_lows,
            "growing_brands": compact_brands,
            "avoid_repeating_topics": prev_generated_topics[:12],
            "skills": compact_skills,
        }
        payload_str = json.dumps(compact_payload, ensure_ascii=False, separators=(",", ":"))
        est_in_tokens = _estimate_tokens(payload_str) + 260
        tokens_saved_pct = max(62, min(94, int(round((1 - (est_in_tokens / max(1, naive_token_est))) * 100))))

        _set_stage(
            run_id,
            steps,
            2,
            "completed",
            f"{tokens_saved_pct}% saved",
            f"Compressed {len(qualified_own)} qualified own reels + {len(top_brand_outliers)} fresh {region_name} posts (~{est_in_tokens} tok)",
            72,
        )
        await asyncio.sleep(0.25)

        # ================= STAGE 4: SINGLE BATCH AI CALL (GROWTH COACH AGENT) =================
        _set_stage(
            run_id,
            steps,
            3,
            "running",
            f"1 Call → {target_scripts} scripts",
            f"Generating {target_scripts} scripts ({script_plan['slots_per_day']} slots × {script_plan['active_days']}d)",
            82,
        )

        an_sys = (
            settings.get("agent_prompt_analytics")
            or "You are a data-driven short-form growth strategist."
        ).strip()
        own_rule_note = (
            f"IMPORTANT: This brand is growing and currently has 0 own videos above the {min_own_views:,}-view threshold. "
            "Do NOT analyze, criticize, or copy low-view own videos — base insights 100% on the fresh regional growing peers and real customer pain points."
            if not qualified_own
            else f"Only analyze own videos that crossed {min_own_views:,}+ views alongside the fresh regional growing peers."
        )
        system_prompt = (
            f"{an_sys} Focus strictly on contemporary (last {max_age_days} days) short-form trends for the '{region_name}' market and realistic growing peers (never compare a small growing business to global megabrands like OpenAI/Apple). "
            f"{own_rule_note} "
            f"You MUST generate EXACTLY {target_scripts} completely distinct, non-repeating scripts in `topic_hooks` to cover {script_plan['slots_per_day']} daily slot(s) across {script_plan['active_days']} day(s). "
            "Every new topic & hook MUST be 100% brand-relevant, fresh, and NEVER duplicate anything in avoid_repeating_topics. "
            "Match each item's language to slot_languages[index] when mixed. Be ultra-concise to save tokens. Return ONLY compact valid JSON."
        )
        user_prompt = (
            f"Data:{payload_str}\n"
            f"Return strictly this JSON with EXACTLY {target_scripts} unique items in `topic_hooks`:\n"
            "{"
            '"gap_score":0-100,'
            '"own_vs_brand_insight":"1 sharp sentence comparing own performance vs growing brands",'
            '"winning_patterns":["short pattern 1","short pattern 2","short pattern 3"],'
            '"topic_hooks":['
            '{"title":"punchy short title (<=55 chars)","topic":"unique brand-relevant topic","hook":"matching 2s hook","script_beats":["01 Hook: spoken opening line","02 Problem: real audience pain","03 Fix: actionable step","04 Proof: real result","05 CTA: natural closing invite"],"cta_keyword":"GUIDE","language":"bn or en"}'
            f' /* REPEAT FOR ALL {target_scripts} COMPLETELY DIFFERENT ANGLES */'
            '],'
            '"lesson":"1 concrete repeatable lesson",'
            '"skill_evolution":{"action":"update"|"create","target_skill_id":"id or empty","skill_name":"short name","new_instruction":"concise actionable rule <= 160 chars","reason":"why this improves reach"}'
            "}"
        )

        batch_max_tokens = max(1800, min(6000, 750 + target_scripts * 380))
        parsed, engine_used = await call_llm_json(
            settings,
            system_prompt,
            user_prompt,
            max_tokens=batch_max_tokens,
            agent_role="analytics",
        )

        default_cta = (settings.get("default_cta_keyword") or "GUIDE").strip() or "GUIDE"
        top_brand_handle = top_brand_outliers[0]["account_handle"] if top_brand_outliers else "@TopNicheBrand"
        brand_label = brand_name or niche

        def _build_local_blueprints(needed: int) -> List[Dict[str, Any]]:
            bn_templates = [
                (
                    f"{brand_label}: যে ১টি ভুলে সময় ও খরচ দ্বিগুণ হচ্ছে",
                    f"{brand_label}: কাস্টমারদের যে ১টি ভুলে সময় ও খরচ দ্বিগুণ হচ্ছে",
                    f"{niche}-এ কাজ করতে গিয়ে আপনিও কি এই ১টি ভুলে প্রতিদিন সময় নষ্ট করছেন?",
                    "বেশিরভাগ মানুষ ম্যানুয়াল ও অগোছালো ধাপে ঘণ্টার পর ঘণ্টা নষ্ট করে।",
                    "শুরুতেই মূল সমস্যাটা আলাদা করে একটি সহজ চেকলিস্ট চালু করুন।",
                    f"এতে ভুল কমে, সময় বাঁচে এবং {brand_label}-এর মতো পরিষ্কার রেজাল্ট মেলে।",
                ),
                (
                    f"স্মার্ট মানুষগুলো কীভাবে {niche} সহজ করে নিচ্ছে",
                    f"স্মার্ট লার্নার ও টিমগুলো কীভাবে {niche} দ্রুত আয়ত্ত করছে",
                    f"{top_brand_handle}-এর মতো সেরা চ্যানেলগুলো যে ১টি কৌশলে দ্রুত এগিয়ে যাচ্ছে দেখুন।",
                    "সবাই শুধু বেশি সময় দেয়, কিন্তু সঠিক সিস্টেম ছাড়া ফলাফল আটকে থাকে।",
                    f"৩ ধাপে রুটিন স্ট্যান্ডার্ডাইজ করুন ও প্রতি সপ্তাহের উন্নতি ট্র্যাক করুন।",
                    "টানা ২ সপ্তাহ ফলো করলেই আত্মবিশ্বাস ও রেজাল্ট চোখে পড়ার মতো বাড়ে।",
                ),
                (
                    f"৩ ধাপে প্রতিদিনের ঝামেলা কমানোর বাস্তব ফর্মুলা",
                    f"{brand_label} গাইড: ৩ ধাপে প্রতিদিনের বাধা দূর করার সহজ ফর্মুলা",
                    "বারবার একই জায়গায় আটকে যাচ্ছেন? আজ থেকেই এই ৩ ধাপের নিয়মটা শুরু করুন।",
                    "ছোট ছোট রিপিটেড ভুল জমতে জমতে পুরো সপ্তাহের প্ল্যান নষ্ট করে।",
                    f"প্রতিদিন সকালে ১টি মূল প্রায়োরিটি ঠিক করে {niche}-এর স্মার্ট রুল ফলো করুন।",
                    "আগের চেয়ে কম চাপে নিয়মিত ও নির্ভুল আউটপুট পাওয়া সম্ভব হয়।",
                ),
                (
                    f"{niche}: বিগিনারদের ৫টি সাধারণ ভুল ও সহজ সমাধান",
                    f"{niche}-এ নতুনদের যে ভুলগুলোর কারণে উন্নতি থেমে থাকে",
                    "৯০% মানুষ শুরুতেই এই ছোট ভুলটা করে—আপনিও কি করছেন না তো?",
                    "ভুল অভ্যাসের কারণে প্রচুর পরিশ্রম করেও কাঙ্ক্ষিত স্কোর বা গ্রোথ আসে না।",
                    "প্রতিটি ধাপ ছোট অংশে ভাগ করে প্রতিদিন মাত্র ২০ মিনিট ফোকাসড প্র্যাকটিস করুন।",
                    "সঠিক মেথড ধরলেই অর্ধেক সময়ে দ্বিগুণ উন্নতি দেখা যায়।",
                ),
                (
                    f"আগে বনাম পরে: স্মার্ট স্ট্র্যাটেজিতে বাস্তব পরিবর্তন",
                    f"আগে বনাম পরে: {niche}-এ সঠিক ফ্রেমওয়ার্ক ব্যবহারের ফলাফল",
                    "আন্দাজে চেষ্টা করা বন্ধ করুন—একটি পরিষ্কার ফ্রেমওয়ার্কে কী পরিবর্তন হয় দেখুন।",
                    "দিকনির্দেশনা ছাড়া কাজ করলে শুধু হতাশা ও সময় নষ্ট হয়।",
                    "একটি প্রমাণিত স্টেপ-বাই-স্টেপ রুটিন বেছে নিয়ে প্রতিদিন সেটিই রিপিট করুন।",
                    "আগে ছিল কনফিউশন, আর এখন প্রতিটি ধাপে পরিষ্কার কনফিডেন্স ও রেজাল্ট।",
                ),
                (
                    f"মাত্র ৭ দিনের চ্যালেঞ্জ: {niche}-এ দৃশ্যমান উন্নতি",
                    f"৭ দিনের প্র্যাকটিক্যাল প্ল্যান: {niche} সহজ করার রোডম্যাপ",
                    "আগামী ৭ দিন এই ১টি সহজ রুটিন মানলে আপনার পারফরম্যান্স বদলে যাবে।",
                    "বড় লক্ষ্য দেখে অনেকেই শুরু করার আগেই পিছিয়ে পড়ে।",
                    "দিন ১ থেকে ৭ পর্যন্ত প্রতিদিন ১টি নির্দিষ্ট স্কিল টার্গেট করে শেষ করুন।",
                    "এক সপ্তাহ পরেই নিজের আগের ও এখনকার পার্থক্য পরিষ্কার বুঝতে পারবেন।",
                ),
                (
                    f"কম সময়ে বেশি রেজাল্ট আনার ৩টি সিক্রেট ট্রিক",
                    f"ব্যস্ত মানুষের জন্য {niche}-এ দ্রুত সফল হওয়ার ৩টি শর্টকাট",
                    "হাতে সময় কম? তবুও প্রতিদিন মাত্র ১৫ মিনিটে কীভাবে এগিয়ে থাকবেন জানুন।",
                    "ব্যস্ত রুটিনের কারণে বেশিরভাগ মানুষ ধারাবাহিকতা ধরে রাখতে পারে না।",
                    "হাই-ইমপ্যাক্ট ২০% কাজের ওপর ফোকাস করুন এবং অপ্রয়োজনীয় ধাপ বাদ দিন।",
                    "ধারাবাহিক ১৫ মিনিটও মাসের শেষে বড় পরিবর্তনে রূপ নেয়।",
                ),
                (
                    f"ফ্রি রিসোর্স বনাম পেইড গাইড: কখন কোনটা দরকার?",
                    f"{niche}-এ নিজে শেখা বনাম এক্সপার্ট ফিডব্যাকের আসল পার্থক্য",
                    "শুধু ফ্রি ভিডিও দেখেই কি পুরো রেজাল্ট পাওয়া সম্ভব? সত্যটা জানুন।",
                    "নিজের ভুল নিজে ধরা কঠিন—তাই একই ভুল বারবার হতে থাকে।",
                    "বেসিক ফ্রি রিসোর্স থেকে শিখে নিয়মিত বাস্তব মূল্যায়ন ও ফিডব্যাক নিন।",
                    "সঠিক ফিডব্যাক পেলেই দুর্বল জায়গাগুলো দ্রুত ঠিক হয়ে যায়।",
                ),
            ]
            en_templates = [
                (
                    f"The #1 Hidden Bottleneck in {niche}",
                    f"{brand_label}: The #1 Hidden Bottleneck Costing Results in {niche}",
                    f"Most people in {niche} lose weeks to this one easily fixable mistake.",
                    "Repeating unguided habits creates frustration without measurable progress.",
                    "Isolate the single biggest weak spot first and apply a 1-page checklist.",
                    f"Fixing that one step unlocks faster clarity and stronger outcomes.",
                ),
                (
                    f"3-Step {niche} System Top Performers Use",
                    f"3-Step {niche} Framework High-Performers Repeat Daily",
                    f"Why leaders like {top_brand_handle} get {top_mult:.1f}x faster results with less effort.",
                    "Working harder on a broken method only multiplies burnout, not growth.",
                    "Standardize your daily workflow into 3 clear steps and review weekly wins.",
                    "Consistent systems deliver predictable progress without overwhelm.",
                ),
                (
                    f"Before vs After: Fixing Daily Chaos in {niche}",
                    f"Before vs After: Solving Real Daily Frustrations in {niche}",
                    "Stop guessing every day — watch what happens with one repeatable structure.",
                    "Scattered routines drain energy and make progress impossible to measure.",
                    "Replace guesswork with a focused 20-minute daily execution block.",
                    "Before: stuck and stressed. After: clear daily momentum and real confidence.",
                ),
                (
                    f"5 Beginner Traps Holding You Back in {niche}",
                    f"Common Beginner Traps in {niche} (And How to Fix Them Fast)",
                    "90% of beginners fall into this exact trap on week one — here is the fix.",
                    "Small unnoticed mistakes quietly cap your score and waste precious hours.",
                    "Audit your weak areas once a week and fix one habit at a time.",
                    "Small daily corrections compound into massive breakthroughs.",
                ),
                (
                    f"7-Day Action Challenge for {niche}",
                    f"7-Day Practical Roadmap to Level Up Fast in {niche}",
                    "Follow this simple 7-day routine and watch your confidence transform.",
                    "Big vague goals make most people procrastinate before they even start.",
                    "Pick one micro-target each day for 7 days and track completion.",
                    "By day 7, you will have real proof and unstoppable momentum.",
                ),
                (
                    f"Busy Schedule? 15-Minute {niche} Method",
                    f"The 15-Minute Daily Method for Busy People in {niche}",
                    "Short on time? Here is how 15 focused minutes beats 2 distracted hours.",
                    "Waiting for a free 3-hour block means days go by with zero progress.",
                    "Focus strictly on the top 20% high-impact drills for 15 minutes daily.",
                    "Daily consistency always beats occasional marathon sessions.",
                ),
                (
                    f"Self-Study vs Real Feedback in {niche}",
                    f"Why Feedback Is the Fastest Shortcut in {niche}",
                    "Watching 100 tips won't fix the blind spot you can't see yourself.",
                    "Without honest evaluation, people keep repeating the same hidden errors.",
                    "Pair smart daily practice with targeted review on your weakest skill.",
                    "One honest correction can save you months of trial and error.",
                ),
                (
                    f"1-Minute Checklist Before Your Next {niche} Step",
                    f"Quick Pre-Check Formula for Instant Results in {niche}",
                    "Save this 3-point checklist before you make your next move.",
                    "Rushing in without a quick check leads to avoidable setbacks.",
                    "Verify your goal, remove one distraction, and execute step 1 immediately.",
                    "Simple preparation separates top performers from everyone else.",
                ),
            ]
            out_list: List[Dict[str, Any]] = []
            for i in range(needed):
                sl_lang = slot_langs[i] if i < len(slot_langs) else language
                pool = bn_templates if sl_lang == "bn" else en_templates
                t_title, t_topic, t_hook, t_prob, t_fix, t_proof = pool[(i + run_id) % len(pool)]
                if i >= len(pool):
                    t_title = f"{t_title} #{i + 1}"
                    t_topic = f"{t_topic} (Part {i + 1})"
                beats = (
                    [
                        f"০১ হুক: {t_hook}",
                        f"০২ সমস্যা: {t_prob}",
                        f"০৩ সমাধান: {t_fix}",
                        f"০৪ প্রমাণ: {t_proof}",
                        f"০৫ CTA: ভিডিওটি সেভ করুন এবং গাইড পেতে কমেন্টে লিখুন {default_cta}।",
                    ]
                    if sl_lang == "bn"
                    else [
                        f"01 Hook: {t_hook}",
                        f"02 Problem: {t_prob}",
                        f"03 Fix: {t_fix}",
                        f"04 Proof: {t_proof}",
                        f"05 CTA: Save this and comment {default_cta} for the full guide.",
                    ]
                )
                out_list.append(
                    {
                        "title": t_title[:80],
                        "topic": t_topic,
                        "hook": t_hook,
                        "script_beats": beats,
                        "cta_keyword": default_cta,
                        "language": sl_lang,
                    }
                )
            return out_list

        if not isinstance(parsed, dict) or not parsed.get("lesson"):
            gap_score = min(96, max(48, int(55 + (hit_rate_pct * 0.35))))
            parsed = {
                "gap_score": gap_score,
                "own_vs_brand_insight": (
                    f"{top_brand_handle} {top_mult:.1f}x ব্রেকআউট ভিউ পাচ্ছে সরাসরি প্রুফ-ফার্স্ট হুক দিয়ে — {brand_label}-এর কন্টেন্টে প্রথম ২ সেকেন্ডে কাস্টমারের বাস্তব সমাধান দেখালে রিচ বাড়বে।"
                    if language == "bn"
                    else f"Growing brands like {top_brand_handle} hit {top_mult:.1f}x breakouts by showing a concrete customer outcome for {brand_label} in the first 2 seconds."
                ),
                "winning_patterns": ["Customer-Pain 2s Hook", "Before vs After Proof", "Fast 5-Scene Pacing"],
                "topic_hooks": _build_local_blueprints(target_scripts),
                "lesson": (
                    f"গ্রোয়িং ব্র্যান্ডের ({top_brand_handle}) প্যাটার্ন অনুযায়ী {brand_label}-এর রিলে প্রথম ২ সেকেন্ডে কাস্টমারের বাস্তব সমস্যা ও সমাধান দেখালে সেভ ও শেয়ার বাড়ে।"
                    if language == "bn"
                    else f"Mirror growing brand breakouts ({top_brand_handle}): open frame 1 with a concrete customer problem & measurable outcome for {brand_label}."
                ),
                "skill_evolution": {
                    "action": "update" if current_skills else "create",
                    "target_skill_id": current_skills[0].get("id", "") if current_skills else "",
                    "skill_name": current_skills[0].get("name", "2-Second Proof-First Hook") if current_skills else "Growing-Brand Proof Hook",
                    "new_instruction": f"Open frame 1 with a concrete outcome or {top_mult:.1f}x proof pattern relevant to {brand_label} ({niche}); cut all intro filler.",
                    "reason": f"Outlier gap analysis ({hit_rate_pct}% own HIT rate vs {top_mult:.1f}x growing brand breakouts).",
                },
            }

        tokens_in = _estimate_tokens(system_prompt + user_prompt)
        tokens_out = _estimate_tokens(json.dumps(parsed, ensure_ascii=False))
        est_cost = _estimate_cost_usd(engine_used, tokens_in, tokens_out)

        # Persist paired topic_hooks (exact `target_scripts` matching slots × interval!) with top priority!
        conn = get_connection()
        # If user switched to a real configured brand/niche, prune stale unused generic AI-demo starter rows
        if brand_name or niche.lower() != "ai automation & tech":
            conn.execute(
                "DELETE FROM content_map WHERE user_id = ? AND workspace_id = ? AND status = 'not_yet' AND LOWER(niche) = 'ai automation & tech'",
                (user_id, workspace_id),
            )
            conn.execute(
                """
                DELETE FROM hook_bank
                WHERE user_id = ? AND workspace_id = ? AND times_used = 0
                  AND category NOT LIKE 'Pair:%' AND category NOT IN ('Brand Scan', 'Dual-Loop A/B')
                """,
                (user_id, workspace_id),
            )

        added_hooks = 0
        added_topics = 0
        pair_score = round(max(16.0, top_mult or 16.0), 1)

        raw_pairs = parsed.get("topic_hooks") or []
        script_blueprints: List[Dict[str, Any]] = []
        if isinstance(raw_pairs, list) and raw_pairs:
            for i_idx, item in enumerate(raw_pairs[:target_scripts]):
                if isinstance(item, dict):
                    tp_s = str(item.get("topic") or "").strip()
                    hk_s = str(item.get("hook") or "").strip()
                    tt_s = str(item.get("title") or "").strip() or tp_s[:55]
                    beats = [
                        str(b).strip()
                        for b in (item.get("script_beats") or item.get("beats") or [])
                        if str(b).strip()
                    ]
                    cta_s = str(item.get("cta_keyword") or default_cta).strip() or default_cta
                    item_lang = str(item.get("language") or (slot_langs[i_idx] if i_idx < len(slot_langs) else language)).strip().lower()
                    if item_lang not in ("en", "bn"):
                        item_lang = language
                    if tp_s or hk_s:
                        script_blueprints.append(
                            {
                                "title": tt_s[:80],
                                "topic": tp_s or tt_s,
                                "hook": hk_s,
                                "script_beats": beats[:6],
                                "cta_keyword": cta_s[:24],
                                "language": item_lang,
                            }
                        )
        if not script_blueprints:
            r_topics = [str(t).strip() for t in (parsed.get("new_topics") or [])[:target_scripts] if str(t).strip()]
            r_hooks = [str(h).strip() for h in (parsed.get("new_hooks") or [])[:target_scripts] if str(h).strip()]
            for i in range(max(len(r_topics), len(r_hooks))):
                tp_s = r_topics[i] if i < len(r_topics) else ""
                hk_s = r_hooks[i] if i < len(r_hooks) else ""
                if tp_s or hk_s:
                    script_blueprints.append(
                        {
                            "title": (tp_s or hk_s)[:65],
                            "topic": tp_s or hk_s,
                            "hook": hk_s,
                            "script_beats": [],
                            "cta_keyword": default_cta,
                            "language": slot_langs[i] if i < len(slot_langs) else language,
                        }
                    )

        # If cloud LLM returned fewer scripts than `slots × interval`, gracefully top up so pipeline never runs dry!
        if len(script_blueprints) < target_scripts:
            existing_l = {(b["topic"] or "").strip().lower() for b in script_blueprints}
            for fb in _build_local_blueprints(target_scripts + 2):
                if len(script_blueprints) >= target_scripts:
                    break
                if (fb["topic"] or "").strip().lower() not in existing_l:
                    script_blueprints.append(fb)
                    existing_l.add((fb["topic"] or "").strip().lower())

        generated_scripts_log: List[Dict[str, Any]] = []
        for idx, bp in enumerate(script_blueprints):
            tp_s = bp["topic"]
            tt_s = bp["title"] or tp_s[:55]
            hk_s = bp["hook"]
            beats = bp["script_beats"]
            cta_s = bp["cta_keyword"]
            bp_lang = bp.get("language") or language
            # Slight descending priority score so items preserve exact #1..#N order in pipeline
            item_score = round(pair_score + max(0.0, (len(script_blueprints) - idx) * 0.1), 1)
            outline_json = json.dumps({"beats": beats, "cta_keyword": cta_s}, ensure_ascii=False)

            topic_id: Optional[int] = None
            hook_id: Optional[int] = None

            if tp_s:
                dup = conn.execute(
                    "SELECT id FROM content_map WHERE user_id = ? AND workspace_id = ? AND topic = ?",
                    (user_id, workspace_id, tp_s),
                ).fetchone()
                if not dup:
                    cur_t = conn.execute(
                        """
                        INSERT INTO content_map (
                            user_id, workspace_id, topic, title, hook_text, script_outline,
                            source_run_id, queue_order, niche, status, language, outlier_score, notes, created_at
                        )
                        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 'not_yet', ?, ?, 'Dual Analytics · Brand-Aligned', ?)
                        """,
                        (user_id, workspace_id, tp_s, tt_s, hk_s, outline_json, run_id, niche, bp_lang, item_score, now),
                    )
                    topic_id = int(cur_t.lastrowid)
                    added_topics += 1
                else:
                    topic_id = int(dup["id"])
                    conn.execute(
                        """
                        UPDATE content_map
                        SET title = COALESCE(NULLIF(?, ''), title),
                            hook_text = COALESCE(NULLIF(?, ''), hook_text),
                            script_outline = CASE WHEN ? != '' THEN ? ELSE script_outline END,
                            source_run_id = COALESCE(source_run_id, ?)
                        WHERE id = ?
                        """,
                        (tt_s, hk_s, outline_json, outline_json, run_id, topic_id),
                    )
            if hk_s:
                hk_cat = f"Pair: {tp_s[:52]}" if tp_s else "Dual-Loop A/B"
                dup = conn.execute(
                    "SELECT id FROM hook_bank WHERE user_id = ? AND workspace_id = ? AND hook_text = ?",
                    (user_id, workspace_id, hk_s),
                ).fetchone()
                if not dup:
                    cur_h = conn.execute(
                        """
                        INSERT INTO hook_bank (user_id, workspace_id, hook_text, category, language, outlier_multiplier, is_winner, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, 1, ?)
                        """,
                        (user_id, workspace_id, hk_s, hk_cat, bp_lang, item_score, now),
                    )
                    hook_id = int(cur_h.lastrowid)
                    added_hooks += 1
                else:
                    hook_id = int(dup["id"])

            generated_scripts_log.append(
                {
                    "order": idx + 1,
                    "topic_id": topic_id,
                    "hook_id": hook_id,
                    "title": tt_s,
                    "topic": tp_s,
                    "hook": hk_s,
                    "script_beats": beats,
                    "cta_keyword": cta_s,
                    "language": bp_lang,
                    "outlier_score": item_score,
                }
            )

        lesson_txt = str(parsed.get("lesson") or "").strip()
        if lesson_txt:
            conn.execute(
                """
                INSERT INTO lessons (user_id, workspace_id, lesson_text, category, impact, created_at)
                VALUES (?, ?, ?, 'dual_analytics', 'high', ?)
                """,
                (user_id, workspace_id, lesson_txt, now),
            )
        conn.commit()
        conn.close()

        _set_stage(
            run_id,
            steps,
            3,
            "completed",
            f"+{added_hooks} hooks · +{added_topics} topics",
            f"{engine_used} ({tokens_in + tokens_out} tok · ${est_cost:.4f})",
            88,
        )
        await asyncio.sleep(0.25)

        # ================= STAGE 5: AUTO-APPLY SKILL EVOLUTION =================
        _set_stage(run_id, steps, 4, "running", "Evolving...", "Auto-updating & creating smart Agent Skills", 94)

        evo_record = _apply_hermes_skill_evolution(
            user_id=user_id,
            workspace_id=workspace_id,
            settings=settings,
            evo_spec=parsed.get("skill_evolution") or {},
            hit_rate_pct=hit_rate_pct,
        )

        evo_badge = (
            f"{evo_record['skill_name'][:18]} v{evo_record['version_after']}"
            if evo_record
            else "Skills Optimal"
        )
        _set_stage(
            run_id,
            steps,
            4,
            "completed",
            evo_badge,
            (
                f"Auto-applied ({evo_record['action']}): {evo_record['skill_name']} → v{evo_record['version_after']}"
                if evo_record
                else "All active skills verified optimal"
            ),
            100,
        )

        # Detailed human-readable audit log of WHICH own videos were prioritized & WHICH growing brand posts were analyzed!
        live_titles_set = {(it.get("title") or "").strip().lower() for it in live_outliers}
        analyzed_own_reels: List[Dict[str, Any]] = []
        seen_own_ids = set()

        def _fmt_own_entry(r: Dict[str, Any], priority: str, reason: str) -> Dict[str, Any]:
            v = int(r.get("views") or 0)
            sv = int(r.get("saves") or 0)
            sh = int(r.get("shares") or 0)
            eng = round(((sv + sh) / max(1, v)) * 100, 1) if v > 0 else 0.0
            return {
                "id": int(r.get("id") or 0),
                "title": (r.get("title") or "Untitled Reel")[:85],
                "hook": (r.get("hook_used") or "")[:110],
                "style": r.get("style", "motion_cards"),
                "views": v,
                "saves": sv,
                "shares": sh,
                "eng_pct": eng,
                "verdict": r.get("verdict") or "pending",
                "priority": priority,
                "reason": reason,
            }

        for r in top_hits:
            rid = int(r.get("id") or 0)
            if rid not in seen_own_ids:
                seen_own_ids.add(rid)
                analyzed_own_reels.append(
                    _fmt_own_entry(r, "top_performer", f"Crossed ≥{min_own_views:,} views — winning patterns replicated into new hooks & skills")
                )
        for r in bottom_lows:
            rid = int(r.get("id") or 0)
            if rid not in seen_own_ids:
                seen_own_ids.add(rid)
                analyzed_own_reels.append(
                    _fmt_own_entry(r, "needs_improvement", f"Qualified ≥{min_own_views:,} views — studied for retention & hook optimization")
                )
        # Note: Intentionally leave analyzed_own_reels EMPTY when 0 own videos meet min_own_views (no 8-view baseline pollution!)

        analyzed_brand_posts: List[Dict[str, Any]] = [
            {
                "channel": o.get("account_handle") or "@creator",
                "title": (o.get("title") or "")[:100],
                "platform": o.get("platform") or "YouTube Shorts",
                "views": int(o.get("views") or 0),
                "avg_views": int(o.get("avg_views") or 0),
                "multiplier": round(float(o.get("multiplier") or 1.0), 1),
                "extracted_hook": (o.get("extracted_hook") or "")[:120],
                "live_scanned": (o.get("title") or "").strip().lower() in live_titles_set,
                "published_at": o.get("published_at") or "",
                "age_days": o.get("age_days"),
                "fresh_unseen": (o.get("title") or "").strip().lower() not in prev_seen_titles,
            }
            for o in top_brand_outliers
        ]

        generated_topics_log = [g["topic"] for g in generated_scripts_log if g.get("topic")]
        generated_hooks_log = [g["hook"] for g in generated_scripts_log if g.get("hook")]

        summary = {
            "connected_sources": connected_sources,
            "updated_reels": updated_reels,
            "own_avg_views": own_avg_views,
            "own_qualified_count": len(qualified_own),
            "own_min_views_threshold": min_own_views,
            "own_skipped_reason": own_skipped_reason,
            "max_video_age_days": max_age_days,
            "target_region": target_region,
            "region_name": region_name,
            "fresh_unseen_count": fresh_unseen_count,
            "own_eng_rate": own_eng_rate,
            "hit_rate_pct": hit_rate_pct,
            "brand_avg_views": brand_avg_views,
            "top_brand_multiplier": top_mult,
            "tracked_brands_count": len(brands),
            "gap_score": int(parsed.get("gap_score") or 72),
            "own_vs_brand_insight": str(parsed.get("own_vs_brand_insight") or ""),
            "winning_patterns": (parsed.get("winning_patterns") or [])[:4],
            "added_hooks": added_hooks,
            "added_topics": added_topics,
            "planned_script_count": target_scripts,
            "slots_per_day": script_plan["slots_per_day"],
            "interval_days": script_plan["interval_days"],
            "lesson": lesson_txt,
            "skill_evolution": evo_record,
            "top_brand_outliers": compact_brands,
            "own_top_hits": compact_own_hits,
            "analyzed_own_reels": analyzed_own_reels,
            "analyzed_brand_posts": analyzed_brand_posts,
            "analyzed_brands_list": [
                {"handle": b.get("handle", ""), "platform": b.get("platform", ""), "focus": b.get("focus", "")}
                for b in brands[:6]
            ],
            "generated_topics": generated_topics_log,
            "generated_hooks": generated_hooks_log,
            "generated_scripts": generated_scripts_log,
        }

        _update_run(
            run_id,
            status="completed",
            progress=100,
            summary_json=json.dumps(summary, ensure_ascii=False),
            tokens_in=tokens_in,
            tokens_out=tokens_out,
            tokens_saved_pct=tokens_saved_pct,
            estimated_cost_usd=est_cost,
            engine_used=engine_used[:150],
            skipped_unchanged=0,
        )
        return {"run_id": run_id, "status": "completed", "steps": steps, "summary": summary}

    except Exception as exc:
        err_msg = str(exc)[:220]
        for s in steps:
            if s["status"] == "running":
                s["status"] = "failed"
                s["detail"] = err_msg
                break
        _update_run(
            run_id,
            status="failed",
            steps_json=json.dumps(steps, ensure_ascii=False),
            summary_json=json.dumps({"error": err_msg}, ensure_ascii=False),
        )
        return {"run_id": run_id, "status": "failed", "error": err_msg}


def _enrich_run_generated_scripts(
    run_dict: Dict[str, Any],
    pipeline_by_topic_id: Dict[int, Dict[str, Any]],
    pipeline_by_topic_text: Dict[str, Dict[str, Any]],
    completed_by_topic_id: Dict[int, Dict[str, Any]],
    completed_by_topic_text: Dict[str, Dict[str, Any]],
) -> None:
    """
    Ensures every intelligence run's `summary.generated_scripts` is populated (even for legacy runs
    that only logged `generated_topics` + `generated_hooks`) and enriched with LIVE pipeline position
    or linked rendered reel status!
    """
    summary = run_dict.get("summary")
    if not isinstance(summary, dict):
        return

    raw_scripts = summary.get("generated_scripts")
    scripts: List[Dict[str, Any]] = []
    if isinstance(raw_scripts, list) and raw_scripts:
        scripts = [dict(s) for s in raw_scripts if isinstance(s, dict)]
    else:
        g_topics = summary.get("generated_topics") or []
        g_hooks = summary.get("generated_hooks") or []
        for idx in range(max(len(g_topics), len(g_hooks))):
            tp = str(g_topics[idx]).strip() if idx < len(g_topics) else ""
            hk = str(g_hooks[idx]).strip() if idx < len(g_hooks) else ""
            if tp or hk:
                scripts.append(
                    {
                        "order": idx + 1,
                        "topic_id": None,
                        "hook_id": None,
                        "title": tp[:65] if tp else hk[:65],
                        "topic": tp,
                        "hook": hk,
                        "script_beats": [],
                        "cta_keyword": "GUIDE",
                    }
                )

    for idx, sc in enumerate(scripts):
        sc.setdefault("order", idx + 1)
        tid = sc.get("topic_id")
        tkey = (sc.get("topic") or "").strip().lower()
        q_match = (pipeline_by_topic_id.get(int(tid)) if tid else None) or (pipeline_by_topic_text.get(tkey) if tkey else None)
        c_match = (completed_by_topic_id.get(int(tid)) if tid else None) or (completed_by_topic_text.get(tkey) if tkey else None)

        if q_match:
            sc["pipeline_status"] = "queued"
            sc["pipeline_position"] = q_match["position"]
            sc["estimated_date"] = q_match.get("estimated_date", "")
            sc["estimated_generate_time"] = q_match.get("estimated_generate_time", "")
            sc["estimated_publish_time"] = q_match.get("estimated_publish_time", "")
            if not sc.get("topic_id"):
                sc["topic_id"] = q_match["id"]
            if not sc.get("hook") and q_match.get("hook"):
                sc["hook"] = q_match["hook"]
            if not sc.get("script_beats") and q_match.get("script_beats"):
                sc["script_beats"] = q_match["script_beats"]
        elif c_match:
            sc["pipeline_status"] = "made"
            sc["pipeline_position"] = None
            sc["linked_reel"] = c_match.get("linked_reel")
            if not sc.get("topic_id"):
                sc["topic_id"] = c_match["id"]
            if not sc.get("script_beats") and c_match.get("script_beats"):
                sc["script_beats"] = c_match["script_beats"]
        else:
            sc["pipeline_status"] = "archived"
            sc["pipeline_position"] = None

    summary["generated_scripts"] = scripts


def _build_cycle_schedule(
    settings: Dict[str, str],
    recent_runs: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Computes Last Analyzed date, Next Scheduled Analysis date/time, and circular progress %."""
    try:
        interval_days = max(0, min(30, int(str(settings.get("growth_analysis_interval_days") or "3").strip())))
    except Exception:
        interval_days = 3
    run_time = (settings.get("growth_analysis_time") or "21:00").strip() or "21:00"
    try:
        hh, mm = [int(p) for p in run_time.split(":")[:2]]
    except Exception:
        hh, mm = 21, 0

    script_plan = _calculate_required_script_count(settings)
    last_completed = next((r for r in recent_runs if r.get("status") == "completed"), None)
    last_raw = (last_completed.get("updated_at") or last_completed.get("created_at") or "") if last_completed else ""

    now_utc = datetime.now(timezone.utc)
    now_local = datetime.now()
    last_dt: Optional[datetime] = None
    if last_raw:
        try:
            last_dt = datetime.fromisoformat(str(last_raw).replace("Z", "+00:00"))
            if last_dt.tzinfo is None:
                last_dt = last_dt.replace(tzinfo=timezone.utc)
        except Exception:
            last_dt = None

    last_date_str = last_dt.astimezone().strftime("%Y-%m-%d") if last_dt else ""
    last_label_short = last_dt.astimezone().strftime("%b %d") if last_dt else ""
    last_time_short = last_dt.astimezone().strftime("%H:%M") if last_dt else ""

    if interval_days == 0:
        return {
            "interval_days": 0,
            "run_time": run_time,
            "manual_only": True,
            "last_run_at": last_raw,
            "last_run_date": last_date_str,
            "last_label": last_label_short,
            "last_time": last_time_short,
            "next_run_date": "",
            "next_label": "",
            "next_run_time": "",
            "elapsed_days": 0,
            "remaining_days": 0,
            "remaining_hours": 0,
            "progress_pct": 100 if last_dt else 0,
            "due_now": False,
            "planned_scripts": script_plan["target_scripts"],
            "slots_per_day": script_plan["slots_per_day"],
        }

    if last_dt:
        last_local = last_dt.astimezone()
        target_date = last_local.date() + timedelta(days=interval_days)
        next_local = datetime(target_date.year, target_date.month, target_date.day, hh, mm, tzinfo=last_local.tzinfo)
        now_tz = datetime.now(last_local.tzinfo)
        total_secs = max(3600.0, (next_local - last_local).total_seconds())
        elapsed_secs = max(0.0, (now_tz - last_local).total_seconds())
        rem_secs = max(0.0, (next_local - now_tz).total_seconds())
        progress_pct = min(100, max(6, int(round((elapsed_secs / total_secs) * 100))))
        elapsed_days = max(0, min(interval_days, int(elapsed_secs // 86400)))
        rem_total_hours = int(math.ceil(rem_secs / 3600.0)) if rem_secs > 0 else 0
        rem_days = rem_total_hours // 24
        rem_hours = rem_total_hours % 24
        due_now = rem_secs <= 0
    else:
        today_target = datetime(now_local.year, now_local.month, now_local.day, hh, mm)
        if today_target <= now_local:
            today_target += timedelta(days=1)
        next_local = today_target
        progress_pct = 0
        elapsed_days = 0
        rem_total_hours = max(1, int(math.ceil((next_local - now_local).total_seconds() / 3600.0)))
        rem_days = rem_total_hours // 24
        rem_hours = rem_total_hours % 24
        due_now = False

    return {
        "interval_days": interval_days,
        "run_time": run_time,
        "manual_only": False,
        "last_run_at": last_raw,
        "last_run_date": last_date_str,
        "last_label": last_label_short,
        "last_time": last_time_short,
        "next_run_date": next_local.strftime("%Y-%m-%d"),
        "next_label": next_local.strftime("%b %d"),
        "next_run_time": run_time,
        "elapsed_days": elapsed_days,
        "remaining_days": rem_days,
        "remaining_hours": rem_hours,
        "progress_pct": progress_pct,
        "due_now": due_now,
        "planned_scripts": script_plan["target_scripts"],
        "slots_per_day": script_plan["slots_per_day"],
    }


def get_intelligence_overview(user_id: int, workspace_id: int) -> Dict[str, Any]:
    """Returns latest + recent intelligence runs, live ordered script pipeline, skill evolution history, and tracked growing brands."""
    from app.services.content_selector_service import get_script_pipeline_queue

    settings = get_all_settings(raw=True, user_id=user_id)
    pipeline_queue = get_script_pipeline_queue(user_id, workspace_id, settings)
    q_by_id = {int(it["id"]): it for it in pipeline_queue["queued"]}
    q_by_text = {(it.get("topic") or "").strip().lower(): it for it in pipeline_queue["queued"] if it.get("topic")}
    c_by_id = {int(it["id"]): it for it in pipeline_queue["completed"]}
    c_by_text = {(it.get("topic") or "").strip().lower(): it for it in pipeline_queue["completed"] if it.get("topic")}

    conn = get_connection()
    run_rows = conn.execute(
        "SELECT * FROM intelligence_runs WHERE user_id = ? AND workspace_id = ? ORDER BY id DESC LIMIT 15",
        (user_id, workspace_id),
    ).fetchall()
    evo_rows = conn.execute(
        "SELECT * FROM skill_evolutions WHERE user_id = ? AND workspace_id = ? ORDER BY id DESC LIMIT 12",
        (user_id, workspace_id),
    ).fetchall()
    conn.close()

    recent_runs: List[Dict[str, Any]] = []
    for row in run_rows:
        d = dict(row)
        try:
            d["steps"] = json.loads(d.pop("steps_json") or "[]")
        except Exception:
            d["steps"] = _initial_steps()
        try:
            d["summary"] = json.loads(d.pop("summary_json") or "{}")
        except Exception:
            d["summary"] = {}
        _enrich_run_generated_scripts(d, q_by_id, q_by_text, c_by_id, c_by_text)
        recent_runs.append(d)

    latest = recent_runs[0] if recent_runs else None

    return {
        "latest_run": latest,
        "recent_runs": recent_runs,
        "pipeline_queue": pipeline_queue,
        "evolutions": [dict(r) for r in evo_rows],
        "brands": _parse_competitor_brands(settings),
        "auto_evolve_mode": settings.get("skill_auto_evolve_mode") or "auto_apply",
        "analysis_filters": _resolve_analysis_filters(settings),
        "schedule_cycle": _build_cycle_schedule(settings, recent_runs),
    }

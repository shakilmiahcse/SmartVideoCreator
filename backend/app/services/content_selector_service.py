from __future__ import annotations

import json
import re
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple

from app.database import get_connection

_STOP_WORDS = {
    "the", "and", "for", "with", "that", "this", "from", "your", "you", "are", "how", "why",
    "what", "when", "into", "over", "about", "more", "than", "without", "will", "can", "all",
    "not", "but", "our", "out", "use", "using", "make", "best", "top", "new", "one", "two",
    "এটা", "এই", "কীভাবে", "কেন", "আপনার", "আমাদের", "জন্য", "থেকে", "দিয়ে", "করে", "হয়", "একটি", "সব",
}


def _tokenize(text: str) -> set[str]:
    if not text:
        return set()
    # Supports both Latin and Bengali Unicode letters/digits
    words = re.findall(r"[\w\u0980-\u09FF]{2,}", text.lower())
    return {w for w in words if w not in _STOP_WORDS and len(w) >= 2}


def _jaccard_overlap_score(a_tokens: set[str], b_tokens: set[str]) -> Tuple[int, List[str]]:
    if not a_tokens or not b_tokens:
        return 0, []
    shared = sorted(a_tokens.intersection(b_tokens))
    if not shared:
        return 0, []
    # Base points per matched term + bonus for proportion of topic covered
    ratio = len(shared) / max(1, min(len(a_tokens), 6))
    score = len(shared) * 18 + int(round(ratio * 25))
    return score, shared[:5]


def _build_default_beats_from_topic(
    title: str,
    topic: str,
    hook: str,
    cta_keyword: str,
    language: str,
    notes: str = "",
) -> List[str]:
    """Builds a meaningful, editable 5-beat starter blueprint when a legacy/Brand-Scan topic has no stored beats yet."""
    t = (title or topic or "এই বিষয়টি").strip()
    h = (hook or "").strip()
    cta = (cta_keyword or "GUIDE").strip()
    note_clean = (notes or "").strip()
    if note_clean.lower().startswith(("brand scan", "dual analytics", "viral outlier")):
        note_clean = ""

    if (language or "").lower() == "bn":
        return [
            f"হুক (০-৩ সেকেন্ড): {h if h else f'{t} নিয়ে বেশিরভাগ মানুষ যে ভুলটা প্রতিদিন করছেন!'}",
            f"আসল সমস্যা: ম্যানুয়াল কাজের কারণে {t}-এ সময়, খরচ ও কাজের মান কীভাবে নষ্ট হচ্ছে।",
            f"স্মার্ট সমাধান: {note_clean if note_clean else f'{t} সহজ করতে ২টি কার্যকর ধাপ ও অটোমেশন পদ্ধতি।'}",
            f"বাস্তব ফলাফল: আগে বনাম পরে — সঠিকভাবে {t} চালু করলে সময় বাঁচে ও কাজের গতি দ্বিগুণ হয়।",
            f"অ্যাকশন (CTA): পুরো চেকলিস্ট ও গাইড পেতে ভিডিওটি সেভ করুন এবং কমেন্টে লিখুন '{cta}'।",
        ]
    return [
        f"Hook (0-3s): {h if h else f'The #1 hidden mistake people make with {t} every single day!'}",
        f"The Real Bottleneck: Why manual workflows slow down {t} and quietly drain time and budget.",
        f"Practical Fix: {note_clean if note_clean else f'2 simple, immediately actionable steps to streamline {t}.'}",
        f"Before vs After Proof: How switching to a smart workflow transforms {t} with measurable results.",
        f"Organic CTA: Save this video for later and comment '{cta}' to get the free step-by-step checklist.",
    ]


def _parse_script_outline(raw: Optional[str], default_cta: str = "GUIDE") -> Dict[str, Any]:
    """Parses stored script_outline JSON (or plain text) into structured beats & CTA."""
    text = (raw or "").strip()
    if not text:
        return {"beats": [], "cta_keyword": default_cta}
    try:
        parsed = json.loads(text)
        if isinstance(parsed, dict):
            beats = [str(b).strip() for b in (parsed.get("beats") or parsed.get("script_beats") or []) if str(b).strip()]
            cta = str(parsed.get("cta_keyword") or default_cta).strip() or default_cta
            return {"beats": beats, "cta_keyword": cta}
        if isinstance(parsed, list):
            return {"beats": [str(b).strip() for b in parsed if str(b).strip()], "cta_keyword": default_cta}
    except Exception:
        pass
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    return {"beats": lines, "cta_keyword": default_cta}


def _score_topic_candidates(
    candidates: List[Dict[str, Any]],
    recent_topics: set[str],
    brand_niche: str,
    brand_tokens: set[str],
    preferred_language: str = "",
) -> List[Tuple[float, Dict[str, Any]]]:
    """
    Canonical scoring & ordering for unused (`not_yet`) topics in the Auto-Pilot pipeline.
    Shared by both `smart_select_topic` (execution) and `get_script_pipeline_queue` (UI preview)
    so the UI always shows the exact 1-by-1 order Daily Auto-Pilot will execute.
    """
    scored: List[Tuple[float, Dict[str, Any]]] = []
    for row in candidates:
        t_txt = (row.get("topic") or "").strip()
        if not t_txt:
            continue
        notes = (row.get("notes") or "").lower()
        r_niche = (row.get("niche") or "").strip()
        q_order = int(row.get("queue_order") or 0)

        if q_order > 0:
            # Explicit user priority ordering (1 = highest priority)
            score = 10_000.0 - (q_order * 10.0)
        else:
            score = float(row.get("outlier_score") or 5.0) * 2.0
            if t_txt.lower() in recent_topics:
                score -= 80.0
            if "brand scan" in notes or "dual analytics" in notes:
                score += 45.0
            if brand_niche and r_niche and brand_niche.lower()[:12] in r_niche.lower():
                score += 25.0
            if preferred_language and (row.get("language") or "en") == preferred_language:
                score += 18.0
            overlap_pts, _ = _jaccard_overlap_score(brand_tokens, _tokenize(f"{t_txt} {r_niche}"))
            score += overlap_pts
            score += min(15.0, (int(row.get("id") or 0) % 1000) * 0.01)

        scored.append((round(score, 2), row))

    scored.sort(key=lambda pair: (pair[0], int(pair[1].get("id") or 0)), reverse=True)
    return scored


def smart_select_topic(
    user_id: int,
    workspace_id: int,
    language: str,
    settings: Dict[str, str],
    req_topic: str = "",
    req_topic_id: Optional[int] = None,
    req_niche: str = "",
) -> Tuple[str, str, Optional[int], str]:
    """
    Rule-based Smart Topic Auto-Selector:
      1. If user typed a topic or selected topic_id, use it directly.
      2. Otherwise score all unused ('not_yet') topics matching language using canonical `_score_topic_candidates`.
      3. If no unused topic exists, synthesize a fresh Customer-First topic from the active Brand Kit.
    Returns: (topic, niche, used_topic_row_id, selection_reason)
    """
    brand_name = (settings.get("brand_name") or "").strip()
    brand_niche = (req_niche or settings.get("default_niche") or "Business & Growth").strip()
    pain_points = (settings.get("customer_pain_points") or "").strip()

    if req_topic and req_topic.strip():
        return req_topic.strip(), brand_niche, None, "Manual / selected topic"

    conn = get_connection()
    try:
        if req_topic_id:
            trow = conn.execute(
                "SELECT * FROM content_map WHERE id = ? AND user_id = ?",
                (req_topic_id, user_id),
            ).fetchone()
            if trow:
                return trow["topic"], trow["niche"] or brand_niche, int(trow["id"]), "Selected from Content Planner"

        # Fetch recent 5 reel topics to prevent repetition
        recent_rows = conn.execute(
            "SELECT topic FROM reels WHERE user_id = ? AND workspace_id = ? ORDER BY id DESC LIMIT 5",
            (user_id, workspace_id),
        ).fetchall()
        recent_topics = {(r["topic"] or "").strip().lower() for r in recent_rows}

        candidates = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM content_map WHERE user_id = ? AND workspace_id = ? AND status = 'not_yet' AND language = ? ORDER BY id DESC LIMIT 40",
                (user_id, workspace_id, language),
            ).fetchall()
        ]
        if not candidates:
            candidates = [
                dict(r)
                for r in conn.execute(
                    "SELECT * FROM content_map WHERE user_id = ? AND workspace_id = ? AND status = 'not_yet' ORDER BY id DESC LIMIT 40",
                    (user_id, workspace_id),
                ).fetchall()
            ]

        brand_tokens = _tokenize(f"{brand_name} {brand_niche} {pain_points}")
        scored = _score_topic_candidates(
            candidates,
            recent_topics=recent_topics,
            brand_niche=brand_niche,
            brand_tokens=brand_tokens,
            preferred_language=language,
        )

        if scored:
            best_row = scored[0][1]
            return (
                best_row["topic"],
                best_row.get("niche") or brand_niche,
                int(best_row["id"]),
                "Auto-picked highest brand-relevant unused topic",
            )
    finally:
        conn.close()

    # Dynamic brand-grounded fallback (zero hardcoded AI topic!)
    subject = brand_name or brand_niche or "your business"
    if language == "bn":
        fallback_topic = f"{subject}: কাস্টমারদের সবচেয়ে বড় ১টি সমস্যার সহজ সমাধান"
    else:
        fallback_topic = f"How Smart Teams Solve Daily Bottlenecks in {brand_niche}"
    return fallback_topic, brand_niche, None, "Auto-synthesized from active Brand Kit"


def rank_hooks_for_topic(
    user_id: int,
    workspace_id: int,
    topic: str,
    language: str,
    settings: Dict[str, str],
) -> Dict[str, Any]:
    """
    Ranks saved hooks against a specific Topic + active Brand Kit.
    Never blindly forces an unrelated hook onto a topic:
      - Hooks with keyword/brand relevance >= 22 are flagged as `is_matched = True`.
      - If no saved hook matches the topic, recommends `mode = 'ai_tailor'` so the Script Agent
        dynamically writes a 100% topic-relevant opening hook using winning hook patterns as style inspiration.
    """
    brand_name = (settings.get("brand_name") or "").strip()
    brand_niche = (settings.get("default_niche") or "").strip()

    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM hook_bank WHERE user_id = ? AND workspace_id = ? AND language = ? ORDER BY id DESC LIMIT 60",
            (user_id, workspace_id, language),
        ).fetchall()
        if not rows:
            rows = conn.execute(
                "SELECT * FROM hook_bank WHERE user_id = ? AND workspace_id = ? ORDER BY id DESC LIMIT 60",
                (user_id, workspace_id),
            ).fetchall()
    finally:
        conn.close()

    topic_tokens = _tokenize(topic)
    brand_tokens = _tokenize(f"{brand_name} {brand_niche}")

    ranked: List[Dict[str, Any]] = []
    for row in rows:
        item = dict(row)
        htxt = (item.get("hook_text") or "").strip()
        cat = (item.get("category") or "").strip()
        htokens = _tokenize(f"{htxt} {cat}")

        topic_pts, shared_topic = _jaccard_overlap_score(topic_tokens, htokens)
        brand_pts, shared_brand = _jaccard_overlap_score(brand_tokens, htokens)

        origin_bonus = 14 if cat.lower() in ("brand scan", "dual-loop a/b", "brand paired") else 0
        # Direct pair check if hook category explicitly stores a topic hint
        pair_bonus = 0
        if topic.strip() and cat.lower().startswith("pair:"):
            pair_toks = _tokenize(cat[5:])
            p_pts, _ = _jaccard_overlap_score(topic_tokens, pair_toks)
            if p_pts >= 18:
                pair_bonus = 85

        usage_penalty = min(20, int(item.get("times_used") or 0) * 4)
        perf_bonus = min(18, int(round(float(item.get("outlier_multiplier") or 5.0))))

        relevance_score = pair_bonus + topic_pts + int(brand_pts * 0.45) + origin_bonus
        total_score = relevance_score + perf_bonus - usage_penalty
        is_matched = (pair_bonus > 0) or (topic_pts >= 22) or (not topic.strip() and origin_bonus > 0)

        ranked.append(
            {
                "id": item["id"],
                "hook_text": htxt,
                "category": cat,
                "language": item.get("language", language),
                "outlier_multiplier": float(item.get("outlier_multiplier") or 1.0),
                "times_used": int(item.get("times_used") or 0),
                "match_score": total_score,
                "relevance_score": relevance_score,
                "is_matched": is_matched,
                "matched_keywords": sorted(set(shared_topic + shared_brand))[:4],
            }
        )

    ranked.sort(
        key=lambda x: (
            1 if x["is_matched"] else 0,
            x["match_score"],
            x["outlier_multiplier"],
            x["id"],
        ),
        reverse=True,
    )

    matched_items = [x for x in ranked if x["is_matched"]]
    recommended_mode = "matched_bank" if matched_items else "ai_tailor"
    top_recommended = matched_items[0] if matched_items else None
    style_patterns = [x["hook_text"] for x in ranked[:3]]

    return {
        "mode": recommended_mode,
        "recommended_hook": top_recommended,
        "matched_count": len(matched_items),
        "style_patterns": style_patterns,
        "items": ranked,
    }


def smart_select_hook(
    user_id: int,
    workspace_id: int,
    topic: str,
    language: str,
    settings: Dict[str, str],
    req_hook: str = "",
    req_hook_id: Optional[int] = None,
    topic_row_id: Optional[int] = None,
) -> Tuple[str, Optional[int], str]:
    """
    Rule-based Smart Hook Selector:
      1. If user typed or picked a custom hook / hook_id -> use it directly.
      2. If topic_row_id has an explicitly paired `hook_text` saved from Smart Analysis / Brand Scan -> use it directly!
      3. Otherwise run `rank_hooks_for_topic`:
         - If a saved hook genuinely matches the topic (`is_matched=True`), pick the top fresh matched hook!
         - If NO saved hook matches the topic, return `AUTO_TAILOR::<style inspiration>` so the Script Agent
           crafts a brand-new, 100% topic-and-caption-aligned 2-second hook dynamically (ZERO mismatch!).
    Returns: (hook_text_or_auto_token, used_hook_id, selection_reason)
    """
    if req_hook and req_hook.strip():
        return req_hook.strip(), None, "Custom / selected hook"

    if req_hook_id:
        conn = get_connection()
        hrow = conn.execute("SELECT * FROM hook_bank WHERE id = ? AND user_id = ?", (req_hook_id, user_id)).fetchone()
        conn.close()
        if hrow:
            return hrow["hook_text"], int(hrow["id"]), "Selected from Hook Bank"

    if topic_row_id:
        conn = get_connection()
        trow = conn.execute(
            "SELECT hook_text FROM content_map WHERE id = ? AND user_id = ?",
            (topic_row_id, user_id),
        ).fetchone()
        if trow and (trow["hook_text"] or "").strip():
            paired_hook = (trow["hook_text"] or "").strip()
            hmatch = conn.execute(
                "SELECT id FROM hook_bank WHERE user_id = ? AND workspace_id = ? AND hook_text = ? LIMIT 1",
                (user_id, workspace_id, paired_hook),
            ).fetchone()
            conn.close()
            return paired_hook, (int(hmatch["id"]) if hmatch else None), "Paired hook from Smart Analysis / Pipeline"
        conn.close()

    ranking = rank_hooks_for_topic(user_id, workspace_id, topic, language, settings)
    best = ranking.get("recommended_hook")
    if best and ranking["mode"] == "matched_bank":
        kws = ", ".join(best.get("matched_keywords") or [])
        reason = f"Auto-matched relevant hook from bank ({kws or best['category']})"
        return best["hook_text"], int(best["id"]), reason

    patterns = " || ".join(ranking.get("style_patterns") or [])
    return f"AUTO_TAILOR::{patterns}", None, "Auto-crafting fresh topic-relevant hook for this script & caption"


def _compute_upcoming_slot_schedule(settings: Dict[str, str], count: int) -> List[Dict[str, str]]:
    """Calculates upcoming Auto-Pilot run dates & slot times so each queued script shows when it will auto-generate."""
    from app.services.scheduler_service import _get_autopilot_slots

    slots = [s for s in _get_autopilot_slots(settings) if s.get("enabled", True)]
    if not slots:
        slots = [
            {
                "id": "default_slot",
                "label": "Daily Slot 1",
                "generate_time": settings.get("daily_research_time", "06:00"),
                "publish_time": settings.get("daily_publish_time", "19:00"),
                "language": settings.get("default_language", "en"),
            }
        ]
    freq = (settings.get("autopilot_frequency") or "daily").strip().lower()
    now = datetime.now()
    hhmm_now = now.strftime("%H:%M")

    schedule: List[Dict[str, str]] = []
    day_offset = 0
    while len(schedule) < count and day_offset < 45:
        cand_date = now.date() + timedelta(days=day_offset)
        weekday = cand_date.weekday()
        day_ok = (
            freq == "daily"
            or (freq == "weekdays" and weekday < 5)
            or (freq == "every_2_days" and cand_date.day % 2 == 0)
        )
        if day_ok:
            for s in slots:
                gen_t = str(s.get("generate_time") or "06:00")
                pub_t = str(s.get("publish_time") or "19:00")
                if day_offset == 0 and gen_t <= hhmm_now:
                    continue
                schedule.append(
                    {
                        "date": cand_date.isoformat(),
                        "day_offset": str(day_offset),
                        "slot_label": str(s.get("label") or "Daily Slot"),
                        "generate_time": gen_t,
                        "publish_time": pub_t,
                        "language": str(s.get("language") or settings.get("default_language", "en")),
                    }
                )
                if len(schedule) >= count:
                    break
        day_offset += 1
    return schedule


def _infer_source_badge(row: Dict[str, Any]) -> str:
    run_id = row.get("source_run_id")
    if run_id:
        return f"Smart Analysis #{run_id}"
    notes = (row.get("notes") or "").lower()
    if "dual analytics" in notes:
        return "Smart Analysis"
    if "brand scan" in notes:
        return "Brand Scan"
    if "outlier" in notes:
        return "Viral Outlier"
    return "Topic Planner"


def get_script_pipeline_queue(
    user_id: int,
    workspace_id: int,
    settings: Dict[str, str],
) -> Dict[str, Any]:
    """
    Returns the exact ordered Auto-Pilot Video Generation Pipeline:
      - `queued`: All unused (`not_yet`) scripts ranked in the EXACT sequence Daily Auto-Pilot will render them (#1, #2, #3...).
      - `completed`: Recent (`made`) scripts linked to their rendered Reel (title, cover, status, full scenes).
    """
    brand_name = (settings.get("brand_name") or "").strip()
    brand_niche = (settings.get("default_niche") or "Business & Growth").strip()
    pain_points = (settings.get("customer_pain_points") or "").strip()
    default_lang = (settings.get("default_language") or "en").strip()
    default_cta = (settings.get("default_cta_keyword") or "GUIDE").strip()
    autopilot_enabled = (settings.get("autopilot_enabled") or "true").lower() == "true"
    autopilot_frequency = (settings.get("autopilot_frequency") or "daily").strip()

    conn = get_connection()
    try:
        recent_reels_rows = conn.execute(
            """
            SELECT id, title, topic, hook_used, status, cover_path, video_path,
                   scheduled_date, scheduled_time, views, verdict, script_json, created_at
            FROM reels
            WHERE user_id = ? AND workspace_id = ?
            ORDER BY id DESC LIMIT 30
            """,
            (user_id, workspace_id),
        ).fetchall()
        recent_reels = [dict(r) for r in recent_reels_rows]
        recent_topics = {(r.get("topic") or "").strip().lower() for r in recent_reels[:5]}

        pending_rows = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM content_map WHERE user_id = ? AND workspace_id = ? AND status = 'not_yet' ORDER BY id DESC LIMIT 40",
                (user_id, workspace_id),
            ).fetchall()
        ]
        made_rows = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM content_map WHERE user_id = ? AND workspace_id = ? AND status != 'not_yet' ORDER BY id DESC LIMIT 12",
                (user_id, workspace_id),
            ).fetchall()
        ]
    finally:
        conn.close()

    brand_tokens = _tokenize(f"{brand_name} {brand_niche} {pain_points}")
    scored_pending = _score_topic_candidates(
        pending_rows,
        recent_topics=recent_topics,
        brand_niche=brand_niche,
        brand_tokens=brand_tokens,
        preferred_language=default_lang,
    )

    upcoming_slots = _compute_upcoming_slot_schedule(settings, max(1, len(scored_pending)))

    # Map topic lower -> latest matching reel for quick cross-reference
    reel_by_topic: Dict[str, Dict[str, Any]] = {}
    for rl in recent_reels:
        tk = (rl.get("topic") or "").strip().lower()
        if tk and tk not in reel_by_topic:
            try:
                sc_data = json.loads(rl.get("script_json") or "{}")
                scenes = sc_data.get("scenes") if isinstance(sc_data, dict) else []
            except Exception:
                scenes = []
            reel_by_topic[tk] = {
                "id": int(rl["id"]),
                "title": rl.get("title") or "",
                "status": rl.get("status") or "draft",
                "cover_path": rl.get("cover_path") or "",
                "video_path": rl.get("video_path") or "",
                "scheduled_date": rl.get("scheduled_date") or "",
                "scheduled_time": rl.get("scheduled_time") or "",
                "views": int(rl.get("views") or 0),
                "verdict": rl.get("verdict") or "pending",
                "scenes_count": len(scenes) if isinstance(scenes, list) else 0,
                "scenes": scenes[:6] if isinstance(scenes, list) else [],
            }

    queued_items: List[Dict[str, Any]] = []
    for idx, (score, row) in enumerate(scored_pending):
        topic_txt = (row.get("topic") or "").strip()
        title_txt = (row.get("title") or "").strip() or topic_txt
        lang = (row.get("language") or default_lang).strip()
        saved_hook = (row.get("hook_text") or "").strip()
        hook_source = "paired"
        hook_id: Optional[int] = None

        if not saved_hook:
            ranking = rank_hooks_for_topic(user_id, workspace_id, topic_txt, lang, settings)
            best = ranking.get("recommended_hook")
            if best and ranking.get("mode") == "matched_bank":
                saved_hook = best["hook_text"]
                hook_id = int(best["id"])
                hook_source = "matched_bank"
            else:
                saved_hook = ""
                hook_source = "auto_craft"

        outline = _parse_script_outline(row.get("script_outline"), default_cta=default_cta)
        beats = outline["beats"]
        if not beats:
            beats = _build_default_beats_from_topic(
                title=title_txt,
                topic=topic_txt,
                hook=saved_hook,
                cta_keyword=outline["cta_keyword"],
                language=lang,
                notes=str(row.get("notes") or ""),
            )
        slot_info = upcoming_slots[idx] if idx < len(upcoming_slots) else None

        queued_items.append(
            {
                "position": idx + 1,
                "id": int(row["id"]),
                "title": title_txt,
                "topic": topic_txt,
                "hook": saved_hook,
                "hook_id": hook_id,
                "hook_source": hook_source,
                "script_beats": beats,
                "cta_keyword": outline["cta_keyword"],
                "niche": row.get("niche") or brand_niche,
                "language": lang,
                "outlier_score": float(row.get("outlier_score") or 10.0),
                "notes": row.get("notes") or "",
                "status": "not_yet",
                "source_run_id": row.get("source_run_id"),
                "source_badge": _infer_source_badge(row),
                "queue_order": int(row.get("queue_order") or 0),
                "score": score,
                "created_at": row.get("created_at") or "",
                "estimated_date": slot_info["date"] if slot_info else "",
                "estimated_generate_time": slot_info["generate_time"] if slot_info else settings.get("daily_research_time", "06:00"),
                "estimated_publish_time": slot_info["publish_time"] if slot_info else settings.get("daily_publish_time", "19:00"),
                "estimated_slot_label": slot_info["slot_label"] if slot_info else "Daily Slot",
                "estimated_day_offset": int(slot_info["day_offset"]) if slot_info else idx,
            }
        )

    completed_items: List[Dict[str, Any]] = []
    for row in made_rows:
        topic_txt = (row.get("topic") or "").strip()
        title_txt = (row.get("title") or "").strip() or topic_txt
        outline = _parse_script_outline(row.get("script_outline"), default_cta=default_cta)
        linked = reel_by_topic.get(topic_txt.lower())
        completed_items.append(
            {
                "id": int(row["id"]),
                "title": title_txt,
                "topic": topic_txt,
                "hook": (row.get("hook_text") or "").strip() or (linked["title"] if linked else ""),
                "script_beats": outline["beats"],
                "cta_keyword": outline["cta_keyword"],
                "niche": row.get("niche") or brand_niche,
                "language": (row.get("language") or default_lang).strip(),
                "outlier_score": float(row.get("outlier_score") or 10.0),
                "source_run_id": row.get("source_run_id"),
                "source_badge": _infer_source_badge(row),
                "status": "made",
                "created_at": row.get("created_at") or "",
                "linked_reel": linked,
            }
        )

    from app.services.scheduler_service import _get_autopilot_slots

    active_slots = [s for s in _get_autopilot_slots(settings) if s.get("enabled", True)]

    return {
        "autopilot_enabled": autopilot_enabled,
        "autopilot_frequency": autopilot_frequency,
        "active_slots": active_slots,
        "queued_count": len(queued_items),
        "completed_count": len(completed_items),
        "queued": queued_items,
        "completed": completed_items,
    }


def reorder_pipeline_topic(
    user_id: int,
    workspace_id: int,
    topic_id: int,
    settings: Dict[str, str],
    action: str = "top",
) -> Dict[str, Any]:
    """
    Reorders a queued (`not_yet`) script in the Auto-Pilot pipeline:
      - `top`: promotes item to #1 Next Up
      - `up`: swaps with the item immediately before it
      - `down`: swaps with the item immediately after it
    Persists explicit `queue_order` (1..N) across all currently queued items so the exact sequence is locked.
    """
    queue_data = get_script_pipeline_queue(user_id, workspace_id, settings)
    ids = [int(it["id"]) for it in queue_data["queued"]]
    if topic_id not in ids:
        return {"ok": False, "message": "Script topic is not in the active queue."}

    idx = ids.index(topic_id)
    if action == "top" and idx > 0:
        ids.insert(0, ids.pop(idx))
    elif action == "up" and idx > 0:
        ids[idx - 1], ids[idx] = ids[idx], ids[idx - 1]
    elif action == "down" and idx < len(ids) - 1:
        ids[idx + 1], ids[idx] = ids[idx], ids[idx + 1]

    conn = get_connection()
    for pos, tid in enumerate(ids, start=1):
        conn.execute(
            "UPDATE content_map SET queue_order = ? WHERE id = ? AND user_id = ? AND workspace_id = ?",
            (pos, tid, user_id, workspace_id),
        )
    conn.commit()
    conn.close()
    return {"ok": True, "pipeline": get_script_pipeline_queue(user_id, workspace_id, settings)}


def set_pipeline_order(
    user_id: int,
    workspace_id: int,
    ordered_ids: List[int],
    settings: Dict[str, str],
) -> Dict[str, Any]:
    """Persists an exact drag-and-drop sequence (`queue_order` 1..N) across queued scripts."""
    queue_data = get_script_pipeline_queue(user_id, workspace_id, settings)
    valid_ids = [int(it["id"]) for it in queue_data["queued"]]
    valid_set = set(valid_ids)

    final_ids: List[int] = []
    seen = set()
    for raw_id in ordered_ids:
        tid = int(raw_id)
        if tid in valid_set and tid not in seen:
            final_ids.append(tid)
            seen.add(tid)
    for tid in valid_ids:
        if tid not in seen:
            final_ids.append(tid)

    conn = get_connection()
    for pos, tid in enumerate(final_ids, start=1):
        conn.execute(
            "UPDATE content_map SET queue_order = ? WHERE id = ? AND user_id = ? AND workspace_id = ?",
            (pos, tid, user_id, workspace_id),
        )
    conn.commit()
    conn.close()
    return {"ok": True, "pipeline": get_script_pipeline_queue(user_id, workspace_id, settings)}


def update_pipeline_topic(
    user_id: int,
    workspace_id: int,
    topic_id: int,
    settings: Dict[str, str],
    title: Optional[str] = None,
    topic: Optional[str] = None,
    hook: Optional[str] = None,
    script_beats: Optional[List[str]] = None,
    cta_keyword: Optional[str] = None,
    language: Optional[str] = None,
) -> Dict[str, Any]:
    """Edits a queued pipeline script (title, topic, opening hook, and beat-by-beat outline) and syncs paired hook."""
    conn = get_connection()
    row = conn.execute(
        "SELECT * FROM content_map WHERE id = ? AND user_id = ? AND workspace_id = ?",
        (topic_id, user_id, workspace_id),
    ).fetchone()
    if not row:
        conn.close()
        return {"ok": False, "message": "Pipeline script not found."}
    cur_d = dict(row)

    new_title = (title if title is not None else cur_d.get("title") or "").strip()
    new_topic = (topic if topic is not None else cur_d.get("topic") or "").strip() or new_title
    if not new_title:
        new_title = new_topic
    new_hook = (hook if hook is not None else cur_d.get("hook_text") or "").strip()
    new_lang = (language if language in ("en", "bn") else cur_d.get("language") or "bn").strip()

    existing_outline = _parse_script_outline(
        cur_d.get("script_outline"),
        default_cta=(settings.get("default_cta_keyword") or "GUIDE").strip(),
    )
    new_beats = (
        [str(b).strip() for b in script_beats if str(b).strip()]
        if script_beats is not None
        else existing_outline["beats"]
    )
    new_cta = (cta_keyword if cta_keyword is not None else existing_outline["cta_keyword"]).strip() or "GUIDE"
    outline_json = json.dumps({"beats": new_beats, "cta_keyword": new_cta}, ensure_ascii=False)

    conn.execute(
        """
        UPDATE content_map
        SET title = ?, topic = ?, hook_text = ?, script_outline = ?, language = ?
        WHERE id = ? AND user_id = ? AND workspace_id = ?
        """,
        (new_title[:140], new_topic[:240], new_hook[:300], outline_json, new_lang, topic_id, user_id, workspace_id),
    )

    # Keep paired hook_bank entry synced cleanly if hook changed
    old_hook = (cur_d.get("hook_text") or "").strip()
    if new_hook and new_hook != old_hook:
        if old_hook:
            conn.execute(
                "UPDATE hook_bank SET hook_text = ?, language = ? WHERE user_id = ? AND workspace_id = ? AND hook_text = ?",
                (new_hook, new_lang, user_id, workspace_id, old_hook),
            )
        exists_h = conn.execute(
            "SELECT id FROM hook_bank WHERE user_id = ? AND workspace_id = ? AND hook_text = ?",
            (user_id, workspace_id, new_hook),
        ).fetchone()
        if not exists_h:
            from app.database import utc_now

            conn.execute(
                """
                INSERT INTO hook_bank (user_id, workspace_id, hook_text, category, language, outlier_multiplier, is_winner, times_used, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?)
                """,
                (user_id, workspace_id, new_hook, f"Pair: {new_topic[:52]}", new_lang, float(cur_d.get("outlier_score") or 15.0), utc_now()),
            )
    conn.commit()
    conn.close()
    return {"ok": True, "pipeline": get_script_pipeline_queue(user_id, workspace_id, settings)}


def delete_pipeline_topic(
    user_id: int,
    workspace_id: int,
    topic_id: int,
    settings: Dict[str, str],
) -> Dict[str, Any]:
    """Removes a script permanently from the Auto-Pilot queue (and cleans up its unused paired hook)."""
    conn = get_connection()
    row = conn.execute(
        "SELECT id, hook_text FROM content_map WHERE id = ? AND user_id = ? AND workspace_id = ?",
        (topic_id, user_id, workspace_id),
    ).fetchone()
    if not row:
        conn.close()
        return {"ok": False, "message": "Pipeline script not found."}
    paired_hook = (row["hook_text"] or "").strip()
    conn.execute(
        "DELETE FROM content_map WHERE id = ? AND user_id = ? AND workspace_id = ?",
        (topic_id, user_id, workspace_id),
    )
    if paired_hook:
        conn.execute(
            "DELETE FROM hook_bank WHERE user_id = ? AND workspace_id = ? AND hook_text = ? AND times_used = 0",
            (user_id, workspace_id, paired_hook),
        )
    conn.commit()
    conn.close()
    return {"ok": True, "pipeline": get_script_pipeline_queue(user_id, workspace_id, settings)}

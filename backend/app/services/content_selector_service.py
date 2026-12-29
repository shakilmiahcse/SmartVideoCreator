from __future__ import annotations

import re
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
      2. Otherwise score all unused ('not_yet') topics matching language:
         - Avoid repeating topics used in the last 5 reels.
         - Prefer freshly scanned Brand Scan / Growth Insights topics (+40).
         - Prefer topics matching active Brand Name, Niche, and Customer Pain Points (+12 per keyword).
         - Break ties by outlier_score and recency (id DESC).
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

        candidates = conn.execute(
            "SELECT * FROM content_map WHERE user_id = ? AND workspace_id = ? AND status = 'not_yet' AND language = ? ORDER BY id DESC LIMIT 40",
            (user_id, workspace_id, language),
        ).fetchall()
        if not candidates:
            candidates = conn.execute(
                "SELECT * FROM content_map WHERE user_id = ? AND workspace_id = ? AND status = 'not_yet' ORDER BY id DESC LIMIT 40",
                (user_id, workspace_id),
            ).fetchall()

        brand_tokens = _tokenize(f"{brand_name} {brand_niche} {pain_points}")

        best_row = None
        best_score = -10_000.0
        for row in candidates:
            t_txt = (row["topic"] or "").strip()
            if not t_txt:
                continue
            notes = (row["notes"] or "").lower()
            r_niche = (row["niche"] or "").strip()
            score = float(row["outlier_score"] or 5.0) * 2.0

            if t_txt.lower() in recent_topics:
                score -= 80.0
            if "brand scan" in notes or "dual analytics" in notes:
                score += 45.0
            if brand_niche and r_niche and brand_niche.lower()[:12] in r_niche.lower():
                score += 25.0
            overlap_pts, _ = _jaccard_overlap_score(brand_tokens, _tokenize(f"{t_txt} {r_niche}"))
            score += overlap_pts
            # Slight recency boost so newer topics win ties
            score += min(15.0, (int(row["id"]) % 1000) * 0.01)

            if score > best_score:
                best_score = score
                best_row = row

        if best_row is not None:
            return (
                best_row["topic"],
                best_row["niche"] or brand_niche,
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
) -> Tuple[str, Optional[int], str]:
    """
    Rule-based Smart Hook Selector:
      1. If user typed or picked a custom hook / hook_id -> use it directly.
      2. Otherwise run `rank_hooks_for_topic`:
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

    ranking = rank_hooks_for_topic(user_id, workspace_id, topic, language, settings)
    best = ranking.get("recommended_hook")
    if best and ranking["mode"] == "matched_bank":
        kws = ", ".join(best.get("matched_keywords") or [])
        reason = f"Auto-matched relevant hook from bank ({kws or best['category']})"
        return best["hook_text"], int(best["id"]), reason

    patterns = " || ".join(ranking.get("style_patterns") or [])
    return f"AUTO_TAILOR::{patterns}", None, "Auto-crafting fresh topic-relevant hook for this script & caption"

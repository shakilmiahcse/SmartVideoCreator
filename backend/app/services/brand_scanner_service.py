from __future__ import annotations

import html
import json
import re
import uuid
from io import BytesIO
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urljoin, urlparse

import httpx

from app.database import MEDIA_DIR, get_all_settings, get_connection, update_settings, utc_now
from app.services.llm_service import call_llm_json


def _normalize_url(raw: str) -> str:
    u = (raw or "").strip()
    if not u:
        return ""
    if not re.match(r"^https?://", u, re.IGNORECASE):
        u = "https://" + u
    return u


def _strip_html(raw_html: str) -> str:
    txt = re.sub(r"(?is)<(script|style|noscript|svg)[^>]*>.*?</\1>", " ", raw_html or "")
    txt = re.sub(r"(?s)<[^>]+>", " ", txt)
    txt = html.unescape(txt)
    txt = re.sub(r"\s+", " ", txt).strip()
    return txt


def _extract_meta(raw_html: str, base_url: str) -> Dict[str, Any]:
    title_m = re.search(r"(?is)<title[^>]*>(.*?)</title>", raw_html)
    title = html.unescape(title_m.group(1)).strip() if title_m else ""

    def meta_val(prop: str) -> str:
        m = re.search(
            rf'(?is)<meta[^>]+(?:name|property)=["\']{re.escape(prop)}["\'][^>]+content=["\']([^"\']+)["\']',
            raw_html,
        )
        if not m:
            m = re.search(
                rf'(?is)<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:name|property)=["\']{re.escape(prop)}["\']',
                raw_html,
            )
        return html.unescape(m.group(1)).strip() if m else ""

    desc = meta_val("description") or meta_val("og:description")
    site_name = meta_val("og:site_name") or meta_val("og:title") or title

    # Headings (H1 & H2) capture real services & slogans cleanly
    headings = [
        _strip_html(m.group(1))
        for m in re.finditer(r"(?is)<h[12][^>]*>(.*?)</h[12]>", raw_html)
    ]
    headings = [h for h in headings if 3 <= len(h) <= 140][:18]

    # Candidate logo URLs (img with logo in src/alt/class, or apple-touch-icon / og:image)
    logo_candidates: List[str] = []
    for m in re.finditer(r'(?is)<img[^>]+src=["\']([^"\']+)["\'][^>]*>', raw_html):
        tag = m.group(0)
        src = m.group(1).strip()
        if not src or src.startswith("data:"):
            continue
        if re.search(r"logo|brand", tag, re.IGNORECASE):
            logo_candidates.append(urljoin(base_url, src))
    for m in re.finditer(
        r'(?is)<link[^>]+rel=["\'][^"\']*(?:apple-touch-icon|icon)[^"\']*["\'][^>]+href=["\']([^"\']+)["\']',
        raw_html,
    ):
        href = m.group(1).strip()
        if href and not href.startswith("data:") and not href.lower().endswith(".svg"):
            logo_candidates.append(urljoin(base_url, href))
    og_img = meta_val("og:image")
    if og_img:
        logo_candidates.append(urljoin(base_url, og_img))

    plain = _strip_html(raw_html)
    emails = sorted(set(re.findall(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", plain)))
    emails = [e for e in emails if not any(bad in e.lower() for bad in ("example.com", "sentry", "wixpress", "noreply"))][:3]

    phones = re.findall(r"(?:\+?\d[\d\s\-().]{7,18}\d)", plain)
    clean_phones: List[str] = []
    for p in phones:
        digits = re.sub(r"\D", "", p)
        if 9 <= len(digits) <= 15 and p.strip() not in clean_phones:
            clean_phones.append(p.strip())
    clean_phones = clean_phones[:3]

    return {
        "title": title[:120],
        "site_name": site_name[:100],
        "description": desc[:320],
        "headings": headings,
        "emails": emails,
        "phones": clean_phones,
        "logo_candidates": logo_candidates[:5],
        "text_snippet": plain[:3400],
    }


async def _try_download_logo(urls: List[str], user_id: int) -> str:
    """Downloads the first valid raster logo image (PNG/JPG/WebP) into MEDIA_DIR/brand_assets."""
    if not urls:
        return ""
    from PIL import Image

    headers = {"User-Agent": "Mozilla/5.0 (compatible; ReelForgeBrandScanner/1.0)"}
    async with httpx.AsyncClient(timeout=12, follow_redirects=True, headers=headers) as client:
        for u in urls[:5]:
            if not u or u.lower().endswith(".svg"):
                continue
            try:
                r = await client.get(u)
                if r.status_code != 200 or not r.content or len(r.content) > 6 * 1024 * 1024:
                    continue
                with Image.open(BytesIO(r.content)) as im:
                    w, h = im.size
                    if w < 24 or h < 24:
                        continue
                    rgba = im.convert("RGBA")
                    rgba.thumbnail((512, 512))
                    brand_dir = MEDIA_DIR / "brand_assets"
                    brand_dir.mkdir(parents=True, exist_ok=True)
                    for old in brand_dir.glob(f"user_{user_id}_logo_*.png"):
                        try:
                            old.unlink()
                        except Exception:
                            pass
                    fname = f"user_{user_id}_logo_{uuid.uuid4().hex[:6]}.png"
                    rgba.save(brand_dir / fname, "PNG", optimize=True)
                    return f"/media/brand_assets/{fname}"
            except Exception:
                continue
    return ""


async def _fetch_website_bundle(url: str) -> Dict[str, Any]:
    norm_url = _normalize_url(url)
    parsed = urlparse(norm_url)
    if not parsed.netloc:
        raise ValueError("Please enter a valid website or Facebook Page URL.")

    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9,bn;q=0.8",
    }
    async with httpx.AsyncClient(timeout=18, follow_redirects=True, headers=headers) as client:
        resp = await client.get(norm_url)
        resp.raise_for_status()
        home_html = resp.text[:250_000]
        final_url = str(resp.url)
        meta = _extract_meta(home_html, final_url)

        # Opportunistically check /about or /contact if contact/address info is missing on homepage
        extra_snippets: List[str] = []
        if not meta["emails"] or not meta["phones"]:
            origin = f"{urlparse(final_url).scheme}://{urlparse(final_url).netloc}"
            for suffix in ("/contact", "/about"):
                try:
                    sr = await client.get(origin + suffix, timeout=8)
                    if sr.status_code == 200 and "text/html" in (sr.headers.get("content-type") or ""):
                        sm = _extract_meta(sr.text[:120_000], origin + suffix)
                        meta["emails"] = sorted(set(meta["emails"] + sm["emails"]))[:3]
                        for ph in sm["phones"]:
                            if ph not in meta["phones"]:
                                meta["phones"].append(ph)
                        extra_snippets.append(sm["text_snippet"][:900])
                except Exception:
                    continue

        meta["url"] = final_url
        meta["domain"] = urlparse(final_url).netloc.replace("www.", "")
        if extra_snippets:
            meta["text_snippet"] = (meta["text_snippet"] + " " + " ".join(extra_snippets))[:4200]
        return meta


async def _fetch_connected_facebook_page_bundle(settings: Dict[str, str]) -> Dict[str, Any]:
    page_id = (settings.get("facebook_page_id") or "").strip()
    token = (settings.get("facebook_page_access_token") or "").strip()
    if not (page_id and token):
        raise ValueError("Connect your Facebook Page first in Settings → Social Channels, or paste a website URL.")

    async with httpx.AsyncClient(timeout=18) as client:
        r = await client.get(
            f"https://graph.facebook.com/v20.0/{page_id}",
            params={
                "fields": "id,name,username,category,about,description,website,phone,emails,single_line_address,picture.type(large)",
                "access_token": token,
            },
        )
        if r.status_code != 200:
            raise ValueError(f"Facebook Page lookup failed (HTTP {r.status_code}).")
        d = r.json()
        pic_url = (d.get("picture") or {}).get("data", {}).get("url", "")
        emails = d.get("emails") or []
        phones = [d["phone"]] if d.get("phone") else []
        website = (d.get("website") or "").strip()
        summary_text = " | ".join(
            x
            for x in [
                d.get("name", ""),
                d.get("category", ""),
                d.get("about", ""),
                d.get("description", ""),
                d.get("single_line_address", ""),
            ]
            if x
        )
        return {
            "url": website or f"https://facebook.com/{d.get('username') or page_id}",
            "domain": (urlparse(_normalize_url(website)).netloc.replace("www.", "") if website else d.get("username") or "facebook"),
            "title": d.get("name", ""),
            "site_name": d.get("name", ""),
            "description": d.get("about") or d.get("description") or "",
            "headings": [d.get("category", "")] if d.get("category") else [],
            "emails": emails[:2],
            "phones": phones[:2],
            "address_hint": d.get("single_line_address", ""),
            "logo_candidates": [pic_url] if pic_url else [],
            "text_snippet": summary_text[:3200],
        }


async def scan_and_build_brand_profile(
    user_id: int,
    workspace_id: int,
    source_type: str = "website",
    source_url: str = "",
    language: str = "bn",
    seed_topics: bool = True,
) -> Dict[str, Any]:
    """
    Dynamically scans ANY Website URL or Connected Facebook Page, downloads its logo,
    extracts real services/contact/address, and builds a complete Customer-First Brand Kit + Knowledge Sources + Topics/Hooks.
    Zero hardcoded brand code!
    """
    settings = get_all_settings(raw=True, user_id=user_id)
    if source_type == "facebook_page":
        bundle = await _fetch_connected_facebook_page_bundle(settings)
    else:
        bundle = await _fetch_website_bundle(source_url)

    # Download real brand logo if available
    logo_path = await _try_download_logo(bundle.get("logo_candidates") or [], user_id)

    lang_label = "Bengali (natural Bangla for Bangladesh/global audience)" if language == "bn" else "English"
    compact_input = {
        "url": bundle.get("url", ""),
        "site_name": bundle.get("site_name", ""),
        "title": bundle.get("title", ""),
        "description": bundle.get("description", ""),
        "headings": bundle.get("headings", [])[:14],
        "emails": bundle.get("emails", []),
        "phones": bundle.get("phones", []),
        "address_hint": bundle.get("address_hint", ""),
        "content_excerpt": bundle.get("text_snippet", "")[:2800],
    }

    system_prompt = (
        "You are an international brand strategist. Analyze the scanned website or Facebook Page data and build a complete "
        "Customer-First, Business-Second (90% pure audience value, zero pushy sales pitch) short-form content brand kit. "
        "Use ONLY facts grounded in the scanned content. Return ONLY valid compact JSON."
    )
    user_prompt = (
        f"Scanned Brand Data:\n{json.dumps(compact_input, ensure_ascii=False)}\n\n"
        f"Target Content Language for topics/hooks: {lang_label}\n"
        "Return strictly this JSON structure:\n"
        "{\n"
        '  "brand_name": "Clean official brand/organization name",\n'
        '  "brand_handle": "@CleanHandle",\n'
        '  "brand_slogan": "Punchy memorable slogan (<= 65 chars)",\n'
        '  "brand_website": "https://...",\n'
        '  "brand_phone": "Extracted phone or empty string",\n'
        '  "brand_email": "Extracted email or empty string",\n'
        '  "brand_address": "Extracted office/city address or empty string",\n'
        '  "brand_hashtags": "#BrandTag #NicheTag #ValueTag",\n'
        '  "default_niche": "Clear concise niche",\n'
        '  "default_cta_keyword": "1-word CTA like GUIDE or DEMO",\n'
        '  "target_audience": "Who this brand serves",\n'
        '  "brand_tone": "Helpful non-salesy voice tone",\n'
        '  "customer_pain_points": "Real daily problems their customers/organizations face",\n'
        '  "brand_value_promise": "How content adds genuine value so viewers organically discover and trust the brand",\n'
        '  "knowledge_sources": [\n'
        '    {"title": "Verified Products / Services", "type": "fact", "content": "Concise factual summary of real offerings"},\n'
        '    {"title": "Trust & Contact Facts", "type": "fact", "content": "Key reliability facts, location, support"}\n'
        '  ],\n'
        '  "growing_brands": [\n'
        '    {"handle": "@LocalOrRegionalGrowingPeer1", "platform": "YouTube Shorts", "focus": "Same-country/regional growing peer in exact niche (NOT mega-giants like OpenAI/Google/Apple)"},\n'
        '    {"handle": "@LocalOrRegionalGrowingPeer2", "platform": "Facebook Reels", "focus": "Relatable growing peer brand targeting the same local market & audience"},\n'
        '    {"handle": "@LocalOrRegionalGrowingPeer3", "platform": "YouTube Shorts", "focus": "Fast-growing practical educator/business channel in this region & niche"}\n'
        '  ],\n'
        '  "topic_hooks": [\n'
        '    {"topic": "Customer-first short video topic 1 solving a real audience pain point", "hook": "Matching 2-second curiosity/pain-point hook specifically for topic 1"},\n'
        '    {"topic": "Customer-first short video topic 2", "hook": "Matching 2-second hook specifically for topic 2"},\n'
        '    {"topic": "Customer-first short video topic 3", "hook": "Matching 2-second hook specifically for topic 3"},\n'
        '    {"topic": "Customer-first short video topic 4", "hook": "Matching 2-second hook specifically for topic 4"},\n'
        '    {"topic": "Customer-first short video topic 5", "hook": "Matching 2-second hook specifically for topic 5"}\n'
        '  ]\n'
        "}"
    )

    parsed, engine_used = await call_llm_json(settings, system_prompt, user_prompt, max_tokens=1300, agent_role="script")

    # Deterministic smart fallback when no cloud AI key is configured yet
    if not isinstance(parsed, dict) or not parsed.get("brand_name"):
        raw_name = (bundle.get("site_name") or bundle.get("title") or bundle.get("domain") or "My Brand").split("|")[0].split("—")[0].split("-")[0].strip()
        clean_handle = "@" + re.sub(r"[^A-Za-z0-9]", "", raw_name)[:18] or "@MYBRAND"
        desc = bundle.get("description") or (bundle.get("headings")[0] if bundle.get("headings") else f"Smart solutions by {raw_name}")
        top_heads = ", ".join(bundle.get("headings")[:5]) or desc
        parsed = {
            "brand_name": raw_name[:60],
            "brand_handle": clean_handle,
            "brand_slogan": desc[:65],
            "brand_website": bundle.get("url", ""),
            "brand_phone": (bundle.get("phones") or [""])[0],
            "brand_email": (bundle.get("emails") or [""])[0],
            "brand_address": bundle.get("address_hint", ""),
            "brand_hashtags": f"#{re.sub(r'[^A-Za-z0-9]', '', raw_name)[:18]} #ValueFirst #GrowthTips",
            "default_niche": (bundle.get("headings")[0] if bundle.get("headings") else raw_name)[:80],
            "default_cta_keyword": "GUIDE",
            "target_audience": f"Customers, founders & organizations looking for solutions related to {raw_name}",
            "brand_tone": "Helpful advisor — clear, practical, problem-solving, zero hard sell",
            "customer_pain_points": f"Common daily challenges and bottlenecks solved by {top_heads[:160]}",
            "brand_value_promise": f"Deliver actionable insights and practical guides so audiences organically discover and trust {raw_name}",
            "knowledge_sources": [
                {"title": f"{raw_name} Verified Offerings", "type": "fact", "content": f"Website ({bundle.get('url', '')}): {desc}. Key areas: {top_heads[:320]}"},
                {"title": "Customer-First Content Policy", "type": "rule", "content": "Solve audience problems first with 90% pure value; never sound like a pushy advertisement."},
            ],
            "growing_brands": [
                {"handle": "@HubSpot", "platform": "YouTube Shorts", "focus": "Customer-First Growth"},
                {"handle": "@Shopify", "platform": "YouTube Shorts", "focus": "Business Operations"},
            ],
            "topic_hooks": (
                [
                    {
                        "topic": f"{raw_name}: গ্রাহকরা প্রতিদিন যে ৩টি ভুলে সময় ও টাকা নষ্ট করেন",
                        "hook": f"আপনার কাজে কি প্রতিদিন অযথা সময় নষ্ট হচ্ছে? {raw_name}-এর এই সহজ নিয়মটা জানুন।",
                    },
                    {
                        "topic": f"কীভাবে স্মার্ট টিমগুলো {top_heads[:50] or raw_name} দিয়ে দ্রুত রেজাল্ট পায়",
                        "hook": f"আন্দাজে কাজ না করে সেরা টিমগুলো প্রতিদিন যে ১টি ফর্মুলা ফলো করে।",
                    },
                    {
                        "topic": f"প্রতিষ্ঠানের লুকানো সমস্যা চিহ্নিত ও সমাধানের সহজ উপায় ({raw_name})",
                        "hook": f"প্রতি সপ্তাহে কাজ এলোমেলো হয়ে গেলে সবার আগে এই ১টি ভুল ঠিক করুন।",
                    },
                ]
                if language == "bn"
                else [
                    {
                        "topic": f"3 Mistakes Organizations Make Around {raw_name}'s Core Niche",
                        "hook": f"Most teams lose hours every week to this one hidden mistake in {raw_name}'s space.",
                    },
                    {
                        "topic": f"How Smart Teams Save Hours Every Week ({raw_name} Breakdown)",
                        "hook": f"Stop guessing — here is the simple workflow top organizations use to move faster.",
                    },
                    {
                        "topic": f"Hidden Bottlenecks Hurting Growth — And How to Fix Them",
                        "hook": f"If your daily operations feel chaotic every week, fix this one bottleneck first.",
                    },
                ]
            ),
        }

    # Build clean settings updates
    sources_clean = []
    for i, ks in enumerate((parsed.get("knowledge_sources") or [])[:5]):
        if isinstance(ks, dict) and str(ks.get("content") or "").strip():
            sources_clean.append(
                {
                    "id": f"scanned_src_{i + 1}_{uuid.uuid4().hex[:4]}",
                    "title": str(ks.get("title") or "Verified Brand Source")[:90],
                    "type": str(ks.get("type") or "fact") if ks.get("type") in ("fact", "url", "channel", "rule") else "fact",
                    "enabled": True,
                    "content": str(ks.get("content") or "")[:600],
                }
            )

    brands_clean = []
    for i, gb in enumerate((parsed.get("growing_brands") or [])[:4]):
        if isinstance(gb, dict) and str(gb.get("handle") or "").strip():
            h = str(gb.get("handle")).strip()
            if not h.startswith("@"):
                h = f"@{h}"
            brands_clean.append(
                {
                    "id": f"scanned_b_{i + 1}_{uuid.uuid4().hex[:4]}",
                    "handle": h[:60],
                    "platform": str(gb.get("platform") or "YouTube Shorts")[:40],
                    "focus": str(gb.get("focus") or parsed.get("default_niche", "Industry Leader"))[:80],
                    "enabled": True,
                }
            )

    updates: Dict[str, str] = {
        "brand_name": str(parsed.get("brand_name") or "").strip()[:80],
        "brand_handle": str(parsed.get("brand_handle") or "@YOURBRAND").strip()[:40],
        "brand_slogan": str(parsed.get("brand_slogan") or "").strip()[:90],
        "brand_website": str(parsed.get("brand_website") or bundle.get("url") or "").strip()[:160],
        "brand_phone": str(parsed.get("brand_phone") or (bundle.get("phones") or [""])[0]).strip()[:60],
        "brand_email": str(parsed.get("brand_email") or (bundle.get("emails") or [""])[0]).strip()[:100],
        "brand_address": str(parsed.get("brand_address") or bundle.get("address_hint") or "").strip()[:180],
        "brand_hashtags": str(parsed.get("brand_hashtags") or "").strip()[:140],
        "default_niche": str(parsed.get("default_niche") or "").strip()[:120],
        "default_language": "bn" if language == "bn" else "en",
        "default_cta_keyword": str(parsed.get("default_cta_keyword") or "GUIDE").strip()[:24],
        "target_audience": str(parsed.get("target_audience") or "").strip()[:240],
        "brand_tone": str(parsed.get("brand_tone") or "").strip()[:200],
        "customer_pain_points": str(parsed.get("customer_pain_points") or "").strip()[:400],
        "brand_value_promise": str(parsed.get("brand_value_promise") or "").strip()[:400],
        "content_strategy_mode": "customer_first",
        "value_ratio_pct": "90",
        "include_contact_in_caption": "when_relevant",
        "show_brand_outro": "true",
    }
    if logo_path:
        updates["brand_logo_path"] = logo_path
    if sources_clean:
        updates["agent_sources_json"] = json.dumps(sources_clean, ensure_ascii=False)
    if brands_clean:
        updates["competitor_brands_json"] = json.dumps(brands_clean, ensure_ascii=False)

    update_settings(updates, user_id=user_id)

    added_topics = 0
    added_hooks = 0
    if seed_topics:
        now = utc_now()
        niche = updates.get("default_niche") or "Business Value"
        conn = get_connection()
        # Clean stale unused generic/previous-brand starter rows so the new brand's items appear cleanly at #1
        # (Preserves all already-made video history and reel-linked analytics lessons!)
        conn.execute(
            "DELETE FROM content_map WHERE user_id = ? AND workspace_id = ? AND status = 'not_yet'",
            (user_id, workspace_id),
        )
        conn.execute(
            "DELETE FROM hook_bank WHERE user_id = ? AND workspace_id = ? AND times_used = 0",
            (user_id, workspace_id),
        )
        conn.execute(
            "DELETE FROM research_outliers WHERE user_id = ? AND workspace_id = ? AND imported_to_bank = 0",
            (user_id, workspace_id),
        )
        conn.execute(
            "DELETE FROM lessons WHERE user_id = ? AND workspace_id = ? AND source_reel_id IS NULL",
            (user_id, workspace_id),
        )

        # Normalize paired topic_hooks (with backward compatibility for separate topics/hooks lists)
        pairs: List[Tuple[str, str]] = []
        raw_pairs = parsed.get("topic_hooks") or []
        if isinstance(raw_pairs, list) and raw_pairs:
            for item in raw_pairs[:5]:
                if isinstance(item, dict):
                    ts = str(item.get("topic") or "").strip()
                    hs = str(item.get("hook") or "").strip()
                    if ts:
                        pairs.append((ts, hs))
        if not pairs:
            raw_t = [str(t).strip() for t in (parsed.get("topics") or [])[:5] if str(t).strip()]
            raw_h = [str(h).strip() for h in (parsed.get("hooks") or [])[:5] if str(h).strip()]
            for i, ts in enumerate(raw_t):
                pairs.append((ts, raw_h[i] if i < len(raw_h) else ""))

        for idx, (ts, hs) in enumerate(pairs):
            score_val = round(16.0 - (idx * 0.3), 1)
            dup_t = conn.execute(
                "SELECT id FROM content_map WHERE user_id = ? AND workspace_id = ? AND topic = ?",
                (user_id, workspace_id, ts),
            ).fetchone()
            if not dup_t:
                conn.execute(
                    """
                    INSERT INTO content_map (user_id, workspace_id, topic, title, hook_text, niche, status, language, outlier_score, notes, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, 'not_yet', ?, ?, 'Brand Scan · Customer-First', ?)
                    """,
                    (user_id, workspace_id, ts, ts[:65], hs, niche, language, score_val, now),
                )
                added_topics += 1

            if hs:
                # Tag category with `Pair: <topic snippet>` so topic↔hook relevance engine auto-pairs them 100% accurately!
                pair_cat = f"Pair: {ts[:52]}"
                dup_h = conn.execute(
                    "SELECT id FROM hook_bank WHERE user_id = ? AND workspace_id = ? AND hook_text = ?",
                    (user_id, workspace_id, hs),
                ).fetchone()
                if not dup_h:
                    conn.execute(
                        """
                        INSERT INTO hook_bank (user_id, workspace_id, hook_text, category, language, outlier_multiplier, is_winner, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, 1, ?)
                        """,
                        (user_id, workspace_id, hs, pair_cat, language, score_val, now),
                    )
                    added_hooks += 1
        conn.commit()
        conn.close()

    return {
        "ok": True,
        "brand_name": updates["brand_name"],
        "logo_imported": bool(logo_path),
        "added_topics": added_topics,
        "added_hooks": added_hooks,
        "sources_count": len(sources_clean),
        "engine_used": engine_used,
        "updates": updates,
    }

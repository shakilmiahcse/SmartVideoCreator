from __future__ import annotations

import asyncio
import io
import json
import os
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional
from urllib.parse import quote

import httpx

from app.database import MEDIA_DIR
from app.services.auth_service import create_access_token


def _resolve_cover_file(reel: Dict[str, Any]) -> Optional[Path]:
    cp = (reel.get("cover_path") or "").strip()
    if cp:
        rel = cp.lstrip("/")
        if rel.startswith("media/"):
            rel = rel[len("media/"):]
        candidate = (MEDIA_DIR / rel).resolve()
        if candidate.is_file():
            return candidate
    if reel.get("id"):
        for name in ("cover.png", "cover.jpg", "cover.jpeg"):
            fb = MEDIA_DIR / f"reel_{reel['id']}" / name
            if fb.is_file():
                return fb
    return None


def _cover_to_jpeg_bytes(cover_path: Path) -> bytes:
    """Converts cover PNG/JPG to optimized JPEG (<2 MB, YouTube/Facebook thumbnail safe)."""
    try:
        from PIL import Image

        with Image.open(cover_path) as im:
            rgb = im.convert("RGB")
            buf = io.BytesIO()
            rgb.save(buf, format="JPEG", quality=90, optimize=True)
            data = buf.getvalue()
            if len(data) > 1_900_000:
                buf = io.BytesIO()
                rgb.save(buf, format="JPEG", quality=76, optimize=True)
                data = buf.getvalue()
            return data
    except Exception:
        return cover_path.read_bytes()


def _get_public_base_url() -> str:
    """Resolves the live HTTPS base URL of this VPS so Meta/Instagram & Postiz can fetch signed MP4s."""
    explicit = os.getenv("PUBLIC_BASE_URL", "").strip().rstrip("/")
    if explicit.startswith("http"):
        return explicit
    domain = os.getenv("DOMAIN", "").strip().rstrip("/")
    if domain and domain != "localhost":
        return domain if domain.startswith("http") else f"https://{domain}"
    origins = [o.strip().rstrip("/") for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()]
    for o in origins:
        if o.startswith("https://") and "localhost" not in o and "127.0.0.1" not in o:
            return o
    return ""


def build_signed_public_video_url(reel_id: int, filename: str = "final_reel.mp4") -> str:
    base = _get_public_base_url()
    if not base or not reel_id:
        return ""
    sig = create_access_token(int(reel_id), filename, "public_media")
    return f"{base}/api/public-media/{int(reel_id)}/{quote(sig, safe='')}/{filename}"


def _resolve_video_file(reel: Dict[str, Any]) -> Optional[Path]:
    vp = (reel.get("video_path") or "").strip()
    if not vp:
        return None
    # Typical format: /media/reel_12/final_reel.mp4
    rel = vp.lstrip("/")
    if rel.startswith("media/"):
        rel = rel[len("media/"):]
    candidate = (MEDIA_DIR / rel).resolve()
    if candidate.is_file():
        return candidate
    if reel.get("id"):
        fallback = MEDIA_DIR / f"reel_{reel['id']}" / "final_reel.mp4"
        if fallback.is_file():
            return fallback
    return None


async def fetch_youtube_outliers(
    query: str,
    max_results: int,
    settings: Dict[str, str],
    *,
    max_age_days: int = 90,
    region_code: str = "",
    relevance_language: str = "",
    order: str = "relevance",
    exclude_titles: Optional[set] = None,
) -> Dict[str, Any]:
    """
    Uses official YouTube Data API v3 (Read-Only API Key) to search RECENT, regionally relevant
    high-performing Shorts — strictly filtering out multi-year-old stale viral videos and
    previously analyzed titles so every run returns fresh contemporary data.
    """
    api_key = settings.get("youtube_api_key", "").strip()
    if not api_key:
        return {
            "ok": False,
            "mode": "unconfigured",
            "message": "Connect your YouTube Key in Settings & Social Channels to scan live Shorts.",
            "items": [],
        }

    age_days = max(7, min(365, int(max_age_days or 90)))
    exclude_l = {str(t).strip().lower() for t in (exclude_titles or set()) if str(t).strip()}
    sort_order = order if order in ("relevance", "viewCount", "date") else "relevance"
    reg = (region_code or "").strip().upper()
    if reg in ("", "AUTO", "GLOBAL", "ALL"):
        reg = ""
    rlang = (relevance_language or "").strip().lower()

    async def _run_search(client: httpx.AsyncClient, window_days: int, use_region: str) -> List[Dict[str, Any]]:
        cutoff_dt = datetime.now(timezone.utc) - timedelta(days=window_days)
        published_after = cutoff_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
        params: Dict[str, Any] = {
            "part": "snippet",
            "q": f"{query} #shorts",
            "type": "video",
            "videoDuration": "short",
            "order": sort_order,
            "publishedAfter": published_after,
            "maxResults": min(25, max(8, max_results * 2)),
            "key": api_key,
        }
        if use_region and len(use_region) == 2:
            params["regionCode"] = use_region
        if rlang in ("bn", "en", "hi", "ur", "ar", "es"):
            params["relevanceLanguage"] = rlang

        search_r = await client.get("https://www.googleapis.com/youtube/v3/search", params=params)
        search_r.raise_for_status()
        sdata = search_r.json()
        video_ids = [item["id"]["videoId"] for item in sdata.get("items", []) if item.get("id", {}).get("videoId")]
        if not video_ids:
            return []

        stats_r = await client.get(
            "https://www.googleapis.com/youtube/v3/videos",
            params={"part": "snippet,statistics", "id": ",".join(video_ids[:25]), "key": api_key},
        )
        stats_r.raise_for_status()
        vitems = stats_r.json().get("items", [])
        if not vitems:
            return []

        # Filter strictly by recency & drop already-analyzed titles
        fresh_vitems = []
        for v in vitems:
            sn = v.get("snippet", {})
            title = (sn.get("title") or "").strip()
            if not title or title.lower() in exclude_l:
                continue
            pub_raw = (sn.get("publishedAt") or "").strip()
            age_d: Optional[int] = None
            if pub_raw:
                try:
                    pub_dt = datetime.fromisoformat(pub_raw.replace("Z", "+00:00"))
                    age_d = max(0, (datetime.now(timezone.utc) - pub_dt).days)
                    if age_d > window_days + 5:
                        continue
                except Exception:
                    pass
            fresh_vitems.append((v, age_d))

        if not fresh_vitems:
            return []

        views_list = [int(v.get("statistics", {}).get("viewCount", 0)) for v, _ in fresh_vitems]
        baseline = max(500, int(sum(views_list) / max(1, len(views_list)) * 0.30))

        out: List[Dict[str, Any]] = []
        for v, age_d in fresh_vitems:
            sn = v.get("snippet", {})
            st = v.get("statistics", {})
            views = int(st.get("viewCount", 0))
            if views < 300:
                continue
            mult = round(views / max(1, baseline), 1)
            out.append(
                {
                    "video_id": v.get("id", ""),
                    "account_handle": f"@{sn.get('channelTitle', 'creator').replace(' ', '')}",
                    "title": sn.get("title", "Untitled Short"),
                    "views": views,
                    "avg_views": baseline,
                    "multiplier": mult,
                    "extracted_hook": sn.get("title", ""),
                    "platform": "YouTube Shorts",
                    "published_at": (sn.get("publishedAt") or "")[:10],
                    "age_days": age_d,
                    "region": use_region or "GLOBAL",
                }
            )
        out.sort(key=lambda x: (float(x["multiplier"]), int(x["views"])), reverse=True)
        return out[:max_results]

    try:
        async with httpx.AsyncClient(timeout=20) as client:
            results = await _run_search(client, age_days, reg)
            # Gentle fallback: widen window slightly (never > 180d) if strict regional window returned < 2 items
            if len(results) < 2 and age_days < 180:
                wider = await _run_search(client, min(180, age_days * 2), reg)
                seen = {r["title"].lower() for r in results}
                for item in wider:
                    if item["title"].lower() not in seen:
                        results.append(item)
                        seen.add(item["title"].lower())
            return {"ok": True, "mode": "live", "items": results[:max_results]}
    except Exception as exc:
        return {"ok": False, "mode": "error", "message": f"YouTube error: {str(exc)[:160]}", "items": []}


async def refresh_youtube_access_token(settings: Dict[str, str]) -> Dict[str, Any]:
    """Exchanges stored YouTube OAuth refresh_token for a fresh access_token."""
    cid = settings.get("youtube_client_id", "").strip()
    csec = settings.get("youtube_client_secret", "").strip()
    rtok = settings.get("youtube_refresh_token", "").strip()
    if not (cid and csec and rtok):
        return {
            "ok": False,
            "error": "YouTube Channel OAuth not connected (API Key alone is read-only — connect your YouTube Channel in Settings).",
        }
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
            if r.status_code == 200 and data.get("access_token"):
                return {"ok": True, "access_token": data["access_token"]}
            err = data.get("error_description") or data.get("error") or f"HTTP {r.status_code}"
            return {"ok": False, "error": f"YouTube OAuth token refresh failed: {err}"}
    except Exception as exc:
        return {"ok": False, "error": f"YouTube OAuth network error: {str(exc)[:140]}"}


async def upload_to_youtube_shorts(reel: Dict[str, Any], settings: Dict[str, str]) -> Dict[str, Any]:
    """Performs a real YouTube Data API v3 Resumable Upload to publish the MP4 as a YouTube Short."""
    vfile = _resolve_video_file(reel)
    if not vfile:
        return {"ok": False, "error": "Rendered MP4 video file not found on disk."}

    tok = await refresh_youtube_access_token(settings)
    if not tok.get("ok"):
        return {"ok": False, "error": tok.get("error", "YouTube OAuth not connected.")}
    access_token = tok["access_token"]

    raw_title = (reel.get("title") or "Short Video").strip()
    if "#shorts" not in raw_title.lower():
        if len(raw_title) <= 91:
            raw_title = f"{raw_title} #Shorts"
        else:
            raw_title = raw_title[:91].rstrip() + " #Shorts"
    else:
        raw_title = raw_title[:100]

    desc = (reel.get("caption") or raw_title).strip()
    if "#shorts" not in desc.lower():
        desc = f"{desc}\n\n#Shorts"

    metadata = {
        "snippet": {
            "title": raw_title,
            "description": desc[:4800],
            "categoryId": "22",
            "tags": ["Shorts", "AI", "Reels"],
        },
        "status": {
            "privacyStatus": "public",
            "selfDeclaredMadeForKids": False,
        },
    }

    video_bytes = vfile.read_bytes()
    file_size = len(video_bytes)

    try:
        async with httpx.AsyncClient(timeout=180) as client:
            # Step 1: Start resumable upload session
            init_r = await client.post(
                "https://www.googleapis.com/upload/youtube/v3/videos",
                params={"uploadType": "resumable", "part": "snippet,status"},
                headers={
                    "Authorization": f"Bearer {access_token}",
                    "Content-Type": "application/json; charset=UTF-8",
                    "X-Upload-Content-Length": str(file_size),
                    "X-Upload-Content-Type": "video/mp4",
                },
                json=metadata,
            )
            if init_r.status_code not in (200, 201):
                err_txt = init_r.text[:220]
                try:
                    err_txt = init_r.json().get("error", {}).get("message", err_txt)
                except Exception:
                    pass
                return {"ok": False, "error": f"YouTube upload init failed (HTTP {init_r.status_code}): {err_txt}"}

            upload_url = init_r.headers.get("Location") or init_r.headers.get("location")
            if not upload_url:
                return {"ok": False, "error": "YouTube did not return a resumable upload Location header."}

            # Step 2: Upload MP4 bytes
            up_r = await client.put(
                upload_url,
                headers={
                    "Authorization": f"Bearer {access_token}",
                    "Content-Type": "video/mp4",
                    "Content-Length": str(file_size),
                },
                content=video_bytes,
            )
            if up_r.status_code not in (200, 201):
                err_txt = up_r.text[:220]
                try:
                    err_txt = up_r.json().get("error", {}).get("message", err_txt)
                except Exception:
                    pass
                return {"ok": False, "error": f"YouTube video upload failed (HTTP {up_r.status_code}): {err_txt}"}

            up_data = up_r.json()
            vid_id = up_data.get("id", "")
            cover_uploaded = False
            cover_note = ""

            # Step 3: Upload custom cover thumbnail (cover.png -> JPEG <2MB) via YouTube Thumbnails API
            cfile = _resolve_cover_file(reel)
            if vid_id and cfile:
                try:
                    jpeg_bytes = _cover_to_jpeg_bytes(cfile)
                    th_r = await client.post(
                        "https://www.googleapis.com/upload/youtube/v3/thumbnails/set",
                        params={"videoId": vid_id, "uploadType": "media"},
                        headers={
                            "Authorization": f"Bearer {access_token}",
                            "Content-Type": "image/jpeg",
                        },
                        content=jpeg_bytes,
                    )
                    if th_r.status_code in (200, 201):
                        cover_uploaded = True
                    else:
                        msg = th_r.text[:160]
                        try:
                            msg = th_r.json().get("error", {}).get("message", msg)
                        except Exception:
                            pass
                        cover_note = f"Cover skipped by YouTube ({th_r.status_code}): {msg}"
                except Exception as exc:
                    cover_note = f"Cover upload skipped: {str(exc)[:120]}"

            return {
                "ok": True,
                "video_id": vid_id,
                "url": f"https://youtube.com/shorts/{vid_id}" if vid_id else "",
                "cover_uploaded": cover_uploaded,
                "cover_note": cover_note,
                "status": "uploaded_live",
            }
    except Exception as exc:
        return {"ok": False, "error": f"YouTube upload exception: {str(exc)[:180]}"}


async def upload_to_facebook_reels(reel: Dict[str, Any], settings: Dict[str, str]) -> Dict[str, Any]:
    """Performs Meta Graph API v20.0 3-step Facebook Page Reels upload."""
    page_id = settings.get("facebook_page_id", "").strip()
    token = settings.get("facebook_page_access_token", "").strip()
    if not (page_id and token):
        return {"ok": False, "error": "Facebook Page ID or Page Access Token not connected."}

    vfile = _resolve_video_file(reel)
    if not vfile:
        return {"ok": False, "error": "Rendered MP4 video file not found on disk."}

    video_bytes = vfile.read_bytes()
    file_size = len(video_bytes)

    try:
        async with httpx.AsyncClient(timeout=180) as client:
            # Step 1: Initialize upload session
            s1 = await client.post(
                f"https://graph.facebook.com/v20.0/{page_id}/video_reels",
                data={"upload_phase": "start", "access_token": token},
            )
            d1 = s1.json()
            if s1.status_code != 200 or not d1.get("video_id") or not d1.get("upload_url"):
                err = d1.get("error", {}).get("message", f"HTTP {s1.status_code}")
                return {"ok": False, "error": f"Facebook Reels start failed: {err[:160]}"}

            vid_id = d1["video_id"]
            upload_url = d1["upload_url"]

            # Step 2: Upload MP4 binary
            s2 = await client.post(
                upload_url,
                headers={
                    "Authorization": f"OAuth {token}",
                    "offset": "0",
                    "file_size": str(file_size),
                    "Content-Type": "application/octet-stream",
                },
                content=video_bytes,
            )
            d2 = s2.json()
            if s2.status_code != 200 or not d2.get("success"):
                err = d2.get("error", {}).get("message", f"HTTP {s2.status_code}")
                return {"ok": False, "error": f"Facebook Reels binary upload failed: {err[:160]}"}

            # Step 3: Publish Reel
            s3 = await client.post(
                f"https://graph.facebook.com/v20.0/{page_id}/video_reels",
                data={
                    "upload_phase": "finish",
                    "video_id": vid_id,
                    "video_state": "PUBLISHED",
                    "description": (reel.get("caption") or reel.get("title") or "")[:2000],
                    "access_token": token,
                },
            )
            d3 = s3.json()
            if s3.status_code == 200 and d3.get("success"):
                cover_uploaded = False
                cfile = _resolve_cover_file(reel)
                if vid_id and cfile:
                    try:
                        jpeg_bytes = _cover_to_jpeg_bytes(cfile)
                        th_r = await client.post(
                            f"https://graph.facebook.com/v20.0/{vid_id}/thumbnails",
                            data={"is_preferred": "true", "access_token": token},
                            files={"source": ("cover.jpg", jpeg_bytes, "image/jpeg")},
                        )
                        cover_uploaded = th_r.status_code == 200
                    except Exception:
                        pass
                return {
                    "ok": True,
                    "video_id": vid_id,
                    "url": f"https://www.facebook.com/reel/{vid_id}",
                    "cover_uploaded": cover_uploaded,
                    "status": "uploaded_live",
                }
            err = d3.get("error", {}).get("message", f"HTTP {s3.status_code}")
            return {"ok": False, "error": f"Facebook Reels publish failed: {err[:160]}"}
    except Exception as exc:
        return {"ok": False, "error": f"Facebook Reels exception: {str(exc)[:160]}"}


async def upload_to_instagram_reels(reel: Dict[str, Any], settings: Dict[str, str]) -> Dict[str, Any]:
    """
    Performs real Meta Graph API v20.0 Instagram Reels publishing:
      1. Generates a signed temporary HTTPS URL on this VPS (/api/public-media/...)
      2. Creates IG Reels media container (POST /{ig_id}/media)
      3. Polls container processing until FINISHED
      4. Publishes live via POST /{ig_id}/media_publish and fetches permalink
    """
    ig_id = settings.get("meta_ig_account_id", "").strip()
    token = settings.get("meta_access_token", "").strip()
    if not (ig_id and token):
        return {"ok": False, "error": "Instagram Business Account ID or Meta Access Token not connected."}

    vfile = _resolve_video_file(reel)
    if not vfile:
        return {"ok": False, "error": "Rendered MP4 video file not found on disk."}

    public_url = build_signed_public_video_url(int(reel.get("id") or 0), vfile.name)
    if not public_url:
        return {
            "ok": False,
            "error": "Instagram Reels requires a live HTTPS domain (set DOMAIN or ALLOWED_ORIGINS=https://your-domain in .env).",
        }

    caption = (reel.get("caption") or reel.get("title") or "")[:2100]
    graph_host = (
        "https://graph.instagram.com/v20.0"
        if settings.get("instagram_auth_type", "fb_login") == "ig_login"
        else "https://graph.facebook.com/v20.0"
    )

    try:
        async with httpx.AsyncClient(timeout=60) as client:
            # Step 1: Create Reels media container (with custom cover_url if cover.png exists!)
            container_data: Dict[str, str] = {
                "media_type": "REELS",
                "video_url": public_url,
                "caption": caption,
                "share_to_feed": "true",
                "access_token": token,
            }
            cfile = _resolve_cover_file(reel)
            if cfile:
                cov_url = build_signed_public_video_url(int(reel.get("id") or 0), cfile.name)
                if cov_url:
                    container_data["cover_url"] = cov_url

            c_r = await client.post(
                f"https://graph.facebook.com/v20.0/{ig_id}/media"
                if settings.get("instagram_auth_type", "fb_login") != "ig_login"
                else f"https://graph.instagram.com/v20.0/{ig_id}/media",
                data=container_data,
            )
            c_data = c_r.json()
            if c_r.status_code != 200 or not c_data.get("id"):
                err = c_data.get("error", {}).get("message", f"HTTP {c_r.status_code}")
                return {"ok": False, "error": f"Instagram container create failed: {err[:170]}"}

            creation_id = c_data["id"]

            # Step 2: Poll processing status (up to ~60s)
            ready = False
            last_status = "IN_PROGRESS"
            for _ in range(20):
                await asyncio.sleep(3)
                st_r = await client.get(
                    f"{graph_host}/{creation_id}",
                    params={"fields": "status_code,status", "access_token": token},
                )
                st_data = st_r.json()
                last_status = st_data.get("status_code") or last_status
                if last_status == "FINISHED":
                    ready = True
                    break
                if last_status in ("ERROR", "EXPIRED"):
                    return {
                        "ok": False,
                        "error": f"Instagram video processing failed ({last_status}): {st_data.get('status', '')[:140]}",
                    }

            if not ready:
                return {"ok": False, "error": f"Instagram video still processing ({last_status}); retry Publish Now in 30s."}

            # Step 3: Publish Reel live
            p_r = await client.post(
                f"{graph_host}/{ig_id}/media_publish",
                data={"creation_id": creation_id, "access_token": token},
            )
            p_data = p_r.json()
            if p_r.status_code != 200 or not p_data.get("id"):
                err = p_data.get("error", {}).get("message", f"HTTP {p_r.status_code}")
                return {"ok": False, "error": f"Instagram publish failed: {err[:170]}"}

            media_id = p_data["id"]
            permalink = f"https://www.instagram.com/reel/{media_id}/"
            try:
                pm_r = await client.get(
                    f"{graph_host}/{media_id}",
                    params={"fields": "permalink", "access_token": token},
                )
                if pm_r.status_code == 200 and pm_r.json().get("permalink"):
                    permalink = pm_r.json()["permalink"]
            except Exception:
                pass

            return {"ok": True, "media_id": media_id, "url": permalink, "status": "uploaded_live"}
    except Exception as exc:
        return {"ok": False, "error": f"Instagram Reels exception: {str(exc)[:170]}"}


async def refresh_tiktok_access_token(settings: Dict[str, str]) -> Optional[str]:
    """Refreshes an expired TikTok OAuth access token automatically using tiktok_refresh_token."""
    ck = (settings.get("tiktok_client_key") or os.getenv("TIKTOK_CLIENT_KEY", "")).strip()
    cs = (settings.get("tiktok_client_secret") or os.getenv("TIKTOK_CLIENT_SECRET", "")).strip()
    rt = settings.get("tiktok_refresh_token", "").strip()
    if not (ck and cs and rt):
        return None
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            r = await client.post(
                "https://open.tiktokapis.com/v2/oauth/token/",
                headers={"Content-Type": "application/x-www-form-urlencoded"},
                data={
                    "client_key": ck,
                    "client_secret": cs,
                    "grant_type": "refresh_token",
                    "refresh_token": rt,
                },
            )
            data = r.json()
            if r.status_code == 200 and data.get("access_token"):
                return str(data["access_token"])
    except Exception:
        pass
    return None


async def upload_to_tiktok(reel: Dict[str, Any], settings: Dict[str, str]) -> Dict[str, Any]:
    """
    Performs real TikTok Content Posting API v2 binary FILE_UPLOAD:
      - Auto-refreshes TikTok OAuth token if refresh_token is available
      - Tries Direct Post (/v2/post/publish/video/init/) first
      - Automatically falls back to TikTok Inbox Draft (/v2/post/publish/inbox/video/init/)
        if the TikTok Developer App is unaudited or only has video.upload scope!
    """
    token = settings.get("tiktok_access_token", "").strip()
    refreshed = await refresh_tiktok_access_token(settings)
    if refreshed:
        token = refreshed
    if not token:
        return {"ok": False, "error": "TikTok account not connected. Click 'Continue with TikTok' in Settings."}

    vfile = _resolve_video_file(reel)
    if not vfile:
        return {"ok": False, "error": "Rendered MP4 video file not found on disk."}

    video_bytes = vfile.read_bytes()
    file_size = len(video_bytes)
    caption = (reel.get("caption") or reel.get("title") or "Short Video").strip()[:2100]

    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json; charset=UTF-8",
    }
    source_info = {
        "source": "FILE_UPLOAD",
        "video_size": file_size,
        "chunk_size": file_size,
        "total_chunk_count": 1,
    }

    try:
        async with httpx.AsyncClient(timeout=180) as client:
            mode = "direct_post"
            # Step 1a: Attempt Direct Public Post
            init_r = await client.post(
                "https://open.tiktokapis.com/v2/post/publish/video/init/",
                headers=headers,
                json={
                    "post_info": {
                        "title": caption,
                        "privacy_level": "PUBLIC_TO_EVERYONE",
                        "disable_duet": False,
                        "disable_comment": False,
                        "disable_stitch": False,
                    },
                    "source_info": source_info,
                },
            )
            init_data = init_r.json()
            upload_url = (init_data.get("data") or {}).get("upload_url", "")
            publish_id = (init_data.get("data") or {}).get("publish_id", "")

            # Step 1b: Smart fallback to TikTok Inbox Drafts (works even for unaudited TikTok apps!)
            if init_r.status_code != 200 or not upload_url:
                inbox_r = await client.post(
                    "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/",
                    headers=headers,
                    json={"source_info": source_info},
                )
                inbox_data = inbox_r.json()
                upload_url = (inbox_data.get("data") or {}).get("upload_url", "")
                publish_id = (inbox_data.get("data") or {}).get("publish_id", "")
                if inbox_r.status_code != 200 or not upload_url:
                    err = (
                        (init_data.get("error") or {}).get("message")
                        or (inbox_data.get("error") or {}).get("message")
                        or f"HTTP {init_r.status_code}"
                    )
                    return {"ok": False, "error": f"TikTok init failed: {err[:170]}"}
                mode = "tiktok_inbox_draft"

            # Step 2: Upload MP4 binary chunk
            up_r = await client.put(
                upload_url,
                headers={
                    "Content-Type": "video/mp4",
                    "Content-Length": str(file_size),
                    "Content-Range": f"bytes 0-{file_size - 1}/{file_size}",
                },
                content=video_bytes,
            )
            if up_r.status_code not in (200, 201, 204):
                return {"ok": False, "error": f"TikTok binary upload failed (HTTP {up_r.status_code})"}

            return {
                "ok": True,
                "publish_id": publish_id,
                "mode": mode,
                "url": "https://www.tiktok.com/tiktokstudio/content",
                "status": "uploaded_live" if mode == "direct_post" else "sent_to_tiktok_drafts",
            }
    except Exception as exc:
        return {"ok": False, "error": f"TikTok upload exception: {str(exc)[:170]}"}


async def upload_via_upload_post(
    reel: Dict[str, Any],
    platforms: List[str],
    settings: Dict[str, str],
) -> Dict[str, Any]:
    """
    Easiest 1-Key Multi-Platform Upload via Upload-Post.com (supports YouTube, Facebook, Instagram & TikTok
    directly via multipart MP4 upload — zero Google Cloud / Meta Developer Portal setup needed!).
    """
    api_key = settings.get("upload_post_api_key", "").strip()
    profile = settings.get("upload_post_user", "").strip()
    if not (api_key and profile):
        return {"ok": False, "error": "Upload-Post API Key and Profile Username are required."}

    vfile = _resolve_video_file(reel)
    if not vfile:
        return {"ok": False, "error": "Rendered MP4 video file not found on disk."}

    plat_map = {
        "youtube_shorts": "youtube",
        "facebook_reels": "facebook",
        "instagram": "instagram",
        "tiktok": "tiktok",
    }
    target_plats = [plat_map[p] for p in platforms if p in plat_map] or ["youtube", "instagram", "facebook", "tiktok"]
    title = (reel.get("title") or "Short Video").strip()[:100]
    caption = (reel.get("caption") or title).strip()[:2100]

    data_fields: List[tuple[str, str]] = [
        ("user", profile),
        ("title", title),
        ("description", caption),
    ]
    for tp in target_plats:
        data_fields.append(("platform[]", tp))

    try:
        async with httpx.AsyncClient(timeout=180) as client:
            with vfile.open("rb") as fh:
                r = await client.post(
                    "https://api.upload-post.com/api/upload",
                    headers={"Authorization": f"Apikey {api_key}"},
                    data=data_fields,
                    files={"video": (vfile.name, fh, "video/mp4")},
                )
            resp_data = {}
            try:
                resp_data = r.json()
            except Exception:
                pass
            if r.status_code < 300 and resp_data.get("success", True):
                return {
                    "ok": True,
                    "platforms": target_plats,
                    "url": "https://app.upload-post.com/",
                    "response": resp_data,
                }
            err = resp_data.get("message") or resp_data.get("error") or f"HTTP {r.status_code}"
            return {"ok": False, "error": f"Upload-Post error: {str(err)[:170]}"}
    except Exception as exc:
        return {"ok": False, "error": f"Upload-Post network error: {str(exc)[:160]}"}


async def upload_via_custom_webhook(
    reel: Dict[str, Any],
    platforms: List[str],
    scheduled_time: str,
    settings: Dict[str, str],
) -> Dict[str, Any]:
    """Dispatches reel metadata + signed HTTPS MP4 download URL to Make.com, Zapier, or n8n."""
    hook_url = settings.get("custom_webhook_url", "").strip()
    if not hook_url.startswith("http"):
        return {"ok": False, "error": "Invalid Webhook URL."}
    public_vid = build_signed_public_video_url(int(reel.get("id") or 0))
    payload = {
        "event": "reelforge.publish",
        "reel_id": reel.get("id"),
        "title": reel.get("title", ""),
        "caption": reel.get("caption", ""),
        "platforms": platforms,
        "scheduled_time": scheduled_time,
        "video_url": public_vid or reel.get("video_path", ""),
    }
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            r = await client.post(hook_url, json=payload)
            if r.status_code < 300:
                return {"ok": True, "http_status": r.status_code}
            return {"ok": False, "error": f"Webhook returned HTTP {r.status_code}"}
    except Exception as exc:
        return {"ok": False, "error": f"Webhook error: {str(exc)[:150]}"}


def _is_future_schedule(scheduled_date: str, scheduled_time: str) -> bool:
    if not scheduled_date or not scheduled_time:
        return False
    try:
        target = datetime.strptime(f"{scheduled_date.strip()} {scheduled_time.strip()[:5]}", "%Y-%m-%d %H:%M")
        return target > datetime.now()
    except Exception:
        return False


def diagnose_publish_error(channel: str, raw_error: str) -> str:
    """Returns a clear actionable fix hint for a channel publish failure so bugs/auth issues can be fixed fast."""
    low = (raw_error or "").lower()
    ch = channel.replace("_", " ").title()
    if "read-only" in low or "google login" in low or "not connected" in low or "not assigned" in low:
        return f"Open Settings → Social Channels → {ch} and select or connect a channel for this brand, then click Retry."
    if "oauth" in low or "token" in low or "401" in low or "expired" in low or "permission" in low or "scope" in low:
        return f"Reconnect {ch} in Settings → Social Channels (1-Click Login) and retry."
    if "quota" in low or "429" in low or "rate limit" in low or "limit" in low:
        return f"{ch} daily API limit reached — wait a bit and tap Retry."
    if "file not found" in low or "mp4" in low or "format" in low or "processing" in low:
        return f"Video file/format issue on {ch} — open Quick Edit → Save & Re-Render MP4, then Retry."
    if "domain" in low or "https" in low or "public" in low:
        return f"Ensure DOMAIN=https://your-domain is set in server .env so {ch} can download the MP4."
    if "timeout" in low or "network" in low or "connect" in low:
        return f"Temporary network issue reaching {ch} — click Retry to upload again."
    return f"Inspect the error above, fix {ch} settings or bug if needed, then click Retry."


def _is_channel_succeeded(status_val: str) -> bool:
    return status_val in ("uploaded_live", "sent_to_tiktok_drafts", "dispatched_via_postiz", "uploaded_via_upload_post")


async def dispatch_publish(
    reel: Dict[str, Any],
    platforms: List[str],
    scheduled_time: str,
    settings: Dict[str, str],
    scheduled_date: str = "",
    force_now: bool = False,
    existing_result: Optional[Dict[str, Any]] = None,
    only_platforms: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Idempotent, partial-failure-aware social publisher:
      - Preserves already-succeeded channels from `existing_result` (NEVER double-posts!).
      - If `only_platforms` is provided, retries ONLY those specific channels.
      - Tracks `succeeded_channels`, `failed_channels`, `live_urls`, `errors`, and `error_hints`.
      - Returns clear `mode`: `scheduled_waiting` | `live_published` | `partial_published` | `publish_failed` | `studio_ready_download`.
    """
    prev = existing_result if isinstance(existing_result, dict) else {}
    # Automatically resolve per-brand social credentials from the Global Social Accounts Pool!
    try:
        from app.services.social_vault_service import resolve_workspace_social_settings

        ws_id_for_reel = int(reel.get("workspace_id") or 0) or None
        settings = resolve_workspace_social_settings(settings, ws_id_for_reel)
    except Exception:
        pass
    prev_channels: Dict[str, str] = dict(prev.get("channels") or {})
    prev_urls: Dict[str, str] = dict(prev.get("live_urls") or {})

    # Carry forward already-succeeded channels so we NEVER duplicate live uploads!
    channels_state: Dict[str, str] = {}
    live_urls: Dict[str, str] = {}
    for ch, st in prev_channels.items():
        if _is_channel_succeeded(st):
            channels_state[ch] = st
            if prev_urls.get(ch):
                live_urls[ch] = prev_urls[ch]
    for ch, u in prev_urls.items():
        if u and ch not in live_urls:
            live_urls[ch] = u

    results: Dict[str, Any] = {
        "platforms": platforms,
        "scheduled_date": scheduled_date,
        "scheduled_time": scheduled_time,
        "dispatched": False,
        "channels": channels_state,
        "live_urls": live_urls,
        "errors": {},
        "error_hints": {},
        "succeeded_channels": [],
        "failed_channels": [],
        "last_attempt_at": datetime.now().isoformat(timespec="seconds"),
    }

    # If scheduled for a future time & not forced immediately, hold cleanly for 24/7 Auto-Publisher
    if not force_now and _is_future_schedule(scheduled_date, scheduled_time):
        results["mode"] = "scheduled_waiting"
        results["dispatched"] = False
        for p in platforms:
            if p not in results["channels"]:
                results["channels"][p] = f"scheduled_for_{scheduled_date}_{scheduled_time}"
        return results

    # Determine which channels actually need to run right now (skip already-succeeded ones!)
    target_list = only_platforms if only_platforms else platforms
    pending_targets = [p for p in target_list if not _is_channel_succeeded(results["channels"].get(p, ""))]

    # Priority 1: Easy All-in-One Hubs (only if retrying all / no specific single direct channel forced, or hub requested)
    upload_post_key = settings.get("upload_post_api_key", "").strip()
    upload_post_user = settings.get("upload_post_user", "").strip()
    custom_hook = settings.get("custom_webhook_url", "").strip()
    postiz_key = settings.get("postiz_api_key", "").strip()
    postiz_url = settings.get("postiz_endpoint", "").strip()

    if pending_targets and upload_post_key and upload_post_user:
        up = await upload_via_upload_post(reel, pending_targets, settings)
        if up.get("ok"):
            for p in pending_targets:
                results["channels"][p] = "uploaded_via_upload_post"
            results["live_urls"]["upload_post"] = up.get("url", "https://app.upload-post.com/")
            pending_targets = []
        else:
            err = up.get("error", "Upload-Post failed")
            results["errors"]["upload_post"] = err
            results["error_hints"]["upload_post"] = diagnose_publish_error("upload_post", err)

    if pending_targets and custom_hook.startswith("http"):
        wh = await upload_via_custom_webhook(reel, pending_targets, scheduled_time, settings)
        if wh.get("ok"):
            results["channels"]["webhook"] = "sent_to_webhook"
            results["live_urls"]["webhook"] = custom_hook
        else:
            err = wh.get("error", "Webhook failed")
            results["errors"]["webhook"] = err
            results["error_hints"]["webhook"] = diagnose_publish_error("webhook", err)

    if pending_targets and postiz_key and postiz_url:
        try:
            public_vid = build_signed_public_video_url(int(reel.get("id") or 0))
            async with httpx.AsyncClient(timeout=30) as client:
                payload = {
                    "type": "now" if force_now else "schedule",
                    "title": reel["title"],
                    "caption": reel["caption"],
                    "platforms": pending_targets,
                    "scheduled_time": scheduled_time,
                    "video_url": public_vid or reel["video_path"],
                    "media": [{"path": public_vid}] if public_vid else [],
                }
                r = await client.post(
                    postiz_url,
                    headers={"Authorization": postiz_key, "Content-Type": "application/json"},
                    json=payload,
                )
                results["postiz_http"] = r.status_code
                if r.status_code < 300:
                    for p in pending_targets:
                        results["channels"][p] = "dispatched_via_postiz"
                    results["live_urls"]["postiz"] = "https://platform.postiz.com/launches"
                    pending_targets = []
                else:
                    err = f"Postiz HTTP {r.status_code}"
                    results["errors"]["postiz"] = err
                    results["error_hints"]["postiz"] = diagnose_publish_error("postiz", err)
        except Exception as exc:
            err = str(exc)[:140]
            results["errors"]["postiz"] = err
            results["error_hints"]["postiz"] = diagnose_publish_error("postiz", err)

    # Direct per-channel real publishing for every remaining pending channel
    results.setdefault("channel_ids", dict(prev.get("channel_ids") or {}))
    for p in pending_targets:
        if p == "youtube_shorts":
            if settings.get("youtube_refresh_token", "").strip():
                yt = await upload_to_youtube_shorts(reel, settings)
                if yt.get("ok"):
                    results["channels"][p] = "uploaded_live"
                    if yt.get("url"):
                        results["live_urls"][p] = yt["url"]
                    if yt.get("video_id"):
                        results["channel_ids"][p] = str(yt["video_id"])
                else:
                    err = yt.get("error", "YouTube upload failed")
                    results["channels"][p] = "upload_failed"
                    results["errors"][p] = err
                    results["error_hints"][p] = diagnose_publish_error(p, err)
            elif settings.get("youtube_api_key", "").strip():
                err = "YouTube API Key is read-only (Trends only). Connect YouTube via Google Login in Settings."
                results["channels"][p] = "oauth_required"
                results["errors"][p] = err
                results["error_hints"][p] = diagnose_publish_error(p, err)
            else:
                results["channels"][p] = "not_connected"

        elif p == "facebook_reels":
            if settings.get("facebook_page_access_token", "").strip() and settings.get("facebook_page_id", "").strip():
                fb = await upload_to_facebook_reels(reel, settings)
                if fb.get("ok"):
                    results["channels"][p] = "uploaded_live"
                    if fb.get("url"):
                        results["live_urls"][p] = fb["url"]
                    if fb.get("video_id"):
                        results["channel_ids"][p] = str(fb["video_id"])
                else:
                    err = fb.get("error", "Facebook upload failed")
                    results["channels"][p] = "upload_failed"
                    results["errors"][p] = err
                    results["error_hints"][p] = diagnose_publish_error(p, err)
            else:
                results["channels"][p] = "not_connected"

        elif p == "instagram":
            if settings.get("meta_access_token", "").strip() and settings.get("meta_ig_account_id", "").strip():
                ig = await upload_to_instagram_reels(reel, settings)
                if ig.get("ok"):
                    results["channels"][p] = "uploaded_live"
                    if ig.get("url"):
                        results["live_urls"][p] = ig["url"]
                    if ig.get("media_id"):
                        results["channel_ids"][p] = str(ig["media_id"])
                else:
                    err = ig.get("error", "Instagram upload failed")
                    results["channels"][p] = "upload_failed"
                    results["errors"][p] = err
                    results["error_hints"][p] = diagnose_publish_error(p, err)
            else:
                results["channels"][p] = "not_connected"

        elif p == "tiktok":
            if settings.get("tiktok_access_token", "").strip():
                tt = await upload_to_tiktok(reel, settings)
                if tt.get("ok"):
                    results["channels"][p] = tt.get("status", "uploaded_live")
                    if tt.get("url"):
                        results["live_urls"][p] = tt["url"]
                    if tt.get("publish_id"):
                        results["channel_ids"][p] = str(tt["publish_id"])
                else:
                    err = tt.get("error", "TikTok upload failed")
                    results["channels"][p] = "upload_failed"
                    results["errors"][p] = err
                    results["error_hints"][p] = diagnose_publish_error(p, err)
            else:
                results["channels"][p] = "not_connected"

        else:
            results["channels"][p] = "scheduled_in_studio"

    # Carry forward previous errors for untouched channels when retrying only a single specific channel
    if only_platforms:
        prev_errs = prev.get("errors") or {}
        prev_hints = prev.get("error_hints") or {}
        for ch, err_msg in prev_errs.items():
            if ch not in only_platforms and not _is_channel_succeeded(results["channels"].get(ch, "")):
                results["errors"][ch] = err_msg
                if prev_hints.get(ch):
                    results["error_hints"][ch] = prev_hints[ch]
                if ch not in results["channels"]:
                    results["channels"][ch] = prev_channels.get(ch, "upload_failed")

    succeeded = [ch for ch, st in results["channels"].items() if _is_channel_succeeded(st)]
    failed = [ch for ch in results["errors"].keys() if ch not in succeeded]
    results["succeeded_channels"] = succeeded
    results["failed_channels"] = failed
    results["dispatched"] = True

    if succeeded and failed:
        results["mode"] = "partial_published"
    elif succeeded and not failed:
        results["mode"] = "live_published"
    elif failed:
        results["mode"] = "publish_failed"
    else:
        results["mode"] = "studio_ready_download"
    return results


def _extract_live_channel_ids(pub_res: Dict[str, Any]) -> Dict[str, str]:
    """Extracts platform video/media IDs from both channel_ids and existing live_urls (works for older published reels too!)."""
    out: Dict[str, str] = {}
    raw_ids = pub_res.get("channel_ids") or {}
    if isinstance(raw_ids, dict):
        for k, v in raw_ids.items():
            if v:
                out[str(k)] = str(v).strip()

    live_urls = pub_res.get("live_urls") or {}
    if isinstance(live_urls, dict):
        yt_url = str(live_urls.get("youtube_shorts") or "")
        if yt_url and "youtube_shorts" not in out:
            m = re.search(r"(?:shorts/|v=|youtu\.be/)([A-Za-z0-9_-]{6,20})", yt_url)
            if m:
                out["youtube_shorts"] = m.group(1)

        fb_url = str(live_urls.get("facebook_reels") or "")
        if fb_url and "facebook_reels" not in out:
            m = re.search(r"(?:/reel/|/videos/)(\d{5,30})", fb_url)
            if m:
                out["facebook_reels"] = m.group(1)

        if live_urls.get("instagram") and "instagram" not in out:
            out["instagram"] = str(live_urls.get("instagram"))
        if live_urls.get("tiktok") and "tiktok" not in out:
            out["tiktok"] = str(live_urls.get("tiktok"))
    return out


async def sync_edit_to_live_socials(
    reel: Dict[str, Any],
    settings: Dict[str, str],
    sync_cover: bool = False,
) -> Dict[str, Any]:
    """
    Syncs edited Title, Caption, and (optionally) Cover Thumbnail directly to already-published live social posts:
      - YouTube Shorts: Updates snippet (title + description) via YouTube Data API v3 + optional custom thumbnail
      - Facebook Page Reels: Updates title + description via Meta Graph API v20.0 + optional custom thumbnail
      - Instagram / TikTok: Clearly reports official API limitation (remote edit unsupported after publish)
    """
    try:
        pub_res = json.loads(reel.get("publish_result_json") or "{}") if isinstance(reel.get("publish_result_json"), str) else (reel.get("publish_result_json") or {})
    except Exception:
        pub_res = {}

    ch_ids = _extract_live_channel_ids(pub_res)
    if not ch_ids:
        return {"attempted": False, "synced": [], "failed": {}, "unsupported": {}}

    # Apply this workspace's assigned global social credentials!
    try:
        from app.services.social_vault_service import apply_workspace_social_credentials
        ws_id = int(reel.get("workspace_id") or 1)
        settings = apply_workspace_social_credentials(settings, ws_id)
    except Exception:
        pass

    synced: List[str] = []
    failed: Dict[str, str] = {}
    unsupported: Dict[str, str] = {}

    raw_title = (reel.get("title") or "Short Video").strip()
    yt_title = raw_title if "#shorts" in raw_title.lower() else (f"{raw_title} #Shorts" if len(raw_title) <= 91 else raw_title[:91].rstrip() + " #Shorts")
    caption = (reel.get("caption") or raw_title).strip()
    yt_desc = caption if "#shorts" in caption.lower() else f"{caption}\n\n#Shorts"
    cfile = _resolve_cover_file(reel) if sync_cover else None

    async with httpx.AsyncClient(timeout=35) as client:
        # 1. YouTube Shorts Live Update
        if "youtube_shorts" in ch_ids:
            vid_id = ch_ids["youtube_shorts"]
            tok = await refresh_youtube_access_token(settings)
            if not tok.get("ok"):
                failed["youtube_shorts"] = tok.get("error", "YouTube OAuth not connected")
            else:
                access_token = tok["access_token"]
                try:
                    # Fetch existing snippet first so we preserve categoryId & tags cleanly
                    cur_r = await client.get(
                        "https://www.googleapis.com/youtube/v3/videos",
                        params={"part": "snippet", "id": vid_id},
                        headers={"Authorization": f"Bearer {access_token}"},
                    )
                    cur_items = (cur_r.json().get("items") or []) if cur_r.status_code == 200 else []
                    cat_id = str((cur_items[0].get("snippet") or {}).get("categoryId") or "22") if cur_items else "22"
                    tags = (cur_items[0].get("snippet") or {}).get("tags") or ["Shorts", "Reels"] if cur_items else ["Shorts", "Reels"]

                    up_r = await client.put(
                        "https://www.googleapis.com/youtube/v3/videos",
                        params={"part": "snippet"},
                        headers={"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"},
                        json={
                            "id": vid_id,
                            "snippet": {
                                "title": yt_title[:100],
                                "description": yt_desc[:4800],
                                "categoryId": cat_id,
                                "tags": tags,
                            },
                        },
                    )
                    if up_r.status_code in (200, 204):
                        if cfile:
                            try:
                                jpeg_bytes = _cover_to_jpeg_bytes(cfile)
                                await client.post(
                                    "https://www.googleapis.com/upload/youtube/v3/thumbnails/set",
                                    params={"videoId": vid_id, "uploadType": "media"},
                                    headers={"Authorization": f"Bearer {access_token}", "Content-Type": "image/jpeg"},
                                    content=jpeg_bytes,
                                )
                            except Exception:
                                pass
                        synced.append("youtube_shorts")
                    else:
                        err = up_r.text[:180]
                        try:
                            err = up_r.json().get("error", {}).get("message", err)
                        except Exception:
                            pass
                        failed["youtube_shorts"] = err
                except Exception as exc:
                    failed["youtube_shorts"] = str(exc)[:140]

        # 2. Facebook Page Reels Live Update
        if "facebook_reels" in ch_ids:
            vid_id = ch_ids["facebook_reels"]
            fb_tok = (settings.get("facebook_page_access_token") or "").strip()
            if not fb_tok:
                failed["facebook_reels"] = "Facebook Page token not connected"
            else:
                try:
                    fb_r = await client.post(
                        f"https://graph.facebook.com/v20.0/{vid_id}",
                        data={
                            "title": raw_title[:255],
                            "description": caption[:2000],
                            "access_token": fb_tok,
                        },
                    )
                    fb_data = fb_r.json() if fb_r.content else {}
                    if fb_r.status_code == 200 and (fb_data.get("success") or not fb_data.get("error")):
                        if cfile:
                            try:
                                jpeg_bytes = _cover_to_jpeg_bytes(cfile)
                                await client.post(
                                    f"https://graph.facebook.com/v20.0/{vid_id}/thumbnails",
                                    data={"is_preferred": "true", "access_token": fb_tok},
                                    files={"source": ("cover.jpg", jpeg_bytes, "image/jpeg")},
                                )
                            except Exception:
                                pass
                        synced.append("facebook_reels")
                    else:
                        err = (fb_data.get("error") or {}).get("message") or f"HTTP {fb_r.status_code}"
                        failed["facebook_reels"] = str(err)[:160]
                except Exception as exc:
                    failed["facebook_reels"] = str(exc)[:140]

    if "instagram" in ch_ids:
        unsupported["instagram"] = "Instagram official API does not support remote caption edit after publish — edit inside Instagram app."
    if "tiktok" in ch_ids:
        unsupported["tiktok"] = "TikTok official API does not support remote caption edit after publish — edit inside TikTok app."

    return {"attempted": True, "synced": synced, "failed": failed, "unsupported": unsupported}


async def delete_from_live_socials(reel: Dict[str, Any], settings: Dict[str, str]) -> Dict[str, Any]:
    """
    Deletes an already-published video from live social channels when deleted from Studio:
      - YouTube Shorts: DELETE https://www.googleapis.com/youtube/v3/videos?id={video_id}
      - Facebook Page Reels: DELETE https://graph.facebook.com/v20.0/{video_id}
      - Instagram / TikTok: Clearly reports official API limitation (remote delete unsupported)
    """
    try:
        pub_res = json.loads(reel.get("publish_result_json") or "{}") if isinstance(reel.get("publish_result_json"), str) else (reel.get("publish_result_json") or {})
    except Exception:
        pub_res = {}

    ch_ids = _extract_live_channel_ids(pub_res)
    if not ch_ids:
        return {"attempted": False, "deleted": [], "failed": {}, "unsupported": {}}

    try:
        from app.services.social_vault_service import apply_workspace_social_credentials
        ws_id = int(reel.get("workspace_id") or 1)
        settings = apply_workspace_social_credentials(settings, ws_id)
    except Exception:
        pass

    deleted: List[str] = []
    failed: Dict[str, str] = {}
    unsupported: Dict[str, str] = {}

    async with httpx.AsyncClient(timeout=30) as client:
        # 1. YouTube Shorts Live Delete
        if "youtube_shorts" in ch_ids:
            vid_id = ch_ids["youtube_shorts"]
            tok = await refresh_youtube_access_token(settings)
            if not tok.get("ok"):
                failed["youtube_shorts"] = tok.get("error", "YouTube OAuth not connected")
            else:
                try:
                    dr = await client.delete(
                        "https://www.googleapis.com/youtube/v3/videos",
                        params={"id": vid_id},
                        headers={"Authorization": f"Bearer {tok['access_token']}"},
                    )
                    if dr.status_code in (200, 204, 404):
                        deleted.append("youtube_shorts")
                    else:
                        err = dr.text[:160]
                        try:
                            err = dr.json().get("error", {}).get("message", err)
                        except Exception:
                            pass
                        failed["youtube_shorts"] = err
                except Exception as exc:
                    failed["youtube_shorts"] = str(exc)[:140]

        # 2. Facebook Page Reels Live Delete
        if "facebook_reels" in ch_ids:
            vid_id = ch_ids["facebook_reels"]
            fb_tok = (settings.get("facebook_page_access_token") or "").strip()
            if not fb_tok:
                failed["facebook_reels"] = "Facebook Page token not connected"
            else:
                try:
                    dr = await client.delete(
                        f"https://graph.facebook.com/v20.0/{vid_id}",
                        params={"access_token": fb_tok},
                    )
                    djson = dr.json() if dr.content else {}
                    if dr.status_code in (200, 204) and (djson.get("success") or not djson.get("error")):
                        deleted.append("facebook_reels")
                    elif dr.status_code == 404 or "does not exist" in str(djson.get("error", {})).lower():
                        deleted.append("facebook_reels")
                    else:
                        err = (djson.get("error") or {}).get("message") or f"HTTP {dr.status_code}"
                        failed["facebook_reels"] = str(err)[:160]
                except Exception as exc:
                    failed["facebook_reels"] = str(exc)[:140]

    if "instagram" in ch_ids:
        unsupported["instagram"] = "Instagram official API does not allow remote deletion — delete inside Instagram app."
    if "tiktok" in ch_ids:
        unsupported["tiktok"] = "TikTok official API does not allow remote deletion — delete inside TikTok app."

    return {"attempted": True, "deleted": deleted, "failed": failed, "unsupported": unsupported}


async def test_youtube_connection(settings: Dict[str, str]) -> Dict[str, Any]:
    """Verifies YouTube Data API v3 Key (Trend Search) and reports OAuth upload status."""
    key = settings.get("youtube_api_key", "").strip()
    if not key:
        return {"ok": False, "message": "YouTube Data API Key is empty."}
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            r = await client.get(
                "https://www.googleapis.com/youtube/v3/search",
                params={"part": "snippet", "q": "ai", "maxResults": 1, "key": key},
            )
            if r.status_code == 200:
                if settings.get("youtube_refresh_token", "").strip():
                    ch = settings.get("youtube_channel_title") or "YouTube Channel"
                    return {"ok": True, "message": f"YouTube Trends API + Upload Channel ({ch}) connected ✓"}
                return {
                    "ok": True,
                    "message": "Trends API Key OK ✓ (Note: Connect YouTube Channel OAuth above to auto-upload Shorts)",
                }
            return {"ok": False, "message": f"YouTube returned HTTP {r.status_code}"}
    except Exception as exc:
        return {"ok": False, "message": f"YouTube error: {str(exc)[:140]}"}


async def test_youtube_oauth_connection(settings: Dict[str, str]) -> Dict[str, Any]:
    """Verifies live YouTube Channel OAuth 2.0 token for direct Shorts uploads."""
    tok = await refresh_youtube_access_token(settings)
    if not tok.get("ok"):
        return {"ok": False, "message": tok.get("error", "YouTube OAuth not connected.")}
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.get(
                "https://www.googleapis.com/youtube/v3/channels",
                params={"part": "snippet", "mine": "true"},
                headers={"Authorization": f"Bearer {tok['access_token']}"},
            )
            data = r.json()
            items = data.get("items") or []
            if r.status_code == 200 and items:
                title = items[0].get("snippet", {}).get("title", "YouTube Channel")
                return {"ok": True, "channel_title": title, "message": f"Connected to YouTube Channel '{title}' (Upload Ready) ✓"}
            return {"ok": False, "message": f"YouTube OAuth channel lookup failed (HTTP {r.status_code})"}
    except Exception as exc:
        return {"ok": False, "message": f"YouTube OAuth error: {str(exc)[:140]}"}


async def test_facebook_connection(settings: Dict[str, str]) -> Dict[str, Any]:
    page_id = settings.get("facebook_page_id", "").strip()
    token = settings.get("facebook_page_access_token", "").strip()
    if not page_id or not token:
        return {"ok": False, "message": "Enter both Facebook Page ID and Page Access Token."}
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            r = await client.get(
                f"https://graph.facebook.com/v20.0/{page_id}",
                params={"fields": "id,name", "access_token": token},
            )
            data = r.json()
            if r.status_code == 200 and data.get("name"):
                return {"ok": True, "message": f"Connected to Facebook Page '{data['name']}' ✓"}
            err = data.get("error", {}).get("message", f"HTTP {r.status_code}")
            return {"ok": False, "message": f"Facebook error: {err[:150]}"}
    except Exception as exc:
        return {"ok": False, "message": f"Facebook network error: {str(exc)[:140]}"}


async def test_instagram_connection(settings: Dict[str, str]) -> Dict[str, Any]:
    ig_id = settings.get("meta_ig_account_id", "").strip()
    token = settings.get("meta_access_token", "").strip()
    if not ig_id or not token:
        return {"ok": False, "message": "Enter both Instagram Business Account ID and Access Token."}
    is_ig_login = settings.get("instagram_auth_type", "fb_login") == "ig_login"
    graph_url = "https://graph.instagram.com/v20.0/me" if is_ig_login else f"https://graph.facebook.com/v20.0/{ig_id}"
    fields = "user_id,username" if is_ig_login else "id,username"
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            r = await client.get(
                graph_url,
                params={"fields": fields, "access_token": token},
            )
            data = r.json()
            if r.status_code == 200 and (data.get("id") or data.get("user_id")):
                uname = data.get("username", ig_id)
                return {"ok": True, "message": f"Connected to Instagram @{uname} ✓"}
            err = data.get("error", {}).get("message", f"HTTP {r.status_code}")
            return {"ok": False, "message": f"Instagram error: {err[:150]}"}
    except Exception as exc:
        return {"ok": False, "message": f"Instagram network error: {str(exc)[:140]}"}


async def test_tiktok_connection(settings: Dict[str, str]) -> Dict[str, Any]:
    token = settings.get("tiktok_access_token", "").strip()
    if not token:
        return {"ok": False, "message": "TikTok Access Token is empty."}
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            r = await client.get(
                "https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name",
                headers={"Authorization": f"Bearer {token}"},
            )
            if r.status_code == 200:
                name = r.json().get("data", {}).get("user", {}).get("display_name", "TikTok Account")
                return {"ok": True, "message": f"Connected to TikTok ({name}) ✓"}
            return {"ok": False, "message": f"TikTok returned HTTP {r.status_code} (check token scopes)."}
    except Exception as exc:
        return {"ok": False, "message": f"TikTok network error: {str(exc)[:140]}"}


async def test_postiz_connection(settings: Dict[str, str]) -> Dict[str, Any]:
    key = settings.get("postiz_api_key", "").strip()
    url = settings.get("postiz_endpoint", "").strip()
    if not key or not url:
        return {"ok": False, "message": "Enter both Postiz Key and Publish URL."}
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            base = url.rsplit("/posts", 1)[0]
            r = await client.get(f"{base}/integrations", headers={"Authorization": key})
            if r.status_code < 400:
                return {"ok": True, "message": "Postiz connected & ready to publish ✓"}
            return {"ok": False, "message": f"Postiz returned HTTP {r.status_code}"}
    except Exception as exc:
        return {"ok": False, "message": f"Postiz network error: {str(exc)[:140]}"}


async def test_upload_post_connection(settings: Dict[str, str]) -> Dict[str, Any]:
    key = settings.get("upload_post_api_key", "").strip()
    profile = settings.get("upload_post_user", "").strip()
    if not key or not profile:
        return {"ok": False, "message": "Enter both Upload-Post API Key and Profile Username."}
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            r = await client.get(
                "https://api.upload-post.com/api/uploadposts/users",
                headers={"Authorization": f"Apikey {key}"},
            )
            if r.status_code == 200:
                return {"ok": True, "message": f"Upload-Post connected (profile: {profile}) ✓"}
            return {"ok": False, "message": f"Upload-Post rejected key (HTTP {r.status_code})"}
    except Exception as exc:
        return {"ok": False, "message": f"Upload-Post network error: {str(exc)[:140]}"}


async def test_webhook_connection(settings: Dict[str, str]) -> Dict[str, Any]:
    url = settings.get("custom_webhook_url", "").strip()
    if not url.startswith("http"):
        return {"ok": False, "message": "Webhook URL must start with https://"}
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            r = await client.post(url, json={"event": "reelforge.ping", "status": "ok"})
            if r.status_code < 400:
                return {"ok": True, "message": f"Webhook connected (HTTP {r.status_code}) ✓"}
            return {"ok": False, "message": f"Webhook returned HTTP {r.status_code}"}
    except Exception as exc:
        return {"ok": False, "message": f"Webhook error: {str(exc)[:140]}"}


async def test_manychat_connection(settings: Dict[str, str]) -> Dict[str, Any]:
    key = settings.get("manychat_api_key", "").strip()
    if not key:
        return {"ok": False, "message": "ManyChat Key is empty."}
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            r = await client.get(
                "https://api.manychat.com/fb/page/getInfo",
                headers={"Authorization": f"Bearer {key}"},
            )
            data = r.json()
            if r.status_code == 200 and data.get("status") == "success":
                pname = data.get("data", {}).get("name", "Page")
                return {"ok": True, "message": f"Connected to ManyChat ({pname}) ✓"}
            return {"ok": False, "message": f"ManyChat returned HTTP {r.status_code}"}
    except Exception as exc:
        return {"ok": False, "message": f"ManyChat network error: {str(exc)[:140]}"}

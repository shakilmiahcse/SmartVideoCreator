from __future__ import annotations

from typing import Any, Dict, List

import httpx


async def fetch_youtube_outliers(query: str, max_results: int, settings: Dict[str, str]) -> Dict[str, Any]:
    """Uses official YouTube Data API v3 to safely search high-performing Shorts in a niche."""
    api_key = settings.get("youtube_api_key", "").strip()
    if not api_key:
        return {
            "ok": False,
            "mode": "unconfigured",
            "message": "Connect your YouTube Key in Settings & Social Channels to scan live Shorts.",
            "items": [],
        }

    try:
        async with httpx.AsyncClient(timeout=20) as client:
            search_r = await client.get(
                "https://www.googleapis.com/youtube/v3/search",
                params={
                    "part": "snippet",
                    "q": f"{query} #shorts",
                    "type": "video",
                    "videoDuration": "short",
                    "order": "viewCount",
                    "maxResults": min(15, max(3, max_results)),
                    "key": api_key,
                },
            )
            search_r.raise_for_status()
            sdata = search_r.json()
            video_ids = [item["id"]["videoId"] for item in sdata.get("items", []) if item.get("id", {}).get("videoId")]
            if not video_ids:
                return {"ok": True, "mode": "live", "items": []}

            stats_r = await client.get(
                "https://www.googleapis.com/youtube/v3/videos",
                params={"part": "snippet,statistics", "id": ",".join(video_ids), "key": api_key},
            )
            stats_r.raise_for_status()
            vitems = stats_r.json().get("items", [])
            views_list = [int(v.get("statistics", {}).get("viewCount", 0)) for v in vitems]
            baseline = max(1000, int(sum(views_list) / max(1, len(views_list)) * 0.25))

            results: List[Dict[str, Any]] = []
            for v in vitems:
                sn = v.get("snippet", {})
                st = v.get("statistics", {})
                views = int(st.get("viewCount", 0))
                mult = round(views / max(1, baseline), 1)
                results.append(
                    {
                        "account_handle": f"@{sn.get('channelTitle', 'creator').replace(' ', '')}",
                        "title": sn.get("title", "Untitled Short"),
                        "views": views,
                        "avg_views": baseline,
                        "multiplier": mult,
                        "extracted_hook": sn.get("title", ""),
                        "platform": "YouTube Shorts",
                    }
                )
            return {"ok": True, "mode": "live", "items": results}
    except Exception as exc:
        return {"ok": False, "mode": "error", "message": f"YouTube error: {str(exc)[:160]}", "items": []}


async def dispatch_publish(
    reel: Dict[str, Any],
    platforms: List[str],
    scheduled_time: str,
    settings: Dict[str, str],
) -> Dict[str, Any]:
    """Dispatches reel via Postiz / Webhook if configured, otherwise marks scheduled per connected channel."""
    postiz_key = settings.get("postiz_api_key", "").strip()
    postiz_url = settings.get("postiz_endpoint", "").strip()
    results: Dict[str, Any] = {"platforms": platforms, "scheduled_time": scheduled_time, "channels": {}}

    if postiz_key and postiz_url:
        try:
            async with httpx.AsyncClient(timeout=25) as client:
                payload = {
                    "type": "schedule",
                    "title": reel["title"],
                    "caption": reel["caption"],
                    "platforms": platforms,
                    "scheduled_time": scheduled_time,
                    "local_video_path": reel["video_path"],
                }
                r = await client.post(
                    postiz_url,
                    headers={"Authorization": postiz_key, "Content-Type": "application/json"},
                    json=payload,
                )
                results["postiz_http"] = r.status_code
                results["mode"] = "postiz_dispatched" if r.status_code < 300 else "postiz_warning"
                for p in platforms:
                    results["channels"][p] = "dispatched_via_postiz" if r.status_code < 300 else f"http_{r.status_code}"
                return results
        except Exception as exc:
            results["postiz_error"] = str(exc)[:140]

    results["mode"] = "scheduled_ready"
    for p in platforms:
        if p == "instagram" and settings.get("meta_access_token", "").strip():
            results["channels"][p] = "instagram_queued"
        elif p == "facebook_reels" and settings.get("facebook_page_access_token", "").strip():
            results["channels"][p] = "facebook_page_queued"
        elif p == "youtube_shorts" and settings.get("youtube_api_key", "").strip():
            results["channels"][p] = "youtube_queued"
        elif p == "tiktok" and settings.get("tiktok_access_token", "").strip():
            results["channels"][p] = "tiktok_queued"
        else:
            results["channels"][p] = "scheduled_in_studio"
    return results


async def test_youtube_connection(settings: Dict[str, str]) -> Dict[str, Any]:
    key = settings.get("youtube_api_key", "").strip()
    if not key:
        return {"ok": False, "message": "YouTube Key is empty."}
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            r = await client.get(
                "https://www.googleapis.com/youtube/v3/search",
                params={"part": "snippet", "q": "ai", "maxResults": 1, "key": key},
            )
            if r.status_code == 200:
                return {"ok": True, "message": "YouTube connected successfully ✓"}
            return {"ok": False, "message": f"YouTube returned HTTP {r.status_code}"}
    except Exception as exc:
        return {"ok": False, "message": f"YouTube error: {str(exc)[:140]}"}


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
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            r = await client.get(
                f"https://graph.facebook.com/v20.0/{ig_id}",
                params={"fields": "id,username", "access_token": token},
            )
            data = r.json()
            if r.status_code == 200 and data.get("id"):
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

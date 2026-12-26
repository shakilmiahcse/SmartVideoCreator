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
            "message": "Add a YouTube Data API v3 key in API Vault to fetch live Shorts outliers.",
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
        return {"ok": False, "mode": "error", "message": f"YouTube API error: {str(exc)[:160]}", "items": []}


async def dispatch_publish(
    reel: Dict[str, Any],
    platforms: List[str],
    scheduled_time: str,
    settings: Dict[str, str],
) -> Dict[str, Any]:
    """Dispatches reel via Postiz / Webhook if configured, otherwise marks scheduled locally."""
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

    results["mode"] = "scheduled_local_ready"
    for p in platforms:
        if p == "instagram" and settings.get("meta_access_token", "").strip():
            results["channels"][p] = "meta_api_queued"
        elif p == "youtube_shorts" and settings.get("youtube_api_key", "").strip():
            results["channels"][p] = "youtube_queued"
        elif p == "tiktok" and settings.get("tiktok_access_token", "").strip():
            results["channels"][p] = "tiktok_private_draft_queued"
        else:
            results["channels"][p] = "ready_for_manual_or_postiz_export"
    return results


async def test_youtube_connection(settings: Dict[str, str]) -> Dict[str, Any]:
    key = settings.get("youtube_api_key", "").strip()
    if not key:
        return {"ok": False, "message": "YouTube Data API key is empty."}
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            r = await client.get(
                "https://www.googleapis.com/youtube/v3/search",
                params={"part": "snippet", "q": "ai", "maxResults": 1, "key": key},
            )
            if r.status_code == 200:
                return {"ok": True, "message": "YouTube Data API v3 connected."}
            return {"ok": False, "message": f"YouTube API HTTP {r.status_code}"}
    except Exception as exc:
        return {"ok": False, "message": f"YouTube error: {str(exc)[:140]}"}

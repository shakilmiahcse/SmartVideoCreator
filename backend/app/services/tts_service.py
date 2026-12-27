from __future__ import annotations

import asyncio
import subprocess
from pathlib import Path
from typing import Any, Dict, List, Tuple

import httpx


def _probe_duration(audio_path: Path) -> float:
    try:
        res = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                str(audio_path),
            ],
            capture_output=True,
            text=True,
            check=True,
        )
        return max(1.0, float(res.stdout.strip()))
    except Exception:
        return 4.5


def _estimate_word_timings(text: str, duration: float, offset: float = 0.0) -> List[Dict[str, Any]]:
    words = [w for w in text.strip().split() if w]
    if not words:
        return []
    total_chars = sum(max(1, len(w)) for w in words)
    timings: List[Dict[str, Any]] = []
    cursor = offset
    for w in words:
        w_dur = duration * (max(1, len(w)) / total_chars)
        timings.append(
            {
                "word": w,
                "start": round(cursor, 3),
                "end": round(cursor + w_dur, 3),
            }
        )
        cursor += w_dur
    return timings


async def _synthesize_edge_tts(text: str, voice: str, out_path: Path, rate: str = "+4%") -> Tuple[float, List[Dict[str, Any]]]:
    import edge_tts

    communicate = edge_tts.Communicate(text, voice=voice, rate=rate or "+4%")
    word_timings: List[Dict[str, Any]] = []
    with open(out_path, "wb") as f:
        async for chunk in communicate.stream():
            ctype = chunk.get("type")
            if ctype == "audio":
                f.write(chunk["data"])
            elif ctype == "WordBoundary":
                start_s = chunk.get("offset", 0) / 10_000_000.0
                dur_s = chunk.get("duration", 0) / 10_000_000.0
                word = chunk.get("text", "").strip()
                if word:
                    word_timings.append(
                        {
                            "word": word,
                            "start": round(start_s, 3),
                            "end": round(start_s + max(0.08, dur_s), 3),
                        }
                    )
    duration = _probe_duration(out_path)
    if not word_timings:
        word_timings = _estimate_word_timings(text, duration)
    return duration, word_timings


async def _synthesize_elevenlabs(text: str, api_key: str, voice_id: str, out_path: Path) -> Tuple[float, List[Dict[str, Any]]]:
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}"
    headers = {"xi-api-key": api_key, "Content-Type": "application/json", "Accept": "audio/mpeg"}
    payload = {
        "text": text,
        "model_id": "eleven_multilingual_v2",
        "voice_settings": {"stability": 0.45, "similarity_boost": 0.78},
    }
    async with httpx.AsyncClient(timeout=45) as client:
        resp = await client.post(url, headers=headers, json=payload)
        resp.raise_for_status()
        out_path.write_bytes(resp.content)
    duration = _probe_duration(out_path)
    return duration, _estimate_word_timings(text, duration)


async def _synthesize_openai_tts(text: str, api_key: str, out_path: Path) -> Tuple[float, List[Dict[str, Any]]]:
    from openai import AsyncOpenAI

    client = AsyncOpenAI(api_key=api_key)
    resp = await client.audio.speech.create(model="tts-1", voice="onyx", input=text)
    out_path.write_bytes(resp.content)
    duration = _probe_duration(out_path)
    return duration, _estimate_word_timings(text, duration)


def _generate_fallback_audio(text: str, out_path: Path) -> Tuple[float, List[Dict[str, Any]]]:
    words = max(4, len(text.split()))
    dur = max(3.2, round(words * 0.36, 2))
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-f",
            "lavfi",
            "-i",
            f"anullsrc=r=44100:cl=stereo:d={dur}",
            "-c:a",
            "libmp3lame",
            "-b:a",
            "128k",
            str(out_path),
        ],
        capture_output=True,
        check=True,
    )
    return dur, _estimate_word_timings(text, dur)


async def synthesize_scene_audio(
    text: str,
    language: str,
    settings: Dict[str, str],
    out_path: Path,
) -> Tuple[float, List[Dict[str, Any]], str]:
    """Synthesizes a single scene's narration audio and returns (duration_sec, word_timings, engine_used)."""
    provider = settings.get("tts_provider", "edge_tts")
    try:
        if provider == "elevenlabs" and settings.get("elevenlabs_api_key", "").strip():
            voice_id = settings.get("elevenlabs_voice_id") or "pNInz6obpgDQGcFmaJgB"
            dur, words = await _synthesize_elevenlabs(text, settings["elevenlabs_api_key"].strip(), voice_id, out_path)
            return dur, words, "elevenlabs"

        if provider == "openai_tts" and settings.get("openai_api_key", "").strip():
            dur, words = await _synthesize_openai_tts(text, settings["openai_api_key"].strip(), out_path)
            return dur, words, "openai_tts"

        # Default free neural voice via Edge-TTS
        voice = (
            settings.get("edge_voice_bn") or "bn-BD-PradeepNeural"
            if language == "bn"
            else settings.get("edge_voice_en") or "en-GB-RyanNeural"
        )
        speech_rate = settings.get("tts_speech_rate") or "+4%"
        dur, words = await _synthesize_edge_tts(text, voice, out_path, rate=speech_rate)
        return dur, words, f"edge_tts:{voice} ({speech_rate})"
    except Exception as exc:
        dur, words = _generate_fallback_audio(text, out_path)
        return dur, words, f"fallback_silence:{str(exc)[:80]}"


async def test_elevenlabs_connection(settings: Dict[str, str]) -> Dict[str, Any]:
    key = settings.get("elevenlabs_api_key", "").strip()
    if not key:
        return {"ok": False, "message": "ElevenLabs API key is empty."}
    headers = {"xi-api-key": key}
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.get("https://api.elevenlabs.io/v1/user", headers=headers)
            if r.status_code == 200:
                sub = r.json().get("subscription", {})
                rem = sub.get("character_limit", 0) - sub.get("character_count", 0)
                return {"ok": True, "message": f"ElevenLabs connected ({rem:,} chars remaining) ✓"}

            detail: Dict[str, Any] = {}
            try:
                raw_d = r.json().get("detail", {})
                if isinstance(raw_d, dict):
                    detail = raw_d
                elif isinstance(raw_d, str):
                    detail = {"message": raw_d}
            except Exception:
                pass

            err_status = str(detail.get("status") or "").lower()
            err_msg = str(detail.get("message") or f"HTTP {r.status_code}")

            # Scoped ElevenLabs API keys often omit `user_read` while still having full Text-to-Speech access!
            if err_status == "missing_permissions":
                r_models = await client.get("https://api.elevenlabs.io/v1/models", headers=headers)
                if r_models.status_code == 200:
                    return {"ok": True, "message": "ElevenLabs connected (Scoped TTS Key Ready) ✓"}
                try:
                    md = r_models.json().get("detail", {})
                    if isinstance(md, dict) and str(md.get("status") or "").lower() == "missing_permissions":
                        return {"ok": True, "message": "ElevenLabs connected (TTS-Only Scoped Key) ✓"}
                except Exception:
                    pass

            if err_status == "invalid_api_key":
                return {"ok": False, "message": "Invalid ElevenLabs API key — check and copy the full key again."}

            return {"ok": False, "message": f"ElevenLabs ({r.status_code}): {err_msg[:180]}"}
    except Exception as exc:
        return {"ok": False, "message": f"ElevenLabs error: {str(exc)[:140]}"}

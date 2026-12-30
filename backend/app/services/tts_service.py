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

    last_exc: Exception | None = None
    for attempt in range(2):
        try:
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
            if out_path.is_file() and out_path.stat().st_size > 200:
                duration = _probe_duration(out_path)
                if not word_timings:
                    word_timings = _estimate_word_timings(text, duration)
                return duration, word_timings
            raise RuntimeError("Empty audio received from Edge-TTS")
        except Exception as exc:
            last_exc = exc
            if attempt == 0:
                await asyncio.sleep(0.6)
                continue
            raise
    if last_exc:
        raise last_exc
    raise RuntimeError("Edge-TTS failed")


async def _synthesize_gemini_tts(
    text: str,
    api_key: str,
    out_path: Path,
    model: str = "gemini-3.8-flash-lite-tts",
    language: str = "en",
) -> Tuple[float, List[Dict[str, Any]]]:
    import base64
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=api_key)
    voice_name = "Kore" if language == "bn" else "Puck"
    candidates = [model] if model else []
    for m_def in ("gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts", "gemini-2.5-flash-preview-tts"):
        if m_def not in candidates:
            candidates.append(m_def)

    last_exc: Exception | None = None
    for cand in candidates:
        try:
            resp = client.models.generate_content(
                model=cand,
                contents=text,
                config=types.GenerateContentConfig(
                    response_modalities=["AUDIO"],
                    speech_config=types.SpeechConfig(
                        voice_config=types.VoiceConfig(
                            prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice_name)
                        )
                    ),
                ),
            )
            parts = list(getattr(resp, "parts", None) or [])
            if not parts and getattr(resp, "candidates", None):
                parts = list(getattr(getattr(resp.candidates[0], "content", None), "parts", None) or [])
            for part in parts:
                inline = getattr(part, "inline_data", None)
                if inline and getattr(inline, "data", None):
                    raw = inline.data
                    if isinstance(raw, str):
                        raw = base64.b64decode(raw)
                    mime = (getattr(inline, "mime_type", "") or "").lower()
                    raw_tmp = out_path.with_suffix(".raw_tts")
                    raw_tmp.write_bytes(raw)
                    # Transcode raw L16 PCM or WAV cleanly to MP3
                    if "pcm" in mime or "l16" in mime or not raw.startswith((b"RIFF", b"ID3", b"\xff\xfb")):
                        cmd = [
                            "ffmpeg", "-y", "-f", "s16le", "-ar", "24000", "-ac", "1",
                            "-i", str(raw_tmp), "-c:a", "libmp3lame", "-b:a", "160k", str(out_path),
                        ]
                    else:
                        cmd = [
                            "ffmpeg", "-y", "-i", str(raw_tmp), "-c:a", "libmp3lame", "-b:a", "160k", str(out_path),
                        ]
                    subprocess.run(cmd, capture_output=True, check=True)
                    raw_tmp.unlink(missing_ok=True)
                    duration = _probe_duration(out_path)
                    return duration, _estimate_word_timings(text, duration)
        except Exception as exc:
            last_exc = exc
            continue
    raise last_exc or RuntimeError("Gemini TTS returned no audio")


async def _synthesize_elevenlabs(
    text: str,
    api_key: str,
    voice_id: str,
    out_path: Path,
    model_id: str = "eleven_multilingual_v2",
) -> Tuple[float, List[Dict[str, Any]]]:
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}"
    headers = {"xi-api-key": api_key, "Content-Type": "application/json", "Accept": "audio/mpeg"}
    payload = {
        "text": text,
        "model_id": model_id or "eleven_multilingual_v2",
        "voice_settings": {"stability": 0.45, "similarity_boost": 0.78},
    }
    async with httpx.AsyncClient(timeout=45) as client:
        resp = await client.post(url, headers=headers, json=payload)
        resp.raise_for_status()
        out_path.write_bytes(resp.content)
    duration = _probe_duration(out_path)
    return duration, _estimate_word_timings(text, duration)


async def _synthesize_openrouter_tts(
    text: str,
    api_key: str,
    out_path: Path,
    model: str = "openai/gpt-4o-audio-preview",
    voice: str = "onyx",
    base_url: str = "https://openrouter.ai/api/v1",
) -> Tuple[float, List[Dict[str, Any]]]:
    import base64

    eff_base = (base_url or "https://openrouter.ai/api/v1").rstrip("/")
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "HTTP-Referer": "https://studio.awcbd.org",
        "X-Title": "ReelForge Creator Studio",
    }
    payload = {
        "model": model or "openai/gpt-4o-audio-preview",
        "modalities": ["text", "audio"],
        "audio": {"voice": voice or "onyx", "format": "mp3"},
        "messages": [
            {
                "role": "system",
                "content": "You are a professional voiceover narrator. Read the user's exact text naturally, clearly, and expressively in the original language. Do not add extra words or commentary.",
            },
            {"role": "user", "content": text},
        ],
    }
    async with httpx.AsyncClient(timeout=60) as client:
        resp = await client.post(f"{eff_base}/chat/completions", headers=headers, json=payload)
        resp.raise_for_status()
        j = resp.json()
    msg0 = ((j.get("choices") or [{}])[0]).get("message") or {}
    audio_obj = msg0.get("audio") if isinstance(msg0.get("audio"), dict) else {}
    b64_data = str(audio_obj.get("data") or "").strip()
    if not b64_data:
        raise RuntimeError(f"OpenRouter model {model} returned no audio payload")
    raw_bytes = base64.b64decode(b64_data)
    out_path.write_bytes(raw_bytes)
    duration = _probe_duration(out_path)
    return duration, _estimate_word_timings(text, duration)


async def _synthesize_openai_tts(
    text: str,
    api_key: str,
    out_path: Path,
    model: str = "tts-1",
    voice: str = "onyx",
    base_url: str = "",
) -> Tuple[float, List[Dict[str, Any]]]:
    from openai import AsyncOpenAI

    client = AsyncOpenAI(api_key=api_key, base_url=base_url or None)
    resp = await client.audio.speech.create(model=model or "tts-1", voice=voice or "onyx", input=text)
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
    """Synthesizes scene narration following the Voice Agent's Primary -> Fallback -> Free Edge-TTS chain."""
    from app.services.ai_vault_service import resolve_capability_chain

    chain = resolve_capability_chain(settings, "voice")
    if not any(s["kind"] == "local" for s in chain):
        chain.append({"kind": "local", "tier": "local_safety_net"})

    errors: List[str] = []
    for idx, step in enumerate(chain):
        if step["kind"] == "local":
            try:
                voice = (
                    settings.get("edge_voice_bn") or "bn-BD-PradeepNeural"
                    if language == "bn"
                    else settings.get("edge_voice_en") or "en-GB-RyanNeural"
                )
                speech_rate = settings.get("tts_speech_rate") or "+4%"
                dur, words = await _synthesize_edge_tts(text, voice, out_path, rate=speech_rate)
                tag = f"edge_tts:{voice} ({speech_rate})" + (f" [fallback after {' | '.join(errors[:2])[:180]}]" if errors else "")
                return dur, words, tag
            except Exception as exc:
                errors.append(f"edge_tts:{str(exc)[:40]}")
                continue

        cred = step["credential"]
        ptype = cred["provider_type"]
        api_key = cred["api_key"]
        model_spec = step["model"] or ""
        try:
            if ptype == "elevenlabs" and api_key:
                lang_voice = (
                    (settings.get("elevenlabs_voice_bn") or "").strip()
                    if language == "bn"
                    else (settings.get("elevenlabs_voice_en") or "").strip()
                )
                voice_id = lang_voice or cred.get("voice_id") or settings.get("elevenlabs_voice_id") or "pNInz6obpgDQGcFmaJgB"
                model_id = model_spec or settings.get("elevenlabs_model") or "eleven_multilingual_v2"
                dur, words = await _synthesize_elevenlabs(text, api_key, voice_id, out_path, model_id=model_id)
                tag = f"elevenlabs:{model_id}" + (" [fallback]" if idx > 0 else "")
                return dur, words, tag

            if ptype == "gemini" and api_key:
                g_model = model_spec or "gemini-3.8-flash-lite-tts"
                dur, words = await _synthesize_gemini_tts(text, api_key, out_path, model=g_model, language=language)
                tag = f"gemini_tts:{g_model}" + (" [fallback]" if idx > 0 else "")
                return dur, words, tag

            if ptype == "openrouter" and api_key:
                m_parts = model_spec.split(":", 1) if model_spec else []
                m_name = (m_parts[0] if m_parts and m_parts[0] else "") or "openai/gpt-audio-mini"
                lang_v = (
                    (settings.get("openai_voice_bn") or "").strip()
                    if language == "bn"
                    else (settings.get("openai_voice_en") or "").strip()
                )
                v_name = lang_v or (m_parts[1] if len(m_parts) > 1 and m_parts[1] else "") or "onyx"
                dur, words = await _synthesize_openrouter_tts(
                    text,
                    api_key,
                    out_path,
                    model=m_name,
                    voice=v_name,
                    base_url=cred.get("base_url") or "https://openrouter.ai/api/v1",
                )
                tag = f"openrouter_tts:{m_name}:{v_name}" + (" [fallback]" if idx > 0 else "")
                return dur, words, tag

            if ptype == "openai" and api_key:
                m_parts = model_spec.split(":", 1) if model_spec else []
                m_name = (m_parts[0] if m_parts and m_parts[0] else "") or settings.get("openai_tts_model") or "tts-1"
                lang_v = (
                    (settings.get("openai_voice_bn") or "").strip()
                    if language == "bn"
                    else (settings.get("openai_voice_en") or "").strip()
                )
                v_name = lang_v or (m_parts[1] if len(m_parts) > 1 and m_parts[1] else "") or "onyx"
                dur, words = await _synthesize_openai_tts(
                    text, api_key, out_path, model=m_name, voice=v_name, base_url=cred.get("base_url") or ""
                )
                tag = f"openai_tts:{m_name}:{v_name}" + (" [fallback]" if idx > 0 else "")
                return dur, words, tag
        except Exception as exc:
            errors.append(f"{ptype}:{str(exc)[:50]}")
            continue

    dur, words = _generate_fallback_audio(text, out_path)
    return dur, words, f"fallback_silence:{errors[-1] if errors else 'unknown'}"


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


CURATED_EDGE_VOICES: Dict[str, List[Dict[str, str]]] = {
    "en": [
        {"id": "en-GB-RyanNeural", "name": "Ryan", "gender": "Male", "accent": "UK", "languages": "English", "label": "Ryan — Male (UK Creator · Rec)"},
        {"id": "en-US-AndrewNeural", "name": "Andrew", "gender": "Male", "accent": "US", "languages": "English", "label": "Andrew — Male (US Warm)"},
        {"id": "en-US-GuyNeural", "name": "Guy", "gender": "Male", "accent": "US", "languages": "English", "label": "Guy — Male (US Tech)"},
        {"id": "en-US-AvaNeural", "name": "Ava", "gender": "Female", "accent": "US", "languages": "English", "label": "Ava — Female (US Natural)"},
        {"id": "en-US-AriaNeural", "name": "Aria", "gender": "Female", "accent": "US", "languages": "English", "label": "Aria — Female (US Expressive)"},
        {"id": "en-GB-SoniaNeural", "name": "Sonia", "gender": "Female", "accent": "UK", "languages": "English", "label": "Sonia — Female (UK Clear)"},
    ],
    "bn": [
        {"id": "bn-BD-PradeepNeural", "name": "Pradeep", "gender": "Male", "accent": "BD", "languages": "বাংলা", "label": "Pradeep — Male (বাংলাদেশ · Rec)"},
        {"id": "bn-BD-NabanitaNeural", "name": "Nabanita", "gender": "Female", "accent": "BD", "languages": "বাংলা", "label": "Nabanita — Female (বাংলাদেশ)"},
        {"id": "bn-IN-BashkarNeural", "name": "Bashkar", "gender": "Male", "accent": "IN", "languages": "বাংলা", "label": "Bashkar — Male (বাংলা · Kolkata)"},
        {"id": "bn-IN-TanishaaNeural", "name": "Tanishaa", "gender": "Female", "accent": "IN", "languages": "বাংলা", "label": "Tanishaa — Female (বাংলা · Kolkata)"},
    ],
}

CURATED_OPENAI_VOICES: List[Dict[str, str]] = [
    {"id": "onyx", "name": "Onyx", "gender": "Male", "accent": "Deep", "languages": "EN + বাংলা", "label": "Onyx — Male (Deep Creator · EN + বাংলা)"},
    {"id": "echo", "name": "Echo", "gender": "Male", "accent": "Crisp", "languages": "EN + বাংলা", "label": "Echo — Male (Crisp Narrator · EN + বাংলা)"},
    {"id": "fable", "name": "Fable", "gender": "Male", "accent": "UK", "languages": "EN + বাংলা", "label": "Fable — Male (Storyteller · EN + বাংলা)"},
    {"id": "ash", "name": "Ash", "gender": "Male", "accent": "Warm", "languages": "EN + বাংলা", "label": "Ash — Male (Warm Conversational · EN + বাংলা)"},
    {"id": "nova", "name": "Nova", "gender": "Female", "accent": "Energetic", "languages": "EN + বাংলা", "label": "Nova — Female (Energetic · EN + বাংলা)"},
    {"id": "shimmer", "name": "Shimmer", "gender": "Female", "accent": "Soft", "languages": "EN + বাংলা", "label": "Shimmer — Female (Soft Clear · EN + বাংলা)"},
    {"id": "coral", "name": "Coral", "gender": "Female", "accent": "Natural", "languages": "EN + বাংলা", "label": "Coral — Female (Natural Host · EN + বাংলা)"},
    {"id": "sage", "name": "Sage", "gender": "Female", "accent": "Calm", "languages": "EN + বাংলা", "label": "Sage — Female (Calm Educator · EN + বাংলা)"},
    {"id": "alloy", "name": "Alloy", "gender": "Neutral", "accent": "Balanced", "languages": "EN + বাংলা", "label": "Alloy — Neutral (Balanced · EN + বাংলা)"},
]

CURATED_ELEVENLABS_VOICES: List[Dict[str, str]] = [
    {"id": "pNInz6obpgDQGcFmaJgB", "name": "Adam", "gender": "Male", "accent": "US", "languages": "EN + বাংলা (v2/Flash)", "label": "Adam — Male (Deep Narrator · EN + বাংলা)"},
    {"id": "TxGEqnHWrfWFTfGW9XjX", "name": "Josh", "gender": "Male", "accent": "US", "languages": "EN + বাংলা (v2/Flash)", "label": "Josh — Male (Young Creator · EN + বাংলা)"},
    {"id": "ErXwobaYiN019PkySvjV", "name": "Antoni", "gender": "Male", "accent": "US", "languages": "EN + বাংলা (v2/Flash)", "label": "Antoni — Male (Well-Rounded · EN + বাংলা)"},
    {"id": "nPczCjzI2devNBz1zQrb", "name": "Brian", "gender": "Male", "accent": "US", "languages": "EN + বাংলা (v2/Flash)", "label": "Brian — Male (Documentary · EN + বাংলা)"},
    {"id": "onwK4e9ZLuTAKqWW03F9", "name": "Daniel", "gender": "Male", "accent": "UK", "languages": "EN + বাংলা (v2/Flash)", "label": "Daniel — Male (British News · EN + বাংলা)"},
    {"id": "21m00Tcm4TlvDq8ikWAM", "name": "Rachel", "gender": "Female", "accent": "US", "languages": "EN + বাংলা (v2/Flash)", "label": "Rachel — Female (Calm Story · EN + বাংলা)"},
    {"id": "EXAVITQu4vr4xnSDxMaL", "name": "Sarah", "gender": "Female", "accent": "US", "languages": "EN + বাংলা (v2/Flash)", "label": "Sarah — Female (Soft Professional · EN + বাংলা)"},
    {"id": "MF3mGyEYCl7XYWbV9V6O", "name": "Elli", "gender": "Female", "accent": "US", "languages": "EN + বাংলা (v2/Flash)", "label": "Elli — Female (Emotional · EN + বাংলা)"},
    {"id": "9BWtsMINqrJLrRacOk9x", "name": "Aria", "gender": "Female", "accent": "US", "languages": "EN + বাংলা (v2/Flash)", "label": "Aria — Female (Expressive Host · EN + বাংলা)"},
]


async def get_tts_voices_catalog(settings: Dict[str, str]) -> Dict[str, Any]:
    """Returns dynamic, gender- & language-labeled voice lists for Edge-TTS, ElevenLabs (live-fetched if key set!), and OpenAI TTS."""
    from app.services.ai_vault_service import get_dynamic_credentials

    el_key = (settings.get("elevenlabs_api_key") or "").strip()
    if not el_key:
        for c in get_dynamic_credentials(settings, mask_keys=False):
            if c["provider_type"] == "elevenlabs" and c.get("api_key"):
                el_key = c["api_key"]
                break

    el_voices: List[Dict[str, str]] = []
    el_live_fetched = False
    if el_key:
        try:
            async with httpx.AsyncClient(timeout=12) as client:
                r = await client.get("https://api.elevenlabs.io/v1/voices", headers={"xi-api-key": el_key})
                if r.status_code == 200:
                    raw_v = r.json().get("voices") or []
                    for v in raw_v[:60]:
                        vid = str(v.get("voice_id") or "").strip()
                        name = str(v.get("name") or "Voice").strip()
                        labels = v.get("labels") or {}
                        gender = str(labels.get("gender") or "").strip().capitalize() or "Voice"
                        accent = str(labels.get("accent") or "").strip().capitalize()
                        lang = str(labels.get("language") or "Multilingual").strip().capitalize()
                        cat = str(v.get("category") or "").strip()
                        is_cloned = cat in ("cloned", "generated")
                        tag_parts = [p for p in (gender, accent, "Custom/Cloned" if is_cloned else "EN + বাংলা (v2)") if p]
                        el_voices.append(
                            {
                                "id": vid,
                                "name": name,
                                "gender": gender,
                                "accent": accent,
                                "languages": lang,
                                "preview_url": str(v.get("preview_url") or ""),
                                "label": f"{name} — {' · '.join(tag_parts)}",
                            }
                        )
                    if el_voices:
                        el_live_fetched = True
        except Exception:
            pass

    if not el_voices:
        el_voices = list(CURATED_ELEVENLABS_VOICES)

    return {
        "edge_tts": {
            "en": CURATED_EDGE_VOICES["en"],
            "bn": CURATED_EDGE_VOICES["bn"],
            "speeds": [
                {"id": "-5%", "label": "Calm (-5%)"},
                {"id": "+0%", "label": "Normal (0%)"},
                {"id": "+4%", "label": "Energetic (+4% · Rec)"},
                {"id": "+10%", "label": "Fast (+10%)"},
            ],
        },
        "elevenlabs": {
            "live_fetched": el_live_fetched,
            "en": el_voices,
            "bn": el_voices,
            "models": [
                {"id": "eleven_multilingual_v2", "label": "Multilingual v2 (Best EN + বাংলা)"},
                {"id": "eleven_flash_v2_5", "label": "Flash v2.5 (50% Cheaper · EN + বাংলা)"},
                {"id": "eleven_turbo_v2_5", "label": "Turbo v2.5 (Fast Balanced)"},
            ],
        },
        "openai_tts": {
            "en": CURATED_OPENAI_VOICES,
            "bn": CURATED_OPENAI_VOICES,
            "models": [
                {"id": "tts-1", "label": "TTS-1 (Fast · Low Cost)"},
                {"id": "tts-1-hd", "label": "TTS-1 HD (Studio Clarity)"},
                {"id": "gpt-4o-mini-tts", "label": "GPT-4o Mini TTS (Expressive)"},
            ],
        },
    }

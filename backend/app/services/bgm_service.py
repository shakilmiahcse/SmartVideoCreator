from __future__ import annotations

import math
import struct
import subprocess
import wave
from pathlib import Path
from typing import List, Tuple

from app.database import DATA_DIR

BGM_CACHE_DIR = DATA_DIR / "bgm_cache"
BGM_CACHE_DIR.mkdir(parents=True, exist_ok=True)

BGM_MOODS = {
    "none": {"label": "No Music (Voice Only)", "bn": "মিউজিক ছাড়া (শুধু ভয়েস)"},
    "tech_pulse": {"label": "Tech Pulse (Recommended)", "bn": "টেক পালস (রেকমেন্ডেড)"},
    "lo_fi": {"label": "Chill Lo-Fi", "bn": "চিল লো-ফাই"},
    "cinematic": {"label": "Cinematic Story", "bn": "সিনেম্যাটিক স্টোরি"},
    "upbeat": {"label": "Upbeat Creator", "bn": "আপবিট ক্রিয়েটর"},
}

# Chord frequencies (Hz) for 4-bar studio loops — 100% original royalty-free synthesis
_MOOD_CHORDS: dict[str, Tuple[float, List[Tuple[float, ...]]]] = {
    "tech_pulse": (
        2.0,  # seconds per chord
        [
            (130.81, 196.00, 261.63, 311.13),  # Cm7
            (116.54, 174.61, 233.08, 293.66),  # Bb
            (103.83, 155.56, 207.65, 261.63),  # Abmaj7
            (98.00, 146.83, 196.00, 246.94),   # G
        ],
    ),
    "lo_fi": (
        2.4,
        [
            (174.61, 220.00, 261.63, 329.63),  # Fmaj7
            (164.81, 196.00, 246.94, 293.66),  # Em7
            (146.83, 174.61, 220.00, 261.63),  # Dm7
            (130.81, 164.81, 196.00, 246.94),  # Cmaj7
        ],
    ),
    "cinematic": (
        3.0,
        [
            (146.83, 220.00, 293.66, 349.23),  # Dm
            (116.54, 174.61, 233.08, 293.66),  # Bb
            (130.81, 196.00, 261.63, 329.63),  # C
            (110.00, 164.81, 220.00, 261.63),  # Am
        ],
    ),
    "upbeat": (
        1.6,
        [
            (196.00, 246.94, 293.66, 392.00),  # G
            (146.83, 220.00, 293.66, 369.99),  # D
            (164.81, 196.00, 246.94, 329.63),  # Em
            (130.81, 196.00, 261.63, 329.63),  # C
        ],
    ),
}


def ensure_bgm_loop(mood: str) -> Path:
    """Synthesizes & caches a warm, royalty-free stereo WAV ambient loop for the given mood."""
    clean_mood = mood if mood in _MOOD_CHORDS else "tech_pulse"
    cached = BGM_CACHE_DIR / f"{clean_mood}_loop.wav"
    if cached.exists() and cached.stat().st_size > 10_000:
        return cached

    chord_sec, chords = _MOOD_CHORDS[clean_mood]
    sample_rate = 22050
    total_sec = chord_sec * len(chords)
    total_samples = int(total_sec * sample_rate)
    two_pi = 2.0 * math.pi

    frames = bytearray()
    for i in range(total_samples):
        t = i / sample_rate
        chord_idx = int(t // chord_sec) % len(chords)
        local_t = t % chord_sec
        freqs = chords[chord_idx]

        # Smooth chord envelope (gentle attack & release so zero clicks)
        env = 1.0
        if local_t < 0.14:
            env = local_t / 0.14
        elif local_t > chord_sec - 0.16:
            env = max(0.0, (chord_sec - local_t) / 0.16)

        # Subtle rhythmic pulse depending on mood
        if clean_mood == "tech_pulse":
            pulse = 0.72 + 0.28 * math.sin(two_pi * 2.0 * t)
        elif clean_mood == "upbeat":
            pulse = 0.68 + 0.32 * abs(math.sin(two_pi * 2.5 * t))
        elif clean_mood == "cinematic":
            pulse = 0.82 + 0.18 * math.sin(two_pi * 0.5 * t)
        else:  # lo_fi
            pulse = 0.85 + 0.15 * math.sin(two_pi * 1.1 * t)

        val_l = 0.0
        val_r = 0.0
        for idx_f, f in enumerate(freqs):
            detune = 1.002 if idx_f % 2 == 0 else 0.998
            s1 = math.sin(two_pi * f * t)
            s2 = 0.28 * math.sin(two_pi * (f * 2.0) * t)
            val_l += (s1 + s2)
            val_r += math.sin(two_pi * (f * detune) * t) + s2

        # Soft bass foundation
        bass = 0.55 * math.sin(two_pi * (freqs[0] * 0.5) * t)
        scale = 0.15 * env * pulse
        sample_l = max(-0.95, min(0.95, (val_l / len(freqs) + bass) * scale))
        sample_r = max(-0.95, min(0.95, (val_r / len(freqs) + bass) * scale))

        frames.extend(struct.pack("<hh", int(sample_l * 32767), int(sample_r * 32767)))

    with wave.open(str(cached), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(bytes(frames))

    return cached


def mix_voice_with_bgm(
    voice_path: Path,
    out_audio_path: Path,
    duration_sec: float,
    mood: str = "tech_pulse",
    bgm_volume: float = 0.14,
    auto_duck: bool = True,
) -> Path:
    """
    Mixes narrator voiceover with synthesized royalty-free BGM using FFmpeg sidechain auto-ducking.
    When voice speaks, BGM smoothly dips underneath; between phrases it breathes back softly.
    """
    if not mood or mood == "none":
        return voice_path

    bgm_file = ensure_bgm_loop(mood)
    vol = max(0.04, min(0.45, float(bgm_volume or 0.14)))
    fade_out_start = max(0.2, duration_sec - 1.2)

    if auto_duck:
        filter_complex = (
            f"[0:a]asplit=2[voice][voice_sc];"
            f"[1:a]volume={vol:.2f},lowpass=f=4800,afade=t=in:st=0:d=0.8,afade=t=out:st={fade_out_start:.2f}:d=1.1[bgm_prep];"
            f"[bgm_prep][voice_sc]sidechaincompress=threshold=0.03:ratio=5:attack=18:release=260:makeup=1[bgm_ducked];"
            f"[voice][bgm_ducked]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[out]"
        )
    else:
        filter_complex = (
            f"[1:a]volume={vol:.2f},lowpass=f=4800,afade=t=in:st=0:d=0.8,afade=t=out:st={fade_out_start:.2f}:d=1.1[bgm_prep];"
            f"[0:a][bgm_prep]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[out]"
        )

    try:
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                str(voice_path),
                "-stream_loop",
                "-1",
                "-i",
                str(bgm_file),
                "-filter_complex",
                filter_complex,
                "-map",
                "[out]",
                "-t",
                f"{max(1.0, duration_sec):.2f}",
                "-c:a",
                "aac",
                "-b:a",
                "192k",
                str(out_audio_path),
            ],
            capture_output=True,
            check=True,
        )
        return out_audio_path
    except Exception:
        # Clean graceful fallback without sidechain if FFmpeg build lacks filter
        try:
            simple_fc = (
                f"[1:a]volume={vol:.2f}[bgm];"
                f"[0:a][bgm]amix=inputs=2:duration=first:normalize=0[out]"
            )
            subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-i",
                    str(voice_path),
                    "-stream_loop",
                    "-1",
                    "-i",
                    str(bgm_file),
                    "-filter_complex",
                    simple_fc,
                    "-map",
                    "[out]",
                    "-t",
                    f"{max(1.0, duration_sec):.2f}",
                    "-c:a",
                    "aac",
                    "-b:a",
                    "192k",
                    str(out_audio_path),
                ],
                capture_output=True,
                check=True,
            )
            return out_audio_path
        except Exception:
            return voice_path

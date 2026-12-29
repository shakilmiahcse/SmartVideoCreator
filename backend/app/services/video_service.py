from __future__ import annotations

import os
import subprocess
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from app.services.bgm_service import mix_voice_with_bgm


def _ass_time(seconds: float) -> str:
    s = max(0.0, seconds)
    hrs = int(s // 3600)
    mins = int((s % 3600) // 60)
    secs = int(s % 60)
    cs = int(round((s - int(s)) * 100))
    if cs >= 100:
        cs = 99
    return f"{hrs}:{mins:02d}:{secs:02d}.{cs:02d}"


def _escape_ass(text: str) -> str:
    return text.replace("\\", "\\\\").replace("{", "\\{").replace("}", "\\}").replace("\n", " ")


def _hex_to_ass_bgr(hex_color: str) -> str:
    h = hex_color.lstrip("#")
    if len(h) != 6:
        h = "C8FF00"
    r, g, b = h[0:2], h[2:4], h[4:6]
    return f"&H00{b}{g}{r}&"


def _parse_resolution(res_str: str) -> Tuple[int, int]:
    try:
        parts = res_str.lower().split("x")
        if len(parts) == 2:
            w, h = int(parts[0]), int(parts[1])
            if 360 <= w <= 3840 and 360 <= h <= 3840:
                return w, h
    except Exception:
        pass
    return 1080, 1920


def build_kinetic_ass_subtitles(
    word_timings: List[Dict[str, Any]],
    language: str,
    accent_hex: str,
    out_path: Path,
    play_res: Tuple[int, int] = (1080, 1920),
    words_per_chunk: int = 4,
    font_size: int = 62,
    position: str = "bottom",
) -> Path:
    """Creates styled ASS subtitle file with active-word neon highlight using OS-appropriate fonts."""
    if os.name == "nt":
        font_name = "Nirmala UI" if language == "bn" else "Segoe UI"
    else:
        font_name = "Noto Sans Bengali" if language == "bn" else "DejaVu Sans"
    accent_bgr = _hex_to_ass_bgr(accent_hex)
    w, h = play_res

    # Alignment: 2 = bottom-center, 5 = middle-center, 8 = top-center
    if position == "center":
        alignment, margin_v = 5, 60
    elif position == "top":
        alignment, margin_v = 8, int(h * 0.14)
    else:
        alignment, margin_v = 2, int(h * 0.145)

    scaled_font = max(28, int(font_size * (w / 1080.0)))

    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {w}
PlayResY: {h}
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,{font_name},{scaled_font},&H00FFFFFF&,{accent_bgr},&H000A0D14&,&H900A0D14&,1,0,0,0,100,100,0,0,1,5,2,{alignment},60,60,{margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines = [header]
    chunk_size = max(2, min(7, words_per_chunk))
    for i in range(0, len(word_timings), chunk_size):
        chunk = word_timings[i : i + chunk_size]
        if not chunk:
            continue
        for active_idx, active_word in enumerate(chunk):
            start = active_word["start"]
            end = active_word["end"]
            if active_idx + 1 < len(chunk):
                end = max(end, chunk[active_idx + 1]["start"])
            if end <= start:
                end = start + 0.12

            parts = []
            for j, wd in enumerate(chunk):
                safe = _escape_ass(wd["word"])
                if j == active_idx:
                    parts.append(f"{{\\c{accent_bgr}\\fscx110\\fscy110}}{safe}{{\\r}}")
                else:
                    parts.append(f"{{\\c&H00D8E2F0&}}{safe}")
            line_text = " ".join(parts)
            lines.append(f"Dialogue: 0,{_ass_time(start)},{_ass_time(end)},Default,,0,0,0,,{line_text}\n")

    out_path.write_text("".join(lines), encoding="utf-8")
    return out_path


def compose_vertical_reel(
    scene_items: List[Dict[str, Any]],
    word_timings: List[Dict[str, Any]],
    language: str,
    accent_hex: str,
    work_dir: Path,
    final_video_path: Path,
    final_audio_path: Path,
    settings: Optional[Dict[str, str]] = None,
) -> float:
    """Renders individual scene clips using dynamic user settings (resolution, FPS, CRF, motion & captions)."""
    cfg = settings or {}
    out_w, out_h = _parse_resolution(cfg.get("video_resolution", "1080x1920"))
    fps = max(24, min(60, int(cfg.get("video_fps") or 30)))
    crf = max(16, min(30, int(cfg.get("video_crf") or 21)))
    ken_burns = cfg.get("ken_burns_motion", "true").lower() == "true"
    caption_enabled = cfg.get("caption_enabled", "true").lower() == "true"
    words_per_chunk = max(2, min(7, int(cfg.get("caption_words_per_chunk") or 4)))
    caption_font_size = max(32, min(90, int(cfg.get("caption_font_size") or 62)))
    caption_position = cfg.get("caption_position", "bottom")

    clip_paths: List[Path] = []
    audio_list_path = work_dir / "audio_list.txt"
    video_list_path = work_dir / "video_list.txt"

    # 1. Concatenate all scene audio tracks cleanly
    with open(audio_list_path, "w", encoding="utf-8") as af:
        for item in scene_items:
            p = str(Path(item["audio_path"]).resolve()).replace("\\", "/")
            af.write(f"file '{p}'\n")

    raw_voice_path = work_dir / "voice_only.m4a"
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(audio_list_path),
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            str(raw_voice_path),
        ],
        capture_output=True,
        check=True,
    )

    est_duration = sum(max(1.2, float(it["duration"])) for it in scene_items)
    bgm_mood = cfg.get("bgm_mood_override") or cfg.get("bgm_default_mood", "tech_pulse")
    bgm_volume = float(cfg.get("bgm_volume_override") or cfg.get("bgm_volume") or 0.14)
    bgm_auto_duck = cfg.get("bgm_auto_duck", "true").lower() == "true"

    if bgm_mood and bgm_mood != "none":
        mixed = mix_voice_with_bgm(
            voice_path=raw_voice_path,
            out_audio_path=final_audio_path,
            duration_sec=est_duration,
            mood=bgm_mood,
            bgm_volume=bgm_volume,
            auto_duck=bgm_auto_duck,
        )
        if mixed != final_audio_path:
            final_audio_path.write_bytes(raw_voice_path.read_bytes())
    else:
        final_audio_path.write_bytes(raw_voice_path.read_bytes())

    # 2. Render each scene image with optional Ken Burns zoom motion
    total_duration = 0.0
    overscan_w = int(round(out_w * 1.11))
    overscan_h = int(round(out_h * 1.11))
    for idx, item in enumerate(scene_items):
        dur = max(1.2, float(item["duration"]))
        total_duration += dur
        frames = max(fps, int(round(dur * fps)))
        clip_path = work_dir / f"scene_clip_{idx + 1}.mp4"
        if ken_burns:
            # Vary dynamic camera choreography per scene so every clip feels alive & professionally edited!
            mode_idx = idx % 4
            if mode_idx == 0:
                # Subtle punch-in zoom centered
                zoom_expr = "min(zoom+0.00055,1.07)"
                x_expr = "iw/2-(iw/zoom/2)"
                y_expr = "ih/2-(ih/zoom/2)"
            elif mode_idx == 1:
                # Gentle smooth pan left -> right at slight zoom
                zoom_expr = "1.06"
                x_expr = f"min(iw-iw/zoom,(on/{max(1, frames)})*(iw-iw/zoom))"
                y_expr = "ih/2-(ih/zoom/2)"
            elif mode_idx == 2:
                # Smooth zoom-out reveal
                zoom_expr = "if(lte(zoom,1.0),1.07,max(1.002,zoom-0.0005))"
                x_expr = "iw/2-(iw/zoom/2)"
                y_expr = "ih/2-(ih/zoom/2)"
            else:
                # Gentle smooth pan right -> left
                zoom_expr = "1.06"
                x_expr = f"max(0,(1-on/{max(1, frames)})*(iw-iw/zoom))"
                y_expr = "ih/2-(ih/zoom/2)"
            vf = (
                f"scale={overscan_w}:{overscan_h}:force_original_aspect_ratio=increase,crop={overscan_w}:{overscan_h},"
                f"zoompan=z='{zoom_expr}':d={frames}:x='{x_expr}':y='{y_expr}':s={out_w}x{out_h}:fps={fps},"
                f"format=yuv420p"
            )
        else:
            vf = (
                f"scale={out_w}:{out_h}:force_original_aspect_ratio=increase,crop={out_w}:{out_h},"
                f"fps={fps},format=yuv420p"
            )
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-loop",
                "1",
                "-i",
                str(item["frame_path"]),
                "-vf",
                vf,
                "-t",
                f"{dur:.3f}",
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-pix_fmt",
                "yuv420p",
                str(clip_path),
            ],
            capture_output=True,
            check=True,
        )
        clip_paths.append(clip_path)

    # 3. Concat scene video clips
    with open(video_list_path, "w", encoding="utf-8") as vf_file:
        for cp in clip_paths:
            p = str(cp.resolve()).replace("\\", "/")
            vf_file.write(f"file '{p}'\n")

    raw_video_path = work_dir / "raw_concat.mp4"
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(video_list_path),
            "-c",
            "copy",
            str(raw_video_path),
        ],
        capture_output=True,
        check=True,
    )

    # 4. Optionally burn kinetic ASS subtitles onto final MP4 with audio
    cmd = ["ffmpeg", "-y", "-i", str(raw_video_path), "-i", str(final_audio_path)]
    if caption_enabled and word_timings:
        ass_path = work_dir / "captions.ass"
        build_kinetic_ass_subtitles(
            word_timings=word_timings,
            language=language,
            accent_hex=accent_hex,
            out_path=ass_path,
            play_res=(out_w, out_h),
            words_per_chunk=words_per_chunk,
            font_size=caption_font_size,
            position=caption_position,
        )
        ass_escaped = str(ass_path.resolve()).replace("\\", "/").replace(":", "\\:")
        cmd.extend(["-vf", f"ass='{ass_escaped}'"])

    cmd.extend(
        [
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            str(crf),
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-movflags",
            "+faststart",
            "-shortest",
            str(final_video_path),
        ]
    )
    subprocess.run(cmd, capture_output=True, check=True)
    return round(total_duration, 2)

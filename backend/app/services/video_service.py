from __future__ import annotations

import subprocess
from pathlib import Path
from typing import Any, Dict, List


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


def build_kinetic_ass_subtitles(
    word_timings: List[Dict[str, Any]],
    language: str,
    accent_hex: str,
    out_path: Path,
) -> Path:
    """Creates styled ASS subtitle file with active-word neon highlight in chunks of 4 words."""
    font_name = "Nirmala UI" if language == "bn" else "Segoe UI"
    accent_bgr = _hex_to_ass_bgr(accent_hex)

    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,{font_name},62,&H00FFFFFF&,{accent_bgr},&H000A0D14&,&H900A0D14&,1,0,0,0,100,100,0,0,1,5,2,2,70,70,280,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines = [header]
    chunk_size = 4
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
            for j, w in enumerate(chunk):
                safe = _escape_ass(w["word"])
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
) -> float:
    """Renders individual scene clips with smooth motion, concatenates audio & video, burns ASS captions."""
    fps = 30
    clip_paths: List[Path] = []
    audio_list_path = work_dir / "audio_list.txt"
    video_list_path = work_dir / "video_list.txt"

    # 1. Concatenate all scene audio tracks cleanly
    with open(audio_list_path, "w", encoding="utf-8") as af:
        for item in scene_items:
            p = str(Path(item["audio_path"]).resolve()).replace("\\", "/")
            af.write(f"file '{p}'\n")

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
            str(final_audio_path),
        ],
        capture_output=True,
        check=True,
    )

    # 2. Render each scene image with subtle Ken Burns zoom motion
    total_duration = 0.0
    for idx, item in enumerate(scene_items):
        dur = max(1.2, float(item["duration"]))
        total_duration += dur
        frames = max(36, int(round(dur * fps)))
        clip_path = work_dir / f"scene_clip_{idx + 1}.mp4"
        zoom_expr = "min(zoom+0.0005,1.06)" if idx % 2 == 0 else "if(lte(zoom,1.0),1.05,max(1.001,zoom-0.0004))"
        vf = (
            f"scale=1200:2134:force_original_aspect_ratio=increase,crop=1200:2134,"
            f"zoompan=z='{zoom_expr}':d={frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps={fps},"
            f"format=yuv420p"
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

    # 4. Build kinetic ASS subtitles and burn onto final MP4 with audio
    ass_path = work_dir / "captions.ass"
    build_kinetic_ass_subtitles(word_timings, language, accent_hex, ass_path)

    # Windows FFmpeg ass filter path escaping (forward slashes + escaped colon)
    ass_escaped = str(ass_path.resolve()).replace("\\", "/").replace(":", "\\:")

    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(raw_video_path),
            "-i",
            str(final_audio_path),
            "-vf",
            f"ass='{ass_escaped}'",
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "21",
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
        ],
        capture_output=True,
        check=True,
    )
    return round(total_duration, 2)

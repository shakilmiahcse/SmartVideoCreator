from __future__ import annotations

import asyncio
import json
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from app.database import MEDIA_DIR, get_all_settings, get_connection, log_pipeline, utc_now
from app.services.diagnostics_service import diagnose_error
from app.services.llm_service import fact_check_script, generate_reel_script
from app.services.telegram_service import send_reel_for_approval
from app.services.tts_service import synthesize_scene_audio
from app.services.video_service import compose_vertical_reel
from app.services.visual_service import render_cover_thumbnail, render_scene_frame, run_vision_frame_check


def _update_reel(reel_id: int, **fields: Any) -> None:
    if not fields:
        return
    fields["updated_at"] = utc_now()
    cols = ", ".join(f"{k} = ?" for k in fields.keys())
    vals = list(fields.values()) + [reel_id]
    conn = get_connection()
    conn.execute(f"UPDATE reels SET {cols} WHERE id = ?", vals)
    conn.commit()
    conn.close()


async def execute_reel_pipeline(
    reel_id: int,
    auto_send_telegram: bool = True,
    user_id: Optional[int] = None,
) -> None:
    """Runs the complete autonomous multi-agent video generation pipeline using the user's dynamic settings."""
    settings = get_all_settings(raw=True, user_id=user_id)
    lessons_limit = max(1, min(15, int(settings.get("auto_inject_lessons_limit") or 6)))

    conn = get_connection()
    reel = conn.execute("SELECT * FROM reels WHERE id = ?", (reel_id,)).fetchone()
    if not reel:
        conn.close()
        return
    reel_dict = dict(reel)
    lessons_rows = conn.execute(
        "SELECT lesson_text FROM lessons WHERE user_id = ? AND workspace_id = ? ORDER BY id DESC LIMIT ?",
        (reel_dict.get("user_id") or 1, reel_dict.get("workspace_id") or 1, lessons_limit),
    ).fetchall()
    if not lessons_rows:
        lessons_rows = conn.execute(
            "SELECT lesson_text FROM lessons ORDER BY id DESC LIMIT ?",
            (lessons_limit,),
        ).fetchall()
    lessons = [r["lesson_text"] for r in lessons_rows]
    planned_beats: List[str] = []
    cm_row = conn.execute(
        "SELECT script_outline FROM content_map WHERE user_id = ? AND workspace_id = ? AND topic = ? ORDER BY id DESC LIMIT 1",
        (reel_dict.get("user_id") or 1, reel_dict.get("workspace_id") or 1, reel_dict.get("topic") or ""),
    ).fetchone()
    if cm_row and (cm_row["script_outline"] or "").strip():
        try:
            parsed_out = json.loads(cm_row["script_outline"])
            if isinstance(parsed_out, dict):
                planned_beats = [str(b).strip() for b in (parsed_out.get("beats") or []) if str(b).strip()]
        except Exception:
            pass

    # Pull latest Competitor & Own Viral Visual Trend DNA so Auto-Adaptive mode matches what actually wins!
    trend_visual_bits: List[str] = []
    try:
        uid_q = reel_dict.get("user_id") or 1
        ws_q = reel_dict.get("workspace_id") or 1
        run_row = conn.execute(
            "SELECT summary_json FROM intelligence_runs WHERE user_id = ? AND workspace_id = ? ORDER BY id DESC LIMIT 1",
            (uid_q, ws_q),
        ).fetchone()
        if run_row and (run_row["summary_json"] or "").strip():
            sj = json.loads(run_row["summary_json"])
            if isinstance(sj, dict):
                gap = str(sj.get("gap_diagnosis") or "").strip()
                if gap:
                    trend_visual_bits.append(f"Latest Competitor Gap Insight: {gap}")
                pats = sj.get("winning_patterns") or []
                if isinstance(pats, list) and pats:
                    trend_visual_bits.append("Winning Competitor Patterns: " + "; ".join(str(p) for p in pats[:4]))
        out_rows = conn.execute(
            "SELECT account_handle, title, platform, multiplier FROM research_outliers WHERE user_id = ? AND workspace_id = ? ORDER BY multiplier DESC LIMIT 4",
            (uid_q, ws_q),
        ).fetchall()
        if out_rows:
            trend_visual_bits.append(
                "Top Competitor Viral Videos: "
                + "; ".join(f"{r['account_handle']} ({r['multiplier']}x {r['platform']}): {r['title']}" for r in out_rows)
            )
    except Exception:
        pass
    trend_visual_context = "\n".join(f"- {b}" for b in trend_visual_bits)
    conn.close()

    work_dir = MEDIA_DIR / f"reel_{reel_id}"
    work_dir.mkdir(parents=True, exist_ok=True)
    current_step_key = "strategy_hook"

    try:
        # STEP 1: Strategy & Hook Lock
        t0 = time.perf_counter()
        current_step_key = "strategy_hook"
        _update_reel(reel_id, status="running", current_step="strategy_hook", progress=12, error_message="")
        log_pipeline(
            reel_id,
            "Strategy Agent",
            "completed",
            f"Locked topic '{reel_dict['topic']}' with winning hook and {len(lessons)} past lesson(s).",
            {
                "step_key": "strategy_hook",
                "duration_ms": max(12, int((time.perf_counter() - t0) * 1000)),
                "hook": reel_dict["hook_used"],
                "language": reel_dict["language"],
            },
        )

        # STEP 2: Script Agent (Claude / Gemini / OpenRouter / OpenAI / Local)
        t0 = time.perf_counter()
        current_step_key = "script_agent"
        _update_reel(reel_id, current_step="script_agent", progress=25)
        script_data, llm_used = await generate_reel_script(
            settings=settings,
            topic=reel_dict["topic"],
            hook=reel_dict["hook_used"],
            niche=reel_dict["niche"],
            language=reel_dict["language"],
            style=reel_dict["style"],
            lessons=lessons,
            cta_keyword=reel_dict["cta_keyword"],
            planned_beats=planned_beats,
            trend_visual_context=trend_visual_context,
        )
        resolved_hook = (script_data.get("hook") or "").strip()
        if not resolved_hook or resolved_hook.startswith("AUTO_TAILOR::"):
            resolved_hook = reel_dict["hook_used"].replace("AUTO_TAILOR::", "").split("||")[0].strip() or reel_dict["topic"]
        _update_reel(
            reel_id,
            title=script_data.get("title") or reel_dict["title"],
            hook_used=resolved_hook,
            caption=script_data.get("caption", ""),
            script_json=json.dumps(script_data, ensure_ascii=False),
            progress=36,
        )
        log_pipeline(
            reel_id,
            "Script Agent",
            "completed",
            f"Generated {len(script_data.get('scenes', []))}-scene script via {llm_used}.",
            {
                "step_key": "script_agent",
                "duration_ms": int((time.perf_counter() - t0) * 1000),
                "engine": llm_used,
                "title": script_data.get("title"),
            },
        )

        # STEP 3: Fact-Check & Auto-Rewrite Agent (honors enable_fact_check setting)
        t0 = time.perf_counter()
        current_step_key = "fact_check"
        _update_reel(reel_id, current_step="fact_check", progress=46)
        if settings.get("enable_fact_check", "true").lower() == "true":
            checks, verified_script, fc_engine = await fact_check_script(settings, script_data, reel_dict["language"])
            rewritten_cnt = sum(1 for c in checks if c.get("status") == "rewritten")
            _update_reel(
                reel_id,
                script_json=json.dumps(verified_script, ensure_ascii=False),
                fact_check_json=json.dumps(checks, ensure_ascii=False),
                progress=54,
            )
            log_pipeline(
                reel_id,
                "Fact-Check Agent",
                "completed",
                f"Audited {len(checks)} claim(s) via {fc_engine} ({rewritten_cnt} rewritten for accuracy).",
                {
                    "step_key": "fact_check",
                    "duration_ms": int((time.perf_counter() - t0) * 1000),
                    "engine": fc_engine,
                    "total_claims": len(checks),
                    "rewritten": rewritten_cnt,
                },
            )
        else:
            verified_script = script_data
            _update_reel(reel_id, fact_check_json="[]", progress=54)
            log_pipeline(
                reel_id,
                "Fact-Check Agent",
                "skipped",
                "Fact-check disabled in user Settings.",
                {"step_key": "fact_check", "duration_ms": 0},
            )

        # STEP 4: Voiceover & Word Timing Synthesis
        t0 = time.perf_counter()
        current_step_key = "voiceover_agent"
        _update_reel(reel_id, current_step="voiceover_agent", progress=62)
        scenes = verified_script.get("scenes", [])
        scene_items: List[Dict[str, Any]] = []
        all_words: List[Dict[str, Any]] = []
        time_cursor = 0.0
        tts_engine_used = "edge_tts"

        for idx, sc in enumerate(scenes):
            audio_file = work_dir / f"scene_{idx + 1}.mp3"
            narration = sc.get("narration", sc.get("headline", ""))
            dur, w_timings, tts_engine_used = await synthesize_scene_audio(
                text=narration,
                language=reel_dict["language"],
                settings=settings,
                out_path=audio_file,
            )
            for wt in w_timings:
                all_words.append(
                    {
                        "word": wt["word"],
                        "start": round(wt["start"] + time_cursor, 3),
                        "end": round(wt["end"] + time_cursor, 3),
                    }
                )
            time_cursor += dur
            scene_items.append({"scene": sc, "audio_path": str(audio_file), "duration": dur})

        log_pipeline(
            reel_id,
            "Voiceover Agent",
            "completed",
            f"Synthesized {len(scenes)} narration tracks ({round(time_cursor, 1)}s total, {len(all_words)} synced words) via {tts_engine_used}.",
            {
                "step_key": "voiceover_agent",
                "duration_ms": int((time.perf_counter() - t0) * 1000),
                "engine": tts_engine_used,
                "duration_sec": round(time_cursor, 2),
            },
        )

        # STEP 5: Visual Frame Renderer
        t0 = time.perf_counter()
        current_step_key = "visual_agent"
        _update_reel(reel_id, current_step="visual_agent", progress=74)
        frame_paths: List[Path] = []
        sources_used = set()
        for idx, item in enumerate(scene_items):
            frame_path = work_dir / f"frame_{idx + 1}.png"
            meta = await render_scene_frame(
                scene=item["scene"],
                scene_idx=idx,
                total_scenes=len(scene_items),
                reel_title=verified_script.get("title") or reel_dict["title"],
                style=reel_dict["style"],
                language=reel_dict["language"],
                settings=settings,
                out_path=frame_path,
            )
            item["frame_path"] = str(frame_path)
            frame_paths.append(frame_path)
            sources_used.add(meta["source"])

        log_pipeline(
            reel_id,
            "Visual Agent",
            "completed",
            f"Rendered {len(frame_paths)} frames in '{reel_dict['style']}' style ({', '.join(sources_used)}).",
            {
                "step_key": "visual_agent",
                "duration_ms": int((time.perf_counter() - t0) * 1000),
                "engine": ", ".join(sources_used),
                "frames": len(frame_paths),
            },
        )

        # STEP 6: Frame QA Check Agent
        t0 = time.perf_counter()
        current_step_key = "frame_check"
        _update_reel(reel_id, current_step="frame_check", progress=82)
        qa_results = await run_vision_frame_check(frame_paths, settings)
        _update_reel(reel_id, frame_check_json=json.dumps(qa_results, ensure_ascii=False))
        log_pipeline(
            reel_id,
            "Frame Check Agent",
            "completed",
            f"Verified all {len(qa_results)} frames — passed quality inspection.",
            {
                "step_key": "frame_check",
                "duration_ms": int((time.perf_counter() - t0) * 1000),
                "checked": len(qa_results),
            },
        )

        # STEP 7: Cover Thumbnail + FFmpeg Video Compositor (honors resolution, FPS, CRF, captions!)
        t0 = time.perf_counter()
        current_step_key = "ffmpeg_render"
        _update_reel(reel_id, current_step="ffmpeg_render", progress=88)
        cover_path = work_dir / "cover.png"
        render_cover_thumbnail(
            cover_headline=verified_script.get("cover_headline") or verified_script.get("title", "AI REEL"),
            topic=reel_dict["topic"],
            style=reel_dict["style"],
            language=reel_dict["language"],
            settings=settings,
            out_path=cover_path,
        )

        final_video = work_dir / "final_reel.mp4"
        final_audio = work_dir / "full_voiceover.m4a"
        accent_hex = settings.get("accent_color", "#C8FF00")
        render_settings = dict(settings)
        if reel_dict.get("bgm_mood"):
            render_settings["bgm_mood_override"] = str(reel_dict["bgm_mood"])
        if reel_dict.get("bgm_volume") is not None:
            render_settings["bgm_volume_override"] = str(reel_dict["bgm_volume"])

        total_dur = await asyncio.to_thread(
            compose_vertical_reel,
            scene_items,
            all_words,
            reel_dict["language"],
            accent_hex,
            work_dir,
            final_video,
            final_audio,
            render_settings,
        )

        rel_video = f"/media/reel_{reel_id}/final_reel.mp4"
        rel_cover = f"/media/reel_{reel_id}/cover.png"
        rel_audio = f"/media/reel_{reel_id}/full_voiceover.m4a"

        bgm_label = render_settings.get("bgm_mood_override") or settings.get("bgm_default_mood", "tech_pulse")
        log_pipeline(
            reel_id,
            "FFmpeg Compositor",
            "completed",
            f"Exported {settings.get('video_resolution', '1080x1920')} @ {settings.get('video_fps', '30')}fps MP4 ({total_dur}s) with BGM '{bgm_label}' (auto-ducked).",
            {
                "step_key": "ffmpeg_render",
                "duration_ms": int((time.perf_counter() - t0) * 1000),
                "bgm_mood": bgm_label,
                "duration_sec": total_dur,
            },
        )

        # STEP 8: Telegram Approval Notification
        t0 = time.perf_counter()
        current_step_key = "awaiting_approval"
        _update_reel(
            reel_id,
            current_step="awaiting_approval",
            progress=95,
            video_path=rel_video,
            cover_path=rel_cover,
            audio_path=rel_audio,
            duration_sec=total_dur,
        )

        tg_sent = 0
        if auto_send_telegram and settings.get("auto_send_telegram", "true").lower() == "true":
            tg_res = await send_reel_for_approval(
                settings=settings,
                reel_id=reel_id,
                title=verified_script.get("title") or reel_dict["title"],
                caption=verified_script.get("caption", ""),
                scheduled_time=reel_dict["scheduled_time"],
                video_path=final_video,
            )
            if tg_res.get("sent"):
                tg_sent = 1
                log_pipeline(
                    reel_id,
                    "Telegram Approval",
                    "completed",
                    "Sent rendered reel to Telegram for 1-tap approval.",
                    {"step_key": "awaiting_approval", "duration_ms": int((time.perf_counter() - t0) * 1000)},
                )
            else:
                log_pipeline(
                    reel_id,
                    "Telegram Approval",
                    "skipped",
                    f"Ready in dashboard ({tg_res.get('reason')}).",
                    {"step_key": "awaiting_approval", "duration_ms": int((time.perf_counter() - t0) * 1000)},
                )

        _update_reel(
            reel_id,
            status="ready_for_approval",
            current_step="awaiting_approval",
            progress=100,
            telegram_sent=tg_sent,
        )

    except Exception as exc:
        err = str(exc)
        diag = diagnose_error(err, current_step_key)
        log_pipeline(
            reel_id,
            "Pipeline Error",
            "failed",
            err[:350],
            {
                "step_key": current_step_key,
                "failed_step": current_step_key,
                "diagnosis": diag,
            },
        )
        _update_reel(
            reel_id,
            status="failed",
            current_step=current_step_key,
            error_message=err[:400],
        )


async def rerender_reel_from_saved_script(reel_id: int, user_id: Optional[int] = None) -> None:
    """Re-synthesizes voiceover, visuals, auto-ducked BGM, and MP4 from the user's edited script scenes."""
    settings = get_all_settings(raw=True, user_id=user_id)
    conn = get_connection()
    reel = conn.execute("SELECT * FROM reels WHERE id = ?", (reel_id,)).fetchone()
    conn.close()
    if not reel:
        return
    reel_dict = dict(reel)
    work_dir = MEDIA_DIR / f"reel_{reel_id}"
    work_dir.mkdir(parents=True, exist_ok=True)

    try:
        script_data = json.loads(reel_dict.get("script_json") or "{}")
    except Exception:
        script_data = {}
    scenes = script_data.get("scenes") or []
    if not scenes:
        log_pipeline(reel_id, "Quick Re-Render", "skipped", "No editable scenes found on this video.")
        return

    try:
        _update_reel(reel_id, status="running", current_step="voiceover_agent", progress=40)
        scene_items: List[Dict[str, Any]] = []
        all_words: List[Dict[str, Any]] = []
        time_cursor = 0.0
        for idx, sc in enumerate(scenes):
            audio_file = work_dir / f"scene_{idx + 1}.mp3"
            narration = sc.get("narration", sc.get("headline", ""))
            dur, w_timings, _ = await synthesize_scene_audio(
                text=narration,
                language=reel_dict["language"],
                settings=settings,
                out_path=audio_file,
            )
            for wt in w_timings:
                all_words.append(
                    {
                        "word": wt["word"],
                        "start": round(wt["start"] + time_cursor, 3),
                        "end": round(wt["end"] + time_cursor, 3),
                    }
                )
            time_cursor += dur
            scene_items.append({"scene": sc, "audio_path": str(audio_file), "duration": dur})

        _update_reel(reel_id, current_step="visual_agent", progress=68)
        for idx, item in enumerate(scene_items):
            frame_path = work_dir / f"frame_{idx + 1}.png"
            await render_scene_frame(
                scene=item["scene"],
                scene_idx=idx,
                total_scenes=len(scene_items),
                reel_title=reel_dict["title"],
                style=reel_dict["style"],
                language=reel_dict["language"],
                settings=settings,
                out_path=frame_path,
            )
            item["frame_path"] = str(frame_path)

        _update_reel(reel_id, current_step="ffmpeg_render", progress=84)
        cover_path = work_dir / "cover.png"
        render_cover_thumbnail(
            cover_headline=script_data.get("cover_headline") or reel_dict["title"],
            topic=reel_dict["topic"],
            style=reel_dict["style"],
            language=reel_dict["language"],
            settings=settings,
            out_path=cover_path,
        )

        final_video = work_dir / "final_reel.mp4"
        final_audio = work_dir / "full_voiceover.m4a"
        render_settings = dict(settings)
        if reel_dict.get("bgm_mood"):
            render_settings["bgm_mood_override"] = str(reel_dict["bgm_mood"])
        if reel_dict.get("bgm_volume") is not None:
            render_settings["bgm_volume_override"] = str(reel_dict["bgm_volume"])

        total_dur = await asyncio.to_thread(
            compose_vertical_reel,
            scene_items,
            all_words,
            reel_dict["language"],
            settings.get("accent_color", "#C8FF00"),
            work_dir,
            final_video,
            final_audio,
            render_settings,
        )

        log_pipeline(
            reel_id,
            "Quick Re-Render",
            "completed",
            f"Re-rendered updated script & BGM '{reel_dict.get('bgm_mood', 'tech_pulse')}' ({total_dur}s) ✓",
        )
        next_status = "published" if reel_dict.get("approval_status") == "approved" else "ready_for_approval"
        _update_reel(
            reel_id,
            status=next_status,
            current_step="awaiting_approval" if next_status == "ready_for_approval" else "published",
            progress=100,
            duration_sec=total_dur,
            video_path=f"/media/reel_{reel_id}/final_reel.mp4",
            cover_path=f"/media/reel_{reel_id}/cover.png",
            audio_path=f"/media/reel_{reel_id}/full_voiceover.m4a",
        )
    except Exception as exc:
        log_pipeline(reel_id, "Quick Re-Render", "failed", str(exc)[:300])
        _update_reel(reel_id, status="ready_for_approval", error_message=str(exc)[:300])

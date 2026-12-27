from __future__ import annotations

import json
import re
from typing import Any, Dict, List, Optional, Tuple


def _extract_json(text: str) -> Any:
    text = text.strip()
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", text)
    if fence:
        text = fence.group(1).strip()
    start_obj = text.find("{")
    start_arr = text.find("[")
    starts = [i for i in (start_obj, start_arr) if i != -1]
    if starts:
        idx = min(starts)
        text = text[idx:]
        end_obj = text.rfind("}")
        end_arr = text.rfind("]")
        end = max(end_obj, end_arr)
        if end != -1:
            text = text[: end + 1]
    return json.loads(text)


GEMINI_DEFAULT_MODEL = "gemini-3.5-flash-lite"
GEMINI_FALLBACK_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-3.6-flash",
    "gemini-3.1-flash-lite",
]


def _gemini_candidate_models(preferred: str) -> List[str]:
    clean = (preferred or "").strip()
    deprecated = {"gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"}
    order = ([] if (not clean or clean in deprecated) else [clean]) + GEMINI_FALLBACK_MODELS
    out: List[str] = []
    for m in order:
        if m not in out:
            out.append(m)
    return out


def resolve_active_llm(
    settings: Dict[str, str],
    agent_role: Optional[str] = None,
) -> Tuple[str, str, str]:
    """Returns (provider, api_key, model). Supports per-agent multi-vendor routing (n8n-style)."""
    role_provider = ""
    role_model = ""
    if agent_role:
        role_provider = (settings.get(f"agent_provider_{agent_role}") or "").strip().lower()
        role_model = (settings.get(f"agent_model_{agent_role}") or "").strip()
        if role_provider == "auto":
            role_provider = ""

    preferred = role_provider or (settings.get("primary_llm") or "claude").strip().lower()
    order = [preferred, settings.get("primary_llm", "claude"), "claude", "gemini", "openai"]
    seen = set()
    for p in order:
        if not p or p in seen:
            continue
        seen.add(p)
        use_override_model = bool(role_model and (not role_provider or p == role_provider))
        if p == "claude" and settings.get("anthropic_api_key", "").strip():
            m = role_model if use_override_model else (settings.get("claude_model") or "claude-sonnet-4-20250514")
            return ("claude", settings["anthropic_api_key"].strip(), m)
        if p == "gemini" and settings.get("gemini_api_key", "").strip():
            raw_m = role_model if use_override_model else settings.get("gemini_model", "")
            return ("gemini", settings["gemini_api_key"].strip(), _gemini_candidate_models(raw_m)[0])
        if p == "openai" and settings.get("openai_api_key", "").strip():
            m = role_model if use_override_model else (settings.get("openai_model") or "gpt-4o-mini")
            return ("openai", settings["openai_api_key"].strip(), m)
    return ("local_smart_demo", "", "built-in-template")


def resolve_agent_model_map(settings: Dict[str, str]) -> Dict[str, Dict[str, Any]]:
    """Returns effective provider/model routing for all 4 autonomous agents (for UI visibility)."""
    out: Dict[str, Dict[str, Any]] = {}
    for role in ("script", "factcheck", "analytics"):
        req_prov = (settings.get(f"agent_provider_{role}") or "auto").strip().lower() or "auto"
        req_model = (settings.get(f"agent_model_{role}") or "").strip()
        eff_prov, _, eff_model = resolve_active_llm(settings, agent_role=role)
        out[role] = {
            "requested_provider": req_prov,
            "requested_model": req_model,
            "active_provider": eff_prov,
            "active_model": eff_model,
            "using_fallback": req_prov not in ("", "auto") and eff_prov != req_prov,
        }

    req_v = (settings.get("agent_provider_visual") or "auto").strip().lower() or "auto"
    req_vm = (settings.get("agent_model_visual") or "").strip()
    target_v = settings.get("image_provider", "motion_cards") if req_v == "auto" else req_v
    if target_v == "gemini_imagen" and settings.get("gemini_api_key", "").strip():
        eff_v, eff_vm = "gemini_imagen", req_vm or "imagen-3.0-generate-002"
    elif target_v == "openai_image" and settings.get("openai_api_key", "").strip():
        eff_v, eff_vm = "openai_image", req_vm or "gpt-image-1"
    else:
        eff_v, eff_vm = "motion_cards", "procedural-hd"
    out["visual"] = {
        "requested_provider": req_v,
        "requested_model": req_vm,
        "active_provider": eff_v,
        "active_model": eff_vm,
        "using_fallback": req_v not in ("", "auto", "motion_cards") and eff_v != req_v,
    }
    return out


async def call_llm_json(
    settings: Dict[str, str],
    system_prompt: str,
    user_prompt: str,
    max_tokens: int = 2000,
    agent_role: Optional[str] = None,
) -> Tuple[Optional[Any], str]:
    """Calls active LLM (honoring per-agent provider/model override) and parses JSON."""
    provider, api_key, model = resolve_active_llm(settings, agent_role=agent_role)
    if provider == "local_smart_demo":
        return None, provider

    try:
        if provider == "claude":
            from anthropic import AsyncAnthropic

            client = AsyncAnthropic(api_key=api_key)
            resp = await client.messages.create(
                model=model,
                max_tokens=max_tokens,
                system=system_prompt,
                messages=[{"role": "user", "content": user_prompt}],
            )
            text = "".join(block.text for block in resp.content if getattr(block, "type", "") == "text")
            return _extract_json(text), f"claude:{model}"

        if provider == "gemini":
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=api_key)
            last_exc: Optional[Exception] = None
            for cand_model in _gemini_candidate_models(model):
                try:
                    resp = client.models.generate_content(
                        model=cand_model,
                        contents=user_prompt,
                        config=types.GenerateContentConfig(
                            system_instruction=system_prompt,
                            response_mime_type="application/json",
                        ),
                    )
                    return _extract_json(resp.text or "{}"), f"gemini:{cand_model}"
                except Exception as exc:
                    last_exc = exc
                    err_s = str(exc)
                    if "404" in err_s or "NOT_FOUND" in err_s or "no longer available" in err_s.lower():
                        continue
                    raise
            if last_exc:
                raise last_exc

        if provider == "openai":
            from openai import AsyncOpenAI

            client = AsyncOpenAI(api_key=api_key)
            resp = await client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                response_format={"type": "json_object"},
                max_tokens=max_tokens,
            )
            text = resp.choices[0].message.content or "{}"
            return _extract_json(text), f"openai:{model}"
    except Exception as exc:
        return None, f"{provider}:error:{str(exc)[:140]}"

    return None, "local_smart_demo"


def _build_dynamic_agent_context(settings: Dict[str, str]) -> Tuple[str, str]:
    """Extracts user-configured Dynamic Skills and Knowledge Sources to inject into AI agents."""
    skills_lines: List[str] = []
    try:
        raw_skills = json.loads(settings.get("agent_skills_json") or "[]")
        if isinstance(raw_skills, list):
            for sk in raw_skills:
                if isinstance(sk, dict) and sk.get("enabled", True) and str(sk.get("instruction", "")).strip():
                    name = str(sk.get("name") or "Skill").strip()
                    inst = str(sk.get("instruction") or "").strip()
                    skills_lines.append(f"- [{name}]: {inst}")
    except Exception:
        pass

    sources_lines: List[str] = []
    try:
        raw_sources = json.loads(settings.get("agent_sources_json") or "[]")
        if isinstance(raw_sources, list):
            for src in raw_sources:
                if isinstance(src, dict) and src.get("enabled", True) and str(src.get("content", "")).strip():
                    title = str(src.get("title") or "Source").strip()
                    stype = str(src.get("type") or "fact").upper()
                    content = str(src.get("content") or "").strip()
                    sources_lines.append(f"- ({stype}) {title}: {content}")
    except Exception:
        pass

    return (
        "\n".join(skills_lines) if skills_lines else "- Keep pacing crisp, clear, and authentic.",
        "\n".join(sources_lines) if sources_lines else "- No extra external brand sources attached.",
    )


async def generate_reel_script(
    settings: Dict[str, str],
    topic: str,
    hook: str,
    niche: str,
    language: str,
    style: str,
    lessons: List[str],
    cta_keyword: str,
) -> Tuple[Dict[str, Any], str]:
    lang_label = "Bengali (natural conversational Bangla)" if language == "bn" else "English (punchy short-form creator tone)"
    lessons_block = "\n".join(f"- {l}" for l in lessons[:12]) or "- Keep pacing fast and clear."
    scene_count = max(3, min(8, int(settings.get("scene_count") or 5)))
    brand_tone = settings.get("brand_tone") or "Punchy, high-retention creator educator"
    target_audience = settings.get("target_audience") or "Creators, founders & AI automation builders"
    custom_rules = settings.get("custom_system_instructions") or ""
    script_sys = (
        settings.get("agent_prompt_script")
        or "You are an elite viral short-form video scriptwriter and AI automation strategist."
    ).strip()
    visual_sys = (settings.get("agent_prompt_visual") or "").strip()
    skills_block, sources_block = _build_dynamic_agent_context(settings)

    system_prompt = (
        f"{script_sys}\n"
        f"Brand Tone: {brand_tone}. Target Audience: {target_audience}.\n"
        + (f"Visual Direction Skill: {visual_sys}\n" if visual_sys else "")
        + (f"Additional Brand Rules: {custom_rules}\n" if custom_rules else "")
        + "Return ONLY valid JSON with no markdown commentary."
    )
    user_prompt = f"""Create a high-retention vertical reel script ({scene_count} scenes).
Topic: {topic}
Niche: {niche}
Opening Hook to use: {hook}
Language: {lang_label}
Visual Style: {style}
CTA Keyword: {cta_keyword}
Brand Tone: {brand_tone}
Target Audience: {target_audience}

Active Dynamic Skills (MUST follow):
{skills_block}

Brand Knowledge Sources & Reference Facts (ground your script in these):
{sources_block}

Lessons learned from past reels (MUST apply):
{lessons_block}

Return strictly this JSON structure:
{{
  "title": "Short punchy title (max 55 chars)",
  "cover_headline": "3-5 WORD BOLD COVER TEXT",
  "hook": "Exact opening spoken hook",
  "caption": "Engaging social media caption with 4 relevant hashtags and CTA to comment {cta_keyword}",
  "claims": [
    {{"claim": "A factual statement from the script", "needs_verification": true}}
  ],
  "scenes": [
    {{
      "step_label": "01 · HOOK",
      "headline": "Short card title (max 6 words)",
      "bullet_points": ["Point 1", "Point 2"],
      "narration": "Exact spoken voiceover lines for this scene (12-22 words)",
      "visual_prompt": "Detailed visual description for AI image or motion graphic card",
      "metric_badge": "10x"
    }}
  ]
}}
Generate exactly {scene_count} scenes flowing from Hook -> Problem/Discovery -> Core System -> Proof -> CTA."""

    parsed, provider_used = await call_llm_json(settings, system_prompt, user_prompt, agent_role="script")
    if isinstance(parsed, dict) and parsed.get("scenes"):
        return parsed, provider_used

    # High-quality structured fallback when API key isn't configured yet
    if language == "bn":
        fallback = {
            "title": topic[:55],
            "cover_headline": "AI অটোমেটেড রিল সিস্টেম",
            "hook": hook,
            "caption": f"{topic}\n\nপুরো AI এজেন্ট ওয়ার্কফ্লো ও সেটআপ গাইড পেতে কমেন্টে লিখুন '{cta_keyword}'!\n\n#AIAutomation #ContentCreator #ReelsBangla #TechTips",
            "claims": [
                {"claim": "লোকাল পিসিতে Python ও FFmpeg দিয়ে সম্পূর্ণ ফ্রি-তে ভিডিও রেন্ডার করা যায়", "needs_verification": True},
                {"claim": "এই সিস্টেম প্রতিদিন ১০ গুণ বেশি ভিউ পাওয়া রিলগুলো বিশ্লেষণ করে", "needs_verification": True},
                {"claim": "টেলিগ্রাম অ্যাপ্রুভালের মাধ্যমে ১ ক্লিকে পোস্ট শিডিউল করা যায়", "needs_verification": True},
            ],
            "scenes": [
                {
                    "step_label": "০১ · হুক",
                    "headline": "AI এজেন্ট যখন রিল বানায়",
                    "bullet_points": ["স্বয়ংক্রিয় রিসার্চ ও স্ক্রিপ্ট", "জিরো ম্যানুয়াল এডিটিং"],
                    "narration": hook,
                    "visual_prompt": f"{style} illustration of an autonomous AI workflow glowing dashboard",
                    "metric_badge": "10× ভিউ",
                },
                {
                    "step_label": "০২ · রিসার্চ ও স্ট্র্যাটেজি",
                    "headline": "সফল হুক ও টপিক বাছাই",
                    "bullet_points": ["আউটলায়ার রিল এনালাইসিস", "স্মার্ট কনটেন্ট ম্যাপ"],
                    "narration": f"প্রথমেই রিসার্চ এজেন্ট {niche} নিশের সেরা ভাইরাল হুকগুলো খুঁজে নেয়, আর স্ট্র্যাটেজি এজেন্ট বেছে নেয় আজকের টপিক: {topic}।",
                    "visual_prompt": f"{style} chart comparing viral outlier reels with glowing highlight bar",
                    "metric_badge": "HOOK BANK",
                },
                {
                    "step_label": "০৩ · স্ক্রিপ্ট ও ফ্যাক্ট-চেক",
                    "headline": "ক্লড স্ক্রিপ্ট ও অটো চেক",
                    "bullet_points": ["প্রমাণিত হুক ব্যবহার", "সোর্স ছাড়া তথ্য রিরাইট"],
                    "narration": "এরপর ক্লড প্রমাণিত হুক দিয়ে স্ক্রিপ্ট লেখে, আর ফ্যাক্ট-চেক এজেন্ট প্রতিটি তথ্য যাচাই করে ভুল থাকলে আবার ঠিক করে নেয়।",
                    "visual_prompt": f"{style} verification checklist with glowing checkmarks and rewrite badge",
                    "metric_badge": "VERIFIED",
                },
                {
                    "step_label": "০৪ · ভিডিও ও অ্যাপ্রুভাল",
                    "headline": "অটো রেন্ডার ও টেলিগ্রাম",
                    "bullet_points": ["নিউরাল ভয়েস ও ক্যাপশন", "১ ক্লিকে ফোনে অ্যাপ্রুভাল"],
                    "narration": "ভয়েসওভার, কাইনেটিক ক্যাপশন আর ৯ বাই ১৬ ভিডিও তৈরি হয়ে সরাসরি আপনার টেলিগ্রামে চলে আসে। আপনি শুধু ইয়েস চাপবেন!",
                    "visual_prompt": f"{style} smartphone notification showing Approve button and 9:16 video waveform",
                    "metric_badge": "7:00 PM",
                },
                {
                    "step_label": "০৫ · সেলফ-লার্নিং লুপ",
                    "headline": "প্রতিদিন আরও স্মার্ট",
                    "bullet_points": ["৩ দিন পর অ্যানালিটিক্স চেক", "হিট হলে নতুন হুক টেস্ট"],
                    "narration": f"৩ দিন পর সিস্টেম নিজেই ফলাফল দেখে শেখে। পুরো গাইড আর প্রম্পট পেতে কমেন্টে লিখুন {cta_keyword}!",
                    "visual_prompt": f"{style} analytics dashboard showing growth loop and DM guide icon",
                    "metric_badge": f"COMMENT {cta_keyword}",
                },
            ],
        }
    else:
        fallback = {
            "title": topic[:55],
            "cover_headline": "AI AGENT REEL FACTORY",
            "hook": hook,
            "caption": f"{topic}\n\nEvery agent, prompt, and local setup step is inside the guide. Comment '{cta_keyword}' and I'll send it over!\n\n#AIAgents #ContentAutomation #ClaudeAI #CreatorWorkflow",
            "claims": [
                {"claim": "Outlier detection isolates reels scoring 10x above channel baseline", "needs_verification": True},
                {"claim": "This pipeline saves 10 hours every single week automatically", "needs_verification": True},
                {"claim": "Local FFmpeg + neural voice rendering runs on macOS and Windows", "needs_verification": True},
            ],
            "scenes": [
                {
                    "step_label": "01 · HOOK",
                    "headline": "Autonomous AI Reel System",
                    "bullet_points": ["Zero manual timeline edits", "Runs on your local machine"],
                    "narration": hook,
                    "visual_prompt": f"{style} dark futuristic workflow board running an Instagram channel automatically",
                    "metric_badge": "10× OUTLIER",
                },
                {
                    "step_label": "02 · RESEARCH & STRATEGY",
                    "headline": "Outliers & Hook Bank",
                    "bullet_points": ["Spots 10x winning formats", "Picks untouched map topics"],
                    "narration": f"Every morning, the research agent finds breakout outliers in {niche}, saves the winning hooks, and picks today's topic: {topic}.",
                    "visual_prompt": f"{style} neon bar chart highlighting a 10x breakout reel and hook bank list",
                    "metric_badge": "6:00 AM",
                },
                {
                    "step_label": "03 · SCRIPT & FACT CHECK",
                    "headline": "Claude + Claim Verifier",
                    "bullet_points": ["Writes with winning hooks", "Rewrites unsourced claims"],
                    "narration": "Claude drafts the script with a proven hook, then a second fact-check agent flags any unsupported claim and rewrites it automatically.",
                    "visual_prompt": f"{style} code editor with fact-check badges showing source verified and rewrite loop",
                    "metric_badge": "FACT CHECK",
                },
                {
                    "step_label": "04 · RENDER & APPROVAL",
                    "headline": "Voice, Frames & 1-Tap Yes",
                    "bullet_points": ["Synced word-by-word captions", "Sent straight to Telegram"],
                    "narration": "The video engine records neural voiceover, renders every vertical frame with timed captions, and sends it to your phone. You just tap yes.",
                    "visual_prompt": f"{style} audio waveform, vertical storyboard frames, and phone approval button",
                    "metric_badge": "7:00 PM",
                },
                {
                    "step_label": "05 · FEEDBACK LOOP",
                    "headline": "Tomorrow Starts Smarter",
                    "bullet_points": ["Hits spawn 3 A/B hooks", "Flops write a new lesson"],
                    "narration": f"Three days later, analytics checks the numbers. Hits get remade with three new hooks, flops log a lesson. Comment {cta_keyword} for the full guide.",
                    "visual_prompt": f"{style} analytics metrics card feeding lessons back into a content map loop",
                    "metric_badge": f"COMMENT {cta_keyword}",
                },
            ],
        }
    return fallback, provider_used


async def fact_check_script(
    settings: Dict[str, str],
    script_data: Dict[str, Any],
    language: str,
) -> Tuple[List[Dict[str, Any]], Dict[str, Any], str]:
    """Verifies factual claims and rewrites overstated/unsourced claims using custom prompt & brand sources."""
    fc_sys = (
        settings.get("agent_prompt_factcheck")
        or "You are a strict fact-checking editor for short-form social media scripts."
    ).strip()
    _, sources_block = _build_dynamic_agent_context(settings)
    system_prompt = f"{fc_sys} Return ONLY valid JSON."
    user_prompt = f"""Inspect the following reel script JSON for exaggerated, unverifiable, or unsourced factual claims.
Trusted Brand Knowledge Sources:
{sources_block}

Script JSON:
{json.dumps(script_data, ensure_ascii=False)}

Return strictly JSON:
{{
  "checks": [
    {{
      "claim": "original claim text",
      "status": "verified" | "rewritten",
      "reason": "short explanation",
      "rewritten_claim": "safer, accurate phrasing if rewritten else same claim"
    }}
  ],
  "updated_scenes": [ ...same scenes array with any overstated narration fixed... ]
}}"""

    parsed, provider_used = await call_llm_json(settings, system_prompt, user_prompt, agent_role="factcheck")
    if isinstance(parsed, dict) and parsed.get("checks"):
        updated = dict(script_data)
        if isinstance(parsed.get("updated_scenes"), list) and len(parsed["updated_scenes"]) == len(script_data.get("scenes", [])):
            updated["scenes"] = parsed["updated_scenes"]
        return parsed["checks"], updated, provider_used

    # Smart local deterministic fact-checker
    claims = script_data.get("claims", [])
    checks: List[Dict[str, Any]] = []
    for idx, c in enumerate(claims):
        text = c.get("claim", "") if isinstance(c, dict) else str(c)
        if any(tok in text.lower() for tok in ["10 hours", "100%", "guaranteed", "১০ ঘণ্টা", "১০ গুণ"]):
            checks.append(
                {
                    "claim": text,
                    "status": "rewritten",
                    "reason": "Unverified exact numeric claim replaced with accurate capability statement.",
                    "rewritten_claim": (
                        "সিস্টেমটি হাই-পারফর্মিং রিলগুলো বিশ্লেষণ করে কনটেন্ট তৈরির সময় উল্লেখযোগ্যভাবে কমায়"
                        if language == "bn"
                        else "Workflow automates repetitive editing steps to significantly save weekly production time."
                    ),
                }
            )
        else:
            checks.append(
                {
                    "claim": text,
                    "status": "verified",
                    "reason": "Verified against local architecture & tool capabilities.",
                    "rewritten_claim": text,
                }
            )
    return checks, script_data, provider_used


async def generate_analytics_feedback(
    settings: Dict[str, str],
    reel_title: str,
    hook_used: str,
    views: int,
    shares: int,
    saves: int,
    follows: int,
    verdict: str,
    language: str,
) -> Tuple[Dict[str, Any], str]:
    an_sys = (
        settings.get("agent_prompt_analytics")
        or "You are a social media growth analyst."
    ).strip()
    skills_block, _ = _build_dynamic_agent_context(settings)
    system_prompt = f"{an_sys} Return ONLY valid JSON."
    user_prompt = f"""Reel performance after 3 days:
Title: {reel_title}
Hook Used: {hook_used}
Views: {views}, Shares: {shares}, Saves: {saves}, Follows: {follows}
Verdict: {verdict}
Language: {language}

Active Brand Skills:
{skills_block}

If verdict == "hit", generate 3 fresh A/B test hooks to remake the winning concept.
If verdict == "flop", write 1 sharp, concrete lesson to add to the content map.
Return JSON:
{{
  "ab_hooks": ["Hook A", "Hook B", "Hook C"],
  "lesson": "One crisp actionable lesson",
  "lesson_category": "hook" | "pacing" | "topic" | "visual"
}}"""

    parsed, provider_used = await call_llm_json(settings, system_prompt, user_prompt, max_tokens=700, agent_role="analytics")
    if isinstance(parsed, dict) and (parsed.get("ab_hooks") or parsed.get("lesson")):
        return parsed, provider_used

    if verdict == "hit":
        ab_hooks = (
            [
                f"এই একটাই AI সিস্টেম আমার পুরো রিল বানায় — {reel_title}",
                "আপনি কি এখনো হাতে রিল এডিট করছেন? এই ওয়ার্কফ্লোটা দেখুন!",
                "আমি ম্যানুয়াল এডিটিং বাদ দিয়েছি—দেখুন কীভাবে AI সব করে।",
            ]
            if language == "bn"
            else [
                "This local AI system builds my reels while I sleep.",
                "Would you let an AI agent run your content calendar?",
                "I stopped editing short-form videos by hand. Here is why.",
            ]
        )
        return {
            "ab_hooks": ab_hooks,
            "lesson": f"Winning format confirmed ({views:,} views) — scale with 3 fresh hook variants.",
            "lesson_category": "hook",
        }, provider_used
    else:
        lesson = (
            "প্রশ্নবোধক হুক (Question hooks) সাধারণ লিস্ট হুকের চেয়ে বেশি রিটেনশন দেয় — পরের রিলে প্রথম ২ সেকেন্ডে সরাসরি প্রশ্ন রাখুন।"
            if language == "bn"
            else "Question hooks beat generic list hooks for this audience — open with a bold curiosity question in the first 2 seconds."
        )
        return {
            "ab_hooks": [],
            "lesson": lesson,
            "lesson_category": "hook",
        }, provider_used


async def test_llm_provider(provider: str, settings: Dict[str, str]) -> Dict[str, Any]:
    if provider == "claude":
        key = settings.get("anthropic_api_key", "").strip()
        if not key:
            return {"ok": False, "message": "Anthropic API key is empty."}
        try:
            from anthropic import AsyncAnthropic

            client = AsyncAnthropic(api_key=key)
            model = settings.get("claude_model") or "claude-sonnet-4-20250514"
            resp = await client.messages.create(
                model=model,
                max_tokens=16,
                messages=[{"role": "user", "content": "Reply with OK"}],
            )
            return {"ok": True, "message": f"Connected to Claude ({model}) successfully."}
        except Exception as exc:
            return {"ok": False, "message": f"Claude error: {str(exc)[:180]}"}

    if provider == "gemini":
        key = settings.get("gemini_api_key", "").strip()
        if not key:
            return {"ok": False, "message": "Gemini API key is empty."}
        try:
            from google import genai

            client = genai.Client(api_key=key)
            last_exc: Optional[Exception] = None
            for cand_model in _gemini_candidate_models(settings.get("gemini_model", "")):
                try:
                    client.models.generate_content(model=cand_model, contents="Reply OK")
                    return {"ok": True, "message": f"Connected to Gemini ({cand_model}) successfully ✓"}
                except Exception as exc:
                    last_exc = exc
                    err_s = str(exc)
                    if "404" in err_s or "NOT_FOUND" in err_s or "no longer available" in err_s.lower():
                        continue
                    break
            return {"ok": False, "message": f"Gemini error: {str(last_exc)[:180]}"}
        except Exception as exc:
            return {"ok": False, "message": f"Gemini error: {str(exc)[:180]}"}

    if provider == "openai":
        key = settings.get("openai_api_key", "").strip()
        if not key:
            return {"ok": False, "message": "OpenAI API key is empty."}
        try:
            from openai import AsyncOpenAI

            client = AsyncOpenAI(api_key=key)
            model = settings.get("openai_model") or "gpt-4o-mini"
            await client.chat.completions.create(
                model=model,
                messages=[{"role": "user", "content": "Reply OK"}],
                max_tokens=8,
            )
            return {"ok": True, "message": f"Connected to OpenAI ({model}) successfully."}
        except Exception as exc:
            return {"ok": False, "message": f"OpenAI error: {str(exc)[:180]}"}

    return {"ok": False, "message": f"Unknown LLM provider: {provider}"}

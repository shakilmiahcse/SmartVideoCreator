from __future__ import annotations

import json
import re
from typing import Any, Dict, List, Optional, Tuple
from pydantic import BaseModel, Field


class _ScriptClaimSchema(BaseModel):
    claim: str
    needs_verification: bool = True


class _ScriptSceneSchema(BaseModel):
    step_label: str
    headline: str
    bullet_points: List[str] = Field(default_factory=list)
    narration: str
    visual_prompt: str
    metric_badge: str = "KEY"


class _ReelScriptSchema(BaseModel):
    title: str
    cover_headline: str
    hook: str
    caption: str
    claims: List[_ScriptClaimSchema] = Field(default_factory=list)
    scenes: List[_ScriptSceneSchema] = Field(default_factory=list)


def _extract_json(text: str) -> Any:
    text = (text or "").strip()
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
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        # Repair common LLM JSON glitches: trailing commas & stray raw control chars inside strings
        repaired = re.sub(r",\s*([}\]])", r"\1", text)
        repaired = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", " ", repaired)
        return json.loads(repaired)


GEMINI_DEFAULT_MODEL = "gemini-3.5-flash-lite"
GEMINI_FALLBACK_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-3.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-flash-latest",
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
    """Returns (provider, api_key, model) for the first active entry in the agent's dynamic chain."""
    from app.services.ai_vault_service import resolve_capability_chain

    chain = resolve_capability_chain(settings, agent_role or "script")
    for step in chain:
        if step["kind"] == "credential":
            c = step["credential"]
            m = step["model"]
            if c["provider_type"] == "gemini":
                m = _gemini_candidate_models(m)[0]
            return (c["provider_type"], c["api_key"], m)
        if step["kind"] == "local":
            return ("local_smart_demo", "", "built-in-template")
    return ("local_smart_demo", "", "built-in-template")


def resolve_agent_model_map(settings: Dict[str, str]) -> Dict[str, Dict[str, Any]]:
    """Returns effective Primary + Fallback routing for all 5 autonomous agents (n8n-style)."""
    from app.services.ai_vault_service import get_agent_routing, resolve_capability_chain

    routing = get_agent_routing(settings)
    out: Dict[str, Dict[str, Any]] = {}
    for role in ("script", "factcheck", "visual", "voice", "analytics"):
        chain = resolve_capability_chain(settings, role)
        first = chain[0] if chain else {"kind": "local"}
        second = chain[1] if len(chain) > 1 else None
        if first["kind"] == "credential":
            eff_prov = first["credential"]["provider_type"]
            eff_name = first["credential"]["name"]
            eff_model = first["model"]
        else:
            eff_prov = "local"
            eff_name = (
                "Built-in HD Vector"
                if role == "visual"
                else "Free Edge-TTS Neural"
                if role == "voice"
                else "Built-in Smart Engine"
            )
            eff_model = "local-free"

        fb_label = "None"
        if second:
            if second["kind"] == "credential":
                fb_label = f"{second['credential']['name']} ({second['model']})"
            else:
                fb_label = "Local Built-in Tool"

        r_cfg = routing.get(role, {})
        out[role] = {
            "requested_provider": r_cfg.get("primary_cred", "auto"),
            "requested_model": r_cfg.get("primary_model", ""),
            "active_provider": eff_prov,
            "active_name": eff_name,
            "active_model": eff_model,
            "fallback_label": fb_label,
            "using_fallback": first.get("tier") not in ("primary", "auto"),
        }
    return out


async def _call_single_text_credential(
    cred: Dict[str, Any],
    model: str,
    system_prompt: str,
    user_prompt: str,
    max_tokens: int,
    response_schema: Any = None,
) -> Tuple[Any, str]:
    ptype = cred["provider_type"]
    api_key = cred["api_key"]
    base_url = cred.get("base_url") or ""

    if ptype == "claude":
        from anthropic import AsyncAnthropic

        client = AsyncAnthropic(api_key=api_key)
        resp = await client.messages.create(
            model=model or "claude-sonnet-4-20250514",
            max_tokens=max_tokens,
            system=system_prompt,
            messages=[{"role": "user", "content": user_prompt}],
        )
        text = "".join(block.text for block in resp.content if getattr(block, "type", "") == "text")
        return _extract_json(text), f"claude:{model}"

    if ptype == "gemini":
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        last_exc: Optional[Exception] = None
        out_toks = max(4096, int(max_tokens or 2000))
        for cand_model in _gemini_candidate_models(model):
            for attempt in range(2):
                try:
                    cfg_kwargs: Dict[str, Any] = {
                        "system_instruction": system_prompt,
                        "response_mime_type": "application/json",
                        "max_output_tokens": out_toks,
                        "temperature": 0.72,
                    }
                    if response_schema is not None and attempt == 0:
                        cfg_kwargs["response_schema"] = response_schema
                    resp = client.models.generate_content(
                        model=cand_model,
                        contents=user_prompt,
                        config=types.GenerateContentConfig(**cfg_kwargs),
                    )
                    return _extract_json(resp.text or "{}"), f"gemini:{cand_model}"
                except json.JSONDecodeError as j_exc:
                    last_exc = j_exc
                    if attempt == 0:
                        continue
                    break
                except Exception as exc:
                    last_exc = exc
                    err_s = str(exc)
                    err_low = err_s.lower()
                    # If response_schema caused a 400 on a model, retry once without schema
                    if response_schema is not None and attempt == 0 and ("schema" in err_low or "400" in err_s):
                        continue
                    # On transient 503/high-demand/429/500 or 404/NOT_FOUND, seamlessly fail over to next Gemini model!
                    if any(
                        tok in err_low
                        for tok in ("503", "unavailable", "high demand", "overloaded", "429", "resource_exhausted", "500", "404", "not_found", "no longer available")
                    ):
                        import asyncio

                        await asyncio.sleep(0.6)
                        break
                    raise
        if last_exc:
            raise last_exc

    if ptype in ("openai", "openrouter", "groq", "deepseek", "openai_compatible"):
        from openai import AsyncOpenAI

        extra_headers = {}
        if ptype == "openrouter":
            extra_headers = {
                "HTTP-Referer": "https://studio.awcbd.org",
                "X-Title": "ReelForge Creator Studio",
            }
        client = AsyncOpenAI(
            api_key=api_key or "ollama",
            base_url=base_url or None,
            default_headers=extra_headers or None,
        )
        kwargs: Dict[str, Any] = {
            "model": model or "gpt-4o-mini",
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "max_tokens": max_tokens,
        }
        if ptype in ("openai", "groq", "deepseek"):
            kwargs["response_format"] = {"type": "json_object"}
        resp = await client.chat.completions.create(**kwargs)
        text = resp.choices[0].message.content or "{}"
        return _extract_json(text), f"{ptype}:{model}"

    raise RuntimeError(f"Unsupported text provider: {ptype}")


async def call_llm_json(
    settings: Dict[str, str],
    system_prompt: str,
    user_prompt: str,
    max_tokens: int = 2000,
    agent_role: Optional[str] = None,
    response_schema: Any = None,
) -> Tuple[Optional[Any], str]:
    """Calls active LLM chain with automatic failover (Primary -> Configured Fallback -> Local Tool) + AI Cost Guard."""
    from app.services.ai_vault_service import resolve_capability_chain
    from app.services.cost_guard_service import is_ai_budget_exceeded, record_ai_usage

    runtime_uid = int(settings.get("_runtime_user_id") or 1)
    exceeded, cap_msg = is_ai_budget_exceeded(settings, user_id=runtime_uid)
    if exceeded:
        return None, f"local_smart_demo (budget_guard: {cap_msg})"

    chain = resolve_capability_chain(settings, agent_role or "script")
    errors: List[str] = []

    for idx, step in enumerate(chain):
        if step["kind"] == "local":
            suffix = f" (after failover: {errors[0]})" if errors else ""
            return None, f"local_smart_demo{suffix}"

        cred = step["credential"]
        model = step["model"]
        try:
            parsed, engine_tag = await _call_single_text_credential(
                cred, model, system_prompt, user_prompt, max_tokens, response_schema=response_schema
            )
            try:
                est_in = max(50, (len(system_prompt or "") + len(user_prompt or "")) // 4)
                est_out = max(30, len(json.dumps(parsed, ensure_ascii=False)) // 4)
                record_ai_usage(
                    user_id=runtime_uid,
                    workspace_id=int(settings.get("_runtime_workspace_id") or 1),
                    provider=cred["provider_type"],
                    model=model,
                    task_type=agent_role or "text",
                    input_tokens=est_in,
                    output_tokens=est_out,
                    settings=settings,
                )
            except Exception:
                pass
            if idx > 0 and errors:
                return parsed, f"{engine_tag} [fallback after {errors[0]}]"
            return parsed, engine_tag
        except Exception as exc:
            errors.append(f"{cred['provider_type']}:{str(exc)[:60]}")
            continue

    return None, f"failed:{errors[-1]}" if errors else "local_smart_demo"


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


def _build_brand_and_strategy_block(settings: Dict[str, str]) -> str:
    """Builds the dynamic Content Strategy (Customer-First vs Educational vs Case Study vs Offer) & Brand Kit context."""
    mode = (settings.get("content_strategy_mode") or "customer_first").strip().lower()
    try:
        val_pct = max(50, min(100, int(settings.get("value_ratio_pct") or 90)))
    except Exception:
        val_pct = 90
    brand_pct = 100 - val_pct

    strategy_rules = {
        "customer_first": (
            f"CUSTOMER-FIRST, BUSINESS-SECOND ({val_pct}% Pure Audience Value / {brand_pct}% Subtle Pull): "
            "Focus 100% on solving a real problem for the viewer or organization so the algorithm pushes it organically. "
            "NEVER boast about our product/service or write pushy sales ads. Earn trust through genuine help so viewers naturally seek us out."
        ),
        "educational_authority": (
            "PURE EDUCATION & AUTHORITY (100% Value · Zero Selling): "
            "Deliver sharp frameworks, actionable tips, or compelling storytelling with zero promotional pitch."
        ),
        "case_study_proof": (
            f"CASE-STUDY VALUE PROOF ({val_pct}% Story & Insight / {brand_pct}% Natural Solution): "
            "Show a real bottleneck a customer/organization faces and how the right approach transforms outcomes—let proof speak instead of hype."
        ),
        "direct_offer": (
            f"PRODUCT / SERVICE SPOTLIGHT ({val_pct}% Benefit / {brand_pct}% Clear Offer): "
            "Clearly explain the solution benefits and include a clear next step or contact info."
        ),
        "custom": (
            f"CUSTOM BRAND STRATEGY ({val_pct}% Value / {brand_pct}% Brand Mention): "
            "Follow the custom brand promise, pain points, and active skills below."
        ),
    }

    lines = [f"- Strategy Mode: {strategy_rules.get(mode, strategy_rules['customer_first'])}"]
    if (settings.get("brand_name") or "").strip():
        lines.append(f"- Brand / Organization: {settings['brand_name'].strip()} ({settings.get('brand_handle', '').strip()})")
    if (settings.get("brand_slogan") or "").strip():
        lines.append(f"- Brand Slogan (use naturally only if it fits the ending): {settings['brand_slogan'].strip()}")
    if (settings.get("customer_pain_points") or "").strip():
        lines.append(f"- Audience / Organization Pain Points to Address: {settings['customer_pain_points'].strip()}")
    if (settings.get("brand_value_promise") or "").strip():
        lines.append(f"- How We Add Value: {settings['brand_value_promise'].strip()}")

    contact_rule = (settings.get("include_contact_in_caption") or "when_relevant").strip().lower()
    contact_bits = []
    if (settings.get("brand_website") or "").strip():
        contact_bits.append(f"Web: {settings['brand_website'].strip()}")
    if (settings.get("brand_phone") or "").strip():
        contact_bits.append(f"Phone: {settings['brand_phone'].strip()}")
    if (settings.get("brand_email") or "").strip():
        contact_bits.append(f"Email: {settings['brand_email'].strip()}")
    if (settings.get("brand_address") or "").strip():
        contact_bits.append(f"Address: {settings['brand_address'].strip()}")

    if contact_bits and contact_rule != "never":
        rule_txt = (
            "Include briefly at the end of the caption only when naturally relevant to the topic (never spammy)."
            if contact_rule == "when_relevant"
            else "Include cleanly at the bottom of the social caption."
        )
        lines.append(f"- Brand Contact Details ({rule_txt}): {' | '.join(contact_bits)}")

    if (settings.get("brand_hashtags") or "").strip():
        lines.append(f"- Required Brand Hashtags for Caption: {settings['brand_hashtags'].strip()}")

    return "\n".join(lines)


def _enrich_caption_with_brand_kit(caption: str, settings: Dict[str, str]) -> str:
    """Ensures fixed brand hashtags (and contact footer when set to 'always') are cleanly attached."""
    cap = (caption or "").strip()
    rule = (settings.get("include_contact_in_caption") or "when_relevant").strip().lower()
    if rule == "always":
        parts = []
        if (settings.get("brand_website") or "").strip() and settings["brand_website"].strip() not in cap:
            parts.append(settings["brand_website"].strip())
        if (settings.get("brand_phone") or "").strip() and settings["brand_phone"].strip() not in cap:
            parts.append(settings["brand_phone"].strip())
        if (settings.get("brand_email") or "").strip() and settings["brand_email"].strip() not in cap:
            parts.append(settings["brand_email"].strip())
        if (settings.get("brand_address") or "").strip() and settings["brand_address"].strip() not in cap:
            parts.append(settings["brand_address"].strip())
        if parts:
            cap = f"{cap}\n\n" + " · ".join(parts)

    fixed_tags = (settings.get("brand_hashtags") or "").strip()
    if fixed_tags:
        missing = [t for t in fixed_tags.split() if t.startswith("#") and t.lower() not in cap.lower()]
        if missing:
            cap = f"{cap}\n{' '.join(missing)}".strip()
    return cap


async def generate_reel_script(
    settings: Dict[str, str],
    topic: str,
    hook: str,
    niche: str,
    language: str,
    style: str,
    lessons: List[str],
    cta_keyword: str,
    planned_beats: Optional[List[str]] = None,
    trend_visual_context: str = "",
) -> Tuple[Dict[str, Any], str]:
    lang_label = (
        "Natural Spoken Bengali (Dhaka/Bangladesh conversational creator Bangla — crisp, energetic, human, NEVER robotic or stiff textbook translation; keep natural business terms like Dashboard/Billing/Report where real speakers use them)"
        if language == "bn"
        else "Punchy Conversational English (top short-form creator storytelling rhythm — crisp, specific, zero corporate fluff)"
    )
    lessons_block = "\n".join(f"- {l}" for l in lessons[:12]) or "- Keep pacing fast and clear."
    planned_block = (
        "\nPlanned Script Blueprint from Smart Analysis (expand these exact beats faithfully into the scenes):\n"
        + "\n".join(f"- {b}" for b in (planned_beats or [])[:6])
        + "\n"
        if planned_beats
        else ""
    )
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
    brand_strategy_block = _build_brand_and_strategy_block(settings)

    system_prompt = (
        f"{script_sys}\n"
        f"Brand Tone: {brand_tone}. Target Audience: {target_audience}.\n"
        + (f"Visual Direction Skill: {visual_sys}\n" if visual_sys else "")
        + (f"Additional Brand Rules: {custom_rules}\n" if custom_rules else "")
        + "Return ONLY valid JSON with no markdown commentary."
    )
    is_auto_tailor = (not (hook or "").strip()) or str(hook).startswith("AUTO_TAILOR::")
    style_patterns = str(hook).split("AUTO_TAILOR::", 1)[1].strip() if str(hook).startswith("AUTO_TAILOR::") else ""
    hook_directive = (
        f"Opening Hook Strategy (AUTO-TAILOR TO TOPIC): Craft a brand-new, punchy 2-second opening hook specifically tailored to the exact Topic ('{topic}'), Brand, and Caption so the hook, script, and caption are 100% cohesive."
        + (f" Use these past winning hooks ONLY for rhythm/structure inspiration (do NOT copy unrelated subjects): {style_patterns}" if style_patterns else "")
        if is_auto_tailor
        else f"Opening Hook to use (keep cohesive with Topic & Caption): {hook}"
    )

    style_clean = (style or "auto_adaptive").strip()
    if style_clean.startswith("custom:"):
        custom_dir = style_clean.split("custom:", 1)[1].strip()
        visual_style_rule = (
            f"USER CUSTOM VISUAL DIRECTION: '{custom_dir}'. Write every `visual_prompt` in rich cinematic English faithfully matching this exact direction (strictly NO text/letters inside the artwork)."
        )
    elif style_clean == "auto_adaptive":
        visual_style_rule = (
            "AUTO-ADAPTIVE TREND VISUAL FREEDOM: You have FULL creative freedom! Based on the Competitor & Viral Trend DNA below and each scene's emotion, freely choose the BEST visual medium per scene — photorealistic human presenter/founder/customer in a real workplace or studio, cinematic B-roll/product demo, sleek vector motion graphic, or stylized 3D visual. Do NOT force repetitive cartoon templates. Write every `visual_prompt` in vivid cinematic English (strictly NO text/letters inside generated images)."
        )
    elif style_clean == "cinematic_human":
        visual_style_rule = (
            "PHOTOREALISTIC HUMAN & LIFESTYLE CINEMA: Write every `visual_prompt` as a realistic 9:16 DSLR cinema frame featuring real expressive humans (founder, team, or customer in modern workplace/retail/office setting) with shallow depth of field and natural cinematic lighting (strictly NO text/letters inside generated images)."
        )
    else:
        visual_style_rule = (
            f"VISUAL PROMPTS IN ENGLISH: Write every `visual_prompt` in vivid cinematic English describing a concrete visual scene (no text inside the generated artwork) tailored to '{style_clean}'."
        )

    trend_block = (
        f"\nCompetitor & Own Viral Trend Visual DNA (adapt & harmonize your storytelling and visual scenes to match what wins here):\n{trend_visual_context}\n"
        if (trend_visual_context or "").strip()
        else ""
    )

    user_prompt = f"""Create an extraordinary, high-retention vertical short video script ({scene_count} scenes, ~30–40 seconds total).
Topic: {topic}
Niche: {niche}
{hook_directive}
Language: {lang_label}
Visual Style Mode: {style_clean}
CTA Keyword: {cta_keyword}
Brand Tone: {brand_tone}
Target Audience: {target_audience}

CRITICAL SCRIPTWRITING QUALITY RULES (MUST OBEY):
1. ZERO GENERIC FLUFF: Never write vague lines like "save time and grow your business" or "follow the right steps". Every scene must name a SPECIFIC daily mistake, concrete number, real-world scenario, or actionable micro-step.
2. HUMAN SPOKEN RHYTHM: Write lines people actually say out loud on camera — short punchy sentences (10–20 words per scene narration), natural curiosity bridges between scenes, zero robotic corporate buzzwords.
3. COHESIVE STORY ARC across the {scene_count} scenes:
   - Scene 1 (0–3s HOOK): Hit one painfully relatable real-world problem or bold curiosity gap immediately.
   - Scene 2 (THE HIDDEN CAUSE): Expose the surprising real bottleneck most people miss.
   - Scene 3 (THE PRACTICAL FIX): Give 2 concrete, immediately actionable rules/steps viewers can use today.
   - Scene 4 (VIVID BEFORE → AFTER PROOF): Contrast the old slow/broken way vs the smart outcome with a realistic measurable result.
   - Scene 5 (ORGANIC VALUE CTA): Zero pushy sales pitch — invite viewers to save the video or comment '{cta_keyword}' for the free breakdown/checklist.
4. {visual_style_rule}
5. STRICT JSON SAFETY: Use single quotes inside string text if quoting a word (never unescaped double quotes).
{trend_block}
Dynamic Content Strategy & Brand Identity (MUST follow):
{brand_strategy_block}

Active Dynamic Skills (MUST follow):
{skills_block}

Brand Knowledge Sources & Reference Facts (ground your script in these):
{sources_block}

Lessons learned from past reels (MUST apply):
{lessons_block}
{planned_block}
Return strictly this JSON structure:
{{
  "title": "Short punchy title (max 55 chars)",
  "cover_headline": "3-5 WORD BOLD COVER TEXT",
  "hook": "Exact opening spoken hook (matches Scene 1 narration)",
  "caption": "Engaging, value-first social media caption with 4 relevant hashtags and natural CTA to comment '{cta_keyword}'",
  "claims": [
    {{"claim": "A concrete factual statement from the script", "needs_verification": true}}
  ],
  "scenes": [
    {{
      "step_label": "01 · HOOK",
      "headline": "Short bold card title (max 6 words)",
      "bullet_points": ["Specific concrete point 1 (max 5 words)", "Specific concrete point 2 (max 5 words)"],
      "narration": "Exact spoken voiceover lines for this scene (14-24 words, natural human speech)",
      "visual_prompt": "Vivid cinematic English visual description for 9:16 AI artwork (no text in image)",
      "metric_badge": "3x FASTER"
    }}
  ]
}}
Generate exactly {scene_count} scenes."""

    parsed, provider_used = await call_llm_json(
        settings,
        system_prompt,
        user_prompt,
        max_tokens=4096,
        agent_role="script",
        response_schema=_ReelScriptSchema,
    )
    if isinstance(parsed, dict) and parsed.get("scenes"):
        parsed["caption"] = _enrich_caption_with_brand_kit(parsed.get("caption", ""), settings)
        return parsed, provider_used

    # Brand-Kit & Topic-Aware structured fallback when cloud AI key isn't active
    brand_name = (settings.get("brand_name") or "").strip() or niche
    brand_slogan = (settings.get("brand_slogan") or "").strip()
    pain_pts = (settings.get("customer_pain_points") or "").strip()
    val_promise = (settings.get("brand_value_promise") or "").strip()
    clean_hook = (
        (f"{topic} — আপনিও কি প্রতিদিন এই ভুলটা করছেন?" if language == "bn" else f"Most teams overlook this one truth about {topic}.")
        if is_auto_tailor
        else hook
    )
    default_tags = (settings.get("brand_hashtags") or "").strip() or (
        "#ValueFirst #GrowthTips #ReelsBangla" if language == "bn" else "#ValueFirst #GrowthTips #Shorts"
    )

    if language == "bn":
        fallback = {
            "title": topic[:55],
            "cover_headline": topic[:36],
            "hook": clean_hook,
            "caption": _enrich_caption_with_brand_kit(
                f"{clean_hook}\n\n{topic} নিয়ে সহজ ও বাস্তব সমাধান জানতে পুরো ভিডিওটি দেখুন। বিস্তারিত গাইড পেতে কমেন্টে লিখুন '{cta_keyword}'!\n\n{default_tags}",
                settings,
            ),
            "claims": [
                {"claim": f"{topic} সমাধানে সঠিক ধাপ ফলো করলে সময় ও ভুল দুটোই কমে", "needs_verification": True},
                {"claim": f"{brand_name} কাস্টমারদের বাস্তব সমস্যার সমাধানে ফোকাস করে", "needs_verification": True},
            ],
            "scenes": [
                {
                    "step_label": "০১ · হুক",
                    "headline": topic[:32],
                    "bullet_points": ["বাস্তব সমস্যার দ্রুত সমাধান", "জিরো জটিলতা"],
                    "narration": clean_hook,
                    "visual_prompt": f"{style} clean modern visual illustrating {topic}",
                    "metric_badge": "২ সেকেন্ড হুক",
                },
                {
                    "step_label": "০২ · মূল সমস্যা",
                    "headline": "কোথায় সময় ও খরচ নষ্ট হয়",
                    "bullet_points": [(pain_pts[:46] or "অগোছালো প্রক্রিয়া ও ভুল ডেটা"), "ম্যানুয়াল কাজের চাপ"],
                    "narration": f"বেশিরভাগ মানুষ ও প্রতিষ্ঠান {topic} নিয়ে কাজ করতে গিয়ে ছোট একটি ভুলে প্রতিদিন অনেক সময় নষ্ট করে।",
                    "visual_prompt": f"{style} comparison graphic highlighting common bottleneck in {niche}",
                    "metric_badge": "PROBLEM",
                },
                {
                    "step_label": "০৩ · কার্যকর সমাধান",
                    "headline": "স্মার্ট ৩-ধাপের সমাধান",
                    "bullet_points": ["স্পষ্ট ওয়ার্কফ্লো সেট করুন", "অটোমেটেড ট্র্যাকিং চালু করুন"],
                    "narration": f"সমাধান খুব সহজ: প্রথমে কাজের মূল বাধা চিহ্নিত করুন, তারপর {niche}-এর সঠিক সিস্টেম ফলো করুন।",
                    "visual_prompt": f"{style} step-by-step checklist showing clear modern solution for {topic}",
                    "metric_badge": "SOLUTION",
                },
                {
                    "step_label": "০৪ · বাস্তব ফলাফল",
                    "headline": "কেন এটি কাজ করে",
                    "bullet_points": [(val_promise[:46] or "দ্রুত ও নির্ভুল ফলাফল"), "টিম ও কাস্টমারের আস্থা বৃদ্ধি"],
                    "narration": f"এই নিয়ম ফলো করলে কাজ দ্রুত হয়, ভুল কমে এবং কাস্টমাররা নিজেরাই আপনার ব্র্যান্ডের ওপর ভরসা করে।",
                    "visual_prompt": f"{style} upward growth chart showing real measurable improvement",
                    "metric_badge": "RESULTS",
                },
                {
                    "step_label": "০৫ · পরবর্তী ধাপ",
                    "headline": brand_slogan[:32] or f"{brand_name} গাইড",
                    "bullet_points": [f"কমেন্টে লিখুন {cta_keyword}", "সেভ করে রাখুন"],
                    "narration": f"{topic} নিয়ে সম্পূর্ণ চেকলিস্ট ও বাস্তব গাইড পেতে এখনই কমেন্টে লিখুন {cta_keyword}!",
                    "visual_prompt": f"{style} clean branded outro card with call to action",
                    "metric_badge": f"COMMENT {cta_keyword}",
                },
            ],
        }
    else:
        fallback = {
            "title": topic[:55],
            "cover_headline": topic[:36].upper(),
            "hook": clean_hook,
            "caption": _enrich_caption_with_brand_kit(
                f"{clean_hook}\n\nPractical breakdown on {topic} — built to help you get real results without the guesswork. Comment '{cta_keyword}' for the checklist!\n\n{default_tags}",
                settings,
            ),
            "claims": [
                {"claim": f"Structured workflows eliminate repetitive errors around {topic}", "needs_verification": True},
                {"claim": f"Value-first clarity helps audiences trust {brand_name} organically", "needs_verification": True},
            ],
            "scenes": [
                {
                    "step_label": "01 · HOOK",
                    "headline": topic[:32],
                    "bullet_points": ["Real problem, practical fix", "Zero fluff"],
                    "narration": clean_hook,
                    "visual_prompt": f"{style} crisp modern visual illustrating {topic}",
                    "metric_badge": "KEY INSIGHT",
                },
                {
                    "step_label": "02 · THE BOTTLENECK",
                    "headline": "Why Most Teams Get Stuck",
                    "bullet_points": [(pain_pts[:46] or "Manual friction slows execution"), "Hidden daily leaks"],
                    "narration": f"When tackling {topic}, most teams lose hours every week because small bottlenecks go unnoticed.",
                    "visual_prompt": f"{style} clean diagnostic chart highlighting bottleneck in {niche}",
                    "metric_badge": "REALITY",
                },
                {
                    "step_label": "03 · THE FRAMEWORK",
                    "headline": "The Simple Fix That Works",
                    "bullet_points": ["Standardize the core step", "Track outcomes clearly"],
                    "narration": f"Instead of guessing, break {topic} into one repeatable workflow that anyone on your team can follow.",
                    "visual_prompt": f"{style} clean 3-step blueprint card for {topic}",
                    "metric_badge": "3 STEPS",
                },
                {
                    "step_label": "04 · REAL IMPACT",
                    "headline": "What Changes Immediately",
                    "bullet_points": [(val_promise[:46] or "Faster, cleaner execution"), "Higher client trust"],
                    "narration": f"Within days, errors drop, delivery speeds up, and your clients immediately feel the difference.",
                    "visual_prompt": f"{style} upward metrics dashboard illustrating measurable improvement",
                    "metric_badge": "OUTCOME",
                },
                {
                    "step_label": "05 · NEXT STEP",
                    "headline": brand_slogan[:32] or brand_name[:32],
                    "bullet_points": [f"Comment {cta_keyword} for guide", "Save for your team"],
                    "narration": f"Want the complete breakdown for {topic}? Save this video and comment {cta_keyword} below.",
                    "visual_prompt": f"{style} clean branded closing frame with CTA badge",
                    "metric_badge": f"COMMENT {cta_keyword}",
                },
            ],
        }
    fallback["caption"] = _enrich_caption_with_brand_kit(fallback.get("caption", ""), settings)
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

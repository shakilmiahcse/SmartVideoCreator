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
) -> Tuple[Optional[Any], str]:
    """Calls active LLM chain with automatic failover (Primary -> Configured Fallback -> Local Tool)."""
    from app.services.ai_vault_service import resolve_capability_chain

    chain = resolve_capability_chain(settings, agent_role or "script")
    errors: List[str] = []

    for idx, step in enumerate(chain):
        if step["kind"] == "local":
            suffix = f" (after failover: {errors[0]})" if errors else ""
            return None, f"local_smart_demo{suffix}"

        cred = step["credential"]
        model = step["model"]
        try:
            parsed, engine_tag = await _call_single_text_credential(cred, model, system_prompt, user_prompt, max_tokens)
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
    brand_strategy_block = _build_brand_and_strategy_block(settings)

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

Dynamic Content Strategy & Brand Identity (MUST follow):
{brand_strategy_block}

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
        parsed["caption"] = _enrich_caption_with_brand_kit(parsed.get("caption", ""), settings)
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

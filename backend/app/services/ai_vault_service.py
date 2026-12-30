from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import httpx


# Capability-aware dynamic provider catalog (n8n-style).
# Each provider declares exact capabilities ("text", "image", "voice") so agents ONLY offer models skilled for that job!
PROVIDER_CATALOG: Dict[str, Dict[str, Any]] = {
    "gemini": {
        "id": "gemini",
        "name": "Google Gemini",
        "tagline": "All-in-one text, native 9:16 image art & neural voice TTS",
        "capabilities": ["text", "image", "voice"],
        "requires_key": True,
        "supports_base_url": False,
        "default_base_url": "",
        "key_placeholder": "AIzaSy...",
        "docs_url": "https://aistudio.google.com/apikey",
        "models": {
            "text": [
                {"id": "gemini-3.5-flash-lite", "label": "Gemini 3.5 Flash-Lite (Fastest · Free Tier)"},
                {"id": "gemini-3.8-flash", "label": "Gemini 3.8 Flash (Most Intelligent Flash)"},
                {"id": "gemini-3.5-flash", "label": "Gemini 3.5 Flash (Balanced EN + বাংলা)"},
                {"id": "gemini-2.5-flash-lite", "label": "Gemini 2.5 Flash-Lite (Reliable Free Tier)"},
                {"id": "gemini-flash-latest", "label": "Gemini Flash Latest (Auto-Updated)"},
            ],
            "image": [
                {"id": "gemini-2.5-flash-image", "label": "Gemini 2.5 Flash Image (Fast · 9:16 Native Art · Rec)"},
                {"id": "gemini-3.1-flash-lite-image", "label": "Gemini 3.1 Flash-Lite Image (Next-Gen 9:16 Art)"},
                {"id": "gemini-3.1-flash-image", "label": "Gemini 3.1 Flash Image (Studio 9:16 Art)"},
                {"id": "imagen-4.0-fast-generate-001", "label": "Google Imagen 4 Fast (Photo/Editorial Art)"},
            ],
            "voice": [
                {"id": "gemini-3.8-flash-lite-tts", "label": "Gemini 3.8 Flash-Lite TTS (Fast EN + বাংলা)"},
                {"id": "gemini-3.8-flash-tts", "label": "Gemini 3.8 Flash TTS (Expressive Studio)"},
            ],
        },
    },
    "openrouter": {
        "id": "openrouter",
        "name": "OpenRouter (1 Key → All Models)",
        "tagline": "Single API key unlocks 450+ Text, Image & Audio models (DeepSeek, Claude, Gemini, FLUX, GPT)",
        "capabilities": ["text", "image", "voice"],
        "requires_key": True,
        "supports_base_url": True,
        "default_base_url": "https://openrouter.ai/api/v1",
        "key_placeholder": "sk-or-v1-...",
        "docs_url": "https://openrouter.ai/keys",
        "models": {
            "text": [
                {"id": "deepseek/deepseek-v4.1-flash-1214", "label": "DeepSeek V4.1 Flash-1214 ($0.02/1M · Lowest Cost)"},
                {"id": "google/gemini-3.5-flash-lite", "label": "Gemini 3.5 Flash-Lite via OpenRouter (Fast Fallback)"},
                {"id": "anthropic/claude-sonnet-4", "label": "Claude Sonnet via OpenRouter (Best Creative Hooks)"},
                {"id": "openai/gpt-4o-mini", "label": "GPT-4o Mini via OpenRouter"},
                {"id": "meta-llama/llama-3.3-70b-instruct", "label": "Llama 3.3 70B via OpenRouter"},
            ],
            "image": [
                {"id": "google/gemini-2.5-flash-image", "label": "Gemini 2.5 Flash Image via OpenRouter (Fast · 9:16)"},
                {"id": "google/gemini-3.1-flash-image", "label": "Gemini 3.1 Flash Image via OpenRouter (Next-Gen Art)"},
                {"id": "google/gemini-3-pro-image", "label": "Gemini 3 Pro Image via OpenRouter (Studio Realism)"},
                {"id": "black-forest-labs/flux.2-pro", "label": "FLUX.2 Pro via OpenRouter (Photorealistic & Editorial)"},
            ],
            "voice": [
                {"id": "openai/gpt-audio-mini", "label": "GPT Audio Mini via OpenRouter (Low-Cost EN + বাংলা)"},
                {"id": "openai/gpt-audio", "label": "GPT Audio via OpenRouter (Studio Natural Voice)"},
            ],
        },
    },
    "claude": {
        "id": "claude",
        "name": "Anthropic Claude",
        "tagline": "Human-like viral hooks, copywriting & strict fact-checking",
        "capabilities": ["text"],
        "requires_key": True,
        "supports_base_url": False,
        "default_base_url": "",
        "key_placeholder": "sk-ant-api03-...",
        "docs_url": "https://console.anthropic.com/settings/keys",
        "models": {
            "text": [
                {"id": "claude-sonnet-4-20250514", "label": "Claude Sonnet 4 (Best Viral Scripts)"},
                {"id": "claude-3-7-sonnet-latest", "label": "Claude 3.7 Sonnet"},
                {"id": "claude-3-5-haiku-latest", "label": "Claude 3.5 Haiku (Fast & Low Cost)"},
            ],
        },
    },
    "openai": {
        "id": "openai",
        "name": "OpenAI",
        "tagline": "Multi-modal text, GPT-Image-1 artwork & natural TTS voice",
        "capabilities": ["text", "image", "voice"],
        "requires_key": True,
        "supports_base_url": True,
        "default_base_url": "https://api.openai.com/v1",
        "key_placeholder": "sk-proj-...",
        "docs_url": "https://platform.openai.com/api-keys",
        "models": {
            "text": [
                {"id": "gpt-4o-mini", "label": "GPT-4o Mini (Fast & Cost-Effective)"},
                {"id": "gpt-4o", "label": "GPT-4o (Flagship Multi-Modal)"},
                {"id": "o4-mini", "label": "o4-mini (Reasoning & Fact-Check)"},
            ],
            "image": [
                {"id": "gpt-image-1", "label": "GPT-Image-1 (Studio Quality)"},
                {"id": "dall-e-3", "label": "DALL-E 3"},
            ],
            "voice": [
                {"id": "tts-1:onyx", "label": "OpenAI TTS-1 · Onyx (Deep Creator)"},
                {"id": "tts-1:nova", "label": "OpenAI TTS-1 · Nova (Energetic)"},
                {"id": "tts-1:alloy", "label": "OpenAI TTS-1 · Alloy (Balanced)"},
                {"id": "tts-1-hd:onyx", "label": "OpenAI TTS-1 HD · Onyx (Studio)"},
            ],
        },
    },
    "groq": {
        "id": "groq",
        "name": "Groq Cloud (Ultra-Fast)",
        "tagline": "Sub-second Llama & Qwen inference with generous free tier",
        "capabilities": ["text"],
        "requires_key": True,
        "supports_base_url": True,
        "default_base_url": "https://api.groq.com/openai/v1",
        "key_placeholder": "gsk_...",
        "docs_url": "https://console.groq.com/keys",
        "models": {
            "text": [
                {"id": "llama-3.3-70b-versatile", "label": "Llama 3.3 70B Versatile (Fast & Free Tier)"},
                {"id": "llama-3.1-8b-instant", "label": "Llama 3.1 8B Instant (Ultra Fast)"},
                {"id": "qwen-qwq-32b", "label": "Qwen QwQ 32B (Reasoning QA)"},
            ],
        },
    },
    "deepseek": {
        "id": "deepseek",
        "name": "DeepSeek",
        "tagline": "Ultra-low-cost reasoning & script models",
        "capabilities": ["text"],
        "requires_key": True,
        "supports_base_url": True,
        "default_base_url": "https://api.deepseek.com/v1",
        "key_placeholder": "sk-...",
        "docs_url": "https://platform.deepseek.com/api_keys",
        "models": {
            "text": [
                {"id": "deepseek-chat", "label": "DeepSeek V3 Chat (Ultra Low Cost)"},
                {"id": "deepseek-reasoner", "label": "DeepSeek R1 Reasoner (Deep Fact-Check)"},
            ],
        },
    },
    "elevenlabs": {
        "id": "elevenlabs",
        "name": "ElevenLabs Voice",
        "tagline": "Studio-grade expressive voiceover & voice cloning",
        "capabilities": ["voice"],
        "requires_key": True,
        "supports_base_url": False,
        "default_base_url": "",
        "key_placeholder": "sk_...",
        "docs_url": "https://elevenlabs.io/app/settings/api-keys",
        "models": {
            "voice": [
                {"id": "eleven_multilingual_v2", "label": "Multilingual v2 (Best EN + বাংলা)"},
                {"id": "eleven_flash_v2_5", "label": "Flash v2.5 (50% Lower Cost · Fast)"},
                {"id": "eleven_turbo_v2_5", "label": "Turbo v2.5 (Balanced)"},
            ],
        },
    },
    "openai_compatible": {
        "id": "openai_compatible",
        "name": "Custom / Local LLM (Ollama · vLLM)",
        "tagline": "Any OpenAI-compatible API endpoint or self-hosted Ollama server",
        "capabilities": ["text"],
        "requires_key": False,
        "supports_base_url": True,
        "default_base_url": "http://127.0.0.1:11434/v1",
        "key_placeholder": "Optional API key (leave blank for local Ollama)",
        "docs_url": "https://ollama.com",
        "models": {
            "text": [
                {"id": "llama3.2", "label": "Local Llama 3.2 (Ollama)"},
                {"id": "qwen2.5:14b", "label": "Local Qwen 2.5 14B (Strong Multilingual)"},
                {"id": "mistral", "label": "Local Mistral"},
            ],
        },
    },
}

AGENT_CAPABILITY_MAP: Dict[str, str] = {
    "script": "text",
    "factcheck": "text",
    "visual": "image",
    "voice": "voice",
    "analytics": "text",
}

LEGACY_KEY_MAP: List[Tuple[str, str, str, str]] = [
    ("legacy_gemini", "gemini", "Google Gemini", "gemini_api_key"),
    ("legacy_claude", "claude", "Anthropic Claude", "anthropic_api_key"),
    ("legacy_openai", "openai", "OpenAI", "openai_api_key"),
    ("legacy_elevenlabs", "elevenlabs", "ElevenLabs Voice", "elevenlabs_api_key"),
]


def default_agent_routing() -> Dict[str, Dict[str, Any]]:
    return {
        "script": {"primary_cred": "auto", "primary_model": "", "fallback_cred": "local", "fallback_model": "", "use_local_fallback": True},
        "factcheck": {"primary_cred": "auto", "primary_model": "", "fallback_cred": "local", "fallback_model": "", "use_local_fallback": True},
        "visual": {"primary_cred": "auto", "primary_model": "", "fallback_cred": "local", "fallback_model": "", "use_local_fallback": True},
        "voice": {"primary_cred": "auto", "primary_model": "", "fallback_cred": "local", "fallback_model": "", "use_local_fallback": True},
        "analytics": {"primary_cred": "auto", "primary_model": "", "fallback_cred": "local", "fallback_model": "", "use_local_fallback": True},
    }


def mask_secret(val: str) -> str:
    s = (val or "").strip()
    if not s:
        return ""
    if len(s) <= 8:
        return "••••••••"
    return f"{s[:4]}••••••{s[-4:]}"


def get_dynamic_credentials(settings: Dict[str, str], mask_keys: bool = False) -> List[Dict[str, Any]]:
    """Returns unified list of dynamic AI credentials (bridging legacy settings keys seamlessly)."""
    raw_list: List[Dict[str, Any]] = []
    try:
        parsed = json.loads(settings.get("ai_credentials_json") or "[]")
        if isinstance(parsed, list):
            raw_list = [c for c in parsed if isinstance(c, dict)]
    except Exception:
        raw_list = []

    seen_ids = {str(c.get("id") or "") for c in raw_list}
    seen_provider_keys = {(str(c.get("provider_type") or ""), str(c.get("api_key") or "").strip()) for c in raw_list}

    disabled_legacy: set = set()
    try:
        dl = json.loads(settings.get("disabled_legacy_creds_json") or "[]")
        if isinstance(dl, list):
            disabled_legacy = {str(x) for x in dl}
    except Exception:
        pass

    priority_order: List[str] = []
    try:
        po = json.loads(settings.get("ai_priority_order_json") or "[]")
        if isinstance(po, list):
            priority_order = [str(x) for x in po]
    except Exception:
        pass

    out: List[Dict[str, Any]] = []
    for c in raw_list:
        ptype = str(c.get("provider_type") or "openai_compatible").strip().lower()
        cat = PROVIDER_CATALOG.get(ptype, PROVIDER_CATALOG["openai_compatible"])
        key = str(c.get("api_key") or "").strip()
        raw_caps = c.get("enabled_capabilities")
        if isinstance(raw_caps, list) and raw_caps:
            eff_caps = [str(x) for x in raw_caps if str(x) in cat["capabilities"]]
            if not eff_caps:
                eff_caps = list(cat["capabilities"])
        else:
            eff_caps = list(cat["capabilities"])
        entry = {
            "id": str(c.get("id") or f"cred_{uuid.uuid4().hex[:8]}"),
            "name": str(c.get("name") or cat["name"]).strip(),
            "provider_type": ptype,
            "api_key": mask_secret(key) if mask_keys else key,
            "configured": bool(key) or (ptype == "openai_compatible" and bool(str(c.get("base_url") or "").strip())),
            "base_url": str(c.get("base_url") or cat.get("default_base_url") or "").strip(),
            "voice_id": str(c.get("voice_id") or "").strip(),
            "default_model": str(c.get("default_model") or "").strip(),
            "image_model": str(c.get("image_model") or "").strip(),
            "voice_model": str(c.get("voice_model") or "").strip(),
            "capabilities": eff_caps,
            "supported_capabilities": list(cat["capabilities"]),
            "enabled": bool(c.get("enabled", True)),
            "status": str(c.get("status") or "verified"),
            "is_legacy": False,
        }
        out.append(entry)

    # Seamlessly expose existing legacy keys as first-class credentials so zero live setups break!
    for leg_id, ptype, title, setting_key in LEGACY_KEY_MAP:
        val = (settings.get(setting_key) or "").strip()
        if not val:
            continue
        if leg_id in seen_ids or (ptype, val) in seen_provider_keys:
            continue
        cat = PROVIDER_CATALOG[ptype]
        out.append(
            {
                "id": leg_id,
                "name": title,
                "provider_type": ptype,
                "api_key": mask_secret(val) if mask_keys else val,
                "configured": True,
                "base_url": cat.get("default_base_url") or "",
                "voice_id": (settings.get("elevenlabs_voice_id") or "pNInz6obpgDQGcFmaJgB") if ptype == "elevenlabs" else "",
                "default_model": (
                    settings.get("gemini_model") or "gemini-3.5-flash-lite"
                    if ptype == "gemini"
                    else settings.get("claude_model") or "claude-sonnet-4-20250514"
                    if ptype == "claude"
                    else settings.get("openai_model") or "gpt-4o-mini"
                    if ptype == "openai"
                    else "eleven_multilingual_v2"
                ),
                "capabilities": list(cat["capabilities"]),
                "supported_capabilities": list(cat["capabilities"]),
                "enabled": leg_id not in disabled_legacy,
                "status": "verified",
                "is_legacy": True,
            }
        )

    # Respect user-configured priority order cleanly (enabled first in saved order, then remaining)
    if priority_order:
        rank_map = {cid: idx for idx, cid in enumerate(priority_order)}
        out.sort(key=lambda item: (rank_map.get(item["id"], 9999), 0 if item["enabled"] else 1))

    return out


def get_agent_routing(settings: Dict[str, str]) -> Dict[str, Dict[str, Any]]:
    """Returns normalized per-agent primary + fallback routing configuration."""
    base = default_agent_routing()
    try:
        parsed = json.loads(settings.get("agent_routing_json") or "{}")
        if isinstance(parsed, dict):
            for role, defaults in base.items():
                row = parsed.get(role)
                if isinstance(row, dict):
                    merged = dict(defaults)
                    for k in ("primary_cred", "primary_model", "fallback_cred", "fallback_model"):
                        if k in row and row[k] is not None:
                            merged[k] = str(row[k]).strip()
                    if "use_local_fallback" in row:
                        merged["use_local_fallback"] = bool(row["use_local_fallback"])
                    base[role] = merged
    except Exception:
        pass

    # Backward-compat migration from agent_provider_* if agent_routing_json still says "auto"
    creds = get_dynamic_credentials(settings, mask_keys=False)
    for role in ("script", "factcheck", "visual", "analytics"):
        if base[role]["primary_cred"] == "auto":
            old_p = (settings.get(f"agent_provider_{role}") or "auto").strip().lower()
            old_m = (settings.get(f"agent_model_{role}") or "").strip()
            if old_p and old_p != "auto":
                if old_p == "motion_cards":
                    base[role]["primary_cred"] = "local"
                else:
                    match_ptype = "gemini" if old_p == "gemini_imagen" else "openai" if old_p == "openai_image" else old_p
                    match_cred = next((c for c in creds if c["provider_type"] == match_ptype and c["enabled"]), None)
                    if match_cred:
                        base[role]["primary_cred"] = match_cred["id"]
                        if old_m:
                            base[role]["primary_model"] = old_m
    return base


def get_capability_priorities(settings: Dict[str, str]) -> Dict[str, List[str]]:
    """Returns per-capability ('text', 'image', 'voice') ordered credential ID lists."""
    base: Dict[str, List[str]] = {"text": [], "image": [], "voice": []}
    try:
        parsed = json.loads(settings.get("ai_priority_by_cap_json") or "{}")
        if isinstance(parsed, dict):
            for cap in ("text", "image", "voice"):
                val = parsed.get(cap)
                if isinstance(val, list):
                    base[cap] = [str(x).strip() for x in val if str(x).strip()]
    except Exception:
        pass

    # Fallback seed from legacy flat ai_priority_order_json for any capability not explicitly ordered yet
    flat: List[str] = []
    try:
        po = json.loads(settings.get("ai_priority_order_json") or "[]")
        if isinstance(po, list):
            flat = [str(x).strip() for x in po if str(x).strip()]
    except Exception:
        pass
    if flat:
        for cap in ("text", "image", "voice"):
            if not base[cap]:
                base[cap] = list(flat)
    return base


def _default_model_for(cred: Dict[str, Any], capability: str) -> str:
    ptype = cred["provider_type"]
    cat = PROVIDER_CATALOG.get(ptype, PROVIDER_CATALOG["openai_compatible"])
    models = cat.get("models", {}).get(capability) or []
    if capability == "image" and cred.get("image_model"):
        return str(cred["image_model"]).strip()
    if capability == "voice" and cred.get("voice_model"):
        return str(cred["voice_model"]).strip()
    if cred.get("default_model"):
        # Only use cred's default_model if it matches capability (or text-only provider)
        if capability == "text" or any(m["id"] == cred["default_model"] for m in models):
            return cred["default_model"]
    return models[0]["id"] if models else ""


def resolve_capability_chain(
    settings: Dict[str, str],
    agent_role: str,
) -> List[Dict[str, Any]]:
    """Builds the ordered execution & failover chain for an agent role.
    Each item is either:
      {"kind": "credential", "credential": {...}, "model": "...", "tier": "primary"|"fallback"|"auto"}
    or:
      {"kind": "local", "tier": "local"}
    """
    capability = AGENT_CAPABILITY_MAP.get(agent_role, "text")
    routing = get_agent_routing(settings).get(agent_role, default_agent_routing()["script"])
    creds = [
        c
        for c in get_dynamic_credentials(settings, mask_keys=False)
        if c["enabled"] and c["configured"] and capability in c["capabilities"]
    ]
    by_id = {c["id"]: c for c in creds}

    chain: List[Dict[str, Any]] = []
    seen_pairs = set()

    def push_cred(cred: Dict[str, Any], model_override: str, tier: str) -> None:
        m = (model_override or "").strip() or _default_model_for(cred, capability)
        sig = (cred["id"], m)
        if sig in seen_pairs:
            return
        seen_pairs.add(sig)
        chain.append({"kind": "credential", "credential": cred, "model": m, "tier": tier})

    # 1. Primary selection
    prim_id = routing.get("primary_cred", "auto") or "auto"
    prim_model = routing.get("primary_model", "")
    if prim_id == "local":
        chain.append({"kind": "local", "tier": "primary"})
        return chain
    elif prim_id != "auto" and prim_id in by_id:
        push_cred(by_id[prim_id], prim_model, "primary")
    elif prim_id == "auto":
        # Respect user's explicit Per-Capability Priority Order first (Text vs Image vs Voice independently!)
        cap_prios = get_capability_priorities(settings).get(capability) or []

        if cap_prios:
            rank_map = {cid: idx for idx, cid in enumerate(cap_prios)}
            ordered_creds = sorted(creds, key=lambda item: rank_map.get(item["id"], 9999))
            for c in ordered_creds:
                push_cred(c, "", "auto")
            if not chain:
                chain.append({"kind": "local", "tier": "auto"})
                return chain
        elif capability == "text":
            pref = (settings.get("primary_llm") or "claude").strip().lower()
            pref_order = [pref, "claude", "gemini", "openrouter", "openai", "groq", "deepseek", "openai_compatible"]
            for pt in pref_order:
                for c in creds:
                    if c["provider_type"] == pt:
                        push_cred(c, "", "auto")
        elif capability == "image":
            img_pref = (settings.get("image_provider") or "auto").strip().lower()
            pref_order = (
                ["openai", "openrouter", "gemini"]
                if img_pref == "openai_image"
                else ["gemini", "openrouter", "openai"]
            )
            for pt in pref_order:
                for c in creds:
                    if c["provider_type"] == pt:
                        push_cred(c, "", "auto")
            if not chain:
                chain.append({"kind": "local", "tier": "auto"})
                return chain
        elif capability == "voice":
            tts_pref = (settings.get("tts_provider") or "auto").strip().lower()
            pref_order = (
                ["openai", "openrouter", "elevenlabs", "gemini"]
                if tts_pref == "openai_tts"
                else ["elevenlabs", "gemini", "openai", "openrouter"]
            )
            for pt in pref_order:
                for c in creds:
                    if c["provider_type"] == pt:
                        push_cred(c, "", "auto")
            if not chain:
                chain.append({"kind": "local", "tier": "auto"})
                return chain

    # 2. Explicit Configured Fallback #1
    fb_id = routing.get("fallback_cred", "local") or "local"
    fb_model = routing.get("fallback_model", "")
    if fb_id == "local":
        chain.append({"kind": "local", "tier": "fallback"})
        return chain
    elif fb_id != "none" and fb_id in by_id:
        push_cred(by_id[fb_id], fb_model, "fallback")

    # 3. If Primary was missing/disconnected and no fallback credential matched, try remaining capable creds
    if not chain and creds:
        for c in creds:
            push_cred(c, "", "auto_backup")

    # 4. Local Safety Net
    if routing.get("use_local_fallback", True):
        chain.append({"kind": "local", "tier": "local_safety_net"})

    return chain


async def verify_dynamic_credential(cred: Dict[str, Any]) -> Dict[str, Any]:
    """Live-verifies ANY dynamic provider credential against its real upstream API."""
    ptype = str(cred.get("provider_type") or "").strip().lower()
    api_key = str(cred.get("api_key") or "").strip()
    base_url = str(cred.get("base_url") or PROVIDER_CATALOG.get(ptype, {}).get("default_base_url") or "").strip().rstrip("/")
    model = str(cred.get("default_model") or "").strip()

    if ptype == "claude":
        if not api_key:
            return {"ok": False, "message": "Anthropic API key is empty."}
        try:
            from anthropic import AsyncAnthropic

            client = AsyncAnthropic(api_key=api_key)
            m = model or "claude-sonnet-4-20250514"
            await client.messages.create(model=m, max_tokens=12, messages=[{"role": "user", "content": "OK"}])
            return {"ok": True, "message": f"Anthropic Claude verified ({m})"}
        except Exception as exc:
            return {"ok": False, "message": f"Claude error: {str(exc)[:180]}"}

    if ptype == "gemini":
        if not api_key:
            return {"ok": False, "message": "Gemini API key is empty."}
        try:
            from google import genai

            client = genai.Client(api_key=api_key)
            candidates = [model] if model else []
            for m in ("gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.5-flash", "gemini-2.5-flash-lite", "gemini-flash-latest"):
                if m not in candidates:
                    candidates.append(m)
            last_err = ""
            for cand in candidates:
                try:
                    client.models.generate_content(model=cand, contents="Reply OK")
                    return {"ok": True, "message": f"Google Gemini verified ({cand})"}
                except Exception as exc:
                    last_err = str(exc)
                    if "404" in last_err or "NOT_FOUND" in last_err or "no longer available" in last_err.lower():
                        continue
                    return {"ok": False, "message": f"Gemini error: {last_err[:180]}"}
            return {"ok": False, "message": f"Gemini error: {last_err[:180]}"}
        except Exception as exc:
            return {"ok": False, "message": f"Gemini error: {str(exc)[:180]}"}

    if ptype == "elevenlabs":
        from app.services.tts_service import test_elevenlabs_connection

        return await test_elevenlabs_connection({"elevenlabs_api_key": api_key})

    if ptype in ("openai", "openrouter", "groq", "deepseek", "openai_compatible"):
        if ptype != "openai_compatible" and not api_key:
            return {"ok": False, "message": f"{PROVIDER_CATALOG[ptype]['name']} API key is empty."}
        if not base_url:
            return {"ok": False, "message": "Base URL is required for custom OpenAI-compatible endpoint."}
        headers = {"Content-Type": "application/json"}
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"
        if ptype == "openrouter":
            headers["HTTP-Referer"] = "https://studio.awcbd.org"
            headers["X-Title"] = "ReelForge Creator Studio"
        try:
            async with httpx.AsyncClient(timeout=18) as client:
                # 1) Fast /models check (does not burn credits & verifies auth/reachability cleanly!)
                r = await client.get(f"{base_url}/models", headers=headers)
                if r.status_code == 200:
                    data = r.json()
                    count = len(data.get("data", [])) if isinstance(data, dict) else 0
                    label = PROVIDER_CATALOG.get(ptype, {}).get("name", ptype)
                    if ptype == "openai":
                        # OpenAI /models returns 200 even with $0 balance — test tiny completion to catch 429 quota!
                        from openai import AsyncOpenAI

                        oc = AsyncOpenAI(api_key=api_key, base_url=base_url)
                        m = model or "gpt-4o-mini"
                        await oc.chat.completions.create(model=m, messages=[{"role": "user", "content": "OK"}], max_tokens=5)
                        return {"ok": True, "message": f"OpenAI verified ({m})"}
                    return {"ok": True, "message": f"{label} verified ({count} models available)"}
                err_txt = r.text[:180]
                try:
                    j = r.json()
                    err_txt = str(j.get("error", {}).get("message") or j.get("detail") or err_txt)
                except Exception:
                    pass
                return {"ok": False, "message": f"{ptype} error (HTTP {r.status_code}): {err_txt[:180]}"}
        except Exception as exc:
            return {"ok": False, "message": f"{ptype} connection failed: {str(exc)[:180]}"}

    return {"ok": False, "message": f"Unsupported provider type: {ptype}"}


def utc_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


_LIVE_MODELS_CACHE: Dict[str, Tuple[float, Dict[str, Any]]] = {}


def _fmt_price_per_m(raw_val: Any) -> str:
    try:
        v = float(raw_val or 0)
        if v <= 0:
            return "Free"
        per_m = v * 1_000_000
        if per_m < 0.01:
            return f"${per_m:.4f}/1M"
        if per_m < 1.0:
            return f"${per_m:.2f}/1M"
        return f"${per_m:.1f}/1M"
    except Exception:
        return ""


async def fetch_live_provider_models(
    provider_type: str,
    api_key: str = "",
    base_url: str = "",
    force_refresh: bool = False,
) -> Dict[str, Any]:
    """Fetches ALL live models from OpenRouter (460+ text/image/audio), OpenAI, Groq, DeepSeek, or local Ollama."""
    import time

    ptype = (provider_type or "").strip().lower()
    cat = PROVIDER_CATALOG.get(ptype, PROVIDER_CATALOG["openai_compatible"])
    eff_url = (base_url or cat.get("default_base_url") or "").strip().rstrip("/")

    # For providers without a standard /models catalog endpoint, return curated models cleanly
    if ptype not in ("openrouter", "openai", "groq", "deepseek", "openai_compatible") or not eff_url:
        return {
            "ok": True,
            "provider_type": ptype,
            "live_fetched": False,
            "total": sum(len(v) for v in (cat.get("models") or {}).values()),
            "models": cat.get("models") or {"text": []},
        }

    cache_key = f"{ptype}:{eff_url}"
    now = time.time()
    if not force_refresh and cache_key in _LIVE_MODELS_CACHE:
        ts, payload = _LIVE_MODELS_CACHE[cache_key]
        if now - ts < 600:
            return {**payload, "cached": True}

    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    if ptype == "openrouter":
        headers["HTTP-Referer"] = "https://studio.awcbd.org"
        headers["X-Title"] = "ReelForge Creator Studio"

    text_models: List[Dict[str, Any]] = []
    image_models: List[Dict[str, Any]] = []
    voice_models: List[Dict[str, Any]] = []

    try:
        async with httpx.AsyncClient(timeout=20) as client:
            r = await client.get(f"{eff_url}/models", headers=headers)
            if r.status_code != 200:
                return {
                    "ok": False,
                    "provider_type": ptype,
                    "live_fetched": False,
                    "error": f"HTTP {r.status_code}",
                    "total": sum(len(v) for v in (cat.get("models") or {}).values()),
                    "models": cat.get("models") or {"text": []},
                }
            raw_items = r.json().get("data") or []
    except Exception as exc:
        return {
            "ok": False,
            "provider_type": ptype,
            "live_fetched": False,
            "error": str(exc)[:140],
            "total": sum(len(v) for v in (cat.get("models") or {}).values()),
            "models": cat.get("models") or {"text": []},
        }

    for item in raw_items:
        if not isinstance(item, dict):
            continue
        mid = str(item.get("id") or "").strip()
        if not mid:
            continue
        name = str(item.get("name") or mid).strip()
        arch = item.get("architecture") if isinstance(item.get("architecture"), dict) else {}
        out_mods = [str(m).lower() for m in (arch.get("output_modalities") or [])]
        pricing = item.get("pricing") if isinstance(item.get("pricing"), dict) else {}
        p_in = _fmt_price_per_m(pricing.get("prompt")) if pricing else ""
        p_out = _fmt_price_per_m(pricing.get("completion")) if pricing else ""
        low_id = mid.lower()
        is_free = low_id.endswith(":free") or (p_in == "Free" and (not p_out or p_out == "Free"))
        short_badge = "FREE" if is_free else (p_in or p_out or "")
        price_detail = "Free" if is_free else (f"In {p_in} · Out {p_out}" if (p_in and p_out) else (p_in or p_out))

        ctx_len = int(item.get("context_length") or 0)
        ctx_tag = f"{ctx_len // 1000}K" if ctx_len >= 1000 else ""

        is_img = "image" in out_mods or any(
            tok in low_id for tok in ("image", "flux", "dall-e", "imagen", "sdxl", "recraft", "ideogram", "seedream")
        )
        is_music_or_tts_only = any(
            tok in low_id for tok in ("lyria", "tts-1", "whisper", "embedding", "moderation", "rerank")
        )
        is_aud = ("audio" in out_mods or any(tok in low_id for tok in ("-audio", "tts-1", "gpt-audio"))) and ("lyria" not in low_id)
        # Never pollute the Script/Text LLM picker with image-only, music-only (Lyria), or pure audio-only models!
        is_txt = (("text" in out_mods) or (not out_mods)) and not is_img and not is_music_or_tts_only and not (
            "audio" in out_mods and "gpt-audio" in low_id
        )

        meta_bits = [b for b in (price_detail, ctx_tag) if b]
        entry = {
            "id": mid,
            "name": name,
            "label": name,
            "sublabel": f"{mid}" + (f" · {' · '.join(meta_bits)}" if meta_bits else ""),
            "price": short_badge,
            "is_free": is_free,
            "context": ctx_tag,
            "modalities": [
                m
                for m, flag in (("text", is_txt), ("image", is_img), ("voice", is_aud))
                if flag
            ]
            or ["text"],
        }

        if is_img:
            image_models.append(entry)
        if is_aud:
            voice_models.append(entry)
        if is_txt:
            text_models.append(entry)

    # Sort curated favorites first, then alphabetically for effortless discovery
    curated_order = {
        m["id"]: idx
        for cap_list in (cat.get("models") or {}).values()
        for idx, m in enumerate(cap_list)
    }

    def _sort_models(lst: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        return sorted(lst, key=lambda m: (0 if m["id"] in curated_order else 1, curated_order.get(m["id"], 999), m["id"]))

    result = {
        "ok": True,
        "provider_type": ptype,
        "live_fetched": True,
        "total": len(raw_items),
        "counts": {"text": len(text_models), "image": len(image_models), "voice": len(voice_models)},
        "models": {
            "text": _sort_models(text_models) or list((cat.get("models") or {}).get("text") or []),
            "image": _sort_models(image_models) or list((cat.get("models") or {}).get("image") or []),
            "voice": _sort_models(voice_models) or list((cat.get("models") or {}).get("voice") or []),
        },
    }
    _LIVE_MODELS_CACHE[cache_key] = (now, result)
    return {**result, "cached": False}

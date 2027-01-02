# ReelForge Creator Studio

**Self-Hosted Autonomous Short-Form Video Production, Multi-Brand OAuth Publisher & 2-Way AI Studio**

Automates the full vertical video workflow — from dynamic brand onboarding and trend analysis to AI scripting, neural EN/বাংলা voiceovers, HD 1080×1920 rendering, 1-tap Web/Telegram/Client approvals, multi-channel OAuth publishing, and self-learning growth analytics.

---

## Core Workflow

```text
Brand Scan / Trends → AI Script & Fact-Check → EN/BN Voice + Adaptive HD Render
      → Web / Telegram / Client Link Approval → Auto-Publish (FB · IG · YT · TikTok)
      → Growth Insights & Auto-Evolving Skills
```

---

## Key Features

### 1. Autonomous Video Studio & Dynamic Brand Kit
- **Zero-Static Brand Onboarding:** Scan any Website URL or Facebook Page to build your Brand Kit (logo watermark, colors, slogan, contact info, niche peers & paired topics/hooks).
- **Adaptive Visuals & Voice:** Auto-adaptive scene layouts (plus 5 presets), neural EN/বাংলা TTS (ElevenLabs, OpenAI, free Edge-TTS), word-highlighted ASS captions, auto-ducked BGM, and custom covers.
- **Editable Script Pipeline:** Drag-and-drop script queue ordering, inline script editing/deletion, and dynamic **Slots × Interval** script generation.
- **Per-Brand 24/7 Control:** Run multiple isolated brand workspaces with per-brand **Active / Pause** toggles and multi-slot daily schedules.

### 2. Global Multi-Account Social Vault & AI Router
- **1-Click Multi-Account & Multi-App OAuth:** Connect multiple pages/channels and multiple Developer Apps globally for **Facebook Page Reels, Instagram Reels, YouTube Shorts, and TikTok** — assign per brand in 1 click.
- **Dynamic AI Credentials Vault:** Connect **OpenRouter, Gemini, Claude, OpenAI, DeepSeek, Groq, ElevenLabs, or Ollama** with per-capability priority ordering (**Text / Image / Voice**), live model sync, and 3-tier automatic failover to built-in local engines.
- **Built-in AI Troubleshooter:** Audits connected accounts, API keys, and recent render/publish errors to give instant fix steps in EN/বাংলা.

### 3. Global 2-Way Telegram Remote (Multi-Bot & Multi-User)
- **Multi-Bot & Multi-User (`+ Add Row`):** Manage multiple Telegram bots globally with role-based team users (`Admin`, `Approver`, `Viewer`).
- **Auto Cover & Caption Phone Uploads:** Send any video to your bot — missing cover thumbnails, titles, captions, and hashtags are auto-generated and queued for 1-tap approval.
- **Token-Optimized 2-Way AI Chat (Data-Only Guardrail):** Manage approvals, caption edits, topic ideas, growth runs, and status checks via Telegram text chat — strictly blocking source-code or feature-change requests.

### 4. Business-Grade Governance & Client Collaboration
- **Client Approval Share Links (`/share/<token>`):** Share read-only video/cover/caption review links requiring **zero login** — clients 1-click **Approve** or **Request Changes** with instant Telegram team alerts.
- **Monthly AI Cost Guard:** Real-time monthly USD spend meter, provider breakdown, Telegram warning alerts (`50%–100%`), and optional **Hard-Stop** auto-fallback to free local engines.
- **Team Activity & Audit Trail:** Unified timeline tracking Web Studio, Telegram, Client Link, and System actions across brands.
- **Smart Growth & Auto-Backup:** Configurable growth interval (`1–7 days`), regional peer & recency/view filters, auto-evolving Agent Skills with 1-click rollback, and automated local + **Google Drive** DB backups with retention pruning.

---

## Tech Stack

| Layer | Stack |
| :--- | :--- |
| **Backend** | Python 3.12+, FastAPI (`v3.0`), Async 24/7 Scheduler, FFmpeg/FFprobe, Pillow, Edge-TTS |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Recharts, `lucide-react` (Dark/Light · EN/বাংলা) |
| **Database** | **Prod:** MySQL 8.0+ / MariaDB 10.5+ (`utf8mb4`) · **Dev:** SQLite (`WAL`) — **16 auto-migrated tables** |
| **Integrations** | Meta Graph API (FB/IG), YouTube Data & Thumbnails API, TikTok API, Telegram Bot API, Google Drive API, Postiz, ManyChat |

---

## Quick Start & Deployment

**Local Development (Windows):**
```powershell
.\start-studio.ps1
# Open http://127.0.0.1:8000
```

**Production VPS Deployment:**
See [DEPLOY_VPS.md](./DEPLOY_VPS.md) for Docker Compose setups:
- **Standalone + Caddy HTTPS + MySQL 8:** `docker compose up -d --build`
- **Virtualmin/Apache + Host MariaDB:** `docker compose -f docker-compose.virtualmin.yml up -d --build`

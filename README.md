# ReelForge Creator Studio

**Self-Hosted Autonomous Short-Form Video Production, Dynamic Brand Studio, Multi-Channel Auto-Publishing & Self-Learning Growth Platform (Multi-Tenant SaaS Edition)**

ReelForge Creator Studio automates the complete short-form vertical video lifecycle — from dynamic Website/Facebook Page brand onboarding and viral outlier discovery to fact-checked scripting, neural English/Bengali voiceovers, HD 1080×1920 rendering with brand logo compositing, 1-tap Telegram/Web approval, 1-click OAuth multi-platform publishing, real-time visual pipeline debugging, and token-optimized self-learning analytics.

---

## 1. Project Overview & Core Objective

Modern businesses, creator teams, and agencies spend hours every week researching topics, writing non-salesy scripts, recording voiceovers, styling captions, branding vertical videos, and cross-posting across social platforms. **ReelForge Creator Studio** unifies the entire workflow into a single self-hosted, multi-tenant web application built for 24/7 cloud or VPS operation — designed for both technical operators and non-technical business users.

### Dual-Mode Production Architecture
- **Mode 1 — Autonomous AI Video Studio:** Scans your website or connected Facebook Page to build a dynamic brand profile, pairs customer-first topics with relevant opening hooks, writes fact-checked scripts, synthesizes English/বাংলা neural voiceovers with auto-ducked royalty-free background music, composites your brand logo & slogan into 1080×1920 HD videos, and delivers previews to Telegram or Web for 1-tap approval before scheduled publishing.
- **Mode 2 — Direct Upload & Unified Multi-Channel Scheduler:** Upload pre-edited vertical videos directly from the web studio or by sending a video to your private Telegram Bot — with automatic cover thumbnail extraction, per-channel preview, and scheduled publishing across **Facebook Page Reels, Instagram Reels, YouTube Shorts, and TikTok**.

---

## 2. Core Modules & Capabilities

```text
[1. Dynamic Brand Onboarding (Website / Facebook Page) & Viral Outlier Radar]
                                     ↓
[2. Smart Topic-Hook Pairing, Multi-Provider AI Vault & Fact-Checked Scripting]
                                     ↓
[3. Neural EN/BN Voiceover, Auto-Ducked BGM, Brand Logo & HD Vertical Render]
                                     ↓
[4. Content Calendar, Quick Editor & 1-Tap Telegram/Web Approval → OAuth Auto-Publish]
                                     ↓
[5. Visual Pipeline Debugger, 24/7 Master Monitor & 3-Day Self-Learning Growth Engine]
```

### Module 1 — Dynamic Brand Kit, Website/Page Scanner & Content Strategy (`Settings → Brand, Skills & Prompts`)
- **Zero-Static Auto-Brand Builder:** Paste **any** website URL or click **Import Facebook Page** to automatically scrape verified services, download the brand logo, extract contact info & address, discover niche growing brands, and generate paired Customer-First topics & matching hooks — 100% editable or clearable anytime.
- **Brand Kit & Contact Directory:** Upload transparent PNG logos with live 9:16 watermark positioning (`Top-L`, `Top-R`, `Bot-R`, `Off`), brand color accents, slogan outro, fixed hashtags, and smart contact usage policies (`Only When Relevant`, `Always`, `Reference Only`).
- **Configurable Content Strategy:** Dynamically switch between **Customer-First · Business-Second (90% pure audience value / 10% soft pull)**, **Pure Value & Education (100%)**, **Case-Study Proof (80%)**, **Product Spotlight (65%)**, or a **Custom Value Ratio**.

### Module 2 — Dynamic AI Credentials Vault & Capability-Filtered Agent Router (`Settings → AI & Voice`)
- **8 Dynamic AI & Voice Providers:** Add, verify, and reuse credentials across **OpenRouter** (e.g., DeepSeek V4.1 Flash, Claude, GPT), **Google Gemini**, **Anthropic Claude**, **OpenAI GPT**, **DeepSeek Direct**, **Groq**, **ElevenLabs**, and **Custom OpenAI-Compatible / Ollama** endpoints.
- **1-Key Multi-Agent Reuse & Capability Filtering:** Reuse a single API key across multiple agents while strictly filtering models by role capability (**Writing/Reasoning**, **Image Art**, **Studio Voice**).
- **3-Tier Automatic Failover:** Configure independent **Primary → Backup Cloud → Built-in Free Local Tool** chains per agent (*Script & Hook, Fact-Check QA, Visual & Cover, Voiceover, Growth Coach*).
- **Dynamic Cascading Voice Catalog:** Selecting a voice engine automatically loads real Male/Female English & বাংলা voices (including live `GET /v1/voices` discovery for ElevenLabs, OpenAI TTS voices, and free built-in neural voices).

### Module 3 — Smart Topic-Hook Relevance & Video Studio (`Create Video` & `Trending Ideas`)
- **Smart Topic-Hook Relevance Engine (`content_selector_service.py`):**
  - **Auto-Topic:** Prioritizes unused brand-aligned topics from Brand Scan & Growth Insights while skipping the last 5 used topics to prevent repetition.
  - **Auto-Hook:** Matches directly paired or keyword-relevant hooks for the selected topic first; if none matches, automatically crafts a fresh, cohesive 2-second hook tailored to that exact topic, brand, and caption — never gluing unrelated hooks onto a video.
- **HD Vertical Rendering & Quick Editor:** 5 visual preset styles (*Motion Cards, Blocky 3D, Stick Figures, Linocut, Mascot Cats*), word-highlighted ASS captions, royalty-free auto-ducked BGM (`sidechaincompress`), custom cover upload/preview, and in-app scene-by-scene editing with 1-click MP4 re-rendering.

### Module 4 — 1-Click OAuth Multi-Channel Publishing, Calendar & Telegram Remote (`Calendar` & `Ready to Post`)
- **1-Click Social Sign-In (OAuth 2.0):** Guided connection modals with direct developer console links for **YouTube Shorts (Google OAuth + YouTube Thumbnails API)**, **Facebook Page Reels (Meta Page Selector)**, **Instagram Reels (Direct/Business OAuth + ManyChat Keyword Auto-DM)**, and **TikTok**, plus optional **Postiz** or **Custom Webhook** dispatch.
- **Partial-Failure Recovery & Daily Telegram Status Alerts:** Tracks per-channel publish results, allows 1-click per-channel **Retry**, and sends daily Telegram publish digests + instant error alerts with actionable fix hints.
- **Interactive Content Calendar:** Month/Week visual planner with click-to-schedule time pickers and drag-and-drop rescheduling.
- **2-Way Telegram Remote:** Inline `Approve & Schedule` / `Decline` buttons on rendered previews plus direct mobile video upload ingestion.

### Module 5 — Visual Execution Logs & Token-Optimized 3-Day Self-Learning Growth (`Runs & Logs` & `Growth & Insights`)
- **Interactive Node-to-Node Pipeline Canvas:** Live directional graph showing per-stage status, blinking active nodes, execution timing (`ms`/`s`), structured logs, human-friendly error diagnosis, and 1-click **Retry** / **Clone V2**.
- **24/7 Master Background Workflow Monitor:** Real-time visibility and manual triggers for all 6 scheduled services (*Daily Viral Scan, Auto-Pilot Reels, Telegram 30s Listener, Peak Auto-Publisher, 3-Day Growth Loop, Daily DB Backup + Cloud Sync*).
- **Token-Optimized 3-Day Dual-Analytics & Auto-Learning Skills:**
  1. Syncs live reach & engagement from connected YouTube, Facebook, and Instagram accounts.
  2. Benchmarks against tracked **Growing Brands** & breakout outliers.
  3. Compresses metrics in **0-token Python** (saving ~85–94% AI token cost).
  4. Runs **1 single batch AI call** to generate brand-aligned paired topics/hooks, growth lessons, and skill upgrades.
  5. **Auto-applies Agent Skill updates** with full version history (`v1 → v2 → ...`) and **1-click Rollback**.

### Module 6 — Multi-Tenant SaaS Security, Retention & Google Drive Auto-Backup (`Team & Access`)
- **Admin Approval Gate & Team Provisioning:** Self-service signup (`/?mode=register`) blocked (`403`) until Admin approval, plus Admin **Add Member** provisioning with password generator, brute-force rate limiting (`429`), PBKDF2-SHA256 password hashing, HMAC-SHA256 signed tokens, and 6-digit password reset codes.
- **Multi-Brand Workspaces:** Complete data isolation (`user_id`, `workspace_id`) across reels, hooks, topics, lessons, outliers, and intelligence runs.
- **Automatic Database Backup Retention & Google Drive Cloud Sync:** Scheduled daily backups with configurable local retention (`keep N days` / `max local files` / `delete local after Drive upload`), 1-click **Google Drive OAuth** auto-upload with automatic cloud pruning, and an interactive 4-step setup guide modal.

---

## 3. Technology Stack & Architecture

| Layer | Technologies & Services |
| :--- | :--- |
| **Backend** | Python 3.12+, FastAPI (`v3.0.0`), Uvicorn (ASGI), Async 24/7 Background Scheduler |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Recharts, `lucide-react` (macOS Frosted Glass UI · Dark & Light Modes · Bilingual EN/বাংলা) |
| **Media & Audio Pipeline** | FFmpeg / FFprobe (H.264, ASS Kinetic Captions, Sidechain Auto-Duck BGM), Pillow (Logo & Slogan Compositing), Edge-TTS |
| **Database** | **Production:** **MySQL 8.0+ / MariaDB 10.5+** (`utf8mb4_unicode_ci`) <br> **Local Development:** SQLite (`WAL` mode) |
| **AI & Voice Providers** *(Dynamic UI Vault)* | OpenRouter, Google Gemini, Anthropic Claude, OpenAI GPT, DeepSeek, Groq, ElevenLabs, Custom OpenAI-Compatible / Ollama |
| **Social, Backup & Messaging APIs** *(OAuth + UI Test)* | Meta Graph API (Facebook Page Reels & Instagram Reels), YouTube Data API v3 + Thumbnails API, TikTok Content Posting API, Google Drive API v3, Telegram Bot API, Postiz, ManyChat |
| **Infrastructure & DevOps** | Multi-stage Docker, Docker Compose (Standalone Caddy HTTPS or Virtualmin/Apache + Host MariaDB), Automated Local + Google Drive Backups |

### Database Schema (13 Normalized Tables — SQLite Dev / MySQL & MariaDB Prod)
`users`, `workspaces`, `user_settings`, `reels`, `hook_bank`, `content_map`, `lessons`, `research_outliers`, `pipeline_logs`, `scheduler_runs`, `password_reset_codes`, `skill_evolutions`, and `intelligence_runs` — all auto-migrated cleanly on startup for both SQLite and MySQL/MariaDB.

---

## 4. Quick Start & Production Deployment

### Local Development (Windows)
```powershell
.\start-studio.ps1
```
Open **http://127.0.0.1:8000**

Configure initial admin credentials via environment variables (`DEFAULT_ADMIN_EMAIL`, `DEFAULT_ADMIN_PASSWORD`) or update your password immediately after first sign-in in **Team & Access**.

### Production VPS Deployment
See [DEPLOY_VPS.md](./DEPLOY_VPS.md) for complete instructions covering both:
1. **Standalone Docker + MySQL 8.0 + Automatic HTTPS (Caddy):** `docker compose up -d --build`
2. **Existing Virtualmin + Apache + Host MariaDB (Rocky Linux / AlmaLinux / Ubuntu):** `docker compose -f docker-compose.virtualmin.yml up -d --build`

# ReelForge Creator Studio

**Self-Hosted Autonomous Short-Form Video Production, Multi-Channel Publishing & Growth Analytics Platform (SaaS Edition)**

ReelForge Creator Studio automates the end-to-end short-form video lifecycle — from viral trend discovery and AI-assisted scriptwriting to automated HD vertical video rendering, human-in-the-loop approval, multi-platform scheduled publishing, n8n-style workflow observability, and self-learning performance analytics.

---

## 1. Project Overview & Core Objective

Modern creator teams and digital agencies spend hours every week researching topics, drafting scripts, recording voiceovers, burning captions, formatting vertical reels, and manually cross-posting across social platforms. **ReelForge Creator Studio** consolidates this entire pipeline into a single self-hosted, multi-tenant web application designed for 24/7 VPS operation.

### Dual-Mode Production Architecture
- **Mode 1 — Autonomous AI Video Factory:** Continuously scans niche trends, generates fact-checked scripts, synthesizes natural English/Bengali voiceovers with auto-ducked royalty-free background music, renders 1080×1920 HD reels with animated word-synced captions, and routes drafts to Telegram or Web for 1-tap human approval before scheduled publishing.
- **Mode 2 — Direct Upload & Multi-Channel Scheduler:** Enables creators to upload pre-edited videos directly from the web dashboard or via their private Telegram Bot, auto-generating thumbnails and scheduling unified distribution across **Facebook Page Reels, Instagram Reels, YouTube Shorts, and TikTok**.

---

## 2. Core Pipeline & Modules

```text
[1. Viral Trend Discovery & Strategy]
                 ↓
[2. AI Scripting, Fact-Check, Neural TTS, Auto-Ducked BGM & FFmpeg HD Render]
                 ↓
[3. Content Calendar, Quick Editor & 1-Tap Telegram/Web Approval → Multi-Channel Auto-Publish]
                 ↓
[4. n8n-Style Execution Debugger, 24/7 Master Workflow Monitor & +3d Self-Learning Analytics]
```

### Module 1 — Trend Research & Content Strategy (`Trending Ideas`)
- **Outlier Radar:** Scans breakout short-form videos (`10×+` baseline views) via YouTube Data API v3 and extracts high-retention opening hooks.
- **Hook Bank & Content Map:** Organizes proven hooks and prioritized topics per workspace with 1-click launch into video production.

### Module 2 — Automated Video Processing & Editing (`Create Video Studio`)
- **Multi-LLM Script & Fact-Check Pipeline:** Supports **Claude (Anthropic)**, **Google Gemini**, and **OpenAI GPT** with automatic claim verification and rewrites — plus a zero-API built-in smart engine for immediate out-of-the-box operation.
- **Voiceover & Royalty-Free BGM Engine:** Built-in free neural TTS (English & Bengali) plus optional **ElevenLabs** studio voices, mixed with synthesized royalty-free background music using FFmpeg `sidechaincompress` auto-ducking.
- **HD Rendering & Kinetic Captions:** 5 visual preset styles (*Motion Cards, Blocky 3D, Stick Figures, Linocut, Mascot Cats*), configurable resolution/FPS/quality, smooth Ken Burns motion, and word-highlighted ASS subtitles.
- **In-App Quick Editor & Re-Render:** Edit titles, captions, hashtags, schedule date/time, target channels, BGM mood, or scene-by-scene narration with 1-click MP4 re-rendering.

### Module 3 — Visual Content Calendar, Remote Approval & Auto-Publishing (`Calendar` & `Ready to Post`)
- **Interactive Content Calendar:** Month/Week planner inspired by Meta Business Suite with drag-and-drop rescheduling and click-to-schedule time pickers.
- **2-Way Telegram Remote:** Delivers rendered video previews with inline `Approve & Schedule` / `Decline` buttons and ingests direct mobile video uploads automatically.
- **Multi-Channel Publishing:** Direct connectors for **Facebook Page Reels**, **Instagram Reels (+ ManyChat safe keyword Auto-DM)**, **YouTube Shorts**, and **TikTok**, plus optional unified dispatch via **Postiz**.

### Module 4 — Workflow Observability, Logs & Growth Analytics (`Runs & Logs` & `Growth & Insights`)
- **n8n-Style Node-to-Node Execution Canvas:** Interactive visual graph displaying live status, execution duration (`ms`/`s`), directional flow, and node-level logs across every 8-stage video pipeline.
- **24/7 Master System Workflow Monitor:** Real-time observability for all 6 continuous background jobs (*Daily Viral Scan, Auto-Pilot Reels, Telegram 30s Listener, Peak Auto-Publisher, +3d Growth Loop, Daily DB Backup*) with manual node triggers and error logs.
- **Smart Error Diagnosis & 1-Click Recovery:** Maps technical failures (invalid keys, API quota limits, FFmpeg issues, network timeouts) to actionable remediation steps with 1-click **Retry**, **Clone V2**, and debug report export.
- **Growth & Insights (+3d Feedback Loop):** Live social metrics sync, engagement conversion rates (Save/Share/Follow/HIT%), channel reach breakdown, style & language impact comparison, top video leaderboard, and automated lesson extraction fed back into future scripts.

### Module 5 — Multi-Tenant SaaS Security & Workspace Isolation (`Team & Access`)
- **Admin Approval Gate & Member Onboarding:** Supports self-service registration invite links (`/?mode=register`) gated behind admin approval (`403` until approved) as well as direct admin provisioning (**Add Member** with strong password generator and credential copy).
- **Multi-Brand Workspaces:** Complete data isolation (`user_id`, `workspace_id`) across reels, hooks, topics, lessons, and research per brand or client.
- **Production Safeguards:** PBKDF2-SHA256 password hashing, HMAC-SHA256 signed tokens, brute-force login rate limiting (`429`), 6-digit password reset codes, and automated downloadable database backups.

---

## 3. Technology Stack & Architecture

| Layer | Technologies & Services |
| :--- | :--- |
| **Backend** | Python 3.12+, FastAPI, Uvicorn (ASGI), Async 24/7 Background Scheduler |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, `lucide-react` (macOS Frosted Glass UI · Dark & Light Themes · Bilingual EN/BN) |
| **Media & Audio Pipeline** | FFmpeg / FFprobe (H.264, ASS Kinetic Captions, Sidechain Auto-Duck BGM), Pillow, Edge-TTS |
| **Database** | **Production:** **MySQL 8.0+** (normalized relational schema) <br> **Local Development:** SQLite (WAL mode) for zero-config portability |
| **AI & Voice APIs** *(UI-configurable + live test)* | Anthropic Claude, Google Gemini, OpenAI GPT, ElevenLabs |
| **Social & Automation APIs** *(UI-configurable + live test)* | Meta Graph API (Facebook Page Reels & Instagram Reels), YouTube Data API v3, TikTok Content Posting API, Postiz, ManyChat, Telegram Bot API |
| **Infrastructure & DevOps** | Docker (multi-stage build), Docker Compose, Caddy (automatic Let's Encrypt HTTPS SSL), Automated Backups |

### Database Strategy (Local SQLite → Production MySQL 8.0+)
- Local development uses file-based SQLite (`WAL` mode) for zero-dependency onboarding.
- **Production deployments target MySQL 8.0+.** All 11 relational tables (`users`, `workspaces`, `user_settings`, `reels`, `hook_bank`, `content_map`, `lessons`, `research_outliers`, `pipeline_logs`, `scheduler_runs`, `password_reset_codes`) use standard relational foreign keys and workspace-scoped columns designed for clean MySQL production deployment.

---

## 4. Quick Start & VPS Deployment

### Local Development (Windows)
```powershell
.\start-studio.ps1
```
Open **http://127.0.0.1:8000**

- **Default First-Run Admin Credentials:** `admin@reelforge.ai` / `Admin@1234` *(change immediately in **Team & Access** upon first login)*

### Production VPS Deployment (Docker + Automatic HTTPS)
See [DEPLOY_VPS.md](./DEPLOY_VPS.md) for full server setup instructions.

```bash
cp .env.example .env
# Configure DOMAIN=studio.yourdomain.com and TZ=Asia/Dhaka in .env
docker compose up -d --build
```

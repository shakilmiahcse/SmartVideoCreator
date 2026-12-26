# ReelForge AI — Autonomous Reel Factory Studio (VPS Edition)

Self-hosted, business-grade autonomous short-form video creation & publishing studio built with **FastAPI + SQLite + FFmpeg + Neural TTS + React/Tailwind**.

## Key Features
- **VPS Authentication + Admin Approval Gate:** Users can sign up, but newly registered accounts are strictly locked (`403 Forbidden`) until an Admin approves them inside **Admin Approvals**.
- **Dark Mode & Light Mode:** Instant high-contrast Dark/Light workspace switching.
- **Interactive Graphical Tech Tour:** Built-in 6-step illustrated SVG walkthrough (English & বাংলা) explaining every agent and linking directly to each workspace tab.
- **In-UI API Keys Vault:** Configure & live-test **Claude (Anthropic)**, **Gemini**, **OpenAI**, **ElevenLabs**, **Edge-TTS (Free EN & বাংলা)**, **Telegram Bot**, **YouTube Data API v3**, **Postiz**, **Meta Graph API**, and **ManyChat** right inside the UI.
- **10-Agent Autonomous Pipeline:** Outlier Research → Hook Bank → Strategy Content Map → Claude Script → Fact-Check & Rewrite → Neural Voiceover & Word Timings → 1080×1920 Visual Renderer (5 styles) → Vision Frame QA → FFmpeg Kinetic Caption Compositor → 1-Tap Approval → +3 Day Analytics & Self-Learning Loop.

## Default First-Run Admin Login
- **Email:** `admin@reelforge.ai`
- **Password:** `Admin@1234`
*(Change immediately inside **Admin Approvals → Change Password** after deploying to your VPS!)*

## Quick Start (Windows Local)
```powershell
.\start-studio.ps1
```
Open **http://127.0.0.1:8000**.

## VPS Deployment (Ubuntu / Debian Linux)
```bash
# 1. Install system dependencies
sudo apt update && sudo apt install -y python3 python3-venv python3-pip ffmpeg nodejs npm git

# 2. Build frontend
cd frontend && npm install && npm run build && cd ..

# 3. Install backend dependencies & run
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
cd backend && ./.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
```
Put Nginx/Caddy with HTTPS in front of port `8000` for production VPS SSL.

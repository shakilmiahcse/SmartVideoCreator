# ReelForge Creator Studio — 1-Command VPS Deployment Guide

## Requirements
- Ubuntu 22.04 / 24.04 VPS (2 vCPU, 2–4 GB RAM recommended)
- Docker & Docker Compose installed
- A domain name (e.g. `studio.yourdomain.com`) with an `A` record pointing to your VPS IP

## Quick Start (1-Command Deploy with Free Automatic HTTPS)

```bash
# 1. Clone or upload project folder to your VPS
cd /opt/reelforge

# 2. Configure your domain & timezone
cp .env.example .env
nano .env   # Set DOMAIN=studio.yourdomain.com and TZ=Asia/Dhaka

# 3. Launch Studio + Automatic HTTPS SSL (Caddy) + 24/7 Background Scheduler
docker compose up -d --build
```

Open `https://studio.yourdomain.com`!

## Default Admin Login (Change Immediately!)
- **Email:** `admin@reelforge.ai`
- **Password:** `Admin@1234`
- Go to **Team & Access** right after login to change your password and manage backups.

## Built-In Production Safeguards
- **24/7 Background Auto-Engine:** Polls Telegram approvals & direct uploads every 30s, runs daily Auto-Pilot at your configured time, publishes due reels on schedule, and syncs live social metrics daily.
- **Automatic Daily Backups:** Snapshots `reelforge.db` safely into `backend/data/backups/` (downloadable directly from **Team & Access → Automatic Database Backups**).
- **Brute-Force Protection:** Automatic rate limiting locks repeated failed login attempts.
- **Persistent Storage:** All videos, thumbnails, settings, and backups live in `./backend/data`.

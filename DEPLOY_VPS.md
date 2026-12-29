# ReelForge Creator Studio — Production VPS Deployment Guide

Supports both **Standalone VPS (Docker + MySQL 8.0 + Caddy Auto-HTTPS)** and **Existing Virtualmin / Apache + Host MariaDB** deployments.

---

## 1. VPS Prerequisites
- **OS:** Ubuntu 22.04/24.04 LTS, Rocky Linux 9, or AlmaLinux 9 (2 vCPU, 4 GB RAM, 30+ GB SSD recommended for FFmpeg HD video rendering)
- **Domain:** Point an `A` record (e.g., `studio.yourdomain.com`) to your VPS public IPv4 address
- **Firewall:** Open ports `22` (SSH), `80` (HTTP), and `443` (HTTPS)

---

## 2. Option A — Standalone VPS (Docker + MySQL 8.0 + Auto HTTPS via Caddy)

```bash
# Install Docker if needed
curl -fsSL https://get.docker.com | sh

# Clone & configure environment
git clone https://github.com/shakilmiahcse/SmartVideoCreator.git /opt/reelforge
cd /opt/reelforge
cp .env.example .env

# Generate a strong 64-char JWT secret
sed -i "s|CHANGE_ME_GENERATE_A_RANDOM_64_HEX_CHARACTER_SECRET_KEY_HERE_1234|$(openssl rand -hex 32)|" .env

# Edit DOMAIN, ALLOWED_ORIGINS, MySQL passwords, and Admin credentials
nano .env

# Build & launch MySQL 8.0 + ReelForge Studio + Automatic HTTPS (Caddy)
docker compose up -d --build
```

Verify health:
```bash
docker compose ps
curl -s http://127.0.0.1:8000/api/livez
```
Expected response:
```json
{"status":"ok","db_engine":"mysql","ffmpeg":true,"timestamp":"..."}
```

---

## 3. Option B — Existing Virtualmin + Apache + Host MariaDB/MySQL

Use `docker-compose.virtualmin.yml` when Apache already occupies ports `80`/`443` and MariaDB/MySQL runs on host port `3306`:

1. **Create MariaDB Database & User on Host:**
   ```sql
   CREATE DATABASE reelforge CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'reelforge'@'127.0.0.1' IDENTIFIED BY 'STRONG_DB_PASSWORD';
   CREATE USER 'reelforge'@'localhost' IDENTIFIED BY 'STRONG_DB_PASSWORD';
   GRANT ALL PRIVILEGES ON reelforge.* TO 'reelforge'@'127.0.0.1';
   GRANT ALL PRIVILEGES ON reelforge.* TO 'reelforge'@'localhost';
   FLUSH PRIVILEGES;
   ```
2. **Allow Apache Reverse Proxy on SELinux (Rocky/AlmaLinux):**
   ```bash
   sudo setsebool -P httpd_can_network_connect 1
   ```
3. **Configure `.env` (`MYSQL_HOST=127.0.0.1`, `APP_PORT=8120`, `DOMAIN=studio.yourdomain.com`, `ALLOWED_ORIGINS=https://studio.yourdomain.com`) and launch:**
   ```bash
   docker compose -f docker-compose.virtualmin.yml up -d --build
   curl -s http://127.0.0.1:8120/api/livez
   ```
4. **Apache SSL VirtualHost Directives (Virtualmin → Web Configuration → Configure SSL Website → Edit Directives):**
   ```apache
   ProxyPreserveHost On
   ProxyRequests Off
   ProxyTimeout 600
   RequestHeader set X-Forwarded-Proto "https"
   ProxyPass /.well-known !
   ProxyPass / http://127.0.0.1:8120/
   ProxyPassReverse / http://127.0.0.1:8120/
   ```
   *(Keeping `ProxyPass /.well-known !` before `ProxyPass /` ensures Virtualmin Let's Encrypt SSL auto-renewal continues working seamlessly.)*

---

## 4. 1-Click Social & Google Drive OAuth Redirect URIs

You can configure OAuth apps either via `.env` (shared across all workspaces) or directly inside the web UI (**Settings & Apps** / **Team & Access → Backups**):

| Integration | Callback Redirect URI |
| :--- | :--- |
| **YouTube Shorts (Google OAuth)** | `https://YOUR_DOMAIN/api/oauth/youtube/callback` |
| **Google Drive Auto-Backup** | `https://YOUR_DOMAIN/api/oauth/gdrive/callback` *(reuses YouTube Google Client ID/Secret automatically if left blank)* |
| **Facebook Page & IG Business** | `https://YOUR_DOMAIN/api/oauth/meta/callback` |
| **Instagram Direct Login** | `https://YOUR_DOMAIN/api/oauth/instagram/callback` |
| **TikTok Creator OAuth** | `https://YOUR_DOMAIN/api/oauth/tiktok/callback` |

---

## 5. Production Maintenance, Backups & Disk Hygiene

### Updating to Latest Git Release
```bash
# First time only (if repo is owned by a Virtualmin user like `studio` and pulled as `root`):
git config --global --add safe.directory /home/studio/reelforge

cd /home/studio/reelforge
git pull
docker compose -f docker-compose.virtualmin.yml up -d --build
```

### Automatic Backups & Storage Protection
- **Auto-Clean Policy:** Configure local backup retention (`Keep 3 Days` / `Max 5 Local Files`) and optional **Delete Local After Drive Sync** in **Team & Access → Automatic Database Backups**.
- **Google Drive Cloud Sync:** Connect Google Drive in **Team & Access** (step-by-step guide modal included) to automatically upload daily snapshots and prune expired Drive backups.
- **Reclaim Docker Build Cache Space (if VPS disk runs low):**
  ```bash
  docker builder prune -af
  docker image prune -af
  df -h
  ```
- **View Live Container Logs:**
  ```bash
  docker compose -f docker-compose.virtualmin.yml logs -f --tail=120 reelforge
  ```

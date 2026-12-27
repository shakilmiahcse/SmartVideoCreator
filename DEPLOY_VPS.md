# ReelForge Creator Studio — Production VPS Deployment Guide (Docker + MySQL 8.0 + Auto HTTPS)

## 1. VPS Prerequisites
- **OS:** Ubuntu 22.04 / 24.04 LTS (2 vCPU, 4 GB RAM, 30+ GB SSD recommended for FFmpeg HD video rendering)
- **Domain:** Point an `A` record (e.g., `studio.yourdomain.com`) to your VPS public IPv4 address
- **Firewall:** Open ports `22` (SSH), `80` (HTTP), and `443` (HTTPS)

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

---

## 2. Install Docker & Docker Compose (if not installed)
```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
newgrp docker
```

---

## 3. Configure `.env` & Launch in 1 Command
```bash
cd /opt/reelforge
cp .env.example .env

# Generate a strong JWT secret automatically
sed -i "s|CHANGE_ME_GENERATE_A_RANDOM_64_HEX_CHARACTER_SECRET_KEY_HERE_1234|$(openssl rand -hex 32)|" .env

# Edit your domain, MySQL passwords, and Admin credentials
nano .env

# Build & launch MySQL 8.0 + ReelForge Studio + Automatic HTTPS (Caddy)
docker compose up -d --build
```

Verify everything is healthy:
```bash
docker compose ps
curl -s http://127.0.0.1:8000/api/livez
```
Expected response:
```json
{"status":"ok","db_engine":"mysql","ffmpeg":true,"timestamp":"..."}
```

Open **`https://studio.yourdomain.com`** in your browser!

---

## 4. Production Features Included Out-of-the-Box
- **MySQL 8.0+ Storage:** Persistent `mysql_data` Docker volume with `utf8mb4_unicode_ci` (full Bengali & emoji support).
- **Automatic Free HTTPS SSL:** Caddy automatically issues and renews Let's Encrypt certificates and supports up to 500 MB direct video uploads.
- **Linux Bengali & Latin Fonts:** Docker image pre-installs `fonts-noto-core`, `fonts-noto-extra`, and `fonts-dejavu-core` for crisp English & বাংলা video rendering and captions.
- **24/7 Background Auto-Engine:** Runs inside FastAPI lifespan (`--workers 1` ensures zero duplicate scheduler ticks!) for 30s Telegram sync, daily Auto-Pilot reels, peak auto-publishing, +3d metrics sync, and daily backups.
- **Security Hardening:** HTTPS-aware `HttpOnly` auth cookies, brute-force login rate limiting, Admin Approval Gate for new signups, and 6-digit password reset codes.

---

## 5. Useful Production Operations
```bash
# View live logs
docker compose logs -f reelforge

# Update after git pull
docker compose up -d --build

# Manual MySQL SQL dump backup
docker exec reelforge-mysql mysqldump -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" > backup_$(date +%F).sql
```

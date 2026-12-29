# Multi-stage Production Dockerfile for ReelForge Creator Studio
# Builds React/Vite frontend + installs Python 3.12 + FFmpeg + Noto Bengali/Latin fonts

FROM node:22-alpine AS frontend-builder
WORKDIR /build/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TZ=Asia/Dhaka

# Install FFmpeg, Raqm/HarfBuzz (for proper Bengali conjunct shaping in Pillow) & Latin + Bengali fonts
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    fontconfig \
    libraqm0 \
    libharfbuzz0b \
    libfribidi0 \
    fonts-dejavu-core \
    fonts-lohit-beng-bengali \
    fonts-noto-core \
    fonts-noto-extra \
    curl \
    && fc-cache -fv \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY backend/ ./backend/
COPY --from=frontend-builder /build/frontend/dist ./frontend/dist

RUN mkdir -p /app/backend/data/media/brand_assets /app/backend/data/backups /app/backend/data/bgm_cache

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=8s --start-period=25s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8000/api/livez || exit 1

WORKDIR /app/backend
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "--proxy-headers", "--forwarded-allow-ips=*"]

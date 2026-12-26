# ReelForge AI — One-Click Local Studio Launcher
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "=============================================" -ForegroundColor Green
Write-Host "  ReelForge AI — Autonomous Reel Studio      " -ForegroundColor Green
Write-Host "=============================================" -ForegroundColor Green

$BackendPython = Join-Path $Root "backend\.venv\Scripts\python.exe"
if (-not (Test-Path $BackendPython)) {
    Write-Host "Creating Python virtual environment..." -ForegroundColor Yellow
    python -m venv (Join-Path $Root "backend\.venv")
    & $BackendPython -m pip install -r (Join-Path $Root "backend\requirements.txt")
}

Write-Host "Starting ReelForge AI Studio at http://127.0.0.1:8000 ..." -ForegroundColor Cyan
Set-Location (Join-Path $Root "backend")
& $BackendPython -m uvicorn app.main:app --host 127.0.0.1 --port 8000

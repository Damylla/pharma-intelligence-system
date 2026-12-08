<#
.SYNOPSIS
    Pharma Intelligence System — One-Command Windows Startup Script.
.DESCRIPTION
    Verifies local environment (.env, .venv, frontend/node_modules, PostgreSQL),
    starts the FastAPI backend (http://127.0.0.1:8000) and Vite frontend
    (http://127.0.0.1:5173), and opens the application in your default browser.
#>

param(
    [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ProjectRoot

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  PHARMA INTELLIGENCE SYSTEM — WINDOWS LAUNCHER" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Verify prerequisites
$PythonExe = Join-Path $ProjectRoot ".venv\Scripts\python.exe"
if (-not (Test-Path $PythonExe)) {
    Write-Host "[ERROR] Python virtual environment (.venv) not found." -ForegroundColor Red
    Write-Host "Run: python -m venv .venv; .\.venv\Scripts\pip install -r requirements.txt" -ForegroundColor Yellow
    exit 1
}

if (-not (Test-Path (Join-Path $ProjectRoot ".env"))) {
    Write-Host "[ERROR] .env file not found. Copy .env.example to .env and configure PostgreSQL credentials." -ForegroundColor Red
    exit 1
}

if (-not (Test-Path (Join-Path $ProjectRoot "frontend\node_modules"))) {
    Write-Host "[INFO] Installing frontend dependencies (npm install)..." -ForegroundColor Yellow
    npm --prefix (Join-Path $ProjectRoot "frontend") install
}

# 2. Verify PostgreSQL connectivity (read-only, zero secrets printed)
Write-Host "[1/3] Checking PostgreSQL 18.7 connection..." -ForegroundColor Gray
& $PythonExe -c "from src.database import check_connection, get_app_engine; info = check_connection(get_app_engine()); print('      Connected:', info['database_name'], 'as', info['database_user'], '(PostgreSQL', info['postgresql_version'] + ')')"
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Could not connect to PostgreSQL as pharma_app_user." -ForegroundColor Red
    Write-Host "Ensure PostgreSQL is running and 'python -m src.setup_roles' has been executed." -ForegroundColor Yellow
    exit 1
}

# 3. Launch FastAPI Backend & Vite Frontend
Write-Host "[2/3] Starting FastAPI backend on http://127.0.0.1:8000 ..." -ForegroundColor Gray
$BackendProc = Start-Process -FilePath $PythonExe `
    -ArgumentList "-m", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", "8000" `
    -WorkingDirectory $ProjectRoot `
    -PassThru

Write-Host "[3/3] Starting React/Vite frontend on http://127.0.0.1:5173 ..." -ForegroundColor Gray
$FrontendProc = Start-Process -FilePath "cmd.exe" `
    -ArgumentList "/c", "npm --prefix frontend run dev -- --host 127.0.0.1 --port 5173" `
    -WorkingDirectory $ProjectRoot `
    -PassThru

# Wait for both endpoints to become ready (up to 15 seconds)
$ready = $false
for ($i = 0; $i -lt 15; $i++) {
    Start-Sleep -Seconds 1
    try {
        $apiOk = (Invoke-WebRequest -Uri "http://127.0.0.1:8000/api/ping" -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200
        $uiOk = (Invoke-WebRequest -Uri "http://127.0.0.1:5173" -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200
        if ($apiOk -and $uiOk) { $ready = $true; break }
    } catch { }
}
if ($ready) {
    Write-Host "[OK] Backend (http://127.0.0.1:8000) and frontend (http://127.0.0.1:5173) are ready." -ForegroundColor Green
} else {
    Write-Host "[WARN] One or both services took longer than 15s to respond; check the server windows." -ForegroundColor Yellow
}

if (-not $NoBrowser) {
    Start-Process "http://localhost:5173"
}

Write-Host ""
Write-Host "  Application URL : http://localhost:5173" -ForegroundColor Green
Write-Host "  API Docs (OpenAPI): http://127.0.0.1:8000/docs" -ForegroundColor Green
Write-Host "  Press ENTER in this window to stop both servers cleanly." -ForegroundColor Yellow
Write-Host ""

try {
    Read-Host "Running... press ENTER to stop" | Out-Null
}
finally {
    Write-Host "Stopping servers..." -ForegroundColor Gray
    if ($BackendProc -and -not $BackendProc.HasExited) {
        Stop-Process -Id $BackendProc.Id -Force -ErrorAction SilentlyContinue
    }
    if ($FrontendProc -and -not $FrontendProc.HasExited) {
        taskkill /PID $FrontendProc.Id /T /F 2>$null | Out-Null
    }
    Write-Host "Stopped cleanly." -ForegroundColor Green
}

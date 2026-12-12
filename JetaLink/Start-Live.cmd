@echo off
setlocal
cd /d "%~dp0"
set "APP_ENV=local"
set "REGISTRY_MODE=live"
set "DB_PATH="
.venv\Scripts\python.exe start_registry.py || exit /b 1
.venv\Scripts\python.exe seed.py || exit /b 1
.venv\Scripts\python.exe -m uvicorn app:app --port 8126 --no-access-log

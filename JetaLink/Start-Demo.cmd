@echo off
setlocal
cd /d "%~dp0"
set "APP_ENV=local"
set "REGISTRY_MODE=demo"
set "DB_PATH="
.venv\Scripts\python.exe seed.py || exit /b 1
.venv\Scripts\python.exe -m uvicorn app:app --port 8125 --no-access-log

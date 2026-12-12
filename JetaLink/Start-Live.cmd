@echo off
cd /d "%~dp0"
set "REGISTRY_MODE=live"
.venv\Scripts\python.exe start_registry.py || exit /b 1
.venv\Scripts\python.exe -m uvicorn app:app --port 8126

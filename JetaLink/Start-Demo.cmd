@echo off
cd /d "%~dp0"
set "REGISTRY_MODE=demo"
.venv\Scripts\python.exe -m uvicorn app:app --port 8125

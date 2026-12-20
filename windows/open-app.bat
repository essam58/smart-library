@echo off
timeout /t 3 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0open-app.ps1"

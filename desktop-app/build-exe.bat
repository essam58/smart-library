@echo off
chcp 65001 >nul
title بناء مكتبتي الذكية (exe)
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js غير مثبّت. حمّله من https://nodejs.org ثم أعد التشغيل. & pause & exit /b 1)
echo جارٍ تثبيت أدوات البناء (يحتاج إنترنت، نحو 150 ميغابايت لمرة واحدة)...
call npm install || (echo فشل التثبيت & pause & exit /b 1)
call npm run dist || (echo فشل البناء & pause & exit /b 1)
echo.
echo تم! ستجد الملفات داخل المجلد dist :
dir /b dist\*.exe
explorer dist
pause

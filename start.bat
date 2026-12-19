@echo off
chcp 65001 >nul
title مكتبتي الذكية
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js غير مثبّت. حمّله من https://nodejs.org ثم أعد التشغيل. & pause & exit /b 1)
start "" /min "%~dp0windows\open-app.bat"
:loop
node server.js
if %errorlevel%==98 (echo. & echo التطبيق يعمل في نافذة أخرى. أغلقها أولاً. & pause & exit /b 1)
echo.
echo توقف الخادم. يعاد تشغيله بعد 3 ثوانٍ... (أغلق هذه النافذة لإيقاف التطبيق)
timeout /t 3 >nul
goto loop

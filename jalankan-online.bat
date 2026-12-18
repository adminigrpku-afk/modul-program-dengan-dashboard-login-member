@echo off
title Dashboard Keluhan - Online (uji coba)
cd /d "%~dp0"
echo ================================================================
echo  Dashboard Keluhan ^& Kepuasan - mode ONLINE uji coba
echo  JANGAN tutup jendela ini selama link dipakai member.
echo ================================================================
where node >nul 2>nul || (echo Node.js belum terpasang. Unduh di https://nodejs.org & pause & exit /b)
where cloudflared >nul 2>nul || if not exist cloudflared.exe (echo cloudflared.exe belum ada di folder ini. Lihat PANDUAN-ONLINE.md & pause & exit /b)
if "%ADMIN_PIN%"=="" set /p ADMIN_PIN=Buat PIN admin (jangan admin123): 
start "Server Dashboard" cmd /k "set ADMIN_PIN=%ADMIN_PIN%&& node server.js"
timeout /t 2 >nul
echo.
echo Tunggu sebentar, cari baris berisi  https://....trycloudflare.com
echo Itulah link yang dibagikan ke grup member.
echo.
if exist cloudflared.exe (cloudflared.exe tunnel --url http://localhost:3000) else (cloudflared tunnel --url http://localhost:3000)
pause

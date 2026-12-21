@echo off
chcp 65001 >nul
title RestoApp server
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Download the LTS version from https://nodejs.org , install it, then run this file again.
  pause
  exit /b 1
)
if not exist ".env" copy ".env.example" ".env" >nul
start "" /min cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:3000"
node server\server.js
pause

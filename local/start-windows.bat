@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22.13 or newer from https://nodejs.org/ then run this again.
  pause
  exit /b 1
)
echo ConnectChat - Open http://localhost:3000 after the server starts.
node server.js
pause

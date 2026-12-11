@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js 20 or newer is required to open this studio.
  pause
  exit /b 1
)
node server.mjs --open %*
if errorlevel 1 pause

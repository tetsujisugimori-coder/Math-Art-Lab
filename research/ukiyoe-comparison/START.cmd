@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js 20 or later is required to start the local viewer.
  pause
  exit /b 1
)
echo Open http://127.0.0.1:4177/ in a browser.
node server.mjs --open %*
if errorlevel 1 pause

@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js for LAN viewing. For this PC, open START.cmd.
  pause
  exit /b 1
)
node serve-edition.mjs
if errorlevel 1 pause

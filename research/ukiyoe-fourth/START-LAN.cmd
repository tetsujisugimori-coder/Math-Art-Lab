@echo off
setlocal
cd /d "%~dp0"
echo Use a trusted home network only. Open a LAN URL printed below from a device on the same Wi-Fi.
call START.cmd --lan %*

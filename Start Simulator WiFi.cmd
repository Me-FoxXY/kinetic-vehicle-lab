@echo off
setlocal
cd /d "%~dp0"
title Kinetic Engine Lab - Wi-Fi
if not exist "dist\index.html" (
    call npm.cmd run build
    if errorlevel 1 goto failed
)
node "%~dp0wifi-server.mjs"
if not errorlevel 1 exit /b 0
:failed
pause
exit /b 1

@echo off
setlocal
cd /d "%~dp0"
title Kinetic Vehicle Lab
if not exist "node_modules\.bin\vite.cmd" (
    call npm.cmd ci
    if errorlevel 1 goto failed
)
echo Keep this window open while using the simulator.
echo Press Ctrl+C here to stop the local server.
call npm.cmd run dev -- --open
if not errorlevel 1 exit /b 0
:failed
echo Unable to start Kinetic Vehicle Lab. Check the messages above.
pause
exit /b 1

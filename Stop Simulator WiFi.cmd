@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$path=(Resolve-Path -LiteralPath '.\wifi-server.mjs').Path; $owners=(Get-NetTCPConnection -LocalPort 4173 -State Listen -ErrorAction SilentlyContinue).OwningProcess; Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.ProcessId -in $owners -and $_.CommandLine.TrimEnd([char]34).EndsWith($path) } | ForEach-Object { Stop-Process -Id $_.ProcessId }"

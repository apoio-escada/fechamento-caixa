@echo off
chcp 65001 >nul
title Login do robo do Forms
cd /d "%~dp0"
set "PATH=%~dp0node;%PATH%"
echo Parando o robo enquanto voce entra...
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'node.exe' -or $_.Name -eq 'chrome.exe' -or $_.Name -eq 'msedge.exe') -and $_.CommandLine -like '*RoboFechamento*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }" >nul 2>nul
node robo.js --login
echo Ligando o robo de novo...
powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "Start-Process -FilePath '%~dp0INICIAR.bat' -WorkingDirectory '%~dp0' -WindowStyle Hidden"
pause

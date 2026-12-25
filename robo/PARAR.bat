@echo off
chcp 65001 >nul
cd /d "%~dp0"
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { ($_.ExecutablePath -like '*RoboFechamento*') -or ($_.CommandLine -like '*RoboFechamento*') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }" >nul 2>nul
echo Robo do Forms parado. Para ligar de novo: atalho "Robo Forms" na area de trabalho (ou reinicie o computador).
pause

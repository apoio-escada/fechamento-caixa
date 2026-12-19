@echo off
chcp 65001 >nul
title Robo do Forms - ultimas mensagens
cd /d "%~dp0"
if not exist dados\robo.log (echo Ainda sem mensagens. & pause & exit /b 0)
powershell -NoProfile -Command "Get-Content -Tail 40 -Encoding UTF8 'dados\robo.log'"
pause

@echo off
chcp 65001 >nul
title Robo Forms Fechamento - NAO FECHE ESTA JANELA
cd /d "%~dp0"
set "PATH=%~dp0node;%PATH%"
:loop
node robo.js
echo O robo parou. Reiniciando em 10 segundos...
timeout /t 10 >nul
goto loop

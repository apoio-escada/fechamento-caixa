@echo off
chcp 65001 >nul
cd /d "%~dp0"
call "%~dp0PARAR.bat" <nul >nul
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\Robo Forms Fechamento.lnk" >nul 2>nul
del "%USERPROFILE%\Desktop\Robo Forms*.lnk" >nul 2>nul
echo Pronto: o robo do Forms foi parado e nao inicia mais com o Windows. Agora e so apagar a pasta %~dp0
pause

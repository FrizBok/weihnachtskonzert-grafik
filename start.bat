@echo off
title Thommys Weihnachtskonzert - Grafik-Server
cd /d "%~dp0"

rem 1) Node.js already installed (version 18 or newer)?
set "NODE=node"
where node >nul 2>nul && node -e "process.exit(+process.versions.node.split('.')[0]>=18?0:1)" >nul 2>nul && goto start

rem 2) Previously downloaded into this folder? One folder per system and processor,
rem    so computers sharing this folder via cloud sync (NAS, OneDrive) keep their own copy.
set "NODEDIR=%~dp0.node-win-%PROCESSOR_ARCHITECTURE%"
set "NODE=%NODEDIR%\node.exe"
if exist "%NODE%" goto start

rem 3) Download once (official LTS from nodejs.org, no admin rights needed)
echo.
echo   Node.js fehlt und wird jetzt einmalig heruntergeladen.
echo   Das dauert je nach Internet ein bis zwei Minuten.
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\node-installieren.ps1" -Ziel "%NODEDIR%"
if errorlevel 1 goto fehler
if not exist "%NODE%" goto fehler

:start
set "OPEN_BROWSER=1"
"%NODE%" server.js
pause
exit /b 0

:fehler
echo.
echo   Node.js konnte nicht geladen werden. Bitte Internetverbindung pruefen
echo   oder Node.js selbst installieren: https://nodejs.org
echo.
pause
exit /b 1

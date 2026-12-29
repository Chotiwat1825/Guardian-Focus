@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"
title Guardian Focus Extension and AI Proctor Launcher

set "EXT_DIR=%~dp0"
if "%EXT_DIR:~-1%"=="\" set "EXT_DIR=%EXT_DIR:~0,-1%"

echo ============================================================
echo   Guardian Focus - Chrome Extension Launcher
echo ============================================================
echo.

REM 1. Start Reading Time Web App Server if it exists
if exist "..\readingTime\start.bat" (
    echo [1/2] Starting Reading Time server in background...
    start "Reading Time Server" cmd /k "cd /d ..\readingTime && start.bat"
    ping 127.0.0.1 -n 3 >nul
) else (
    echo [INFO] Folder ..\readingTime not found. Opening extension only.
)

REM 2. Detect Google Chrome or Microsoft Edge
set "BROWSER_BIN="
if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" (
    set "BROWSER_BIN=C:\Program Files\Google\Chrome\Application\chrome.exe"
) else if exist "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe" (
    set "BROWSER_BIN=C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
) else if exist "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" (
    set "BROWSER_BIN=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
)

if defined BROWSER_BIN (
    echo [2/2] Launching browser with Guardian Focus Extension loaded...
    start "" "!BROWSER_BIN!" --load-extension="!EXT_DIR!" "http://localhost:8080"
    echo.
    echo [SUCCESS] System launched successfully!
) else (
    echo [WARN] Neither Chrome nor Edge executable was automatically found.
    echo Opening default browser...
    start "" "http://localhost:8080"
)

echo.
echo Press any key to close this launcher window...
pause >nul

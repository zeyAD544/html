@echo off
title ZeyAD IDE - Dev Server
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js/npm not found. Install it from https://nodejs.org
    pause
    exit /b 1
)

if not exist node_modules (
    echo First run detected - installing dependencies...
    call npm install
)

echo.
echo  Starting dev server at http://localhost:5173
echo  Press Ctrl+C to stop.
echo.
call npm run dev

pause

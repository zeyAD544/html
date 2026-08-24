@echo off
title ZeyAD IDE - Roblox Studio Bridge
cd /d "%~dp0"
echo.
echo  ZeyAD IDE -- Roblox Studio Bridge
echo.
if not exist "%~dp0bridge.py" (
    echo ERROR: bridge.py not found next to bridge-start.bat
    pause & exit /b 1
)
echo [1/3] Finding Python...
set "PY="
python --version >nul 2>nul
if not errorlevel 1 ( set "PY=python" & goto found_py )
py -3 --version >nul 2>nul
if not errorlevel 1 ( set "PY=py -3" & goto found_py )
echo Python not found. Install from https://www.python.org/downloads/
echo Tick "Add python.exe to PATH" then run this again.
pause & exit /b 1
:found_py
echo        OK - using: %PY%
echo.
echo [2/3] Checking websockets library...
%PY% -c "import websockets" >nul 2>nul
if errorlevel 1 (
    echo Installing websockets...
    %PY% -m pip install --user websockets
    if errorlevel 1 ( echo pip failed. Run: pip install websockets & pause & exit /b 1 )
)
echo        OK
echo.
echo [3/3] Killing any old bridge on port 17613...
for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr ":17613 "') do (
    taskkill /F /PID %%a >nul 2>nul
)
timeout /t 1 /nobreak >nul
echo.
echo =====================================================
echo  KEEP THIS WINDOW OPEN
echo  Minimise it - bridge stops if you close it.
echo =====================================================
echo.
echo  Steps:
echo    1. Open Roblox Studio + open a place
echo    2. Assistant Settings ^> MCP Servers ^> enable it
echo    3. IDE MCP panel ^> Connect on Roblox Studio Bridge
echo.
%PY% "%~dp0bridge.py"
echo.
echo Bridge stopped. Press any key to close.
pause >nul
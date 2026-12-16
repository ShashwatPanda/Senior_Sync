@echo off
setlocal EnableDelayedExpansion
title SeniorSync Launcher
echo ===================================================
echo           Starting SeniorSync Application
echo ===================================================
echo.

set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"

:: 1. Detect working Python runtime (prefer PATH python with dependencies installed)
set "PYTHON_EXE="

python -c "import google.genai, dotenv, PIL" >nul 2>nul
if %errorlevel%==0 (
    set "PYTHON_EXE=python"
    goto :PYTHON_FOUND
)

if exist "%LOCALAPPDATA%\Programs\Python\Python314\python.exe" (
    set "PYTHON_EXE=%LOCALAPPDATA%\Programs\Python\Python314\python.exe"
    goto :PYTHON_FOUND
)

python -c "exit(0)" >nul 2>nul
if %errorlevel%==0 (
    set "PYTHON_EXE=python"
    goto :PYTHON_FOUND
)

if exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" (
    set "PYTHON_EXE=%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
    goto :PYTHON_FOUND
)

py -c "exit(0)" >nul 2>nul
if %errorlevel%==0 (
    set "PYTHON_EXE=py"
    goto :PYTHON_FOUND
)

if exist "C:\Program Files\LibreOffice\program\python.exe" (
    set "PYTHON_EXE=C:\Program Files\LibreOffice\program\python.exe"
    goto :PYTHON_FOUND
)

:PYTHON_FOUND
if not defined PYTHON_EXE (
    echo [ERROR] No working Python installation was found!
    echo Please install Python from https://www.python.org/
    pause
    exit /b 1
)

:: 2. Start Backend Server
echo [1/2] Starting Python Backend on http://127.0.0.1:8000 ...
start "SeniorSync - Backend (Python API)" cmd /k "cd /d "%ROOT_DIR%\backend" && "%PYTHON_EXE%" server.py"

:: 3. Start Frontend Dev Server
echo [2/2] Starting Frontend Vite Server on http://localhost:3000 ...
start "SeniorSync - Frontend (React Vite)" cmd /k "cd /d "%ROOT_DIR%\frontend" && call npm run dev"

echo.
echo ===================================================
echo  SeniorSync Full Web Application is Running!
echo  - Frontend Web UI:  http://localhost:3000
echo  - Backend API:      http://127.0.0.1:8000
echo ===================================================
echo.
echo  Keep the Backend and Frontend terminal windows open.
echo  You may close this launcher window at any time.
echo.
pause

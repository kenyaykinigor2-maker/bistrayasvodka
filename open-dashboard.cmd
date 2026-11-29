@echo off
setlocal
cd /d "%~dp0"
set "DASHBOARD_PYTHON=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
if exist "%DASHBOARD_PYTHON%" goto run
set "DASHBOARD_PYTHON=python"
:run
"%DASHBOARD_PYTHON%" server\app.py --open
if errorlevel 1 pause

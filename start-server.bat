@echo off
cd /d "%~dp0"
py -3 --version >nul 2>&1
if not errorlevel 1 (
  py -3 tools\serve.py
) else (
  python tools\serve.py
)
pause

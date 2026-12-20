@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Run 1-SETUP-WINDOWS.bat first.
  pause
  exit /b 1
)
if not exist ".env" (
  echo .env file missing. Run setup first.
  pause
  exit /b 1
)
echo AL GOLD AI PAPER TRADER starting.
echo Confirm the MT5 desktop terminal is logged into a DEMO account.
echo This program is PAPER ONLY and never sends broker orders.
".venv\Scripts\python.exe" paper_trader.py
pause

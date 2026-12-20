@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Avval 1-SETUP-WINDOWS.bat faylini ishga tushiring.
  pause
  exit /b 1
)
if not exist ".env" (
  echo .env sozlama fayli topilmadi. Avval setup faylini ishga tushiring.
  pause
  exit /b 1
)
findstr /C:"change-this-to-a-long-random-secret" ".env" >nul
if not errorlevel 1 (
  echo XAVFSIZLIK: .env ichidagi namunaviy tokenni almashtiring.
  pause
  exit /b 1
)
echo AL GOLD AI backend ishga tushmoqda.
echo MT5 terminali ochiq va XM hisobiga ulangan bo'lishi kerak.
echo Lokal API: http://127.0.0.1:8787/api/health
echo Serverni to'xtatish uchun CTRL+C bosing.
".venv\Scripts\python.exe" engine.py
pause

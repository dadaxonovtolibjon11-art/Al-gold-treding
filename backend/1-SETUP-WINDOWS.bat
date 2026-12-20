@echo off
setlocal
cd /d "%~dp0"
echo ==========================================
echo AL GOLD AI - Windows setup
echo ==========================================
where py >nul 2>nul
if errorlevel 1 (
  echo Python Launcher topilmadi. Python 3.11 64-bit o'rnating.
  echo https://www.python.org/downloads/windows/
  pause
  exit /b 1
)
if not exist ".venv\Scripts\python.exe" (
  py -3.11 -m venv .venv
  if errorlevel 1 (
    echo Python 3.11 topilmadi yoki virtual muhit yaratilmadi.
    pause
    exit /b 1
  )
)
call ".venv\Scripts\activate.bat"
python -m pip install --upgrade pip
pip install -r requirements.txt
if errorlevel 1 (
  echo Paketlarni o'rnatishda xato yuz berdi.
  pause
  exit /b 1
)
if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo .env sozlama fayli yaratildi.
)
echo.
echo Endi .env faylida AL_GOLD_API_TOKEN qiymatini uzun maxfiy token bilan almashtiring.
echo MT5_SYMBOL qiymatini XM MT5 Market Watch dagi oltin belgisi bilan moslang.
notepad ".env"
echo.
echo Tayyor. MT5 terminalingizga XM hisobingiz bilan kiring, so'ng 2-START.bat ni bosing.
pause

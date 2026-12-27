@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  where py >nul 2>nul
  if errorlevel 1 (
    echo Install Python 3.12 with the Windows Python launcher or see README.md.
    goto fail
  )
  py -3.12 -m venv .venv || goto fail
)
".venv\Scripts\python.exe" -m pip install -r requirements.txt || goto fail
".venv\Scripts\python.exe" models.py || goto fail
echo Open http://127.0.0.1:8001 in your browser after startup.
".venv\Scripts\python.exe" -m uvicorn app:app --host 127.0.0.1 --port 8001
exit /b
:fail
pause
exit /b 1

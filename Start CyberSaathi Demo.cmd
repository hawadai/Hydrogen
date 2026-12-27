@echo off
setlocal
title CyberSaathi demo
cd /d "%~dp0"
set "PY="
py -3.12 -c "" >nul 2>nul && set "PY=py -3.12"
if not defined PY py -3.11 -c "" >nul 2>nul && set "PY=py -3.11"
if not defined PY (
  echo Install Python 3.12 from https://www.python.org/downloads/ and try again.
  goto end
)
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 22 or newer from https://nodejs.org/ and try again.
  goto end
)
%PY% start_demo.py %*
:end
pause

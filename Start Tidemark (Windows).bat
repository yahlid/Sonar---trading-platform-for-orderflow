@echo off
setlocal
title Tidemark
cd /d "%~dp0"
if not exist "%~dp0start.py" (
  echo Unzip the whole folder first, then start it from there.
  echo Right-click the zip file and choose "Extract All".
  goto stop
)
set "PY="
py -3 -c "import sys" >nul 2>&1 && set "PY=py -3"
if not defined PY python -c "import sys" >nul 2>&1 && set "PY=python"
if not defined PY (
  echo Python is missing. It is free and Tidemark runs on it.
  echo.
  echo   1. The download page opens now.
  echo   2. Install it, and tick "Add python.exe to PATH" on the first screen.
  echo   3. Start this file again.
  start "" https://www.python.org/downloads/
  goto stop
)
%PY% "%~dp0start.py"
if not errorlevel 1 exit /b
:stop
echo.
pause

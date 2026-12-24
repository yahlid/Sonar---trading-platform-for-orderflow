@echo off
setlocal
title Tidemark
cd /d "%~dp0"
if not exist "%~dp0start.py" (
  echo Unzip the whole folder first, then start it from there.
  echo Right-click the zip file and choose "Extract All".
  goto stop
)
echo Looking for Python...
call :find
if defined PY goto run

echo.
echo Tidemark needs Python, a free program that is not on this PC yet.
echo.
winget --version >nul 2>&1
if errorlevel 1 goto byhand
echo Press any key to install it now. It takes a minute or two.
echo If Windows asks for permission, choose Yes. If it asks Y or N here, type Y and press Enter.
echo If you do not want this, close the window.
pause >nul
echo.
winget install -e --id Python.Python.3.13 --source winget
call :find
if defined PY goto run
echo.
echo That did not work, so here is how to do it by hand.
echo.

:byhand
echo   1. Press any key. The Python download page opens.
echo   2. Download it, open the file and install it.
echo      If you see a box "Add python.exe to PATH", tick it.
echo   3. Double-click Start Tidemark again.
pause >nul
start "" https://www.python.org/downloads/
exit /b

:run
echo.
%PY% "%~dp0start.py"
if not errorlevel 1 exit /b

:stop
echo.
echo Press any key to close this window.
pause >nul
exit /b

rem Finds Python 3.10 or newer, also right after installing, when Windows does not know the command yet.
:find
set "PY="
for %%V in (313 314 315 312 311 310) do (
  call :try "%LocalAppData%\Programs\Python\Python%%V\python.exe"
  call :try "%ProgramFiles%\Python%%V\python.exe"
)
call :try python
call :try py -3
exit /b

:try
if defined PY exit /b
%* -c "import sys; sys.exit(sys.version_info < (3, 10))" <nul >nul 2>&1
if not errorlevel 1 set PY=%*
exit /b

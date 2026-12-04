@echo off
setlocal
cd /d "%~dp0"

where py >nul 2>nul
if %errorlevel%==0 (
    py -3 open_showcase.py
    goto :done
)

where python >nul 2>nul
if %errorlevel%==0 (
    python open_showcase.py
    goto :done
)

echo.
echo [ERROR] Python 3 was not found on PATH.
echo Please install Python 3 or run: python -m http.server 8008
echo.
pause
exit /b 1

:done
if %errorlevel% neq 0 pause

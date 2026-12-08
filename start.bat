@echo off
setlocal EnableExtensions
chcp 65001 >nul 2>&1
title Pharma Intelligence System

set "SCRIPT_DIR=%~dp0"
set "PS_EXE=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%PS_EXE%" set "PS_EXE=powershell.exe"

"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%start.ps1" %*
set "EXIT_CODE=%ERRORLEVEL%"

REM If double-clicked from Windows Explorer (cmd /c with zero CLI args) and startup failed, keep window open so user can read the error
if not "%EXIT_CODE%"=="0" (
    if "%~1"=="" (
        echo %CMDCMDLINE% | find /I "/c" >nul 2>&1
        if not errorlevel 1 (
            echo.
            echo Startup failed ^(exit code %EXIT_CODE%^). Press any key to close...
            pause >nul
        )
    )
)

exit /b %EXIT_CODE%

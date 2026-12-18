@echo off
rem Stops the Faheem Video Studio server (port 4870, or FVS_PORT).
setlocal EnableExtensions
set "PORT=4870"
if defined FVS_PORT set "PORT=%FVS_PORT%"
set "FOUND="
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /r /c:":%PORT% .*LISTENING"') do call :kill %%p
if defined FOUND goto :stopped
echo  Not running. / Chal nahi raha tha.
goto :end
:stopped
echo  Stopped. / Band ho gaya.
:end
ping -n 3 127.0.0.1 >nul
exit /b 0

:kill
if "%~1"=="0" exit /b 0
taskkill /PID %~1 /F >nul 2>&1
set "FOUND=1"
exit /b 0

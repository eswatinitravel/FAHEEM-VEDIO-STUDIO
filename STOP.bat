@echo off
rem Stops the Faheem Video Studio server (port 4870).
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":4870" ^| findstr "LISTENING"') do taskkill /PID %%p /F >nul 2>&1
echo Stopped. / Band ho gaya.
timeout /t 2 >nul

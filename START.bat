@echo off
setlocal
cd /d "%~dp0"
set URL=http://localhost:4870
if not exist "%USERPROFILE%\.faheem-video" mkdir "%USERPROFILE%\.faheem-video"
if not exist "node_modules" (
  echo First run INSTALL.bat  /  Pehle INSTALL.bat chalayein.
  pause
  exit /b 1
)
curl -s -o nul %URL%/api/status && goto open
start "Faheem Video Studio server" /min cmd /c "node start.js > "%USERPROFILE%\.faheem-video\server.log" 2>&1"
set n=0
:wait
timeout /t 1 /nobreak >nul
curl -s -o nul %URL%/api/status && goto open
set /a n+=1
if %n% lss 25 goto wait
echo Server did not start. Log: %USERPROFILE%\.faheem-video\server.log
pause
exit /b 1
:open
start "" msedge --app=%URL% --window-size=1200,900
exit /b 0

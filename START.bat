@echo off
rem FAHEEM VIDEO STUDIO - start the local server and open the app window.
setlocal EnableExtensions
cd /d "%~dp0"
title Faheem Video Studio
set "PORT=4870"
if defined FVS_PORT set "PORT=%FVS_PORT%"
set "URL=http://localhost:%PORT%"
set "DATA=%USERPROFILE%\.faheem-video"
if not exist "%DATA%" mkdir "%DATA%"
set "LOG=%DATA%\server.log"

where node >nul 2>&1
if errorlevel 1 goto :nonode
if not exist "node_modules\ffmpeg-static\package.json" goto :notinstalled

rem Already running? Just open the window.
call :ping
if not errorlevel 1 goto :open

echo  Starting Faheem Video Studio... (log: %LOG%)
start "Faheem Video Studio server" /min cmd /d /c node start.js

set /a n=0
:wait
ping -n 2 127.0.0.1 >nul
call :ping
if not errorlevel 1 goto :open
set /a n+=1
if %n% lss 45 goto :wait
echo.
echo  The server did not start. Last lines of the log:
echo  %LOG%
powershell -NoProfile -Command "if (Test-Path $env:LOG) { Get-Content -LiteralPath $env:LOG -Tail 15 }"
echo.
echo  Run CHECK.bat for a full report. / Masla ho to CHECK.bat chalayein.
pause
exit /b 1

:open
set "EDGE="
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined EDGE if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not defined EDGE if exist "%LocalAppData%\Microsoft\Edge\Application\msedge.exe" set "EDGE=%LocalAppData%\Microsoft\Edge\Application\msedge.exe"
if not defined EDGE goto :browser
start "" "%EDGE%" --app=%URL% --window-size=1200,900
exit /b 0
:browser
start "" "%URL%"
exit /b 0

rem ---- returns errorlevel 0 when the studio answers on /api/health ----
:ping
where curl.exe >nul 2>&1
if errorlevel 1 goto :pingps
curl.exe -s -f -o nul --noproxy "*" --max-time 2 "%URL%/api/health" >nul 2>&1
exit /b %errorlevel%
:pingps
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 ($env:URL + '/api/health'); if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
exit /b %errorlevel%

:nonode
echo  Node.js was not found. Install it:  winget install OpenJS.NodeJS.LTS  then run INSTALL.bat.
echo  Node.js nahi mila. Pehle Node.js aur phir INSTALL.bat.
pause
exit /b 1

:notinstalled
echo  The app is not installed yet. Double-click INSTALL.bat first.
echo  Pehle INSTALL.bat chalayein.
pause
exit /b 1

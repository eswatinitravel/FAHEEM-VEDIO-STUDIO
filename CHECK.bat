@echo off
rem FAHEEM VIDEO STUDIO - diagnostics. Prints OK / MISSING for every part. Changes nothing.
setlocal EnableExtensions
cd /d "%~dp0"
title Faheem Video Studio - Check
set "PORT=4870"
if defined FVS_PORT set "PORT=%FVS_PORT%"
set "URL=http://localhost:%PORT%"
set /a MISSING=0
echo.
echo  ===  FAHEEM VIDEO STUDIO  -  Check  ===
echo  Folder: %CD%
echo.

rem ---- Node.js ----
set "NODEV="
for /f "delims=" %%v in ('node -v 2^>nul') do set "NODEV=%%v"
if not defined NODEV goto :nonode
node -e "process.exit(Number(process.versions.node.split('.')[0])>=18?0:1)" >nul 2>&1
if errorlevel 1 goto :oldnode
call :ok "Node.js %NODEV%"
goto :npm
:nonode
call :miss "Node.js" "winget install OpenJS.NodeJS.LTS"
goto :npm
:oldnode
call :miss "Node.js %NODEV% is too old - need 18 or newer" "winget upgrade OpenJS.NodeJS.LTS"

rem ---- npm ----
:npm
set "NPMV="
for /f "delims=" %%v in ('npm -v 2^>nul') do set "NPMV=%%v"
if defined NPMV (call :ok "npm %NPMV%") else (call :miss "npm" "re-install Node.js LTS from https://nodejs.org")

rem ---- app files ----
if exist "node_modules\ffmpeg-static\package.json" (call :ok "App installed - node_modules") else (call :miss "App files - node_modules" "double-click INSTALL.bat")

rem ---- FFmpeg ----
set "FFP="
if defined NODEV for /f "delims=" %%p in ('node lib\doctor.mjs ffmpeg 2^>nul') do set "FFP=%%p"
if defined FFP goto :ffok
where ffmpeg >nul 2>&1
if not errorlevel 1 goto :ffpath
call :miss "FFmpeg" "run INSTALL.bat again, or: winget install Gyan.FFmpeg"
goto :python
:ffpath
call :ok "FFmpeg - from PATH"
goto :python
:ffok
call :ok "FFmpeg %FFP%"

rem ---- Python ----
:python
set "PY="
python -c "import sys; sys.exit(0 if sys.version_info[0]==3 else 1)" >nul 2>&1
if not errorlevel 1 set "PY=python"
if defined PY goto :pyok
py -3 -c "import sys" >nul 2>&1
if not errorlevel 1 set "PY=py -3"
if defined PY goto :pyok
call :miss "Python 3 - needed for the voice and dubbing" "winget install Python.Python.3.12"
goto :port
:pyok
set "PYV="
for /f "delims=" %%v in ('%PY% --version 2^>^&1') do set "PYV=%%v"
call :ok "%PYV% - command: %PY%"

rem ---- edge-tts (voice) ----
%PY% -c "import edge_tts" >nul 2>&1
if errorlevel 1 (call :miss "edge-tts - free voice" "%PY% -m pip install -U edge-tts") else (call :ok "edge-tts - free voice")

rem ---- faster-whisper (dubbing, optional) ----
%PY% -c "import faster_whisper" >nul 2>&1
if errorlevel 1 (call :opt "faster-whisper - Dubbing tab only" "%PY% -m pip install faster-whisper") else (call :ok "faster-whisper - Dubbing tab")

rem ---- port ----
:port
netstat -ano | findstr /r /c:":%PORT% .*LISTENING" >nul
if errorlevel 1 goto :portfree
where curl.exe >nul 2>&1
if errorlevel 1 goto :portbusy
curl.exe -s -f -o nul --noproxy "*" --max-time 2 "%URL%/api/health" >nul 2>&1
if errorlevel 1 goto :portbusy
call :ok "Port %PORT% - Faheem Video Studio is running"
goto :extras
:portbusy
call :miss "Port %PORT% is used by another program" "run STOP.bat, or close the other program"
goto :extras
:portfree
call :ok "Port %PORT% is free"

rem ---- extras (information only) ----
:extras
set "EDGE="
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "EDGE=1"
if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "EDGE=1"
if defined EDGE (call :ok "Microsoft Edge - app window") else (call :opt "Microsoft Edge - the default browser will be used" "")
where realesrgan-ncnn-vulkan >nul 2>&1
if errorlevel 1 (call :opt "Real-ESRGAN - optional AI upscale" "see README, section Picture quality") else (call :ok "Real-ESRGAN - optional AI upscale")
if exist "%USERPROFILE%\.faheem-video\server.log" call :ok "Server log: %USERPROFILE%\.faheem-video\server.log"

echo.
if %MISSING% gtr 0 goto :bad
echo  Everything needed is OK. / Sab theek hai.
goto :end
:bad
echo  %MISSING% item(s) MISSING - follow the "Fix" lines above, then run CHECK.bat again.
:end
echo.
pause
exit /b 0

:ok
echo   [OK]        %~1
exit /b 0
:opt
echo   [OPTIONAL]  %~1
if not "%~2"=="" echo                 Install: %~2
exit /b 0
:miss
echo   [MISSING]   %~1
if not "%~2"=="" echo                 Fix: %~2
set /a MISSING+=1
exit /b 0

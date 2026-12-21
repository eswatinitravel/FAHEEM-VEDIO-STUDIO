@echo off
rem ============================================================
rem  FAHEEM VIDEO STUDIO 1.2.0 - one-time install (Windows 10/11)
rem  Safe to run again at any time (it repairs a broken install).
rem ============================================================
setlocal EnableExtensions
cd /d "%~dp0"
title Faheem Video Studio - Install
set "FVS_DIR=%~dp0"
set "DATA=%USERPROFILE%\.faheem-video"
echo.
echo  ===  FAHEEM VIDEO STUDIO 1.2.0  -  Install  ===
echo  Folder: %CD%
echo.

rem ---- 0. Must be extracted (not run from inside the ZIP) ----
if not exist "%~dp0package.json" goto :notextracted
if not exist "%~dp0server.js" goto :notextracted
echo "%~dp0" | findstr /i /l /c:".zip" >nul
if not errorlevel 1 goto :notextracted

if not exist "%DATA%" mkdir "%DATA%"

rem ---- 1. Node.js and npm ----
where node >nul 2>&1
if errorlevel 1 goto :nonode
node -e "process.exit(Number(process.versions.node.split('.')[0])>=18?0:1)"
if errorlevel 1 goto :oldnode
where npm >nul 2>&1
if errorlevel 1 goto :nonpm
for /f "delims=" %%v in ('node -v') do echo  Node.js %%v found.

rem Remove the "downloaded from the internet" mark so Windows does not block START.bat later.
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-ChildItem -LiteralPath $env:FVS_DIR -Recurse -File -ErrorAction SilentlyContinue | Unblock-File -ErrorAction SilentlyContinue" >nul 2>&1

rem ---- 2. App files (npm install also downloads FFmpeg for Windows) ----
echo.
echo  [1/4] Installing app files with npm. This downloads FFmpeg once - about 80 MB.
call npm install --no-audit --no-fund --loglevel=error
if not errorlevel 1 goto :npmok
echo  npm install failed. Trying once more...
call npm cache verify >nul 2>&1
call npm install --no-audit --no-fund --loglevel=error
if not errorlevel 1 goto :npmok
rem Most often the FFmpeg download inside npm install is blocked (proxy, antivirus, GitHub not reachable).
echo  Installing the app files without the FFmpeg download; FFmpeg is handled next...
call npm install --no-audit --no-fund --loglevel=error --ignore-scripts
if errorlevel 1 goto :npmfail
:npmok
node lib\doctor.mjs ffmpeg >nul 2>&1
if not errorlevel 1 goto :ffok
echo  FFmpeg download did not finish. Retrying the FFmpeg download...
call npm rebuild ffmpeg-static
node lib\doctor.mjs ffmpeg >nul 2>&1
if not errorlevel 1 goto :ffok
where ffmpeg >nul 2>&1
if not errorlevel 1 goto :ffpath
where winget >nul 2>&1
if errorlevel 1 goto :ffwarn
choice /c YN /t 30 /d Y /m "  FFmpeg download failed. Install FFmpeg with winget instead? Y = yes, N = no"
if errorlevel 2 goto :ffwarn
winget install -e --id Gyan.FFmpeg --accept-source-agreements --accept-package-agreements
if errorlevel 1 goto :ffwarn
echo  FFmpeg installed with winget. It is used after this window is closed and the studio is started.
goto :python
:ffwarn
echo  WARNING: FFmpeg could not be installed. Fix: check internet and run INSTALL.bat again,
echo           or install it with:  winget install Gyan.FFmpeg
goto :python
:ffpath
echo  Using FFmpeg from PATH.
goto :python
:ffok
echo  FFmpeg ready.

rem ---- 3. Python + free voice (edge-tts) ----
:python
echo.
echo  [2/4] Free voice (edge-tts, needs Python 3)...
set "PY="
python -c "import sys; sys.exit(0 if sys.version_info[0]==3 else 1)" >nul 2>&1
if not errorlevel 1 set "PY=python"
if defined PY goto :havepy
py -3 -c "import sys" >nul 2>&1
if not errorlevel 1 set "PY=py -3"
if defined PY goto :havepy
echo  Python 3 not found - videos will be silent until you install it:
echo     winget install Python.Python.3.12
echo  Then run INSTALL.bat again.
goto :shortcut
:havepy
echo  Using Python: %PY%
%PY% -m pip install --upgrade --disable-pip-version-check edge-tts
if not errorlevel 1 goto :edgeok
echo  Retrying for this user only...
%PY% -m pip install --user --upgrade --disable-pip-version-check edge-tts
if errorlevel 1 echo  WARNING: edge-tts did not install. Voice will be silent. Try later: %PY% -m pip install -U edge-tts
:edgeok

rem ---- 4. Optional: speech-to-text for the Dubbing tab ----
echo.
echo  [3/4] Optional: speech-to-text for the Dubbing tab - faster-whisper, about 150 MB download.
choice /c YN /t 30 /d Y /m "  Install it now? Y = yes, N = no (auto-yes in 30 seconds)"
if errorlevel 2 goto :skipwhisper
%PY% -m pip install --upgrade --disable-pip-version-check faster-whisper
if not errorlevel 1 goto :whisperok
%PY% -m pip install --user --upgrade --disable-pip-version-check faster-whisper
if errorlevel 1 echo  WARNING: faster-whisper did not install. Dubbing will show how to install it later.
goto :shortcut
:whisperok
echo  faster-whisper ready. The speech model downloads on first use.
goto :shortcut
:skipwhisper
echo  Skipped. Later: %PY% -m pip install faster-whisper

rem ---- 5. Desktop shortcut ----
:shortcut
echo.
echo  [4/4] Creating desktop shortcut...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$a=$env:FVS_DIR; $d=[Environment]::GetFolderPath('Desktop'); $s=(New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $d 'Faheem Video Studio.lnk')); $s.TargetPath=(Join-Path $a 'START.bat'); $s.WorkingDirectory=$a; $s.WindowStyle=7; $e=${env:ProgramFiles(x86)}+'\Microsoft\Edge\Application\msedge.exe'; if (Test-Path $e) { $s.IconLocation=$e+',0' }; $s.Description='Faheem Video Studio'; $s.Save()"
if errorlevel 1 echo  Could not create the shortcut. You can always double-click START.bat in this folder.

echo.
echo  ============================================================
echo   Done. Double-click "Faheem Video Studio" on your desktop
echo   - or START.bat in this folder. Problems? Run CHECK.bat.
echo   Ho gaya. Desktop par "Faheem Video Studio" par double-click karein.
echo  ============================================================
echo.
rem v1.2.0: open the studio right away (people expected INSTALL to open it).
echo  Opening the studio now... / Studio ab khul raha hai...
start "" "%~dp0START.bat"
echo  You can close this window. / Ye window band kar sakte hain.
pause
exit /b 0

:notextracted
echo  This file was started from inside the ZIP, or files are missing.
echo  Right-click the ZIP file, choose "Extract All...", open the extracted
echo  folder, then double-click INSTALL.bat there.
echo  ZIP ko pehle "Extract All" karein, phir nikle hue folder mein INSTALL.bat chalayein.
echo.
pause
exit /b 1

:nonode
echo  Node.js was not found. Install it once in Command Prompt:
echo     winget install OpenJS.NodeJS.LTS
echo  or download the LTS version from https://nodejs.org . Then CLOSE this window and run INSTALL.bat again.
echo  Node.js nahi mila. Upar wali command chalayein, window band karein, phir INSTALL.bat dobara.
echo.
pause
exit /b 1

:oldnode
for /f "delims=" %%v in ('node -v') do echo  Your Node.js is %%v - version 18 or newer is needed.
echo  Update it:  winget upgrade OpenJS.NodeJS.LTS   then run INSTALL.bat again.
echo.
pause
exit /b 1

:nonpm
echo  npm was not found next to Node.js. Re-install Node.js LTS from https://nodejs.org
echo  and tick "npm package manager", then run INSTALL.bat again.
echo.
pause
exit /b 1

:npmfail
echo.
echo  npm install failed. Common fixes:
echo   1. Check the internet connection, then run INSTALL.bat again.
echo   2. Move this folder to a simple place such as C:\FaheemVideoStudio and try again.
echo   3. If antivirus blocked a download, allow it and try again.
echo  Details are in the lines above. Run CHECK.bat for a full report.
echo.
pause
exit /b 1

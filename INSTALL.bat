@echo off
setlocal
cd /d "%~dp0"
title Faheem Video Studio - Install
echo.
echo  ===  FAHEEM VIDEO STUDIO  -  Install  ===
echo.
node --version >nul 2>&1
if errorlevel 1 (
  echo  Node.js not found. Install it once:  winget install OpenJS.NodeJS.LTS
  echo  Node.js nahi mila. Pehle upar wali command chalayein, phir INSTALL.bat dobara.
  pause
  exit /b 1
)
echo  [1/3] Installing app files (npm install, includes FFmpeg)...
call npm install --no-audit --no-fund
if errorlevel 1 (
  echo  npm install failed. Check internet and run INSTALL.bat again.
  pause
  exit /b 1
)
echo  [2/3] Installing the free voice (edge-tts, needs Python)...
python --version >nul 2>&1
if errorlevel 1 (
  echo  Python not found - voice will be silent until you install it:
  echo     winget install Python.Python.3.12
  echo     python -m pip install edge-tts
) else (
  python -m pip install --upgrade edge-tts
)
if not exist "%USERPROFILE%\.faheem-video" mkdir "%USERPROFILE%\.faheem-video"
echo  [3/3] Creating desktop shortcut...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$d=[Environment]::GetFolderPath('Desktop'); $s=(New-Object -ComObject WScript.Shell).CreateShortcut($d+'\Faheem Video Studio.lnk'); $s.TargetPath='%~dp0START.bat'; $s.WorkingDirectory='%~dp0'; $s.WindowStyle=7; $e=${env:ProgramFiles(x86)}+'\Microsoft\Edge\Application\msedge.exe'; if (Test-Path $e) { $s.IconLocation=$e+',0' }; $s.Description='Faheem Video Studio'; $s.Save()"
echo.
echo  Done. Double-click "Faheem Video Studio" on your desktop.
echo  Ho gaya. Desktop par "Faheem Video Studio" par double-click karein.
echo.
pause

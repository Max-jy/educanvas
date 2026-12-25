@echo off
setlocal
cd /d "%~dp0"
set "PATH=%~dp0..\.runtimes\node-v24.21.0-win-x64;%PATH%"
node --version >nul 2>&1 || goto missing
if not exist "dist\index.html" (
  call npm.cmd ci || goto failed
  call npm.cmd run build || goto failed
)
node launch.mjs
if errorlevel 1 goto failed
exit /b 0
:missing
echo Please install Node.js 24.
:failed
pause
exit /b 1

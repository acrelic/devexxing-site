@echo off
cd /d "%~dp0"
if not exist node_modules\stripe (
  call npm ci --omit=dev --ignore-scripts
  if errorlevel 1 exit /b 1
)
if not defined PORT set PORT=3000
set HOST=127.0.0.1
start "" http://127.0.0.1:%PORT%/
node server.js

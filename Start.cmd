@echo off
cd /d "%~dp0"
if not exist node_modules\@openworkerai\harness-sdk (
  call npm.cmd ci --include=optional
  if errorlevel 1 goto failed
)
node server.mjs --open
if not errorlevel 1 exit /b
:failed
pause

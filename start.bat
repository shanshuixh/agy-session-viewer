@echo off
chcp 65001 >nul
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js not found. Please install Node.js ^(https://nodejs.org/^) or open index.html directly and use "Compat Picker".
  pause
  exit /b 1
)
node "%~dp0server.js" %*

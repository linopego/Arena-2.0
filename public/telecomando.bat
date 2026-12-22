@echo off
title Telecomando Regia Gelsi
where node >nul 2>nul
if errorlevel 1 (
  echo Prima installa Node.js da https://nodejs.org e riavvia questo file.
  pause
  exit /b 1
)
node "%~dp0telecomando.mjs"
pause

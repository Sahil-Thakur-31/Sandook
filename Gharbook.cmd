@echo off
title Gharbook
cd /d "%~dp0"
where node >nul 2>nul || (echo Gharbook needs Node.js 24 or newer. Get it from https://nodejs.org & pause & exit /b 1)
if not exist node_modules (echo First run: installing, this takes a minute... & call npm install || (pause & exit /b 1))
if not exist dist\index.html (call npm run build || (pause & exit /b 1))
node server/main.ts --open
if errorlevel 1 pause

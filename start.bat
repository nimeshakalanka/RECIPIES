@echo off
title Priya Dream Kitchen
cd /d "%~dp0"
where node >nul 2>nul || (echo Please install Node.js from https://nodejs.org and try again. & pause & exit /b)
start "" http://localhost:4173
node server.js
pause

@echo off
setlocal
title NEXUS
cd /d "%~dp0"
echo.
docker info >nul 2>nul
if errorlevel 1 (
  echo   Docker is not running, so the game is not running either.
) else (
  docker compose stop
  if errorlevel 1 (echo   The game could not be stopped.) else echo   NEXUS is stopped. Everyone's progress is saved.
)
echo.
if not defined NEXUS_QUIET pause

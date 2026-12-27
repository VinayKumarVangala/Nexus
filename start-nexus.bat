@echo off
setlocal EnableExtensions DisableDelayedExpansion
title NEXUS: Beyond the Unknown
cd /d "%~dp0"

rem  Double-click to start. Options:
rem    set NEXUS_PORT=5000    use another port
rem    set NEXUS_QUIET=1      do not open the browser or wait for a key

echo.
echo   ================================================
echo      N E X U S  :  Beyond the Unknown
echo   ================================================
echo.
if not exist compose.yaml (
  echo   Some game files are missing. Extract the whole folder first, then try again.
  goto :fail
)

rem ---- 1. Docker ----
echo   [1/4] Looking for Docker...
where docker >nul 2>nul
if errorlevel 1 if exist "%ProgramFiles%\Docker\Docker\resources\bin\docker.exe" set "PATH=%PATH%;%ProgramFiles%\Docker\Docker\resources\bin"
where docker >nul 2>nul
if errorlevel 1 goto :install
docker compose version >nul 2>nul
if errorlevel 1 (
  echo   This Docker is too old. Please update Docker Desktop, then try again.
  goto :fail
)

rem ---- 2. Engine ----
docker info >nul 2>nul
if not errorlevel 1 goto :ready
echo   [2/4] Starting Docker Desktop. The first time can take a few minutes...
if not exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" (
  echo   Docker is installed but not running. Start it, then run this file again.
  goto :fail
)
start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
set /a tries=0
:wait
ping -n 4 127.0.0.1 >nul
docker info >nul 2>nul
if not errorlevel 1 goto :ready
set /a tries+=1
if %tries% lss 80 goto :wait
echo   Docker did not start. Open Docker Desktop, follow anything it asks, then run this file again.
goto :fail
:ready
echo   [2/4] Docker is running.

rem ---- 3. Port and address ----
if not defined NEXUS_PORT set "NEXUS_PORT=4173"
set "running="
for /f "tokens=2 delims=:" %%p in ('docker compose port game 4173 ^<nul 2^>nul') do set "running=%%p"
if defined running if "%running%"=="%NEXUS_PORT%" goto :address
powershell -NoProfile -Command "if (Get-NetTCPConnection -State Listen -LocalPort $env:NEXUS_PORT -ErrorAction SilentlyContinue) { exit 1 }"
if errorlevel 1 (
  echo   Another program is already using port %NEXUS_PORT%. Close it and try again,
  echo   or choose another port:  set NEXUS_PORT=5000
  goto :fail
)
:address
set "ip="
for /f "delims=" %%a in ('powershell -NoProfile -Command "Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } | Sort-Object { $_.NetIPv4Interface.InterfaceMetric } | Select-Object -First 1 | ForEach-Object { @($_.IPv4Address)[0].IPAddress }"') do set "ip=%%a"
set "NEXUS_LINKS="
if defined ip set "NEXUS_LINKS=http://%ip%:%NEXUS_PORT%"

rem ---- 4. Game ----
if not exist nexus-game.tar.gz goto :build
echo   [3/4] Preparing the game...
set "image="
for /f "delims=" %%i in ('docker compose config --images ^<nul 2^>nul') do set "image=%%i"
docker image inspect "%image%" >nul 2>nul
if not errorlevel 1 goto :up
docker load --quiet --input nexus-game.tar.gz
if errorlevel 1 (
  echo   nexus-game.tar.gz could not be read. Download the release again, then try once more.
  goto :fail
)
goto :up
:build
echo   [3/4] Building the game. The first time downloads what it needs...
docker compose build --quiet <nul
if errorlevel 1 (
  echo   The game could not be built. Check your internet connection and the message above.
  goto :fail
)
:up
echo   [4/4] Opening the city gates...
docker compose up -d --no-build --wait --wait-timeout 90 <nul >nul 2>nul
if errorlevel 1 (
  echo   The game did not start. This is what it said:
  docker compose up -d --no-build
  docker compose logs --tail 20
  goto :fail
)
set "key="
for /f "delims=" %%k in ('docker compose exec -T game cat /data/host-key.txt ^<nul') do set "key=%%k"

echo.
echo   ================================================
echo      Namaste, and welcome to NEXUS!
echo      The city is awake and waiting for you.
echo   ================================================
echo.
if defined ip (
  echo   SHARE THIS LINK with friends on the same Wi-Fi:
  echo.
  echo        %NEXUS_LINKS%
) else (
  echo   No network found. Only this computer can play for now.
)
echo.
echo   PHONES open the same link and become controllers.
echo.
echo   PLAY on this computer:
echo        http://localhost:%NEXUS_PORT%
echo.
echo   HOST the match and start it. Keep this link to yourself:
echo        http://localhost:%NEXUS_PORT%/#host=%key%
echo.
echo   Friends cannot connect? See docs\HOSTING.md.
echo.
if defined NEXUS_QUIET exit /b 0
start "" "http://localhost:%NEXUS_PORT%/#host=%key%"
echo   The host page is opening in your browser.
echo   You can close this window and the game keeps running.
echo.
choice /c SK /n /m "  Press S to stop the game, or K to keep it running and close this window: "
if errorlevel 2 exit /b 0
echo   Stopping the game...
docker compose stop >nul 2>nul
echo.
choice /c YN /n /m "  Save everyone's progress? [Y/N] "
if errorlevel 2 goto :erase
:save
if not exist saves mkdir saves
for /f "delims=" %%d in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd-HHmmss"') do set "file=saves\nexus-%%d.nexus"
docker compose run --rm --no-deps -T game node server/saves.ts <nul >"%file%" 2>nul
if errorlevel 1 goto :nocopy
echo   Saved on this computer. A copy to keep or move to another computer is here:
echo        "%cd%\%file%"
echo   See you soon!
goto :bye
:nocopy
del "%file%" >nul 2>nul
echo   Progress is kept on this computer, but the extra copy could not be written.
goto :bye
:erase
echo.
echo   This erases the money, vehicles and progress of every player. It cannot be undone.
choice /c EK /n /m "  Press E to erase everything, or K to keep it: "
if errorlevel 2 goto :save
docker compose run --rm --no-deps -T game node server/saves.ts --erase <nul >nul 2>nul
if errorlevel 1 (echo   The progress could not be erased.) else echo   Everything is erased. The next match starts fresh.
:bye
echo.
ping -n 6 127.0.0.1 >nul
exit /b 0

rem ---- Install Docker ----
:install
echo.
echo   NEXUS needs Docker Desktop, a free program for personal use.
echo   It is a large download from Docker, Inc. Windows will ask for permission,
echo   and you will be asked to accept Docker's terms.
echo.
if defined NEXUS_QUIET goto :fail
where winget >nul 2>nul
if errorlevel 1 goto :manual
choice /c YN /n /m "  Install Docker Desktop now? [Y/N] "
if errorlevel 2 goto :manual
winget install --exact --id Docker.DockerDesktop --source winget
if errorlevel 1 goto :manual
echo.
echo   Docker Desktop is installed. Restart the computer, open Docker Desktop once,
echo   then double-click start-nexus.bat again.
goto :hold
:manual
echo   Install it from https://www.docker.com/products/docker-desktop/
echo   then double-click start-nexus.bat again.
:fail
if defined NEXUS_QUIET exit /b 1
:hold
echo.
pause
exit /b 1

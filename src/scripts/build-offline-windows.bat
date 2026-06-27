@echo off
setlocal

echo ==========================================
echo RentLedger Offline Windows Build
echo ==========================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo ERROR: Node.js is not installed or not added to PATH.
  echo Install Node.js LTS first, then run this file again.
  pause
  exit /b 1
)

where npm >nul 2>nul
if %errorlevel% neq 0 (
  echo ERROR: npm is not installed or not added to PATH.
  pause
  exit /b 1
)

echo Installing dependencies...
call npm install
if %errorlevel% neq 0 (
  echo.
  echo ERROR: npm install failed.
  pause
  exit /b 1
)

echo.
echo Building Vite React app...
call npm run build
if %errorlevel% neq 0 (
  echo.
  echo ERROR: React build failed.
  pause
  exit /b 1
)

echo.
echo Creating Windows offline desktop installer...
call npm run dist:win
if %errorlevel% neq 0 (
  echo.
  echo ERROR: Windows installer build failed.
  pause
  exit /b 1
)

echo.
echo ==========================================
echo Build completed successfully!
echo Installer location:
echo release\RentLedger-Setup-1.0.0.exe
echo ==========================================
echo.

pause
endlocal
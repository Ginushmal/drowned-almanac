@echo off
setlocal
set "ALMANAC=%~dp0The Drowned Almanac.html"
if not exist "%ALMANAC%" (
  echo.
  echo The Drowned Almanac.html was not found next to this launcher.
  echo Run "npm run build" in this folder once, then try again.
  echo.
  pause
  exit /b 1
)
start "" "%ALMANAC%"
endlocal

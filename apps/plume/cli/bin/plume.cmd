@echo off
setlocal
set "PLUME_CLI_DIR=%~dp0.."
if not exist "%PLUME_CLI_DIR%\target\release\plume.exe" (
  echo Plume CLI is not built. Run script\build.ps1 first.
  exit /b 1
)
"%PLUME_CLI_DIR%\target\release\plume.exe" %*
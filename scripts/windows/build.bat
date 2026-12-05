@echo off
setlocal
set "ROOT=%~dp0..\.."
echo Building Plume Backend...
pushd "%ROOT%\apps\plume\backend"
npx tsc
if errorlevel 1 (
  popd
  echo Backend build failed.
  exit /b 1
)
popd
echo Building Plume Frontend...
pushd "%ROOT%\apps\plume\frontend"
npx vite build --mode development
if errorlevel 1 (
  popd
  echo Frontend build failed.
  exit /b 1
)
popd
echo Done!

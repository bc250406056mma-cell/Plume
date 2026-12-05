@echo off
setlocal
set "ROOT=%~dp0..\.."
echo.
echo  Starting Plume (production)...
echo  Backend:  http://localhost:3001
echo  Frontend: http://localhost:5173
echo.

netstat -ano | findstr "LISTENING" | findstr ":3001 " >nul
if errorlevel 1 (
  start "Plume Backend" cmd /c "cd /d ""%ROOT%\apps\plume\backend"" && node dist/api/server.js"
  ping -n 3 127.0.0.1 >nul
) else (
  echo  Backend already running on port 3001
)

netstat -ano | findstr "LISTENING" | findstr ":5173 " >nul
if errorlevel 1 (
  start "Plume Frontend" cmd /c "cd /d ""%ROOT%\apps\plume\frontend"" && npx vite preview"
) else (
  echo  Frontend already running on port 5173
)

endlocal

@echo off
setlocal
cd /d "%~dp0.."
if not defined VSCMD_VER call "%ProgramFiles%\Microsoft Visual Studio\18\Community\VC\Auxiliary\Build\vcvars32.bat"
if errorlevel 1 exit /b 1
call npm ci --legacy-peer-deps --ignore-scripts || exit /b 1
call npm ci --prefix dev --ignore-scripts || exit /b 1
call npm ci --prefix Studio\IDE --ignore-scripts || exit /b 1
if not exist "%TEMP%\node-v22.24.0-win-x64.zip" curl.exe -fL https://nodejs.org/dist/v22.24.0/node-v22.24.0-win-x64.zip -o "%TEMP%\node-v22.24.0-win-x64.zip" || exit /b 1
python Studio\portable.py

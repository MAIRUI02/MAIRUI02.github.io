@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\express\package.json" (
  call npm.cmd install --no-audit --no-fund
  if errorlevel 1 goto failed
)
set "ENGINE="
if exist "%~dp0..\.studio-runtime\node.exe" call :probe "%~dp0..\.studio-runtime\node.exe"
if not defined ENGINE for /f "delims=" %%N in ('where node.exe 2^>nul') do call :probe "%%N"
if not defined ENGINE for /d %%D in ("%ProgramFiles%\WindowsApps\OpenAI.CodexPrimaryRuntime.*") do call :probe "%%~fD\dependencies\node\bin\node.exe"
if not defined ENGINE (
  echo Cannot load the Studio dependencies. Please install Node.js 24.
  goto failed
)
echo Using "%ENGINE%"
if /i "%~1"=="--check" goto check
echo Keep this window open while using Studio.
"%ENGINE%" server.js --open-studio
if errorlevel 1 goto failed
exit /b 0

:probe
if defined ENGINE exit /b 0
if not exist "%~1" exit /b 0
"%~1" -e "require('express');require('cheerio')" >nul 2>&1
if "%errorlevel%"=="0" set "ENGINE=%~1"
exit /b 0

:check
"%ENGINE%" --input-type=module -e "import './server.js';setTimeout(async()=>{for(const f of ['studio.html','play-notes.js','play-notes.css']){const r=await fetch('http://127.0.0.1:3000/'+f);const s=await r.text();if(!r.ok || !s.includes(f.endsWith('css')?'.pn-bar':'mountNotes'))process.exit(1);console.log(f,r.status)}process.exit(0)},300)"
exit /b %errorlevel%

:failed
echo Studio could not start. Please keep this message for troubleshooting.
pause
exit /b 1

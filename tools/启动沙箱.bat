@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0.."
echo Linux 实验沙箱
echo 仓库目录：%CD%
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1"
if errorlevel 1 pause
endlocal

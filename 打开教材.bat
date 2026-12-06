@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
echo Linux 操作系统与数据库教材
echo 仓库目录：%CD%
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\serve.ps1" --open-page=index.html
if errorlevel 1 pause
endlocal

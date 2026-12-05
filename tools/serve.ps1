# Windows 启动脚本：检查镜像 -> 缺则调用 fetch-image.sh -> 启动服务器 -> 打开沙箱页。
# 建议在 Git Bash 或 WSL 可用的环境下使用，以便自动下载和校验镜像。

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$Distro = "debian"
$DebianImage = Join-Path $Root "assets/sandbox/distros/debian.erofs"
$AlpineImage = Join-Path $Root "assets/sandbox/distros/alpine.erofs"
$FetchScript = Join-Path $Root "tools/fetch-image.sh"

function Find-Python {
    foreach ($name in @("python", "python3", "py")) {
        $cmd = Get-Command $name -ErrorAction SilentlyContinue
        if ($cmd) { return $cmd.Source }
    }
    return $null
}

$Python = Find-Python
if (-not $Python) {
    Write-Host "错误：没有找到 Python 3。" -ForegroundColor Red
    Write-Host "请先安装 Python 3：https://www.python.org/downloads/"
    exit 1
}

$Bash = Get-Command bash -ErrorAction SilentlyContinue
if ($Bash) {
    Write-Host "==> 检查 Debian 镜像（首次需要下载约 78 MB，请耐心等待）"
    & $Bash.Source $FetchScript debian
    if ($LASTEXITCODE -ne 0) {
        Write-Host ""
        Write-Host "Debian 镜像没有准备好，改用 4 MB 的 Alpine 镜像继续。" -ForegroundColor Yellow
        Write-Host "Alpine 只带少量命令，部分实验会受限。"
        & $Bash.Source $FetchScript alpine
        if ($LASTEXITCODE -ne 0) {
            Write-Host ""
            Write-Host "Alpine 镜像也没有下载成功。请检查网络后重试。" -ForegroundColor Red
            Write-Host "或手动运行：bash tools/fetch-image.sh debian"
            exit 1
        }
        $Distro = "alpine"
    }
} else {
    Write-Host "未找到 bash，跳过自动下载与 sha256 校验。" -ForegroundColor Yellow
    if (-not (Test-Path $DebianImage)) {
        if (Test-Path $AlpineImage) {
            Write-Host "只找到 Alpine 镜像，改用 Alpine 启动（功能受限）。" -ForegroundColor Yellow
            $Distro = "alpine"
        } else {
            Write-Host "错误：assets/sandbox/distros/ 下没有镜像。" -ForegroundColor Red
            Write-Host "请安装 Git for Windows 后运行：bash tools/fetch-image.sh"
            Write-Host "或手动下载 debian.erofs 放到 assets/sandbox/distros/ 目录。"
            exit 1
        }
    }
}

Write-Host ""
Write-Host "==> 启动本地服务器并打开浏览器"
Write-Host "    关闭这个窗口，或按 Ctrl+C，服务器就会停止。"
Write-Host ""

& $Python (Join-Path $Root "tools/serve.py") 8766 --open "--distro=$Distro"
exit $LASTEXITCODE

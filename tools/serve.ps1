# Windows 启动脚本：检查本地镜像 -> 缺则调用 fetch-image.sh -> 启动服务器 -> 打开沙箱页。
# 建议在 Git Bash 或 WSL 可用的环境下使用，以便自动下载和校验镜像。

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

# 打开哪个页面：--open-page=index.html（缺省 sandbox.html，保持向后兼容）。
# 端口参数可选（缺省 8766，占用时由 serve.py/serve.pl 自动顺延）。
$Port = 8766
$OpenPage = "sandbox.html"
foreach ($arg in $args) {
    if ($arg -match '^--open-page=(.+)$') {
        $OpenPage = $Matches[1].Trim().TrimStart('/')
    } elseif ($arg -match '^\d+$') {
        $Port = [int]$arg
    }
}
if (-not $OpenPage) { $OpenPage = "sandbox.html" }

$ToolsImage = Join-Path $Root "assets/sandbox/distros/debian-tools.erofs"
$DebianImage = Join-Path $Root "assets/sandbox/distros/debian.erofs"
$AlpineImage = Join-Path $Root "assets/sandbox/distros/alpine.erofs"
$FetchScript = Join-Path $Root "tools/fetch-image.sh"

function Test-Python3 {
    param($Path)
    try {
        & $Path -c "import sys; sys.exit(0 if sys.version_info[0] == 3 else 1)" 2>$null | Out-Null
        return ($LASTEXITCODE -eq 0)
    } catch {
        return $false
    }
}

function Find-Python {
    foreach ($name in @("python3", "python", "py")) {
        $cmd = Get-Command $name -ErrorAction SilentlyContinue
        if ($cmd -and (Test-Python3 $cmd.Source)) { return $cmd.Source }
    }
    return $null
}

function Get-Distro {
    if ((Test-Path $ToolsImage) -and ((Get-Item $ToolsImage).Length -gt 0)) { return "debian-tools" }
    if ((Test-Path $DebianImage) -and ((Get-Item $DebianImage).Length -gt 0)) { return "debian" }
    if ((Test-Path $AlpineImage) -and ((Get-Item $AlpineImage).Length -gt 0)) { return "alpine" }
    return ""
}

$Python = Find-Python
$Perl = Get-Command perl -ErrorAction SilentlyContinue
if (-not $Python -and -not $Perl) {
    Write-Host "错误：没有找到可用的 Python 3 或 Perl。" -ForegroundColor Red
    Write-Host "请先安装 Python 3：https://www.python.org/downloads/"
    exit 1
}

$Distro = Get-Distro
$Bash = Get-Command bash -ErrorAction SilentlyContinue
if (-not $Distro) {
    if ($Bash) {
        Write-Host "==> 本地没有镜像，下载默认镜像（debian-tools；源不可用时回落官方 debian）"
        & $Bash.Source $FetchScript
        if ($LASTEXITCODE -ne 0) {
            Write-Host "默认镜像没有下载成功，稍后尝试 4 MB 的 Alpine 镜像。" -ForegroundColor Yellow
        }
        $Distro = Get-Distro
        if (-not $Distro) {
            Write-Host "==> 尝试下载 4 MB 的 Alpine 镜像" -ForegroundColor Yellow
            & $Bash.Source $FetchScript alpine
            if ($LASTEXITCODE -ne 0) {
                Write-Host ""
                Write-Host "Alpine 镜像也没有下载成功。请检查网络后重试。" -ForegroundColor Red
                Write-Host "或手动运行：bash tools/fetch-image.sh debian-tools"
                exit 1
            }
            $Distro = "alpine"
        }
    } else {
        Write-Host "未找到 bash，无法自动下载与 sha256 校验。" -ForegroundColor Yellow
        Write-Host "错误：assets/sandbox/distros/ 下没有镜像。" -ForegroundColor Red
        Write-Host "请安装 Git for Windows 后运行：bash tools/fetch-image.sh"
        Write-Host "或手动下载 debian-tools.erofs / debian.erofs / alpine.erofs 放到 assets/sandbox/distros/ 目录。"
        exit 1
    }
}

switch ($Distro) {
    "debian-tools" { Write-Host "==> 使用 debian-tools：vim / git / python3 / sqlite3 / iproute2 等已装好" }
    "debian" { Write-Host "==> 使用官方 Debian 镜像：第 5/6/7/10 章需要联网后 sudo apt-get install vim git python3 sqlite3 iproute2" -ForegroundColor Yellow }
    "alpine" { Write-Host "==> 使用 Alpine 精简镜像：功能受限，部分章节需要先安装软件" -ForegroundColor Yellow }
}

Write-Host ""
Write-Host "==> 启动本地服务器并打开浏览器"
Write-Host "    关闭这个窗口，或按 Ctrl+C，服务器就会停止。"
Write-Host ""

if ($Python) {
    & $Python (Join-Path $Root "tools/serve.py") $Port --open "--open-page=$OpenPage" "--distro=$Distro"
} else {
    & $Perl.Source (Join-Path $Root "tools/serve.pl") $Port --open "--open-page=$OpenPage" "--distro=$Distro"
}
exit $LASTEXITCODE

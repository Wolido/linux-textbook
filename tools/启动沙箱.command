#!/bin/bash
# macOS 双击入口：检查镜像 → 缺则下载 → 启动本地服务器 → 打开沙箱页。
set -u

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT" || exit 1

DISTRO="debian"
DEBIAN="$ROOT/assets/sandbox/distros/debian.erofs"
ALPINE="$ROOT/assets/sandbox/distros/alpine.erofs"

echo "Linux 实验沙箱"
echo "仓库目录：$ROOT"
echo ""

echo "==> 检查 Debian 镜像（首次需要下载约 78 MB，请耐心等待）"
if ! bash "$ROOT/tools/fetch-image.sh" debian; then
  echo ""
  echo "Debian 镜像没有准备好，改用 4 MB 的 Alpine 镜像继续。"
  echo "Alpine 只带少量命令，部分实验会受限；网络恢复后重新双击本脚本即可补齐 Debian。"
  if ! bash "$ROOT/tools/fetch-image.sh" alpine; then
    echo ""
    echo "Alpine 镜像也没有下载成功。请检查网络后重试，"
    echo "或手动运行：bash tools/fetch-image.sh debian"
    echo ""
    read -r -p "按回车键关闭窗口…" _
    exit 1
  fi
  DISTRO="alpine"
fi

PYTHON=""
if command -v python3 >/dev/null 2>&1; then
  PYTHON="python3"
elif command -v python >/dev/null 2>&1; then
  PYTHON="python"
else
  echo "错误：没有找到 Python 3。"
  echo "请先安装 Python 3（https://www.python.org/downloads/），然后再双击本脚本。"
  read -r -p "按回车键关闭窗口…" _
  exit 1
fi

echo ""
echo "==> 启动本地服务器并打开浏览器"
echo "    地址：http://127.0.0.1:8766/sandbox.html"
echo "    关闭这个终端窗口，或按 Ctrl+C，服务器就会停止。"
echo ""

exec "$PYTHON" "$ROOT/tools/serve.py" 8766 --open "--distro=$DISTRO"

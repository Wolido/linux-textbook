#!/bin/bash
# macOS 双击入口：检查本地镜像 → 缺则下载 → 启动本地服务器 → 打开沙箱页。
set -u

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT" || exit 1

TOOLS="$ROOT/assets/sandbox/distros/debian-tools.erofs"
DEBIAN="$ROOT/assets/sandbox/distros/debian.erofs"
ALPINE="$ROOT/assets/sandbox/distros/alpine.erofs"

pick_distro() {
  if [ -s "$TOOLS" ]; then
    echo "debian-tools"
  elif [ -s "$DEBIAN" ]; then
    echo "debian"
  elif [ -s "$ALPINE" ]; then
    echo "alpine"
  fi
}

echo "Linux 实验沙箱"
echo "仓库目录：$ROOT"
echo ""

DISTRO="$(pick_distro)"
if [ -z "$DISTRO" ]; then
  echo "==> 本地没有镜像，下载默认镜像（debian-tools；源不可用时回落官方 debian）"
  if ! bash "$ROOT/tools/fetch-image.sh"; then
    echo ""
    echo "默认镜像没有下载成功，稍后尝试 4 MB 的 Alpine 镜像。"
  fi
  DISTRO="$(pick_distro)"
fi

if [ -z "$DISTRO" ]; then
  echo ""
  echo "==> 尝试下载 4 MB 的 Alpine 镜像"
  if bash "$ROOT/tools/fetch-image.sh" alpine; then
    DISTRO="alpine"
    echo "Alpine 只带少量命令，部分实验会受限；网络恢复后重新双击本脚本即可补齐 debian-tools。"
  else
    echo ""
    echo "Alpine 镜像也没有下载成功。请检查网络后重试，"
    echo "或手动运行：bash tools/fetch-image.sh debian-tools"
    echo ""
    read -r -p "按回车键关闭窗口…" _
    exit 1
  fi
fi

case "$DISTRO" in
  debian-tools)
    echo "==> 使用 debian-tools：vim / git / python3 / sqlite3 / iproute2 等已装好"
    ;;
  debian)
    echo "==> 使用官方 Debian 镜像：第 5/6/7/10 章需要联网后 sudo apt-get install vim git python3 sqlite3 iproute2"
    ;;
  alpine)
    echo "==> 使用 Alpine 精简镜像：功能受限，部分章节需要先安装软件"
    ;;
esac

PYTHON=""
SKIP_PYTHON=0
# macOS：Xcode CLT 未安装时，/usr/bin/python3 会触发安装弹窗，直接跳过 Python 候选。
if command -v xcode-select >/dev/null 2>&1; then
  if ! xcode-select -p >/dev/null 2>&1; then
    SKIP_PYTHON=1
    echo "==> 未检测到 Xcode 命令行工具，跳过 python3/python，使用系统自带 Perl。"
  fi
fi
if [ "$SKIP_PYTHON" -eq 0 ]; then
  if command -v python3 >/dev/null 2>&1 && python3 -c 'import sys; sys.exit(0 if sys.version_info[0] == 3 else 1)' >/dev/null 2>&1; then
    PYTHON="python3"
  elif command -v python >/dev/null 2>&1 && python -c 'import sys; sys.exit(0 if sys.version_info[0] == 3 else 1)' >/dev/null 2>&1; then
    PYTHON="python"
  fi
fi

if [ -n "$PYTHON" ]; then
  SERVER=( "$PYTHON" "$ROOT/tools/serve.py" 8766 --open "--distro=$DISTRO" )
elif command -v perl >/dev/null 2>&1 && perl -e 'print "ok"' >/dev/null 2>&1; then
  echo "==> 使用 Perl 服务器（系统自带，无需 Python）"
  SERVER=( perl "$ROOT/tools/serve.pl" 8766 --open "--distro=$DISTRO" )
else
  echo "错误：没有找到可用的 Python 3 或 Perl 5。"
  echo "macOS 系统自带 Perl，正常不该走到这里。请把这段输出发给老师，"
  echo "或手动运行：perl \"$ROOT/tools/serve.pl\" 8766 --open --distro=$DISTRO"
  read -r -p "按回车键关闭窗口…" _
  exit 1
fi

echo ""
echo "==> 启动本地服务器并打开浏览器"
echo "    服务器会在下面打印实际地址；如果 8766 被占用，会自动顺延。"
echo "    关闭这个终端窗口，或按 Ctrl+C，服务器就会停止。"
echo ""

exec "${SERVER[@]}"

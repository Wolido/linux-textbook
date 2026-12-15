#!/bin/sh
# 下载并校验 Linux 沙箱系统镜像。
#
# 用法：
#   bash tools/fetch-image.sh              # 默认：debian-tools；源不可用时回落官方 debian
#   bash tools/fetch-image.sh debian-tools # 只下载带工具的教材镜像（约 149 MB）
#   bash tools/fetch-image.sh debian       # 官方 debian 镜像（约 78 MB）
#   bash tools/fetch-image.sh alpine       # 精简 alpine（约 4 MB）
#   bash tools/fetch-image.sh all          # 三种都尝试下载
#
# 换源：
#   SANDBOX_IMAGE_BASE=https://your-mirror/sandbox/ bash tools/fetch-image.sh
#       # 只影响 debian-tools 源
#   UNKERNEL_MIRROR=https://your-mirror/unkernel/ bash tools/fetch-image.sh debian
#       # 只影响官方 debian/alpine 源

set -eu

VERSION="0.3.0-261202-b033dc7"
UNKERNEL_DEFAULT_BASE="https://github.com/pithings/unkernel/releases/download/v${VERSION}"
SANDBOX_DEFAULT_BASE="https://github.com/Wolido/linux-textbook/releases/download/sandbox-v2"

UNKERNEL_BASE="${UNKERNEL_MIRROR:-$UNKERNEL_DEFAULT_BASE}"
SANDBOX_BASE="${SANDBOX_IMAGE_BASE:-$SANDBOX_DEFAULT_BASE}"

case "$UNKERNEL_BASE" in
  */) ;;
  *) UNKERNEL_BASE="$UNKERNEL_BASE/" ;;
esac
case "$SANDBOX_BASE" in
  */) ;;
  *) SANDBOX_BASE="$SANDBOX_BASE/" ;;
esac

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
DEST="$ROOT/assets/sandbox/distros"
mkdir -p "$DEST"

SHA_TOOLS="b589f8639fa706fee8fe80d94fa04329f7557830062f5ce32e8a1d39361e685f"
SHA_DEBIAN="3287d779063081d036e1e616ef0b41c601736ad46ad778ad048644a26eaa7450"
SHA_ALPINE="2826402c876e22d1ac0fa07d9324eb66273234aaaf8e81b8b8521db517e3c395"

hash_file() {
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  elif command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  else
    echo "错误：找不到 shasum 或 sha256sum，无法校验文件。" >&2
    return 1
  fi
}

fetch_image() {
  name="$1"
  expected="$2"
  size="$3"
  base="$4"
  url="${base}${name}.erofs"
  target="$DEST/${name}.erofs"

  if [ -f "$target" ]; then
    echo "==> 已存在 ${name}.erofs，先校验 sha256 …"
    actual=$(hash_file "$target") || return 1
    if [ "$actual" = "$expected" ]; then
      echo "    校验通过：${name}.erofs（${size}）"
      return 0
    fi
    echo "    校验失败：文件可能下载不完整，删除后重新下载。"
    rm -f "$target"
  fi

  if ! command -v curl >/dev/null 2>&1; then
    echo "错误：找不到 curl。macOS 与大多数 Linux 已自带；Windows 请在 Git Bash 或 WSL 中运行。" >&2
    return 1
  fi

  echo "==> 下载 ${name}.erofs（${size}）"
  echo "    来源：$url"
  if ! curl --fail --location --retry 2 --connect-timeout 20 --progress-bar "$url" -o "${target}.part"; then
    rm -f "${target}.part"
    echo "" >&2
    echo "下载失败：${name}.erofs 没有拿到。" >&2
    if [ "$name" = "debian-tools" ]; then
      echo "  debian-tools 源可以设置 SANDBOX_IMAGE_BASE 指向镜像目录；" >&2
    else
      echo "  官方源可以设置 UNKERNEL_MIRROR 指向镜像目录；" >&2
    fi
    echo "  也可以先下载小镜像：bash tools/fetch-image.sh alpine" >&2
    return 1
  fi

  echo "==> 校验 sha256 …"
  actual=$(hash_file "${target}.part") || return 1
  if [ "$actual" != "$expected" ]; then
    rm -f "${target}.part"
    echo "错误：sha256 不匹配。" >&2
    echo "  期望：$expected" >&2
    echo "  实际：$actual" >&2
    echo "文件已删除，请重试或更换镜像源。" >&2
    return 1
  fi

  mv "${target}.part" "$target"
  echo "    完成：$target"
}

fetch_tools() {
  fetch_image debian-tools "$SHA_TOOLS" "155,750,400 字节" "$SANDBOX_BASE"
}

fetch_debian() {
  fetch_image debian "$SHA_DEBIAN" "77,791,232 字节" "$UNKERNEL_BASE"
}

fetch_alpine() {
  fetch_image alpine "$SHA_ALPINE" "4,046,848 字节" "$UNKERNEL_BASE"
}

target="${1:-default}"
failed=0

case "$target" in
  default)
    if ! fetch_tools; then
      echo ""
      echo "debian-tools 源不可用（404 或网络失败），回落到官方 debian.erofs。"
      echo "提示：本地没有带工具的镜像；第 5/6/7/10 章（Git / Vim / 网络 / 数据库）"
      echo "      需要联网后 sudo apt-get install 对应软件。"
      fetch_debian || failed=1
    fi
    ;;
  debian-tools)
    fetch_tools || failed=1
    ;;
  debian)
    fetch_debian || failed=1
    ;;
  alpine)
    fetch_alpine || failed=1
    ;;
  all)
    fetch_tools || failed=1
    fetch_debian || failed=1
    fetch_alpine || failed=1
    ;;
  -h|--help|help)
    sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//'
    exit 0
    ;;
  *)
    echo "用法：bash tools/fetch-image.sh [debian-tools|debian|alpine|all]" >&2
    exit 2
    ;;
esac

if [ "$failed" -ne 0 ]; then
  echo "" >&2
  echo "有镜像没有下载成功。若只想先跑通终端，可执行：" >&2
  echo "  bash tools/fetch-image.sh alpine" >&2
  echo "然后在地址后加 ?distro=alpine（启动脚本会自动处理）。" >&2
  exit 1
fi

echo "全部完成。"

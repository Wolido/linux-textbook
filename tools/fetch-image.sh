#!/bin/sh
# 下载并校验 unkernel 官方系统镜像。
#
# 用法：
#   bash tools/fetch-image.sh              # 下载 debian（约 78 MB）
#   bash tools/fetch-image.sh alpine       # 只下载 alpine（约 4 MB）
#   bash tools/fetch-image.sh all          # 两个都下载
#
# 国内网络可换源（指向包含 release 文件的镜像目录）：
#   UNKERNEL_MIRROR=https://your-mirror.example/unkernel/ bash tools/fetch-image.sh

set -eu

VERSION="0.3.0-261202-b033dc7"
DEFAULT_BASE="https://github.com/pithings/unkernel/releases/download/v${VERSION}"
BASE="${UNKERNEL_MIRROR:-$DEFAULT_BASE}"

case "$BASE" in
  */) ;;
  *) BASE="$BASE/" ;;
esac

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
DEST="$ROOT/assets/sandbox/distros"
mkdir -p "$DEST"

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
  url="${BASE}${name}.erofs"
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
    echo "下载失败。可以这样排查：" >&2
    echo "  1. 检查网络是否能访问 GitHub release；" >&2
    echo "  2. 国内网络可设置 UNKERNEL_MIRROR 指向镜像目录后重试；" >&2
    echo "  3. 也可以先下载小镜像：bash tools/fetch-image.sh alpine" >&2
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

targets=""
case "${1:-debian}" in
  debian) targets="debian" ;;
  alpine) targets="alpine" ;;
  all) targets="debian alpine" ;;
  -h|--help|help)
    sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'
    exit 0
    ;;
  *)
    echo "用法：bash tools/fetch-image.sh [debian|alpine|all]" >&2
    exit 2
    ;;
esac

failed=0
for name in $targets; do
  if [ "$name" = "debian" ]; then
    fetch_image debian "$SHA_DEBIAN" "77,791,232 字节" || failed=1
  else
    fetch_image alpine "$SHA_ALPINE" "4,046,848 字节" || failed=1
  fi
done

if [ "$failed" -ne 0 ]; then
  echo "" >&2
  echo "有镜像没有下载成功。若只想先跑通终端，可执行：" >&2
  echo "  bash tools/fetch-image.sh alpine" >&2
  echo "然后在地址后加 ?distro=alpine（启动脚本会自动处理）。" >&2
  exit 1
fi

echo "全部完成。"

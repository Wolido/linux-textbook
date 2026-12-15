# 沙箱系统镜像

这个目录放 unkernel 沙箱使用的 Linux 系统镜像。镜像是几十 MB 的二进制文件，
**不提交到 git**（`.gitignore` 只保留本说明文件），需要时用脚本下载。

## 镜像清单

| 文件 | 大小（字节） | sha256 | 说明 |
| --- | ---: | --- | --- |
| `debian-tools.erofs` | 155,750,400 | `b589f8639fa706fee8fe80d94fa04329f7557830062f5ce32e8a1d39361e685f` | **默认**。Debian 13 用户空间，已装 vim、git、python3、sqlite3、iproute2、procps、less、tree、file、nano、DuckDB CLI v2.0.1 与 Python duckdb 模块 2.0.1（无 pandas）等 |
| `debian.erofs` | 77,791,232 | `3287d779063081d036e1e616ef0b41c601736ad46ad778ad048644a26eaa7450` | unkernel 官方 Debian 13 镜像；没有 vim/git/python3/sqlite3/iproute2 |
| `alpine.erofs` | 4,046,848 | `2826402c876e22d1ac0fa07d9324eb66273234aaaf8e81b8b8521db517e3c395` | Alpine 精简镜像，只适合先确认终端能跑起来 |

## 来源

- `debian.erofs`、`alpine.erofs`：unkernel 官方 release
  - 项目：<https://github.com/pithings/unkernel>
  - 版本：`0.3.0-261202-b033dc7`
  - 目录：<https://github.com/pithings/unkernel/releases/download/v0.3.0-261202-b033dc7/>
- `debian-tools.erofs`：本教材维护的增强镜像
  - 基于上面的官方 `debian.erofs`，在 chroot 里补装
    `vim git python3 sqlite3 iproute2 procps less tree file nano`，
    再用 zstd 重新打包成 erofs。
  - 下载目录：<https://github.com/Wolido/linux-textbook/releases/download/sandbox-v2/>

## 页面如何选择镜像

不显式传 `?distro=` 时，页面按以下顺序探测，选第一个存在的：

1. `debian-tools.erofs`
2. `debian.erofs`
3. `alpine.erofs`
4. 都没有 → 显示「需要下载镜像」卡片并给出 `fetch-image.sh` 用法

显式参数优先于这条链：

- `?distro=debian-tools` → 默认增强镜像
- `?distro=debian` → 官方 Debian 镜像（不是 debian-tools）
- `?distro=alpine` → Alpine 精简镜像
- `?distro=<相对路径>` → 使用指定镜像文件

启动脚本（`tools/启动沙箱.command` / `tools/启动沙箱.bat`）也按同一条链选择；
本地一个镜像都没有时，先运行 `fetch-image.sh` 默认下载 debian-tools，失败回落官方
debian；仍失败再退回 Alpine，并明确提示「功能受限」。

## 怎么获取

在仓库根目录运行：

```sh
bash tools/fetch-image.sh              # 默认 debian-tools；源不可用时回落官方 debian
bash tools/fetch-image.sh debian-tools # 只下载带工具的教材镜像（约 149 MB）
bash tools/fetch-image.sh debian       # 官方 debian（约 78 MB）
bash tools/fetch-image.sh alpine       # 只下载 alpine（约 4 MB）
bash tools/fetch-image.sh all          # 三种都尝试下载
```

脚本会显示下载进度、用 `sha256` 校验，校验失败会自动删除坏文件。已经存在且校验
通过的文件不会重复下载。换源时两个变量互不影响：

```sh
# 只影响 debian-tools 源
SANDBOX_IMAGE_BASE=https://your-mirror.example/sandbox/ bash tools/fetch-image.sh

# 只影响官方 debian/alpine 源
UNKERNEL_MIRROR=https://your-mirror.example/unkernel/ bash tools/fetch-image.sh debian
```

两个变量都应指向包含对应 `.erofs` 文件的目录（末尾斜杠可有可无）。

## 许可

`debian.erofs` / `alpine.erofs` 由 unkernel 官方 release 提供；`debian-tools.erofs`
是在官方 Debian 镜像基础上补装软件后重新打包。unkernel 本身以
`MIT AND GPL-2.0-only` 聚合，Debian 用户空间包含 GPL 等自由软件组件。教材只分发
下载脚本，不重新分发镜像；使用和再分发前请阅读 unkernel 仓库与镜像内各软件包的
许可证。

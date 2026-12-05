# 沙箱系统镜像

这个目录放 unkernel 沙箱使用的 Linux 系统镜像。镜像是几十 MB 的二进制文件，
**不提交到 git**（`.gitignore` 只保留本说明文件），需要时用脚本下载。

## 来源与版本

- 项目：unkernel（<https://github.com/pithings/unkernel>）
- 版本：`0.3.0-261202-b033dc7`
- 官方 release：<https://github.com/pithings/unkernel/releases/tag/v0.3.0-261202-b033dc7>
- 下载目录：<https://github.com/pithings/unkernel/releases/download/v0.3.0-261202-b033dc7/>

| 文件 | 大小（字节） | sha256 |
| --- | ---: | --- |
| `debian.erofs` | 77,791,232 | `3287d779063081d036e1e616ef0b41c601736ad46ad778ad048644a26eaa7450` |
| `alpine.erofs` | 4,046,848 | `2826402c876e22d1ac0fa07d9324eb66273234aaaf8e81b8b8521db517e3c395` |

Debian 镜像是 Debian 13（trixie）用户空间，包含 bash、curl、wget、htop、tmux、
sudo、perl、awk、sed、grep、tar 等常用工具；**没有** vim、git、python3、sqlite3、
ssh、gcc。Alpine 镜像体积小，只适合先确认终端能跑起来。

## 怎么获取

在仓库根目录运行：

```sh
bash tools/fetch-image.sh            # debian（约 78 MB）
bash tools/fetch-image.sh alpine     # 只下载 alpine（约 4 MB）
bash tools/fetch-image.sh all        # 两个都下载
```

脚本会显示下载进度、用 `sha256` 校验，校验失败会自动删除坏文件。已经存在且校验
通过的文件不会重复下载。国内网络可以换源：

```sh
UNKERNEL_MIRROR=https://your-mirror.example/unkernel/ bash tools/fetch-image.sh
```

`UNKERNEL_MIRROR` 应指向包含两个 `.erofs` 文件的目录（末尾斜杠可有可无）。

macOS 双击 `tools/启动沙箱.command`、Windows 双击 `tools/启动沙箱.bat`，
启动脚本会在镜像缺失时自动调用 `fetch-image.sh`；Debian 下载失败会退回 Alpine，
并提示「功能受限」。

## 许可

镜像由 unkernel 官方 release 提供。unkernel 本身以 `MIT AND GPL-2.0-only` 聚合，
Debian 用户空间包含 GPL 等自由软件组件。教材只分发下载脚本，不重新分发镜像；
使用和再分发前请阅读 unkernel 仓库与镜像内各软件包的许可证。

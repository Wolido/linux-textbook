# Linux操作系统与数据库

北京航空航天大学材料科学与工程学科「材料智能设计实验班」及「强基计划」专业课程《Linux操作系统与数据库》的配套教材，正在编写中。

> ⚠️ **本书仍在编写中，大量内容有待修订和完善。**  
> 各章节陆续更新，如发现错漏或有改进想法，欢迎提交 Issue 或 Pull Request。

> 本书由 HTML 正文和浏览器内真 Linux 实验沙箱组成，不是纯静态站点：正文无需构建，双击 `index.html` 即可离线阅读；实验沙箱需要本地服务器（提供 COOP/COEP 响应头）和约 149 MB 的 Debian 镜像，双击根目录 `打开教材.command` / `打开教材.bat` 会自动准备并启动。

## 适合谁读

- 刚接触 Linux 的大学生或自学者
- 需要为 AI / 数据科学打基础的材料、计算机等相关专业学生
- 想系统了解 Linux 命令行、Git、Docker、数据库等实用技能的开发者

## 内容概览

全书共 12 章 + 一个延伸阅读合集。

| 章节 | 内容 |
|------|------|
| 第一章 | Linux 的基础知识 |
| 第二章 | Shell 与命令行 |
| 第三章 | 用户、权限与软件安装 |
| 第四章 | Linux 好用的工具 |
| 第五章 | Git |
| 第六章 | Vim 文本编辑器 |
| 第七章 | 网络基础 |
| 第八章 | Web 与 API |
| 第九章 | Docker |
| 第十章 | 数据库 |
| 第十一章 | DuckDB |
| 第十二章 | 结语 |

**延伸阅读**还包含 XZ Utils 后门事件、Android/Linux 关系、GNU Hurd、macOS 与 Linux、开源运动、Unix 战争等多个专题案例。

## 文件结构

```
linux-textbook/
├── index.html               # 封面与全书目录
├── preface.html             # 序言
├── sandbox.html             # 实验沙箱（真 Linux 终端）
├── coi-serviceworker.min.js # 补 COOP/COEP 响应头（Service Worker scope 必须在根目录）
├── 打开教材.command             # macOS 双击启动（缺镜像时自动下载）
├── 打开教材.bat                 # Windows 双击启动（自动下载需 bash）
├── chapter-01.html ~ 11     # 各章正文
├── extended-reading.html    # 延伸阅读索引
├── cases/                   # 延伸阅读案例
│   ├── case-*.html
│   └── template-case.html   # case 页模板
├── template.html            # 章节模板
├── assets/
│   ├── css/style.css        # 全局样式
│   ├── js/nav.js            # 导航与高亮脚本
│   ├── images/              # 图片资源
│   └── sandbox/             # 沙箱页面、SDK、xterm 与分章案例
├── tools/                   # 本地服务器、启动脚本、镜像下载脚本
└── README.md
```

## 怎么打开教材

两种读法，按需要选：

- **只想读书**：直接双击 `index.html`，用 `file://` 打开即可离线阅读，章节链接都能用。
- **想边读边敲**：双击仓库根目录的 `打开教材.command`（macOS）或 `打开教材.bat`（Windows）。它会检查镜像、启动本地服务器并打开 `http://127.0.0.1:<端口>/index.html`，书里的「打开实验终端 →」就能用；端口被占用会自动顺延。macOS 缺镜像时会自动下载；Windows 同样会启动服务器，但自动下载镜像需要 `bash`（Git for Windows 或 WSL），没有 bash 时脚本会提示手动下载 `debian-tools.erofs` 放到 `assets/sandbox/distros/`。

`file://` 下沙箱为什么不启动：沙箱需要 COOP/COEP 跨源隔离响应头，只有本地服务器能发，`file://` 页面拿不到这些头。

## 实验沙箱（真 Linux 终端）

`sandbox.html` 在浏览器里跑一个真正的 Debian 13（由 [unkernel](https://github.com/pithings/unkernel) 提供），默认镜像已经装好 vim、git、python3、sqlite3、iproute2 等工具，可以在线敲 `ls`、`grep`、`chmod`、`curl`、`git`、`sqlite3` 等命令，不用安装虚拟机或 Docker。终端页与教材正文互不影响：正文仍然可以 `file://` 离线阅读。

### 怎么启动

最省事的方式是双击启动脚本：

- macOS：双击根目录 `打开教材.command`（推荐，打开教材首页；也可以双击 `tools/启动沙箱.command` 直接进沙箱）
- Windows：双击根目录 `打开教材.bat`（推荐；也可以双击 `tools/启动沙箱.bat` 直接进沙箱）

脚本会检查镜像、缺了就下载，然后启动一个只监听 `127.0.0.1` 的本地服务器，并自动打开 `index.html`（`tools/启动沙箱.*` 打开 `sandbox.html`）。macOS 双击脚本在缺镜像时会自动下载；Windows 双击 `打开教材.bat` 同样会启动服务器，但自动下载镜像需要 `bash`（Git for Windows 或 WSL）；没有 bash 时脚本会提示手动下载 `debian-tools.erofs` 放到 `assets/sandbox/distros/`。

启动脚本会优先使用 Python 3；如果机器上没有可用的 Python 3，会自动退回系统自带的 Perl 5（macOS 不用另装）。Python 3 与 Perl 任选其一即可，Windows 上推荐安装 Python 3。

也可以手动启动，两种方式任选其一：

```sh
bash tools/fetch-image.sh          # 首次运行，默认下载 debian-tools（约 149 MB）

# 有 Python 3 时
python3 tools/serve.py             # 默认 http://127.0.0.1:8766/sandbox.html

# 没有 Python 时（macOS 系统自带 Perl，无需另装）
perl tools/serve.pl                # 同样监听 http://127.0.0.1:8766/sandbox.html
```

服务器需要发送 COOP/COEP 响应头并支持 Range 请求，`python3 -m http.server` 做不到，所以必须用 `tools/serve.py` 或 `tools/serve.pl`。端口 8766 被占用时会自动顺延，终端里会打印实际地址。

页面支持几个可选参数：`?case=<id>` 准备某一节的实验素材，`?cmd=<命令>` 在 shell 就绪后按顺序执行命令，`?distro=debian-tools|debian|alpine|<相对路径>` 指定镜像，`?net=0` 关闭联网，`?cpus=<1-4>` 调整核数（默认 4，最多 4），`?theme=dark` 切换深色主题。内存档位不需要参数：桌面固定 2048 MiB，移动端固定 512 MiB，由 SDK `isMobile()` 判定。

### 书里的入口在哪

各章正文里标着「**在真终端里做这一节**」的卡片，就是入口。点开会在新标签页里打开沙箱，并且已经按那一节的需要把现场布置好（造好文件、设好权限、起好本地服务），学生进去就能照着正文敲。

| 章 | 入口 | 章 | 入口 |
| --- | ---: | --- | ---: |
| 第 2 章（含 11 个练习与章末自由练习） | 12 | 第 7 章 | 5 |
| 第 3 章 | 5 | 第 8 章 | 5 |
| 第 4 章 | 4 | 第 9 章（Docker） | 0（正文说明原因） |
| 第 5 章 | 6 | 第 10 章 | 6 |
| 第 6 章 | 4 | 第 11 章（DuckDB） | 3 |

第 2 章的 11 个「引导式练习」已经整块换成真终端入口（假终端引擎 `sim.js`/`sim.css` 已删除）：每个练习给一张卡片，按 `?case=` 布置好现场，点开就能照正文接着敲；「看预期输出」本身是教学内容的地方，卡片前面保留一段静态终端转录。章末的自由练习入口则给想自己乱敲的人。

`?cmd=` 的预置能力仍在（`sandbox.html?cmd=<命令>` 会把命令按顺序敲进去），但**教材卡片一律不用**：练习的一切都由学生自己敲，卡片只做零预操作。

实验现场写在 `assets/sandbox/cases-chNN.js` 里，每条由若干条 setup 命令组成，刷新即恢复。写新入口的规范在 `AUTHORING.md`（放在 `linux-textbook-work/sandbox/`，不随书分发）。

### 分发给学生

镜像不在 git 里，所以有两种发法：

1. **打包发**：把整个仓库连同 `assets/sandbox/distros/*.erofs` 一起压缩（U 盘、群文件都行）。学生解压后双击启动脚本，全程离线。
2. **走 Release（已发布）**：[Release `sandbox-v2`](https://github.com/Wolido/linux-textbook/releases/tag/sandbox-v2) 里只有沙箱镜像资产 `debian-tools.erofs`，**不是教材下载包**；学生仍要从仓库获取教材（clone 或 Download ZIP），启动脚本首次运行时会从该 Release 拉镜像（带 sha256 校验，资产约 149 MB，`curl` 走的是 Range 支持的资产地址；Windows 下自动下载需要 `bash`）。

> 下载失败（断网、Release 资产被删）时，页面自动回落到 unkernel 官方 Debian 镜像——能用，但没有 vim / git / python3 / sqlite3 / ip，第 5、6、10 章要现场 `apt-get install`。换镜像源用 `SANDBOX_IMAGE_BASE`。

### 镜像从哪来

系统镜像不放进 git（体积大、更新频繁），而是由 `tools/fetch-image.sh` 下载并校验 sha256。默认使用本教材维护的 `debian-tools.erofs`（约 149 MB），它基于 unkernel 官方 Debian 13 镜像，在 chroot 里补装 vim、git、python3、sqlite3、iproute2、procps、less、tree、file、nano、DuckDB CLI 与 Python duckdb 模块（无 pandas）后用 zstd 重新打包：

| 镜像 | 大小 | 说明 |
| --- | ---: | --- |
| `debian-tools.erofs` | 155,750,400 字节 | **默认**，Debian 13 + vim/git/python3/sqlite3/iproute2/DuckDB 等（无 pandas） |
| `debian.erofs` | 77,791,232 字节 | unkernel 官方 Debian 13；没有上述工具 |
| `alpine.erofs` | 4,046,848 字节 | 小镜像，功能受限，适合先确认环境 |

页面在没有 `?distro=` 时按 `debian-tools → debian → alpine` 顺序探测，选第一个存在的；显式 `?distro=debian` 仍然指官方镜像，不会自动换成 debian-tools。

```sh
bash tools/fetch-image.sh              # debian-tools；源不可用时回落官方 debian
bash tools/fetch-image.sh debian-tools # 只下载带工具的镜像
bash tools/fetch-image.sh debian       # 官方 debian
bash tools/fetch-image.sh alpine       # alpine
bash tools/fetch-image.sh all          # 三种都尝试

# 只影响 debian-tools 源
SANDBOX_IMAGE_BASE=https://your-mirror.example/sandbox/ bash tools/fetch-image.sh
# 只影响官方 debian/alpine 源
UNKERNEL_MIRROR=https://your-mirror.example/unkernel/ bash tools/fetch-image.sh debian
```

镜像放在 `assets/sandbox/distros/`（该目录下的镜像被 `.gitignore` 忽略，但 `README.md` 会保留）。版本、sha256、来源与许可说明见该目录的 `README.md`。

### 限制

- **刷新即恢复初始状态**：当前镜像不做持久化，关掉页面或刷新后，自己创建的文件都会消失。这也能保证每次实验从干净状态开始。
- **Docker 跑不了**：第九章 Docker 仍然是纯演示，沙箱里没有 Docker daemon。
- **镜像里的软件**：默认 `debian-tools` 已装好 vim、git、python3、sqlite3、iproute2、DuckDB CLI 与 Python duckdb 模块（无 pandas）等，不需要再 `apt-get install`。只有在用官方 `debian.erofs` 或 Alpine 时，才需要联网后 `sudo apt-get install -y <包名>`（`sudo` 免密码）。
- **联网依赖官方 Wisp**：连不上 `wss://wisp.unkernel.dev` 时会自动离线启动，终端仍可用，但装包、访问外网会失败。页面会明确标出「离线」。
- **提示符与家目录和书上示例不同**：书里的静态转录统一写 `student@debian:~$`、`/home/student`，沙箱里的提示符是 `user@debian:~$`（用户名绿、路径蓝，`$` 随身份），家目录仍是 `/home/user`、登录用户 `user`。命令本身完全一致，只是提示符里的用户名与家目录名字不同；`cd ~`、`$HOME` 在任何一边都指向各自的家目录，照着书敲不会出错。
- **需要新版浏览器**：内核依赖 JSPI，建议 Chrome/Edge 137+、Firefox 153+、Safari 27+。浏览器不满足时页面会给出说明，不会白屏。

### 为什么 coi-serviceworker 放在仓库根目录

Service Worker 的 scope 不能超过脚本所在目录：如果脚本放在 `assets/sandbox/`，它最多只能控制这个子目录，控制不到根目录的 `sandbox.html`。因此 `coi-serviceworker.min.js` 只保留在**仓库根目录**（`assets/sandbox/` 下不再保留），页面按根路径注册、优先使用 scope `/`。当前教材通过本地服务器分发，未使用 GitHub Pages；将来若做静态托管，这样的放置也能直接工作。

## 贡献

发现错误或有改进建议？欢迎提交 [Issue](https://github.com/Wolido/linux-textbook/issues) 或 Pull Request。

## 许可证

本作品采用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans) 许可证。

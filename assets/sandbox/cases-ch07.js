/*
 * 第 7 章：网络基础。
 * 默认镜像 debian-tools 已装好 iproute2（ip 命令）与 procps。
 * 新增案例请写在 window.SANDBOX_CASES_CH07 数组里，id 用 c7- 前缀。
 * 约束：只观察本机接口/路由；不要依赖外网可达，?net=0 时也要能完成。
 */
(function () {
  "use strict";

  var writeFile = window.SANDBOX_HELPERS.writeFile;

  window.SANDBOX_CASES_CH07 = [
    {
      id: "c7-net",
      title: "第七章：按 2026-12-15 故障工单排查一台工作站（ip link / ip addr / ip route）",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/net",
        "cd sandbox-lab/net",
        writeFile("net-notes.txt", [
          "说明：这份工单对应的机器在沙箱里默认拿到的是健康基线（联网态），先抄一份默认读数；再把地址栏加 &net=0 打开，就是它断网后的样子，两态对照着填读数栏。",
          "故障工单 WG-2026-1215-017",
          "报障日期：2026-12-15    报障人：材料三组 李工（3F-12 工位）",
          "设备：工作站 lab-ws-07（Debian）",
          "症状：浏览器打不开任何网站，同屋其他机器正常；要求先别重启，按顺序留痕。",
          "",
          "排查顺序（逐条敲，把输出填进下面的读数栏，不要照抄别人的数）：",
          "  1. cat net-notes.txt            # 先确认工单内容",
          "  2. ip link                      # 接口在不在、状态是 UP 还是 DOWN",
          "  3. ip addr                      # 接口有没有拿到地址",
          "  4. ip route                     # 默认路由指向哪里",
          "  5. cat /etc/resolv.conf         # DNS 服务器配的是谁",
          "  6. cat /proc/net/dev            # lo 与 eth0 的收发计数（看有没有在动）",
          "  7. hostname -I                  # 只看本机地址（可选）",
          "  备注：沙箱里没装 ping；正文那五步里的三次 ping，在这里用上面的路由和计数观察替代。",
          "",
          "读数栏（对着屏幕自己抄）：",
          "  ip link        接口状态：________________",
          "  ip addr        inet 地址：________________",
          "  ip route       默认路由：________________",
          "  resolv.conf    nameserver：________________",
          "  /proc/net/dev  eth0 收发计数：________________",
          "",
          "离线对照：在地址栏加上 &net=0 重新打开，这台机器只剩 lo 接口，没有默认路由；",
          "再敲同样几条命令，对比“接口缺失 / 没有地址 / 没有路由”分别是哪一步。"
        ]),
        "cat net-notes.txt"
      ]
    },
    {
      id: "c7-ip",
      title: "第七章：看本机地址与网卡（ip -o addr，一行一个地址）",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/net",
        "cd sandbox-lab/net",
        writeFile("addr-notes.txt", [
          "沙箱里能验证到什么（先敲再看，这是默认联网状态）：",
          "  ip -o addr            # 两行：1: lo 127.0.0.1/8，2: eth0 10.0.2.15/24",
          "  ip route              # default via 10.0.2.2 dev eth0；以及 10.0.2.0/24 dev eth0",
          "  ip addr show eth0     # 展开成多行：link/ether 52:54:00:12:34:56、inet 10.0.2.15/24",
          "  hostname -I           # 10.0.2.15",
          "  cat /etc/resolv.conf  # nameserver 10.0.2.3",
          "  cat /proc/net/dev     # lo、eth0 各一行收发计数",
          "",
          "这块网卡是什么：沙箱的网络就是本章 NAT 那张图的一个实例。",
          "  10.0.2.15 是私网地址（10.0.0.0/8 段），网关 10.0.2.2 负责把它 NAT 出去，",
          "  DNS 服务器 10.0.2.3 也在同一段私网里。三个地址挨着，不是巧合。",
          "",
          "读数提示（对着 ip -o addr 的输出看）：",
          "  - inet 后面跟着的 /24 就是子网掩码，等于 255.255.255.0",
          "  - 沙箱这条地址后面是 valid_lft forever preferred_lft forever，也没有 dynamic 标记，",
          "    说明它是固定配好的，不是 DHCP 租来的",
          "  - 真实机器上常见的是 dynamic 加一个剩余租期（比如 valid_lft 86399sec），",
          "    租期到点就可能换地址；沙箱里看不到这种变化",
          "  - lo 是回环接口，127.0.0.1/8 只在本机有效，不出网卡",
          "",
          "换成离线状态（地址栏加上 &net=0 再打开）：",
          "  ip -o addr            # 只剩 1: lo 127.0.0.1/8",
          "  ip route              # 空，没有任何输出（退出码仍是 0）",
          "  ip addr show eth0     # Device \"eth0\" does not exist.（退出码 1）",
          "  hostname -I           # 输出空行，退出码仍是 0",
          "  两态对照着看就知道：“接口在不在”“有没有地址”“有没有路由”是三件事。",
          "",
          "真实服务器上的样子（对照参考，不是沙箱输出，别和上面混成一份）：",
          "  $ ip -o addr",
          "  2: eth0    inet 192.168.42.10/24 brd 192.168.42.255 scope global dynamic eth0",
          "  $ ip route",
          "  default via 192.168.42.1 dev eth0 proto dhcp metric 100",
          "  字段和沙箱那条一样，只是沙箱是 10.0.2.15/24、网关 10.0.2.2，",
          "  这里是实验室常见的 192.168.42.0/24、网关 192.168.42.1。",
          "",
          "这个镜像没装 ping，也没有 ICMP 通路；看地址用 ip，看端口用 ss。"
        ]),
        "ip -o addr",
        "cat addr-notes.txt"
      ]
    },
    {
      id: "c7-hosts",
      title: "第七章：现场往 /etc/hosts 加一条 lab.local，再用 getent hosts 验证",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/net",
        "cd sandbox-lab/net",
        writeFile("hosts-notes.txt", [
          "/etc/hosts 是系统的静态名字映射表，一行一条：IP 主机名 [别名]",
          "这个 case 只做只读准备；真正的那次写入，自己敲下面这条命令（与正文那一行逐字一致）：",
          "",
          "  sudo sh -c 'grep -q lab.local /etc/hosts || echo \"10.0.2.99 lab.local\" >> /etc/hosts'; getent hosts lab.local",
          "",
          "最后那半条 getent hosts lab.local 就是查询，应回到：10.0.2.99       lab.local",
          "想再查一遍，只敲：getent hosts lab.local",
          "",
          "查一条映射：",
          "  getent hosts lab.local      # 只看解析结果",
          "  grep lab.local /etc/hosts   # 看那一行到底写了什么",
          "",
          "对照着看：",
          "  能解析 ≠ 连得上。名字查得到，只说明地址簿里有这一条；",
          "  那台机器在不在线、端口有没有人听，是另一回事。"
        ]),
        "cat hosts-notes.txt"
      ]
    },
    {
      id: "c7-port",
      title: "第七章：看本机在监听哪些端口（ss -tlnp）",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/net",
        "cd sandbox-lab/net",
        writeFile("port-notes.txt", [
          "常见服务与端口对照（科研环境里最常撞见的几个）：",
          "  22    sshd         远程登录、scp/sftp 传数据",
          "  53    named/dnsmasq 域名解析",
          "  80    nginx/httpd  内部文档站、镜像站",
          "  443   nginx        下载数据集、Web 服务",
          "  3306  mysqld       材料实验数据库",
          "  5432  postgres     科研项目管理库",
          "  6379  redis-server 训练任务队列缓存",
          "  8080  jupyter/tensorboard 交互式实验与可视化",
          "  27017 mongod       非结构化实验记录",
          "",
          "注意：上面这些服务沙箱里一个都没起，所以这里敲 ss -tlnp 只有表头、",
          "表体是空的——空表本身就是结论：一台刚起来的机器没人监听。",
          "这张对照表是给真实服务器用的，别拿它当沙箱输出。",
          "",
          "读 ss -tlnp 的几列：",
          "  - State LISTEN 才是在等连接；ESTAB 是已连接",
          "  - Local Address:Port 里 0.0.0.0 表示所有网卡都听，127.0.0.1 只有本机能连",
          "  - 最后一列 Process 显示进程名和 pid；不是自己起的进程，要用 root 身份再跑一次才看得到",
          "  - Recv-Q / Send-Q 长期不为 0，说明对端处理不过来，堆积了"
        ]),
        "cat port-notes.txt"
      ]
    }
  ];
})();

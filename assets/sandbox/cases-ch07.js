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
      title: "第七章：观察网络接口与路由（ip addr / ip route）",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/net",
        "cd sandbox-lab/net",
        writeFile("net-notes.txt", [
          "本章观察命令（在终端里逐条试）：",
          "  ip addr          # 看网卡、IP 地址与状态",
          "  ip route         # 看默认路由",
          "  cat /etc/resolv.conf",
          "  hostname -I",
          "  cat /proc/net/dev",
          "",
          "沙箱默认通过 Wisp 连接外网；?net=0 时离线，只能观察本机接口。"
        ]),
        "cat net-notes.txt"
      ]
    }
  ];
})();

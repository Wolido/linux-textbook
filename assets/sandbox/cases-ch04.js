/*
 * 第 4 章：Linux 好用的工具（grep / find / awk 等）。
 * 新增案例请写在 window.SANDBOX_CASES_CH04 数组里，id 用 c4- 前缀。
 * setup 只生成素材，不要依赖外网；命令应在几秒内完成。
 */
(function () {
  "use strict";

  var writeFile = window.SANDBOX_HELPERS.writeFile;

  window.SANDBOX_CASES_CH04 = [
    {
      id: "c4-text",
      title: "第四章：grep / find / awk 素材（日志、CSV 与源码树）",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/tools/logs sandbox-lab/tools/src/include sandbox-lab/tools/src/lib sandbox-lab/tools/docs",
        "cd sandbox-lab/tools",
        writeFile("logs/app.log", [
          "2026-12-01 08:15:12 INFO  kernel boot ok",
          "2026-12-01 08:15:18 WARN  disk almost full: 91%",
          "2026-12-01 08:16:02 ERROR cannot open /var/data/report.csv",
          "2026-12-01 08:16:44 INFO  retry succeeded",
          "2026-12-02 09:01:10 ERROR permission denied: /etc/shadow"
        ]),
        writeFile("scores.csv", [
          "name,dept,score",
          "zhangsan,materials,92",
          "lisi,materials,78",
          "wangwu,physics,88",
          "zhaoliu,chemistry,95"
        ]),
        writeFile("src/main.c", ["#include <stdio.h>", "int main(void) {", '  puts("hello");', "  return 0;", "}"]),
        writeFile("src/include/util.h", ["#ifndef UTIL_H", "#define UTIL_H", "int add(int a, int b);", "#endif"]),
        writeFile("src/lib/util.c", ["#include \"util.h\"", "int add(int a, int b) { return a + b; }"]),
        writeFile("docs/notes.md", ["# 实验记录", "", "- grep 找日志里的错误", "- find 找所有 .c 文件", "- awk 统计 CSV 分数"]),
        "find . -type f | sort"
      ]
    },
    {
      id: "c4-tmux",
      title: "第四章：tmux 会话现场（起会话、脱离、再接回来）",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/tmux",
        "cd sandbox-lab/tmux",
        "pwd"
      ]
    },
    {
      id: "c4-tar",
      title: "第四章：tar 打包现场（data/ 下三份材料测试数据）",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/tar",
        "cd sandbox-lab/tar",
        "rm -f data.tar.gz",
        "rm -rf data",
        "mkdir -p data",
        writeFile("data/sample-a.csv", [
          "sample_id,phase,li_ratio,ni_ratio,mn_ratio,voltage_mv,capacity_mah",
          "A-01,layered,0.512,0.301,0.187,3850,162.4",
          "A-02,layered,0.498,0.312,0.190,3820,158.7",
          "A-03,spinel,0.455,0.355,0.190,3790,151.2",
          "A-04,spinel,0.441,0.368,0.191,3760,147.9"
        ]),
        writeFile("data/sample-b.csv", [
          "sample_id,phase,li_ratio,ni_ratio,mn_ratio,voltage_mv,capacity_mah",
          "B-01,olivine,0.610,0.205,0.185,3410,142.5",
          "B-02,olivine,0.604,0.211,0.185,3400,140.8",
          "B-03,olivine,0.597,0.218,0.185,3385,138.1",
          "B-04,olivine,0.588,0.227,0.185,3370,135.6"
        ]),
        writeFile("data/sample-c.csv", [
          "sample_id,phase,li_ratio,ni_ratio,mn_ratio,voltage_mv,capacity_mah",
          "C-01,rocksalt,0.302,0.512,0.186,3620,121.3",
          "C-02,rocksalt,0.295,0.519,0.186,3605,119.4",
          "C-03,rocksalt,0.288,0.526,0.186,3590,117.2",
          "C-04,rocksalt,0.281,0.533,0.186,3575,115.0"
        ]),
        "ls -l data"
      ]
    },
    {
      id: "c4-jobs",
      title: "第四章：任务控制现场（train-sim.sh 持续打印 Epoch 进度）",
      setup: [
        'cd "$HOME"',
        "rm -rf sandbox-lab/jobs",
        "mkdir -p sandbox-lab/jobs",
        "cd sandbox-lab/jobs",
        writeFile("train-sim.sh", [
          "#!/bin/bash",
          'echo "train-sim started: 120 epochs, 1 epoch per second"',
          "for i in $(seq 1 120); do",
          '  printf "Epoch %3d/120  loss=0.%03d  lr=0.001\\n" "$i" "$((997 - i * 8))"',
          "  sleep 1",
          "done",
          'echo "train-sim finished"'
        ]),
        "chmod 755 train-sim.sh",
        "ls -l train-sim.sh"
      ]
    }
  ];
})();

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
    }
  ];
})();

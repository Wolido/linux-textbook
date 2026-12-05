/*
 * 第 2 章：Shell 与命令行。
 * 新增案例请写在 window.SANDBOX_CASES_CH02 数组里，id 用 c2- 前缀。
 * 可用工具函数见 cases.js 顶部说明；setup 必须幂等、不联网、秒级完成。
 */
(function () {
  "use strict";

  var writeFile = window.SANDBOX_HELPERS.writeFile;

  window.SANDBOX_CASES_CH02 = [
    {
      id: "c2-pipe",
      title: "第二章：管道、重定向与通配符（fruits.txt / numbers.txt）",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/pipe",
        "cd sandbox-lab/pipe",
        writeFile("fruits.txt", ["apple", "banana", "cherry", "apple"]),
        writeFile("numbers.txt", ["10", "5", "42", "7"]),
        writeFile("lines.txt", ["line one", "line two", "line three"]),
        writeFile("letters.txt", ["a", "b", "c"]),
        "ls -l"
      ]
    },
    {
      id: "c2-glob",
      title: "第二章：通配符与 find（report-*.txt / *.md / archive/）",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/glob/archive",
        "cd sandbox-lab/glob",
        "touch report-01.txt report-02.txt report-03.txt notes.md data.csv",
        "mkdir -p archive/2025 archive/2026",
        writeFile("archive/2025/old.txt", ["old report"]),
        writeFile("archive/2026/new.txt", ["new report"]),
        "ls -R"
      ]
    }
  ];
})();

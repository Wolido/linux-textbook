/*
 * 第 3 章：用户、权限与软件安装。
 * 新增案例请写在 window.SANDBOX_CASES_CH03 数组里，id 用 c3- 前缀。
 * 默认镜像已装好 vim/git/python3/sqlite3，安装软件类练习仍应避免真联网。
 */
(function () {
  "use strict";

  var writeFile = window.SANDBOX_HELPERS.writeFile;

  window.SANDBOX_CASES_CH03 = [
    {
      id: "c3-perm",
      title: "第三章：文件权限与可执行位（hello.sh 故意设成 644）",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/perm",
        "cd sandbox-lab/perm",
        writeFile("hello.sh", ["#!/bin/sh", 'echo "hello from hello.sh"']),
        "chmod 644 hello.sh",
        writeFile("runme.sh", ["#!/bin/sh", 'echo "runme.sh 可以直接运行"']),
        "chmod 755 runme.sh",
        writeFile("private.txt", ["only owner can read this"]),
        "chmod 600 private.txt",
        "ls -l"
      ]
    }
  ];
})();

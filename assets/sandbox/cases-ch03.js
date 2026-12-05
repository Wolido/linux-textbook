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
      title: "第三章：脚本权限实战（hello.sh 644 / run.sh 755 / private.key 不可读）",
      setup: [
        'cd "$HOME"',
        "rm -rf sandbox-lab/perm",
        "mkdir -p sandbox-lab/perm/data",
        "cd sandbox-lab/perm",
        writeFile("hello.sh", [
          "#!/bin/bash",
          'echo "hello from hello.sh"'
        ]),
        "chmod 644 hello.sh",
        writeFile("run.sh", [
          "#!/bin/bash",
          'echo "run.sh: 权限 755，可以直接运行"'
        ]),
        "chmod 755 run.sh",
        writeFile("data/private.key", [
          "-----BEGIN PRIVATE KEY-----",
          "MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC7",
          "-----END PRIVATE KEY-----"
        ]),
        "chmod 000 data/private.key",
        "ls -l hello.sh run.sh data/private.key"
      ]
    },
    {
      id: "c3-path",
      title: "第三章：把自定义程序加入 PATH（~/bin/hello 已就位）",
      setup: [
        'cd "$HOME"',
        "rm -rf bin",
        "mkdir -p bin",
        writeFile("bin/hello", [
          "#!/bin/bash",
          'echo "hello from $0"',
          'echo "user: $(whoami), date: $(date +%F)"'
        ]),
        "chmod +x bin/hello",
        "ls -l bin/hello"
      ]
    }
  ];
})();

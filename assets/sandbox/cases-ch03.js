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
    },
    {
      id: "c3-identity",
      title: "第三章：当前身份与 sudo（~/sandbox-lab/identity 现场）",
      setup: [
        'cd "$HOME"',
        "rm -rf sandbox-lab/identity",
        "mkdir -p sandbox-lab/identity",
        "cd sandbox-lab/identity",
        writeFile("lab-notes.txt", [
          "课题组服务器账号说明（2026-12）",
          "普通用户：user（uid 1000），日常登录用这个账号。",
          "管理员：root（uid 0），不直接登录，需要时用 sudo 临时借权限。",
          "sudo 已配置为免密：敲 sudo id 不需要输密码，看到 uid=0(root) 即为生效。",
          "权限为 000 的文件普通用户连读都读不了，需要 sudo cat 查看。"
        ]),
        writeFile("deploy-checklist.txt", [
          "部署清单：",
          "service: train-sim",
          "port: 8080",
          "data_dir: /srv/train-sim/data",
          "note: 该文件当前权限 000，普通用户请用 sudo cat 查看。"
        ]),
        "chmod 000 deploy-checklist.txt",
        "ls -l lab-notes.txt deploy-checklist.txt"
      ]
    },
    {
      id: "c3-shared",
      title: "第三章：所有权与共享目录（shared/ 里的 dataset.csv、train.sh 与 lab_shared/）",
      setup: [
        'cd "$HOME"',
        "rm -rf sandbox-lab/shared",
        "mkdir -p sandbox-lab/shared/lab_shared",
        "cd sandbox-lab/shared",
        writeFile("dataset.csv", [
          "sample_id,phase,li_ratio,ni_ratio,mn_ratio,voltage_mv,capacity_mah",
          "A-01,layered,0.512,0.301,0.187,3850,162.4",
          "A-02,layered,0.498,0.312,0.190,3820,158.7",
          "A-03,spinel,0.455,0.355,0.190,3790,151.2",
          "A-04,spinel,0.441,0.368,0.191,3760,147.9"
        ]),
        writeFile("train.sh", [
          "#!/bin/bash",
          'echo "Starting training..."',
          'echo "dataset: dataset.csv"',
          'echo "epochs: 1 (demo run in sandbox)"',
          'echo "Done."'
        ]),
        writeFile("lab_shared/README.txt", [
          "课题组共享目录",
          "上传材料测试数据前先确认文件所有者和权限，避免别人改不动或误改。",
          "约定：数据文件 664，脚本 644 需要执行时再 chmod u+x，共享目录 775。"
        ]),
        "chmod 664 dataset.csv",
        "chmod 644 train.sh",
        "chmod 775 lab_shared",
        "ls -l dataset.csv train.sh",
        "ls -ld lab_shared"
      ]
    }
  ];
})();

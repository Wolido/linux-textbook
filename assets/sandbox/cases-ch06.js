/*
 * 第 6 章：Vim 文本编辑器。
 * 默认镜像 debian-tools 已装好 vim，可直接让学生打开 vim 练习，不必先安装。
 * 新增案例请写在 window.SANDBOX_CASES_CH06 数组里，id 用 c6- 前缀。
 * 约束：setup 不要真的进入 vim 交互界面，只生成待编辑的素材文件。
 */
(function () {
  "use strict";

  var writeFile = window.SANDBOX_HELPERS.writeFile;

  window.SANDBOX_CASES_CH06 = [
    {
      id: "c6-vim",
      title: "第六章：vim 打开 notes.txt（三条实验记录加一份说明）",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/vim",
        "cd sandbox-lab/vim",
        "rm -f notes.txt README.txt",
        writeFile("notes.txt", [
          "2026-12-08 校准坩埚天平，记录零点漂移 0.002 g",
          "2026-12-09 补测 LNMO-07 的循环，30 圈后容量保持 91%",
          "待办：把 batch-3 的 XRD 数据从工作站拷到 storage1"
        ]),
        writeFile("README.txt", [
          "sandbox-lab/vim：Vim 练习目录",
          "notes.txt 用来练 i / Esc / :wq / :q!",
          "随便改，刷新页面就恢复成这三行。"
        ]),
        "ls -l"
      ]
    },
    {
      id: "c6-sub",
      title: "第六章：查找与替换（hosts.txt 里三行还在旧网段）",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/vim",
        "cd sandbox-lab/vim",
        "rm -f hosts.txt",
        writeFile("hosts.txt", [
          "lab-gpu01     192.168.1.11   gpu-a100 训练节点",
          "lab-gpu02     192.168.1.12   gpu-a100 训练节点",
          "lab-storage   192.168.1.13   nfs 数据卷",
          "lab-ws03      10.20.3.31     工作站",
          "lab-printer   10.20.3.40     打印机"
        ]),
        "ls -l hosts.txt"
      ]
    },
    {
      id: "c6-vimrc",
      title: "第六章：配置 .vimrc（家目录里已经放好一份带注释的）",
      setup: [
        'cd "$HOME"',
        "rm -f .vimrc",
        writeFile(".vimrc", [
          "\" 显示行号",
          "set number",
          "\" 启用语法高亮",
          "syntax on",
          "\" 把 Tab 扩展成空格",
          "set expandtab",
          "\" 一个 Tab 显示为 4 个空格",
          "set tabstop=4",
          "\" 自动缩进宽度",
          "set shiftwidth=4",
          "\" 搜索时高亮匹配",
          "set hlsearch",
          "\" 输入搜索内容时实时高亮",
          "set incsearch",
          "\" 智能缩进",
          "set smartindent"
        ]),
        "ls -l .vimrc"
      ]
    }
  ];
})();

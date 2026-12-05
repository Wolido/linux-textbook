/*
 * 沙箱案例预设。
 *
 * 约定（与 SPEC §3 一致）：
 *   - setup 里的每条命令都会被当作一行 shell 命令执行；
 *   - 必须幂等：刷新或再次打开同一个 case 都能得到同样的初始文件；
 *   - 不联网、秒级完成；
 *   - 失败要能看见：页面会指出第几步、哪条命令、退出码是多少。
 */
(function () {
  "use strict";

  function quote(line) {
    return "'" + String(line).replace(/'/g, "'\\''") + "'";
  }

  function writeFile(path, lines) {
    return "printf '%s\\n' " + lines.map(quote).join(" ") + " > " + path;
  }

  var cases = [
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
    },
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
    },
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
    },
    {
      id: "c8-http",
      title: "第八章：perl 起本地 HTTP 服务（perl mini-httpd.pl site 8080 & 后 curl）",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/web/site",
        "cd sandbox-lab/web",
        writeFile("site/index.html", [
          "<!doctype html>",
          '<html lang="zh-CN">',
          "<head><meta charset=\"utf-8\"><title>本地实验页</title></head>",
          "<body><h1>Hello from perl</h1><p>这是沙箱里用 perl 起的本地 HTTP 服务。</p></body>",
          "</html>"
        ]),
        writeFile("site/data.json", [
          "[",
          '  {"name": "zhangsan", "score": 92},',
          '  {"name": "lisi", "score": 78}',
          "]"
        ]),
        writeFile("mini-httpd.pl", [
          "#!/usr/bin/perl",
          "use strict;",
          "use warnings;",
          "$| = 1;",
          "use IO::Socket::INET;",
          'my $root = shift || ".";',
          "my $port = shift || 8080;",
          'my $srv = IO::Socket::INET->new(LocalAddr => "127.0.0.1", LocalPort => $port, Listen => 8, Reuse => 1) or die "无法监听端口 $port: $!";',
          'print "本地服务已启动: http://127.0.0.1:$port/ (root=$root)\\n";',
          "while (my $c = $srv->accept) {",
          "  my $req = <$c>;",
          "  while (my $line = <$c>) { last if $line =~ /^\\r?\\n$/; }",
          "  my ($method, $path) = split / /, ($req || \"\");",
          '  $path = "/index.html" if !defined $path || $path eq "/";',
          "  $path =~ s/\\?.*//;",
          "  $path =~ s/\\.\\.//g;",
          '  my $file = "$root$path";',
          "  if (-f $file) {",
          '    open my $fh, "<", $file or do { print $c "HTTP/1.1 500 Internal Server Error\\r\\nContent-Length: 0\\r\\nConnection: close\\r\\n\\r\\n"; close $c; next; };',
          "    binmode $fh;",
          "    local $/;",
          "    my $body = <$fh>;",
          "    close $fh;",
          '    print $c "HTTP/1.1 200 OK\\r\\nContent-Type: text/html; charset=utf-8\\r\\nContent-Length: ".length($body)."\\r\\nConnection: close\\r\\n\\r\\n$body";',
          "  } else {",
          '    my $body = "404 Not Found\\n";',
          '    print $c "HTTP/1.1 404 Not Found\\r\\nContent-Type: text/plain\\r\\nContent-Length: ".length($body)."\\r\\nConnection: close\\r\\n\\r\\n$body";',
          "  }",
          "  close $c;",
          "}"
        ]),
        "chmod 755 mini-httpd.pl",
        "if [ -f server.pid ]; then kill \"$(cat server.pid)\" 2>/dev/null || true; rm -f server.pid; fi",
        "pkill -f 'mini-httpd.pl site 8080' 2>/dev/null || true",
        "rm -f server.log",
        "perl mini-httpd.pl site 8080 > server.log 2>&1 & echo $! > server.pid",
        "sleep 1",
        "curl -fsS http://127.0.0.1:8080/ >/dev/null",
        "ls -l mini-httpd.pl site/ server.pid"
      ],
      demo: [
        "cat server.log",
        "curl -s http://127.0.0.1:8080/"
      ]
    }
  ];

  window.SANDBOX_CASES = cases;
  window.SANDBOX_CASE_MAP = Object.create(null);
  for (var i = 0; i < cases.length; i += 1) {
    window.SANDBOX_CASE_MAP[cases[i].id] = cases[i];
  }
})();
